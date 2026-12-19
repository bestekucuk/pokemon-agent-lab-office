import {
  costOf,
  type UsageEntry as Entry,
  type Prices,
  type TokenCounts,
  type UsageAgent,
  type UsageRow,
  type UsageSession,
  type UsageTask,
} from '@agents-office/shared';
import {
  baseName,
  contentBlocks,
  getNumber,
  getObject,
  getString,
  isObject,
  type JsonObject,
  parseJsonLine,
  userText,
} from '../normalizer/records';
import { truncate } from '../normalizer/summary';

const TITLE_MAX = 90;
const DESCRIPTION_MAX = 90;

type EntryOf<K extends Entry['k']> = Extract<Entry, { k: K }>;
type Message = EntryOf<'message'>;

/** Reading position of one transcript: which request its next answers belong to. */
export interface TranscriptCursor {
  sessionId: string;
  /** Set for `subagents/agent-<id>.jsonl`. */
  agentId?: string;
  taskId?: string;
  /** Model of the last call sent (only in `model-calls`). */
  model?: string;
}

// --- reading records -------------------------------------------------------------------------

const count = (record: JsonObject, key: string): number | undefined => {
  const value = getNumber(record, key);
  return value !== undefined && Number.isInteger(value) && value >= 0 ? value : undefined;
};

/** The words the user wrote, without the blocks tools wrap around them. */
export function taskTitle(text: string): string {
  const cited = [...text.matchAll(/<cited\b[^>]*author="user"[^>]*>([\s\S]*?)<\/cited>/g)];
  const own = cited[cited.length - 1]?.[1] ?? text;
  const clean = own
    .replace(/<(system-reminder|local-command-\w+)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<\/?[a-z][\w-]*(?:\s[^>]*)?>/gi, ' ');
  return truncate(clean, TITLE_MAX);
}

/** A new request of the user, as opposed to a tool result, a reminder or a notification. */
function isRequest(record: JsonObject): boolean {
  if (record.isMeta === true || record.isCompactSummary === true) return false;
  if (record.isVisibleInTranscriptOnly === true) return false;
  const origin = getObject(record, 'origin');
  if (origin && origin.kind !== 'human') return false;
  return !contentBlocks(record).some((block) => block.type === 'tool_result');
}

const dayFormats = new Map<string, Intl.DateTimeFormat>();
/** Local day (`YYYY-MM-DD`) of a moment. */
export function localDay(ts: string | number, timeZone?: string): string {
  const key = timeZone ?? '';
  let format = dayFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...(timeZone ? { timeZone } : {}),
    });
    dayFormats.set(key, format);
  }
  return format.format(new Date(ts));
}

/** Lines worth parsing. JSON escapes quotes inside strings, so a match is a real field. */
export function isUsageLine(line: string): boolean {
  if (line.includes('"type":"assistant"')) return true;
  return line.includes('"type":"user"') && !line.includes('"type":"tool_result"');
}

/**
 * Every token the transcripts report, counted once. The same answer is written several times (one
 * line per content block) and copied into other files when a session is resumed: the message id
 * decides. Totals that tools report about a subagent are never read, since the subagent's own
 * transcript already has them.
 */
export class UsageLedger {
  private readonly messages = new Map<string, Message>();
  private readonly tasks = new Map<string, EntryOf<'task'>>();
  private readonly turns = new Map<string, EntryOf<'turn'>>();
  private readonly agents = new Map<string, EntryOf<'agent'>>();
  private readonly sessions = new Map<string, EntryOf<'session'>>();
  /** Tool call that started a subagent -> the subagent that made it (if not the main agent). */
  private readonly callers = new Map<string, string | undefined>();
  private readonly toolUseOfAgent = new Map<string, string>();
  private readonly dirty = new Map<string, Entry>();
  revision = 0;

  constructor(private readonly timeZone?: string) {}

  /** Entries changed since the last call, ready to be stored. */
  takeChanges(): Entry[] {
    const changes = [...this.dirty.values()];
    this.dirty.clear();
    return changes;
  }

  /** Entries that could not be stored: they go with the next ones. */
  keepChanges(entries: Entry[]): void {
    for (const entry of entries) {
      const key = `${entry.k}:${entry.id}`;
      if (!this.dirty.has(key)) this.dirty.set(key, entry);
    }
  }

  /** Puts a stored entry back. */
  restore(entry: Entry): void {
    if (entry.k === 'message') this.messages.set(entry.id, entry);
    else if (entry.k === 'task') this.tasks.set(entry.id, entry);
    else if (entry.k === 'turn') this.turns.set(entry.id, entry);
    else if (entry.k === 'agent') this.agents.set(entry.id, entry);
    else this.sessions.set(entry.id, entry);
    this.revision += 1;
  }

