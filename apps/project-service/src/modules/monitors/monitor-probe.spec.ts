import { execFileSync } from 'node:child_process';
import dns from 'node:dns';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leadsToPrivateAddress, probeUrl } from './monitor-probe';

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
    expect(await probeUrl(`http://127.0.0.1:${port}/`, anyAddress)).toBe(expected);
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
    expect(await probeUrl(`http://127.0.0.1:${port}/`, anyAddress)).toBe('timeout');
  });

  it('does not wait for the body', async () => {
    const port = await serve((_request, response) => {
      response.writeHead(200);
      response.write('partial');
    });
    expect(await probeUrl(`http://127.0.0.1:${port}/`, anyAddress)).toBeNull();
  });

  it('tells a closed port, an unknown name and a bad certificate apart', async () => {
    const closed = await serve(() => undefined);
    await new Promise((resolve) => servers.splice(0)[0].close(resolve));
    expect(await probeUrl(`http://127.0.0.1:${closed}/`, anyAddress)).toBe('connection');
    expect(
      await probeUrl('http://nowhere.invalid/', { ...anyAddress, timeoutMs: 5_000 }),
    ).toBe('dns');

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
      expect(await probeUrl(`https://127.0.0.1:${port}/`, anyAddress)).toBe('tls');
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  it.each(['127.0.0.1', 'localhost'])('never connects to %s', async (host) => {
    let connections = 0;
    const server = createServer((_request, response) => response.end());
    server.on('connection', () => (connections += 1));
    const port = await listen(server);
    expect(await probeUrl(`http://${host}:${port}/`)).toBe('blocked_address');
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
      expect(await probeUrl('http://mixed.example/')).toBe('blocked_address');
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
