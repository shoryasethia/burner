function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

const usageFields = ['input_tokens', 'cached_input_tokens', 'cache_write_input_tokens', 'output_tokens'];

function usageDelta(total, previous, last) {
  if (!total) return last;
  if (!previous || count(total.input_tokens) < count(previous.input_tokens)
    || count(total.output_tokens) < count(previous.output_tokens)) return last ?? total;
  return Object.fromEntries(usageFields.map((key) => [key, count(total[key]) - count(previous[key])]));
}

function promptText(content) {
  return Array.isArray(content) ? content.map((part) => part.text ?? '').join('\n') : content;
}

export function readCodexTranscript(text, file, digest) {
  const turns = [];
  const responsePrompts = [];
  const responseIds = new Set();
  let model = 'unknown';
  let provider = 'openai';
  let hasMetadata = false;
  let previousTotal;
  let hasUsageRecords = false;

  function addPrompt(target, text, timestamp) {
    if (typeof text !== 'string' || !text.trim()) return;
    if (/^\s*<(environment_context|user_instructions|system-reminder)\b/.test(text)) return;
    target.push({ text: text.slice(0, 2000), timestamp });
  }

  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const payload = entry?.payload;
    if (!payload) continue;
    const timestamp = Number.isFinite(Date.parse(entry.timestamp)) ? entry.timestamp : null;

    if (entry.type === 'session_meta' && !hasMetadata) {
      hasMetadata = true;
      digest.cwd = payload.cwd ?? null;
      digest.gitBranch = payload.git?.branch ?? null;
      provider = payload.model_provider ?? provider;
      model = payload.model ?? model;
    } else if (entry.type === 'turn_context') {
      digest.cwd ??= payload.cwd ?? null;
      model = payload.model ?? model;
    } else if (entry.type === 'event_msg' && payload.type === 'user_message') {
      addPrompt(digest.prompts, payload.message, timestamp);
    } else if (entry.type === 'event_msg' && payload.type === 'item_completed' && payload.item?.type === 'UserMessage') {
      addPrompt(digest.prompts, promptText(payload.item.content), timestamp);
    } else if (entry.type === 'response_item') {
      if (payload.type === 'message' && payload.role === 'user') {
        addPrompt(responsePrompts, promptText(payload.content), timestamp);
      } else if (['function_call', 'custom_tool_call', 'web_search_call'].includes(payload.type)) {
        if (payload.name || payload.type === 'web_search_call') digest.tools.push(payload.name ?? 'WebSearch');
      }
    }

    let usage;
    let requestId;
    let requestModel = model;
    if (entry.type === 'token_usage_record' && payload.usage) {
      hasUsageRecords = true;
      requestId = payload.response_id ? `codex:${payload.response_id}` : null;
      usage = payload.usage;
      requestModel = payload.model ?? model;
    } else if (!hasUsageRecords && entry.type === 'event_msg' && payload.type === 'token_count' && payload.info) {
      // Newer rollouts also emit these snapshots after usage records. On older
      // rollouts, rate-limit updates can repeat a snapshot without a request.
      const { total_token_usage: total, last_token_usage: last } = payload.info;
      usage = usageDelta(total, previousTotal, last);
      previousTotal = total ?? previousTotal;
    }
    if (!usage || (requestId && responseIds.has(requestId))) continue;

    const input = count(usage.input_tokens);
    const cacheRead = Math.min(input, count(usage.cached_input_tokens));
    const cacheWrite5m = Math.min(input - cacheRead, count(usage.cache_write_input_tokens));
    const output = count(usage.output_tokens);
    if (!(input || output)) continue;
    if (requestId) responseIds.add(requestId);
    turns.push({
      requestId: requestId ?? `${file}#${turns.length}`,
      model: requestModel, timestamp, input: input - cacheRead - cacheWrite5m,
      output, cacheRead, cacheWrite5m, cacheWrite1h: 0, unreported: false,
    });
  }
  if (!digest.prompts.length) digest.prompts = responsePrompts;
  return { turns, publicPricing: provider === 'openai' };
}
