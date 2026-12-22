// US listed options, whoever serves them today: CBOE's own delayed file, which
// carries volatilities and greeks, then Nasdaq's chain for a stock or an ETF
// when CBOE refuses or does not answer.
import type { Dataset } from "../../core/datasets.js";
import { clockNow } from "../../core/net.js";
import { ProviderError } from "../types.js";
import { cboeChain, cboeSymbol } from "./cboe.js";
import { chainDataset, type OptionChain } from "./chain.js";
import { nasdaqChain } from "./nasdaq.js";

type UsChain = OptionChain & { iv30?: number };

export async function usChain(symbol: string, opts: { rate?: number; now?: Date } = {}): Promise<UsChain> {
  let refused: ProviderError;
  try {
    return await cboeChain(symbol);
  } catch (e) {
    // "Lists no options" is an answer; only a refusal or a silence sends elsewhere.
    if (!(e instanceof ProviderError) || e.status === 404) throw e;
    refused = e;
  }
  const why = refused.message.replace(/^cboe: /, "");
  if (cboeSymbol(symbol).startsWith("_")) throw new ProviderError("cboe", `${why}; no other source is read for index options`, refused.status);
  try {
    const chain = await nasdaqChain(symbol, opts);
    return { ...chain, notes: [`read from Nasdaq: ${why.replace(/ — whether.*$/, "")}`, ...chain.notes] };
  } catch (e) {
    if (e instanceof ProviderError && e.status === 404) throw e;
    throw new ProviderError("options", `${why}; ${(e as Error).message}`, refused.status);
  }
}

/** The chain summarised per expiry (ATM IV, put/call ratios, OI), with CBOE's 30-day IV index when CBOE answered. */
export async function usOptions(symbol: string, opts: { now?: Date; maxExpiries?: number } = {}): Promise<{ dataset: Dataset; chain: OptionChain }> {
  const chain = await usChain(symbol, opts);
  const dataset = chainDataset(chain, chain.provenance.source, opts.now ?? clockNow(), opts.maxExpiries);
  if (chain.iv30 !== undefined)
    dataset.points.splice(1, 0, {
      key: `${chain.underlying}.opt.iv30`,
      label: `${chain.underlying} 30-day implied volatility (CBOE)`,
      value: chain.iv30,
      unit: "%",
      asOf: chain.asOf,
    });
  return { dataset, chain };
}
