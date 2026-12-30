import { ExecuteLarkCommandResponse, LarkCommandErrorCode } from '@app/common';
import { Client } from '@larksuiteoapi/node-sdk';
import { defer, lastValueFrom, retry, timer } from 'rxjs';

const RETRY_DELAYS_MS = [2_000, 10_000, 30_000];

export type PostNode =
  | { tag: 'text'; text: string }
  | { tag: 'at'; user_id: string }
  | { tag: 'a'; text: string; href: string };

export const REJECTIONS: Record<LarkCommandErrorCode, string> = {
  integration_unavailable: 'Nhóm này chưa được nối với PM.',
  sender_not_linked:
    'Tài khoản Lark của bạn chưa được nối với PM. Nhờ quản trị viên thêm ở Workspace settings → Integrations.',
  assignee_not_linked:
    'Người được tag chưa được nối tài khoản Lark với PM. Nhờ quản trị viên thêm ở Workspace settings → Integrations.',
  default_team_missing:
    'Chưa chọn team nhận issue từ Lark. Nhờ quản trị viên chọn ở Workspace settings → Integrations.',
  issue_not_found: 'Không tìm thấy issue này trong workspace.',
  already_assigned: 'Issue này đang được giao cho người đó rồi.',
  invalid_title: 'Tiêu đề issue phải có từ 1 đến 255 ký tự.',
  not_allowed: 'PM không cho phép thao tác này với quyền của bạn.',
  blocked_by_policy: 'Quản trị viên đã tắt thao tác này cho bot.',
  missing_required_fields:
    'Workspace yêu cầu thêm thông tin khi tạo issue mà lệnh này không ghi được. Bạn tạo trên PM nhé.',
};

export const HELP_TEXT = [
  'Mình hiểu hai lệnh:',
  '• @bot tạo <tiêu đề> @người phụ trách (không tag ai cũng được)',
  '• @bot giao <mã issue> @người phụ trách',
].join('\n');
export const AGENT_HELP_TEXT = [
  HELP_TEXT,
  'Nếu workspace đã bật trợ lý AI, bạn cứ hỏi hoặc nhờ bằng câu tự nhiên, ví dụ: "@bot tuần này còn việc nào quá hạn?"',
].join('\n');
export const TOO_MANY_ASSIGNEES_TEXT =
  'Mỗi issue chỉ có một người phụ trách, bạn tag một người thôi nhé.';
export const MISSING_TITLE_TEXT = 'Bạn thêm tiêu đề sau chữ "tạo" nhé.';
export const AMBIGUOUS_GROUP_TEXT =
  'Nhóm này đang nối với nhiều workspace nên mình không biết tạo ở đâu.';
export const FAILURE_TEXT = 'PM đang gặp lỗi nên chưa làm được. Bạn thử lại sau nhé.';

export function textReply(text: string): PostNode[][] {
  return text.split('\n').map((line) => [{ tag: 'text', text: line }]);
}

export function buildCommandReply(
  action: 'create' | 'assign',
  response: ExecuteLarkCommandResponse,
): PostNode[][] {
  if (response.status !== 'ok') {
    return textReply(response.errorCode ? REJECTIONS[response.errorCode] : FAILURE_TEXT);
  }
  const done = action === 'create' ? '✅ Đã tạo' : '✅ Đã giao';
  const summary: PostNode[] = [
    { tag: 'text', text: `${done} ${response.issueIdentifier} — ${response.issueTitle}` },
  ];
  const assignee: PostNode[] = response.assigneeOpenId
    ? [
        { tag: 'text', text: 'Người phụ trách: ' },
        { tag: 'at', user_id: response.assigneeOpenId },
      ]
    : [
        {
          tag: 'text',
          text: `Người phụ trách: ${response.assigneeName || 'chưa có'}`,
        },
      ];
  return [
    summary,
    assignee,
    [{ tag: 'a', text: 'Mở trong PM', href: response.issueUrl ?? '' }],
  ];
}

/** Retries, because the command is already done and its author only learns that from the reply. */
export async function sendReply(
  client: Client,
  messageId: string,
  content: PostNode[][],
  uuid = messageId,
): Promise<void> {
  const send = async () => {
    const result = await client.im.v1.message.reply({
      path: { message_id: messageId },
      data: {
        msg_type: 'post',
        content: JSON.stringify({ vi_vn: { content } }),
        // Lark drops a second reply with the same key, so a lost response is safe to retry.
        uuid,
      },
    });
    if (result.code) throw new Error(`code ${result.code}`);
  };
  await lastValueFrom(
    defer(send).pipe(
      retry({
        count: RETRY_DELAYS_MS.length,
        delay: (_error, attempt) => timer(RETRY_DELAYS_MS[attempt - 1]),
      }),
    ),
  );
}
