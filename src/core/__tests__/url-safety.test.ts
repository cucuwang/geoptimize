import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  assertPublicUrl,
  BLOCKED_ADDRESS_MESSAGE,
  createGuardedAgent,
  createGuardedLookup,
  guardedFetch,
  isBlockedHostname,
  shouldDisableChromeSandbox,
} from '../url-safety.js';

const hostOf = (raw: string) => new URL(raw).hostname;

describe('isBlockedHostname', () => {
  it.each([
    'http://[::1]/',
    'http://[::]/',
    'http://localhost./',
    'http://LOCALHOST/',
    'http://app.localhost/',
    'http://0.0.0.0/',
    'http://0/',
    'http://127.0.0.1./',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:169.254.169.254]/',
    'http://[fe80::1]/',
    'http://[fc00::1]/',
    'http://[fd12:3456::1]/',
    'http://[64:ff9b::7f00:1]/',
    'http://10.1.2.3/',
    'http://172.16.0.1/',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://169.254.169.254/',
    'http://100.64.0.1/',
    'http://224.0.0.1/',
    'http://255.255.255.255/',
  ])('blocks %s', (raw) => {
    expect(isBlockedHostname(hostOf(raw))).toBe(true);
  });

  it.each([
    'https://example.com/',
    'https://localhost.example.com/',
    'http://8.8.8.8/',
    'http://172.32.0.1/',
    'http://[2606:4700::1111]/',
  ])('allows %s', (raw) => {
    expect(isBlockedHostname(hostOf(raw))).toBe(false);
  });
});

describe('assertPublicUrl', () => {
  it('rejects a public-looking hostname that resolves to a private address', async () => {
    await expect(assertPublicUrl(new URL('https://internal.example/'), async () => ['93.184.215.14', '10.0.0.5']))
      .rejects.toThrow(BLOCKED_ADDRESS_MESSAGE);
    await expect(assertPublicUrl(new URL('https://v6.example/'), async () => ['::1']))
      .rejects.toThrow(BLOCKED_ADDRESS_MESSAGE);
  });

  it('accepts public answers and leaves DNS failures to the request', async () => {
    await expect(assertPublicUrl(new URL('https://example.com/'), async () => ['93.184.215.14'])).resolves.toBeUndefined();
    await expect(assertPublicUrl(new URL('https://missing.example/'), async () => { throw new Error('ENOTFOUND'); }))
      .resolves.toBeUndefined();
  });

  it('does not resolve IP literals', async () => {
    let calls = 0;
    await assertPublicUrl(new URL('http://8.8.8.8/'), async () => { calls += 1; return []; });
    expect(calls).toBe(0);
  });
});

describe('shouldDisableChromeSandbox', () => {
  it('keeps the Chrome sandbox unless running as root or explicitly opted out', () => {
    expect(shouldDisableChromeSandbox({}, 501)).toBe(false);
    expect(shouldDisableChromeSandbox({}, undefined)).toBe(false);
    expect(shouldDisableChromeSandbox({}, 0)).toBe(true);
    expect(shouldDisableChromeSandbox({ GEO_CHROME_NO_SANDBOX: '1' }, 501)).toBe(true);
  });
});

describe('connection-time address guard', () => {
  let server: Server;
  let port = 0;
  let requests = 0;

  beforeAll(async () => {
    server = createServer((_request, response) => {
      requests += 1;
      response.end('reached');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  // Stands in for DNS: the first answer is public, the one used to connect is loopback.
  function rebindingResolver() {
    let calls = 0;
    return (_hostname: string, _options: object, callback: (error: null, addresses: Array<{ address: string; family: number }>) => void) => {
      calls += 1;
      callback(null, [{ address: calls === 1 ? '93.184.215.14' : '127.0.0.1', family: 4 }]);
    };
  }

  it('refuses to connect when the address resolved at connect time is private', async () => {
    const before = requests;
    const resolve = rebindingResolver();
    // The up-front check sees the public answer and lets the request proceed.
    await expect(assertPublicUrl(new URL(`http://rebind.test:${port}/`), async (host) => new Promise((done) => {
      resolve(host, {}, (_error, addresses) => done(addresses.map((entry) => entry.address)));
    }))).resolves.toBeUndefined();

    const agent = createGuardedAgent(createGuardedLookup(resolve));
    try {
      await expect(guardedFetch(new URL(`http://rebind.test:${port}/`), {}, agent)).rejects.toThrow(BLOCKED_ADDRESS_MESSAGE);
    } finally {
      await agent.close();
    }
    expect(requests).toBe(before);
  });

  it('connects through the same agent when the policy allows the resolved address', async () => {
    const agent = createGuardedAgent(createGuardedLookup(
      (_hostname, _options, callback) => callback(null, [{ address: '127.0.0.1', family: 4 }]),
      () => false,
    ));
    try {
      const response = await guardedFetch(new URL(`http://allowed.test:${port}/`), {}, agent);
      expect(await response.text()).toBe('reached');
    } finally {
      await agent.close();
    }
  });

  it('passes DNS errors through unchanged', async () => {
    const lookup = createGuardedLookup((_hostname, _options, callback) => {
      callback(Object.assign(new Error('getaddrinfo ENOTFOUND missing.test'), { code: 'ENOTFOUND' }), []);
    });
    const error = await new Promise<NodeJS.ErrnoException | null>((done) => lookup('missing.test', {}, (err) => done(err)));
    expect(error?.code).toBe('ENOTFOUND');
  });

  it('answers single-address lookups for callers that do not request all addresses', async () => {
    const lookup = createGuardedLookup((_hostname, _options, callback) => callback(null, [{ address: '93.184.215.14', family: 4 }]));
    const result = await new Promise<unknown[]>((done) => lookup('example.com', { all: false }, (...args) => done(args)));
    expect(result).toEqual([null, '93.184.215.14', 4]);
  });
});
