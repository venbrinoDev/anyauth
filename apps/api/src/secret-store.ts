import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import type {
  EncryptedSecretEnvelope,
  ManagedAuthMaterial,
} from './broker.types';

export interface SecretStore {
  encryptSecret(value: ManagedAuthMaterial): EncryptedSecretEnvelope;
  decryptSecret(value: EncryptedSecretEnvelope): ManagedAuthMaterial;
  encryptSecretMap(
    secretMap: Record<string, ManagedAuthMaterial>,
  ): Record<string, EncryptedSecretEnvelope>;
  decryptSecretMap(
    secretMap: Record<string, EncryptedSecretEnvelope> | undefined,
  ): Record<string, ManagedAuthMaterial>;
}

export class EncryptedFileSecretStore implements SecretStore {
  private readonly storeKey = createHash('sha256')
    .update(process.env.ANYAUTH_STORE_KEY ?? 'anyauth-dev-store-key')
    .digest();

  encryptSecret(value: ManagedAuthMaterial): EncryptedSecretEnvelope {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.storeKey, iv);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(value), 'utf-8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return {
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  decryptSecret(value: EncryptedSecretEnvelope): ManagedAuthMaterial {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.storeKey,
      Buffer.from(value.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(value.authTag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(value.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf-8');

    return JSON.parse(plaintext) as ManagedAuthMaterial;
  }

  encryptSecretMap(secretMap: Record<string, ManagedAuthMaterial>) {
    return Object.fromEntries(
      Object.entries(secretMap).map(([key, value]) => [
        key,
        this.encryptSecret(value),
      ]),
    );
  }

  decryptSecretMap(
    secretMap: Record<string, EncryptedSecretEnvelope> | undefined,
  ) {
    if (!secretMap || typeof secretMap !== 'object') {
      return {};
    }

    return Object.fromEntries(
      Object.entries(secretMap).map(([key, value]) => [
        key,
        this.decryptSecret(value),
      ]),
    );
  }
}
