import CodeBlock from '@tiptap/extension-code-block';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { MermaidBlockView } from './mermaid-block-view';

const isMermaid = (attrs: { language?: string | null }) => attrs.language === 'mermaid';

/** Draws ```mermaid blocks. Code in every other language looks as it always did. */
export const MermaidCodeBlock = CodeBlock.extend({
   addNodeView() {
      const diagram = ReactNodeViewRenderer(MermaidBlockView, {
         // Another language needs the plain view, so let the editor build a new one.
         update: ({ newNode, updateProps }) => {
            if (newNode.type.name !== 'codeBlock' || !isMermaid(newNode.attrs)) return false;
            updateProps();
            return true;
         },
      });

      return (props) => {
         if (isMermaid(props.node.attrs)) return diagram(props);
         const dom = document.createElement('pre');
         const contentDOM = document.createElement('code');
         if (props.node.attrs.language) {
            contentDOM.className = `language-${props.node.attrs.language}`;
         }
         dom.append(contentDOM);
         return { dom, contentDOM };
      };
   },
});
