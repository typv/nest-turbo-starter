import ts from 'typescript';

/** Finds text a user can read that is written in the source instead of in `messages/`. */
export interface HardcodedText {
   line: number;
   text: string;
}

const DISPLAY_ATTRIBUTE =
   /^(alt|title|label|subject|heading|description|placeholder|tooltip|subtitle|hint|message|aria-(label|description|placeholder|roledescription|valuetext)|.+(Label|Title|Text|Description|Placeholder|Message|Heading|Hint))$/;

/** Props and properties whose strings are never shown. */
const TECHNICAL_NAME =
   /^(className|classNames|style|id|key|href|src|d|viewBox|type|variant|size|value|accessor|displayName|align|side|role|name|htmlFor|method|headers|Authorization|locale|timeZone|event|queryKey|mode|color|fill|stroke|transform|autoComplete|target|rel|format|defaultValue|aria-keyshortcuts|data-[\w-]+)$/;

const DISPLAY_CALL =
   /^(toast(\.\w+)?|(window\.)?(confirm|alert|prompt)|set\w*(Error|Message|Notice))$/;
const TECHNICAL_CALL =
   /^(console\.\w+|cn|clsx|cva|twMerge|t|tCommon|t\.\w+|\w*Translations|import|require|\w+\.(includes|startsWith|endsWith|split|replace|join|getItem|setItem|append|set|get|has|querySelector|addEventListener|removeEventListener|setAttribute|createElement|match|test))$/;

const hasWord = (text: string) => /\p{L}{2}/u.test(text);
const looksLikeProse = (text: string) =>
   /^\p{Lu}\p{Ll}+([ ,.!?:…'’-]|$)/u.test(text) ||
   /^\p{L}[\p{L}'’]*( [\p{L}'’(“"]+){2,}/u.test(text);

function literalText(node: ts.Node): string | null {
   if (ts.isStringLiteralLike(node)) return node.text;
   if (ts.isTemplateExpression(node)) {
      return node.head.text + node.templateSpans.map((span) => `{}${span.literal.text}`).join('');
   }
   return null;
}

/** True when the value of `node` is what the surrounding expression shows. */
function isShown(node: ts.Node): boolean {
   const { parent } = node;
   if (!parent) return false;
   if (ts.isJsxExpression(parent)) {
      return ts.isJsxAttribute(parent.parent)
         ? DISPLAY_ATTRIBUTE.test(parent.parent.name.getText())
         : true;
   }
   if (ts.isJsxAttribute(parent)) return DISPLAY_ATTRIBUTE.test(parent.name.getText());
   if (ts.isConditionalExpression(parent)) return parent.condition !== node && isShown(parent);
   if (ts.isBinaryExpression(parent)) {
      const operator = parent.operatorToken.kind;
      const passesValue =
         operator === ts.SyntaxKind.BarBarToken ||
         operator === ts.SyntaxKind.QuestionQuestionToken ||
         operator === ts.SyntaxKind.PlusToken ||
         (operator === ts.SyntaxKind.AmpersandAmpersandToken && parent.right === node);
      return passesValue && isShown(parent);
   }
   if (ts.isPropertyAssignment(parent)) {
      return parent.initializer === node && DISPLAY_ATTRIBUTE.test(parent.name.getText());
   }
   if (ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent)) return isShown(parent);
   if (ts.isTemplateSpan(parent)) return isShown(parent.parent);
   if (ts.isCallExpression(parent) && parent.expression !== node) {
      return DISPLAY_CALL.test(parent.expression.getText());
   }
   return false;
}

function isTechnical(node: ts.Node): boolean {
   for (let child = node, { parent } = node; parent; child = parent, { parent } = parent) {
      if (
         ts.isTypeNode(parent) ||
         ts.isImportDeclaration(parent) ||
         ts.isExportDeclaration(parent)
      ) {
         return true;
      }
      if (ts.isCaseClause(parent) && parent.expression === child) return true;
      if (ts.isElementAccessExpression(parent) && parent.argumentExpression === child) return true;
      if (ts.isPropertyAssignment(parent)) {
         if (parent.name === child) return true;
         if (parent.initializer === child && TECHNICAL_NAME.test(parent.name.getText())) {
            // `name` is technical on an element, but the label of menus and groups in an object.
            return parent.name.getText() !== 'name';
         }
      }
      if (ts.isBinaryExpression(parent)) {
         const comparison = /^[!=]==?$/.test(parent.operatorToken.getText());
         if (comparison) return true;
      }
      if (ts.isJsxAttribute(parent)) return TECHNICAL_NAME.test(parent.name.getText());
      if (ts.isNewExpression(parent)) return true;
      if (ts.isCallExpression(parent) && TECHNICAL_CALL.test(parent.expression.getText()))
         return true;
      if (ts.isBlock(parent) || ts.isJsxExpression(parent)) return false;
   }
   return false;
}

export function findHardcodedText(fileName: string, code: string): HardcodedText[] {
   const source = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true);
   const found: HardcodedText[] = [];
   const report = (node: ts.Node, raw: string) => {
      const text = raw.replace(/\s+/g, ' ').trim();
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      found.push({ line: line + 1, text });
   };
   const visit = (node: ts.Node) => {
      if (ts.isJsxText(node)) {
         if (hasWord(node.text)) report(node, node.text);
         return;
      }
      const text = literalText(node);
      if (text !== null && hasWord(text.replace(/\{\}/g, ''))) {
         if (isShown(node) || (looksLikeProse(text) && !isTechnical(node))) report(node, text);
      }
      ts.forEachChild(node, visit);
   };
   visit(source);
   return found;
}
