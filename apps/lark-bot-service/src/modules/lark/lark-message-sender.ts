import { defer, firstValueFrom, timeout } from 'rxjs';
import { getLarkClient, LarkCredentials } from './lark-client';
import type { PostNode } from './lark-command-reply';
import {
  getLarkErrorCode,
  INVALID_MESSAGE_CODE,
  isLarkRefusal,
} from './lark-error-classifier';
import type { LarkTargetMessage } from './lark-target-message';

export interface LarkMessage extends LarkTargetMessage {
  /**
   * Versions with fewer tags, tried in order whatever Lark's reason for refusing the one
   * before: a tag must not cost the group the message, nor switch the group off.
   */
  fallbacks?: PostNode[][][];
}

/** The SDK has none; even three attempts must end before the lease of the delivery does. */
const SEND_TIMEOUT_MS = 15_000;

/** Lark drops a second message with the same `uuid` for an hour, so repeating is safe. */
export async function sendLarkMessage(
  credentials: LarkCredentials,
  chatId: string,
  { title, content, untaggedContent, fallbacks = [] }: LarkMessage,
  uuid: string,
): Promise<void> {
  const client = getLarkClient(credentials);
  const post = async (body: PostNode[][]) => {
    const { code } = await client.im.v1.message.create({
      params: { receive_id_type: 'chat_id' },
      data: {
        receive_id: chatId,
        msg_type: 'post',
        content: JSON.stringify({ vi_vn: { title, content: body } }),
        uuid,
      },
    });
    if (code) throw Object.assign(new Error('Lark rejected the message'), { code });
  };
  const send = (body: PostNode[][]) =>
    firstValueFrom(defer(() => post(body)).pipe(timeout(SEND_TIMEOUT_MS)));

  const [fallback, ...others] = fallbacks;
  try {
    await send(content);
  } catch (error) {
    if (fallback && isLarkRefusal(error)) {
      const next = { title, content: fallback, fallbacks: others };
      return sendLarkMessage(credentials, chatId, next, uuid);
    }
    if (!untaggedContent || getLarkErrorCode(error) !== INVALID_MESSAGE_CODE) throw error;
    // A tag that Lark does not accept must not cost the group its reminder.
    await send(untaggedContent);
  }
}
