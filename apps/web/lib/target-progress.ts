/** Largest value and entry the API accepts. */
export const MAX_TARGET_AMOUNT = 1_000_000_000_000;

export interface TargetProgress {
   /** Rounded down, so a target just short of its value never reads 100%. */
   percent: number;
   isReached: boolean;
   remaining: number;
   exceeded: number;
}

export function targetProgress(target: { achieved: number; targetValue: number }): TargetProgress {
   const difference = target.targetValue - target.achieved;
   return {
      percent: Math.floor((target.achieved / target.targetValue) * 100),
      isReached: difference <= 0,
      remaining: Math.max(0, difference),
      exceeded: Math.max(0, -difference),
   };
}

/** Null until the text is a whole number the API accepts. */
export function parseWholeAmount(text: string): number | null {
   if (!/^\d+$/.test(text.trim())) return null;
   const amount = Number(text);
   return amount >= 1 && amount <= MAX_TARGET_AMOUNT ? amount : null;
}

/** Value of a `datetime-local` input, in the time zone of the reader. */
export function toLocalDateTime(date: Date): string {
   const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
   return local.toISOString().slice(0, 16);
}
