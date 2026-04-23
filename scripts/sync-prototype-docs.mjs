import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MAPPING_PATH = 'docs/spec/mapping.json';

function abs(relPath) {
  return path.join(ROOT, relPath);
}

function ensureParentDir(filePath) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

function normalize(text) {
  return text.replace(/\r\n/g, '\n');
}

function copyIfDifferent(sourceRelPath, targetRelPath, reason, result) {
  const sourceAbsPath = abs(sourceRelPath);
  const targetAbsPath = abs(targetRelPath);

  if (!fs.existsSync(sourceAbsPath)) {
    result.errors.push(`${reason}: 源文件不存在 -> ${sourceRelPath}`);
    return;
  }

  const sourceContent = normalize(fs.readFileSync(sourceAbsPath, 'utf8'));
  const targetExists = fs.existsSync(targetAbsPath);
  const targetContent = targetExists ? normalize(fs.readFileSync(targetAbsPath, 'utf8')) : '';

  if (!targetExists || sourceContent !== targetContent) {
    ensureParentDir(targetAbsPath);
    fs.writeFileSync(targetAbsPath, sourceContent, 'utf8');
    result.updated.push({ reason, sourceRelPath, targetRelPath });
  }
}

function main() {
  const mappingAbsPath = abs(MAPPING_PATH);
  if (!fs.existsSync(mappingAbsPath)) {
    console.error(`[docs:sync] 缺少映射文件: ${MAPPING_PATH}`);
    process.exit(1);
  }

  const mapping = JSON.parse(fs.readFileSync(mappingAbsPath, 'utf8'));
  const routes = Array.isArray(mapping.routes) ? mapping.routes : [];

  const result = {
    updated: [],
    errors: [],
  };

  for (const route of routes) {
    const routeLabel = route.routePath || route.routeName || 'unknown-route';
    if (route.requirementDocPath && route.prototypeDocPath) {
      copyIfDifferent(
        route.requirementDocPath,
        route.prototypeDocPath,
        `功能页 ${routeLabel}`,
        result,
      );
    }

    const dialogs = Array.isArray(route.dialogs) ? route.dialogs : [];
    for (const dialog of dialogs) {
      const dialogLabel = `${routeLabel}#${dialog.dialogKey || 'unknown-dialog'}`;
      if (dialog.requirementDocPath && dialog.prototypeDocPath) {
        copyIfDifferent(
          dialog.requirementDocPath,
          dialog.prototypeDocPath,
          `弹窗 ${dialogLabel}`,
          result,
        );
      }
    }
  }

  if (result.errors.length > 0) {
    console.error('[docs:sync] 同步失败:');
    for (const err of result.errors) {
      console.error(`- ${err}`);
    }
    process.exit(1);
  }

  if (result.updated.length === 0) {
    console.log('[docs:sync] 无需同步，所有 prototype 文档已与 requirement 一致');
    return;
  }

  console.log('[docs:sync] 已同步以下文件:');
  for (const item of result.updated) {
    console.log(`- ${item.reason}: ${item.sourceRelPath} -> ${item.targetRelPath}`);
  }
}

main();
