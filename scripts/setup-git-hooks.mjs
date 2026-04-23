import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const gitDir = path.join(ROOT, '.git');

if (!fs.existsSync(gitDir)) {
  console.log('[setup-git-hooks] 未检测到 .git 目录，跳过 hook 安装');
  process.exit(0);
}

const hooksDir = path.join(gitDir, 'hooks');
if (!fs.existsSync(hooksDir)) {
  fs.mkdirSync(hooksDir, { recursive: true });
}

const hookPath = path.join(hooksDir, 'pre-commit');
const hookContent = `#!/bin/sh
set -e

echo "[pre-commit] Running doc sync checks..."
echo "[pre-commit] Sync prototype docs from requirements..."
npm run docs:sync
npm run docs:check-staged
`;

fs.writeFileSync(hookPath, hookContent, 'utf8');
fs.chmodSync(hookPath, 0o755);

console.log('[setup-git-hooks] 已安装 .git/hooks/pre-commit');
