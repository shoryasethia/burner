import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { CLAUDE_HOME, CODEX_HOME } from './config.js';

function claudeProjectsRoot(claudeHome = CLAUDE_HOME) {
  return path.join(claudeHome, 'projects');
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      out.push(full);
    }
  }
  return out;
}

// Each "agent-<hash>.jsonl" subagent transcript has a sibling
// "agent-<hash>.meta.json" naming its agent type and task description —
// that's what lets a receipt break subagent cost down by type instead of
// lumping every subagent run together.
function readSubagentMeta(subagentFile) {
  const metaPath = subagentFile.replace(/\.jsonl$/, '.meta.json');
  if (!existsSync(metaPath)) return null;
  try {
    return JSON.parse(readFileSync(metaPath, 'utf-8'));
  } catch {
    return null;
  }
}

// Claude Code's sidecar has drifted field names; fall back to a neutral label
// instead of printing "unknown" on every receipt.
export function resolveSubagentType(meta) {
  if (!meta || typeof meta !== 'object') return 'Subagent';
  const raw =
    meta.agentType ?? meta.agent_type ?? meta.subagentType ?? meta.subagent_type
    ?? meta.type ?? meta.kind ?? null;
  if (raw == null || raw === '') return 'Subagent';
  const s = String(raw).trim();
  if (!s || s.toLowerCase() === 'unknown') return 'Subagent';
  return s;
}

// A session's human-readable name isn't the UUID filename — Claude Code
// logs it as a "custom-title" event when the user runs /rename, falling
// back to the auto-generated "slug" (e.g. "wise-bubbling-wadler") that's
// stamped on every line. Either one should be usable to find a session.
function readSessionTitle(mainFile) {
  let text;
  try {
    text = readFileSync(mainFile, 'utf-8');
  } catch {
    return null;
  }
  let title = null;
  let slug = null;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    if (!slug) {
      const slugMatch = line.match(/"slug":"([^"]*)"/);
      if (slugMatch) slug = slugMatch[1];
    }
    if (line.includes('"type":"custom-title"')) {
      try {
        const parsed = JSON.parse(line);
        if (parsed.customTitle) title = parsed.customTitle;
      } catch {
        // ignore malformed line
      }
    }
  }
  return { title, slug };
}

// A session is identified by its top-level "<sessionId>.jsonl" file. Any
// "<sessionId>/subagents/agent-*.jsonl" files sit alongside it and are
// billed separately by the API, so their cost is real but attributed back
// to the parent session rather than shown as their own session.
export function discoverClaudeSessions(claudeHome, { skipTitles = false } = {}) {
  const root = claudeProjectsRoot(claudeHome);
  const files = walk(root);

  const sessions = new Map();

  for (const file of files) {
    const rel = path.relative(root, file);
    const parts = rel.split(path.sep);
    const project = parts[0];
    const isSubagent = parts.includes('subagents');
    const sessionId = isSubagent ? parts[1] : path.basename(file, '.jsonl');

    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, { sessionId, project, mainFile: null, subagentFiles: [] });
    }
    const entry = sessions.get(sessionId);
    if (isSubagent) {
      entry.subagentFiles.push({ file, meta: readSubagentMeta(file) });
    } else {
      entry.mainFile = file;
    }
  }

  // Drop entries that only have subagent files but never got a parent
  // transcript picked up (shouldn't normally happen, but be defensive).
  const result = [...sessions.values()].filter((s) => s.mainFile);

  for (const s of result) {
    const stat = statSync(s.mainFile, { throwIfNoEntry: false });
    if (!stat) continue;
    s.mtime = stat.mtimeMs;
    if (skipTitles) continue;
    const { title, slug } = readSessionTitle(s.mainFile) ?? {};
    s.customTitle = title ?? null;
    s.slug = slug ?? null;
    s.title = title || slug || null;
  }

  result.sort((a, b) => b.mtime - a.mtime);
  return result.filter(s => s.mtime != null);
}

export function discoverSessions(claudeHome, codexHome = CODEX_HOME, options) {
  const titles = new Map();
  try {
    for (const line of readFileSync(path.join(codexHome, 'session_index.jsonl'), 'utf8').split('\n')) {
      try {
        const row = JSON.parse(line);
        if (typeof row.thread_name === 'string' && row.thread_name.trim()) titles.set(row.id, row.thread_name);
      } catch { /* skip incomplete lines */ }
    }
  } catch { /* the index is optional */ }

  const codex = new Map();
  for (const dir of ['sessions', 'archived_sessions']) {
    for (const file of walk(path.join(codexHome, dir))) {
      const match = path.basename(file).match(/^rollout-.*-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/i);
      if (!match) continue;
      const sessionId = match[1].toLowerCase();
      const mtime = statSync(file, { throwIfNoEntry: false })?.mtimeMs;
      if (mtime == null || (codex.get(sessionId)?.mtime ?? -Infinity) >= mtime) continue;
      const title = titles.get(sessionId) ?? null;
      codex.set(sessionId, { sessionId, agent: 'codex', title, customTitle: title, mainFile: file, subagentFiles: [], mtime });
    }
  }
  return [...discoverClaudeSessions(claudeHome, options), ...codex.values()].sort((a, b) => b.mtime - a.mtime);
}

export function findSession(idOrPrefix) {
  const all = discoverSessions();
  const needle = idOrPrefix.toLowerCase();
  return (
    all.find((s) => s.sessionId === idOrPrefix) ||
    all.find((s) => s.title?.toLowerCase() === needle) ||
    all.find((s) => s.sessionId.startsWith(idOrPrefix))
  );
}

export function latestSession() {
  return discoverSessions()[0] ?? null;
}
