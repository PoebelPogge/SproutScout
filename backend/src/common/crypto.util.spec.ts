import { decryptSecret, encryptSecret, hashToken, slugify } from './crypto.util';

describe('crypto.util', () => {
  const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('encrypts and decrypts secrets symmetrically with AES-256-GCM', () => {
    const encrypted = encryptSecret('super-secret-mqtt-pass!', key);
    expect(encrypted).not.toContain('super-secret-mqtt-pass!');
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptSecret(encrypted, key)).toBe('super-secret-mqtt-pass!');
  });

  it('produces unique ciphertexts for identical plaintexts (random IV)', () => {
    const a = encryptSecret('same-pass', key);
    const b = encryptSecret('same-pass', key);
    expect(a).not.toBe(b);
    expect(decryptSecret(a, key)).toBe('same-pass');
    expect(decryptSecret(b, key)).toBe('same-pass');
  });

  it('hashes tokens deterministically', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).not.toBe(hashToken('abcd'));
  });

  it('slugifies German umlauts and punctuation cleanly', () => {
    expect(slugify('Windel gewechselt (Größe)')).toBe('windel-gewechselt-grosse');
    expect(slugify('Fläschchen 150 ml')).toBe('flaschchen-150-ml');
  });
});
