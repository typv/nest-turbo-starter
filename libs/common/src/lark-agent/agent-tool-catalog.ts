export type ToolAccess = 'read' | 'write' | 'confirm';

export interface ToolEntry {
  access: ToolAccess;
  /** What the call does, as shown to the sender; reads are never shown. */
  label: string;
}

const read: ToolEntry = { access: 'read', label: '' };
const write = (label: string): ToolEntry => ({ access: 'write', label });
const confirm = (label: string): ToolEntry => ({ access: 'confirm', label });

type ActionEntries = Record<string, ToolEntry>;

/**
 * Every tool the model may use. A tool that is not listed here is not exposed, so a new one
 * in mcp-server stays out of reach until its access is decided.
 */
const TOOLS: Record<string, ToolEntry | { actions: ActionEntries }> = {
  team_list: read,
  team_get: read,
  team_list_members: read,
  team_create: write('Tạo team'),
  team_update: write('Sửa team'),
  // Toggles the sender's own membership, so it can also take them out of the team.
  team_join: confirm('Vào hoặc rời team'),
  team_manage_member: {
    actions: {
      add: confirm('Thêm thành viên vào team'),
      remove: confirm('Bỏ thành viên khỏi team'),
    },
  },
  team_delete: confirm('Xoá team'),

  issue_list: read,
  issue_list_statuses: read,
  issue_get_facets: read,
  issue_list_archived: read,
  issue_get: read,
  issue_get_subscription: read,
  issue_manage_subscription: {
    actions: {
      subscribe: write('Theo dõi issue'),
      unsubscribe: write('Bỏ theo dõi issue'),
    },
  },
  issue_create: write('Tạo issue'),
  issue_update: write('Sửa issue'),
  issue_reorder: write('Đổi thứ tự issue'),
  issue_delete: confirm('Xoá issue'),
  issue_restore: write('Khôi phục issue'),
  issue_add_comment: write('Bình luận vào issue'),
  issue_manage_reaction: {
    actions: {
      add: write('Thả cảm xúc vào bình luận'),
      remove: write('Bỏ cảm xúc khỏi bình luận'),
    },
  },
  issue_manage_relation: {
    actions: {
      add: write('Thêm liên kết cho issue'),
      remove: confirm('Bỏ liên kết của issue'),
    },
  },

  project_list: read,
  project_list_statuses: read,
  project_get: read,
  project_get_members: read,
  project_set_members: confirm('Thay toàn bộ thành viên project'),
  project_manage_subscription: {
    actions: {
      get: read,
      subscribe: write('Theo dõi project'),
      unsubscribe: write('Bỏ theo dõi project'),
    },
  },
  project_create: write('Tạo project'),
  project_update: write('Sửa project'),
  project_delete: confirm('Xoá project'),
  project_manage_update: {
    actions: {
      create: write('Đăng cập nhật cho project'),
      edit: write('Sửa cập nhật của project'),
      delete: confirm('Xoá cập nhật của project'),
    },
  },
  project_manage_milestone: {
    actions: {
      create: write('Tạo milestone cho project'),
      toggle: write('Đổi trạng thái milestone của project'),
    },
  },

  cycle_list: read,
  cycle_get: read,
  cycle_get_history: read,
  cycle_manage_settings: {
    actions: { get: read, update: write('Sửa cài đặt cycle của team') },
  },
  cycle_start_today: write('Bắt đầu cycle hôm nay'),
  cycle_create: write('Tạo cycle'),
  cycle_update: write('Sửa cycle'),
  cycle_delete: confirm('Xoá cycle'),

  label_list: read,
  label_get: read,
  label_create: write('Tạo nhãn'),
  label_update: write('Sửa nhãn'),
  label_delete: confirm('Xoá nhãn'),
  label_manage_group: {
    actions: {
      list: read,
      create: write('Tạo nhóm nhãn'),
      update: write('Sửa nhóm nhãn'),
      delete: confirm('Xoá nhóm nhãn'),
    },
  },

  member_list: read,
  member_get: read,
  member_list_teams: read,

  initiative_list: read,
  initiative_get: read,
  initiative_create: write('Tạo initiative'),
  initiative_update: write('Sửa initiative'),
  initiative_delete: confirm('Xoá initiative'),
  initiative_manage_update: {
    actions: {
      create: write('Đăng cập nhật cho initiative'),
      edit: write('Sửa cập nhật của initiative'),
      delete: confirm('Xoá cập nhật của initiative'),
    },
  },
  initiative_manage_update_reaction: {
    actions: {
      add: write('Thả cảm xúc vào cập nhật của initiative'),
      remove: write('Bỏ cảm xúc khỏi cập nhật của initiative'),
    },
  },

  view_list: read,
  view_get: read,
  view_create: write('Tạo view'),
  view_update: write('Sửa view'),
  view_delete: confirm('Xoá view'),

  cost_list_bills: read,
  cost_create_bills: write('Ghi hoá đơn'),
  cost_update_bill: write('Sửa hoá đơn'),
  cost_delete_bill: confirm('Xoá hoá đơn'),
  // Changes the VND amount of every USD bill that follows the rate.
  cost_set_exchange_rate: confirm('Đặt tỷ giá USD'),
  cost_delete_exchange_rate: confirm('Xoá tỷ giá USD'),

  target_list: read,
  target_list_entries: read,
  target_create: write('Tạo target'),
  target_update: write('Sửa target'),
  target_manage_entry: {
    actions: {
      record: write('Ghi tiến độ cho target'),
      delete: confirm('Xoá tiến độ của target'),
    },
  },

  // Deleting a task also deletes its history, so that stays in the web app.
  recurring_task_list: read,
  recurring_task_get_history: read,
  recurring_task_create: write('Tạo việc định kỳ'),
  recurring_task_update: write('Sửa việc định kỳ'),
  recurring_task_manage_period: {
    actions: {
      complete: write('Đánh dấu đã làm việc định kỳ'),
      reopen: write('Bỏ đánh dấu đã làm việc định kỳ'),
    },
  },

  // Without document_update_content: long pages reach the model cut, so writing one back
  // would lose the rest.
  document_browse: read,
  document_list_projects: read,
  document_search: read,
  document_get: read,
  document_create: write('Tạo tài liệu'),
  document_update: write('Sửa tài liệu'),
  document_manage_folder: {
    actions: {
      create: write('Tạo thư mục tài liệu'),
      update: write('Sửa thư mục tài liệu'),
    },
  },

  uptime_list: read,
  uptime_get_project: read,
};

