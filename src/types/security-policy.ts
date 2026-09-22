/**
 * 安全策略页面 - 类型定义
 */

/** 设备组（树父级） */
export interface DeviceGroup {
  id: string;
  name: string;
  children: FirewallDevice[];
  /** 历史字段：无默认组概念后不再使用（保留兼容，避免破坏既有数据结构） */
  isDefault?: boolean;
  /** 备注（添加/编辑组弹窗） */
  remark?: string;
}

/**
 * 配置获取方式枚举
 * - config-import: 配置导入（显示 📥 图标）
 * - ssh: SSH 直连（显示 "SSH"）
 * - api: AIP 获取（显示 "API"）
 * - agent: Agent 转发（显示 "Agent"）
 * - local: 本地（显示 "本地"）
 * - telnet: Telnet（显示 "Telnet"）
 * - 其他非 config-import 的值 → 统一展示为"直连获取"
 */
export type FetchMode = 'config-import' | 'ssh' | 'api' | 'agent' | 'local' | 'telnet' | string;

/** 设备类型枚举 */
export type DeviceType = 'firewall' | 'router-switch' | 'load-balancer' | 'other';

/** 防火墙设备（树子级） */
export interface FirewallDevice {
  id: string;
  name: string;
  /** 设备管理 IP（用于左侧搜索与属性展示） */
  ip?: string;
  /** 备用设备（与另一台主设备互斥） */
  backupDeviceId?: string;
  /** 型号（属性弹窗占位/展示） */
  model?: string;
  /** 设备类型（用于三维设备树分类） */
  deviceType?: DeviceType;
  /** 品牌/厂商（用于三维设备树品牌维度） */
  brand?: string;
  /** 获取方式（属性弹窗占位/展示） */
  fetchMode?: FetchMode;
  /** 配置获取方式标签文案（属性弹窗占位/展示） */
  fetchModeLabel?: string;
  /** 上次直连获取是否成功（仅直连获取模式使用） */
  lastFetchSuccess?: boolean;
  /** 上次获取配置的时间 */
  lastFetchAt?: string;
  /** 配置最后更新时间（用于判断超7天未更新） */
  lastConfigUpdatedAt?: string;
  /** 采集周期（属性弹窗占位/展示） */
  collectCycle?: string;
  /** 位置（属性弹窗占位/展示） */
  location?: string;
  /** DNAT 匹配方式（属性弹窗占位/展示） */
  dnatMatchMode?: string;
  /** Web 管理访问（属性弹窗占位/展示） */
  webManage?: string;
  /** 功能开关（属性弹窗占位/展示） */
  complianceEnabled?: boolean;
  backupEnabled?: boolean;
  policyAnalysisEnabled?: boolean;
  performanceEnabled?: boolean;
  /** 硬件版本/备注/时间字段（属性弹窗占位/展示） */
  hardwareVersion?: string;
  remark?: string;
  updatedAt?: string;
  createdAt?: string;
  createdBy?: string;
  enabled: boolean;
  policyTotal: number;
  problemCount: number;
  /** 异常策略数量（IP或端口格式错误的策略），用于设备树显示警告图标 */
  abnormalCount?: number;

  /** 关联链路（访问数据采集的流量链路） */
  accessDataLink?: string;
  /** syslog采集客户端IP（用于判断关联的采集任务） */
  syslogClientIp?: string;
  /** 最近命中时间（ISO 字符串） */
  lastHitTime?: string;
}

/** 树节点（Element Plus Tree 用） */
export interface DeviceTreeNode {
  id: string;
  label: string;
  isGroup: boolean;
  device?: FirewallDevice;
  children?: DeviceTreeNode[];
}

/** 含 any 过滤 */
export type AnyMode = 'include' | 'exclude' | '';

/** 匹配模式：全包含 / 全部排除 / 精准匹配 / 部分匹配（默认） */
export type MatchMode = 'fullInclude' | 'exclude' | 'equal' | 'partial';

/** 普通检索：检索对象（与 UI「更多检索条件」一致） */
export type NormalSearchTarget =
  | 'fixed_quad'
  | 'ip_port'
  | 'dstip_dstport'
  | 'src_dst_dstport'
  | 'id'
  | 'name'
  | 'desc'
  | 'scoreLevel'
  | 'optimizeType'
  | 'srcZone'
  | 'dstZone'
  | 'action'
  | 'status'
  | 'priority';

/** 「更多检索条件」弹窗确定后生效的附加筛选（不含检索栏固定四段） */
export interface SecurityPolicyExtraFilters {
  policyId?: string;
  policyName?: string;
  scoreLevelLabel?: string;
  priority?: string;
  srcZones?: string[];
  dstZones?: string[];
  srcObjects?: string[];
  dstObjects?: string[];
  serviceObjects?: string[];
  action?: '' | 'allow' | 'deny';
  optimizeType?: string;
  status?: '' | 'enabled' | 'disabled';
  archive?: string;
}

