import { getHTMLFromFragment } from '@tiptap/core';
import { Table } from '@tiptap/extension-table';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { MarkdownSerializerState } from 'prosemirror-markdown';

/** The text written so far and the prefix of its lines are not part of the public types. */
type SerializerState = MarkdownSerializerState & { inTable?: boolean; out: string; delim: string };

const DELIMITERS: Record<string, string> = { left: ':--', center: ':-:', right: '--:' };

const children = (node: ProseMirrorNode) =>
   Array.from({ length: node.childCount }, (_, index) => node.child(index));

/** Markdown tables have one header row and cells of plain text. */
function fitsMarkdown(table: ProseMirrorNode) {
   return children(table).every((row, index) =>
      children(row).every(
         (cell) =>
            cell.type.name === (index === 0 ? 'tableHeader' : 'tableCell') &&
            cell.attrs.colspan === 1 &&
            cell.attrs.rowspan === 1 &&
            children(cell).every((block) => block.type.name === 'paragraph')
      )
   );
}

/** Rendered apart from the page, so that only the text of this cell gets escaped. */
function cellText(state: SerializerState, cell: ProseMirrorNode) {
   const { out, delim } = state;
   state.delim = '';
   const paragraphs = children(cell).map((paragraph) => {
      state.out = '';
      state.renderInline(paragraph);
      return state.out;
   });
   state.out = out;
   state.delim = delim;
   return paragraphs
      .join('<br>')
      .replace(/\s*\n\s*/g, ' ')
      .replaceAll('|', '\\|');
}

const line = (cells: string[]) => `| ${cells.join(' | ')} |`;

/**
 * Saves a table as Markdown. The serializer of `tiptap-markdown` leaves a "|"
 * inside a cell as it is, which splits the cell the next time the page opens.
 */
export const MarkdownTable = Table.extend({
   addStorage() {
      return {
         markdown: {
            serialize(state: SerializerState, table: ProseMirrorNode) {
               if (!fitsMarkdown(table)) {
                  state.write(getHTMLFromFragment(Fragment.from(table), table.type.schema));
                  state.closeBlock(table);
                  return;
               }
               // Ends the block before the table, which would otherwise end inside the first cell.
               state.write('');
               state.inTable = true;
               const [header, ...rows] = children(table).map((row) =>
                  line(children(row).map((cell) => cellText(state, cell)))
               );
               state.inTable = false;
               const delimiters = children(table.child(0)).map(
                  (cell) => DELIMITERS[cell.attrs.align] ?? '---'
               );
               for (const text of [header, line(delimiters), ...rows]) {
                  state.write(text);
                  state.ensureNewLine();
               }
               state.closeBlock(table);
            },
         },
      };
   },
});
