/** The shared documents of a workspace, or the private ones of a project. */
export interface Drive {
   /** Workspace id or slug. */
   workspaceId: string;
   projectId?: string;
}

/** Pages of one drive. Both kinds of drive have the same pages under a different root. */
export function driveRoutes({ workspaceId, projectId }: Drive) {
   const root = projectId
      ? `/${workspaceId}/project/${projectId}/documents`
      : `/${workspaceId}/documents`;
   return {
      root,
      folder: (id: string) => `${root}?folder=${encodeURIComponent(id)}`,
      document: (id: string) => `${root}/${id}`,
      trash: `${root}/trash`,
   };
}
