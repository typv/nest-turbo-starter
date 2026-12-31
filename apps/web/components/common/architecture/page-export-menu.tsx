'use client';

import * as React from 'react';
import type { Editor } from '@tiptap/react';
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
import { downloadHtml, downloadMarkdown, type ExportedPage, printPage } from './page-export';

interface PageExportMenuProps {
   documentId: string;
   title: string;
   editor: Editor | null;
}

export function PageExportMenu({ documentId, title, editor }: PageExportMenuProps) {
   const t = useTranslations('architecture');
   const tDiagrams = useTranslations('diagrams');
   const [isExporting, setIsExporting] = React.useState(false);

   const run = async (exportPage: (page: ExportedPage) => Promise<void>) => {
      if (!editor) return;
      setIsExporting(true);
      try {
         await exportPage({ documentId, title, editor, t: tDiagrams });
      } catch (error) {
         console.error('Could not export the page', error);
         toast.error(t('couldNotExport'));
      } finally {
         setIsExporting(false);
      }
   };

   return (
      <DropdownMenu modal={false}>
         <DropdownMenuTrigger asChild>
            <Button size="xs" variant="outline" disabled={!editor || isExporting}>
               <Download className="size-3.5" />
               {isExporting ? t('exporting') : t('export')}
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void run(printPage)}>
               {t('exportPdf')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void run(downloadHtml)}>
               {t('exportHtml')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void run(downloadMarkdown)}>
               {t('exportMarkdown')}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}
