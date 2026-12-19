import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { costOf, type Prices, parseUsageReport, totalTokens } from '@agents-office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDaemon } from '../src/server';
import { createUsageService, taskTitle, UsageLedger } from '../src/usage';

const user = (promptId: string, text: string, extra: object = {}) =>
  JSON.stringify({
    type: 'user',
    sessionId: 's1',
    promptId,
    uuid: `u-${promptId}`,
    timestamp: '2026-12-19T10:00:00.000Z',
    message: { role: 'user', content: text },
    ...extra,
  });
const answer = (id: string, tokens: [number, number, number, number], extra: object = {}) =>
  JSON.stringify({
    type: 'assistant',
    sessionId: 's1',
    cwd: 'C:\\work\\shop',
    timestamp: '2026-12-19T10:01:00.000Z',
    message: {
      id,
      model: 'claude-opus-5-5',
      stop_reason: 'end_turn',
      content: [],
      usage: {
        input_tokens: tokens[0],
        output_tokens: tokens[1],
        cache_read_input_tokens: tokens[2],
        cache_creation_input_tokens: tokens[3],
      },
      ...extra,
    },
  });
const sum = (ledger: UsageLedger) =>
  ledger.report(undefined).rows.reduce((n, row) => n + totalTokens(row.tokens), 0);

describe('UsageLedger', () => {
  it('counts a repeated answer once, also when another file has a copy', () => {
    const ledger = new UsageLedger('UTC');
    const first = { sessionId: 's1' };
    const copy = { sessionId: 's2' };
    for (const cursor of [first, first, copy]) {
      ledger.ingestLine(cursor, user('p1', 'Fix login'));
      ledger.ingestLine(cursor, answer('m1', [1, 2, 3, 4]));
    }
    const { rows } = ledger.report(undefined);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      sessionId: 's1',
      taskId: 'p1',
      day: '2026-12-19',
      messages: 1,
      tokens: { input: 1, output: 2, cacheRead: 3, cacheCreation: 4 },
    });
  });

  it('follows an answer that grows while it is written', () => {
    const ledger = new UsageLedger('UTC');
    const cursor = { sessionId: 's1' };
    ledger.ingestLine(cursor, answer('m1', [1, 2, 0, 0]));
    ledger.ingestLine(cursor, answer('m1', [1, 9, 0, 0]));
    expect(sum(ledger)).toBe(10);
  });

  it('keeps a subagent apart from its parent, in the same task, and ignores reported totals', () => {
    const ledger = new UsageLedger('UTC');
    const lead = { sessionId: 's1' };
    ledger.ingestLine(lead, user('p1', 'Fix login'));
    ledger.ingestLine(
      lead,
      answer('m1', [10, 0, 0, 0], { content: [{ type: 'tool_use', name: 'Agent', id: 't1' }] }),
    );
    ledger.ingestLine(
      lead,
      JSON.stringify({
        type: 'user',
        sessionId: 's1',
        promptId: 'p1',
        message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] },
        toolUseResult: { totalTokens: 99999, usage: { input_tokens: 99999, output_tokens: 1 } },
      }),
    );
    ledger.ingestMeta('s1', 'a1', { agentType: 'Explore', description: 'Look', toolUseId: 't1' });
    const agent = { sessionId: 's1', agentId: 'a1' };
    ledger.ingestLine(agent, user('p1', 'Look around'));
    ledger.ingestLine(agent, answer('m2', [5, 0, 0, 0]));
    const { rows, tasks, agents } = ledger.report(undefined);
    expect(rows.map((r) => [r.agentId, r.taskId, totalTokens(r.tokens)])).toEqual([
      [undefined, 'p1', 10],
      ['a1', 'p1', 5],
    ]);
    expect(tasks).toHaveLength(1);
    expect(agents).toEqual([
      { id: 'a1', sessionId: 's1', agentType: 'Explore', description: 'Look' },
    ]);
  });

  it('links a nested subagent to the one that started it, in any reading order', () => {
    const ledger = new UsageLedger('UTC');
    ledger.ingestMeta('s1', 'a2', { agentType: 'Plan', toolUseId: 't2' });
    ledger.ingestLine(
      { sessionId: 's1', agentId: 'a1' },
      answer('m1', [1, 1, 0, 0], { content: [{ type: 'tool_use', name: 'Agent', id: 't2' }] }),
    );
    expect(ledger.report(undefined).agents[0]?.parentAgentId).toBe('a1');
  });

  it('a notification continues the task; the next request starts another one', () => {
    const ledger = new UsageLedger('UTC');
    const cursor = { sessionId: 's1' };
    ledger.ingestLine(cursor, user('p1', 'First'));
    ledger.ingestLine(cursor, answer('m1', [1, 0, 0, 0]));
    ledger.ingestLine(cursor, user('p2', 'done', { origin: { kind: 'task-notification' } }));
    ledger.ingestLine(cursor, answer('m2', [2, 0, 0, 0]));
    // A subagent woken by that notification's turn belongs to the same task.
    const agent = { sessionId: 's1', agentId: 'a1' };
    ledger.ingestLine(agent, user('p2', 'go on'));
    ledger.ingestLine(agent, answer('m3', [4, 0, 0, 0]));
    ledger.ingestLine(cursor, user('p3', 'Second', { origin: { kind: 'human' } }));
    ledger.ingestLine(cursor, answer('m4', [8, 0, 0, 0]));
    const totals: Record<string, number> = {};
    for (const row of ledger.report(undefined).rows) {
      const key = row.taskId ?? '-';
      totals[key] = (totals[key] ?? 0) + totalTokens(row.tokens);
    }
    expect(totals).toEqual({ p1: 7, p3: 8 });
  });

  it('keeps usage without a task for the session, and reports answers without usage', () => {
    const ledger = new UsageLedger('UTC');
    const cursor = { sessionId: 's1' };
    ledger.ingestLine(cursor, answer('m1', [1, 0, 0, 0]));
    ledger.ingestLine(cursor, answer('m2', [1, 0, 0, 0], { usage: undefined }));
    ledger.ingestLine(cursor, answer('m3', [0, 0, 0, 0], { model: '<synthetic>' }));
    ledger.ingestLine(cursor, '{"type":"assistant", broken');
    const { rows, sessions } = ledger.report(undefined);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.taskId).toBeUndefined();
    expect(sessions).toEqual([{ id: 's1', projectName: 'shop', missing: 1 }]);
  });
});

