import { decryptSecret } from '@app/common';
import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import type { WorkspaceLarkIntegration } from '../../data-access';

const TIMEOUT_MS = 15_000;
const CHAT_PAGE_SIZE = 100;
const MAX_CHAT_PAGES = 20;
const MISSING_SCOPE = 99991672;
const WRONG_APP_CREDENTIALS = [10003, 10014];

type LarkApp = Pick<WorkspaceLarkIntegration, 'appId' | 'appSecretCiphertext' | 'domain'>;

interface LarkReply {
  code?: number;
}

export interface LarkChat {
  chatId: string;
  name: string;
}

/**
 * Calls Lark as the workspace's own app. Errors carry only a code: Lark's text, the
 * token and the secret never reach a response or a log.
 */
@Injectable()
export class LarkApiClient {
  async getTenantToken({ appId, appSecretCiphertext, domain }: LarkApp) {
    const { status, data } = await this.request<{ tenant_access_token?: string }>(
      `${domain}/open-apis/auth/v3/tenant_access_token/internal`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: appId,
          app_secret: decryptSecret(appSecretCiphertext),
        }),
      },
    );
    if (status !== 200 || data?.code !== 0 || !data.tenant_access_token) {
      const code = data?.code ?? status;
      throw new BadRequestException({
        message: `Lark auth failed (${code}): check App ID / App Secret.`,
        ...(WRONG_APP_CREDENTIALS.includes(code) && { errorCode: 'lark_auth' }),
      });
    }
    return data.tenant_access_token;
  }

  /** Groups the bot is in. Needs `im:chat:readonly` or a wider chat permission. */
  async listBotChats(app: LarkApp): Promise<LarkChat[]> {
    const token = await this.getTenantToken(app);
    const chats: LarkChat[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_CHAT_PAGES; page += 1) {
      const url = new URL(`${app.domain}/open-apis/im/v1/chats`);
      url.searchParams.set('page_size', String(CHAT_PAGE_SIZE));
      if (pageToken) url.searchParams.set('page_token', pageToken);
      // oxlint-disable-next-line no-await-in-loop -- each page names the next one
      const { status, data } = await this.request<{
        data?: {
          items?: { chat_id: string; name?: string; chat_status?: string }[];
          has_more?: boolean;
          page_token?: string;
        };
      }>(url, { headers: { Authorization: `Bearer ${token}` } });
      if (status !== 200 || data?.code !== 0) {
        throw this.chatListError(data?.code ?? status);
      }
      for (const chat of data.data?.items ?? []) {
        if (chat.chat_status === 'normal') {
          chats.push({ chatId: chat.chat_id, name: chat.name ?? '' });
        }
      }
      pageToken = data.data?.page_token;
      if (!data.data?.has_more || !pageToken) break;
    }
    return chats;
  }

  private chatListError(code: number) {
    if (code === MISSING_SCOPE) {
      return new BadRequestException({
        message:
          'The Lark app may not list its groups. Add the im:chat:readonly permission and release a new version of the app.',
        errorCode: 'lark_missing_scope',
      });
    }
    return new BadRequestException(`Lark groups unavailable (code ${code})`);
  }

  private async request<T>(url: URL | string, init: RequestInit) {
    let status: number;
    let text: string;
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      text = await response.text();
    } catch {
      throw new BadGatewayException('Lark is unreachable');
    }
    try {
      return { status, data: JSON.parse(text) as (LarkReply & T) | null };
    } catch {
      // A proxy may answer with a page instead; the status is all there is to report.
      return { status, data: null };
    }
  }
}
