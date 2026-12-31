import assert from 'node:assert/strict';
import test from 'node:test';
import { drawingIds, replaceDrawings } from './markdown-drawings';

const page =
   'Intro\n\n```excalidraw\na1\n```\n\n- Item\n\n  ```excalidraw\n  b2\n  ```\n\n```excalidraw\na1\n```\n';

test('lists every drawing once', () => {
   assert.deepEqual(drawingIds(page), ['a1', 'b2']);
   assert.deepEqual(drawingIds('```mermaid\nflowchart LR\n```'), []);
});

test('replaces drawings where they stand and leaves the rest', () => {
   assert.equal(
      replaceDrawings(page, (id) => `![](${id}.svg)`),
      'Intro\n\n![](a1.svg)\n\n- Item\n\n  ![](b2.svg)\n\n![](a1.svg)\n'
   );
});
