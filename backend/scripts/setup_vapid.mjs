import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(backendDir, '.env');
const privateKeyPath = resolve(backendDir, '.push-keys', 'vapid_private.pem');
const envText = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
const publicValue = envText.match(/^VAPID_PUBLIC_KEY\s*=\s*(.+)$/m)?.[1]?.trim();
const privateValue = envText.match(/^VAPID_PRIVATE_KEY_PATH\s*=\s*(.+)$/m)?.[1]?.trim();

if (publicValue && privateValue && existsSync(resolve(backendDir, privateValue))) {
  process.stdout.write('VAPID keys are already configured.\n');
  process.exit(0);
}

const { privateKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const publicJwk = createPublicKey(privateKey).export({ format: 'jwk' });
const publicKey = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(publicJwk.x, 'base64url'),
  Buffer.from(publicJwk.y, 'base64url'),
]).toString('base64url');

mkdirSync(dirname(privateKeyPath), { recursive: true });
writeFileSync(privateKeyPath, privateKey, { mode: 0o600 });
const entries = {
  VAPID_PUBLIC_KEY: publicKey,
  VAPID_PRIVATE_KEY_PATH: '.push-keys/vapid_private.pem',
  VAPID_SUBJECT: 'mailto:admin@example.com',
};
let updated = envText;
for (const [name, value] of Object.entries(entries)) {
  const line = new RegExp(`^${name}\\s*=.*$`, 'm');
  updated = line.test(updated) ? updated.replace(line, `${name}=${value}`) : `${updated.trimEnd()}\n${name}=${value}\n`;
}
writeFileSync(envPath, updated);
process.stdout.write('Generated and configured private VAPID keys.\n');
