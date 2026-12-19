import { z } from 'zod';
import { IsoTimestampSchema } from './events';

// ---------------------------------------------------------------------------
// Token usage report (daemon `GET /usage` -> web). Built only from the usage records Claude Code
// writes in its transcripts. It is cumulative consumption, never context window utilization.
// ---------------------------------------------------------------------------

const Count = z.number().int().nonnegative();

/** The four kinds of tokens, never lumped together: they have different prices. */
export const TokenCountsSchema = z.object({
  input: Count,
  output: Count,
  cacheRead: Count,
  cacheCreation: Count,
});
export type TokenCounts = z.infer<typeof TokenCountsSchema>;

/** Usage of one actor in one task, on one local day, with one model. Rows never overlap. */
export const UsageRowSchema = z.object({
  sessionId: z.string().min(1),
  /** Absent: the main agent of the session. */
  agentId: z.string().min(1).optional(),
  /** Absent: the record could not be tied to a task (it only counts for the session). */
  taskId: z.string().min(1).optional(),
  /** Local day, `YYYY-MM-DD`. */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  model: z.string().min(1),
  messages: Count,
  tokens: TokenCountsSchema,
  /** API-equivalent price of the messages whose model has a price. An estimate, not a bill. */
  costUsd: z.number().nonnegative(),
  /** Messages left out of `costUsd` because their model has no price. */
  unpriced: Count,
  firstTs: IsoTimestampSchema,
  lastTs: IsoTimestampSchema,
});
export type UsageRow = z.infer<typeof UsageRowSchema>;

/** A task is one request of the user: everything done until the next one belongs to it. */
export const UsageTaskSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  title: z.string(),
  startTs: IsoTimestampSchema,
  /** The main agent closed its answer (`end_turn`). */
  done: z.boolean(),
});
export type UsageTask = z.infer<typeof UsageTaskSchema>;

export const UsageAgentSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  agentType: z.string(),
  description: z.string(),
  parentAgentId: z.string().min(1).optional(),
});
export type UsageAgent = z.infer<typeof UsageAgentSchema>;

export const UsageSessionSchema = z.object({
  id: z.string().min(1),
  projectName: z.string(),
  /** Answers found in the transcripts without readable usage: the totals miss them. */
  missing: Count,
});
export type UsageSession = z.infer<typeof UsageSessionSchema>;

/** Optional limits, in total tokens. They only color the bars: nothing is ever stopped. */
export const TokenBudgetsSchema = z.looseObject({
  /** One main agent in one task. */
  leadTask: z.number().positive().optional(),
  /** One subagent in one task. */
  agentTask: z.number().positive().optional(),
  session: z.number().positive().optional(),
  day: z.number().positive().optional(),
});
export type TokenBudgets = z.infer<typeof TokenBudgetsSchema>;

export const UsageReportSchema = z.object({
  version: z.string(),
  /** False while the transcripts are being read for the first time. */
  ready: z.boolean(),
  today: z.string(),
  rows: z.array(UsageRowSchema),
  tasks: z.array(UsageTaskSchema),
  agents: z.array(UsageAgentSchema),
  sessions: z.array(UsageSessionSchema),
  budgets: TokenBudgetsSchema,
  /** Date of the price list; absent when there is none. */
  pricesAsOf: z.string().optional(),
  /** Invented data of `?demo`. */
  sample: z.boolean().optional(),
});
export type UsageReport = z.infer<typeof UsageReportSchema>;

/** Validates a usage report. Never throws. */
export function parseUsageReport(input: unknown) {
  return UsageReportSchema.safeParse(input);
}

export const totalTokens = (t: TokenCounts): number =>
  t.input + t.output + t.cacheRead + t.cacheCreation;
