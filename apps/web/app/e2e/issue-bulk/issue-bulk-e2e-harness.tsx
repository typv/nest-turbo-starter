'use client';

import { GroupedIssuesView } from '@/components/common/issues/grouped-issues-view';
import { buildIssueFilterColumns } from '@/components/common/issues/issue-filter-columns';
import { DataTableFilter } from '@/components/data-table-filter';
import { DisplayOptions } from '@/components/layout/headers/display-options';
import { useDataTableFilters } from '@/components/data-table-filter/hooks/use-data-table-filters';
import { toWorkflowStatus } from '@/lib/issue-statuses';
import { serializeIssueFilters } from '@/lib/issue-filter-query';
import type { Issue } from '@/mock-data/issues';
import { useQuery } from '@tanstack/react-query';
import { issuesService } from '@/services/issues.service';
import { issueStatusesService } from '@/services/issue-statuses.service';
import { useFilterStore } from '@/store/filter-store';
import { useViewStore } from '@/store/view-store';
import { issueKeys } from '@/hooks/queries/keys';
import { useMemo } from 'react';
import { useTranslations } from 'use-intl';

const TEAM_ID = 'team-test';
const WORKSPACE_ID = 'workspace-test';

export function IssueBulkE2EHarness() {
   const t = useTranslations('catalog');
   const { filters, setFilters } = useFilterStore();
   const { viewType } = useViewStore();
   const advancedFilters = serializeIssueFilters(filters);
   const columnsConfig = useMemo(() => buildIssueFilterColumns(t), [t]);
   const { columns, actions, strategy } = useDataTableFilters({
      strategy: 'server',
      data: [] as Issue[],
      columnsConfig,
      filters,
      onFiltersChange: setFilters,
   });
   const issues = useQuery({
      // Same key family as the real board, so cache updates and invalidation apply here too.
      queryKey: issueKeys.list({ teamId: TEAM_ID, workspaceId: WORKSPACE_ID, advancedFilters }),
      queryFn: () =>
         issuesService.getIssues({ teamId: TEAM_ID, workspaceId: WORKSPACE_ID, advancedFilters }),
   });
   const statuses = useQuery({
      queryKey: ['issue-bulk-e2e', 'statuses'],
      queryFn: () => issueStatusesService.list(TEAM_ID),
   });

   if (issues.isPending || statuses.isPending) {
      return <p role="status">Loading persisted issues…</p>;
   }
   if (issues.isError || statuses.isError) {
      return <p role="alert">Could not load persisted issue data.</p>;
   }

   return (
      <main className="h-screen overflow-auto">
         <h1 className="sr-only">Issue bulk browser test</h1>
         <div className="px-4 py-2 flex items-center justify-between gap-2">
            <DataTableFilter
               columns={columns}
               filters={filters}
               actions={actions}
               strategy={strategy}
            />
            <DisplayOptions />
         </div>
         <GroupedIssuesView
            issues={issues.data}
            totalIssues={issues.data}
            statuses={statuses.data.map(toWorkflowStatus)}
            isViewTypeGrid={viewType === 'grid'}
         />
      </main>
   );
}
