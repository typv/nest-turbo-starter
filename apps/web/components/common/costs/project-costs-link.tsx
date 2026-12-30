'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

const PERIOD_PARAMS = ['range', 'from', 'to', 'month'];

/** Address of the Costs tab of a project, showing the same months as the current page. */
export function useProjectCostsHref() {
   const { orgId } = useParams<{ orgId: string }>();
   const searchParams = useSearchParams();
   const period = new URLSearchParams(
      [...searchParams].filter(([name]) => PERIOD_PARAMS.includes(name))
   ).toString();

   return (projectId: string) =>
      ROUTES.WORKSPACE.PROJECT_COSTS(orgId, projectId) + (period && `?${period}`);
}

/** A name that opens the costs of its project; plain text when there is no project to open. */
export function ProjectCostsLink({
   projectId,
   name,
   className,
}: {
   projectId: string | undefined;
   name: string;
   className?: string;
}) {
   const hrefOf = useProjectCostsHref();
   if (!projectId) return name;
   return (
      <Link
         href={hrefOf(projectId)}
         className={cn(
            'rounded-xs underline-offset-4 outline-none hover:underline focus-visible:underline',
            className
         )}
      >
         {name}
      </Link>
   );
}
