import { drawingIds, removedDrawings } from './drawing-references';

const block = (id: string) => `\`\`\`excalidraw\n${id}\n\`\`\``;

describe('drawing references', () => {
  it('reads the id of every drawing block once', () => {
    const page = `# Title\n\n${block('a-1')}\n\ntext\n\n${block('b-2')}\n\n${block('a-1')}`;
    expect(drawingIds(page)).toEqual(['a-1', 'b-2']);
  });

  it('reads blocks in quotes and lists, with Windows line endings', () => {
    expect(drawingIds('> ```excalidraw\n> a-1\n> ```')).toEqual(['a-1']);
    expect(drawingIds('  ```excalidraw\r\n  b-2\r\n  ```')).toEqual(['b-2']);
  });

  it('ignores other blocks and plain mentions', () => {
    expect(drawingIds('```mermaid\nflowchart LR\n```\nexcalidraw a-1')).toEqual([]);
    expect(drawingIds('```excalidraw\n```')).toEqual([]);
  });

  it('finds only what the new text leaves out', () => {
    const before = `${block('a-1')}\n${block('b-2')}`;
    expect(removedDrawings(before, `${block('b-2')}\nmoved\n${block('a-1')}`)).toEqual(
      [],
    );
    expect(removedDrawings(before, `kept\n${block('b-2')}`)).toEqual(['a-1']);
    expect(removedDrawings(before, 'mentions a-1 and b-2')).toEqual(['a-1', 'b-2']);
  });
});