/** `tool`, or `tool:action` for a tool whose actions differ in access. */
export type ToolKey = string;

export interface ToolListing {
  key: ToolKey;
  access: ToolAccess;
}

/** Every call an administrator can set the access of. */
export const TOOL_LISTINGS: readonly ToolListing[] = Object.entries(TOOLS).flatMap(
  ([tool, entry]) =>
    'actions' in entry
      ? Object.entries(entry.actions).map(([action, { access }]) => ({
          key: `${tool}:${action}`,
          access,
        }))
      : [{ key: tool, access: entry.access }],
);

export const EXPOSED_TOOLS: ReadonlySet<string> = new Set(Object.keys(TOOLS));

/** Undefined for a tool or an action that is not in the list. */
export function findToolEntry(tool: string, action: unknown): ToolEntry | undefined {
  if (!EXPOSED_TOOLS.has(tool)) return undefined;
  const entry = TOOLS[tool];
  if (!('actions' in entry)) return entry;
  return typeof action === 'string' && Object.hasOwn(entry.actions, action)
    ? entry.actions[action]
    : undefined;
}

/** Undefined for a tool or an action that is not in the list. */
export function toolKey(tool: string, action: unknown): ToolKey | undefined {
  if (!findToolEntry(tool, action)) return undefined;
  return 'actions' in TOOLS[tool] ? `${tool}:${String(action)}` : tool;
}
