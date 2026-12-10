import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

export class GuestyCredentialsCipher {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = Buffer.from(hkdfSync('sha256', secret, 'location-credentials', 'guesty-client-secret', 32));
  }

  encrypt(plainText: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    return `v1.${[iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.')}`;
  }

  decrypt(encoded: string): string {
    const parts = encoded.split('.');
    if (parts.length === 4 && parts[0] === 'v1') parts.shift();
    if (parts.length !== 3) throw new Error('Malformed Guesty client secret');
    const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, 'base64url'));
    if (iv.length !== 12 || tag.length !== 16) throw new Error('Malformed Guesty client secret');
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  }
}
