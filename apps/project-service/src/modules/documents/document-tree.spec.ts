import {
  breadcrumbs,
  descendantIds,
  indexFolders,
  isHidden,
  type TreeFolder,
  wouldCreateCycle,
} from './document-tree';

const folder = (
  id: string,
  parentId: string | null = null,
  deletedAt: Date | null = null,
): TreeFolder => ({ id, parentId, name: id.toUpperCase(), icon: '📁', deletedAt });

const tree = indexFolders([
  folder('a'),
  folder('b', 'a'),
  folder('c', 'b'),
  folder('d', 'c'),
  folder('e', 'd'),
  folder('other'),
]);

describe('document tree', () => {
  it('returns the path from the root down to the folder', () => {
    expect(breadcrumbs('e', tree).map((crumb) => crumb.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(breadcrumbs(null, tree)).toEqual([]);
  });

  it('lists every folder below a folder', () => {
    expect(descendantIds('b', tree).sort()).toEqual(['c', 'd', 'e']);
    expect(descendantIds('other', tree)).toEqual([]);
  });

  it('rejects moving a folder into itself or its own subtree', () => {
    expect(wouldCreateCycle('b', 'b', tree)).toBe(true);
    expect(wouldCreateCycle('b', 'e', tree)).toBe(true);
    expect(wouldCreateCycle('b', 'other', tree)).toBe(false);
    expect(wouldCreateCycle('b', null, tree)).toBe(false);
  });

  it('hides everything below a deleted folder', () => {
    const trashed = indexFolders([
      folder('a'),
      folder('b', 'a', new Date()),
      folder('c', 'b'),
    ]);
    expect(isHidden('a', trashed)).toBe(false);
    expect(isHidden('b', trashed)).toBe(true);
    expect(isHidden('c', trashed)).toBe(true);
    expect(isHidden(null, trashed)).toBe(false);
  });

  it('terminates on a corrupted cycle', () => {
    const broken = indexFolders([folder('x', 'y'), folder('y', 'x')]);
    expect(isHidden('x', broken)).toBe(false);
    expect(breadcrumbs('x', broken).map((crumb) => crumb.id)).toEqual(['y', 'x']);
    expect(descendantIds('x', broken)).toEqual(['y']);
    expect(wouldCreateCycle('z', 'x', broken)).toBe(false);
  });
});
