/** Finds the address phones on the same Wi-Fi should open. */
import { networkInterfaces } from 'node:os';

// Docker, VPNs and virtual machines add network cards of their own that no phone can reach.
const VIRTUAL = /docker|veth|^br-|virbr|vmnet|vbox|virtual|vethernet|wsl|utun|^tun|^tap|^zt|tailscale|wg\d|hyper-v|loopback/i;
const REAL = /^(en|eth|wl|wlan)|wi-?fi|wlan|ethernet/i;

export function lanAddress(cards = networkInterfaces()): string | null {
  let best: string | null = null, bestScore = -Infinity;
  for (const [name, list] of Object.entries(cards)) for (const n of list ?? []) {
    if (n.family !== 'IPv4' || n.internal) continue;
    let score = n.address.startsWith('192.168.') ? 3 : n.address.startsWith('10.') ? 2 : n.address.startsWith('172.') ? 1 : 0;
    if (n.address.startsWith('169.254.')) score -= 20; // card without a network
    if (VIRTUAL.test(name)) score -= 10; else if (REAL.test(name)) score += 4;
    if (score > bestScore) { bestScore = score; best = n.address; }
  }
  return best;
}
