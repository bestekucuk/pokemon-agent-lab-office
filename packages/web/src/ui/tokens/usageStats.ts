import {
  type TokenBudgets,
  type TokenCounts,
  totalTokens,
  type UsageReport,
  type UsageRow,
  type UsageTask,
} from '@agents-office/shared';

/** What the token board shows, worked out of the daemon's report (pure, no DOM). */

export const USAGE_FILTERS = ['task', 'session', 'today', '7d', '30d', 'all'] as const;
export type UsageFilter = (typeof USAGE_FILTERS)[number];

/** Session and task the board is about. */
export interface UsageFocus {
  sessionId: string | undefined;
  taskId: string | undefined;
}

export interface UsageSum {
  tokens: TokenCounts;
  total: number;
  /** Estimated API-equivalent dollars of the priced part. */
  costUsd: number;
  /** Answers whose model has no price: the estimate leaves them out. */
  unpriced: number;
  messages: number;
  models: string[];
  firstTs: string | undefined;
  lastTs: string | undefined;
}

export interface UsageGroup {
  key: string;
  sum: UsageSum;
}

export function sumRows(rows: readonly UsageRow[]): UsageSum {
  const tokens: TokenCounts = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 };
  const sum: UsageSum = {
    tokens,
    total: 0,
    costUsd: 0,
    unpriced: 0,
    messages: 0,
    models: [],
    firstTs: undefined,
    lastTs: undefined,
  };
  const models = new Map<string, number>();
  for (const row of rows) {
    tokens.input += row.tokens.input;
    tokens.output += row.tokens.output;
    tokens.cacheRead += row.tokens.cacheRead;
    tokens.cacheCreation += row.tokens.cacheCreation;
    sum.costUsd += row.costUsd;
    sum.unpriced += row.unpriced;
    sum.messages += row.messages;
    models.set(row.model, (models.get(row.model) ?? 0) + totalTokens(row.tokens));
    if (!sum.firstTs || Date.parse(row.firstTs) < Date.parse(sum.firstTs))
      sum.firstTs = row.firstTs;
    if (!sum.lastTs || Date.parse(row.lastTs) > Date.parse(sum.lastTs)) sum.lastTs = row.lastTs;
  }
  sum.total = totalTokens(tokens);
  sum.models = [...models].sort((a, b) => b[1] - a[1]).map(([model]) => model);
  return sum;
}

/** Rows grouped by `keyOf`, biggest first. Rows without a key are left out. */
export function groupRows(
  rows: readonly UsageRow[],
  keyOf: (row: UsageRow) => string | undefined,
): UsageGroup[] {
  const groups = new Map<string, UsageRow[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups]
    .map(([key, group]) => ({ key, sum: sumRows(group) }))
    .sort((a, b) => b.sum.total - a.sum.total || a.key.localeCompare(b.key));
}

/** `day` moved by `offset` days (`YYYY-MM-DD`, calendar arithmetic only). */
export function shiftDay(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function latestTask(report: UsageReport, sessionId: string): UsageTask | undefined {
  return report.tasks
    .filter((task) => task.sessionId === sessionId)
    .reduce<UsageTask | undefined>(
      (last, task) => (!last || Date.parse(task.startTs) >= Date.parse(last.startTs) ? task : last),
      undefined,
    );
}

/** The session given (or else the one used last) and its latest task. */
export function focusOf(report: UsageReport, sessionId?: string): UsageFocus {
  let last: UsageRow | undefined;
  if (sessionId === undefined) {
    for (const row of report.rows)
      if (!last || Date.parse(row.lastTs) > Date.parse(last.lastTs)) last = row;
  }
  const id = sessionId ?? last?.sessionId;
  return { sessionId: id, taskId: id === undefined ? undefined : latestTask(report, id)?.id };
}

export function filterRows(
  report: UsageReport,
  filter: UsageFilter,
  focus: UsageFocus,
): UsageRow[] {
  const { rows, today } = report;
  switch (filter) {
    case 'task':
      return focus.taskId === undefined ? [] : rows.filter((r) => r.taskId === focus.taskId);
    case 'session':
      return rows.filter((r) => r.sessionId === focus.sessionId);
    case 'today':
      return rows.filter((r) => r.day === today);
    case '7d':
    case '30d': {
      const from = shiftDay(today, filter === '7d' ? -6 : -29);
      return rows.filter((r) => r.day >= from && r.day <= today);
    }
    case 'all':
      return rows;
  }
}

/** Total of each of the last `count` days, oldest first; days without records are zero. */
export function dailyTotals(
  rows: readonly UsageRow[],
  today: string,
  count: number,
): { day: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.day, (totals.get(row.day) ?? 0) + totalTokens(row.tokens));
  return Array.from({ length: count }, (_, i) => {
    const day = shiftDay(today, i - count + 1);
    return { day, total: totals.get(day) ?? 0 };
  });
}

/** Subagents started by `agentId`, directly or through others. */
export function descendantsOf(report: UsageReport, agentId: string): Set<string> {
  const found = new Set<string>();
  const pending = [agentId];
  for (let parent = pending.pop(); parent !== undefined; parent = pending.pop()) {
    for (const agent of report.agents) {
      if (agent.parentAgentId !== parent || agent.id === agentId || found.has(agent.id)) continue;
      found.add(agent.id);
      pending.push(agent.id);
    }
  }
  return found;
}

