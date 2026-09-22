/**
 * 风险策略检查 - Mock 数据与本地过滤逻辑
 */

import type { RiskCheckItem, RiskCheckSearchParams, RiskCheckSearchResult } from '@/types/risk-check';

/** 风险策略检查 Mock 数据 */
export const mockRiskCheckItems: RiskCheckItem[] = [
  // ── any 相关（名称已简化） ──
  {
    id: 'rc-001',
    name: '源any',
    description: '检测源地址为any且动作为允许的策略，建议缩小源地址范围',
    enabled: true,
    level: 'high',
    levelLabel: '高',
    updatedBy: 'admin',
    updatedAt: '2026-05-20 10:30:00',
  },
  {
    id: 'rc-002',
    name: '目的any',
    description: '检测目的地址为any且动作为允许的策略，建议缩小目的地址范围',
    enabled: true,
    level: 'high',
    levelLabel: '高',
    updatedBy: 'admin',
    updatedAt: '2026-05-20 10:30:00',
  },
  {
    id: 'rc-003',
    name: '服务any',
    description: '检测服务为any且动作为允许的策略，建议指定具体协议端口',
    enabled: true,
    level: 'high',
    levelLabel: '高',
    updatedBy: 'admin',
    updatedAt: '2026-05-20 10:30:00',
  },
  {
    id: 'rc-004',
    name: '源+目的any',
    description: '检测源和目的均为any且动作为允许的策略，建议明确访问范围',
    enabled: true,
    level: 'high',
    levelLabel: '高',
    updatedBy: 'admin',
    updatedAt: '2026-05-20 10:30:00',
  },
  {
    id: 'rc-005',
    name: '源+目的+服务any',
    description: '检测源、目的、服务均为any且动作为允许的策略，风险极高',
    enabled: true,
    level: 'high',
    levelLabel: '高',
    updatedBy: 'admin',
    updatedAt: '2026-05-20 10:30:00',
  },
  // ── 宽泛类（支持编辑） ──
  {
    id: 'rc-006',
    name: '源IP宽泛',
    description: '检测源IP范围定义过宽的策略，建议缩小源IP范围',
    enabled: true,
    level: 'medium',
    levelLabel: '中',
    updatedBy: 'admin',
    updatedAt: '2026-05-18 14:20:00',
    editable: true,
  },
  {
    id: 'rc-007',
    name: '目的IP宽泛',
    description: '检测目的IP范围定义过宽的策略，建议缩小目的IP范围',
    enabled: true,
    level: 'medium',
    levelLabel: '中',
    updatedBy: 'admin',
    updatedAt: '2026-05-18 14:20:00',
    editable: true,
  },
  {
    id: 'rc-008',
    name: '目的端口宽泛',
    description: '检测目的端口范围定义过宽的策略，建议指定具体端口',
    enabled: true,
    level: 'medium',
    levelLabel: '中',
    updatedBy: 'admin',
    updatedAt: '2026-05-18 14:20:00',
    editable: true,
  },
  // ── 其他 ──
  {
    id: 'rc-009',
    name: '日志未启用',
    description: '检测策略日志未启用的策略，建议启用日志记录',
    enabled: true,
    level: 'medium',
    levelLabel: '中',
    updatedBy: 'admin',
    updatedAt: '2026-05-15 09:00:00',
  },
  {
    id: 'rc-010',
    name: '禁用',
    description: '检测已禁用/停用的策略，建议确认是否需要清理',
    enabled: true,
    level: 'low',
    levelLabel: '低',
    updatedBy: 'admin',
    updatedAt: '2026-05-12 16:45:00',
  },
  {
    id: 'rc-011',
    name: '备注为空',
    description: '检测备注信息为空的策略，建议补充备注说明',
    enabled: true,
    level: 'low',
    levelLabel: '低',
    updatedBy: 'admin',
    updatedAt: '2026-05-10 11:30:00',
  },
];

/**
 * 搜索风险策略检查项
 */
export function searchRiskCheckItems(params: RiskCheckSearchParams): RiskCheckSearchResult {
  let filtered = [...mockRiskCheckItems];

  if (params.name?.trim()) {
    const kw = params.name.trim();
    filtered = filtered.filter((item) => item.name.includes(kw));
  }

  if (params.description?.trim()) {
    const kw = params.description.trim();
    filtered = filtered.filter((item) => item.description.includes(kw));
  }

  if (params.status === 'enabled') {
    filtered = filtered.filter((item) => item.enabled);
  } else if (params.status === 'disabled') {
    filtered = filtered.filter((item) => !item.enabled);
  }

  if (params.level) {
    filtered = filtered.filter((item) => item.level === params.level);
  }

  return {
    items: filtered,
    total: filtered.length,
  };
}

/**
 * 批量更新风险策略检查项状态
 */
export function batchUpdateRiskCheckStatus(ids: string[], enabled: boolean): boolean {
  for (const item of mockRiskCheckItems) {
    if (ids.includes(item.id)) {
      item.enabled = enabled;
    }
  }
  return true;
}
