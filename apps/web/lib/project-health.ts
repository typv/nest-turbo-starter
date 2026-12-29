export type ProjectHealthId = 'no-update' | 'off-track' | 'on-track' | 'at-risk';

export type ProjectUpdateHealth = Exclude<ProjectHealthId, 'no-update'>;

export interface ProjectHealth {
   id: ProjectHealthId;
   color: string;
}

/** Canonical display metadata for the persisted project health values. */
export const projectHealth: ProjectHealth[] = [
   {
      id: 'no-update',
      color: '#8f9299',
   },
   {
      id: 'off-track',
      color: '#eb5757',
   },
   {
      id: 'on-track',
      color: '#4cb782',
   },
   {
      id: 'at-risk',
      color: '#f2c94c',
   },
];

export const projectUpdateHealthColor: Record<ProjectUpdateHealth, string> = {
   'on-track': '#4cb782',
   'at-risk': '#f2c94c',
   'off-track': '#eb5757',
};
