/**
 * 风险策略检查页面 - 类型定义
 */

/** 风险策略检查规则项 */
export interface RiskCheckItem {
  id: string;
  name: string;
  description: string;
  /** 启用/停用 */
  enabled: boolean;
  /** 等级：高/中/低 */
  level: 'high' | 'medium' | 'low';
  levelLabel: string;
  updatedBy: string;
  updatedAt: string;
  /** 是否可编辑（只有 源IP宽泛/目的IP宽泛/目的端口宽泛 三项可编辑） */
  editable?: boolean;
}

/** 风险策略检查搜索参数 */
export interface RiskCheckSearchParams {
  name?: string;
  description?: string;
  status?: '' | 'enabled' | 'disabled';
  level?: '' | 'high' | 'medium' | 'low';
}

/** 风险策略检查搜索响应 */
export interface RiskCheckSearchResult {
  items: RiskCheckItem[];
  total: number;
}

/** 风险等级元数据 */
export const RISK_LEVEL_META: Record<string, { label: string; color: string }> = {
  high: { label: '高', color: 'danger' },
  medium: { label: '中', color: 'warning' },
  low: { label: '低', color: 'info' },
};
