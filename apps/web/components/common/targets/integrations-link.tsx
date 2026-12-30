'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

interface IntegrationsLinkProps {
   workspaceId: string;
   /** Keeps what is being filled in on this page. */
   newTab?: boolean;
   children: ReactNode;
}

export function IntegrationsLink({ workspaceId, newTab, children }: IntegrationsLinkProps) {
   return (
      <Button asChild variant="link" size="sm" className="h-auto p-0 whitespace-normal underline">
         <Link
            href={ROUTES.WORKSPACE.SETTINGS_INTEGRATIONS(workspaceId)}
            {...(newTab && { target: '_blank', rel: 'noreferrer' })}
         >
            {children}
         </Link>
      </Button>
   );
}
