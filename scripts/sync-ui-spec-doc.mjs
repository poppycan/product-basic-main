/**
 * 将 docs/中心组件UI规范.md 同步到 public/docs/ui-spec.md。
 * public 副本供「UI 规范校验」(Inspector)运行时 fetch 展示对应段落。
 * 接入 docs:sync 链路,保证提交前副本与源文档一致。
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const src = resolve(root, 'docs', '中心组件UI规范.md');
const dest = resolve(root, 'public', 'docs', 'ui-spec.md');

if (!existsSync(src)) {
  console.error('[ui-spec-sync] 源文档不存在:', src);
  process.exit(1);
}

mkdirSync(dirname(dest), { recursive: true });
copyFileSync(src, dest);
console.log('[ui-spec-sync] 已同步: docs/中心组件UI规范.md -> public/docs/ui-spec.md');
