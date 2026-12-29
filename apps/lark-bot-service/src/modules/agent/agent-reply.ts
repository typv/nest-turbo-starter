import { BeginLarkAgentTurnResponse } from '@app/common';
import { describeCall, linkOf } from './agent-call-text';
import { AgentOutcome } from './agent-runner';
import { Names } from './agent-session-store';
import { CallReport } from './agent-tool-calls';
import { PostNode, textReply } from '../lark/lark-command-reply';

const MAX_TEXT_LENGTH = 6_000;
const MAX_ERROR_LENGTH = 200;
const MEMBER_REFERENCE = /<@([^<>\s]+)>/;

/** The Lark message for a finished turn; what was changed is listed from the tool results. */
export function buildAgentReply(
  { text, reports, held, names }: AgentOutcome,
  turn: BeginLarkAgentTurnResponse,
): PostNode[][] {
  const members = turn.members ?? [];
  const allNames: Names = new Map([
    ...names,
    ...members.map(({ memberId, name }): [string, string] => [memberId, name]),
  ]);
  return [
    ...(text ? textLines(text, allNames, members) : []),
    ...reports.map((report) => reportLine(report, allNames, turn.workspaceUrl)),
    ...(held.length
      ? [
          ...textReply('Cần bạn xác nhận trước khi thực hiện:'),
          ...held.map((call, index): PostNode[] => [
            { tag: 'text', text: `${index + 1}. ${describeCall(call, allNames)}` },
          ]),
          ...textReply(
            'Trả lời "@bot đồng ý" trong 10 phút để thực hiện, hoặc "@bot huỷ" để bỏ.',
          ),
        ]
      : []),
  ];
}

function textLines(
  text: string,
  names: Names,
  members: BeginLarkAgentTurnResponse['members'],
): PostNode[][] {
  const plain =
    text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH)}…` : text;
  return plain
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .trim()
    .split('\n')
    .map((line) =>
      // Split with a group: every second part is a member id.
      line
        .split(MEMBER_REFERENCE)
        .map((part, index): PostNode => {
          if (index % 2 === 0) return { tag: 'text', text: part };
          const openId = members.find(({ memberId }) => memberId === part)?.openId;
          return openId
            ? { tag: 'at', user_id: openId }
            : { tag: 'text', text: names.get(part) ?? 'thành viên chưa nối Lark' };
        })
        .filter((node, index, nodes) => nodes.length === 1 || !isEmptyText(node)),
    );
}

function reportLine(
  { call, result }: CallReport,
  names: Names,
  workspaceUrl: string | undefined,
): PostNode[] {
  const summary = describeCall(call, names, result.data);
  if (result.status === 'failed') {
    const reason = result.text.replace(/\s+/g, ' ').slice(0, MAX_ERROR_LENGTH);
    return [{ tag: 'text', text: `❌ Chưa làm được: ${summary}. Lý do: ${reason}` }];
  }
  if (result.status === 'unsure') {
    return [
      {
        tag: 'text',
        text: `⚠️ Mất kết nối nên chưa rõ đã xong chưa, bạn kiểm tra trong PM nhé: ${summary}`,
      },
    ];
  }
  const href = linkOf(call, result.data, workspaceUrl);
  return [
    { tag: 'text', text: `✅ ${summary}${href ? ' ' : ''}` },
    ...(href ? [{ tag: 'a' as const, text: 'Mở trong PM', href }] : []),
  ];
}

function isEmptyText(node: PostNode): boolean {
  return node.tag === 'text' && !node.text;
}
