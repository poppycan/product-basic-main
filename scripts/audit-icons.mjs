/**
 * iconfont 图标审计脚本。
 * - 扫描 src 下所有 .vue/.ts/.tsx，统计 AppIcon 静态引用与 @element-plus/icons-vue 残留引用。
 * - 与 src/assets/icons/iconfont/manifest.json 清单比对，输出三态标注：
 *   ✓ 在项目 / ✗ 不在项目（需补充）/ ⚠ 未登记
 * - 默认报告模式（exit 0）；--strict 时存在「未登记 / 不在项目」的 AppIcon 引用则 exit 1。
 * - --forbid-ep 时存在 @element-plus/icons-vue 引用也 exit 1（存量迁移完成后启用）。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = process.cwd();
const SRC = resolve(root, 'src');
const MANIFEST = resolve(root, 'src', 'assets', 'icons', 'iconfont', 'manifest.json');
const strict = process.argv.includes('--strict');
const forbidEp = process.argv.includes('--forbid-ep');

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (/\.(vue|ts|tsx)$/.test(name)) acc.push(p);
  }
  return acc;
}

/** 剔除 HTML/JS 注释，避免把组件内用法注释误判为真实引用。 */
function stripComments(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const files = walk(SRC);
const epFiles = [];
const appIconRefs = [];

for (const file of files) {
  const text = stripComments(readFileSync(file, 'utf8'));
  if (/@element-plus\/icons-vue/.test(text)) {
    epFiles.push(relative(root, file));
  }
  const staticRe = /<AppIcon[^>]*?\bname="([^"]+)"/g;
  let m;
  while ((m = staticRe.exec(text))) {
    appIconRefs.push({ file: relative(root, file), name: m[1], dynamic: false });
  }
  const dynRe = /<AppIcon[^>]*?:name="([^"]+)"/g;
  while ((m = dynRe.exec(text))) {
    appIconRefs.push({ file: relative(root, file), name: `[动态绑定] ${m[1]}`, dynamic: true });
  }
}

let manifest = { project: '微澈', projectId: '1805449', icons: [] };
if (existsSync(MANIFEST)) {
  try {
    manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  } catch (e) {
    console.error(`[icons:audit] manifest 解析失败: ${MANIFEST}\n  ${e.message}`);
    process.exit(1);
  }
}
const iconMap = new Map((manifest.icons ?? []).map((i) => [i.name, i]));

console.log('== iconfont 图标审计 ==');
console.log(`清单: ${manifest.project}(projectId=${manifest.projectId})  已登记 ${iconMap.size} 个图标`);
console.log('');

let bad = 0;
const staticRefs = appIconRefs.filter((r) => !r.dynamic);
if (staticRefs.length === 0) {
  console.log('未发现 AppIcon 静态引用（尚未接入 AppIcon 或全部为动态绑定）。');
} else {
  const names = [...new Set(staticRefs.map((r) => r.name))].sort();
  for (const name of names) {
    const rec = iconMap.get(name);
    const mark = rec ? (rec.inProject ? '✓ 在项目' : '✗ 不在项目（需补充）') : '⚠ 未登记';
    if (!rec || !rec.inProject) bad += 1;
    const count = staticRefs.filter((r) => r.name === name).length;
    console.log(`  ${mark}  ${name}${rec ? `  [${rec.source}]` : ''}  (${count} 处)`);
  }
}

const dynRefs = appIconRefs.filter((r) => r.dynamic);
if (dynRefs.length) {
  console.log('');
  console.log(`⚠ 动态绑定 AppIcon ${dynRefs.length} 处，无法自动比对，需人工核对：`);
  for (const r of dynRefs) console.log(`  - ${r.file}  ${r.name}`);
}

if (epFiles.length) {
  console.log('');
  console.log(`⚠ 仍引用 @element-plus/icons-vue 的文件 ${epFiles.length} 个（需逐步迁移）：`);
  for (const f of epFiles) console.log(`  - ${f}`);
} else {
  console.log('');
  console.log('✓ 无 @element-plus/icons-vue 残留引用');
}

console.log('');
let failed = false;
if (bad > 0) {
  console.log(`✗ 未登记/不在项目内的 AppIcon 共 ${bad} 项。`);
  failed = failed || strict;
}
if (forbidEp && epFiles.length) {
  console.log(`✗ --forbid-ep: 存在 ${epFiles.length} 个 EP 图标引用文件。`);
  failed = true;
}
if (!failed) {
  if (bad > 0) console.log('⚠ 报告模式：以上项需登记或补充后再合并（--strict 时阻断）。');
  else console.log('✓ 图标审计通过。');
}
process.exit(failed ? 1 : 0);
