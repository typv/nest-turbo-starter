const MAX_RESULT_BYTES = 20 * 1024;
/** Less than the limit, so that a list with its totals is never cut inside an item. */
const MAX_ITEMS_BYTES = 18 * 1024;
const MAX_LISTED_DESCRIPTION = 200;
/** Longer lists have no descriptions, to show more items. */
const MAX_DESCRIBED_ITEMS = 10;
const CUT_NOTE = '\n[Result cut at 20 KB. Narrow the query with filters.]';

/** Looks, contact details and settings: they cost tokens and answer no question. */
const DROPPED_FIELDS = new Set([
  'avatarUrl',
  'color',
  'creatorId',
  'deletedAt',
  'email',
  'estimateSettings',
  'icon',
  'isSubscribed',
  'joinedDate',
  'rank',
  'timezone',
]);

type Item = Record<string, unknown>;

/** What the model reads of a tool result: whole items only, and totals it need not count. */
export function resultText(data: unknown): string {
  if (!Array.isArray(data)) return cutResult(JSON.stringify(compact(data)));
  const totals = { count: data.length, ...issueTotals(data) };
  const lines: string[] = [];
  let size = 0;
  for (const item of data) {
    const listed = data.length > MAX_DESCRIBED_ITEMS ? undescribed(item) : shorten(item);
    const line = JSON.stringify(compact(listed));
    size += Buffer.byteLength(line) + 1;
    if (size > MAX_ITEMS_BYTES) break;
    lines.push(line);
  }
  const head = JSON.stringify({ ...totals, shown: lines.length });
  return `${head.slice(0, -1)},"items":[${lines.join(',')}]}`;
}

/** Limits what one result adds to the conversation. */
export function cutResult(text: string): string {
  const bytes = Buffer.from(text);
  if (bytes.length <= MAX_RESULT_BYTES) return text;
  return bytes.subarray(0, MAX_RESULT_BYTES).toString().replace(/�$/, '') + CUT_NOTE;
}

/** Leaves out empty values and the fields above; a member keeps only what names them. */
function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (!isItem(value)) return value;
  if ('email' in value && 'joinedDate' in value) {
    const { id, name, teamIds } = value;
    return { id, name, ...(teamIds ? { teamIds } : {}) };
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, field]) => !DROPPED_FIELDS.has(key) && !isEmpty(field))
      .map(([key, field]) => [key, compact(field)]),
  );
}

function undescribed(item: unknown): unknown {
  return isItem(item) ? { ...item, description: undefined } : item;
}

function shorten(item: unknown): unknown {
  if (!isItem(item) || typeof item.description !== 'string') return item;
  const { description } = item;
  return description.length > MAX_LISTED_DESCRIPTION
    ? { ...item, description: `${description.slice(0, MAX_LISTED_DESCRIPTION)}…` }
    : item;
}

function issueTotals(items: unknown[]): Item {
  const issues = items.filter(isItem).filter((item) => 'identifier' in item);
  if (issues.length === 0 || !issues.every((issue) => isItem(issue.status))) return {};
  return {
    byAssignee: countNames(issues.map(({ assignee }) => assignee)),
    byStatus: countNames(issues.map(({ status }) => status)),
  };
}

function countNames(values: unknown[]): Record<string, number> {
  const names = values.map((value) => (isItem(value) ? String(value.name) : 'none'));
  return Object.fromEntries(
    [...new Set(names)].map((name) => [
      name,
      names.filter((other) => other === name).length,
    ]),
  );
}

function isItem(value: unknown): value is Item {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}
