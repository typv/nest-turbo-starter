/** The shared documents of a workspace, or the private ones of a project. */
export interface Drive {
   /** Workspace id or slug. */
   workspaceId: string;
   projectId?: string;
}

/**
 * Where the pages of a drive are shown. A project has its own Documents tab, and
 * can also be opened like a folder from the documents of the workspace.
 */
export type DriveLocation = 'own' | 'workspace';

/** Pages of one drive. Every kind of drive has the same pages under a different root. */
export function driveRoutes({ workspaceId, projectId }: Drive, location: DriveLocation = 'own') {
   const workspaceRoot = `/${workspaceId}/documents`;
   if (projectId && location === 'workspace') {
      const project = `project=${encodeURIComponent(projectId)}`;
      return {
         root: `${workspaceRoot}?${project}`,
         folder: (id: string) => `${workspaceRoot}?${project}&folder=${encodeURIComponent(id)}`,
         // A document knows its own project, so its address does not repeat it.
         document: (id: string) => `${workspaceRoot}/${id}`,
         trash: `${workspaceRoot}/trash?${project}`,
      };
   }
   const root = projectId ? `/${workspaceId}/project/${projectId}/documents` : workspaceRoot;
   return {
      root,
      folder: (id: string) => `${root}?folder=${encodeURIComponent(id)}`,
      document: (id: string) => `${root}/${id}`,
      trash: `${root}/trash`,
   };
}
