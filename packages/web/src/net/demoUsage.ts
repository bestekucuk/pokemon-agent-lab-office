import type { UsageReport, UsageRow, UsageTask } from '@agents-office/shared';
import { shiftDay } from '../ui/tokens/usageStats';
import type { OfficeClient } from './officeClient';

const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
const HISTORY_DAYS = 30;

/** `?demo`: invented usage for the invented office. The board labels it as sample data. */
export function startDemoUsage(
  client: OfficeClient,
  onReport: (report: UsageReport) => void,
): () => void {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dayOf = (date: Date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const today = dayOf(new Date());
  const rows = new Map<string, UsageRow>();
  const tasks = new Map<string, UsageTask>();

  const add = (
    key: string,
    base: Pick<UsageRow, 'sessionId' | 'day' | 'model'> & { agentId?: string; taskId: string },
    input: number,
    output: number,
    ts: string,
  ) => {
    const row = rows.get(key) ?? {
      ...base,
      messages: 0,
      tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
      costUsd: 0,
      unpriced: 0,
      firstTs: ts,
      lastTs: ts,
    };
    row.messages += 1;
    row.tokens.input += Math.round(input * 0.1);
    row.tokens.cacheRead += Math.round(input * 0.7);
    row.tokens.cacheCreation += Math.round(input * 0.2);
    row.tokens.output += output;
    row.costUsd += (input * 2 + output * 20) / 1e6;
    row.lastTs = ts;
    rows.set(key, row);
  };

  for (let i = 1; i < HISTORY_DAYS; i += 1) {
    const day = shiftDay(today, -i);
    const ts = `${day}T09:00:00.000Z`;
    const taskId = `demo-old-${i % 9}`;
    tasks.set(taskId, {
      id: taskId,
      sessionId: 'demo-old',
      title: `Örnek görev ${(i % 9) + 1}`,
      startTs: ts,
      done: true,
    });
    const size = 60_000 + ((i * 7919) % 11) * 45_000;
    const model = MODELS[i % MODELS.length] as string;
    add(`old-${i}`, { sessionId: 'demo-old', taskId, day, model }, size, size / 20, ts);
  }

  const offEvent = client.on('event', (event) => {
    if (event.type !== 'usage') return;
    const model = client.getModel();
    const agent = model.agents[event.actorId];
    const sessionId = agent?.sessionId ?? event.actorId;
    const taskId = `${sessionId}-task`;
    tasks.set(taskId, {
      id: taskId,
      sessionId,
      title: model.sessions[sessionId]?.lastPromptSummary ?? '',
      startTs: tasks.get(taskId)?.startTs ?? event.ts,
      done: false,
    });
    const base = {
      sessionId,
      taskId,
      day: today,
      model: MODELS[agent ? 1 : 0] as string,
      ...(agent ? { agentId: agent.id } : {}),
    };
    add(event.actorId, base, event.inputTokens, event.outputTokens, event.ts);
  });

  let version = 0;
  const publish = () => {
    version += 1;
    const model = client.getModel();
    const agents = new Set([...rows.values()].map((row) => row.agentId));
    onReport({
      version: `demo-${version}`,
      ready: true,
      today,
      rows: [...rows.values()].map((row) => ({ ...row, tokens: { ...row.tokens } })),
      tasks: [...tasks.values()],
      agents: Object.values(model.agents)
        .filter((agent) => agents.has(agent.id))
        .map(({ id, sessionId, agentType, description }) => ({
          id,
          sessionId,
          agentType,
          description,
        })),
      sessions: [
        { id: 'demo-old', projectName: 'demo', missing: 0 },
        ...Object.values(model.sessions).map(({ id, projectId }) => ({
          id,
          projectName: model.projects[projectId]?.name ?? '',
          missing: 0,
        })),
      ],
      budgets: { leadTask: 120_000, agentTask: 40_000 },
      sample: true,
    });
  };
  publish();
  const timer = setInterval(publish, 2000);
  return () => {
    clearInterval(timer);
    offEvent();
  };
}
