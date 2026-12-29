import { createParser, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { type CostGroupBy, periodProblem, recentMonths } from '@/lib/cost-report';

const RANGES = ['6', '12'] as const;
const GROUPINGS = ['project', 'item', 'kind'] as const;
const KINDS = ['monthly', 'one_time'] as const;

const parseAsMonth = createParser({
   parse: (value) => (/^20\d{2}-(0[1-9]|1[0-2])$/.test(value) ? value : null),
   serialize: (value: string) => value,
});

/** Period, grouping and filters of the cost page, kept in the URL. */
export function useCostView(isProjectPage: boolean) {
   const [range, setRange] = useQueryState('range', parseAsStringLiteral(RANGES).withDefault('6'));
   const [from, setFrom] = useQueryState('from', parseAsMonth);
   const [to, setTo] = useQueryState('to', parseAsMonth);
   const [grouping, setGrouping] = useQueryState('group', parseAsStringLiteral(GROUPINGS));
   const [projectId, setProjectId] = useQueryState('project', parseAsString);
   const [kind, setKind] = useQueryState('kind', parseAsStringLiteral(KINDS));

   const defaultGrouping: CostGroupBy = isProjectPage ? 'item' : 'project';
   const groupBy =
      !grouping || (isProjectPage && grouping === 'project') ? defaultGrouping : grouping;

   const isCustom = from !== null && to !== null && !periodProblem(from, to);
   const recent = recentMonths(Number(range));

   return {
      /** Months of the preset in use, or null for a custom period. */
      preset: isCustom ? null : range,
      from: isCustom ? from : recent[0],
      to: isCustom ? to : recent.at(-1)!,
      groupBy,
      projectId: isProjectPage ? null : projectId,
      kind,
      setPreset: (value: string) => {
         void setRange(value as (typeof RANGES)[number]);
         void setFrom(null);
         void setTo(null);
      },
      setPeriod: (start: string, end: string) => {
         void setRange(null);
         void setFrom(start);
         void setTo(end);
      },
      setGroupBy: (value: string) => void setGrouping(value as CostGroupBy),
      setProjectId: (value: string | null) => void setProjectId(value),
      setKind: (value: string | null) => void setKind(value as (typeof KINDS)[number] | null),
   };
}

export type CostView = ReturnType<typeof useCostView>;
