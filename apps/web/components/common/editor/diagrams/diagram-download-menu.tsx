'use client';

import * as React from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadFile, toFileName } from '@/lib/download-file';
import { svgToPng } from './diagram-files';

const stop = (event: React.SyntheticEvent) => event.stopPropagation();

interface DiagramDownloadMenuProps {
   name: string;
   toSvg: () => Promise<string>;
   /** The file that the diagram can be edited from again. */
   source: { label: string; extension: string; type: string; content: () => string };
}

export function DiagramDownloadMenu({ name, toSvg, source }: DiagramDownloadMenuProps) {
   const t = useTranslations('diagrams');

   const save = async (extension: string, type: string, content: () => Promise<BlobPart>) => {
      try {
         downloadFile(await content(), type, toFileName(name, extension));
      } catch (error) {
         console.error('Could not download the diagram', error);
         toast.error(t('couldNotDownload'));
      }
   };

   return (
      // Clicks and keys in the menu would otherwise reach the editor around the block.
      <div onClick={stop} onKeyDown={stop}>
         <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
               <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onMouseDown={(event) => event.preventDefault()}
               >
                  <Download className="size-3.5" />
                  {t('download')}
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
               <DropdownMenuItem
                  onSelect={() =>
                     void save('png', 'image/png', async () => svgToPng(await toSvg()))
                  }
               >
                  {t('pngImage')}
               </DropdownMenuItem>
               <DropdownMenuItem onSelect={() => void save('svg', 'image/svg+xml', toSvg)}>
                  {t('svgImage')}
               </DropdownMenuItem>
               <DropdownMenuItem
                  onSelect={() =>
                     void save(source.extension, source.type, async () => source.content())
                  }
               >
                  {source.label}
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
      </div>
   );
}
