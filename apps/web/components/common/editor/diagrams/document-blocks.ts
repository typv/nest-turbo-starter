import type { Extensions } from '@tiptap/core';
import { TableKit } from '@tiptap/extension-table';
import { ExcalidrawBlock } from './excalidraw-block';
import { MarkdownTable } from './markdown-table';
import { MermaidCodeBlock } from './mermaid-code-block';

/** Blocks for the pages of a drive; short texts such as issue descriptions go without them. */
export const documentBlocks = (documentId: string): Extensions => [
   MermaidCodeBlock,
   ExcalidrawBlock.configure({ documentId }),
   TableKit.configure({ table: false }),
   MarkdownTable.configure({ renderWrapper: true }),
];
