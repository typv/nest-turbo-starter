import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
   larkAgentConfigService,
   type LarkAgentConfig,
   type LarkAgentConfigResponse,
} from '@/services/lark-agent-config.service';
import { larkAgentConfigKeys } from './keys';

export function useLarkAgentConfig(workspaceId: string) {
   return useQuery({
      queryKey: larkAgentConfigKeys.detail(workspaceId),
      queryFn: () => larkAgentConfigService.get(workspaceId),
      enabled: Boolean(workspaceId),
   });
}

export function useSaveLarkAgentConfig(workspaceId: string) {
   const queryClient = useQueryClient();
   return useMutation({
      mutationFn: (config: LarkAgentConfig) => larkAgentConfigService.update(workspaceId, config),
      onSuccess: (saved) =>
         queryClient.setQueryData<LarkAgentConfigResponse>(
            larkAgentConfigKeys.detail(workspaceId),
            saved
         ),
   });
}
