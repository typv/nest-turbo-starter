import { escapeHtml } from './telegram-message-renderer';

export type LinkCommand =
  /** Not a /link command (or addressed to another bot). */
  | { kind: 'none' }
  /** `/link` without a code. */
  | { kind: 'missing_code' }
  | { kind: 'link'; code: string };

const LINK_COMMAND = /^\/link(?:@([A-Za-z0-9_]+))?(?:\s+(\S+))?\s*$/;

/**
 * Parses `/link CODE` and `/link@BotName CODE`. When the bot's username is known, a
 * command addressed to a different bot is ignored.
 */
export function parseLinkCommand(
  text: string | undefined,
  botUsername?: string,
): LinkCommand {
  const match = LINK_COMMAND.exec((text ?? '').trim());
  if (!match) return { kind: 'none' };
  const [, addressedTo, code] = match;
  if (
    addressedTo &&
    botUsername &&
    addressedTo.toLowerCase() !== botUsername.toLowerCase()
  ) {
    return { kind: 'none' };
  }
  if (!code) return { kind: 'missing_code' };
  return { kind: 'link', code: code.slice(0, 32) };
}

/** Confirms a link in the language of the messages the group will receive. */
export function connectedReply(scopeType: string | undefined, scopeName?: string) {
  return scopeType === 'workspace'
    ? `Đã kết nối với <b>${escapeHtml(scopeName ?? 'Circle')}</b>. Hãy chọn nhóm này trong phần Thông báo của từng target.`
    : `Connected to <b>${escapeHtml(scopeName ?? 'the project')}</b>. Project activity will be posted here.`;
}
