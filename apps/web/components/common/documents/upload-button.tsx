'use client';

import * as React from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslations } from 'use-intl';

export function UploadButton({ onFiles }: { onFiles: (files: File[]) => void }) {
   const t = useTranslations('workspace');

   const inputRef = React.useRef<HTMLInputElement>(null);

   return (
      <>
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
               if (files.length > 0) onFiles(files);
            }}
         />
         <Button size="xs" variant="ghost" onClick={() => inputRef.current?.click()}>
            <Upload className="size-4" />
            {t('upload')}
         </Button>
      </>
   );
}
