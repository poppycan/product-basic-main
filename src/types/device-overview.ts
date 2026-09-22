/**
 * 网络设备概览页面 - 类型定义
 */

/** 设备位置 */
export type DeviceLocation = 'internet-boundary' | 'intranet-edge' | 'intranet-inner';

/** 采集状态 */
export type CollectionStatus = 'normal' | 'abnormal' | 'stopped';

/** 在线状态 */
export type OnlineStatus = 'online' | 'offline';

/** 告警类型过滤（设备概览筛选用） */
export type AlarmTypeFilter =
  | 'cpu'
  | 'memory'
  | 'temperature'
  | 'fan'
  | 'power'
  | 'disk'
  | 'interface';

/** 更新时间过滤 */
export type UpdateTimeFilter = '' | 'over7days' | 'within7days';

/** 功能模块状态（绿/红） */
export type FeatureStatus = 'normal' | 'abnormal';

/** 合规分析结果 */
export type ComplianceResult = 'compliant' | 'violation' | 'abnormal' | 'unanalyzed';

/** 命中等级 */
export type HitLevel = 'high' | 'medium' | 'low' | 'zero';

/** 评分等级 */
export type ScoreLevel = 'excellent' | 'good' | 'fair' | 'poor';

/** 评分维度键 */
export type ScoreDimensionKey =
  | 'collection'
  | 'alarm'
  | 'configHealth'
  | 'hardware';

/** 评分维度定义 */
export interface ScoreDimension {
  key: ScoreDimensionKey;
  label: string;
  weight: number;
  score: number;
  level: ScoreLevel;
}

/** 评分设置 — 4 维权重 + 等级区间（子规则系统内置） */
export interface ScoreSettings {
  weights: {
    collection: number;
    alarm: number;
    configHealth: number;
    hardware: number;
  };
  /** 等级区间边界值 */
  levels: {
    poorFair: number;
    fairGood: number;
    goodExcellent: number;
  };
}

/** 评分维度得分明细 */
export interface ScoreBreakdown {
  collection: number;
  alarm: number;
  configHealth: number;
  hardware: number;
}

/** 对象问题明细 */
export interface ObjectProblemDetail {
  emptyObjects: number;
  unreferencedObjects: number;
  expiredObjects: number;
  duplicateObjects: number;
}

/** 按设备类型的策略详情 */
export interface PolicyDetail {
  // 防火墙
  securityPolicyTotal?: number;
  securityPolicyProblem?: number;
  // 路由交换
  aclPolicyTotal?: number;
  aclPolicyProblem?: number;
  // 负载均衡
  vsPolicyTotal?: number;
  vsPolicyProblem?: number;
  poolPolicyTotal?: number;
  poolPolicyProblem?: number;
  // 其他
  otherPolicyCount?: number;
}

/** CPU 实例信息 */
export interface CpuInfo {
  name: string;
  usage: number;
  temperature: number;
  usageTrend: number[];
  tempTrend: number[];
}

/** 内存模块信息 */
export interface MemoryInfo {
  name: string;
  usage: number;
  total: string;
  usageTrend: number[];
}

/** 磁盘信息 */
export interface DiskInfo {
  name: string;
  usage: number;
  total: string;
  used: string;
  remaining: string;
}

/** 设备概览数据 */
export interface DeviceOverview {
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  deviceType: 'firewall' | 'router-switch' | 'load-balance' | 'other';
  deviceRole?: 'master' | 'standby';
  groupId: string;
  groupName: string;
  location?: DeviceLocation;
  enabled: boolean;

  // 采集分析状态
  collectionStatus: CollectionStatus;
  onlineStatus: OnlineStatus;
  fetchMode?: string;
  lastConfigUpdatedAt?: string;
  /** 选中时间段内最后一次采集是否成功（用于判定卡片展示态） */
  lastCollectionSuccess?: boolean;
  /** 选中时间段内最后一次采集时间 */
  lastCollectionTime?: string;
  /** 采集失败原因（最后一次采集失败时） */
  collectionFailReason?: string;
  /** 设备是否从未采集过数据 */
  neverCollected?: boolean;
  analysisEnabled: boolean;
  complianceEnabled: boolean;
  backupEnabled: boolean;
  performanceEnabled: boolean;
  hitAnalysisEnabled: boolean;
  pathAnalysisEnabled: boolean;
  lastFetchAt?: string;

