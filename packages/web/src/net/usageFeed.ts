import { parseUsageReport, type UsageReport } from '@agents-office/shared';

export const USAGE_POLL_MS = 3000;

/**
 * Asks the daemon for the usage report every few seconds (it answers 304 while nothing changed).
 * `onReport(undefined)`: the report cannot be read right now.
 */
export function startUsageFeed(
  onReport: (report: UsageReport | undefined) => void,
  doFetch: typeof fetch = (...args) => fetch(...args),
): () => void {
  let version = '';
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const poll = async (): Promise<void> => {
    try {
      const response = await doFetch(`/usage?v=${encodeURIComponent(version)}`);
      if (stopped) return;
      if (response.status !== 304) {
        const parsed = response.ok ? parseUsageReport(await response.json()) : undefined;
        version = parsed?.success ? parsed.data.version : '';
        onReport(parsed?.success ? parsed.data : undefined);
      }
    } catch {
      version = '';
      if (!stopped) onReport(undefined);
    }
    if (!stopped) timer = setTimeout(() => void poll(), USAGE_POLL_MS);
  };
  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
