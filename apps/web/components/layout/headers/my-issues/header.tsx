'use client';

import { MY_ISSUES_TAB_ITEMS, useMyIssuesTab } from '@/components/common/my-issues/use-my-issues';
import { IssueFilterTrigger } from '@/components/common/issues/issue-filter-trigger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { useRightPanelStore } from '@/store/right-panel-store';
import { useSearchStore } from '@/store/search-store';
import { BarChart3, PanelRight, SearchIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { DisplayOptions } from '../display-options';
import Notifications from '../issues/notifications';
import { useTranslations } from 'use-intl';

function HeaderNav() {
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const { isSearchOpen, toggleSearch, closeSearch, setSearchQuery, searchQuery } =
      useSearchStore();
   const searchInputRef = useRef<HTMLInputElement>(null);
   const searchContainerRef = useRef<HTMLDivElement>(null);

   useEffect(() => {
      if (isSearchOpen && searchInputRef.current) {
         searchInputRef.current.focus();
      }
   }, [isSearchOpen]);

   useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
         if (
            searchContainerRef.current &&
            !searchContainerRef.current.contains(event.target as Node) &&
            isSearchOpen &&
            searchQuery.trim() === ''
         ) {
            closeSearch();
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
   }, [isSearchOpen, closeSearch, searchQuery]);

   return (
      <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
         <div className="flex items-center gap-2">
            <SidebarTrigger />
            <span className="text-sm font-medium">{t('myIssues')}</span>
         </div>
         <div className="flex items-center gap-2">
            {isSearchOpen ? (
               <div ref={searchContainerRef} className="relative flex items-center w-64">
                  <SearchIcon className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                     type="search"
                     ref={searchInputRef}
                     value={searchQuery}
                     onChange={(event) => setSearchQuery(event.target.value)}
                     placeholder={tCommon('searchIssues')}
                     className="pl-8 h-7 text-sm"
                     onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                           if (searchQuery.trim() === '') closeSearch();
                           else setSearchQuery('');
                        }
                     }}
                  />
               </div>
            ) : (
               <>
                  <Button
                     variant="ghost"
                     size="icon"
                     onClick={toggleSearch}
                     className="h-8 w-8"
                     aria-label={t('search')}
                  >
                     <SearchIcon className="h-4 w-4" />
                  </Button>
                  <Notifications />
               </>
            )}
         </div>
      </div>
   );
}

function HeaderOptions() {
   const t = useTranslations('layout');
   const tIssues = useTranslations('issues');

   const [tab, setTab] = useMyIssuesTab();
   const { openPanel, togglePanel } = useRightPanelStore();

   return (
      <div className="w-full flex justify-between items-center border-b py-1.5 px-6 h-10">
         <div className="flex min-w-0 items-center gap-3 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1">
               {MY_ISSUES_TAB_ITEMS.map((item) => (
                  <button
                     key={item.value}
                     type="button"
                     onClick={() => void setTab(item.value === 'assigned' ? null : item.value)}
                     className={cn(
                        'px-2.5 h-7 inline-flex items-center whitespace-nowrap rounded-full border text-xs font-medium transition-colors',
                        tab === item.value
                           ? 'bg-foreground/10 text-foreground border-border'
                           : 'bg-foreground/5 border-transparent text-muted-foreground hover:text-foreground hover:bg-foreground/10'
                     )}
                  >
                     {tIssues(item.labelKey)}
                  </button>
               ))}
            </div>
         </div>
         <div className="flex shrink-0 items-center gap-1">
            <IssueFilterTrigger />
            <Button
               size="xs"
               variant={openPanel === 'insights' ? 'secondary' : 'ghost'}
               onClick={() => togglePanel('insights')}
               aria-label={t('toggleInsightsPanel')}
            >
               <BarChart3 className="size-4" />
            </Button>
            <Button
               size="xs"
               variant={openPanel === 'breakdown' ? 'secondary' : 'ghost'}
               onClick={() => togglePanel('breakdown')}
               aria-label={t('toggleBreakdownPanel')}
            >
               <PanelRight className="size-4" />
            </Button>
            <DisplayOptions />
         </div>
      </div>
   );
}

export default function Header() {
   return (
      <>
         <HeaderNav />
         <HeaderOptions />
      </>
   );
}
