'use client';

import { useReorderMilestones } from '@/hooks/queries/use-projects-query';
import type { ProjectMilestone } from '@/mock-data/project-details';
import { useState } from 'react';
import { ProjectMilestoneRow } from './project-milestone-row';
import { useTranslations } from 'use-intl';

interface ProjectMilestonesListProps {
   orgId: string;
   projectId: string;
   milestones: ProjectMilestone[];
   onToggle: (milestoneId: string) => void;
}

export function ProjectMilestonesList({
   orgId,
   projectId,
   milestones,
   onToggle,
}: ProjectMilestonesListProps) {
   const t = useTranslations('projects');

   const [draggedId, setDraggedId] = useState<string | null>(null);
   const { mutate: reorderMilestones, isPending } = useReorderMilestones();
   const milestoneIds = milestones.map((milestone) => milestone.id);

   const reorder = (ids: string[]) => {
      if (!isPending && ids.some((id, index) => id !== milestoneIds[index])) {
         reorderMilestones({ projectId, milestoneIds: ids });
      }
   };

   const move = (milestoneId: string, direction: -1 | 1) => {
      const ids = [...milestoneIds];
      const index = ids.indexOf(milestoneId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= ids.length) return;
      [ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]];
      reorder(ids);
   };

   const dropOn = (targetId: string) => {
      if (!draggedId || draggedId === targetId) return;
      const ids = [...milestoneIds];
      const fromIndex = ids.indexOf(draggedId);
      const targetIndex = ids.indexOf(targetId);
      if (fromIndex < 0 || targetIndex < 0) return;
      ids.splice(fromIndex, 1);
      ids.splice(targetIndex > fromIndex ? targetIndex - 1 : targetIndex, 0, draggedId);
      reorder(ids);
      setDraggedId(null);
   };

   if (milestones.length === 0) {
      return <p className="text-xs text-muted-foreground">{t('addMilestonesToOrganizeWork')}</p>;
   }

   return (
      <div className="flex flex-col gap-1.5">
         {milestones.map((milestone, index) => (
            <ProjectMilestoneRow
               key={milestone.id}
               orgId={orgId}
               projectId={projectId}
               milestone={milestone}
               canMoveUp={index > 0 && !isPending}
               canMoveDown={index < milestones.length - 1 && !isPending}
               onToggle={() => onToggle(milestone.id)}
               onMove={(direction) => move(milestone.id, direction)}
               onDragStart={setDraggedId}
               onDragEnd={() => setDraggedId(null)}
               onDrop={() => dropOn(milestone.id)}
               isDropTarget={draggedId !== null && draggedId !== milestone.id}
            />
         ))}
      </div>
   );
}
