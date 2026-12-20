import { describe, expect, it } from 'vitest';
import { assertPublicUrl, BLOCKED_ADDRESS_MESSAGE, isBlockedHostname } from '../url-safety.js';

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
  it('keeps the Chrome sandbox unless running as root or explicitly opted out', async () => {
    const { shouldDisableChromeSandbox } = await import('../scanner.js');
    expect(shouldDisableChromeSandbox({}, 501)).toBe(false);
    expect(shouldDisableChromeSandbox({}, undefined)).toBe(false);
    expect(shouldDisableChromeSandbox({}, 0)).toBe(true);
    expect(shouldDisableChromeSandbox({ GEO_CHROME_NO_SANDBOX: '1' }, 501)).toBe(true);
  });
});
