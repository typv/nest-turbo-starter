import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import { isBlockedAddress } from '@/lib/monitor-status';
import {
   type MonitorDetails,
   monitorsService,
   type ProjectMonitors,
} from '@/services/monitors.service';
import { monitorKeys } from './keys';

/** How often the server checks, so the page never lags more than one check behind. */
const CHECK_INTERVAL_MS = 60_000;

/** Servers by project: of the whole workspace, or of one project (which then has no name). */
export function useMonitors(workspaceId: string, projectId?: string) {
   return useQuery({
      queryKey: projectId ? monitorKeys.project(projectId) : monitorKeys.workspace(workspaceId),
      queryFn: async (): Promise<ProjectMonitors[]> =>
         projectId
            ? [{ id: projectId, name: '', ...(await monitorsService.list(projectId)) }]
            : monitorsService.listWorkspace(workspaceId),
      staleTime: 0,
      refetchInterval: CHECK_INTERVAL_MS,
   });
}

function useMonitorMutation<TInput>(mutationFn: (input: TInput) => Promise<unknown>) {
   const t = useTranslations('uptime');
   const queryClient = useQueryClient();
   return useMutation({
      mutationFn,
      onSuccess: () => queryClient.invalidateQueries({ queryKey: monitorKeys.all }),
      onError: (error: Error) => {
         // The form explains this one next to the address.
         if (!isBlockedAddress(error)) toast.error(error.message || t('couldNotSave'));
      },
   });
}

export function useCreateMonitor() {
   return useMonitorMutation(({ projectId, ...details }: { projectId: string } & MonitorDetails) =>
      monitorsService.create(projectId, details)
   );
}

export function useUpdateMonitor(projectId: string) {
   return useMonitorMutation(
      ({ id, ...changes }: { id: string } & Parameters<typeof monitorsService.update>[2]) =>
         monitorsService.update(projectId, id, changes)
   );
}

export function useRemoveMonitor(projectId: string) {
   return useMonitorMutation((id: string) => monitorsService.remove(projectId, id));
}
