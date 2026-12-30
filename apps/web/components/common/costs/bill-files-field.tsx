'use client';

import { useRef } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BillFile } from '@/services/costs.service';
import { useTranslations } from 'use-intl';

/** Matches the server. */
export const MAX_BILL_FILES = 10;

/** A file that is uploaded when the bill is saved. */
export interface NewFile {
   key: string;
   file: File;
   error?: string;
}

function FileRow({
   name,
   error,
   removeLabel,
   onRemove,
   disabled,
}: {
   name: string;
   error?: string;
   removeLabel: string;
   onRemove: () => void;
   disabled?: boolean;
}) {
   return (
      <li className="flex items-center gap-2 px-3 py-1.5">
         <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
         <div className="min-w-0 flex-1">
            <p className="truncate text-sm" title={name}>
               {name}
            </p>
            {error && <p className="text-xs text-destructive">{error}</p>}
         </div>
         <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0 text-muted-foreground"
            aria-label={removeLabel}
            onClick={onRemove}
            disabled={disabled}
         >
            <X className="size-3.5" />
         </Button>
      </li>
   );
}

interface BillFilesFieldProps {
   saved: BillFile[];
   added: NewFile[];
   onAdd: (files: File[]) => void;
   onRemoveSaved: (id: string) => void;
   onRemoveAdded: (key: string) => void;
   disabled?: boolean;
}

/** Nothing is uploaded or deleted here; that happens when the bill is saved. */
export function BillFilesField({
   saved,
   added,
   onAdd,
   onRemoveSaved,
   onRemoveAdded,
   disabled,
}: BillFilesFieldProps) {
   const t = useTranslations('workspace');
   const inputRef = useRef<HTMLInputElement>(null);
   const count = saved.length + added.length;

   return (
      <div className="space-y-2" role="group" aria-labelledby="bill-files-title">
         <div className="flex items-center justify-between gap-2">
            <span id="bill-files-title" className="text-sm font-medium">
               {t('evidence')}
            </span>
            <Input
               ref={inputRef}
               type="file"
               multiple
               className="hidden"
               aria-hidden
               tabIndex={-1}
               onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = '';
                  if (files.length > 0) onAdd(files);
               }}
            />
            <Button
               type="button"
               size="xs"
               variant="outline"
               onClick={() => inputRef.current?.click()}
               disabled={disabled || count >= MAX_BILL_FILES}
            >
               <Paperclip className="size-3.5" />
               {t('attachEvidence')}
            </Button>
         </div>
         {count > 0 && (
            <ul className="divide-y rounded-md border">
               {saved.map(({ id, name }) => (
                  <FileRow
                     key={id}
                     name={name}
                     removeLabel={t('removeFileName', { name })}
                     onRemove={() => onRemoveSaved(id)}
                     disabled={disabled}
                  />
               ))}
               {added.map(({ key, file, error }) => (
                  <FileRow
                     key={key}
                     name={file.name}
                     error={error}
                     removeLabel={t('removeFileName', { name: file.name })}
                     onRemove={() => onRemoveAdded(key)}
                     disabled={disabled}
                  />
               ))}
            </ul>
         )}
         <p
            aria-live="polite"
            className={
               count > MAX_BILL_FILES ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'
            }
         >
            {t('evidenceHint', { count: MAX_BILL_FILES })}
         </p>
      </div>
   );
}
