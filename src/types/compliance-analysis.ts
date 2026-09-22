/**
 * 合规分析模块 - 类型定义
 */

/** 合规分析结果四态 */
export type ComplianceStatus = 'compliant' | 'violation' | 'unanalyzed' | 'abnormal';

/** 分析日志采集状态 */
export type ComplianceLogStatus = 'success' | 'failed';

/** 合规分析设备行（右侧列表） */
export interface ComplianceDeviceRow {
  deviceId: string;
  deviceName: string;
  ip: string;
  model?: string;
  groupName: string;
  /** 最近一次分析时间（未分析时为空） */
  analyzeTime?: string;
  status: ComplianceStatus;
  policyTotal: number;
  violationCount: number;
  /** 分析异常原因（仅 status = abnormal） */
  abnormalReason?: string;
  /** 获取方式枚举（配置导入 / ssh / api / agent / local / telnet） */
  fetchMode?: string;
  fetchModeLabel?: string;
  /** 最后采集时间 */
  lastCollectTime?: string;
  /** 最新报告风险等级数量 */
  resultCounts: { high: number; medium: number; low: number };
  /** 上期违规数（用于同比变化） */
  prevViolationCount: number;
}

/** 统计标签 */
export interface ComplianceStats {
  compliant: number;
  violation: number;
  unanalyzed: number;
  abnormal: number;
}

/** 快捷配置入口 */
export interface ComplianceQuickConfig {
  key: string;
  label: string;
  count: number;
  route: string;
}

/** 分析日志策略数量分布 */
export interface ComplianceLogCounts {
  compliant: number;
  violation: number;
  highRiskPort: number;
  noMatrix: number;
  ignored: number;
  risk: number;
}

/** 分析日志条目（右侧面板） */
export interface ComplianceAnalysisLog {
  id: string;
  deviceId: string;
  deviceName: string;
  time: string;
  status: ComplianceLogStatus;
  failReason?: string;
  counts?: ComplianceLogCounts;
}

/* ── 合规矩阵 ── */

