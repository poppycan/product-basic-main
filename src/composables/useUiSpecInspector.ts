/**
 * UI 规范校验(Inspector)全局状态与逻辑。
 * - 模块级单例状态,TopNav 开关与 UiSpecInspectorPanel 共享。
 * - 事件监听(DOM 委托)由 UiSpecInspectorPanel.vue 注册与清理。
 */
import { ref } from 'vue';
import { UI_SPEC_RULES, type UiSpecRule } from '@/config/ui-spec-map';

const STORAGE_KEY = 'ui-spec-inspector-enabled';

/** 规范文档展示副本地址(public 下,由 docs/中心组件UI规范.md 同步) */
export const UI_SPEC_DOC_URL = '/docs/ui-spec.md';

/** 开关状态(全局单例,持久化) */
const enabled = ref(readEnabled());
/** 当前 hover 命中的规范规则 */
const activeRule = ref<UiSpecRule | null>(null);
/** 当前命中的元素(用于清除高亮) */
const activeEl = ref<Element | null>(null);
/** 鼠标位置(浮层定位,已弃用,保留兼容) */
const pointer = ref({ x: 0, y: 0 });
/** 浮层位置(锚定命中元素 rect,不跟随鼠标) */
const tipPos = ref({ left: 0, top: 0 });

/** hover 浮层像素标注信息(运行时实时读取真实渲染值) */
export interface UiSpecDetail {
  /** 宽×高 */
  size: string;
  /** 当前主题(与选中主题联动) */
  theme: 'light' | 'dark';
  /** 当前主题档的规范期望值 */
  expect?: string;
  background?: string;
  border?: string;
  radius?: string;
  text?: {
    kind: string;
    size: string;
    weight: string;
    color: string;
    font: string;
    sample: string;
  };
  /** 表格列宽 */
  col?: { actual: string; config?: string };
}

const activeDetail = ref<UiSpecDetail | null>(null);

/** 浮层消失缓冲定时器:移出元素 400ms 后消失 */
let hideTimer: number | null = null;

