import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** The release steps AGENTS.md describes, in order: bump package.json,
 *  commit, tag v<version>, push. `npm run release` defaults to patch;
 *  `npm run release -- minor` (or major) picks the bump. */
const bump = process.argv[2] ?? 'patch';
if (!['major', 'minor', 'patch'].includes(bump)) {
  console.error(`usage: npm run release -- [major|minor|patch]`);
  process.exit(1);
}
if (execSync('git status --porcelain').toString().trim() !== '') {
  console.error('refusing to release with an unclean tree');
  process.exit(1);
}
execSync(`npm version ${bump} --no-git-tag-version`, { stdio: 'inherit' });
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
execSync(`git commit -am "v${version}"`, { stdio: 'inherit' });
execSync(`git tag "v${version}"`, { stdio: 'inherit' });
execSync('git push', { stdio: 'inherit' });
execSync(`git push origin "v${version}"`, { stdio: 'inherit' });