describe('conversation summaries', () => {
  it('counts the calls that are only in model-calls, once, with the model that was sent', () => {
    const ledger = new UsageLedger('UTC');
    ledger.ingestLine({ sessionId: 's1' }, user('p1', 'Long task'));
    const line = (attachment: object) =>
      JSON.stringify({
        type: 'attachment',
        sessionId: 's1',
        timestamp: '2026-12-19T11:00:00.000Z',
        attachment: { type: 'model_call', source: 'compact', ...attachment },
      });
    const usage = { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 100 };
    for (const cursor of [{ sessionId: 's1' }, { sessionId: 's1' }]) {
      ledger.ingestCallLine(cursor, line({ sent: { model: 'claude-opus-5-5' } }));
      ledger.ingestCallLine(cursor, user('p1', 'Summarize', { isMeta: true }));
      ledger.ingestCallLine(cursor, line({ came: { requestId: 'r1', isAnswered: true, usage } }));
    }
    expect(ledger.report(undefined).rows).toMatchObject([
      { taskId: 'p1', model: 'claude-opus-5-5', messages: 1, tokens: { cacheRead: 100 } },
    ]);
  });
});

describe('taskTitle', () => {
  it('keeps the words of the user', () => {
    expect(taskTitle('<system-reminder>\nx\n</system-reminder>\n  Fix   login ')).toBe('Fix login');
    expect(
      taskTitle('<relay><cited id="1" author="user">old</cited><cited author="user">new</cited>n'),
    ).toBe('new');
  });
});

describe('costOf', () => {
  const tier = { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8 };
  const prices: Prices = {
    models: {
      a: { ...tier, fast: { input: 8, output: 40 } },
      b: { ...tier, long: { ...tier, input: 40, above: 100 } },
    },
  };
  const usage = {
    model: 'a',
    input: 1e6,
    output: 1e6,
    cacheRead: 1e6,
    cacheCreation: 2e6,
    cacheCreation1h: 1e6,
    fast: false,
  };
  it('prices each kind of token separately', () => {
    expect(costOf(usage, prices)).toBeCloseTo(4 + 20 + 0.2 + 5 + 8);
    expect(costOf({ ...usage, model: 'a-20261001' }, prices)).toBeCloseTo(37.2);
    expect(costOf({ ...usage, fast: true }, prices)).toBeCloseTo(8 + 40 + 0.4 + 10 + 16);
  });
  it('uses the long-prompt price, and has no guess for an unknown model', () => {
    const none = { ...usage, output: 0, cacheRead: 0, cacheCreation: 0, cacheCreation1h: 0 };
    expect(costOf({ ...none, model: 'b', input: 100 }, prices)).toBeCloseTo(0.0004);
    expect(costOf({ ...none, model: 'b', input: 1000 }, prices)).toBeCloseTo(0.04);
    expect(costOf({ ...usage, model: 'x' }, prices)).toBeUndefined();
    expect(costOf({ ...usage, model: 'b', fast: true }, prices)).toBeUndefined();
    expect(costOf(usage, undefined)).toBeUndefined();
  });
});

