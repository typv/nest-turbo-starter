'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCycleSettings, useUpdateCycleSettings } from '@/hooks/queries/use-cycles-query';
import type { ExistingActiveIssuesChoice } from '@/services/cycles.service';
import { useTranslations } from 'use-intl';
import { useFormatters } from '@/i18n/use-formatters';

/** 5 January 2020 was a Sunday, day 0 of the week. */
const DAYS = Array.from({ length: 7 }, (_, day) => ({
   value: String(day),
   date: new Date(2020, 0, 5 + day),
}));

export function CycleSettingsDialog({
   teamId,
   open,
   onOpenChange,
}: {
   teamId: string;
   open: boolean;
   onOpenChange: (open: boolean) => void;
}) {
   const { formatDate } = useFormatters();
   const t = useTranslations('issues');
   const tCommon = useTranslations('common');

   const { data: settings, isLoading, isError, error, refetch } = useCycleSettings(teamId, open);
   const updateMutation = useUpdateCycleSettings();
   const [enabled, setEnabled] = React.useState(false);
   const [durationWeeks, setDurationWeeks] = React.useState('2');
   const [startDayOfWeek, setStartDayOfWeek] = React.useState('1');
   const [timeZone, setTimeZone] = React.useState('UTC');
   const [cooldownDays, setCooldownDays] = React.useState('0');
   const [upcomingCycleCount, setUpcomingCycleCount] = React.useState('3');
   const [autoAddActiveIssues, setAutoAddActiveIssues] = React.useState(false);
   const [autoAddCompletedIssues, setAutoAddCompletedIssues] = React.useState(false);
   const [existingActiveIssues, setExistingActiveIssues] =
      React.useState<ExistingActiveIssuesChoice>('keep-in-active');
   const turningOnActiveIssues = autoAddActiveIssues && !settings?.autoAddActiveIssues;

   React.useEffect(() => {
      if (!settings) return;
      setEnabled(settings.enabled);
      setDurationWeeks(String(settings.durationWeeks));
      setStartDayOfWeek(String(settings.startDayOfWeek));
      setTimeZone(settings.timeZone);
      setCooldownDays(String(settings.cooldownDays));
      setUpcomingCycleCount(String(settings.upcomingCycleCount));
      setAutoAddActiveIssues(settings.autoAddActiveIssues);
      setAutoAddCompletedIssues(settings.autoAddCompletedIssues);
      setExistingActiveIssues('keep-in-active');
   }, [settings]);

   const handleSave = async (event: React.FormEvent) => {
      event.preventDefault();
      try {
         await updateMutation.mutateAsync({
            teamId,
            payload: {
               enabled,
               durationWeeks: Number(durationWeeks),
               startDayOfWeek: Number(startDayOfWeek),
               timeZone,
               cooldownDays: Number(cooldownDays),
               upcomingCycleCount: Number(upcomingCycleCount),
               autoAddActiveIssues,
               autoAddCompletedIssues,
               ...(turningOnActiveIssues ? { existingActiveIssues } : {}),
            },
         });
         onOpenChange(false);
      } catch (err) {
         toast.error(err instanceof Error ? err.message : t('couldNotUpdateCycleSettings'));
      }
   };

   return (
      <Dialog open={open} onOpenChange={onOpenChange}>
         <DialogContent className="sm:max-w-[520px]">
            <form onSubmit={handleSave}>
               <DialogHeader>
                  <DialogTitle>{t('cycleSettings')}</DialogTitle>
               </DialogHeader>
               {isLoading ? (
                  <div className="py-8 text-sm text-muted-foreground">
                     {t('loadingCycleSettings')}
                  </div>
               ) : isError ? (
                  <div className="py-6 space-y-3 text-sm">
                     <p className="text-destructive">
                        {error?.message || t('couldNotLoadCycleSettings')}
                     </p>
                     <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
                        {tCommon('retry')}
                     </Button>
                  </div>
               ) : (
                  <div className="space-y-5 py-5">
                     <div className="flex items-center justify-between rounded-md border p-3">
                        <div>
                           <Label htmlFor="cycles-enabled">{t('enableCycles')}</Label>
                           <p className="text-xs text-muted-foreground">
                              {t('automaticallyKeepUpcomingCyclesScheduled')}
                           </p>
                        </div>
                        <Switch
                           id="cycles-enabled"
                           checked={enabled}
                           onCheckedChange={setEnabled}
                        />
                     </div>
                     <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                           <Label htmlFor="cycle-duration">{t('cycleDurationWeeks')}</Label>
                           <Input
                              id="cycle-duration"
                              type="number"
                              min={1}
                              max={8}
                              value={durationWeeks}
                              onChange={(event) => setDurationWeeks(event.target.value)}
                           />
                        </div>
                        <div className="space-y-1.5">
                           <Label>{t('startingDay')}</Label>
                           <Select value={startDayOfWeek} onValueChange={setStartDayOfWeek}>
                              <SelectTrigger>
                                 <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                 {DAYS.map(({ value, date }) => (
                                    <SelectItem key={value} value={value}>
                                       {formatDate(date, 'EEEE')}
                                    </SelectItem>
                                 ))}
                              </SelectContent>
                           </Select>
                        </div>
                        <div className="space-y-1.5 col-span-2">
                           <Label htmlFor="cycle-time-zone">{t('cycleTimezone')}</Label>
                           <Input
                              id="cycle-time-zone"
                              value={timeZone}
                              onChange={(event) => setTimeZone(event.target.value)}
                              placeholder={t('utcOrAsiaHoChi')}
                              aria-describedby="cycle-time-zone-help"
                           />
                           <p id="cycle-time-zone-help" className="text-xs text-muted-foreground">
                              {t('calendarBoundariesAndAutomationUse')}
                           </p>
                        </div>
                        <div className="space-y-1.5">
                           <Label htmlFor="cycle-cooldown">{t('cooldownDays')}</Label>
                           <Input
                              id="cycle-cooldown"
                              type="number"
                              min={0}
                              max={30}
                              value={cooldownDays}
                              onChange={(event) => setCooldownDays(event.target.value)}
                           />
                        </div>
                        <div className="space-y-1.5">
                           <Label htmlFor="upcoming-cycles">{t('upcomingCycles')}</Label>
                           <Input
                              id="upcoming-cycles"
                              type="number"
                              min={0}
                              max={15}
                              value={upcomingCycleCount}
                              onChange={(event) => setUpcomingCycleCount(event.target.value)}
                           />
                        </div>
                     </div>
                     <div className="rounded-md border divide-y">
                        <div className="flex items-center justify-between gap-4 p-3">
                           <div>
                              <Label htmlFor="auto-add-active">{t('activeIssuesDueDate')}</Label>
                              <p className="text-xs text-muted-foreground">
                                 {t('autoAddStartedUnstartedAnd')}
                              </p>
                           </div>
                           <Switch
                              id="auto-add-active"
                              checked={autoAddActiveIssues}
                              onCheckedChange={setAutoAddActiveIssues}
                           />
                        </div>
                        {turningOnActiveIssues && (
                           <div className="flex items-center justify-between gap-4 p-3">
                              <Label htmlFor="existing-active-issues" className="font-normal">
                                 {t('existingActiveIssuesWithoutA')}
                              </Label>
                              <Select
                                 value={existingActiveIssues}
                                 onValueChange={(value) =>
                                    setExistingActiveIssues(value as ExistingActiveIssuesChoice)
                                 }
                              >
                                 <SelectTrigger id="existing-active-issues" className="w-44">
                                    <SelectValue />
                                 </SelectTrigger>
                                 <SelectContent>
                                    <SelectItem value="keep-in-active">
                                       {t('keepInActive')}
                                    </SelectItem>
                                    <SelectItem value="move-to-backlog">
                                       {t('moveToBacklog')}
                                    </SelectItem>
                                 </SelectContent>
                              </Select>
                           </div>
                        )}
                        <div className="flex items-center justify-between gap-4 p-3">
                           <div>
                              <Label htmlFor="auto-add-completed">{t('completedIssues')}</Label>
                              <p className="text-xs text-muted-foreground">
                                 {t('autoAddCompletedIssuesTo')}
                              </p>
                           </div>
                           <Switch
                              id="auto-add-completed"
                              checked={autoAddCompletedIssues}
                              onCheckedChange={setAutoAddCompletedIssues}
                           />
                        </div>
                     </div>
                  </div>
               )}
               <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                     {tCommon('cancel')}
                  </Button>
                  <Button type="submit" disabled={isLoading || isError || updateMutation.isPending}>
                     {updateMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                     ) : (
                        tCommon('saveSettings')
                     )}
                  </Button>
               </DialogFooter>
            </form>
         </DialogContent>
      </Dialog>
   );
}
