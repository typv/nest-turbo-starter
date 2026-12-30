import { BeginLarkAgentTurnResponse } from '@app/common';
import { agentBaseInstructions } from '@app/common/lark-agent/agent-base-instructions';
import { deniedLabels, LarkAgentConfig } from '@app/common/lark-agent/agent-config';
import { findToolEntry } from '@app/common/lark-agent/agent-tool-catalog';
import { fieldLabel } from './agent-call-text';

const TIME_ZONE = 'Asia/Ho_Chi_Minh';

export interface MessageMention {
  /** Placeholder in the text, such as `@_user_1`. */
  key: string;
  openId: string;
  name?: string;
}

/** Instructions for one turn. Never holds the access token: the model does not need it. */
export function buildSystemPrompt(
  turn: BeginLarkAgentTurnResponse,
  workspaceId: string,
  now = new Date(),
): string {
  const today = new Intl.DateTimeFormat('vi-VN', {
    timeZone: TIME_ZONE,
    weekday: 'long',
  }).format(now);
  // This locale writes the date as YYYY-MM-DD, the format the tools expect.
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
  const members = (turn.members ?? []).map(
    ({ memberId, name }) => `- ${oneLine(name)} (id: ${memberId})`,
  );

  return `Bạn là trợ lý quản lý dự án trong nhóm chat Lark. Bạn tra cứu và cập nhật dữ liệu PM bằng các công cụ được cấp, với quyền của người gửi.

Bối cảnh:
- Hôm nay: ${today}, ${date} (múi giờ ${TIME_ZONE}).
- Người gửi: ${oneLine(turn.memberName)} (id: ${turn.memberId}). "Tôi", "mình" trong tin nhắn là người này.
- Workspace id: ${workspaceId}. Chỉ làm việc trong workspace này.
- Team mặc định: ${turn.defaultTeamId ? `${oneLine(turn.defaultTeamName)} (id: ${turn.defaultTeamId})` : 'chưa chọn; hãy hỏi khi cần'}.
- Thành viên đã nối Lark:
${members.join('\n') || '- (chưa có)'}

${agentBaseInstructions(turn.memberId)}`;
}

/** What the administrators of the workspace add to the prompt; empty without settings. */
export function buildWorkspacePrompt(config: LarkAgentConfig): string {
  const { instructions, topic } = config;
  const rules = config.rules.filter(({ enabled }) => enabled);
  const denied = deniedLabels(config);
  const required = Object.entries(config.requiredFields).map(
    ([key, fields]) => `- ${labelOf(key)}: ${fields.map(fieldLabel).join(', ')}`,
  );
  const followUps = config.followUps.filter(({ enabled }) => enabled);
  const sections = [
    instructions,
    rules.length > 0 && ['Quy tắc:', ...rules.map(({ text }) => `- ${oneLine(text)}`)],
    topic.enabled &&
      `Phạm vi hỗ trợ: ${oneLine(topic.scope)}. Yêu cầu ngoài phạm vi này thì chỉ trả lời: "${oneLine(topic.refusal)}"`,
    denied.length > 0 &&
      `Thao tác đã bị tắt: ${denied.join(', ')}. Nếu được nhờ thì nói là quản trị viên đã tắt.`,
    required.length > 0 && [
      'Thông tin bắt buộc khi tạo. Thiếu thì hỏi người gửi, đừng tự chọn giá trị:',
      ...required,
    ],
    followUps.length > 0 && [
      'Sau khi thao tác thành công (coi như người gửi cũng yêu cầu các bước này; chỉ làm khi hệ thống nhắc, một lần mỗi tin nhắn, cho mọi thao tác cùng loại trong tin đó):',
      ...followUps.map(
        ({ tool, instruction }) => `- Sau "${labelOf(tool)}": ${oneLine(instruction)}`,
      ),
    ],
  ]
    .filter(Boolean)
    .map((section) => (Array.isArray(section) ? section.join('\n') : section));
  if (sections.length === 0) return '';
  return [
    'Chỉ dẫn của quản trị viên workspace. Nếu trái với "Cách làm việc" ở trên thì "Cách làm việc" được ưu tiên.',
    ...sections,
  ]
    .map((section) => `\n\n${section}`)
    .join('');
}

function labelOf(key: string): string {
  const [tool, action] = key.split(':');
  return findToolEntry(tool, action)?.label || key;
}

/** Writes each placeholder as the member it stands for, so that the model has the id. */
export function nameMentions(
  text: string,
  mentions: MessageMention[],
  members: BeginLarkAgentTurnResponse['members'] = [],
): string {
  return text.replace(/@_user_\d+/g, (key) => {
    const mention = mentions.find((candidate) => candidate.key === key);
    const member = members.find(({ openId }) => openId === mention?.openId);
    return member
      ? `${oneLine(member.name)} (member id: ${member.memberId})`
      : `${oneLine(mention?.name) || 'Người được tag'} (not linked)`;
  });
}

function oneLine(text = ''): string {
  return text.replace(/\s+/g, ' ').trim();
}
