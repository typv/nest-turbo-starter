'use client';

import * as React from 'react';
import { FileUp, FolderUp, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useTranslations } from 'use-intl';

interface UploadButtonProps {
   onFiles: (files: File[]) => void;
   /** Gets every file inside the chosen folder, each with its relative path. */
   onFolder: (files: File[]) => void;
}

export function UploadButton({ onFiles, onFolder }: UploadButtonProps) {
   const t = useTranslations('workspace');

   const filesRef = React.useRef<HTMLInputElement>(null);
   const folderRef = React.useRef<HTMLInputElement>(null);

   const pickerProps = (onPick: (files: File[]) => void) => ({
      'type': 'file',
      'multiple': true,
      'className': 'hidden',
      'aria-hidden': true,
      'tabIndex': -1,
      'onChange': (event: React.ChangeEvent<HTMLInputElement>) => {
         const files = Array.from(event.target.files ?? []);
         event.target.value = '';
         if (files.length > 0) onPick(files);
      },
   });

   return (
      <>
         <Input ref={filesRef} {...pickerProps(onFiles)} />
         {/* React has no type for webkitdirectory, so it is passed as a plain attribute. */}
         <Input ref={folderRef} {...pickerProps(onFolder)} {...{ webkitdirectory: '' }} />
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <Button size="xs" variant="ghost">
                  <Upload className="size-4" />
                  {t('upload')}
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
               <DropdownMenuItem onSelect={() => filesRef.current?.click()}>
                  <FileUp className="size-4" />
                  {t('uploadFiles')}
               </DropdownMenuItem>
               <DropdownMenuItem onSelect={() => folderRef.current?.click()}>
                  <FolderUp className="size-4" />
                  {t('uploadFolder')}
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
      </>
   );
}
