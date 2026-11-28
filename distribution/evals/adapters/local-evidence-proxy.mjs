import { createServer } from 'node:http';
import { Readable } from 'node:stream';

export async function startEvidenceProxy(upstream) {
  const target = new URL(upstream);
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1'
      || target.username || target.password || target.pathname !== '/v1' || target.search || target.hash) {
    throw new Error('Evidence proxy requires an explicit local HTTP /v1 endpoint');
  }
  const requests = [];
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
      requests.push({ model: parsed.model, messages });
      const headers = { 'content-type': 'application/json' };
      if (typeof req.headers.authorization === 'string') headers.authorization = req.headers.authorization;
      const response = await fetch(`${target.origin}/v1/chat/completions`, { method: 'POST', headers, body });
      res.writeHead(response.status, { 'content-type': response.headers.get('content-type') ?? 'application/json' });
      if (!response.body) return res.end();
      Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res);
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
    url: `http://127.0.0.1:${server.address().port}/v1`,
    requests,
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())),
  };
}
