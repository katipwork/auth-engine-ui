// The Users of the tests of the second step, and what their authenticator app would show.
import { createHmac, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import { env, password } from './support.js';

// A CommonJS module that is the function itself, while its types speak of a default export.
const jsQR = createRequire(import.meta.url)('jsqr') as typeof import('jsqr').default;

export type Tenant =
  | 'FLOW_SECOND'
  | 'FLOW_BOTH'
  | 'FLOW_NEEDS_EMAIL'
  | 'FLOW_CLOSING'
  | 'FLOW_RECOVERY'
  | 'CONSENT_RECOVERY'
  | 'FLOW_THAI'
  | 'FLOW_PHONE'
  | 'FLOW_SIGNUP_SIGNUP'
  | 'FLOW_SIGNUP_UNPROTECTED'
  | 'ACCOUNT'
  | 'ACCOUNT_REQUIRED';

const fromBase32 = (secret: string) => {
  const bits = [...secret]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
};

/**
 * The code of the step of thirty seconds that is `ahead` of this one. auth-engine takes a step
 * once, and one step either side: confirm with 0 and sign in with 1, and nothing has to wait.
 */
export function totp(secret: string, ahead = 0) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + ahead));
  const hash = createHmac('sha1', fromBase32(secret)).update(counter).digest();
  const at = hash[hash.length - 1]! & 15;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** A code that no step near this one gives. */
export function wrongTotp(secret: string) {
  const right = [-1, 0, 1, 2].map((ahead) => totp(secret, ahead));
  return ['000000', '111111', '222222', '333333', '444444'].find((c) => !right.includes(c))!;
}

export async function api(tenant: Tenant, path: string, body: object, secret = false) {
  const [publishable, secretKey] = JSON.parse(env(`E2E_${tenant}_KEYS`)) as [string, string];
  const response = await fetch(`${env('E2E_AUTH_ENGINE_URL')}/v1${path}`, {
    method: 'POST',
    headers: {
      'X-Auth-Engine-Key': secret ? secretKey : publishable,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return {
    status: response.status,
    body: JSON.parse((await response.text()) || '{}') as Record<string, string> & {
      recovery_codes?: string[];
    },
  };
}

export async function newUser(tenant: Tenant) {
  const email = `${randomBytes(6).toString('hex')}@example.com`;
  const { status, body } = await api(tenant, '/admin/users', { email, password }, true);
  if (status !== 201) throw new Error(`Creating a User answered ${status}.`);
  return { email, id: body['id']! };
}

export const pendingToken = async (tenant: Tenant, email: string) =>
  (await api(tenant, '/sessions', { email, password })).body['pending_sign_in_token']!;

/** A number that nobody has used: one gets one code a minute. */
export const newPhone = () =>
  `+668${String(randomBytes(4).readUInt32BE() % 100_000_000).padStart(8, '0')}`;

/** A User who has a number and nothing else. The number is new: one gets one code a minute. */
export async function newPhoneUser(tenant: Tenant) {
  const phone = newPhone();
  const { status } = await api(tenant, '/admin/users', { phone }, true);
  if (status !== 201) throw new Error(`Creating a User answered ${status}.`);
  return { phone };
}

/**
 * A User whose Second Factor counts already. `ahead` is the step of the code that confirms it, for
 * a test that takes more codes than one after this.
 */
export async function enrolledUser(tenant: Tenant, ahead = 0) {
  const user = await newUser(tenant);
  const token = await pendingToken(tenant, user.email);
  const { body } = await api(tenant, '/user/second-factor', { pending_sign_in_token: token });
  const secret = body['secret']!;
  const confirmed = await api(tenant, '/user/second-factor/confirmation', {
    pending_sign_in_token: token,
    totp_code: totp(secret, ahead),
  });
  if (confirmed.status !== 201) throw new Error(`Confirming answered ${confirmed.status}.`);
  return { ...user, secret, recoveryCodes: confirmed.body.recovery_codes! };
}

/** What a camera reads from the QR code as it is on the screen. */
export async function readQr(page: Page) {
  const image = await page.locator('.ae-qr').screenshot();
  const { data, width, height } = await page.evaluate(
    async (source) => {
      const picture = new Image();
      picture.src = source;
      await picture.decode();
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      canvas.height = picture.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(picture, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      return { data: Array.from(pixels.data), width: canvas.width, height: canvas.height };
    },
    `data:image/png;base64,${image.toString('base64')}`,
  );
  return jsQR(Uint8ClampedArray.from(data), width, height)?.data;
}
