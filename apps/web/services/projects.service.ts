import { apiClient } from './api-client';
import type { Project } from '@/mock-data/projects';
import type { ProjectDetail } from '@/mock-data/project-details';
import type { Member } from './members.service';

export type { Project, ProjectDetail };

export interface ProjectUpdatePayload {
   authorId?: string;
   health: string;
   blocks: Array<{ type: string; text: string }>;
}

export interface ProjectUpdatePatchPayload {
   health?: string;
   blocks?: Array<{ type: string; text: string }>;
}

export interface ProjectMilestonePayload {
   name: string;
   targetDate?: string;
   description?: string;
}

export interface ProjectMilestonePatchPayload {
   name?: string;
   targetDate?: string | null;
   description?: string | null;
}

export type ProjectDependencyRelation = 'blocked-by' | 'blocking';

export const projectsService = {
   async getProjects(teamId?: string, workspaceId?: string): Promise<Project[]> {
      return apiClient<Project[]>('/circle/api/projects', {
         params: { teamId, workspaceId },
      });
   },

   async getProjectById(id: string): Promise<Project> {
      return apiClient<Project>(`/circle/api/projects/${id}`);
   },

   async getSubscription(id: string): Promise<{ projectId: string; subscribed: boolean }> {
      return apiClient<{ projectId: string; subscribed: boolean }>(
         `/circle/api/projects/${id}/subscription`
      );
   },

   async subscribe(id: string): Promise<{ projectId: string; subscribed: boolean }> {
      return apiClient<{ projectId: string; subscribed: boolean }>(
         `/circle/api/projects/${id}/subscription`,
         { method: 'POST' }
      );
   },

   async unsubscribe(id: string): Promise<{ projectId: string; subscribed: boolean }> {
      return apiClient<{ projectId: string; subscribed: boolean }>(
         `/circle/api/projects/${id}/subscription`,
         { method: 'DELETE' }
      );
   },

   async getProjectMembers(id: string): Promise<Member[]> {
      return apiClient<Member[]>(`/circle/api/projects/${id}/members`);
   },

   async replaceProjectMembers(id: string, memberIds: string[]): Promise<Member[]> {
      return apiClient<Member[]>(`/circle/api/projects/${id}/members`, {
         method: 'PUT',
         body: JSON.stringify({ memberIds }),
      });
   },

   async createProject(payload: Partial<Project>): Promise<Project> {
      return apiClient<Project>('/circle/api/projects', {
         method: 'POST',
         body: JSON.stringify(payload),
      });
   },

   async updateProject(id: string, payload: Partial<Project>): Promise<Project> {
      return apiClient<Project>(`/circle/api/projects/${id}`, {
         method: 'PATCH',
         body: JSON.stringify(payload),
      });
   },

   async createDependency(
      id: string,
      payload: { relation: ProjectDependencyRelation; projectId: string }
   ): Promise<Project> {
      return apiClient<Project>(`/circle/api/projects/${id}/dependencies`, {
         method: 'POST',
         body: JSON.stringify(payload),
      });
   },

   async deleteDependency(
      id: string,
      relation: ProjectDependencyRelation,
      relatedProjectId: string
   ): Promise<Project> {
      return apiClient<Project>(
         `/circle/api/projects/${id}/dependencies/${relation}/${relatedProjectId}`,
         { method: 'DELETE' }
      );
   },

   async deleteProject(id: string): Promise<{ success: boolean }> {
      return apiClient<{ success: boolean }>(`/circle/api/projects/${id}`, {
         method: 'DELETE',
      });
   },

   async postProjectUpdate(
      projectId: string,
      payload: ProjectUpdatePayload
   ): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(`/circle/api/projects/${projectId}/updates`, {
         method: 'POST',
         body: JSON.stringify(payload),
      });
   },

   async updateProjectUpdate(
      projectId: string,
      updateId: string,
      payload: ProjectUpdatePatchPayload
   ): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(`/circle/api/projects/${projectId}/updates/${updateId}`, {
         method: 'PATCH',
         body: JSON.stringify(payload),
      });
   },

   async deleteProjectUpdate(projectId: string, updateId: string): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(`/circle/api/projects/${projectId}/updates/${updateId}`, {
         method: 'DELETE',
      });
   },

   async getProjectDetail(id: string): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(`/circle/api/projects/${id}/detail`);
   },

   async getProjectOverview(id: string): Promise<Record<string, unknown>> {
      return apiClient<Record<string, unknown>>(`/circle/api/projects/${id}/overview`);
   },

   async getProjectActivity(id: string): Promise<Record<string, unknown>> {
      return apiClient<Record<string, unknown>>(`/circle/api/projects/${id}/activity`);
   },

   async addMilestone(projectId: string, payload: ProjectMilestonePayload): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(`/circle/api/projects/${projectId}/milestones`, {
         method: 'POST',
         body: JSON.stringify(payload),
      });
   },

   async toggleMilestone(projectId: string, milestoneId: string): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(
         `/circle/api/projects/${projectId}/milestones/${milestoneId}/toggle`,
         { method: 'PATCH' }
      );
   },

   async updateMilestone(
      projectId: string,
      milestoneId: string,
      payload: ProjectMilestonePatchPayload
   ): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(
         `/circle/api/projects/${projectId}/milestones/${milestoneId}`,
         { method: 'PATCH', body: JSON.stringify(payload) }
      );
   },

   async deleteMilestone(projectId: string, milestoneId: string): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(
         `/circle/api/projects/${projectId}/milestones/${milestoneId}`,
         { method: 'DELETE' }
      );
   },

   async reorderMilestones(projectId: string, milestoneIds: string[]): Promise<ProjectDetail> {
      return apiClient<ProjectDetail>(`/circle/api/projects/${projectId}/milestones/order`, {
         method: 'PUT',
         body: JSON.stringify({ milestoneIds }),
      });
   },
};