  // 功能模块详细状态（用于红绿点显示）
  policyAnalysisStatus: FeatureStatus;
  complianceStatus: ComplianceResult;
  backupStatus: FeatureStatus;
  backupCount: number;
  backupLatestAt?: string;

  // 合规统计数据
  compliancePassCount: number;
  complianceFailCount: number;
  complianceLatestAt?: string;

  // 策略概况
  policyTotal: number;
  policyProblemCount: number;
  policyAbnormalCount: number;
  policyDetail: PolicyDetail;

  // 对象概况
  objectTotal: number;
  objectReferenced: number;
  objectProblemDetail: ObjectProblemDetail;
  objectProblemCount: number;

  // 命中概况
  hitRate: number;
  hitLevel: HitLevel;
  noHitPolicyCount: number;
  lowHitPolicyCount: number;
  /** 各等级命中策略数（仅防火墙有效） */
  hitCountHigh: number;
  hitCountMedium: number;
  hitCountLow: number;
  hitCountZero: number;

  // 路由概况
  interfaceCount: number;
  routeCount: number;
  directConnectionCount: number;
  indirectConnectionCount: number;

  // 命中趋势（最近7天，仅 hitAnalysisEnabled=true 时有数据）
  hitWeeklyTrend: number[];
  avgDailyHits: number;

  // 告警趋势（最近7天）
  alarmWeeklyTrend: number[];
  alarmWeeklyTotal: number;
  alarmPendingCount: number;
  alarmLevelBreakdown: {
    high: number;
    medium: number;
    low: number;
  };

  // 硬件状态明细（6 项）
  hardwareStatus: {
    cpuNormal: boolean;
    memoryNormal: boolean;
    temperatureNormal: boolean;
    fanNormal: boolean;
    powerNormal: boolean;
    diskNormal: boolean;
  };
  hardwareAbnormalCount: number;

  // 硬件实时指标（卡片核心展示 — 聚合值 + 多实例数组）
  /** CPU 多实例列表 */
  cpus: CpuInfo[];
  /** 内存模块列表 */
  memoryModules: MemoryInfo[];
  /** 磁盘列表 */
  disks: DiskInfo[];
  /** CPU 最高使用率（聚合，卡片用） */
  cpuUsage: number;
  /** 内存最高使用率（聚合，卡片用） */
  memoryUsage: number;
  /** 磁盘最高使用率（聚合，卡片用） */
  diskUsage: number;
  /** CPU 使用率趋势（聚合或第一个实例） */
  cpuUsageTrend: number[];
  /** 内存使用率趋势（聚合或第一个实例） */
  memoryUsageTrend: number[];
  /** 磁盘使用率趋势 */
  diskUsageTrend: number[];
  /** CPU 最高温度（聚合，卡片用） */
  temperature: number;
  fanStatus: 'normal' | 'abnormal';
  interfaceUpCount: number;
  interfaceDownCount: number;

  // 综合评分（保留数据结构兼容，页面不展示）
  overallScore: number;
  scoreLevel: ScoreLevel;
  scoreBreakdown: ScoreBreakdown;
}

/** 全局概览聚合 */
export interface GlobalOverview {
  totalDevices: number;
  overallScore: number;
  scoreLevel: ScoreLevel;
  summary: {
    collectionNormal: number;
    analysisEnabled: number;
    totalPolicies: number;
    totalProblems: number;
    totalObjects: number;
    avgHitRate: number;
    totalRoutes: number;
    alarmWeeklyTotal: number;
    alarmPendingTotal: number;
  };
  dimensionAverages: ScoreBreakdown;
}