export interface TaskMember {
  /** Undefined: the main agent. */
  agentId: string | undefined;
  /** Undefined: no usage record was found (never shown as zero). */
  sum: UsageSum | undefined;
}

export interface CharacterUsage {
  task: UsageTask | undefined;
  /** Used by the character itself in this task; undefined without records. */
  own: UsageSum | undefined;
  /** Used by the subagents under it. `undefined`: they exist, but have no records. */
  subagents: UsageSum | undefined;
  subagentCount: number;
  /** Both together; undefined when neither has records. */
  combined: UsageSum | undefined;
  /** Everybody who worked on the task, the main agent first. */
  members: TaskMember[];
  taskTotal: UsageSum;
  /** Something is known to be missing, so the totals are partial. */
  partial: boolean;
}

/**
 * What a character used in its current task. `liveAgentIds`: subagents of this session on screen
 * right now, so one whose records have not arrived yet makes the total partial instead of silently
 * smaller.
 */
export function characterUsage(
  report: UsageReport,
  character: { sessionId: string; agentId?: string | undefined },
  liveAgentIds: readonly string[] = [],
): CharacterUsage {
  const { sessionId, agentId } = character;
  const session = report.sessions.find((s) => s.id === sessionId);
  const inSession = report.rows.filter((r) => r.sessionId === sessionId);
  let task = latestTask(report, sessionId);
  if (agentId !== undefined) {
    // A subagent belongs to the task it worked on last, which may not be the newest one.
    const last = inSession
      .filter((r) => r.agentId === agentId && r.taskId !== undefined)
      .sort((a, b) => Date.parse(b.lastTs) - Date.parse(a.lastTs))[0];
    task = report.tasks.find((t) => t.id === last?.taskId) ?? task;
  }
  const rows = task ? inSession.filter((r) => r.taskId === task?.id) : [];
  const under = agentId === undefined ? undefined : descendantsOf(report, agentId);
  const isUnder = (id: string | undefined) =>
    id !== undefined && (under ? under.has(id) : id !== agentId);

  const recorded = new Set(rows.map((r) => r.agentId));
  // Live agents with records in an older task are not part of this one.
  const everRecorded = new Set(inSession.map((r) => r.agentId));
  const unrecorded = liveAgentIds.filter((id) => !everRecorded.has(id));
  const ids = [...new Set([...recorded, ...unrecorded])].filter((id) => id !== undefined);

  const own = rows.filter((r) => r.agentId === agentId);
  const subs = rows.filter((r) => isUnder(r.agentId));
  const subIds = ids.filter((id) => isUnder(id));
  const combined = [...own, ...subs];
  const members: TaskMember[] = ids
    .map((id) => {
      const mine = rows.filter((r) => r.agentId === id);
      return { agentId: id as string | undefined, sum: mine.length ? sumRows(mine) : undefined };
    })
    .sort((a, b) => (b.sum?.total ?? 0) - (a.sum?.total ?? 0));
  const lead = rows.filter((r) => r.agentId === undefined);
  return {
    task,
    own: own.length > 0 ? sumRows(own) : undefined,
    subagents: subs.length > 0 || subIds.length === 0 ? sumRows(subs) : undefined,
    subagentCount: subIds.length,
    combined: combined.length > 0 ? sumRows(combined) : undefined,
    members: [{ agentId: undefined, sum: lead.length ? sumRows(lead) : undefined }, ...members],
    taskTotal: sumRows(rows),
    partial:
      !report.ready ||
      session === undefined ||
      session.missing > 0 ||
      task === undefined ||
      own.length === 0 ||
      unrecorded.length > 0,
  };
}

/** True when the totals of `rows` are known to miss something. */
export function isPartial(report: UsageReport, rows: readonly UsageRow[]): boolean {
  const sessions = new Set(rows.map((r) => r.sessionId));
  return !report.ready || report.sessions.some((s) => s.missing > 0 && sessions.has(s.id));
}

export type EnergyLevel = 'low' | 'mid' | 'high';
export interface Energy {
  /** Share of the budget that is used; above 1 when it is exceeded. */
  ratio: number;
  level: EnergyLevel;
}

/** Green up to 50 %, yellow up to 80 %, red above. Only a color: nothing is ever stopped. */
export function energyOf(used: number, budget: number | undefined): Energy | undefined {
  if (budget === undefined || budget <= 0) return undefined;
  const ratio = used / budget;
  return { ratio, level: ratio <= 0.5 ? 'low' : ratio <= 0.8 ? 'mid' : 'high' };
}

export const budgetOf = (budgets: TokenBudgets, agentId: string | undefined): number | undefined =>
  agentId === undefined ? budgets.leadTask : budgets.agentTask;

/** `claude-opus-5-5-20260101` -> `Opus 5.5`. */
export function modelName(model: string): string {
  const match = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[.*\])?$/.exec(model);
  if (!match) return model;
  const [, family = '', major, minor] = match;
  return `${family[0]?.toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}`;
}
