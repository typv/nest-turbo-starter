import { create } from 'zustand';

import type { DocumentOrdering } from '@/lib/documents-tree';

export type DocOrdering = DocumentOrdering;

interface DocumentsDisplayState {
   ordering: DocOrdering;
   pinToTop: boolean;

   setOrdering: (ordering: DocOrdering) => void;
   setPinToTop: (pinToTop: boolean) => void;
}

export const useDocumentsDisplayStore = create<DocumentsDisplayState>((set) => ({
   ordering: 'name',
   pinToTop: true,

   setOrdering: (ordering) => set({ ordering }),
   setPinToTop: (pinToTop) => set({ pinToTop }),
}));
