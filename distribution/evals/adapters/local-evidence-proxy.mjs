import { createServer } from 'node:http';
import { Readable } from 'node:stream';

// Completion-id prefixes of providers that never disclose their model.
const UNDISCLOSED_ID_PREFIXES = { 'chatcmpl-copilot-m365-': 'm365copilot' };

export async function startEvidenceProxy(upstream, { maxRounds = Infinity } = {}) {
  const target = new URL(upstream);
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1'
      || target.username || target.password || target.pathname !== '/v1' || target.search || target.hash) {
    throw new Error('Evidence proxy requires an explicit local HTTP /v1 endpoint');
  }
  const requests = [];
  const diagnostics = []; // responses whose served model could not be identified
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') throw new Error('Unsupported proxy request');
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) throw new Error('Model request too large');
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      const parsed = JSON.parse(body);
      if (typeof parsed.model !== 'string' || !parsed.model || !Array.isArray(parsed.messages)) {
        throw new Error('Missing model or messages');
      }
      const messages = parsed.messages.flatMap(message => {
        if (message?.role === 'tool') return [{ role: 'tool', tool_call_id: message.tool_call_id, content: message.content }];
        if (message?.role === 'assistant' && Array.isArray(message.tool_calls)) {
          return [{ role: 'assistant', tool_calls: message.tool_calls }];
        }
        return [];
      });
      const entry = { model: parsed.model, messages };
      requests.push(entry);
      // Test-bench round cap: past maxRounds model requests the bench answers itself (the engine is unchanged
      // and ends its turn normally); the reviewer then judges an incomplete answer.
      if (requests.length > maxRounds) {
        entry.servedModel = 'bench-round-limit';
        entry.contentStreams = 1;
        entry.capped = true;
        const text = `[Banc de test] Limite de ${maxRounds} tours atteinte : réponse interrompue sans conclusion.`;
        const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
        if (parsed.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.end(`data: ${JSON.stringify({ id: 'bench-cap', model: 'bench-round-limit', choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: null }] })}\n\n`
            + `data: ${JSON.stringify({ id: 'bench-cap', model: 'bench-round-limit', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage })}\n\ndata: [DONE]\n\n`);
        } else {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ id: 'bench-cap', model: 'bench-round-limit', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: text } }], usage }));
        }
        return;
      }
      const headers = { 'content-type': 'application/json' };
      if (typeof req.headers.authorization === 'string') headers.authorization = req.headers.authorization;
      const response = await fetch(`${target.origin}/v1/chat/completions`, { method: 'POST', headers, body });
      const served = name => {
        const value = response.headers.get(name);
        return typeof value === 'string' && value.trim() && value.length <= 120 && !/[\u0000-\u001f\u007f]/u.test(value) ? value : null;
      };
      if (served('x-omniroute-model')) entry.servedModel = served('x-omniroute-model');
      if (served('x-omniroute-provider')) entry.servedProvider = served('x-omniroute-provider');
      // Some providers (e.g. m365copilot) never disclose their model: keep the provider, mark the model undisclosed.
      if (/^auto$/i.test(entry.servedModel ?? '')) {
        if (entry.servedProvider) entry.servedModel = 'undisclosed'; else delete entry.servedModel;
      }
      if (!response.ok) {
        const { messages: _m, tools, ...params } = parsed ?? {};
        diagnostics.push({ request: requests.length - 1, status: response.status, error: (await response.clone().text()).slice(0, 800),
          params, tools: Array.isArray(tools) ? tools.length : 0, messages: Array.isArray(_m) ? _m.length : 0,
          shapes: Array.isArray(_m) ? _m.map(m => ({ role: m.role, content: m.content === null ? 'null' : typeof m.content === 'string' ? `string:${m.content.length}` : Array.isArray(m.content) ? `parts:${m.content.map(x => x.type).join('+')}` : typeof m.content,
            toolCalls: m.tool_calls?.map(c => `${c.function?.name}:${String(c.function?.arguments).slice(0, 120)}`), reasoning: m.reasoning_content ? m.reasoning_content.length : undefined })) : [] });
      }
      const diagnostic = { status: response.status, type: response.headers.get('content-type'),
        omniroute: Object.fromEntries([...response.headers].filter(([key]) => /^x-omniroute-(model|provider|decision|cache)$/.test(key))), chunks: [] };
      const forwarded = { 'content-type': response.headers.get('content-type') ?? 'application/json' };
      if (entry.servedModel) forwarded['x-omniroute-model'] = entry.servedModel;
      if (entry.servedProvider) forwarded['x-omniroute-provider'] = entry.servedProvider;
      res.writeHead(response.status, forwarded);
      if (!response.body) return res.end();
      let pending = '';
      const contentStreams = new Set();
      // A JSON (non-streamed) completion carries a single message by construction.
      entry.contentStreams = /json/.test(forwarded['content-type']) ? 1 : 0;
      const inspect = line => {
        const text = line.trim().replace(/^data:\s*/, '');
        if (!text.startsWith('{')) return;
        try {
          const chunk = JSON.parse(text);
          if (diagnostic.chunks.length < 6) diagnostic.chunks.push({ id: String(chunk.id ?? '').slice(0, 24), model: chunk.model ?? null, provider: chunk.provider ?? null });
          // Content from more than one stream id means the gateway interleaved responses.
          if (!/keepalive/.test(chunk.id ?? '') && chunk.choices?.some(choice => choice.delta?.content || choice.delta?.tool_calls)) {
            contentStreams.add(`${chunk.id ?? ''}#${chunk.choices.map(choice => choice.index ?? 0).join(',')}`);
            entry.contentStreams = contentStreams.size;
          }
          // Keepalive-first streams leave no x-omniroute-* headers: identify undisclosed providers by chunk id.
          if (!entry.servedModel && /^auto$/i.test(chunk.model ?? '')) {
            const known = Object.entries(UNDISCLOSED_ID_PREFIXES).find(([prefix]) => String(chunk.id ?? '').startsWith(prefix));
            if (known) { entry.servedModel = 'undisclosed'; entry.servedProvider = known[1]; }
          }
          if (entry.servedModel) return;
          if (typeof chunk.model === 'string' && chunk.model.trim() && chunk.model.length <= 120
              && chunk.model !== 'keepalive' && !/keepalive/.test(chunk.id ?? '') && !/^auto$/i.test(chunk.model)
              && !/[\u0000-\u001f\u007f]/u.test(chunk.model)) entry.servedModel = chunk.model;
        } catch {}
      };
      const stream = Readable.fromWeb(response.body);
      stream.on('data', chunk => {
        const lines = (pending + chunk.toString('utf8')).split('\n');
        pending = lines.pop().slice(-1048576);
        lines.forEach(inspect);
      });
      stream.on('end', () => { inspect(pending); if (!entry.servedModel) diagnostics.push({ request: requests.indexOf(entry), ...diagnostic }); });
      stream.on('error', () => res.destroy()).pipe(res);
    } catch (error) {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    diagnostics,
    url: `http://127.0.0.1:${server.address().port}/v1`,
    requests,
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())),
  };
}
