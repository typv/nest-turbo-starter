import { findToolEntry } from '@app/common/lark-agent/agent-tool-catalog';
import { AgentCall } from './agent-policy';
import { Names } from './agent-session-store';

const MAX_VALUE_LENGTH = 100;

const FIELD_LABELS: Record<string, string> = {
  title: 'tiêu đề',
  name: 'tên',
  description: 'mô tả',
  textContent: 'nội dung',
  statusId: 'trạng thái',
  priorityId: 'ưu tiên',
  assigneeId: 'người phụ trách',
  leadId: 'người phụ trách',
  memberId: 'thành viên',
  memberIds: 'thành viên',
  role: 'vai trò',
  dueDate: 'hạn',
  startDate: 'bắt đầu',
  targetDate: 'đích',
  teamId: 'team',
  projectId: 'project',
  cycleId: 'cycle',
  labelIds: 'nhãn',
  label: 'tên',
  unit: 'đơn vị',
  targetValue: 'chỉ tiêu',
  archived: 'lưu trữ',
  entryId: 'mục',
  reason: 'lý do',
  occurredAt: 'thời điểm',
  month: 'tháng',
  bills: 'hoá đơn',
  amount: 'số tiền',
  currency: 'tiền tệ',
  exchangeRate: 'tỷ giá',
  rate: 'tỷ giá',
  scope: 'phạm vi',
  note: 'ghi chú',
  content: 'nội dung',
  folderId: 'thư mục',
  parentId: 'thư mục cha',
  pinned: 'ghim',
  frequency: 'lặp lại',
  dueMonth: 'tháng đến hạn',
  dueDay: 'ngày đến hạn',
  period: 'kỳ',
};

/** Fields that can be required, but are not named in the lists of changes. */
const REQUIRED_FIELD_LABELS: Record<string, string> = {
  ...FIELD_LABELS,
  estimate: 'ước lượng',
  ownerId: 'người phụ trách',
  summary: 'tóm tắt',
  target: 'thời điểm đích',
};

export function fieldLabel(field: string): string {
  return REQUIRED_FIELD_LABELS[field] ?? field;
}

/** Fields whose content members write freely, so it could name an item falsely. */
const FREE_CONTENT = /blocks|resources|description|content|filter/i;

type Item = Record<string, unknown>;

/** Targets have a label, and their entries only a reason. */
function nameOf({ title, name, label, reason }: Item): unknown {
  return title ?? name ?? label ?? reason;
}

/** Finds the items inside a tool result that have both an id and a name. */
export function collectNames(data: unknown): Map<string, string> {
  if (!data || typeof data !== 'object') return new Map();
  const { id, identifier, month } = data as Item;
  const itemName = nameOf(data as Item);
  // The same bill comes back every month.
  const text =
    typeof itemName === 'string' && typeof month === 'string'
      ? `${itemName} (${month})`
      : itemName;
  const own: [string, string][] = [];
  if (typeof text === 'string' && typeof identifier === 'string') {
    own.push([identifier, `${identifier} — ${text}`]);
    if (typeof id === 'string') own.push([id, `${identifier} — ${text}`]);
  } else if (typeof text === 'string' && typeof id === 'string') {
    own.push([id, text]);
  }
  return new Map([
    ...own,
    ...Object.entries(data)
      .filter(([key]) => !FREE_CONTENT.test(key))
      .flatMap(([, value]) => [...collectNames(value)]),
  ]);
}

/** One line that says exactly what a call does; `result` is given once it has been done. */
export function describeCall(call: AgentCall, names: Names, result?: unknown): string {
  const { action, identifier, id, ...fields } = call.args;
  const created = isCreate(call.tool) ? newItemName(result) : undefined;
  const target = created ?? showValue(identifier ?? id, names);
  const details = Object.entries(fields)
    .filter(([key]) => !created || (key !== 'title' && key !== 'name'))
    .map(([key, value]) => `${FIELD_LABELS[key] ?? key}: ${showValue(value, names)}`);
  return [
    findToolEntry(call.tool, action)?.label ?? `${call.tool} ${showValue(action, names)}`,
    target,
    details.length ? `(${details.join(', ')})` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Web page of what a call changed, if there is one left to open. */
export function linkOf(
  { tool, args }: AgentCall,
  result: unknown,
  workspaceUrl: string | undefined,
): string | undefined {
  if (!workspaceUrl?.startsWith('http') || tool.endsWith('_delete')) return undefined;
  const item = (isCreate(tool) ? result : args) as Item | undefined;
  const target = item?.identifier ?? item?.id;
  const path = (value: unknown, build: (id: string) => string) =>
    typeof value === 'string'
      ? `${workspaceUrl}${build(encodeURIComponent(value))}`
      : undefined;

  switch (tool.split('_')[0]) {
    case 'issue':
      return path(target, (id) => `/issue/${id}`);
    case 'project':
      return path(target, (id) => `/project/${id}/overview`);
    case 'initiative':
      return path(target, (id) => `/initiative/${id}`);
    case 'view':
      return path(target, (id) => `/view/${id}`);
    case 'team':
      return path(target, (id) => `/team/${id}/overview`);
    case 'cost':
      return `${workspaceUrl}/costs`;
    case 'target':
      return `${workspaceUrl}/targets`;
    case 'recurring':
      return `${workspaceUrl}/recurring-tasks`;
    case 'document': {
      // Folders and uploaded files have no page of their own.
      const { id, kind } = (result ?? {}) as Item;
      return kind === 'page' ? path(id, (page) => `/documents/${page}`) : undefined;
    }
    case 'cycle':
      return path((result as Item)?.teamId ?? args.teamId, (id) => `/team/${id}/cycles`);
    default:
      return undefined;
  }
}

function isCreate(tool: string): boolean {
  return tool.endsWith('_create');
}

function newItemName(result: unknown): string | undefined {
  const { identifier, title, name } = (result ?? {}) as Item;
  const parts = [identifier, title ?? name].filter((part) => typeof part === 'string');
  return parts.length ? parts.join(' — ') : undefined;
}

function showValue(value: unknown, names: Names): string {
  if (value === undefined) return '';
  if (value === null) return 'bỏ trống';
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return clip(value.map((item) => names.get(item) ?? item).join(', ') || 'bỏ trống');
  }
  if (Array.isArray(value) && value.every(isBill)) {
    return value
      .map(({ name, amount, currency }) => clip(`${name} ${amount} ${currency}`))
      .join(', ');
  }
  return clip(
    typeof value === 'string' ? (names.get(value) ?? value) : JSON.stringify(value),
  );
}

function isBill(item: unknown): item is Item {
  return typeof (item as Item)?.name === 'string' && 'amount' in (item as Item);
}

function clip(text: string): string {
  const line = text.replace(/\s+/g, ' ');
  return line.length > MAX_VALUE_LENGTH ? `${line.slice(0, MAX_VALUE_LENGTH)}…` : line;
}
