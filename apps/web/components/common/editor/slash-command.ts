import { Editor, Extension, Range } from '@tiptap/core';
import Suggestion from '@tiptap/suggestion';
import {
   CheckSquare,
   Code,
   Heading1,
   Heading2,
   Heading3,
   Heading4,
   List,
   ListOrdered,
   Minus,
   Network,
   PenLine,
   Quote,
   Table,
   Type,
   type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '@/i18n/types';

export interface CommandItem {
   titleKey: MessageKey<'issues'>;
   descriptionKey: MessageKey<'issues'>;
   icon: LucideIcon;
   /** English words that find the command in every language. */
   searchTerms?: string[];
   command: (params: { editor: Editor; range: Range }) => void;
}

export const SLASH_COMMAND_ITEMS: CommandItem[] = [
   {
      titleKey: 'slashText',
      descriptionKey: 'slashTextDescription',
      icon: Type,
      searchTerms: ['text', 'p', 'paragraph', 'normal'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).setParagraph().run();
      },
   },
   {
      titleKey: 'slashHeading1',
      descriptionKey: 'slashHeading1Description',
      icon: Heading1,
      searchTerms: ['heading 1', 'h1', 'title', 'header', 'large'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run();
      },
   },
   {
      titleKey: 'slashHeading2',
      descriptionKey: 'slashHeading2Description',
      icon: Heading2,
      searchTerms: ['heading 2', 'h2', 'subtitle', 'header', 'medium'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run();
      },
   },
   {
      titleKey: 'slashHeading3',
      descriptionKey: 'slashHeading3Description',
      icon: Heading3,
      searchTerms: ['heading 3', 'h3', 'subheading', 'header', 'small'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run();
      },
   },
   {
      titleKey: 'slashHeading4',
      descriptionKey: 'slashHeading4Description',
      icon: Heading4,
      searchTerms: ['heading 4', 'h4', 'subheading', 'header', 'small'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).setHeading({ level: 4 }).run();
      },
   },
   {
      titleKey: 'slashToDoList',
      descriptionKey: 'slashToDoListDescription',
      icon: CheckSquare,
      searchTerms: ['to-do list', 'todo', 'task', 'checklist', 'checkbox', 'check'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).toggleTaskList().run();
      },
   },
   {
      titleKey: 'slashBulletList',
      descriptionKey: 'slashBulletListDescription',
      icon: List,
      searchTerms: ['bullet list', 'ul', 'unordered', 'point'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).toggleBulletList().run();
      },
   },
   {
      titleKey: 'slashNumberedList',
      descriptionKey: 'slashNumberedListDescription',
      icon: ListOrdered,
      searchTerms: ['numbered list', 'ol', 'ordered', 'count'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).toggleOrderedList().run();
      },
   },
   {
      titleKey: 'slashCodeBlock',
      descriptionKey: 'slashCodeBlockDescription',
      icon: Code,
      searchTerms: ['code block', 'codeblock', 'pre', 'snippet', 'code'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).toggleCodeBlock().run();
      },
   },
   {
      titleKey: 'slashQuote',
      descriptionKey: 'slashQuoteDescription',
      icon: Quote,
      searchTerms: ['quote', 'blockquote', 'cite'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).toggleBlockquote().run();
      },
   },
   {
      titleKey: 'slashDivider',
      descriptionKey: 'slashDividerDescription',
      icon: Minus,
      searchTerms: ['divider', 'hr', 'rule', 'line', 'separator'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).setHorizontalRule().run();
      },
   },
];

const MERMAID_EXAMPLE = 'flowchart LR\n   web[Web] --> api[API]\n   api --> db[(DB)]';

/** Blocks that only the pages of a drive can hold; see `documentBlocks`. */
export const DOCUMENT_COMMAND_ITEMS: CommandItem[] = [
   ...SLASH_COMMAND_ITEMS,
   {
      titleKey: 'slashTable',
      descriptionKey: 'slashTableDescription',
      icon: Table,
      searchTerms: ['table', 'grid', 'rows', 'columns'],
      command: ({ editor, range }) => {
         editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run();
      },
   },
   {
      titleKey: 'slashMermaid',
      descriptionKey: 'slashMermaidDescription',
      icon: Network,
      searchTerms: ['mermaid', 'diagram', 'chart', 'flowchart', 'architecture'],
      command: ({ editor, range }) => {
         editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertContent({
               type: 'codeBlock',
               attrs: { language: 'mermaid' },
               content: [{ type: 'text', text: MERMAID_EXAMPLE }],
            })
            .run();
      },
   },
   {
      titleKey: 'slashDrawing',
      descriptionKey: 'slashDrawingDescription',
      icon: PenLine,
      searchTerms: ['excalidraw', 'drawing', 'draw', 'whiteboard', 'sketch'],
      command: ({ editor, range }) => {
         editor.chain().focus().deleteRange(range).insertContent({ type: 'excalidrawBlock' }).run();
      },
   },
];

export interface SlashCommandState {
   isOpen: boolean;
   query: string;
   range: Range | null;
   clientRect: (() => DOMRect | null) | null;
   command: ((item: CommandItem) => void) | null;
}

export const createSlashCommandExtension = (
   onStateChange: (state: SlashCommandState) => void,
   onKeyDownRef: React.MutableRefObject<((event: KeyboardEvent) => boolean) | null>
) => {
   return Extension.create({
      name: 'slashCommands',

      addProseMirrorPlugins() {
         return [
            Suggestion({
               editor: this.editor,
               char: '/',
               startOfLine: false,
               command: ({ editor, range, props }) => {
                  props.command({ editor, range });
               },
               render: () => {
                  return {
                     onStart: (props) => {
                        onStateChange({
                           isOpen: true,
                           query: props.query,
                           range: props.range,
                           clientRect: props.clientRect || null,
                           command: (item: CommandItem) => props.command(item),
                        });
                     },
                     onUpdate: (props) => {
                        onStateChange({
                           isOpen: true,
                           query: props.query,
                           range: props.range,
                           clientRect: props.clientRect || null,
                           command: (item: CommandItem) => props.command(item),
                        });
                     },
                     onKeyDown: (props) => {
                        if (onKeyDownRef.current) {
                           return onKeyDownRef.current(props.event);
                        }
                        return false;
                     },
                     onExit: () => {
                        onStateChange({
                           isOpen: false,
                           query: '',
                           range: null,
                           clientRect: null,
                           command: null,
                        });
                     },
                  };
               },
            }),
         ];
      },
   });
};
