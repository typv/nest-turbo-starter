'use client';

import { Button } from '@/components/ui/button';
import { CreateInitiativeDialog } from '@/components/common/initiatives/create-initiative-dialog';
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
   CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useInitiatives, useReplaceInitiativeParents } from '@/hooks/queries/use-initiatives-query';
import type { Initiative } from '@/services/initiatives.service';
import { ChevronRight, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useTranslations } from 'use-intl';

function getAncestorIds(initiativeId: string, initiatives: Initiative[]) {
   const byId = new Map(initiatives.map((initiative) => [initiative.id, initiative]));
   const ancestors = new Set<string>();
   const pending = [...(byId.get(initiativeId)?.parentInitiativeIds ?? [])];
   while (pending.length > 0) {
      const parentId = pending.pop()!;
      if (ancestors.has(parentId)) continue;
      ancestors.add(parentId);
      pending.push(...(byId.get(parentId)?.parentInitiativeIds ?? []));
   }
   return ancestors;
}

function InitiativePicker({
   label,
   candidates,
   disabled,
   onSelect,
}: {
   label: string;
   candidates: Initiative[];
   disabled: boolean;
   onSelect: (initiative: Initiative) => void;
}) {
   const t = useTranslations('projects');

   const [open, setOpen] = useState(false);
   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button size="xs" variant="outline" disabled={disabled || candidates.length === 0}>
               <Plus className="size-3.5" />
               {label}
            </Button>
         </PopoverTrigger>
         <PopoverContent align="start" className="w-72 p-0">
            <Command>
               <CommandInput placeholder={t('findAnInitiative')} />
               <CommandList>
                  <CommandEmpty>{t('noEligibleInitiatives')}</CommandEmpty>
                  <CommandGroup>
                     {candidates.map((candidate) => (
                        <CommandItem
                           key={candidate.id}
                           value={`${candidate.name} ${candidate.id}`}
                           onSelect={() => {
                              onSelect(candidate);
                              setOpen(false);
                           }}
                        >
                           <span className="mr-2">{candidate.icon}</span>
                           <span className="truncate">{candidate.name}</span>
                           <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                        </CommandItem>
                     ))}
                  </CommandGroup>
               </CommandList>
            </Command>
         </PopoverContent>
      </Popover>
   );
}

/** Manage multi-parent initiative relationships inside the current workspace. */
export function InitiativeHierarchySection({ initiative }: { initiative: Initiative }) {
   const t = useTranslations('projects');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const {
      data: initiatives = [],
      isLoading,
      isError,
      error,
      refetch,
   } = useInitiatives(initiative.workspaceId);
   const replaceParents = useReplaceInitiativeParents();
   const [createChildOpen, setCreateChildOpen] = useState(false);
   const byId = useMemo(
      () => new Map(initiatives.map((entry) => [entry.id, entry])),
      [initiatives]
   );
   const parentIds = initiative.parentInitiativeIds ?? [];
   const childIds = initiative.childInitiativeIds ?? [];
   const ancestors = useMemo(
      () => getAncestorIds(initiative.id, initiatives),
      [initiative.id, initiatives]
   );
   const parentCandidates = initiatives.filter(
      (candidate) =>
         candidate.id !== initiative.id &&
         !parentIds.includes(candidate.id) &&
         !(initiative.descendantInitiativeIds ?? []).includes(candidate.id)
   );
   const childCandidates = initiatives.filter(
      (candidate) =>
         candidate.id !== initiative.id &&
         !childIds.includes(candidate.id) &&
         !ancestors.has(candidate.id)
   );

   const setParents = (id: string, nextParentIds: string[]) =>
      replaceParents.mutate({ id, parentInitiativeIds: [...new Set(nextParentIds)] });

   if (isLoading) {
      return (
         <section className="rounded-lg border p-3 text-sm text-muted-foreground">
            {t('loadingInitiativeHierarchy')}
         </section>
      );
   }

   if (isError) {
      return (
         <section className="rounded-lg border p-3 flex items-center justify-between gap-3 text-sm">
            <span className="text-destructive">
               {error instanceof Error ? error.message : t('couldNotLoadInitiativeHierarchy')}
            </span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>
               {tCommon('retry')}
            </Button>
         </section>
      );
   }

   return (
      <section className="rounded-lg border p-3 flex flex-col gap-3">
         <div>
            <div className="flex items-center justify-between gap-2">
               <h2 className="text-sm font-medium">{t('initiativeHierarchy')}</h2>
               <InitiativePicker
                  label={t('addParent')}
                  candidates={parentCandidates}
                  disabled={replaceParents.isPending}
                  onSelect={(parent) => setParents(initiative.id, [...parentIds, parent.id])}
               />
            </div>
            <div className="mt-2 flex flex-col gap-1">
               {parentIds.length > 0 ? (
                  parentIds.map((parentId) => {
                     const parent = byId.get(parentId);
                     if (!parent) return null;
                     return (
                        <div key={parentId} className="flex items-center gap-2 text-sm">
                           <Link
                              href={`/${orgId}/initiative/${parent.id}`}
                              className="flex-1 truncate hover:underline"
                           >
                              {parent.icon} {parent.name}
                           </Link>
                           <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              aria-label={t('removeNameAsParent', { name: parent.name })}
                              disabled={replaceParents.isPending}
                              onClick={() =>
                                 setParents(
                                    initiative.id,
                                    parentIds.filter((id) => id !== parent.id)
                                 )
                              }
                           >
                              <X className="size-3.5" />
                           </Button>
                        </div>
                     );
                  })
               ) : (
                  <p className="text-xs text-muted-foreground">{t('noParentInitiatives')}</p>
               )}
            </div>
         </div>

         <div className="border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
               <h3 className="text-sm font-medium">{t('subInitiatives')}</h3>
               <div className="flex items-center gap-2">
                  <InitiativePicker
                     label={t('addExisting')}
                     candidates={childCandidates}
                     disabled={replaceParents.isPending}
                     onSelect={(child) =>
                        setParents(child.id, [...(child.parentInitiativeIds ?? []), initiative.id])
                     }
                  />
                  <CreateInitiativeDialog
                     open={createChildOpen}
                     onOpenChange={setCreateChildOpen}
                     parentInitiativeIds={[initiative.id]}
                     trigger={
                        <Button size="xs" variant="outline">
                           <Plus className="size-3.5" />
                           {t('createNew')}
                        </Button>
                     }
                  />
               </div>
            </div>
            <div className="mt-2 flex flex-col gap-1">
               {childIds.length > 0 ? (
                  childIds.map((childId) => {
                     const child = byId.get(childId);
                     if (!child) return null;
                     return (
                        <div key={childId} className="flex items-center gap-2 text-sm">
                           <Link
                              href={`/${orgId}/initiative/${child.id}`}
                              className="flex-1 truncate hover:underline"
                           >
                              {child.icon} {child.name}
                           </Link>
                           <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              aria-label={t('removeNameAsSubInitiative', { name: child.name })}
                              disabled={replaceParents.isPending}
                              onClick={() =>
                                 setParents(
                                    child.id,
                                    (child.parentInitiativeIds ?? []).filter(
                                       (id) => id !== initiative.id
                                    )
                                 )
                              }
                           >
                              <X className="size-3.5" />
                           </Button>
                        </div>
                     );
                  })
               ) : (
                  <p className="text-xs text-muted-foreground">{t('noSubInitiatives')}</p>
               )}
            </div>
         </div>
      </section>
   );
}
