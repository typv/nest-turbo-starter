'use client';

import * as React from 'react';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { useReviews } from '@/hooks/queries/use-reviews-query';
import QueryErrorState from '@/components/common/query-error-state';
import { Review, ReviewList, ReviewStatus } from '@/types/review';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ReactNode, useState } from 'react';
import { ReviewDetail, ReviewSection } from './review-detail';
import { PrIcon } from './review-shared';
import { Skeleton } from '@/components/ui/skeleton';
import { useReviewsFilterStore } from '@/store/reviews-filter-store';
import { useReviewsDisplayStore } from '@/store/reviews-display-store';
import { ReviewFilter } from './review-filter';
import { ReviewDisplayOptions } from './review-display-options';
import { useTranslations } from 'use-intl';
import type { MessageKey } from '@/i18n/types';

/** Hand-drawn empty-state sketch (paper plane over a folded sheet). */
function EmptySketch() {
   return (
      <svg width="150" height="120" viewBox="0 0 150 120" fill="none" aria-hidden>
         <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M28 78l58-22 34 30-64 16z" />
            <path d="M28 78l30-6 28 28" />
            <path d="M86 56l-8 40" strokeDasharray="4 4" />
            <path d="M104 34c8-10 22-12 26-6s-4 16-14 18" />
            <path d="M116 46c-4 2-8 2-12 0" />
            <path d="M44 66l6-2M56 84l6-2M70 92l6-2" strokeDasharray="3 4" />
         </g>
      </svg>
   );
}

const GROUP_LABELS: Record<ReviewStatus, MessageKey<'workspace'>> = {
   open: 'open',
   merged: 'merged',
   closed: 'closed',
};

function ReviewRow({
   review,
   orgId,
   selected,
}: {
   review: Review;
   orgId: string;
   selected: boolean;
}) {
   return (
      <Link
         href={`/${orgId}/review/${review.id}`}
         className={cn(
            'flex items-center gap-2 px-4 py-2 text-sm border-b border-border/40 transition-colors',
            selected ? 'bg-accent/60' : 'hover:bg-sidebar/50'
         )}
      >
         <PrIcon status={review.status} />
         <span className="flex-1 truncate">{review.title}</span>
         <span className="text-xs text-muted-foreground shrink-0">{review.timeAgo}</span>
      </Link>
   );
}

/** Collapsible status group: the header arrow really opens and closes the rows. */
function ReviewGroup({
   label,
   count,
   children,
}: {
   label: string;
   count: number;
   children: ReactNode;
}) {
   const [open, setOpen] = useState(true);
   return (
      <div>
         <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="w-full flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-[color-mix(in_oklab,var(--accent)_30%,var(--container))] border-b border-border/40 cursor-pointer select-none"
         >
            {label}
            <svg
               width="8"
               height="8"
               viewBox="0 0 8 8"
               className={cn(
                  'text-muted-foreground transition-transform duration-200',
                  !open && '-rotate-90'
               )}
               aria-hidden
            >
               <path d="M1 3l3 3 3-3" stroke="currentColor" strokeWidth="1.2" fill="none" />
            </svg>
            <span className="ml-auto text-muted-foreground font-normal">{count}</span>
         </button>
         <div
            className={cn(
               'grid transition-[grid-template-rows] duration-200 ease-out',
               open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            )}
         >
            <div className="overflow-hidden">{children}</div>
         </div>
      </div>
   );
}

interface ReviewsProps {
   /** Which list tab is active ("/reviews" vs "/reviews/created"). */
   listTab?: ReviewList;
   /** Selected review (detail routes). */
   selectedReviewId?: string;
   section?: ReviewSection;
}

