'use client';

import * as React from 'react';
import { Check, Laptop, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuSub,
   DropdownMenuSubContent,
   DropdownMenuSubTrigger,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DarkVariant, LightVariant, useThemeStore } from '@/store/theme-store';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

const LIGHT_VARIANTS: { id: LightVariant; labelKey: MessageKey<'layout'> }[] = [
   { id: 'pure-light', labelKey: 'pureLight' },
   { id: 'light', labelKey: 'light' },
];

const DARK_VARIANTS: { id: DarkVariant; labelKey: MessageKey<'layout'> }[] = [
   { id: 'dark', labelKey: 'dark' },
   { id: 'magic-blue', labelKey: 'magicBlue' },
   { id: 'classic-dark', labelKey: 'classicDark' },
];

/**
 * Sidebar theme switcher, wired to the theme store: Light and Dark open
 * submenus with their variants; System follows the OS appearance (the
 * fully custom theme is only reachable from Settings → Preferences).
 */
export function ThemeToggle() {
   const t = useTranslations('layout');

   const { mode, lightVariant, darkVariant, setMode, setLightVariant, setDarkVariant } =
      useThemeStore();

   // Avoid hydration mismatches: the store is persisted in localStorage.
   const [mounted, setMounted] = React.useState(false);
   React.useEffect(() => {
      setMounted(true);
   }, []);
   if (!mounted) return null;

   return (
      <DropdownMenu>
         <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
               {mode === 'light' ? (
                  <Sun className="h-4 w-4" />
               ) : mode === 'dark' ? (
                  <Moon className="h-4 w-4" />
               ) : (
                  <Laptop className="h-4 w-4" />
               )}
               <span className="sr-only">{t('toggleTheme')}</span>
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuSub>
               <DropdownMenuSubTrigger>
                  <Sun className="mr-2 h-4 w-4" />
                  <span className="flex-1">{t('light')}</span>
                  {mode === 'light' && <Check className="h-3.5 w-3.5" />}
               </DropdownMenuSubTrigger>
               <DropdownMenuSubContent className="w-40">
                  {LIGHT_VARIANTS.map((variant) => (
                     <DropdownMenuItem
                        key={variant.id}
                        onClick={() => {
                           setLightVariant(variant.id);
                           setMode('light');
                        }}
                     >
                        <span className="flex-1">{t(variant.labelKey)}</span>
                        {mode === 'light' && lightVariant === variant.id && (
                           <Check className="h-3.5 w-3.5" />
                        )}
                     </DropdownMenuItem>
                  ))}
               </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
               <DropdownMenuSubTrigger>
                  <Moon className="mr-2 h-4 w-4" />
                  <span className="flex-1">{t('dark')}</span>
                  {mode === 'dark' && <Check className="h-3.5 w-3.5" />}
               </DropdownMenuSubTrigger>
               <DropdownMenuSubContent className="w-40">
                  {DARK_VARIANTS.map((variant) => (
                     <DropdownMenuItem
                        key={variant.id}
                        onClick={() => {
                           setDarkVariant(variant.id);
                           setMode('dark');
                        }}
                     >
                        <span className="flex-1">{t(variant.labelKey)}</span>
                        {mode === 'dark' && darkVariant === variant.id && (
                           <Check className="h-3.5 w-3.5" />
                        )}
                     </DropdownMenuItem>
                  ))}
               </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem onClick={() => setMode('system')}>
               <Laptop className="mr-2 h-4 w-4" />
               <span className="flex-1">{t('system')}</span>
               {mode === 'system' && <Check className="h-3.5 w-3.5" />}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}
