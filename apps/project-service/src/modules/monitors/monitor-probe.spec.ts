import { execFileSync } from 'node:child_process';
import dns from 'node:dns';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leadsToPrivateAddress, MAX_DETAIL_LENGTH, probeUrl } from './monitor-probe';

/** The test servers are local, which the real rule refuses. */
const anyAddress = { isBlocked: () => false, timeoutMs: 300 };

describe('probeUrl', () => {
  const servers: Server[] = [];
  const listen = async (server: Server) => {
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return (server.address() as AddressInfo).port;
  };
  const serve = (handler: RequestListener) => listen(createServer(handler));

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map((server) => {
        server.closeAllConnections();
        return new Promise((resolve) => server.close(resolve));
      }),
    );
  });

  it.each([
    [200, null],
    [204, null],
    [301, null],
    [404, 'http_404'],
    [503, 'http_503'],
  ])('reads status %i', async (status, expected) => {
    const port = await serve((_request, response) => response.writeHead(status).end());
    const failure = await probeUrl(`http://127.0.0.1:${port}/`, anyAddress);
    expect(failure?.errorCode ?? null).toBe(expected);
  });

  it('does not follow redirects', async () => {
    let calls = 0;
    const port = await serve((_request, response) => {
      calls += 1;
      response.writeHead(302, { location: '/next' }).end();
    });
    expect(await probeUrl(`http://127.0.0.1:${port}/`, anyAddress)).toBeNull();
    expect(calls).toBe(1);
  });

  it('gives up on a server that does not answer', async () => {
    const port = await serve(() => undefined);
    expect(await probeUrl(`http://127.0.0.1:${port}/`, anyAddress)).toMatchObject({
      errorCode: 'timeout',
    });
  });

  it('does not wait for the body', async () => {
    const port = await serve((_request, response) => {
      response.writeHead(200);
      response.write('partial');
    });
    expect(await probeUrl(`http://127.0.0.1:${port}/`, anyAddress)).toBeNull();
  });

  describe('answers of failing servers', () => {
    const answer = async (handler: RequestListener) =>
      probeUrl(`http://127.0.0.1:${await serve(handler)}/`, anyAddress);

    it('keeps the text, without characters the database refuses', async () => {
      const failure = await answer((_request, response) => {
        response.writeHead(500, { 'content-type': 'application/json' });
        response.end(' {"message":"Lỗi\0 kết nối"}\n');
      });
      expect(failure).toEqual({
        errorCode: 'http_500',
        durationMs: expect.any(Number),
        detail: '{"message":"Lỗi kết nối"}',
      });
    });

    it('keeps only the start of a long text', async () => {
      const failure = await answer((_request, response) => {
        response.writeHead(502).end('ế'.repeat(100_000));
      });
      expect(failure?.detail).toBe(`${'ế'.repeat(MAX_DETAIL_LENGTH)}…`);
    });

    it.each([
      ['empty', {}, ''],
      ['binary', { 'content-type': 'image/png' }, 'PNG'],
      ['compressed', { 'content-encoding': 'gzip' }, 'zip'],
    ])('leaves out an answer that is %s', async (_kind, headers, body) => {
      const failure = await answer((_request, response) => {
        response.writeHead(404, headers).end(body);
      });
      expect(failure).toMatchObject({ errorCode: 'http_404', detail: null });
    });

    it('keeps the status of an answer that never ends', async () => {
      const failure = await answer((_request, response) => {
        response.writeHead(503);
        response.write('partial');
      });
      expect(failure).toMatchObject({ errorCode: 'http_503', detail: 'partial' });
    });
  });

  it('tells a closed port, an unknown name and a bad certificate apart', async () => {
    const closed = await serve(() => undefined);
    await new Promise((resolve) => servers.splice(0)[0].close(resolve));
    expect(await probeUrl(`http://127.0.0.1:${closed}/`, anyAddress)).toMatchObject({
      errorCode: 'connection',
    });
    expect(
      await probeUrl('http://nowhere.invalid/', { ...anyAddress, timeoutMs: 5_000 }),
    ).toMatchObject({
      errorCode: 'dns',
      detail: expect.stringContaining('ENOTFOUND'),
    });

    const directory = mkdtempSync(join(tmpdir(), 'circle-uptime-'));
    try {
      const [key, cert] = ['key.pem', 'cert.pem'].map((name) => join(directory, name));
      execFileSync(
        'openssl',
        // prettier-ignore
        ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-keyout', key, '-out', cert],
        { stdio: 'ignore' },
      );
      const port = await listen(
        createTlsServer(
          { key: readFileSync(key), cert: readFileSync(cert) },
          (_request, response) => response.end(),
        ),
      );
      expect(await probeUrl(`https://127.0.0.1:${port}/`, anyAddress)).toMatchObject({
        errorCode: 'tls',
      });
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  it.each(['127.0.0.1', 'localhost'])('never connects to %s', async (host) => {
    let connections = 0;
    const server = createServer((_request, response) => response.end());
    server.on('connection', () => (connections += 1));
    const port = await listen(server);
    expect(await probeUrl(`http://${host}:${port}/`)).toMatchObject({
      errorCode: 'blocked_address',
    });
    expect(connections).toBe(0);
  });

  it('refuses a name when only one of its addresses is private', async () => {
    const resolve = jest.spyOn(dns, 'lookup').mockImplementation(((
      _hostname: string,
      _options: object,
      callback: (error: null, addresses: dns.LookupAddress[]) => void,
    ) =>
      callback(null, [
        { address: '8.8.8.8', family: 4 },
        { address: '10.0.0.1', family: 4 },
      ])) as never);
    try {
      expect(await probeUrl('http://mixed.example/')).toMatchObject({
        errorCode: 'blocked_address',
      });
      expect(await leadsToPrivateAddress('http://mixed.example/')).toBe(true);
    } finally {
      resolve.mockRestore();
    }
  });
});

describe('leadsToPrivateAddress', () => {
  it.each([
    ['http://10.0.0.1/', true],
    ['http://[::1]/', true],
    ['http://localhost:9180/', true],
    ['http://8.8.8.8/', false],
    ['http://nowhere.invalid/', false],
  ])('checks %s', async (url, expected) => {
    expect(await leadsToPrivateAddress(url)).toBe(expected);
  });
});
