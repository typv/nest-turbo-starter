import { mergeAttributes, Node } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { ReactNodeViewRenderer } from '@tiptap/react';
import type { MarkdownSerializerState } from 'prosemirror-markdown';
import { ExcalidrawBlockView } from './excalidraw-block-view';

export interface ExcalidrawBlockOptions {
   documentId: string;
}

/**
 * A drawing in a page. The page keeps only the id, in an ```excalidraw block;
 * the drawing is stored apart. Without an id it is new and not saved yet.
 */
export const ExcalidrawBlock = Node.create<ExcalidrawBlockOptions>({
   name: 'excalidrawBlock',
   group: 'block',
   atom: true,

   addOptions() {
      return { documentId: '' };
   },

   addAttributes() {
      return { drawingId: { default: null, rendered: false } };
   },

   parseHTML() {
      return [
         {
            tag: 'pre',
            // Ahead of the code block, which would take any `pre`.
            priority: 100,
            getAttrs: (element) => {
               const code = element.querySelector('code.language-excalidraw');
               const drawingId = code?.textContent?.trim();
               return drawingId ? { drawingId } : false;
            },
         },
      ];
   },

   renderHTML({ node, HTMLAttributes }) {
      return [
         'pre',
         mergeAttributes(HTMLAttributes),
         ['code', { class: 'language-excalidraw' }, node.attrs.drawingId ?? ''],
      ];
   },

   addNodeView() {
      return ReactNodeViewRenderer(ExcalidrawBlockView);
   },

   addStorage() {
      return {
         markdown: {
            serialize(state: MarkdownSerializerState, node: ProseMirrorNode) {
               if (!node.attrs.drawingId) return;
               state.write(`\`\`\`excalidraw\n`);
               state.text(node.attrs.drawingId, false);
               state.ensureNewLine();
               state.write('```');
               state.closeBlock(node);
            },
         },
      };
   },
});
