import { EntityManager, sql } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/postgresql';
import { TargetEntry } from '../../data-access';

export interface TargetTotal {
  achieved: number;
  entryCount: number;
}

/** Sums the entries of each target; every requested id is present in the result. */
export async function loadTargetTotals(
  em: EntityManager,
  targetIds: string[],
): Promise<Map<string, TargetTotal>> {
  const rows = targetIds.length
    ? await (em as SqlEntityManager)
        .createQueryBuilder(TargetEntry, 'e')
        .select([
          'e.targetId',
          sql`sum(e.amount)`.as('achieved'),
          sql`count(*)`.as('entry_count'),
        ])
        .where({ targetId: { $in: targetIds } })
        .groupBy('e.targetId')
        .execute<{ target_id: string; achieved: string; entry_count: string }[]>(
          'all',
          false,
        )
    : [];
  const byTarget = new Map(rows.map((row) => [row.target_id, row]));
  return new Map(
    targetIds.map((id) => {
      const row = byTarget.get(id);
      return [
        id,
        {
          achieved: Number(row?.achieved ?? 0),
          entryCount: Number(row?.entry_count ?? 0),
        },
      ];
    }),
  );
}
