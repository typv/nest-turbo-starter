/** True for the entry that takes a target from below its value to at least its value. */
export function reachesTarget(before: number, after: number, targetValue: number) {
  return before < targetValue && after >= targetValue;
}

/** Overdue from the day after the due date, unless the target was met. */
export function isOverdue(
  target: { targetValue: number; achieved: number; dueDate: string | null },
  today: string,
) {
  return (
    target.dueDate !== null &&
    target.dueDate < today &&
    target.achieved < target.targetValue
  );
}
