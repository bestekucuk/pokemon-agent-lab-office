import type { Agent, OfficeModel, Session, UsageReport, UsageRow } from '@agents-office/shared';
import { getLocale, type MessageKey, t } from '../../i18n/i18n';
import { formatDuration, statusLabel } from '../dialogContent';
import { prettyAgentType } from '../identity';
import { TOKEN_BOARD_CSS } from './tokenBoardStyles';
import {
  budgetOf,
  type CharacterUsage,
  characterUsage,
  dailyTotals,
  energyOf,
  filterRows,
  focusOf,
  groupRows,
  isPartial,
  modelName,
  sumRows,
  USAGE_FILTERS,
  type UsageFilter,
  type UsageFocus,
  type UsageSum,
} from './usageStats';

const COLLAPSED_KEY = 'agent-lab.tokenBoard.collapsed';
/** Below this window width the board starts closed, so the lab keeps enough room. */
const NARROW_PX = 900;
const TOP_ITEMS = 6;
const ENERGY_CELLS = 20;
const NONE = '—';
const FILE_TOOLS = new Set(['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

/** How a character looks: its name and where its portrait is in a sprite sheet. */
export interface CharacterLook {
  name: string;
  portrait?: { url: string; kind: 'human' | 'creature' };
}

/** What was clicked in the lab. */
export type BoardTarget = { kind: 'actor'; id: string } | { kind: 'idle'; look: CharacterLook };

export interface TokenBoardOptions {
  getModel(): OfficeModel;
  /** Look of a live character, or of a past one by its subagent type (none: a main agent). */
  lookOf(id: string | undefined, agentType: string | undefined): CharacterLook;
}

export interface TokenBoard {
  setReport(report: UsageReport | undefined): void;
  open(target: BoardTarget): void;
  /** The office model changed (status, tool in use...). */
  refresh(): void;
  /** The skin has loaded: names and portraits are known now. */
  looksReady(): void;
}

// --- small DOM helpers -------------------------------------------------------------------------

type Child = Node | string | undefined | false;
function el(tag: string, className = '', ...children: Child[]): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) if (child) node.append(child);
  return node;
}

const titled = <T extends HTMLElement>(node: T, title: string): T => {
  node.title = title;
  return node;
};

const number = (value: number): string => value.toLocaleString(getLocale());
const compact = (value: number): string =>
  value < 10_000
    ? number(value)
    : value
        .toLocaleString(getLocale(), { notation: 'compact', maximumFractionDigits: 1 })
        // Turkish shortens "bin" (thousand) to a B that reads like billion.
        .replace(/(?<=\s)B$/, 'bin');
const percent = (ratio: number): string =>
  ratio.toLocaleString(getLocale(), { style: 'percent', maximumFractionDigits: 0 });
const dayLabel = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });

/** Estimated dollars, marked when some answers have no price; a dash when none has. */
function costText(sum: UsageSum | undefined): string {
  if (!sum || sum.messages === 0 || sum.unpriced === sum.messages) return NONE;
  const digits = sum.costUsd < 1 ? 3 : 2;
  const dollars = sum.costUsd.toLocaleString(getLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `≈ $${dollars}${sum.unpriced > 0 ? ` (${t('tokens.partialShort')})` : ''}`;
}

const KINDS = [
  ['input', 'tokens.input'],
  ['output', 'tokens.output'],
  ['cacheRead', 'tokens.cacheRead'],
  ['cacheCreation', 'tokens.cacheCreation'],
] as const satisfies readonly (readonly [keyof UsageSum['tokens'], MessageKey])[];

function portrait(look: CharacterLook): HTMLElement {
  const box = el('span', `portrait ${look.portrait?.kind ?? ''}`);
  if (look.portrait) box.style.backgroundImage = `url("${look.portrait.url}")`;
  box.setAttribute('aria-hidden', 'true');
  return box;
}

/** Pixel-art bar split into cells; `level` colors it like an energy bar. */
function energyBar(used: number, budget: number | undefined): HTMLElement {
  const energy = energyOf(used, budget);
  if (!energy || budget === undefined) return el('div', 'energy-none', t('tokens.energy.none'));
  const lit = Math.min(ENERGY_CELLS, Math.ceil(energy.ratio * ENERGY_CELLS));
  const cells = el('div', `energy ${energy.level}`);
  for (let i = 0; i < ENERGY_CELLS; i += 1) cells.append(el('i', i < lit ? 'on' : ''));
  const text = t('tokens.energy.value', {
    percent: percent(energy.ratio),
    budget: compact(budget),
  });
  const label =
    energy.ratio > 1 ? t('tokens.energy.over') : t(`tokens.energy.${energy.level}` as const);
  cells.setAttribute('role', 'img');
  cells.setAttribute('aria-label', `${text}, ${label}`);
  return el(
    'div',
    'energy-box',
    el('div', 'line', el('span', '', t('tokens.energy.title')), el('span', 'muted', text)),
    cells,
    el('div', `energy-note ${energy.level}`, label),
  );
}

// --- the board ---------------------------------------------------------------------------------

/**
 * The fixed panel on the right of the window. The lab gets the rest of the width (the body is
 * padded, so `#game` shrinks and the picture is fitted again).
 */
export function mountTokenBoard(options: TokenBoardOptions): TokenBoard {
  const style = document.createElement('style');
  style.textContent = TOKEN_BOARD_CSS;
  document.head.append(style);

  let report: UsageReport | undefined;
  let received = false;
  let filter: UsageFilter = 'today';
  let target: BoardTarget | undefined;
  let queued = false;

  const root = el('aside', 'ao-tokens');
  root.setAttribute('aria-label', t('tokens.title'));
  const body = el('div', 'body');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'back';
  back.textContent = `◀ ${t('tokens.back')}`;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'ao-tokens-toggle';
  const sample = el('div', 'sample', t('tokens.sample'));
  const filters = el('div', 'filters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', t('tokens.filters'));
  const filterButtons = USAGE_FILTERS.map((id) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t(`tokens.filter.${id}` as const);
    button.addEventListener('click', () => {
      filter = id;
      render();
    });
    filters.append(button);
    return { id, button };
  });
  root.append(el('header', '', el('h2', '', t('tokens.title')), back), sample, filters, body);
  document.body.append(root, toggle);

  // Phaser reads the keyboard from the window: a button must not keep the focus after a click.
  for (const node of [root, toggle])
    node.addEventListener('click', (event) => {
      if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur();
    });

  // Keys pressed on the board stay on the board: the lab listens on the window.
  for (const node of [root, toggle])
    node.addEventListener('keydown', (event) => event.stopPropagation());

  const readCollapsed = (): boolean => {
    try {
      const saved = localStorage.getItem(COLLAPSED_KEY);
      if (saved !== null) return saved === '1';
    } catch {}
    return window.innerWidth < NARROW_PX;
  };
  const setCollapsed = (collapsed: boolean, save: boolean) => {
    document.body.classList.toggle('ao-tokens-open', !collapsed);
    root.hidden = collapsed;
    toggle.textContent = collapsed ? '◀' : '▶';
    const label = t(collapsed ? 'tokens.show' : 'tokens.hide');
    toggle.title = label;
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    if (!save) return;
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {}
  };
  toggle.addEventListener('click', () => setCollapsed(!root.hidden, true));
  back.addEventListener('click', () => {
    target = undefined;
    body.scrollTop = 0;
    render();
  });
  setCollapsed(readCollapsed(), false);

  // --- names -------------------------------------------------------------------------------

  const agentTypeOf = (id: string): string | undefined =>
    report?.agents.find((a) => a.id === id)?.agentType ?? options.getModel().agents[id]?.agentType;
  const actorLook = (id: string | undefined, sessionId: string): CharacterLook =>
    options.lookOf(id ?? sessionId, id === undefined ? undefined : (agentTypeOf(id) ?? ''));
  const actorName = (id: string | undefined, sessionId: string): string => {
    const { name } = actorLook(id, sessionId);
    if (id === undefined) return name;
    return `${name} · ${prettyAgentType(agentTypeOf(id) ?? '')}`;
  };
  const taskTitle = (id: string): string =>
    report?.tasks.find((task) => task.id === id)?.title || t('tokens.untitled');

  // --- overview ----------------------------------------------------------------------------

  function bars(items: { label: string; sum: UsageSum; look?: CharacterLook; title?: string }[]) {
    const max = Math.max(1, ...items.map((item) => item.sum.total));
    const list = el('ul', 'bars');
    for (const { label, sum, look, title } of items) {
      const fill = el('i', 'fill');
      fill.style.width = `${(sum.total / max) * 100}%`;
      const row = el(
        'li',
        look ? 'with-portrait' : '',
        look && portrait(look),
        el(
          'div',
          'grow',
          el('div', 'line', el('span', 'name', label), el('b', '', compact(sum.total))),
          el('div', 'track', fill),
        ),
      );
      list.append(
        titled(
          row,
          `${title ?? label}\n${number(sum.total)} ${t('tokens.unit')}\n${costText(sum)}`,
        ),
      );
    }
    return list;
  }

  const section = (title: string, ...children: Child[]) =>
    el('section', '', el('h3', '', title), ...children);

  function tile(label: string, rows: UsageRow[], data: UsageReport, budget?: number) {
    const sum = sumRows(rows);
    const energy = energyOf(sum.total, budget);
    const warning =
      energy && energy.level !== 'low'
        ? el(
            'span',
            `warn ${energy.level}`,
            `⚠ ${t('tokens.ofBudget', { percent: percent(energy.ratio) })}`,
          )
        : undefined;
    return titled(
      el(
        'div',
        'tile',
        el('span', 'muted', label),
        el('b', '', rows.length > 0 ? compact(sum.total) : NONE),
        el('span', 'muted', costText(sum)),
        warning,
        rows.length > 0 && isPartial(data, rows) && el('span', 'partial', t('tokens.partial')),
      ),
      `${number(sum.total)} ${t('tokens.unit')}`,
    );
  }

  /** Where the tokens of the selection went: one bar split by kind, with the values next to it. */
  function kindsBar(sum: UsageSum): HTMLElement {
    const bar = el('div', 'stack');
    const legend = el('ul', 'legend');
    for (const [kind, key] of KINDS) {
      const value = sum.tokens[kind];
      if (value > 0) {
        const part = titled(el('i', `kind-${kind}`), `${t(key)}: ${number(value)}`);
        part.style.flexGrow = String(value);
        bar.append(part);
      }
      legend.append(
        titled(
          el(
            'li',
            '',
            el('i', `kind-${kind}`),
            el('span', '', t(key)),
            el('b', '', compact(value)),
          ),
          number(value),
        ),
      );
    }
    return el('div', '', bar, legend);
  }

  function history(data: UsageReport): HTMLElement {
    const count = filter === '30d' || filter === 'all' ? 30 : 14;
    const days = dailyTotals(data.rows, data.today, count);
    const max = Math.max(1, ...days.map((day) => day.total));
    const chart = el('div', 'days');
    const table = el('table', '');
    for (const { day, total } of days) {
      const bar = el('i', total > 0 ? 'on' : '');
      bar.style.height = `${(total / max) * 100}%`;
      chart.append(
        titled(
          el('div', day === data.today ? 'day today' : 'day', bar),
          `${dayLabel(day)}: ${number(total)}`,
        ),
      );
      table.append(el('tr', '', el('td', '', dayLabel(day)), el('td', 'num', number(total))));
    }
    const peak = days.reduce((a, b) => (b.total > a.total ? b : a));
    const first = days[0]?.day ?? data.today;
    return section(
      t('tokens.history', { n: count }),
      el('div', 'muted', t('tokens.peak', { day: dayLabel(peak.day), total: compact(peak.total) })),
      chart,
      el(
        'div',
        'line muted',
        el('span', '', dayLabel(first)),
        el('span', '', t('tokens.filter.today')),
      ),
      el('details', '', el('summary', '', t('tokens.asTable')), table),
    );
  }

  function overview(data: UsageReport, focus: UsageFocus): Child[] {
    const rows = filterRows(data, filter, focus);
    const sum = sumRows(rows);
    const tiles = el(
      'div',
      'tiles',
      tile(t('tokens.filter.today'), filterRows(data, 'today', focus), data, data.budgets.day),
      tile(
        t('tokens.filter.session'),
        filterRows(data, 'session', focus),
        data,
        data.budgets.session,
      ),
      tile(t('tokens.filter.task'), filterRows(data, 'task', focus), data),
    );
    const selected = t(`tokens.filter.${filter}` as const);
    const out: Child[] = [
      !data.ready && el('p', 'notice', t('tokens.scanning')),
      tiles,
      focus.taskId !== undefined &&
        titled(
          el('p', 'muted clip', `${t('tokens.filter.task')}: ${taskTitle(focus.taskId)}`),
          taskTitle(focus.taskId),
        ),
    ];
    if (rows.length === 0) {
      out.push(el('p', 'notice', t('tokens.empty')), history(data), footer(data));
      return out;
    }
    // One task or session: each character. Longer periods: characters of the same type together.
    const single = filter === 'task' || filter === 'session';
    const leadKey = 'lead';
    const agents = groupRows(rows, (row) =>
      row.agentId === undefined
        ? leadKey
        : single
          ? `id:${row.agentId}`
          : `type:${agentTypeOf(row.agentId) ?? ''}`,
    ).map(({ key, sum: total }) => {
      const value = key.slice(key.indexOf(':') + 1);
      if (key === leadKey) {
        const look = single
          ? options.lookOf(focus.sessionId, undefined)
          : options.lookOf(undefined, undefined);
        return { label: single ? look.name : t('tokens.leads'), sum: total, look };
      }
      if (key.startsWith('id:'))
        return {
          label: actorName(value, focus.sessionId ?? ''),
          sum: total,
          look: actorLook(value, focus.sessionId ?? ''),
          title: data.agents.find((a) => a.id === value)?.description || undefined,
        };
      const look = options.lookOf(undefined, value);
      return { label: `${look.name} · ${prettyAgentType(value)}`, sum: total, look };
    });
    const tasks = groupRows(rows, (row) => row.taskId).map((group) => ({
      label: taskTitle(group.key),
      sum: group.sum,
    }));
    const models = groupRows(rows, (row) => row.model).map((group) => ({
      label: modelName(group.key),
      sum: group.sum,
      title: group.key,
    }));
    const unassigned = sumRows(rows.filter((row) => row.taskId === undefined));
    out.push(
      section(
        t('tokens.selected', { filter: selected }),
        el(
          'div',
          'big',
          titled(el('b', '', compact(sum.total)), number(sum.total)),
          el('span', 'muted', t('tokens.unit')),
          isPartial(data, rows) && el('span', 'partial', t('tokens.partial')),
        ),
        el('div', 'line', el('span', 'muted', t('tokens.cost')), el('b', '', costText(sum))),
        kindsBar(sum),
      ),
      section(
        t('tokens.byAgent'),
        agents[0] && el('div', 'muted clip', t('tokens.topAgent', { name: agents[0].label })),
        bars(agents.slice(0, TOP_ITEMS)),
        more(agents.length),
      ),
      section(
        t('tokens.byTask'),
        tasks[0] && el('div', 'muted clip', t('tokens.topTask', { name: tasks[0].label })),
        bars(tasks.slice(0, TOP_ITEMS)),
        more(tasks.length),
        unassigned.messages > 0 &&
          el('p', 'muted', t('tokens.unassigned', { total: compact(unassigned.total) })),
      ),
      section(t('tokens.byModel'), bars(models)),
      history(data),
      footer(data),
    );
    return out;
  }

  const more = (count: number): Child =>
    count > TOP_ITEMS && el('div', 'muted', t('tokens.more', { n: count - TOP_ITEMS }));

  const footer = (data: UsageReport): HTMLElement =>
    el(
      'footer',
      'muted',
      el(
        'p',
        '',
        data.sample
          ? t('tokens.sampleNote')
          : data.pricesAsOf
            ? t('tokens.costNote', { date: data.pricesAsOf })
            : t('tokens.noPrices'),
      ),
      el('p', '', t('tokens.contextNote')),
    );

  // --- one character -----------------------------------------------------------------------

  function fields(rows: [MessageKey, string | undefined][]): HTMLElement {
    const list = el('dl', '');
    for (const [key, value] of rows)
      list.append(el('dt', '', t(key)), titled(el('dd', '', value || NONE), value ?? ''));
    return list;
  }

  function stateOf(
    live: Session | Agent | undefined,
    usage: CharacterUsage,
    data: UsageReport,
    isAgent: boolean,
  ): string {
    if (live) return statusLabel(live.status);
    if (!usage.task) return NONE;
    const latest = focusOf(data, usage.task.sessionId).taskId === usage.task.id;
    return isAgent || usage.task.done || !latest ? statusLabel('finished') : NONE;
  }

  function character(data: UsageReport, id: string): Child[] {
    const model = options.getModel();
    const live: Session | Agent | undefined = model.sessions[id] ?? model.agents[id];
    const known = data.agents.find((a) => a.id === id);
    const agent = model.agents[id] ?? known;
    const sessionId = agent?.sessionId ?? id;
    const agentId = agent ? id : undefined;
    const liveAgents = Object.values(model.agents)
      .filter((a) => a.sessionId === sessionId && a.status !== 'finished' && a.status !== 'ended')
      .map((a) => a.id);
    const usage = characterUsage(data, { sessionId, agentId }, liveAgents);
    const { own, subagents, combined } = usage;
    const file = [...(live?.recentSteps ?? [])].reverse().find((s) => FILE_TOOLS.has(s.tool));
    const duration =
      own?.firstTs && own.lastTs
        ? formatDuration(Date.parse(own.lastTs) - Date.parse(usage.task?.startTs ?? own.firstTs))
        : undefined;

    const table = el(
      'table',
      'split',
      el(
        'tr',
        '',
        el('th', ''),
        el('th', '', t('tokens.own')),
        el('th', '', t('tokens.subagents')),
        el('th', '', t(agentId === undefined ? 'tokens.taskTotal' : 'tokens.combined')),
      ),
    );
    const line = (label: string, read: (sum: UsageSum) => string, className = '') =>
      table.append(
        el(
          'tr',
          className,
          el('td', '', label),
          ...[own, subagents, combined].map((sum) => el('td', 'num', sum ? read(sum) : NONE)),
        ),
      );
    for (const [kind, key] of KINDS) line(t(key), (sum) => number(sum.tokens[kind]));
    line(t('tokens.total'), (sum) => number(sum.total), 'total');
    line(t('tokens.costShort'), costText);

    const members = el('table', 'members');
    for (const member of usage.members) {
      const name = el('td', '', portrait(actorLook(member.agentId, sessionId)));
      name.append(el('span', '', actorName(member.agentId, sessionId)));
      const description = data.agents.find((a) => a.id === member.agentId)?.description;
      const isThis = member.agentId === agentId;
      members.append(
        titled(
          el(
            'tr',
            isThis ? 'this' : '',
            name,
            el('td', 'num', member.sum ? number(member.sum.total) : NONE),
          ),
          description ?? '',
        ),
      );
    }
    const hasTotal = usage.taskTotal.messages > 0;
    members.append(
      el(
        'tr',
        'total',
        el(
          'td',
          '',
          `${t('tokens.total')}${usage.partial ? ` (${t('tokens.partialShort')})` : ''}`,
        ),
        el('td', 'num', hasTotal ? number(usage.taskTotal.total) : NONE),
      ),
    );

    return [
      heading(
        actorLook(agentId, sessionId),
        agentId === undefined
          ? (data.sessions.find((s) => s.id === sessionId)?.projectName ?? t('tokens.mainAgent'))
          : prettyAgentType(agent?.agentType ?? ''),
      ),
      fields([
        ['tokens.field.status', stateOf(live, usage, data, agentId !== undefined)],
        ['tokens.field.task', usage.task?.title],
        ...(agentId === undefined
          ? []
          : ([['tokens.field.job', agent?.description]] satisfies [MessageKey, string?][])),
        ['tokens.field.model', own?.models.map(modelName).join(', ')],
        ['tokens.field.file', file?.summary],
        ['tokens.field.tool', live?.currentTool ?? live?.recentSteps.at(-1)?.tool],
        ['tokens.field.duration', duration],
      ]),
      section(
        t('tokens.usage'),
        usage.partial && el('p', 'notice', t('tokens.partialNote')),
        own ? energyBar(own.total, budgetOf(data.budgets, agentId)) : undefined,
        table,
        usage.subagentCount === 0 && el('p', 'muted', t('tokens.noSubagents')),
      ),
      section(t('tokens.taskSplit'), members),
      footer(data),
    ];
  }

  const heading = (look: CharacterLook, subtitle: string) =>
    el(
      'div',
      'who',
      portrait(look),
      el('div', '', el('b', '', look.name), el('div', 'muted', subtitle)),
    );

  // --- drawing -----------------------------------------------------------------------------

  function content(): Child[] {
    if (!report) return [el('p', 'notice', t(received ? 'tokens.unavailable' : 'tokens.scanning'))];
    if (target?.kind === 'idle')
      return [heading(target.look, t('character.idle')), el('p', 'muted', t('tokens.idleNote'))];
    if (target) return character(report, target.id);
    return overview(report, focusOf(report));
  }

  function render(): void {
    queued = false;
    if (root.hidden) return;
    sample.hidden = report?.sample !== true;
    back.hidden = target === undefined;
    filters.hidden = target !== undefined;
    for (const { id, button } of filterButtons)
      button.setAttribute('aria-pressed', String(id === filter));
    const opened = body.querySelector('details')?.open === true;
    const top = body.scrollTop;
    body.replaceChildren(...content().filter((child) => child !== undefined && child !== false));
    const details = body.querySelector('details');
    if (details) details.open = opened;
    body.scrollTop = top;
  }

  const schedule = (delayMs: number) => {
    if (queued) return;
    queued = true;
    setTimeout(render, delayMs);
  };

  toggle.addEventListener('click', render);
  render();

  return {
    setReport(next) {
      received = true;
      report = next;
      render();
    },
    open(next) {
      target = next;
      if (root.hidden) setCollapsed(false, false);
      body.scrollTop = 0;
      render();
    },
    refresh() {
      // Only the character view shows live state; events can come many times a second.
      if (target?.kind === 'actor') schedule(500);
    },
    looksReady() {
      schedule(0);
    },
  };
}