  ingestLine(cursor: TranscriptCursor, line: string): void {
    if (!isUsageLine(line)) return;
    const record = parseJsonLine(line);
    if (!record) return;
    if (record.type === 'user') this.ingestUser(cursor, record);
    else if (record.type === 'assistant') this.ingestAssistant(cursor, record);
  }

  /**
   * `subagents/model-calls/`: calls Claude Code makes on its own to summarize a long conversation.
   * They use tokens like any other and are in no transcript. One line says what was sent (with the
   * model), a later one what came back (with the usage).
   */
  ingestCallLine(cursor: TranscriptCursor, line: string): void {
    const record = parseJsonLine(line);
    if (!record) return;
    const prompt = getString(record, 'promptId');
    if (prompt) cursor.taskId = prompt;
    const call = getObject(record, 'attachment');
    if (call?.type !== 'model_call') return;
    const sent = getObject(call, 'sent');
    const came = getObject(call, 'came');
    if (sent) cursor.model = getString(sent, 'model');
    if (!came || came.isAnswered === false) return;
    const session = getString(record, 'sessionId') ?? cursor.sessionId;
    this.noteSession(session, record);
    this.addUsage(session, cursor, {
      id: getString(came, 'requestId'),
      fallbackId: getString(record, 'uuid'),
      ts: getString(record, 'timestamp'),
      model: cursor.model,
      usage: getObject(came, 'usage'),
    });
  }

  /** `agent-<id>.meta.json`: what the subagent is and which call started it. */
  ingestMeta(sessionId: string, agentId: string, input: unknown): void {
    const meta = isObject(input) ? input : {};
    const toolUse = getString(meta, 'toolUseId');
    if (toolUse) this.toolUseOfAgent.set(agentId, toolUse);
    const parent =
      (toolUse ? this.callers.get(toolUse) : undefined) ?? this.agents.get(agentId)?.parent;
    this.put(this.agents, {
      k: 'agent',
      id: agentId,
      session: sessionId,
      type: getString(meta, 'agentType') ?? '',
      description: truncate(getString(meta, 'description') ?? '', DESCRIPTION_MAX),
      ...(parent ? { parent } : {}),
    });
  }

  private put<T extends Entry>(map: Map<string, T>, entry: T): void {
    const before = map.get(entry.id);
    if (before && JSON.stringify(before) === JSON.stringify(entry)) return;
    map.set(entry.id, entry);
    this.dirty.set(`${entry.k}:${entry.id}`, entry);
    this.revision += 1;
  }

  private ingestUser(cursor: TranscriptCursor, record: JsonObject): void {
    const prompt = getString(record, 'promptId') ?? getString(record, 'uuid');
    if (!prompt) return;
    if (cursor.agentId !== undefined) {
      // A subagent's turns carry the id of the request they were started for.
      cursor.taskId = prompt;
      return;
    }
    const session = getString(record, 'sessionId') ?? cursor.sessionId;
    const text = userText(record);
    const ts = getString(record, 'timestamp');
    if (text && ts && isRequest(record)) {
      if (!this.tasks.has(prompt)) {
        const title = taskTitle(text);
        this.put(this.tasks, { k: 'task', id: prompt, session, title, ts, done: false });
      }
      cursor.taskId = prompt;
    } else if (cursor.taskId !== undefined && !this.tasks.has(prompt) && !this.turns.has(prompt)) {
      this.put(this.turns, { k: 'turn', id: prompt, task: cursor.taskId });
    }
  }

  private ingestAssistant(cursor: TranscriptCursor, record: JsonObject): void {
    const message = getObject(record, 'message');
    if (!message) return;
    for (const block of contentBlocks(record)) {
      if (block.type !== 'tool_use' || (block.name !== 'Agent' && block.name !== 'Task')) continue;
      const id = getString(block, 'id');
      if (id) this.noteCaller(id, cursor.agentId);
    }
    const session = getString(record, 'sessionId') ?? cursor.sessionId;
    this.noteSession(session, record);
    const model = getString(message, 'model');
    // Local notices (for example an interrupted request): the model was never called.
    if (model === '<synthetic>') return;
    this.addUsage(session, cursor, {
      id: getString(message, 'id'),
      fallbackId: getString(record, 'uuid'),
      ts: getString(record, 'timestamp'),
      model,
      usage: getObject(message, 'usage'),
    });
    if (cursor.agentId === undefined && cursor.taskId) {
      const task = this.tasks.get(cursor.taskId);
      const done = getString(message, 'stop_reason') === 'end_turn';
      if (task && task.done !== done) this.put(this.tasks, { ...task, done });
    }
  }

  private noteSession(session: string, record: JsonObject): void {
    if (this.sessions.has(session)) return;
    const project = baseName(getString(record, 'cwd') ?? '');
    this.put(this.sessions, { k: 'session', id: session, project, missing: [] });
  }

