import * as Crypto from 'expo-crypto';

/**
 * Sortable-ish unique id: a millisecond timestamp in base36 plus randomness.
 * Prefixed so a stray id is readable in logs and exports.
 */
export function newId(prefix = 'y'): string {
  const time = Date.now().toString(36);
  const random = Crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  return `${prefix}_${time}${random}`;
}
