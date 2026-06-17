import { webcrypto } from 'crypto';
import { config } from 'dotenv';
import { resolve } from 'path';

// @nestjs/schedule uses crypto.randomUUID() which Jest doesn't expose as a global
if (typeof globalThis.crypto === 'undefined') {
  (globalThis as any).crypto = webcrypto;
}

config({ path: resolve(__dirname, '../.env.test'), override: true });
