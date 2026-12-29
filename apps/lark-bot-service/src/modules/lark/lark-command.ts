/** The parts of a Lark `im.message.receive_v1` message a command is read from. */
export interface LarkIncomingMessage {
  messageType: string;
  /** JSON-encoded message body, as Lark sends it. */
  content: string;
  mentions: { key: string; openId: string; name?: string }[];
}

export type LarkCommand =
  /** Not addressed to the bot. */
  | { kind: 'none' }
  /** Addressed to the bot, but not a command it knows. */
  | { kind: 'help' }
  | { kind: 'too_many_assignees' }
  | { kind: 'missing_title' }
  | { kind: 'create'; title: string; description: string; assigneeOpenId?: string }
  | { kind: 'assign'; issueIdentifier: string; assigneeOpenId: string };

const CREATE_WORDS = new Set(['tạo', 'tao', 'create']);
const ASSIGN_WORDS = new Set(['giao', 'assign']);
/** Lark replaces every mention in the text with a placeholder such as `@_user_1`. */
const MENTION = /@_user_\d+/g;
/** "… giao cho @Khôi": the words that only introduce the assignee are not part of the title. */
const ASSIGNEE_MENTION = /(?:[^\S\n]+(?:giao\s+cho|giao|cho))?[^\S\n]*@_user_\d+/giu;
const ISSUE_IDENTIFIER = /[\p{L}\p{N}_]+-\d+/u;

/** Text of a message without its mentions of the bot; undefined when it has none. */
export function readBotText(
  message: LarkIncomingMessage,
  botOpenId: string,
): string | undefined {
  const botKeys = new Set(
    message.mentions.filter((m) => m.openId === botOpenId).map((m) => m.key),
  );
  if (botKeys.size === 0) return undefined;
  return readText(message)
    .normalize('NFC')
    .replace(MENTION, (key) => (botKeys.has(key) ? ' ' : key))
    .trim();
}

/** Reads a create or assign command out of a group message that mentions the bot. */
export function parseLarkCommand(
  message: LarkIncomingMessage,
  botOpenId: string,
): LarkCommand {
  const text = readBotText(message, botOpenId);
  if (text === undefined) return { kind: 'none' };
  const [, word = '', rest = ''] = /^(\S+)\s*([\s\S]*)$/.exec(text) ?? [];
  const action = word.toLowerCase().replace(/:$/, '');
  const isCreate = CREATE_WORDS.has(action);
  if (!isCreate && !ASSIGN_WORDS.has(action)) return { kind: 'help' };

  const mentionedKeys = new Set(rest.match(MENTION) ?? []);
  const assignees = [
    ...new Set(
      message.mentions.filter((m) => mentionedKeys.has(m.key)).map((m) => m.openId),
    ),
  ];
  if (assignees.length > 1) return { kind: 'too_many_assignees' };
  const [assigneeOpenId] = assignees;

  if (!isCreate) {
    const issueIdentifier = ISSUE_IDENTIFIER.exec(rest.replace(MENTION, ' '))?.[0];
    return issueIdentifier && assigneeOpenId
      ? { kind: 'assign', issueIdentifier, assigneeOpenId }
      : { kind: 'help' };
  }

  const [title = '', ...description] = rest
    .replace(/^(?:issue|task)\s+/, '')
    .replace(ASSIGNEE_MENTION, ' ')
    .trim()
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim());
  if (!title) return { kind: 'missing_title' };
  return {
    kind: 'create',
    title,
    description: description.join('\n').trim(),
    assigneeOpenId,
  };
}

/** Flattens a text or rich-text message; mentions stay as their placeholder keys. */
function readText(message: LarkIncomingMessage): string {
  let body: unknown;
  try {
    body = JSON.parse(message.content);
  } catch {
    return '';
  }
  if (message.messageType === 'text') {
    return String((body as { text?: unknown }).text ?? '');
  }
  if (message.messageType !== 'post') return '';
  const post = body as {
    title?: string;
    content?: { text?: string; user_id?: string }[][];
  };
  return [
    post.title ?? '',
    ...(post.content ?? []).map((line) =>
      line.map((node) => node.text ?? node.user_id ?? '').join(''),
    ),
  ]
    .join('\n')
    .trim();
}