describe('usage service', () => {
  let root: string;
  let transcript: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'agent-lab-usage-'));
    mkdirSync(join(root, 'projects', 'p'), { recursive: true });
    mkdirSync(join(root, 'data'));
    transcript = join(root, 'projects', 'p', 's1.jsonl');
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const service = () =>
    createUsageService({
      projectsDir: join(root, 'projects'),
      dataDir: join(root, 'data'),
      now: () => Date.parse('2026-12-19T12:00:00Z'),
      log: () => {},
    });
  const total = (s: ReturnType<typeof service>) =>
    s.report().rows.reduce((n, row) => n + totalTokens(row.tokens), 0);

  it('reads only what is new, waits for whole lines, and never changes the transcript', async () => {
    const line = answer('m2', [2, 0, 0, 0]);
    writeFileSync(transcript, `${user('p1', 'Göreve başla')}\n${answer('m1', [1, 0, 0, 0])}\n`);
    const s = service();
    expect(s.report().ready).toBe(false);
    await s.refresh();
    expect(total(s)).toBe(1);
    appendFileSync(transcript, line.slice(0, 40));
    await s.refresh();
    expect(total(s)).toBe(1);
    appendFileSync(transcript, `${line.slice(40)}\n`);
    const before = readFileSync(transcript, 'utf8');
    await s.refresh();
    expect(total(s)).toBe(3);
    expect(readFileSync(transcript, 'utf8')).toBe(before);
    expect(parseUsageReport(s.report()).success).toBe(true);
    expect(s.report().tasks[0]?.title).toBe('Göreve başla');
  });

  it('keeps the history when the transcript is gone, without counting anything twice', async () => {
    writeFileSync(transcript, `${user('p1', 'x')}\n${answer('m1', [7, 0, 0, 0])}\n`);
    await service().refresh();
    const again = service();
    await again.refresh();
    expect(total(again)).toBe(7);
    appendFileSync(join(root, 'data', 'history.jsonl'), '{"k":"message","id":');
    rmSync(transcript);
    const later = service();
    await later.refresh();
    expect(total(later)).toBe(7);
    expect(later.report().tasks).toHaveLength(1);
  });

  it('takes edited prices without a restart, and survives a broken file', async () => {
    writeFileSync(transcript, `${answer('m1', [1e6, 0, 0, 0])}\n`);
    const s = service();
    await s.refresh();
    expect(s.report().rows[0]).toMatchObject({ costUsd: 0, unpriced: 1 });
    const opus = { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8 };
    const prices = { asOf: '2026-12-19', models: { 'claude-opus-5-5': opus } };
    writeFileSync(join(root, 'data', 'model-prices.json'), JSON.stringify(prices));
    writeFileSync(join(root, 'data', 'budgets.json'), '{ nope');
    await s.refresh();
    expect(s.report()).toMatchObject({ pricesAsOf: '2026-12-19', budgets: {} });
    expect(s.report().rows[0]).toMatchObject({ costUsd: 4, unpriced: 0 });
  });

  it('is served on GET /usage, with nothing to send when the caller is up to date', async () => {
    writeFileSync(transcript, `${answer('m1', [3, 0, 0, 0])}\n`);
    const daemon = createDaemon({
      port: 0,
      projectsDir: join(root, 'projects'),
      webDist: join(root, 'none'),
      usePolling: true,
    });
    try {
      const { port } = await daemon.start();
      const url = `http://127.0.0.1:${port}/usage`;
      let report = parseUsageReport(await (await fetch(url)).json()).data;
      for (let i = 0; i < 50 && !report?.ready; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        report = parseUsageReport(await (await fetch(url)).json()).data;
      }
      expect(report?.rows).toHaveLength(1);
      expect((await fetch(`${url}?v=${report?.version}`)).status).toBe(304);
    } finally {
      await daemon.stop();
    }
  });
});
