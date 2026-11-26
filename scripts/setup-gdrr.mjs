import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { cargoLock, revision, root, upstream, upstreamUrl, verifyCheckout, verifySourceCheckout } from './gdrr.mjs';

const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'inherit' });
if (!existsSync(resolve(root, upstream, '.git'))) {
  mkdirSync(resolve(root, upstream), { recursive: true });
  git('init', '--quiet', upstream);
}
const head = spawnSync('git', ['-C', upstream, 'rev-parse', '--verify', 'HEAD'], { cwd: root });
if (head.error) throw head.error;
if (head.status !== 0) {
  git('-C', upstream, 'fetch', '--depth', '1', upstreamUrl, revision);
  git('-C', upstream, 'checkout', '--quiet', '--detach', revision);
}
verifySourceCheckout();
copyFileSync(resolve(root, cargoLock), resolve(root, upstream, 'Cargo.lock'));
verifyCheckout();
console.log(`GDRR checkout verified at ${revision}`);
