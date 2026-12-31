'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useIsCostsHidden } from '@/hooks/queries/use-costs-query';
import { useIsWorkspaceGuest } from '@/hooks/queries/use-workspaces-query';
import { cn } from '@/lib/utils';
import {
   resolveOrder,
   SidebarBadgeStyle,
   SidebarItemKey,
   SidebarSection,
   SidebarVisibility,
   useSidebarPrefsStore,
} from '@/store/sidebar-prefs-store';
import {
   Activity,
   Box,
   CalendarCheck,
   Check,
   ChevronDown,
   Compass,
   ContactRound,
   FileText,
   FolderKanban,
   GripVertical,
   Inbox,
   Layers,
   LucideIcon,
   UserRound,
   Target,
   Wallet,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

interface ItemConfig {
   key: SidebarItemKey;
   labelKey: MessageKey<'layout'>;
   icon: LucideIcon;
   /** Items with a badge get the "Show when badged" option. */
   badged?: boolean;
}

export const PERSONAL_ITEMS: ItemConfig[] = [
   { key: 'inbox', labelKey: 'inbox', icon: Inbox, badged: true },
   // { key: 'reviews', label: 'Reviews', icon: GitPullRequestArrow, badged: true },
   { key: 'my-issues', labelKey: 'myIssues', icon: FolderKanban },
];

export const WORKSPACE_ITEMS: ItemConfig[] = [
   { key: 'initiatives', labelKey: 'initiatives', icon: Compass },
   { key: 'projects', labelKey: 'projects', icon: Box },
   { key: 'views', labelKey: 'views', icon: Layers },
   { key: 'documents', labelKey: 'documents', icon: FileText },
   { key: 'costs', labelKey: 'costs', icon: Wallet },
   { key: 'targets', labelKey: 'targets', icon: Target },
   { key: 'recurring-tasks', labelKey: 'recurringTasks', icon: CalendarCheck },
   { key: 'uptime', labelKey: 'uptime', icon: Activity },
   { key: 'teams', labelKey: 'teams', icon: ContactRound },
   { key: 'members', labelKey: 'members', icon: UserRound },
];

export const HIDDEN_FROM_GUESTS: SidebarItemKey[] = ['targets', 'recurring-tasks', 'uptime'];

const VISIBILITY_LABELS: Record<SidebarVisibility, MessageKey<'layout'>> = {
   always: 'alwaysShow',
   badged: 'showWhenBadged',
   never: 'dontShow',
};

function VisibilityDropdown({
   value,
   options,
   onChange,
}: {
   value: SidebarVisibility;
   options: SidebarVisibility[];
   onChange: (value: SidebarVisibility) => void;
}) {
   const t = useTranslations('layout');
   return (
      <DropdownMenu>
         <DropdownMenuTrigger className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors outline-none">
            {t(VISIBILITY_LABELS[value])}
            <ChevronDown className="size-3.5" />
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end" className="min-w-44">
            {options.map((option) => (
               <DropdownMenuItem key={option} onClick={() => onChange(option)}>
                  {t(VISIBILITY_LABELS[option])}
                  {value === option && <Check className="ml-auto size-3.5" />}
               </DropdownMenuItem>
            ))}
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

/** One section (Personal / Workspace): rows reorderable by dragging the grip. */
function ItemSection({ section, items }: { section: SidebarSection; items: ItemConfig[] }) {
   const t = useTranslations('layout');

   const { visibility, order, setVisibility, moveItem } = useSidebarPrefsStore();
   const [dragIndex, setDragIndex] = useState<number | null>(null);
   const [overIndex, setOverIndex] = useState<number | null>(null);
   /** Only start a drag when it was initiated from the grip handle. */
   const dragFromGrip = useRef(false);

   const orderedKeys = resolveOrder(
      order[section],
      items.map((item) => item.key)
   );
   const ordered = orderedKeys
      .map((key) => items.find((item) => item.key === key))
      .filter((item): item is ItemConfig => Boolean(item));

   const resetDrag = () => {
      setDragIndex(null);
      setOverIndex(null);
      dragFromGrip.current = false;
   };

   return (
      <div className="rounded-lg border divide-y divide-border/60">
         {ordered.map((item, index) => {
            const current = visibility[item.key] ?? 'always';
            const options: SidebarVisibility[] = item.badged
               ? ['always', 'badged', 'never']
               : ['always', 'never'];
            return (
               <div
                  key={item.key}
                  draggable
                  onDragStart={(event) => {
                     if (!dragFromGrip.current) {
                        event.preventDefault();
                        return;
                     }
                     event.dataTransfer.effectAllowed = 'move';
                     setDragIndex(index);
                  }}
                  onDragOver={(event) => {
                     event.preventDefault();
                     if (dragIndex !== null) setOverIndex(index);
                  }}
                  onDrop={(event) => {
                     event.preventDefault();
                     if (dragIndex !== null && dragIndex !== index) {
                        moveItem(section, ordered[dragIndex].key, item.key);
                     }
                     resetDrag();
                  }}
                  onDragEnd={resetDrag}
                  className={cn(
                     'flex items-center gap-2 px-3 py-2.5 transition-colors',
                     dragIndex === index && 'opacity-40',
                     overIndex === index &&
                        dragIndex !== null &&
                        dragIndex !== index &&
                        'bg-accent/50'
                  )}
               >
                  <span
                     onMouseDown={() => (dragFromGrip.current = true)}
                     onMouseUp={() => (dragFromGrip.current = false)}
                     className="cursor-grab active:cursor-grabbing text-muted-foreground/50 hover:text-muted-foreground shrink-0"
                     aria-label={t('reorderLabel', { label: t(item.labelKey) })}
                  >
                     <GripVertical className="size-3.5" />
                  </span>
                  <item.icon
                     className={cn(
                        'size-4 shrink-0',
                        current === 'never' && 'text-muted-foreground/50'
                     )}
                  />
                  <span
                     className={cn(
                        'flex-1 text-sm',
                        current === 'never' && 'text-muted-foreground/60'
                     )}
                  >
                     {t(item.labelKey)}
                  </span>
                  <VisibilityDropdown
                     value={current}
                     options={options}
                     onChange={(value) => setVisibility(item.key, value)}
                  />
               </div>
            );
         })}
      </div>
   );
}

/** Linear-style "Customize sidebar" modal (badge style, visibility, drag & drop order). */
export function CustomizeSidebarDialog({
   open,
   onOpenChange,
}: {
   open: boolean;
   onOpenChange: (open: boolean) => void;
}) {
   const t = useTranslations('layout');
   const tCommon = useTranslations('common');

   const { badgeStyle, setBadgeStyle } = useSidebarPrefsStore();
   const costsHidden = useIsCostsHidden();
   const isGuest = useIsWorkspaceGuest();

   return (
      <Dialog open={open} onOpenChange={onOpenChange}>
         <DialogContent className="sm:max-w-md p-0 gap-0">
            <DialogHeader className="px-5 pt-5 pb-3">
               <DialogTitle className="text-base">{t('customizeSidebar')}</DialogTitle>
            </DialogHeader>
            <div className="px-5 pb-5 flex flex-col gap-5 overflow-y-auto max-h-[70vh]">
               <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                  <span className="text-sm">{t('defaultBadgeStyle')}</span>
                  <DropdownMenu>
                     <DropdownMenuTrigger className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors outline-none">
                        {badgeStyle === 'count' ? (
                           <span className="text-xs bg-accent rounded px-1">1</span>
                        ) : (
                           <span className="size-1.5 rounded-full bg-muted-foreground inline-block" />
                        )}
                        {badgeStyle === 'count' ? t('count') : t('dot')}
                        <ChevronDown className="size-3.5" />
                     </DropdownMenuTrigger>
                     <DropdownMenuContent align="end" className="min-w-32">
                        {(['count', 'dot'] as SidebarBadgeStyle[]).map((style) => (
                           <DropdownMenuItem key={style} onClick={() => setBadgeStyle(style)}>
                              {style === 'count' ? t('count') : t('dot')}
                              {badgeStyle === style && <Check className="ml-auto size-3.5" />}
                           </DropdownMenuItem>
                        ))}
                     </DropdownMenuContent>
                  </DropdownMenu>
               </div>

               <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">{t('personal')}</span>
                  <ItemSection section="personal" items={PERSONAL_ITEMS} />
               </div>

               <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">{tCommon('workspace')}</span>
                  <ItemSection
                     section="workspace"
                     items={WORKSPACE_ITEMS.filter(
                        (item) =>
                           (item.key !== 'costs' || !costsHidden) &&
                           (!HIDDEN_FROM_GUESTS.includes(item.key) || !isGuest)
                     )}
                  />
               </div>
            </div>
         </DialogContent>
      </Dialog>
   );
}
