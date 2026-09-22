/**
 * 关键词联想
 *
 * 安全策略 / 命中分析 两页共用：
 * - 不区分输入形态，资产主 IP/其他 IP、资产名称、所属项目名称三维度并行匹配（资产名称可能是 IP 形态）
 * - 资产维度：IP 规则匹配命中回显命中 IP，资产名称包含命中回显主 IP
 * - 所属项目维度：所属项目名称包含命中，回显组内主 IP 列表（逗号分隔）
 * - 选中行后的检索由页面在 @select 回调中触发（无字段锁定 chip）
 */
import { ref, type Ref } from 'vue';
import { suggestFieldMatches } from '@/api/mock/security-policy';
import type { SuggestMatch } from '@/types/security-policy';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 联想行值的命中片段高亮（返回安全 HTML） */
export function highlightMatch(value: string, query: string): string {
  const q = query.trim();
  if (!q) return escapeHtml(value);
  const idx = value.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return escapeHtml(value);
  const before = escapeHtml(value.slice(0, idx));
  const hit = escapeHtml(value.slice(idx, idx + q.length));
  const after = escapeHtml(value.slice(idx + q.length));
  return `${before}<em class="kw-hit">${hit}</em>${after}`;
}

export function useKeywordSuggest(text: Ref<string>) {
  /** 最近一次联想行（用于浮窗渲染与状态判断） */
  const suggestions = ref<SuggestMatch[]>([]);

  /** ElAutocomplete 的 fetch-suggestions：仅 IP 形态输入出浮窗，文本/数字不出 */
  function fetchSuggestions(query: string, done: (rows: SuggestMatch[]) => void) {
    const rows = suggestFieldMatches(query);
    suggestions.value = rows;
    done(rows);
  }

  /** 选中联想行：回填资产主 IP（触发检索由页面在 @select 中执行） */
  function selectItem(item: SuggestMatch) {
    text.value = item.fillValue;
    suggestions.value = [];
  }

  /** 重置（清空条件）：清空联想 */
  function reset() {
    suggestions.value = [];
  }

  return {
    suggestions,
    fetchSuggestions,
    selectItem,
    reset,
  };
}