/** 时间范围预设枚举：近5分钟 / 近1小时 / 近2小时 / 近3小时 / 近6小时 / 自定义 */
export type TimePreset = '5m' | '1h' | '2h' | '3h' | '6h' | 'custom';

/** 过滤状态 */
export interface FilterState {
  groupId: string | null;
  deviceTypes: DeviceOverview['deviceType'][];
  status: '' | 'enabled' | 'disabled';
  location: DeviceLocation[];
  collectionStatus: '' | CollectionStatus;
  scoreLevel: ScoreLevel[];
  alarmStatus: '' | 'device-abnormal' | 'device-normal';
  onlineStatus: '' | OnlineStatus;
  hardwareAbnormal: '' | 'none' | 'one' | 'multiple';
  keyword: string;
  deviceIp: string;
  viewMode: 'card' | 'icon';
  alarmTypes: AlarmTypeFilter[];
  updateTime: UpdateTimeFilter;
  /** 时间范围过滤 [开始, 结束]，ISO datetime string */
  timeRange?: [string, string] | null;
  /** 时间范围预设 */
  timePreset?: TimePreset;
}

/** 视图模式 */
export type ViewMode = 'card' | 'icon';

/** 设备硬件信息（明细弹窗用） */
export interface DeviceHardwareInfo {
  cpuUsage: number;
  memoryUsage: number;
  temperature: number;
  fanStatus: 'normal' | 'abnormal';
  powerStatus: 'normal' | 'abnormal';
  diskUsage: number;
}

/** 设备配置信息（明细弹窗用） */
export interface DeviceConfigInfo {
  configCount: number;
  configSize: string;
  configLines: number;
  parseTime: number;
  saveTime: number;
  lastFetchTime: string;
  lastParseTime: string;
  policyCount: number;
  policyOptimizeCount: number;
  objectCount: number;
  objectOptimizeCount: number;
  routeCount: number;
}

/** 位置元信息 */
export const LOCATION_META: Record<DeviceLocation, {
  label: string;
  icon: string;
}> = {
  'internet-boundary': { label: '互联网边界', icon: '🌐' },
  'intranet-edge': { label: '内网外侧', icon: '🏢' },
  'intranet-inner': { label: '内网内侧', icon: '🏠' },
};

/** 设备类型中文名 */
export const DEVICE_TYPE_LABEL: Record<DeviceOverview['deviceType'], string> = {
  firewall: '防火墙',
  'router-switch': '路由交换',
  'load-balance': '负载均衡',
  other: '其它',
};

/** 评分等级中文名 */
export const SCORE_LEVEL_LABEL: Record<ScoreLevel, string> = {
  excellent: '优秀',
  good: '良好',
  fair: '一般',
  poor: '较差',
};

/** 评分等级对应的 Tag 类型 */
export const SCORE_LEVEL_TAG_TYPE: Record<ScoreLevel, 'success' | 'primary' | 'warning' | 'danger'> = {
  excellent: 'success',
  good: 'primary',
  fair: 'warning',
  poor: 'danger',
};

/** 采集状态中文名 */
export const COLLECTION_STATUS_LABEL: Record<CollectionStatus, string> = {
  normal: '采集成功',
  abnormal: '采集失败',
  stopped: '采集停用',
};

/** 在线状态中文名 */
export const ONLINE_STATUS_LABEL: Record<OnlineStatus, string> = {
  online: '在线',
  offline: '离线',
};

/** 命中等级中文名 */
export const HIT_LEVEL_LABEL: Record<HitLevel, string> = {
  high: '高命中',
  medium: '中命中',
  low: '低命中',
  zero: '0命中',
};

/** 告警类型中文名 */
export const ALARM_TYPE_LABEL: Record<AlarmTypeFilter, string> = {
  cpu: 'CPU',
  memory: '内存',
  temperature: '温度',
  fan: '风扇',
  power: '电源',
  disk: '磁盘',
  interface: '接口状态',
};

/** 更新时间过滤中文名 */
export const UPDATE_TIME_LABEL: Record<'over7days' | 'within7days', string> = {
  over7days: '超7天未更新',
  within7days: '7天内更新',
};
