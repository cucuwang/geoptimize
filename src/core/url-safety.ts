import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';

export const BLOCKED_ADDRESS_MESSAGE = 'Scanning private/loopback addresses is not allowed.';

// Non-public ranges: loopback, private, link-local, CGNAT, unspecified,
// documentation/benchmark, multicast and reserved space. IPv4-mapped and
// IPv4-compatible IPv6 literals are rejected as whole ranges so that
// `[::ffff:127.0.0.1]` cannot reach loopback. The two families use separate
// lists: BlockList matches IPv4 lookups against IPv4-mapped IPv6 rules, so a
// shared list with ::ffff:0:0/96 would block every IPv4 address.
const blockedIPv4 = new BlockList();
const blockedIPv6 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blockedIPv4.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 96], // unspecified, loopback and IPv4-compatible
  ['::ffff:0:0', 96], // IPv4-mapped
  ['64:ff9b::', 96], // NAT64 well-known prefix
  ['64:ff9b:1::', 48], // local-use NAT64
  ['100::', 64], // discard-only
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4 embeds arbitrary IPv4
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // deprecated site-local
  ['ff00::', 8], // multicast
] as const) {
  blockedIPv6.addSubnet(network, prefix, 'ipv6');
}

function normalizeHost(hostname: string): string {
  let host = hostname.trim().toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  return host.replace(/\.+$/, '');
}

export function isBlockedAddress(address: string): boolean {
  const host = normalizeHost(address);
  const family = isIP(host);
  if (family === 4) return blockedIPv4.check(host, 'ipv4');
  if (family === 6) return blockedIPv6.check(host, 'ipv6');
  return false;
}

/** Literal check on a URL hostname; no DNS. Brackets and trailing dots are ignored. */
export function isBlockedHostname(hostname: string): boolean {
  const host = normalizeHost(hostname);
  if (host === '') return true;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  return isBlockedAddress(host);
}

export type HostResolver = (hostname: string) => Promise<string[]>;

const defaultResolver: HostResolver = async (hostname) => {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
};

/**
 * Rejects a URL whose hostname is, or resolves to, a non-public address.
 * A DNS failure is left to the subsequent request to report. The check runs
 * before each request and each redirect hop; it does not pin the resolved
 * address, so a DNS answer that changes between lookup and connect is not
 * covered.
 */
export async function assertPublicUrl(url: URL, resolve: HostResolver = defaultResolver): Promise<void> {
  if (isBlockedHostname(url.hostname)) throw new Error(BLOCKED_ADDRESS_MESSAGE);
  const host = normalizeHost(url.hostname);
  if (isIP(host) !== 0) return;

  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    return;
  }
  if (addresses.some((address) => isBlockedAddress(address))) {
    throw new Error(BLOCKED_ADDRESS_MESSAGE);
  }
}

/** Chrome sandbox opt-out for browser rendering: root (typical containers) or GEO_CHROME_NO_SANDBOX=1. */
export function shouldDisableChromeSandbox(
  env: NodeJS.ProcessEnv = process.env,
  uid: number | undefined = process.getuid?.(),
): boolean {
  return env.GEO_CHROME_NO_SANDBOX === '1' || uid === 0;
}
