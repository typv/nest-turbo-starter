import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import type { CostGroupBy } from '@/lib/cost-report';

const RANGES = ['6', '12'] as const;
const GROUPINGS = ['project', 'item', 'kind'] as const;
const KINDS = ['monthly', 'one_time'] as const;

/** Range, grouping and filters of the cost page, kept in the URL. */
export function useCostView(isProjectPage: boolean) {
   const [range, setRange] = useQueryState('range', parseAsStringLiteral(RANGES).withDefault('6'));
   const [grouping, setGrouping] = useQueryState('group', parseAsStringLiteral(GROUPINGS));
   const [projectId, setProjectId] = useQueryState('project', parseAsString);
   const [kind, setKind] = useQueryState('kind', parseAsStringLiteral(KINDS));

   const defaultGrouping: CostGroupBy = isProjectPage ? 'item' : 'project';
   const groupBy =
      !grouping || (isProjectPage && grouping === 'project') ? defaultGrouping : grouping;

   return {
      range,
      groupBy,
      projectId: isProjectPage ? null : projectId,
      kind,
      setRange: (value: string) => void setRange(value as (typeof RANGES)[number]),
      setGroupBy: (value: string) => void setGrouping(value as CostGroupBy),
      setProjectId: (value: string | null) => void setProjectId(value),
      setKind: (value: string | null) => void setKind(value as (typeof KINDS)[number] | null),
   };
}

export type CostView = ReturnType<typeof useCostView>;
