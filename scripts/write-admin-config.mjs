#!/usr/bin/env node
/**
 * Generate the runtime admin credentials file from deployment secrets.
 *
 * The generated file is ignored by git. The PHP file guards itself against
 * direct HTTP access by requiring NZ_ADMIN_CONFIG_LOADED, which is only set by
 * public/api/messages.php before it includes this file.
 */
import { chmodSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const passwordHash = (process.env.NZ_ADMIN_PASSWORD_HASH || '').trim();
const signKey = (process.env.NZ_ADMIN_SIGN_KEY || '').trim();

if (!/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(passwordHash)) {
  console.error('[write-admin-config] NZ_ADMIN_PASSWORD_HASH is missing or not a bcrypt hash');
  process.exit(1);
}
if (!/^[A-Za-z0-9._-]{32,}$/.test(signKey)) {
  console.error('[write-admin-config] NZ_ADMIN_SIGN_KEY is missing or too short');
  process.exit(1);
}

const quote = (value) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const output = `<?php
if (!defined('NZ_ADMIN_CONFIG_LOADED')) {
    http_response_code(404);
    exit;
}
return [
    'passwordHash' => ${quote(passwordHash)},
    'signKey' => ${quote(signKey)},
];
`;

const target = resolve(root, 'public/api/_admin_config.php');
writeFileSync(target, output, { encoding: 'utf8', mode: 0o600 });
chmodSync(target, 0o600);
console.log(`[write-admin-config] wrote ${target}`);
