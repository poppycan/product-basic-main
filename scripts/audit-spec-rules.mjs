/* 临时审计脚本：对安全策略/命中分析页遍历 UI_SPEC_RULES，输出实测值清单 */
import { chromium } from '@playwright/test';

const RULES = [
  { type: 'op-button', name: '行内操作按钮', sel: '.el-table .op-cell .el-button, .el-table .op-column .el-button' },
  { type: 'stat-chip', name: '筛选统计标签', sel: '.el-tag.stat-chip' },
  { type: 'tree-count-badge', name: '树数量徽标', sel: '.dt3d-node-count, .line-tree-node__count' },
  { type: 'tree-badge', name: '树胶囊徽标', sel: '.dt3d-node-badge' },
  { type: 'table-header-cell', name: '表头单元格', sel: '.el-table th.el-table__cell' },
  { type: 'table-cell', name: '内容单元格', sel: '.el-table td.el-table__cell' },
  { type: 'data-table', name: '标准列表表格', sel: '.el-table' },
  { type: 'table-container', name: '表格容器', sel: '.policy-table-container' },
  { type: 'table-toolbar', name: '列表工具栏', sel: '.table-toolbar' },
  { type: 'pagination', name: '分页器', sel: '.el-pagination' },
  { type: 'tree-node', name: '树节点', sel: '.el-tree-node__content' },
  { type: 'el-tree', name: '树', sel: '.el-tree' },
  { type: 'el-dialog', name: '弹窗', sel: '.el-dialog' },
  { type: 'el-drawer', name: '抽屉', sel: '.el-drawer' },
  { type: 'el-input', name: '输入框', sel: '.el-input, .el-textarea' },
  { type: 'el-select', name: '下拉选择', sel: '.el-select' },
  { type: 'el-cascader', name: '级联选择', sel: '.el-cascader' },
  { type: 'el-radio', name: '单选框', sel: '.el-radio, .el-radio-group' },
  { type: 'el-checkbox', name: '多选框', sel: '.el-checkbox, .el-checkbox-group' },
  { type: 'el-form-item', name: '表单项', sel: '.el-form-item' },
  { type: 'el-button', name: '按钮', sel: '.el-button' },
  { type: 'el-tag', name: '标签', sel: '.el-tag' },
  { type: 'el-icon', name: '图标', sel: '.el-icon' },
  { type: 'el-empty', name: '空态', sel: '.el-empty' },
  { type: 'search-bar', name: '检索栏(引擎式)', sel: '.search-bar' },
  { type: 'search-input-shell', name: '检索输入框外壳', sel: '.search-input--engine' },
  { type: 'adv-chip', name: '高级检索条件标签', sel: '.adv-inline-chip' },
  { type: 'adv-inline-input', name: '高级检索输入框', sel: '.adv-inline-input' },
  { type: 'adv-option', name: '高级检索建议项', sel: '.adv-inline-option' },
  { type: 'common-searches', name: '收藏条件区', sel: '.common-searches' },
  { type: 'filter-stats-section', name: '筛选与标签统计区', sel: '.tag-stats-section' },
  { type: 'filter-tab', name: '筛选类别标签', sel: '.stat-tab' },
  { type: 'section-title', name: '区域标题', sel: '.tag-title' },
  { type: 'tag-panel', name: '筛选标签面板', sel: '.tag-panel' },
];

const hex = (c) => {
  if (!c || c === 'rgba(0, 0, 0, 0)' || c === 'transparent') return null;
  const m = c.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\)/);
  if (!m) return c;
  if (m[4] !== undefined && Number(m[4]) < 1) return c;
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

const out = {};
for (const url of [
  'http://localhost:5173/policy-analysis/security-policy',
  'http://localhost:5173/policy-analysis/hit-analysis',
]) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.el-table', { timeout: 60000 });
  await page.waitForTimeout(2000);
  const pageKey = url.split('/').pop();
  out[pageKey] = {};
  for (const rule of RULES) {
    const items = await page.evaluate((sel) => {
      const els = [...document.querySelectorAll(sel)].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }).slice(0, 3);
      return els.map((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const t = el.textContent ? el.textContent.trim().slice(0, 10) : '';
        return {
          cls: (el.className || '').toString().slice(0, 50),
          w: Math.round(r.width), h: Math.round(r.height),
          fs: cs.fontSize, fw: cs.fontWeight, lh: cs.lineHeight,
          radius: cs.borderRadius, pad: cs.padding,
          bg: cs.backgroundColor, color: cs.color,
          text: t,
        };
      });
    }, rule.sel);
    if (items.length) out[pageKey][rule.type] = { name: rule.name, sel: rule.sel, items };
  }
}
console.log(JSON.stringify(out, null, 2));
await browser.close();
