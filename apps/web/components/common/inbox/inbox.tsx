'use client';

import { useState } from 'react';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { useNotificationsStore } from '@/store/notifications-store';
import QueryErrorState from '@/components/common/query-error-state';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
   DropdownMenuLabel,
   DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
   MoreHorizontal,
   SlidersHorizontal,
   Trash2,
   CheckCheck,
   Archive,
   ArrowUpDown,
} from 'lucide-react';
import NotificationPreview from './issue-preview';
import IssueLine from './issue-line';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { ChevronLeft } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

export default function Inbox() {
   const tCatalog = useTranslations('catalog');
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const {
      notifications,
      selectedNotification,
      setSelectedNotification,
      markAsRead,
      markAllAsRead,
      getUnreadNotifications,
      deleteAllNotifications,
      deleteReadNotifications,
      deleteCompletedIssueNotifications,
      snoozeNotification,
      isLoading,
      isInitialized,
      error,
      initNotifications,
   } = useNotificationsStore();

   const isMobile = useIsMobile();
   const [showRead, setShowRead] = useState(true);
   const [showUnreadFirst, setShowUnreadFirst] = useState(false);
   const [ordering, setOrdering] = useState('newest');
   const [showId, setShowId] = useState(true);
   const [showStatusIcon, setShowStatusIcon] = useState(true);
   const [showSnoozed, setShowSnoozed] = useState(false);
   const [pendingDelete, setPendingDelete] = useState<'all' | 'read' | 'completed' | null>(null);
   const now = Date.now();

   // Filter and sort notifications based on settings
   const filteredNotifications = notifications
      .filter((notification) => {
         if (!showRead && notification.read) return false;
         if (
            !showSnoozed &&
            notification.snoozedUntil &&
            Date.parse(notification.snoozedUntil) > now
         )
            return false;
         return true;
      })
      .sort((a, b) => {
         if (showUnreadFirst) {
            if (!a.read && b.read) return -1;
            if (a.read && !b.read) return 1;
         }
         // Sort by timestamp (newest first by default)
         const aTime = a.notificationCreatedAt ? Date.parse(a.notificationCreatedAt) : 0;
         const bTime = b.notificationCreatedAt ? Date.parse(b.notificationCreatedAt) : 0;
         return ordering === 'newest' ? bTime - aTime : aTime - bTime;
      });

   const confirmDelete = async () => {
      if (!pendingDelete) return;
      try {
         if (pendingDelete === 'all') await deleteAllNotifications();
         if (pendingDelete === 'read') await deleteReadNotifications();
         if (pendingDelete === 'completed') await deleteCompletedIssueNotifications();
         toast.success(t('inboxUpdated'));
      } catch (err) {
         toast.error(err instanceof Error ? err.message : t('couldNotUpdateInbox'));
      } finally {
         setPendingDelete(null);
      }
   };

   const listPane = (
      <>
         <div className="flex items-center justify-between px-4 h-10 border-b border-border">
            <div className="flex items-center gap-2">
               <SidebarTrigger className="inline-flex lg:hidden" />
               <h2 className="text-lg font-semibold">{t('inbox')}</h2>
               <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                     <Button variant="ghost" size="xs">
                        <MoreHorizontal className="w-4 h-4" />
                     </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                     <DropdownMenuItem onClick={() => setPendingDelete('all')}>
                        <Trash2 className="w-4 h-4 mr-2" />
                        {t('deleteAllNotifications')}
                     </DropdownMenuItem>
                     <DropdownMenuItem onClick={() => setPendingDelete('read')}>
                        <CheckCheck className="w-4 h-4 mr-2" />
                        {t('deleteAllReadNotifications')}
                     </DropdownMenuItem>
                     <DropdownMenuItem onClick={() => setPendingDelete('completed')}>
                        <Archive className="w-4 h-4 mr-2" />
                        {t('deleteNotificationsForCompletedIssues')}
                     </DropdownMenuItem>
                  </DropdownMenuContent>
               </DropdownMenu>
            </div>

            <div className="flex items-center gap-2">
               <Button
                  variant="ghost"
                  size="xs"
                  onClick={markAllAsRead}
                  disabled={getUnreadNotifications().length === 0}
               >
                  <CheckCheck className="w-4 h-4" />
               </Button>
               <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                     <Button variant="ghost" size="xs">
                        <SlidersHorizontal className="w-4 h-4" />
                     </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                     <DropdownMenuLabel className="flex items-center gap-2">
                        <ArrowUpDown className="w-4 h-4" />
                        {tCommon('ordering')}
                     </DropdownMenuLabel>
                     <DropdownMenuCheckboxItem
                        checked={ordering === 'newest'}
                        onCheckedChange={() => setOrdering('newest')}
                     >
                        {t('newest')}
                     </DropdownMenuCheckboxItem>
                     <DropdownMenuCheckboxItem
                        checked={ordering === 'oldest'}
                        onCheckedChange={() => setOrdering('oldest')}
                     >
                        {t('oldest')}
                     </DropdownMenuCheckboxItem>

                     <DropdownMenuSeparator />

                     <div className="p-2 space-y-3">
                        <div className="flex items-center justify-between">
                           <Label htmlFor="show-read" className="text-sm">
                              {t('showRead')}
                           </Label>
                           <Switch
                              id="show-read"
                              checked={showRead}
                              onCheckedChange={setShowRead}
                           />
                        </div>
                        <div className="flex items-center justify-between">
                           <Label htmlFor="show-snoozed" className="text-sm">
                              {t('showSnoozed')}
                           </Label>
                           <Switch
                              id="show-snoozed"
                              checked={showSnoozed}
                              onCheckedChange={(checked) => {
                                 setShowSnoozed(checked);
                                 void initNotifications(checked);
                              }}
                           />
                        </div>
                        <div className="flex items-center justify-between">
                           <Label htmlFor="show-unread-first" className="text-sm">
                              {t('showUnreadFirst')}
                           </Label>
                           <Switch
                              id="show-unread-first"
                              checked={showUnreadFirst}
                              onCheckedChange={setShowUnreadFirst}
                           />
                        </div>
                     </div>

                     <DropdownMenuSeparator />

                     <DropdownMenuLabel>{tCommon('displayProperties')}</DropdownMenuLabel>
                     <div className="p-2 space-y-3">
                        <div className="flex items-center justify-between">
                           <Label htmlFor="show-id" className="text-sm">
                              {t('id')}
                           </Label>
                           <Switch id="show-id" checked={showId} onCheckedChange={setShowId} />
                        </div>
                        <div className="flex items-center justify-between">
                           <Label htmlFor="show-status-icon" className="text-sm">
                              {t('statusAndIcon')}
                           </Label>
                           <Switch
                              id="show-status-icon"
                              checked={showStatusIcon}
                              onCheckedChange={setShowStatusIcon}
                           />
                        </div>
                     </div>
                  </DropdownMenuContent>
               </DropdownMenu>
            </div>
         </div>
         <div className="w-full flex flex-col items-center justify-start overflow-y-scroll h-[calc(100%-40px)] pb-0.25">
            {error ? (
               <QueryErrorState
                  subject={tCatalog('subject.notifications')}
                  error={new Error(error)}
                  onRetry={() => initNotifications()}
               />
            ) : !isInitialized && isLoading ? (
               <div className="w-full flex flex-col gap-2 p-3">
                  {[1, 2, 3, 4].map((i) => (
                     <div
                        key={i}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-border/40"
                     >
                        <Skeleton className="size-8 rounded-full shrink-0" />
                        <div className="flex-1 space-y-1.5 min-w-0">
                           <Skeleton className="h-3.5 w-3/4" />
                           <Skeleton className="h-3 w-1/2" />
                        </div>
                     </div>
                  ))}
               </div>
            ) : filteredNotifications.length === 0 ? (
               <div className="w-full flex flex-col items-center justify-center p-8 text-center text-muted-foreground text-sm">
                  <p>{t('youreAllCaughtUp')}</p>
               </div>
            ) : (
               filteredNotifications.map((notification) => (
                  <IssueLine
                     key={notification.id}
                     notification={notification}
                     isSelected={selectedNotification?.id === notification.id}
                     onClick={() => setSelectedNotification(notification)}
                     showId={showId}
                     showStatusIcon={showStatusIcon}
                     onSnooze={(until) => {
                        void snoozeNotification(notification.id, until).catch((err) => {
                           toast.error(
                              err instanceof Error ? err.message : t('couldNotSnoozeNotification')
                           );
                        });
                     }}
                  />
               ))
            )}
         </div>
         <AlertDialog
            open={pendingDelete !== null}
            onOpenChange={(open) => !open && setPendingDelete(null)}
         >
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{t('updateInbox')}</AlertDialogTitle>
                  <AlertDialogDescription>
                     {pendingDelete === 'all'
                        ? t('allInboxNotificationsWillBe')
                        : pendingDelete === 'read'
                          ? t('allReadInboxNotificationsWill')
                          : t('notificationsForCompletedIssuesWill')}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon('cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={confirmDelete}>
                     {tCommon('continue')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </>
   );

   if (isMobile) {
      return selectedNotification ? (
         <div className="flex flex-col h-full w-full">
            <button
               onClick={() => setSelectedNotification(undefined)}
               className="flex items-center gap-1 px-4 h-10 border-b border-border text-sm text-muted-foreground hover:text-foreground shrink-0"
            >
               <ChevronLeft className="size-4" />
               {t('inbox')}
            </button>
            <div className="flex-1 min-h-0">
               <NotificationPreview notification={selectedNotification} onMarkAsRead={markAsRead} />
            </div>
         </div>
      ) : (
         <div className="flex flex-col h-full w-full">{listPane}</div>
      );
   }

   return (
      <ResizablePanelGroup
         direction="horizontal"
         autoSaveId="inbox-panel-group"
         className="w-full h-full"
      >
         <ResizablePanel defaultSize={350} maxSize={500}>
            {listPane}
         </ResizablePanel>
         <ResizableHandle withHandle />
         <ResizablePanel defaultSize={350} maxSize={500}>
            <NotificationPreview notification={selectedNotification} onMarkAsRead={markAsRead} />
         </ResizablePanel>
      </ResizablePanelGroup>
   );
}