/** Reviews split view: list panel (For you / Created) + detail or empty state. */
export default function Reviews({
   listTab = 'for-you',
   selectedReviewId,
   section = 'overview',
}: ReviewsProps) {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('workspace');
   const tCommon = useTranslations('common');

   const { orgId } = useParams<{ orgId: string }>();
   const { data: allReviews = [], isLoading, isError, error, refetch } = useReviews();
   const forYou = allReviews.filter((r) => r.list === 'for-you');
   const createdByYou = allReviews.filter((r) => r.list === 'created');
   const { statuses } = useReviewsFilterStore();
   const { grouping, ordering, showCompleted } = useReviewsDisplayStore();

   const rawSource = listTab === 'for-you' ? forYou : createdByYou;

   const source = React.useMemo(() => {
      let list = rawSource.slice();
      if (!showCompleted) {
         list = list.filter((r) => r.status !== 'merged');
      }
      if (statuses.length > 0) {
         list = list.filter((r) => statuses.includes(r.status));
      }
      if (ordering === 'title') {
         list.sort((a, b) => a.title.localeCompare(b.title));
      }
      return list;
   }, [rawSource, showCompleted, statuses, ordering]);

   const groups = React.useMemo(() => {
      if (grouping === 'none') {
         return [{ label: t('allReviews'), items: source }];
      }
      return (['open', 'merged', 'closed'] as ReviewStatus[])
         .map((status) => ({
            label:
               status === 'merged' && listTab === 'for-you'
                  ? tCommon('completed')
                  : t(GROUP_LABELS[status]),
            items: source.filter((review) => review.status === status),
         }))
         .filter((group) => group.items.length > 0);
   }, [grouping, t, source, listTab, tCommon]);

   return (
      <div className="w-full h-full flex overflow-hidden">
         <div className="w-[420px] max-w-[45%] shrink-0 border-r h-full flex flex-col bg-container">
            <div className="flex items-center justify-between px-4 py-1.5 h-10 border-b shrink-0">
               <div className="flex items-center gap-2">
                  <SidebarTrigger />
                  <span className="text-sm font-medium">{t('reviews')}</span>
               </div>
               <div className="flex items-center gap-1 text-muted-foreground">
                  <ReviewFilter />
                  <ReviewDisplayOptions />
               </div>
            </div>
            <div className="flex items-center gap-1.5 px-4 py-2 shrink-0">
               <Link
                  href={`/${orgId}/reviews`}
                  className={cn(
                     'px-2.5 py-1 rounded-md border text-xs font-medium transition-colors',
                     listTab === 'for-you'
                        ? 'bg-accent border-transparent'
                        : 'text-muted-foreground hover:bg-accent/50'
                  )}
               >
                  {t('forYou')}
               </Link>
               <Link
                  href={`/${orgId}/reviews/created`}
                  className={cn(
                     'px-2.5 py-1 rounded-md border text-xs font-medium transition-colors',
                     listTab === 'created'
                        ? 'bg-accent border-transparent'
                        : 'text-muted-foreground hover:bg-accent/50'
                  )}
               >
                  {t('createdReviews')}
               </Link>
            </div>
            <div className="flex-1 overflow-y-auto">
               {isError ? (
                  <QueryErrorState
                     subject={tCatalog('subject.reviews')}
                     error={error}
                     onRetry={() => refetch()}
                  />
               ) : isLoading ? (
                  <div className="p-3 space-y-2">
                     {[1, 2, 3].map((i) => (
                        <div
                           key={i}
                           className="flex items-center gap-3 p-2.5 rounded border border-border/30"
                        >
                           <Skeleton className="size-4 rounded-full" />
                           <Skeleton className="h-4 flex-1" />
                           <Skeleton className="h-3 w-16" />
                        </div>
                     ))}
                  </div>
               ) : source.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                     {t('noReviewsMatchingActiveFilters')}
                  </div>
               ) : (
                  groups.map((group) => (
                     <ReviewGroup key={group.label} label={group.label} count={group.items.length}>
                        {group.items.map((review) => (
                           <ReviewRow
                              key={review.id}
                              review={review}
                              orgId={orgId}
                              selected={review.id === selectedReviewId}
                           />
                        ))}
                     </ReviewGroup>
                  ))
               )}
            </div>
         </div>

         <div className="flex-1 min-w-0 h-full overflow-hidden">
            {selectedReviewId ? (
               <ReviewDetail reviewId={selectedReviewId} section={section} />
            ) : (
               <div className="h-full flex flex-col items-center justify-center gap-4 text-muted-foreground">
                  <EmptySketch />
                  <span className="text-sm">{t('countReviews', { count: source.length })}</span>
               </div>
            )}
         </div>
      </div>
   );
}
