'use client';

import * as React from 'react';
import { ArrowLeft, Sparkles, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslations } from 'use-intl';

interface StepInviteProps {
   inviteEmails: string[];
   setInviteEmails: (emails: string[]) => void;
   onFinish: () => void;
   onBack: () => void;
   isSubmitting: boolean;
}

export function StepInvite({
   inviteEmails,
   setInviteEmails,
   onFinish,
   onBack,
   isSubmitting,
}: StepInviteProps) {
   const t = useTranslations('auth');

   const [emailInput, setEmailInput] = React.useState('');

   const handleAddEmail = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' || e.key === ',') {
         e.preventDefault();
         const clean = emailInput.trim().toLowerCase();
         if (clean && clean.includes('@') && !inviteEmails.includes(clean)) {
            setInviteEmails([...inviteEmails, clean]);
            setEmailInput('');
         }
      }
   };

   const removeEmail = (target: string) => {
      setInviteEmails(inviteEmails.filter((em) => em !== target));
   };

   const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      // If there is un-entered text in input, add it if valid
      if (emailInput.trim() && emailInput.includes('@')) {
         const clean = emailInput.trim().toLowerCase();
         if (!inviteEmails.includes(clean)) {
            setInviteEmails([...inviteEmails, clean]);
         }
      }
      onFinish();
   };

   return (
      <form onSubmit={handleSubmit} className="space-y-6">
         <div className="space-y-1 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-500 text-[11px] font-medium tracking-wide">
               <Users className="size-3" />
               {t('step3Of3')}
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
               {t('inviteYourTeammates')}
            </h2>
            <p className="text-xs text-muted-foreground">{t('linearWorksBestWithYour')}</p>
         </div>

         {/* Email Input Tags */}
         <div className="space-y-2">
            <Label htmlFor="invite-input" className="text-xs font-medium text-foreground">
               {t.rich('emailAddressesOptional', {
                  span: (chunks) => (
                     <span className="text-muted-foreground font-normal">{chunks}</span>
                  ),
               })}
            </Label>
            <div className="p-2 min-h-[72px] rounded-lg border border-input bg-background/60 focus-within:ring-1 focus-within:ring-ring space-y-2">
               {inviteEmails.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                     {inviteEmails.map((email) => (
                        <span
                           key={email}
                           className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-muted text-xs text-foreground font-medium border border-border/60"
                        >
                           <span className="truncate max-w-[180px]">{email}</span>
                           <button
                              type="button"
                              onClick={() => removeEmail(email)}
                              className="text-muted-foreground hover:text-foreground text-xs leading-none"
                           >
                              ×
                           </button>
                        </span>
                     ))}
                  </div>
               )}
               <Input
                  id="invite-input"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyDown={handleAddEmail}
                  placeholder={
                     inviteEmails.length === 0
                        ? t('colleagueCompanyComPressEnter')
                        : t('addMoreEmails')
                  }
                  className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1 bg-transparent"
               />
            </div>
            <p className="text-[11px] text-muted-foreground">
               {t.rich('typeAnEmailAndPress', {
                  kbd: (chunks) => (
                     <kbd className="px-1 py-0.5 bg-muted rounded border text-[10px]">{chunks}</kbd>
                  ),
               })}
            </p>
         </div>

         {/* Bottom Action Buttons */}
         <div className="pt-2 flex items-center justify-between">
            <Button
               type="button"
               variant="outline"
               size="sm"
               onClick={onBack}
               disabled={isSubmitting}
               className="h-9 px-4 text-xs font-medium"
            >
               <ArrowLeft className="size-3.5 mr-1.5" />
               {t('back')}
            </Button>
            <div className="flex items-center gap-2">
               <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onFinish}
                  disabled={isSubmitting}
                  className="h-9 text-xs text-muted-foreground hover:text-foreground"
               >
                  {t('skipForNow')}
               </Button>
               <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-9 px-5 text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm"
               >
                  {isSubmitting ? (
                     <>
                        <div className="size-3.5 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                        {t('settingUp')}
                     </>
                  ) : (
                     <>
                        <Sparkles className="size-3.5 mr-1.5" />
                        {t('finishSetup')}
                     </>
                  )}
               </Button>
            </div>
         </div>
      </form>
   );
}
