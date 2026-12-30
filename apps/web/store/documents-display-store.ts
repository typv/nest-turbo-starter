import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import type { DocumentOrdering } from '@/lib/documents-tree';

export type DocOrdering = DocumentOrdering;
export type DocumentsViewType = 'list' | 'grid' | 'gallery';

interface DocumentsDisplayState {
   viewType: DocumentsViewType;
   ordering: DocOrdering;
   pinToTop: boolean;
   /** Whether the list of projects is unfolded. */
   projectsOpen: boolean;

   setViewType: (viewType: DocumentsViewType) => void;
   setOrdering: (ordering: DocOrdering) => void;
   setPinToTop: (pinToTop: boolean) => void;
   setProjectsOpen: (projectsOpen: boolean) => void;
}

export const useDocumentsDisplayStore = create<DocumentsDisplayState>()(
   persist(
      (set) => ({
         viewType: 'list',
         ordering: 'name',
         pinToTop: true,
         projectsOpen: true,

         setViewType: (viewType) => set({ viewType }),
         setOrdering: (ordering) => set({ ordering }),
         setPinToTop: (pinToTop) => set({ pinToTop }),
         setProjectsOpen: (projectsOpen) => set({ projectsOpen }),
      }),
      {
         name: 'documents-display-settings',
         storage: createJSONStorage(() => localStorage),
      }
   )
);