/** 区域（矩阵行列） */
export interface ComplianceZone {
  id: string;
  name: string;
  /** 区域成员网段，用于自检 IP 归属 */
  cidrs: string[];
  /** 区域地址中排除的 IP/网段 */
  excludeIps?: string[];
  /** 区域描述 */
  description?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type MatrixAction = 'allow' | 'deny' | 'no-check';
export type MatrixScope = 'all' | 'partial';
export type MatrixProtocol = 'TCP/UDP' | 'TCP' | 'UDP';

/** 矩阵规则（单元格明细） */
export interface MatrixRule {
  id: string;
  srcZoneId: string;
  dstZoneId: string;
  action: MatrixAction;
  scope: MatrixScope;
  /** 仅自定义源 IP/网段 */
  srcIps: string[];
  /** 仅自定义目的 IP/网段 */
  dstIps: string[];
  /** 仅自定义端口 */
  ports: string[];
  /** 源预定义地址 ID（与 srcIps 独立、同时生效） */
  srcPredefinedIds?: string[];
  /** 目的预定义地址 ID */
  dstPredefinedIds?: string[];
  /** 常用服务 ID */
  serviceIds?: string[];
  /** 规则来源：zone=区域弹窗批量配置，cell=矩阵单元格手工配置 */
  source?: 'zone' | 'cell';
  protocol: MatrixProtocol;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

/** 单元格展示态 */
export interface MatrixCellMeta {
  srcZoneId: string;
  dstZoneId: string;
  /** null = 未配置 */
  action: MatrixAction | null;
  ruleCount: number;
}

/** 过墙校验：防火墙策略 */
export interface MatrixFirewallPolicy {
  srcIp: string;
  dstIp: string;
}

/** 过墙校验：防火墙 */
export interface MatrixFirewall {
  id: string;
  name: string;
  policies: MatrixFirewallPolicy[];
}

/** 从防火墙导入区域：防火墙候选 */
export interface FirewallImportOption {
  id: string;
  name: string;
  ipList: string[];
}

/** 从防火墙导入区域：区域及其接口 */
export interface ZoneImportOption {
  id: string;
  name: string;
  interfaces: { name: string; ip: string }[];
}

/** 预定义地址 */
export interface PredefinedAddress {
  id: string;
  name: string;
  ips: string[];
  remark?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

/** 常用服务 */
export interface CommonService {
  id: string;
  name: string;
  ports: string[];
  protocol: string;
  remark?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

/* ── 高危端口 ── */

export type HighRiskPortLocation = 'intranet' | 'internet';
export type HighRiskPortLevel = 'high' | 'medium';

export interface HighRiskPortItem {
  id: string;
  port: string;
  protocol: 'TCP' | 'UDP';
  level: HighRiskPortLevel;
  description: string;
  location: HighRiskPortLocation;
  enabled: boolean;
}

/* ── 风险策略检查 ── */

export type RiskLevel = 'high' | 'medium' | 'low';

export interface ComplianceRiskCheckItem {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  level: RiskLevel;
  levelLabel: string;
  /** 宽泛类阈值（源/目的/端口宽泛可编辑） */
  threshold?: number;
  thresholdLabel?: string;
  editable?: boolean;
}

/* ── 违规忽略 ── */

export type IgnoreRuleType = 'feature' | 'policy';

export interface IgnorePolicyRef {
  /** 策略 ID */
  id: string;
  /** 策略名称 */
  name: string;
}

export interface IgnoreRule {
  id: string;
  /** 类型：条件匹配 / 指定策略 */
  type: IgnoreRuleType;
  /** 源 IP（条件匹配时精确匹配） */
  srcIp?: string;
  /** 目的 IP（条件匹配时精确匹配） */
  dstIp?: string;
  /** 端口（条件匹配时精确匹配） */
  port?: string;
  /** 指定策略：防火墙 ID */
  firewallId?: string;
  /** 指定策略：防火墙名称 */
  firewallName?: string;
  /** 指定策略：策略列表（多选） */
  policies?: IgnorePolicyRef[];
  remark?: string;
  createdAt: string;
}

/* ── 合规报告 ── */

export type ComplianceReportGroupKey = 'highRiskPort' | 'riskPolicy' | 'compliant' | 'noMatrix';

export interface ComplianceReportPolicyItem {
  policyId: string;
  policyName: string;
  srcIp: string;
  snat: string;
  dstIp: string;
  dnat: string;
  service: string;
  action: string;
  /** 违规等级（合规/未匹配行为空） */
  level: string;
  /** 违规内容（合规/未匹配行为空） */
  content: string;
}

export interface ComplianceReportGroup {
  key: ComplianceReportGroupKey;
  title: string;
  count: number;
  items: ComplianceReportPolicyItem[];
}

export interface ComplianceReport {
  deviceName: string;
  deviceIp: string;
  model: string;
  analyzeTime: string;
  totalPolicies: number;
  denyPolicies: number;
  allowPolicies: number;
  stats: {
    violation: number;
    violationRate: string;
    compliant: number;
    compliantRate: string;
    noMatrix: number;
    noMatrixRate: string;
    ignored: number;
    ignoredRate: string;
  };
  violationDistribution: { label: string; count: number }[];
  riskDistribution: { label: string; count: number }[];
  levelDistribution: { low: number; medium: number; high: number };
  groups: ComplianceReportGroup[];
}

/* ── 合规检查任务 ── */

export type ComplianceTaskType = 'change' | 'periodic';
export type ComplianceTaskCycle = 'daily' | 'weekly' | 'monthly' | 'quarterly';

export interface ComplianceTask {
  id: string;
  name: string;
  type: ComplianceTaskType;
  /** 配置变化触发：策略配置变化 */
  triggerConfigChange: boolean;
  /** 配置变化触发：合规配置变化 */
  triggerComplianceChange: boolean;
  /** 指定分析时间（空 = 变化立即执行） */
  scheduleTime?: string;
  cycle?: ComplianceTaskCycle;
  scope: 'all' | 'group';
  groupId?: string;
  emailList?: string;
  enabled: boolean;
  isDefault?: boolean;
  lastRunAt?: string;
  lastResult?: string;
}

/* ── 合规分析日志 ── */

export type ComplianceTrigger = 'manual' | 'change' | 'scheduled';

export interface ComplianceRunLog {
  id: string;
  time: string;
  taskName: string;
  trigger: ComplianceTrigger;
  device: string;
  policyTotal: number;
  violationCount: number;
  status: ComplianceLogStatus;
  duration: string;
  failReason?: string;
}
