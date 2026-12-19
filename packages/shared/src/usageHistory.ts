import { z } from 'zod';

/** Lines of the token board's own history file (`history.jsonl`): the last line of an id wins. */

const Count = z.number().int().nonnegative();
const MessageSchema = z.object({
  k: z.literal('message'),
  id: z.string().min(1),
  session: z.string().min(1),
  agent: z.string().min(1).optional(),
  task: z.string().min(1).optional(),
  model: z.string().min(1),
  ts: z.iso.datetime({ offset: true }),
  input: Count,
  output: Count,
  cacheRead: Count,
  cacheCreation: Count,
  cacheCreation1h: Count,
  fast: z.boolean(),
});
const TaskSchema = z.object({
  k: z.literal('task'),
  id: z.string().min(1),
  session: z.string().min(1),
  title: z.string(),
  ts: z.iso.datetime({ offset: true }),
  done: z.boolean(),
});
/** A turn that continues a task (for example after a notification). */
const TurnSchema = z.object({ k: z.literal('turn'), id: z.string().min(1), task: z.string() });
const AgentSchema = z.object({
  k: z.literal('agent'),
  id: z.string().min(1),
  session: z.string().min(1),
  type: z.string(),
  description: z.string(),
  parent: z.string().min(1).optional(),
});
const SessionSchema = z.object({
  k: z.literal('session'),
  id: z.string().min(1),
  project: z.string(),
  missing: z.array(z.string()),
});
export const UsageEntrySchema = z.discriminatedUnion('k', [
  MessageSchema,
  TaskSchema,
  TurnSchema,
  AgentSchema,
  SessionSchema,
]);
export type UsageEntry = z.infer<typeof UsageEntrySchema>;
