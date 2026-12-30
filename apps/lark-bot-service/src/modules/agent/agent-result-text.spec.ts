import { cutResult, resultText } from './agent-result-text';

const member = (id: string, name: string) => ({
  id,
  name,
  email: `${id}@example.com`,
  avatarUrl: 'data:image/png;base64,AAAA',
  joinedDate: '2026-12-29',
  role: 'Admin',
});
const issue = (number: number, fields: Record<string, unknown> = {}) => ({
  identifier: `CAP-${number}`,
  title: `Việc số ${number}`,
  description: '',
  status: { id: 'to-do', name: 'Todo', color: '#fff', category: 'unstarted' },
  assignee: number % 3 ? member('m1', 'Khôi') : null,
  rank: '0|h:',
  labels: [],
  ...fields,
});

describe('resultText', () => {
  it('keeps what answers questions and leaves out contact details and looks', () => {
    expect(JSON.parse(resultText([issue(1, { dueDate: '2027-01-02' })]))).toEqual({
      count: 1,
      byAssignee: { Khôi: 1 },
      byStatus: { Todo: 1 },
      shown: 1,
      items: [
        {
          identifier: 'CAP-1',
          title: 'Việc số 1',
          status: { id: 'to-do', name: 'Todo', category: 'unstarted' },
          assignee: { id: 'm1', name: 'Khôi' },
          dueDate: '2027-01-02',
        },
      ],
    });
  });

  it('counts every item of a long list and shows whole items only', () => {
    const issues = Array.from({ length: 300 }, (_, index) =>
      issue(index + 1, { description: 'ệ'.repeat(3_000) }),
    );
    const text = resultText(issues);
    const result = JSON.parse(text);
    expect(result).toMatchObject({
      count: 300,
      byAssignee: { Khôi: 200, none: 100 },
      shown: result.items.length,
    });
    expect(result.shown).toBeGreaterThan(10);
    expect(cutResult(text)).toBe(text);
  });

  it('shows one item in full, and lists without totals when they are not issues', () => {
    const description = 'x'.repeat(3_000);
    expect(JSON.parse(resultText(issue(1, { description }))).description).toBe(
      description,
    );
    expect(resultText([])).toBe('{"count":0,"shown":0,"items":[]}');
    expect(JSON.parse(resultText([member('m1', 'Khôi')])).items).toEqual([
      { id: 'm1', name: 'Khôi' },
    ]);
  });
});

describe('resultText of a list with details next to it', () => {
  const bill = (index: number) => ({
    id: `b${index}`,
    month: index % 2 ? '2026-11' : '2026-12',
    name: 'VPS',
    note: 'ệ'.repeat(200),
    project: index % 3 ? { id: 'p1', name: 'Website', deleted: false } : null,
    vnd: 1_000,
  });

  it('adds up every bill, also those that do not fit', () => {
    const items = Array.from({ length: 300 }, (_, index) => bill(index));
    const text = resultText({ workspaceId: 'w1', canManageShared: true, items });
    const result = JSON.parse(text);
    expect(result).toMatchObject({
      workspaceId: 'w1',
      count: 300,
      totalVnd: 300_000,
      vndByProject: { shared: 100_000, Website: 200_000 },
      vndByMonth: { '2026-11': 150_000, '2026-12': 150_000 },
      shown: result.items.length,
    });
    expect(result.shown).toBeLessThan(300);
    expect(cutResult(text)).toBe(text);
  });

  it('keeps the folders next to the documents', () => {
    const folders = [{ id: 'f1', name: 'Specs' }];
    expect(JSON.parse(resultText({ folders, items: [] }))).toEqual({
      folders,
      count: 0,
      shown: 0,
      items: [],
    });
  });
});

describe('cutResult', () => {
  it('cuts long results between characters and says so', () => {
    expect(cutResult('ngắn')).toBe('ngắn');
    const cut = cutResult(`a${'ệ'.repeat(10_000)}`);
    expect(Buffer.byteLength(cut)).toBeLessThan(20 * 1024 + 120);
    expect(cut).not.toContain('�');
    expect(cut).toContain('Narrow the query');
  });
});
