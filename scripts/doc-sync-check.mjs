import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const MAPPING_PATH = 'docs/spec/mapping.json';

function run(cmd) {
  return execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
    .toString('utf8')
    .trim();
}

function getStagedFiles() {
  const output = run('git diff --cached --name-only --diff-filter=ACMR');
  if (!output) return [];
  return output.split('\n').map((line) => line.trim()).filter(Boolean);
}

function isPageFile(file) {
  return file.startsWith('src/pages/') && file.endsWith('.vue');
}

function isDocFile(file) {
  return (
    (file.startsWith('docs/spec/') && file.endsWith('.md')) ||
    (file.startsWith('public/docs/pages/') && file.endsWith('.md'))
  );
}

function fileExists(relPath) {
  if (!relPath) return false;
  return fs.existsSync(path.join(ROOT, relPath));
}

function readJson(relPath) {
  const abs = path.join(ROOT, relPath);
  const content = fs.readFileSync(abs, 'utf8');
  return JSON.parse(content);
}

function readText(relPath) {
  const abs = path.join(ROOT, relPath);
  return fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
}

function validateMapping() {
  const errors = [];

  if (!fileExists(MAPPING_PATH)) {
    errors.push(`缺少映射文件: ${MAPPING_PATH}`);
    return errors;
  }

  let mapping;
  try {
    mapping = readJson(MAPPING_PATH);
  } catch (error) {
    errors.push(`映射文件 JSON 解析失败: ${MAPPING_PATH}`);
    return errors;
  }

  const routes = Array.isArray(mapping.routes) ? mapping.routes : [];
  if (routes.length === 0) {
    errors.push('mapping.routes 为空，无法建立页面与文档映射');
    return errors;
  }

  for (const route of routes) {
    const routeLabel = route.routePath || route.routeName || 'unknown-route';
    const requiredBaseFields = ['routePath', 'pageType', 'module', 'feature', 'requirementDocPath', 'prototypeDocPath'];
    for (const field of requiredBaseFields) {
      if (!route[field] || String(route[field]).trim() === '') {
        errors.push(`[${routeLabel}] 缺少必填字段: ${field}`);
      }
    }

    if (route.pageType === 'feature') {
      if (!route.taskDocPath || String(route.taskDocPath).trim() === '') {
        errors.push(`[${routeLabel}] feature 页面缺少 taskDocPath`);
      }
    }

    const pathFields = ['requirementDocPath', 'prototypeDocPath'];
    if (route.pageType === 'feature') {
      pathFields.push('taskDocPath');
    }

    for (const pathField of pathFields) {
      const relPath = route[pathField];
      if (relPath && !fileExists(relPath)) {
        errors.push(`[${routeLabel}] 路径不存在: ${pathField} -> ${relPath}`);
      }
    }

    const dialogs = Array.isArray(route.dialogs) ? route.dialogs : [];
    for (const dialog of dialogs) {
      const dialogLabel = `${routeLabel}#${dialog.dialogKey || 'unknown-dialog'}`;
      if (!dialog.dialogKey || String(dialog.dialogKey).trim() === '') {
        errors.push(`[${dialogLabel}] 缺少 dialogKey`);
      }
      if (!dialog.requirementDocPath || String(dialog.requirementDocPath).trim() === '') {
        errors.push(`[${dialogLabel}] 缺少 requirementDocPath`);
      }
      if (!dialog.prototypeDocPath || String(dialog.prototypeDocPath).trim() === '') {
        errors.push(`[${dialogLabel}] 缺少 prototypeDocPath`);
      }
      if (dialog.requirementDocPath && !fileExists(dialog.requirementDocPath)) {
        errors.push(`[${dialogLabel}] 路径不存在: requirementDocPath -> ${dialog.requirementDocPath}`);
      }
      if (dialog.prototypeDocPath && !fileExists(dialog.prototypeDocPath)) {
        errors.push(`[${dialogLabel}] 路径不存在: prototypeDocPath -> ${dialog.prototypeDocPath}`);
      }
    }
  }

  return errors;
}

function validateStagedSync() {
  const errors = [];
  const staged = getStagedFiles();

  if (staged.length === 0) {
    return errors;
  }

  const hasPageChange = staged.some(isPageFile);
  const hasDocChange = staged.some(isDocFile);
  const hasRouterChange = staged.includes('src/router/index.ts');
  const hasMappingChange = staged.includes(MAPPING_PATH);

  if (hasPageChange && !hasDocChange) {
    errors.push(
      '检测到 src/pages 页面改动，但未检测到文档改动。请至少同步 docs/spec/*.md 或 public/docs/pages/*.md。'
    );
  }

  if (hasRouterChange && !hasMappingChange) {
    errors.push('检测到路由改动 src/router/index.ts，但未同步 docs/spec/mapping.json。');
  }

  return errors;
}

function validatePrototypeConsistency() {
  const errors = [];

  if (!fileExists(MAPPING_PATH)) {
    return errors;
  }

  const mapping = readJson(MAPPING_PATH);
  const routes = Array.isArray(mapping.routes) ? mapping.routes : [];

  function comparePair(scopeLabel, requirementDocPath, prototypeDocPath) {
    if (!requirementDocPath || !prototypeDocPath) return;
    if (!fileExists(requirementDocPath) || !fileExists(prototypeDocPath)) return;

    const requirementText = readText(requirementDocPath);
    const prototypeText = readText(prototypeDocPath);

    if (requirementText !== prototypeText) {
      errors.push(
        `[${scopeLabel}] prototype 文档未与 requirement 同步: ${prototypeDocPath}（源: ${requirementDocPath}）`
      );
    }
  }

  for (const route of routes) {
    const routeLabel = route.routePath || route.routeName || 'unknown-route';
    comparePair(`功能页 ${routeLabel}`, route.requirementDocPath, route.prototypeDocPath);

    const dialogs = Array.isArray(route.dialogs) ? route.dialogs : [];
    for (const dialog of dialogs) {
      const dialogLabel = `${routeLabel}#${dialog.dialogKey || 'unknown-dialog'}`;
      comparePair(`弹窗 ${dialogLabel}`, dialog.requirementDocPath, dialog.prototypeDocPath);
    }
  }

  return errors;
}

function printErrors(errors) {
  console.error('\n[doc-sync-check] 校验失败:');
  for (const err of errors) {
    console.error(`- ${err}`);
  }
  console.error('\n请先执行 npm run docs:sync 后再提交。');
}

function main() {
  const mode = process.argv[2];
  const validModes = new Set(['--staged', '--all']);

  if (!validModes.has(mode)) {
    console.error('用法: node scripts/doc-sync-check.mjs --staged | --all');
    process.exit(1);
  }

  const allErrors = [];

  if (mode === '--staged') {
    allErrors.push(...validateStagedSync());
  }

  allErrors.push(...validateMapping());
  allErrors.push(...validatePrototypeConsistency());

  if (allErrors.length > 0) {
    printErrors(allErrors);
    process.exit(1);
  }

  console.log('[doc-sync-check] 校验通过');
}

main();
