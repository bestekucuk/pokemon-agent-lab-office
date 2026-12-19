import type { UsageReport, UsageRow } from '@agents-office/shared';
import { describe, expect, it } from 'vitest';
import {
  characterUsage,
  dailyTotals,
  descendantsOf,
  energyOf,
  filterRows,
  focusOf,
  groupRows,
  isPartial,
  modelName,
  shiftDay,
  sumRows,
} from '../src/ui/tokens/usageStats';

const row = (over: Partial<UsageRow>, input = 1): UsageRow => ({
  sessionId: 's1',
  taskId: 't1',
  day: '2026-12-19',
  model: 'claude-opus-5-5',
  messages: 1,
  tokens: { input, output: 0, cacheRead: 0, cacheCreation: 0 },
  costUsd: 1,
  unpriced: 0,
  firstTs: '2026-12-19T10:00:00Z',
  lastTs: '2026-12-19T10:05:00Z',
  ...over,
});
const agent = (id: string, parentAgentId?: string) => ({
  id,
  sessionId: 's1',
  agentType: 'Explore',
  description: '',
  ...(parentAgentId ? { parentAgentId } : {}),
});
const report: UsageReport = {
  version: '1',
  ready: true,
  today: '2026-12-19',
  rows: [
    row({}, 10),
    row({ agentId: 'a1' }, 20),
    row({ agentId: 'a2' }, 40),
    row({ taskId: 't0', day: '2026-12-13' }, 100),
    row({ taskId: 't0', agentId: 'a1', day: '2026-12-12' }, 200),
    row({ sessionId: 's2', taskId: 'x', day: '2026-11-01', lastTs: '2026-11-01T00:00:00Z' }, 1000),
  ],
  tasks: [
    { id: 't0', sessionId: 's1', title: 'Old', startTs: '2026-12-12T10:00:00Z', done: true },
    { id: 't1', sessionId: 's1', title: 'New', startTs: '2026-12-19T10:00:00Z', done: false },
    { id: 'x', sessionId: 's2', title: 'Other', startTs: '2026-11-01T00:00:00Z', done: true },
  ],
  agents: [agent('a1'), agent('a2', 'a1')],
  sessions: [
    { id: 's1', projectName: 'shop', missing: 0 },
    { id: 's2', projectName: 'old', missing: 2 },
  ],
  budgets: {},
};

describe('filters', () => {
  it('focuses the session used last and its latest task', () => {
    expect(focusOf(report)).toEqual({ sessionId: 's1', taskId: 't1' });
    expect(focusOf(report, 's2')).toEqual({ sessionId: 's2', taskId: 'x' });
    expect(focusOf({ ...report, rows: [] })).toEqual({ sessionId: undefined, taskId: undefined });
  });
  it.each([
    ['task', 70],
    ['session', 370],
    ['today', 70],
    ['7d', 170],
    ['30d', 370],
    ['all', 1370],
  ] as const)('%s adds up to %i', (filter, total) => {
    expect(sumRows(filterRows(report, filter, focusOf(report))).total).toBe(total);
  });
  it('knows when a total misses answers', () => {
    expect(isPartial(report, filterRows(report, 'session', focusOf(report)))).toBe(false);
    expect(isPartial(report, report.rows)).toBe(true);
    expect(isPartial({ ...report, ready: false }, [])).toBe(true);
  });
});

describe('groups and days', () => {
  it('sorts by tokens and leaves out rows without a key', () => {
    const groups = groupRows(report.rows, (r) => r.agentId);
    expect(groups.map((g) => [g.key, g.sum.total])).toEqual([
      ['a1', 220],
      ['a2', 40],
    ]);
  });
  it('fills the days without records with zero', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    const days = dailyTotals(report.rows, report.today, 7);
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ day: '2026-12-13', total: 100 });
    expect(days[1]?.total).toBe(0);
    expect(days[6]).toEqual({ day: '2026-12-19', total: 70 });
  });
});

describe('characterUsage', () => {
  it('splits the main agent and its subagents, and adds them once', () => {
    const usage = characterUsage(report, { sessionId: 's1' });
    expect(usage.task?.title).toBe('New');
    expect([usage.own?.total, usage.subagents?.total, usage.combined?.total]).toEqual([10, 60, 70]);
    expect(usage.taskTotal.total).toBe(70);
    expect(usage.members.map((m) => [m.agentId, m.sum?.total])).toEqual([
      [undefined, 10],
      ['a2', 40],
      ['a1', 20],
    ]);
    expect(usage.partial).toBe(false);
  });
  it('gives a subagent only what it started', () => {
    expect([...descendantsOf(report, 'a1')]).toEqual(['a2']);
    const usage = characterUsage(report, { sessionId: 's1', agentId: 'a1' });
    expect([usage.own?.total, usage.subagents?.total, usage.combined?.total]).toEqual([20, 40, 60]);
    const leaf = characterUsage(report, { sessionId: 's1', agentId: 'a2' });
    expect([leaf.own?.total, leaf.subagents?.total, leaf.subagentCount]).toEqual([40, 0, 0]);
  });
  it('never turns missing records into a number', () => {
    const fresh = characterUsage(report, { sessionId: 's1', agentId: 'new' }, ['new']);
    expect(fresh.own).toBeUndefined();
    expect(fresh.combined).toBeUndefined();
    expect(fresh.partial).toBe(true);
    const lead = characterUsage(report, { sessionId: 's1' }, ['a1', 'new']);
    expect(lead.partial).toBe(true);
    expect(lead.members.find((m) => m.agentId === 'new')).toEqual({
      agentId: 'new',
      sum: undefined,
    });
    expect(characterUsage(report, { sessionId: 'nope' })).toMatchObject({
      own: undefined,
      partial: true,
    });
  });
  it('a live subagent that worked on an older task does not make this one partial', () => {
    const rows = report.rows.filter((r) => !(r.agentId === 'a1' && r.taskId === 't1'));
    expect(characterUsage({ ...report, rows }, { sessionId: 's1' }, ['a1']).partial).toBe(false);
  });
});

describe('energyOf', () => {
  it.each([
    [0, 'low'],
    [50, 'low'],
    [51, 'mid'],
    [80, 'mid'],
    [81, 'high'],
    [250, 'high'],
  ] as const)('%i of 100 is %s', (used, level) => {
    expect(energyOf(used, 100)).toEqual({ ratio: used / 100, level });
  });
  it('has no bar without a budget', () => {
    expect(energyOf(5, undefined)).toBeUndefined();
  });
});

describe('modelName', () => {
  it('is short for the known pattern and untouched otherwise', () => {
    expect(modelName('claude-opus-5-5')).toBe('Opus 5.5');
    expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5');
    expect(modelName('claude-fable-5')).toBe('Fable 5');
    expect(modelName('my-model')).toBe('my-model');
  });
});
