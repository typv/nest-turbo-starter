import type { CostPriceScope, ExchangeRate } from '../services/costs.service';

const MAX_RATE = 1_000_000;

/** Months before the first rate use the first one. Matches the server. */
export function rateAt(rates: ExchangeRate[], month: string): number | null {
   return (rates.findLast((entry) => entry.month <= month) ?? rates[0])?.rate ?? null;
}

/** Null until the text can be saved as a rate. */
export function parseRate(text: string): number | null {
   if (!/^\d+(\.\d{1,4})?$/.test(text.trim())) return null;
   const rate = Number(text);
   return rate > 0 && rate <= MAX_RATE ? rate : null;
}

function previousMonth(month: string) {
   const [year, index] = month.split('-').map(Number);
   return index === 1 ? `${year - 1}-12` : `${year}-${String(index - 1).padStart(2, '0')}`;
}

/** Months with a new amount. A null end is open: every month before or after. */
export interface RateImpact {
   from: string | null;
   to: string | null;
}

/** The months that setting or removing the rate of `month` changes. */
export function rateImpact(
   rates: ExchangeRate[],
   month: string,
   scope: CostPriceScope
): RateImpact {
   if (rates.length === 0) return { from: null, to: null };
   if (scope === 'month') return { from: month, to: month };
   const next = rates.find((entry) => entry.month > month);
   return {
      from: rates.some((entry) => entry.month < month) ? month : null,
      to: next ? previousMonth(next.month) : null,
   };
}
