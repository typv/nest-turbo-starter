import { HttpException } from '@nestjs/common';
import { LarkApiClient } from './lark-api.client';

jest.mock('@app/common', () => ({
  decryptSecret: (value: string) => value.replace('encrypted:', ''),
}));

const DOMAIN = 'https://open.larksuite.com';
const SECRET = 'app-secret-value';
const TOKEN = 't-tenant-token';

describe('LarkApiClient', () => {
  const originalFetch = globalThis.fetch;
  const fetchMock = jest.fn();
  const client = new LarkApiClient();
  const integration = () => ({
    appId: 'cli_app',
    appSecretCiphertext: `encrypted:${SECRET}`,
    domain: DOMAIN,
  });
  const reply = (body: unknown, status = 200) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  const authorized = () => reply({ code: 0, tenant_access_token: TOKEN });
  const page = (ids: string[], next?: string) =>
    reply({
      code: 0,
      data: {
        items: ids.map((id) => ({
          chat_id: id,
          name: `Name ${id}`,
          chat_status: 'normal',
        })),
        has_more: Boolean(next),
        page_token: next ?? '',
      },
    });
  const rejection = async (call: Promise<unknown>) => {
    const error = await call.then(
      () => null,
      (reason: unknown) => reason,
    );
    if (!(error instanceof HttpException)) throw new Error(`Not an HTTP error: ${error}`);
    const text = `${error.message} ${JSON.stringify(error.getResponse())}`;
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain('Lark detail');
    return { status: error.getStatus(), body: error.getResponse() };
  };

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it('signs in with the decrypted secret', async () => {
    fetchMock.mockResolvedValueOnce(authorized());
    await expect(client.getTenantToken(integration())).resolves.toBe(TOKEN);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${DOMAIN}/open-apis/auth/v3/tenant_access_token/internal`);
    expect(JSON.parse(init.body)).toEqual({ app_id: 'cli_app', app_secret: SECRET });
  });

  it('collects the groups of every page', async () => {
    fetchMock
      .mockResolvedValueOnce(authorized())
      .mockResolvedValueOnce(page(['oc_1', 'oc_2'], 'next page'))
      .mockResolvedValueOnce(page(['oc_3']));
    await expect(client.listBotChats(integration())).resolves.toEqual([
      { chatId: 'oc_1', name: 'Name oc_1' },
      { chatId: 'oc_2', name: 'Name oc_2' },
      { chatId: 'oc_3', name: 'Name oc_3' },
    ]);
    const [first, second] = fetchMock.mock.calls
      .slice(1)
      .map(([url]) => new URL(String(url)));
    expect(first.pathname).toBe('/open-apis/im/v1/chats');
    expect(first.searchParams.get('page_size')).toBe('100');
    expect(first.searchParams.has('page_token')).toBe(false);
    expect(second.searchParams.get('page_token')).toBe('next page');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('leaves out dissolved groups', async () => {
    const items = [
      { chat_id: 'oc_1', name: 'Open', chat_status: 'normal' },
      { chat_id: 'oc_2', name: 'Closed', chat_status: 'dissolved' },
      { chat_id: 'oc_3', chat_status: 'normal' },
    ];
    fetchMock
      .mockResolvedValueOnce(authorized())
      .mockResolvedValueOnce(reply({ code: 0, data: { items, has_more: false } }));
    await expect(client.listBotChats(integration())).resolves.toEqual([
      { chatId: 'oc_1', name: 'Open' },
      { chatId: 'oc_3', name: '' },
    ]);
  });

  it('stops after 20 pages', async () => {
    fetchMock.mockImplementation((url: URL | string) =>
      Promise.resolve(
        String(url).includes('tenant_access_token')
          ? authorized()
          : page([`oc_${fetchMock.mock.calls.length}`], 'more'),
      ),
    );
    await expect(client.listBotChats(integration())).resolves.toHaveLength(20);
    expect(fetchMock).toHaveBeenCalledTimes(21);
  });

  it('explains how to add the missing permission', async () => {
    fetchMock
      .mockResolvedValueOnce(authorized())
      .mockResolvedValueOnce(reply({ code: 99991672, msg: 'Lark detail' }, 400));
    const { status, body } = await rejection(client.listBotChats(integration()));
    expect(status).toBe(400);
    expect(body).toMatchObject({
      errorCode: 'lark_missing_scope',
      message: expect.stringMatching(/im:chat:readonly.*new version/),
    });
  });

  it.each([10003, 10014])('reports a wrong App ID or Secret (%i)', async (code) => {
    fetchMock.mockResolvedValueOnce(reply({ code, msg: 'Lark detail' }));
    const { status, body } = await rejection(client.listBotChats(integration()));
    expect(status).toBe(400);
    expect(body).toMatchObject({
      errorCode: 'lark_auth',
      message: `Lark auth failed (${code}): check App ID / App Secret.`,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports other failures with only their code', async () => {
    fetchMock
      .mockResolvedValueOnce(authorized())
      .mockResolvedValueOnce(reply({ code: 232034, msg: 'Lark detail' }, 400))
      .mockResolvedValueOnce(authorized())
      .mockResolvedValueOnce(reply('<html>Lark detail</html>', 503));
    const denied = await rejection(client.listBotChats(integration()));
    expect(denied.status).toBe(400);
    expect(denied.body).toMatchObject({ message: expect.stringContaining('232034') });
    const down = await rejection(client.listBotChats(integration()));
    expect(down.status).toBe(400);
    expect(down.body).toMatchObject({ message: expect.stringContaining('503') });
  });

  it('answers 502 when Lark cannot be reached', async () => {
    const unreachable = { status: 502, body: { message: 'Lark is unreachable' } };
    fetchMock.mockRejectedValueOnce(new TypeError(`fetch failed ${SECRET}`));
    expect(await rejection(client.getTenantToken(integration()))).toMatchObject(
      unreachable,
    );
    fetchMock
      .mockResolvedValueOnce(authorized())
      .mockRejectedValueOnce(new DOMException(`Bearer ${TOKEN}`, 'TimeoutError'));
    expect(await rejection(client.listBotChats(integration()))).toMatchObject(
      unreachable,
    );
    // The connection can also break while the answer is being read.
    const broken = new Response(
      new ReadableStream({
        start: (controller) => controller.error(new TypeError('terminated')),
      }),
    );
    fetchMock.mockResolvedValueOnce(authorized()).mockResolvedValueOnce(broken);
    expect(await rejection(client.listBotChats(integration()))).toMatchObject(
      unreachable,
    );
  });
});
