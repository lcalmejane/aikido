const INVALID = Symbol('invalid-arguments');

export function collectToolEvidence(requests, trace) {
  if (!Array.isArray(requests) || !Array.isArray(trace)) throw new Error('Invalid tool evidence');
  const calls = new Map();
  for (const request of requests) {
    if (!Array.isArray(request?.messages)) throw new Error('Missing model request messages');
    const pending = new Map();
    for (const message of request.messages) {
      if (message?.role === 'assistant' && Array.isArray(message.tool_calls)) {
        for (const call of message.tool_calls) {
          if (typeof call?.id !== 'string' || !call.id || call.type !== 'function'
              || typeof call.function?.name !== 'string' || !call.function.name
              || typeof call.function.arguments !== 'string' || pending.has(call.id)) {
            throw new Error('Invalid or ambiguous tool call');
          }
          let input;
          try { input = JSON.parse(call.function.arguments); } catch { input = INVALID; }
          if (input !== INVALID && (!input || typeof input !== 'object' || Array.isArray(input))) throw new Error('Invalid tool arguments');
          pending.set(call.id, { name: call.function.name, input });
        }
      } else if (message?.role === 'tool') {
        const call = pending.get(message.tool_call_id);
        if (!call || typeof message.content !== 'string') throw new Error('Unmatched tool result');
        // Calls with unparseable arguments are never executed: the host answers with a fixed error and no trace.
        if (call.input === INVALID) {
          if (!message.content.includes('Arguments JSON invalides')) throw new Error('Invalid tool arguments');
          pending.delete(message.tool_call_id);
          continue;
        }
        const item = { ...call, output: message.content };
        const existing = calls.get(message.tool_call_id);
        if (existing && JSON.stringify(existing) !== JSON.stringify(item)) throw new Error('Conflicting tool evidence');
        calls.set(message.tool_call_id, item);
        pending.delete(message.tool_call_id);
      }
    }
    if (pending.size) throw new Error('Incomplete tool conversation');
  }
  const captured = [...calls.values()];
  if (captured.length !== trace.length) throw new Error('Tool evidence count does not match host trace');
  if (trace.some(call => !['ok', 'error'].includes(call?.status))) throw new Error('Tool evidence does not match host trace');
  const remaining = new Set(captured);
  return trace.map(hostCall => {
    const candidates = [...remaining].filter(call => {
      if (call.name !== hostCall.name
          || (hostCall.path !== undefined && hostCall.path !== (call.input.path ?? call.input.agent))
          || (hostCall.query !== undefined && hostCall.query !== call.input.query)) return false;
      let output;
      try { output = JSON.parse(call.output); } catch { output = null; }
      if (hostCall.status === 'error') {
        return typeof hostCall.error === 'string' && output?.error === hostCall.error;
      }
      // Some host tools (e.g. update_todo_list) record no result: the name, path and query must still match.
      if (hostCall.result === undefined || hostCall.result === null) return true;
      if (typeof hostCall.result !== 'string') return false;
      const matches = text => typeof text === 'string' && (text === hostCall.result
        || (hostCall.truncated === true && hostCall.result.endsWith('…') && hostCall.result.length > 1
          && text.startsWith(hostCall.result.slice(0, -1))));
      return matches(call.output) || matches(output?.output);
    });
    if (!candidates.length || candidates.some(call => JSON.stringify(call) !== JSON.stringify(candidates[0]))) {
      throw new Error('Ambiguous or unmatched tool evidence');
    }
    const [call] = candidates;
    remaining.delete(call);
    return { ...call, status: hostCall.status };
  });
}
