import type { Initiative, InitiativeStatus } from '@/services/initiatives.service';
import type { Project } from '@/services/projects.service';

export type ProjectIndex = ReadonlyMap<string, Project>;

export function indexProjects(projects: Project[]): ProjectIndex {
   return new Map(projects.map((project) => [project.id, project]));
}

export const INITIATIVE_STATUS_META: Record<InitiativeStatus, { color: string }> = {
   active: { color: '#f2c94c' },
   planned: { color: '#95a2b3' },
   completed: { color: '#5e6ad2' },
};

export const INITIATIVE_HEALTH_META = [
   { id: 'on-track', color: '#4cb782' },
   { id: 'at-risk', color: '#f2c94c' },
   { id: 'off-track', color: '#eb5757' },
   { id: 'no-update', color: '#8f9299' },
] as const;

export function getInitiativeProjects(
   initiative: Initiative,
   liveProjects: Project[],
   projectIndex: ProjectIndex = indexProjects(liveProjects)
): Project[] {
   return initiative.projectIds
      .map((id) => projectIndex.get(id))
      .filter((project): project is Project => Boolean(project));
}

export function getRollupInitiativeProjects(
   initiative: Initiative,
   liveProjects: Project[],
   projectIndex: ProjectIndex = indexProjects(liveProjects)
): Project[] {
   const projectIds = initiative.rollupProjectIds ?? initiative.projectIds;
   return projectIds
      .map((id) => projectIndex.get(id))
      .filter((project): project is Project => Boolean(project));
}

export function countCompletedProjects(
   initiative: Initiative,
   liveProjects: Project[],
   projectIndex: ProjectIndex = indexProjects(liveProjects)
): number {
   return getRollupInitiativeProjects(initiative, liveProjects, projectIndex).filter(
      (project) => project.status.category === 'completed' || project.percentComplete >= 100
   ).length;
}