function cancelHide() {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function scheduleHide() {
  cancelHide();
  hideTimer = window.setTimeout(() => clearInspect(), 400);
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 规范文档缓存 */
function clearInspect() {
  cancelHide();
  activeRule.value = null;
  activeDetail.value = null;
  if (activeEl.value) {
    activeEl.value.classList.remove('ui-spec-inspect');
    activeEl.value = null;
  }
}

function toggle() {
  enabled.value = !enabled.value;
  try {
    localStorage.setItem(STORAGE_KEY, enabled.value ? '1' : '0');
  } catch {
    /* noop */
  }
  if (!enabled.value) clearInspect();
}

/** 从目标元素向上解析命中的规范规则(自内向外,最多 8 层) */
function resolveUiSpecRule(target: Element): { rule: UiSpecRule; el: Element } | null {
  let el: Element | null = target;
  for (let depth = 0; el && depth < 8; depth++) {
    if (el === document.body || el === document.documentElement) break;
    const rule = UI_SPEC_RULES.find((r) => el!.matches(r.selector));
    if (rule) return { rule, el };
    el = el.parentElement;
  }
  return null;
}

/** rgba(r,g,b) → #rrggbb(带 alpha 则原样返回) */
function rgbToHex(color: string): string {
  const m = color.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\)/);
  if (!m) return color;
  if (m[4] !== undefined && Number(m[4]) < 1) return color;
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

/** 实时读取元素真实样式,生成精确标注(纯 EP 组件不生成) */
function computeSpecDetail(rule: UiSpecRule, el: Element): UiSpecDetail {
  const cs = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const detail: UiSpecDetail = {
    size: w > 0 ? `${w}×${h}px` : `自适应×${h}px`,
    theme,
  };
  if (rule.expect) detail.expect = rule.expect[theme];
  const bg = rgbToHex(cs.backgroundColor);
  if (bg !== 'rgba(0, 0, 0, 0)') detail.background = bg;
  const bw = Number.parseFloat(cs.borderTopWidth);
  if (cs.borderTopStyle !== 'none' && bw > 0) {
    detail.border = `${cs.borderTopWidth} ${cs.borderTopStyle} ${rgbToHex(cs.borderTopColor)}`;
  }
  if (cs.borderRadius !== '0px') detail.radius = cs.borderRadius;
  if (rule.textKind) {
    // 文字样式取自元素本身;元素无直接文字时取最深层含文本的后代
    let target: Element = el;
    if (!(el.textContent ?? '').trim()) {
      const deep = Array.from(el.querySelectorAll('*')).find(
        (k) => k.children.length === 0 && (k.textContent ?? '').trim(),
      );
      if (deep) target = deep;
    }
    const tcs = getComputedStyle(target);
    detail.text = {
      kind: rule.textKind,
      size: tcs.fontSize,
      weight: tcs.fontWeight,
      color: rgbToHex(tcs.color),
      font: (tcs.fontFamily.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, ''),
      sample: (target.textContent ?? '').trim().slice(0, 12),
    };
  }
  if (rule.type === 'table-header-cell' || rule.type === 'table-cell') {
    const cfg = (el as HTMLElement).style.width || (el as HTMLElement).style.minWidth;
    detail.col = { actual: `${Math.round(rect.width)}px` };
    if (cfg) detail.col.config = cfg;
  }
  return detail;
}

function applyInspect(rule: UiSpecRule, el: Element) {
  if (activeEl.value === el) return;
  cancelHide();
  if (activeEl.value) activeEl.value.classList.remove('ui-spec-inspect');
  activeRule.value = rule;
  activeEl.value = el;
  el.classList.add('ui-spec-inspect');
  activeDetail.value = rule.epNative ? null : computeSpecDetail(rule, el);
  // 浮层锚定元素右侧(超出视口则放左侧),不跟随鼠标
  const TIP_WIDTH = 320;
  const TIP_HEIGHT = 380;
  const rect = el.getBoundingClientRect();
  let left = rect.right + 8;
  let top = rect.top;
  if (left + TIP_WIDTH > window.innerWidth) left = Math.max(8, rect.left - TIP_WIDTH - 8);
  if (top + TIP_HEIGHT > window.innerHeight) top = Math.max(8, window.innerHeight - TIP_HEIGHT - 8);
  tipPos.value = { left, top };
}

/* ==================== 全局 UI 规范全文(960px 弹窗) ==================== */

export interface FullDocGroup {
  title: string;
  intro?: string;
  subs: Array<{ title: string; content: string }>;
}

const fullDocVisible = ref(false);
const fullDocGroups = ref<FullDocGroup[]>([]);
const docFullLoading = ref(false);

let cachedFullDoc = '';
let cachedFullGroups: FullDocGroup[] | null = null;

/** 按 ## 章节分组、### 小节嵌套解析规范文档 */
async function loadFullDocGroups(): Promise<FullDocGroup[]> {
  if (cachedFullGroups) return cachedFullGroups;
  if (!cachedFullDoc) {
    const res = await fetch(UI_SPEC_DOC_URL);
    cachedFullDoc = res.ok ? await res.text() : '';
  }
  const groups: FullDocGroup[] = [];
  let current: FullDocGroup | null = null;
  let subTitle = '';
  let subBuf: string[] = [];
  let groupBuf: string[] = [];
  const lines = cachedFullDoc.split(/\r?\n/);
  const flushIntro = () => {
    if (current) current.intro = groupBuf.join('\n').trim() || undefined;
  };
  const pushSub = () => {
    if (current && subTitle) current.subs.push({ title: subTitle, content: subBuf.join('\n').trim() });
  };
  for (const line of lines) {
    if (line.startsWith('# ') && !line.startsWith('## ')) continue;
    if (line.startsWith('## ')) {
      pushSub();
      flushIntro();
      current = { title: line.replace(/^##\s+/, '').trim(), subs: [] };
      groups.push(current);
      subTitle = '';
      subBuf = [];
      groupBuf = [];
    } else if (line.startsWith('### ')) {
      pushSub();
      flushIntro();
      subTitle = line.replace(/^###\s+/, '').trim();
      subBuf = [];
      groupBuf = [];
    } else if (current) {
      if (subTitle) subBuf.push(line);
      else groupBuf.push(line);
    }
  }
  pushSub();
  flushIntro();
  cachedFullGroups = groups;
  return groups;
}

function openUiSpecDoc() {
  fullDocVisible.value = true;
  if (!cachedFullGroups) {
    docFullLoading.value = true;
    void loadFullDocGroups().finally(() => {
      docFullLoading.value = false;
      fullDocGroups.value = cachedFullGroups ?? [];
    });
  } else {
    fullDocGroups.value = cachedFullGroups;
  }
}

export function useUiSpecInspector() {
  return {
    enabled,
    activeRule,
    activeDetail,
    pointer,
    tipPos,
    fullDocVisible,
    fullDocGroups,
    docFullLoading,
    toggle,
    clearInspect,
    applyInspect,
    resolveUiSpecRule,
    openUiSpecDoc,
    scheduleHide,
  };
}