  private addUsage(
    session: string,
    cursor: TranscriptCursor,
    answer: {
      id: string | undefined;
      fallbackId: string | undefined;
      ts: string | undefined;
      model: string | undefined;
      usage: JsonObject | undefined;
    },
  ): void {
    const { id, fallbackId, ts, model, usage } = answer;
    const input = usage && count(usage, 'input_tokens');
    const output = usage && count(usage, 'output_tokens');
    if (!id || !ts || !model || !usage || input === undefined || output === undefined) {
      this.noteMissing(session, id ?? fallbackId);
      return;
    }
    const split = getObject(usage, 'cache_creation');
    const next: Message = {
      k: 'message',
      id,
      session,
      ...(cursor.agentId ? { agent: cursor.agentId } : {}),
      ...(cursor.taskId ? { task: cursor.taskId } : {}),
      model,
      ts,
      input,
      output,
      cacheRead: count(usage, 'cache_read_input_tokens') ?? 0,
      cacheCreation: count(usage, 'cache_creation_input_tokens') ?? 0,
      cacheCreation1h: (split && count(split, 'ephemeral_1h_input_tokens')) ?? 0,
      fast: usage.speed === 'fast',
    };
    const before = this.messages.get(id);
    // A repeated answer replaces itself: counts only grow while it is being written.
    this.put(
      this.messages,
      before
        ? {
            ...before,
            input: Math.max(before.input, next.input),
            output: Math.max(before.output, next.output),
            cacheRead: Math.max(before.cacheRead, next.cacheRead),
            cacheCreation: Math.max(before.cacheCreation, next.cacheCreation),
            cacheCreation1h: Math.max(before.cacheCreation1h, next.cacheCreation1h),
          }
        : next,
    );
  }

  private noteCaller(toolUseId: string, agentId: string | undefined): void {
    if (this.callers.has(toolUseId)) return;
    this.callers.set(toolUseId, agentId);
    if (!agentId) return;
    for (const [child, toolUse] of this.toolUseOfAgent) {
      const agent = toolUse === toolUseId ? this.agents.get(child) : undefined;
      if (agent) this.put(this.agents, { ...agent, parent: agentId });
    }
  }

  private noteMissing(sessionId: string, id: string | undefined): void {
    const session = this.sessions.get(sessionId);
    if (!session || !id || session.missing.includes(id)) return;
    this.put(this.sessions, { ...session, missing: [...session.missing, id] });
  }

  private taskOf(message: Message): string | undefined {
    if (!message.task) return undefined;
    const task = this.turns.get(message.task)?.task ?? message.task;
    return this.tasks.has(task) ? task : undefined;
  }

  /** Everything, grouped so that no token is in two rows. */
  report(prices: Prices | undefined): {
    rows: UsageRow[];
    tasks: UsageTask[];
    agents: UsageAgent[];
    sessions: UsageSession[];
  } {
    const rows = new Map<string, UsageRow>();
    const kinds: (keyof TokenCounts)[] = ['input', 'output', 'cacheRead', 'cacheCreation'];
    for (const m of this.messages.values()) {
      const taskId = this.taskOf(m);
      const day = localDay(m.ts, this.timeZone);
      const key = [m.session, m.agent ?? '', taskId ?? '', day, m.model].join('\n');
      let row = rows.get(key);
      if (!row) {
        row = {
          sessionId: m.session,
          ...(m.agent ? { agentId: m.agent } : {}),
          ...(taskId ? { taskId } : {}),
          day,
          model: m.model,
          messages: 0,
          tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
          costUsd: 0,
          unpriced: 0,
          firstTs: m.ts,
          lastTs: m.ts,
        };
        rows.set(key, row);
      }
      row.messages += 1;
      for (const kind of kinds) row.tokens[kind] += m[kind];
      const cost = costOf(m, prices);
      if (cost === undefined) row.unpriced += 1;
      else row.costUsd += cost;
      if (Date.parse(m.ts) < Date.parse(row.firstTs)) row.firstTs = m.ts;
      if (Date.parse(m.ts) > Date.parse(row.lastTs)) row.lastTs = m.ts;
    }
    return {
      rows: [...rows.values()],
      tasks: [...this.tasks.values()].map((t) => ({
        id: t.id,
        sessionId: t.session,
        title: t.title,
        startTs: t.ts,
        done: t.done,
      })),
      agents: [...this.agents.values()].map((a) => ({
        id: a.id,
        sessionId: a.session,
        agentType: a.type,
        description: a.description,
        ...(a.parent ? { parentAgentId: a.parent } : {}),
      })),
      sessions: [...this.sessions.values()].map((s) => ({
        id: s.id,
        projectName: s.project,
        missing: s.missing.filter((id) => !this.messages.has(id)).length,
      })),
    };
  }
}
