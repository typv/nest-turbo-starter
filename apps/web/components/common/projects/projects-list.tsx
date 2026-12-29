'use client';

import { PROJECT_TIMESTAMP_COLUMNS, useProjectsDisplayStore } from '@/store/projects-display-store';
import ProjectLine from './project-line';
import { ProjectGroup } from './projects';
import { useTranslations } from 'use-intl';

/** Projects "List" view: grouped table (team sections by default). */
export default function ProjectsList({ groups }: { groups: ProjectGroup[] }) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { grouping, displayProperties } = useProjectsDisplayStore();

   return (
      <div className="w-full h-full overflow-y-auto">
         <div className="bg-container px-6 h-8 text-xs font-medium flex items-center text-muted-foreground border-b sticky top-0 z-10">
            <div className="flex-1 min-w-0">{tCommon('name')}</div>
            {displayProperties.health && (
               <div className="hidden sm:block w-[120px] shrink-0 pl-2">{tCommon('health')}</div>
            )}
            {displayProperties.priority && (
               <div className="hidden md:block w-[70px] shrink-0 pl-2">{tCommon('priority')}</div>
            )}
            {displayProperties.lead && (
               <div className="hidden xl:block w-[130px] shrink-0 pl-2">{tCommon('lead')}</div>
            )}
            {displayProperties.startDate && (
               <div className="hidden xl:block w-[110px] shrink-0 pl-2.5">{t('startDate')}</div>
            )}
            {displayProperties.targetDate && (
               <div className="hidden xl:block w-[110px] shrink-0 pl-2.5">{t('targetDate')}</div>
            )}
            {displayProperties.issues && (
               <div className="hidden xl:block w-[60px] shrink-0 pl-2.5">{tCommon('issues2')}</div>
            )}
            {PROJECT_TIMESTAMP_COLUMNS.map(
               (column) =>
                  displayProperties[column.key] && (
                     <div key={column.key} className="hidden xl:block w-[90px] shrink-0 pl-2.5">
                        {tCatalog(`projectProperty.${column.key}`)}
                     </div>
                  )
            )}
            {displayProperties.status && (
               <div className="w-[90px] shrink-0 pl-2">{tCommon('status')}</div>
            )}
         </div>

         {groups.map((group) => (
            <div key={group.id}>
               {grouping !== 'none' && (
                  <div className="sticky top-8 z-[9] bg-container px-2 pt-1">
                     <div className="flex items-center gap-2 px-4 h-9 rounded-lg text-sm font-medium bg-foreground/[0.04]">
                        {group.icon && <span>{group.icon}</span>}
                        {group.name}
                        <span className="text-muted-foreground">{group.projects.length}</span>
                     </div>
                  </div>
               )}
               {group.projects.map((project) => (
                  <ProjectLine key={project.id} project={project} />
               ))}
               {group.projects.length === 0 && (
                  <div className="px-6 h-10 flex items-center text-xs text-muted-foreground">
                     {t('noProjects')}
                  </div>
               )}
            </div>
         ))}
      </div>
   );
}
