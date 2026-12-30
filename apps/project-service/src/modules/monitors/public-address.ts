import { BlockList, isIP } from 'node:net';

const PRIVATE_IPV4: readonly [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];
const PRIVATE_IPV6: readonly [string, number][] = [
  ['::', 128],
  ['::1', 128],
  // Reaches IPv4 addresses, private ones included, through a NAT64 gateway.
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];

const blocked = new BlockList();
for (const [address, prefix] of PRIVATE_IPV4) blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of PRIVATE_IPV6) blocked.addSubnet(address, prefix, 'ipv6');

/**
 * Whether an address is not on the public internet. This server shares a network with
 * its databases, so an address chosen by a user must never lead there.
 */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 0) return true;
  return blocked.check(address, version === 6 ? 'ipv6' : 'ipv4');
}

/** The IP address a URL host is written as, or null when it is a name. */
export function literalAddress(hostname: string): string | null {
  const address = hostname.replace(/^\[|\]$/g, '');
  return isIP(address) ? address : null;
}
