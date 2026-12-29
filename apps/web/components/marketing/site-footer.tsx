'use client';

import Link from 'next/link';

import { BrandLogo } from '@/components/marketing/brand-logo';
import { ROUTES } from '@/constants/routes';
import { useTranslations } from 'use-intl';

export function SiteFooter() {
   const t = useTranslations('marketing');

   return (
      <footer className="border-t border-border/60">
         <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-10 text-center sm:flex-row sm:justify-between sm:text-left sm:px-6">
            <BrandLogo iconClassName="size-7" />

            <nav className="flex items-center gap-6">
               <Link
                  href="#features"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
               >
                  {t('features')}
               </Link>
               <Link
                  href={ROUTES.AUTH.LOGIN}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
               >
                  {t('logIn')}
               </Link>
               <Link
                  href={ROUTES.AUTH.SIGNUP}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
               >
                  {t('signUp')}
               </Link>
            </nav>

            <p className="text-xs text-muted-foreground">
               {t('circleAllRightsReserved', { value: new Date().getFullYear() })}
            </p>
         </div>
      </footer>
   );
}