/** 普通检索：比较运算符（仅 IP/端口/优先级/ID 类检索对象生效） */
export type NormalCompareOp = '>' | '<' | '=' | '>=' | '<=' | '';

/** 关键词联想行（label：资产 / 所属项目） */
export interface SuggestMatch {
  /** 类型标签（资产 / 所属项目） */
  label: string;
  /** 资产名称或所属项目名称（展示用） */
  name: string;
  /** 联想行展示值：资产主 IP / 命中 IP / 所属项目名 + 组内主 IP 列表（命中片段高亮） */
  value: string;
  /** 选中后回填到输入框的值：资产 IP 或组内主 IP 列表（逗号分隔） */
  fillValue: string;
}

export type SecurityPolicyScoreLevelKey = 'veryBad' | 'bad' | 'normal' | 'excellent';

export type SecurityPolicyScoreTypeKey =
  | 'redundantEffective'
  | 'redundantIneffective'
  | 'noRoute'
  | 'conflict'
  | 'hidden'
  | 'duplicate'
  | 'emptyZone'
  | 'emptyObject'
  | 'disabled'
  | 'expired'
  | 'matrixViolation'
  | 'highRiskPort'
  | 'broadPolicy'
  | 'containsAny'
  | 'remarkEmpty'
  | 'logDisabled'
  | 'lowHit'
  | 'noHit'
  | 'mergeable'
  | 'abnormal';

export interface SecurityPolicyScoreLevelSetting {
  key: Exclude<SecurityPolicyScoreLevelKey, 'excellent'>;
  label: string;
  score: number;
  description: string;
  selectedTypes: SecurityPolicyScoreTypeKey[];
}

export interface SecurityPolicyScoreSettings {
  veryBad: SecurityPolicyScoreLevelSetting;
  bad: SecurityPolicyScoreLevelSetting;
  normal: SecurityPolicyScoreLevelSetting;
}

export interface SecurityPolicyScoreReportItem {
  typeKey: SecurityPolicyScoreTypeKey;
  typeLabel: string;
  levelKey: SecurityPolicyScoreLevelKey;
  levelLabel: string;
  score: number;
  description: string;
  suggestion: string;
}

/** 高级检索结构化表达式节点（与页面 token 流一致，序列化为 advancedExprJson 传输） */
export type AdvancedExprNode =
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'connector'; value: 'and' | 'or' }
  | { type: 'condition'; field: string; operator: string; values: string[] };

/** 检索条件 */
export interface SearchParams {
  /** 高级检索表达式 */
  queryText?: string;
  /** 高级检索结构化表达式（JSON 字符串，字段级过滤；缺省时回退 queryText 文本匹配） */
  advancedExprJson?: string;
  /** 普通检索：单行自由文本（名称、ID、IP、端口、动作、区域、优先级、标签、负责人、专线、档案等） */
  normalQueryText?: string;
  /** 普通检索：输入框直接文本 */
  normalSearchText?: string;
  /** 普通检索：检索对象 */
  normalSearchTarget?: NormalSearchTarget;
  /** 普通检索：与检索对象对应的分段输入（顺序与对象定义一致） */
  normalSegmentValues?: string[];
  /** 普通检索：全局补充关键字（与各分段并行 AND） */
  normalKeyword?: string;
  /** 普通检索：比较运算符 */
  normalCompareOp?: NormalCompareOp;
  /** 更多弹窗：附加字段筛选（点确定后写入） */
  extraFilters?: SecurityPolicyExtraFilters;
  /** 当前检索模式（用于收藏回显） */
  searchMode?: 'normal' | 'advanced';
  policyNameOrId?: string;
  action?: string;
  srcIp?: string;
  dstIp?: string;
  port?: string;
  advanced?: boolean;
  anyMode: AnyMode;
  matchMode: MatchMode;
  deviceIds: string[];
  tagFilters: TagFilterItem[];
  /** 筛选区域的额外筛选条件（检索条件子项、评分等级等） */
  filterSelections?: Record<string, string[]>;
}

/** 标签过滤项（生命周期/质量/风险与合规/业务/策略组） */
export interface TagFilterItem {
  category: 'lifecycle' | 'statusAttr' | 'quality' | 'risk' | 'business' | 'policyGroup' | 'vsys' | 'assetCategory';
  key: string;
  label: string;
}

/** NAT 转换规则（hover 展示） */
export interface NatRule {
  fromIp: string;
  toIp: string;
  ruleName: string;
  valid: boolean;
}

