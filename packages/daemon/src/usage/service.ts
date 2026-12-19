import { appendFile, mkdir, open, readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import {
  type Prices,
  PricesSchema,
  type TokenBudgets,
  TokenBudgetsSchema,
  UsageEntrySchema,
  type UsageReport,
} from '@agents-office/shared';
import { classifyPath } from '../watcher/classify';
import { localDay, type TranscriptCursor, UsageLedger } from './ledger';

export const HISTORY_FILE = 'history.jsonl';
export const PRICES_FILE = 'model-prices.json';
export const BUDGETS_FILE = 'budgets.json';
export const USAGE_POLL_MS = 3000;
/** `<slug>/<session>/subagents/model-calls/calls.jsonl.record` */
const MODEL_CALLS =
  /^[^\\/]+[\\/]([^\\/]+)[\\/]subagents[\\/]model-calls[\\/][^\\/]+\.jsonl(?:\.record)?$/;
const CHUNK = 4 * 1024 * 1024;

export interface UsageServiceOptions {
  projectsDir: string;
  /** Folder with the history, the prices and the budgets. Without it nothing is stored. */
  dataDir?: string;
  now: () => number;
  log: (message: string, error?: unknown) => void;
}

export interface UsageService {
  /** Reads what is new in the transcripts. Calls never overlap. */
  refresh(): Promise<void>;
  report(): UsageReport;
  start(): void;
  stop(): Promise<void>;
}

interface OpenTranscript {
  cursor: TranscriptCursor;
  offset: number;
  rest: string;
  decoder: StringDecoder;
}

/**
 * Follows every transcript (read only), keeps the ledger in step, and appends what changed to the
 * project's own history, so the numbers survive Claude Code deleting old transcripts.
 */
export function createUsageService(options: UsageServiceOptions): UsageService {
  const { projectsDir, dataDir, now, log } = options;
  const ledger = new UsageLedger();
  const files = new Map<string, OpenTranscript>();
  const metas = new Map<string, number>();
  const settings = new Map<string, { mtime: number; value: unknown }>();
  const started = now().toString(36);
  let prices: Prices | undefined;
  let budgets: TokenBudgets = {};
  let settingsRevision = 0;
  let restored = false;
  let ready = false;
  let stopped = false;
  let running: Promise<void> | undefined;
  let timer: NodeJS.Timeout | undefined;
  let cached: UsageReport | undefined;

  async function loadHistory(dir: string): Promise<void> {
    let text = '';
    try {
      text = await readFile(join(dir, HISTORY_FILE), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    let skipped = 0;
    for (const line of text.split('\n')) {
      if (line === '') continue;
      try {
        ledger.restore(UsageEntrySchema.parse(JSON.parse(line)));
      } catch {
        skipped += 1;
      }
    }
    if (skipped > 0) log(`usage history: ${skipped} unreadable line(s) skipped`);
  }

  async function saveHistory(dir: string): Promise<void> {
    const changes = ledger.takeChanges();
    if (changes.length === 0) return;
    try {
      await mkdir(dir, { recursive: true });
      // The leading newline closes a line that a crash may have cut short.
      const lines = changes.map((change) => JSON.stringify(change)).join('\n');
      await appendFile(join(dir, HISTORY_FILE), `\n${lines}\n`);
    } catch (error) {
      ledger.keepChanges(changes);
      throw error;
    }
  }

  /** The parsed file, again only when it changed. A broken file keeps the last good value. */
  async function setting<T>(
    dir: string,
    name: string,
    schema: { parse(input: unknown): T },
  ): Promise<T | undefined> {
    const path = join(dir, name);
    const mtime = (await stat(path).catch(() => undefined))?.mtimeMs;
    if (mtime === undefined) {
      if (settings.delete(name)) settingsRevision += 1;
      return undefined;
    }
    const before = settings.get(name);
    if (before?.mtime === mtime) return before.value as T | undefined;
    let value = before?.value as T | undefined;
    try {
      value = schema.parse(JSON.parse(await readFile(path, 'utf8')));
    } catch (error) {
      log(`${name} is not valid and was ignored`, error);
    }
    settings.set(name, { mtime, value });
    settingsRevision += 1;
    return value;
  }

  async function readLines(
    path: string,
    cursor: TranscriptCursor,
    ingest: (cursor: TranscriptCursor, line: string) => void,
  ): Promise<void> {
    const { size } = await stat(path);
    let file = files.get(path);
    if (!file || size < file.offset) {
      file = { cursor, offset: 0, rest: '', decoder: new StringDecoder('utf8') };
      files.set(path, file);
    }
    if (size === file.offset) return;
    const handle = await open(path, 'r');
    try {
      const buffer = Buffer.allocUnsafe(Math.min(CHUNK, size - file.offset));
      while (file.offset < size && !stopped) {
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, file.offset);
        if (bytesRead === 0) break;
        file.offset += bytesRead;
        const lines = (file.rest + file.decoder.write(buffer.subarray(0, bytesRead))).split('\n');
        file.rest = lines.pop() ?? '';
        for (const line of lines) ingest(file.cursor, line);
      }
    } finally {
      await handle.close();
    }
  }

  async function scan(): Promise<void> {
    if (dataDir) {
      if (!restored) await loadHistory(dataDir);
      restored = true;
      prices = await setting(dataDir, PRICES_FILE, PricesSchema);
      budgets = (await setting(dataDir, BUDGETS_FILE, TokenBudgetsSchema)) ?? {};
    }
    const entries = await readdir(projectsDir, { recursive: true }).catch((): string[] => []);
    // Main transcripts first: they say which tasks exist.
    const depth = (path: string) => path.split(/[\\/]/).length;
    for (const entry of entries.sort((a, b) => depth(a) - depth(b))) {
      if (stopped) return;
      const path = join(projectsDir, entry);
      const found = classifyPath(projectsDir, path);
      const calls = found ? undefined : MODEL_CALLS.exec(entry)?.[1];
      if (!found && !calls) continue;
      try {
        if (calls) {
          await readLines(path, { sessionId: calls }, (c, line) => ledger.ingestCallLine(c, line));
        } else if (found?.kind === 'meta') {
          const { mtimeMs } = await stat(path);
          if (metas.get(path) === mtimeMs) continue;
          const meta: unknown = JSON.parse(await readFile(path, 'utf8'));
          ledger.ingestMeta(found.sessionId, found.agentId, meta);
          metas.set(path, mtimeMs);
        } else if (found) {
          const agent = found.kind === 'agent' ? { agentId: found.agentId } : {};
          await readLines(path, { sessionId: found.sessionId, ...agent }, (c, line) =>
            ledger.ingestLine(c, line),
          );
        }
      } catch (error) {
        // Deleted or half written: the next round tries again.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && !(error instanceof SyntaxError))
          log('could not read a transcript for the usage report', error);
      }
    }
    ready = true;
    if (dataDir) await saveHistory(dataDir);
  }

  function refresh(): Promise<void> {
    running ??= scan()
      .catch((error) => log('usage scan failed', error))
      .finally(() => {
        running = undefined;
      });
    return running;
  }

  return {
    refresh,
    report() {
      const today = localDay(now());
      const version = [started, ledger.revision, settingsRevision, ready ? 1 : 0, today].join('.');
      if (cached?.version !== version) {
        cached = {
          version,
          ready,
          today,
          ...ledger.report(prices),
          budgets,
          ...(prices?.asOf ? { pricesAsOf: prices.asOf } : {}),
        };
      }
      return cached;
    },
    start() {
      void refresh();
      timer = setInterval(() => void refresh(), USAGE_POLL_MS);
      timer.unref();
    },
    async stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      await running;
    },
  };
}
