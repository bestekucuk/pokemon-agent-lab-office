import { z } from 'zod';

const Price = z.number().nonnegative();
const TierSchema = z.looseObject({
  input: Price,
  output: Price,
  cacheRead: Price,
  cacheWrite5m: Price,
  cacheWrite1h: Price,
});

/** `model-prices.json`: US dollars per million tokens. */
export const PricesSchema = z.looseObject({
  asOf: z.string().optional(),
  models: z.record(
    z.string(),
    TierSchema.extend({
      /** Fast mode: cache prices grow in the same proportion as the input price. */
      fast: z.looseObject({ input: Price, output: Price }).optional(),
      /** Other prices for requests whose whole prompt is longer than `above` tokens. */
      long: TierSchema.extend({ above: z.number().positive() }).optional(),
    }),
  ),
});
export type Prices = z.infer<typeof PricesSchema>;

/** One answer of the model, as recorded in a transcript. */
export interface PricedUsage {
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheCreation: number;
  /** The part of `cacheCreation` written to the 1-hour cache. */
  cacheCreation1h: number;
  fast: boolean;
}

/** API-equivalent price of one answer; undefined when the model (or its fast mode) has none. */
export function costOf(usage: PricedUsage, prices: Prices | undefined): number | undefined {
  const name = usage.model.replace(/\[[^\]]*\]$/, '').replace(/-\d{8}$/, '');
  const entry = prices?.models[usage.model] ?? prices?.models[name];
  if (!entry) return undefined;
  const prompt = usage.input + usage.cacheRead + usage.cacheCreation;
  const tier = entry.long && prompt > entry.long.above ? entry.long : entry;
  if (usage.fast && !entry.fast) return undefined;
  const fast = usage.fast ? entry.fast : undefined;
  const scale = fast && entry.input > 0 ? fast.input / entry.input : 1;
  const long = Math.min(usage.cacheCreation1h, usage.cacheCreation);
  return (
    (usage.input * tier.input * scale +
      usage.output * (fast?.output ?? tier.output) +
      usage.cacheRead * tier.cacheRead * scale +
      (usage.cacheCreation - long) * tier.cacheWrite5m * scale +
      long * tier.cacheWrite1h * scale) /
    1_000_000
  );
}