/** 策略列表行 */
export interface PolicyRow {
  id: string;
  name: string;
  deviceId: string;
  deviceName: string;
  /** 设备 IP，用于设备信息列展示 */
  deviceIp?: string;
  /** 虚系统名称（如「虚系统A」），无虚系统则不显示 */
  vsys?: string;
  enabled: boolean;
  priority: number;
  action: 'allow' | 'deny';
  srcZone: string;
  srcIp: string[];
  /** 源 IP 对象名 -> 对象内 IP 列表（用于 hover 展开对象明细） */
  srcIpObjectIps?: Record<string, string[]>;
  dstZone: string;
  dstIp: string[];
  /** 目的 IP 对象名 -> 对象内 IP 列表（用于 hover 展开对象明细） */
  dstIpObjectIps?: Record<string, string[]>;
  service: string[];
  /** 服务对象名 -> 协议端口列表（如 ['TCP_443', 'TCP_255']，用于 hover 展开对象明细） */
  serviceObjectDetails?: Record<string, string[]>;
  snatRules?: NatRule[];
  dnatRules?: NatRule[];
  /** DNAT 匹配方式（设备添加时配置：先策略后dnat / 先dnat后策略），用于命中统计 NAT 口径 */
  dnatMatchMode?: '先策略后dnat' | '先dnat后策略';
  snatSourceIps?: string[];
  dnatDest?: string;
  lines: string[];
  /** 策略组标签（从配置读取） */
  policyGroupTitle?: string;
  /** 档案：业务员系统｜用途｜申请人｜负责人｜工单号｜执行人/日期，空则计入档案缺失 */
  archive?: string;
  remark: string;
  remarkFlags?: {
    empty?: boolean;
    missingOwner?: boolean;
    missingPurpose?: boolean;
  };
  hitCount: number;
  /** 首次命中时间（策略明细弹窗展示） */
  hitFirstTime?: string;
  hitLastTime: string;
  /** 策略命中率（百分比） */
  hitPolicyRate?: number;
  /** 源命中率（百分比） */
  hitSrcRate?: number;
  /** 目的命中率（百分比） */
  hitDstRate?: number;
  /** 服务命中率（百分比） */
  hitSvcRate?: number;
  tags: string[];
  lifecycleFlags: string[];
  qualityFlags: string[];
  riskFlags?: string[];
  containsAny: boolean;
  score?: number;
  scoreLevel?: SecurityPolicyScoreLevelKey;
  scoreLevelLabel?: string;
  scoreMatchedTypes?: SecurityPolicyScoreTypeKey[];
  scoreReportItems?: SecurityPolicyScoreReportItem[];
  /** 时间对象名称（如 "work time"） */
  timeObjectName?: string;
  /** 时间对象源数据（hover 展示，如 "w:[Mon,Tue,Wed,Thu,Fri] t:[08:00:00-18:00:00]"） */
  timeObjectSource?: string;
  /** 关联应用名称列表 */
  appNames?: string[];
  /** 关联域名列表 */
  domainNames?: string[];
  /** 日志是否启用 */
  logEnabled?: boolean;
  /** 启用的日志类型列表（如：策略拒绝,会话开始,会话结束,启用,命中日志,会话日志,流量日志） */
  logTypes?: string[];
}

/** 标签统计（生命周期 / 质量 / 风险与合规 / 业务） */
export interface TagStats {
  lifecycle: Record<string, number>;
  quality: Record<string, number>;
  risk: Record<string, number>;
  business: Record<string, number>;
}

/** 策略搜索响应 */
export interface PolicySearchResult {
  items: PolicyRow[];
  total: number;
  tagStats: TagStats;
}

/** 常用检索项 */
export interface CommonSearchItem {
  id: string;
  label: string;
  params: Partial<SearchParams>;
  createdAt: number;
}

// ====== 命中分析数据类型 ======

/** 命中趋势数据点 */
export interface HitTrendPoint {
  date: string;
  count: number;
  /** 策略命中率（百分比） */
  policyRate: number;
  /** 源IP命中率（百分比） */
  srcRate: number;
  /** 目的IP命中率（百分比） */
  dstRate: number;
  /** 目的端口命中率（百分比） */
  portRate: number;
  /** 服务命中率（百分比） */
  svcRate: number;
}

/** IP/端口命中统计项 */
export interface HitStatItem {
  name: string;
  hitCount: number;
  lastHitTime: string;
  /** 转换后源IP（源IP排行 SNAT） */
  snatIp?: string;
  /** 转换后目的IP（目的IP排行 DNAT） */
  dnatIp?: string;
  /** 转换后目的端口（目的端口排行） */
  transformedPort?: string;
}

/** 服务命中统计项 */
export interface HitServiceItem {
  destIp: string;
  port: string;
  protocol: string;
  hitCount: number;
  lastHitTime: string;
}

/** 策略访问记录 */
export interface PolicyAccessRecord {
  srcIp: string;
  natSrcIp: string;
  dstIp: string;
  transformDest: string;
  dstPort: string;
  protocol: string;
  firstTime: string;
  lastTime: string;
  count: number;
  firstLink: string;
}

/** 命中分析完整数据 */
export interface HitAnalysisData {
  /** 命中趋势 */
  trend: HitTrendPoint[];
  /** 策略访问记录 */
  accessList: PolicyAccessRecord[];
  /** 源IP命中统计 */
  srcIpHits: HitStatItem[];
  /** 目的IP命中统计 */
  dstIpHits: HitStatItem[];
  /** 目的端口命中统计 */
  dstPortHits: HitStatItem[];
  /** 服务命中统计 */
  serviceHits: HitServiceItem[];
}
