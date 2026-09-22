/**
 * 策略分析-配置概览 — 类型定义
 */

import type { DeviceType } from './security-policy';
import type { ComplianceResult } from './device-overview';

/** 评分等级（4 档） */
export type ConfigScoreLevel = 'excellent' | 'good' | 'fair' | 'poor';

/** 对象类别 key */
export type ConfigObjectKey =
  | 'zone'
  | 'interface'
  | 'route'
  | 'nat'
  | 'addressObject'
  | 'serviceObject'
  | 'timeObject'
  | 'appObject';

/** 策略类别 key */
export type ConfigPolicyKey = 'securityPolicy' | 'acl' | 'pool' | 'vs';

/** 设备配置页各 Tab 的条目计数（key 为 Tab key，如 address-group / service-group） */
export type ConfigTabCounts = Record<string, number>;

/** 评分扣分项 key */
export type ConfigScoreDeductKey =
  | 'emptyObject'
  | 'unreferencedObject'
  | 'expiredTimeObject'
  | 'parseFail'
  | 'backupDisabled'
  | 'complianceAbnormal'
  | 'optimizePolicy'
  | 'zombiePolicy';

/** 扣分项（布尔/计数型，有单类上限） */
export interface ConfigDeductItem {
  enabled: boolean;
  /** 单次扣分（空对象等计数型为"每个"扣分） */
  deduct: number;
  /** 单类上限 */
  cap: number;
}

/** 占比分档扣分（待优化/僵尸策略，仅防火墙） */
export interface ConfigRatioDeduct {
  /** <10% */
  low: number;
  /** 10%~30% */
  mid: number;
  /** ≥30% */
  high: number;
}

/** 评分设置 */
export interface ConfigScoreSettings {
  emptyObject: ConfigDeductItem;
  unreferencedObject: ConfigDeductItem;
  parseFail: ConfigDeductItem;
  backupDisabled: ConfigDeductItem;
  expiredTimeObject: ConfigDeductItem;
  complianceAbnormal: ConfigDeductItem;
  optimizePolicy: ConfigRatioDeduct;
  zombiePolicy: ConfigRatioDeduct;
  /** 等级阈值：优秀/良好/一般（低于一般即为较差） */
  thresholds: { excellent: number; good: number; fair: number };
}

/** 评分输入（原始健康度指标） */
export interface ConfigScoreInput {
  emptyObjects: number;
  unreferencedObjects: number;
  expiredTimeObjects: number;
  /** 解析失败（尝试解析但失败） */
  parseFailed: boolean;
  backupEnabled: boolean;
  /** 最近合规分析结果（仅防火墙有值） */
  complianceStatus?: ComplianceResult;
  /** 待优化策略占比 0~1（仅防火墙） */
  optimizePolicyRatio: number;
  /** 僵尸策略占比 0~1（仅防火墙） */
  zombiePolicyRatio: number;
}

/** 评分结果 */
export interface ConfigScoreResult {
  /** 得分，null 表示不参与评分（其它类型设备） */
  score: number | null;
  level: ConfigScoreLevel | null;
  breakdown: Record<ConfigScoreDeductKey, number>;
}

/** 对象状态分布（已引用/空/未引用，时间对象额外含已过期/未过期） */
export interface ObjectStatusDistribution {
  total: number;
  referenced: number;
  empty: number;
  unreferenced: number;
  /** 时间对象额外 */
  expired?: number;
  unexpired?: number;
}

/** 安全策略状态（仅防火墙） */
export interface SecurityPolicyStatus {
  total: number;
  /** 待优化数 */
  optimize: number;
  /** 周期未命中数（僵尸策略） */
  noHit: number;
}

/** 设备配置概览卡片数据 */
export interface DeviceConfigOverview {
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  deviceType: DeviceType;
  brand: string;
  model: string;
  groupId: string;
  groupName: string;
  /** 主备角色（所有设备类型均有） */
  deviceRole?: 'master' | 'standby';
  /** 配置获取方式（config-import 为配置导入，不支持重新采集） */
  fetchMode?: string;
  fetchModeLabel?: string;
  /** 8 类对象计数（无能力者为 0） */
  objects: Record<ConfigObjectKey, number>;
  /** 4 类策略计数（无能力者为 0） */
  policies: Record<ConfigPolicyKey, number>;
  /** 设备配置页各 Tab 的条目计数（覆盖该设备类型全部 Tab） */
  tabCounts: ConfigTabCounts;
  /** 对象状态分布（仅支持的类别有值） */
  objectStatus: {
    addressObject: ObjectStatusDistribution;
    serviceObject: ObjectStatusDistribution;
    timeObject?: ObjectStatusDistribution;
    appObject?: ObjectStatusDistribution;
  };
  /** 安全策略状态（仅防火墙） */
  securityPolicyStatus?: SecurityPolicyStatus;
  /** 是否存在异常（空对象/未引用/过期/解析失败/合规违规异常） */
  abnormal: boolean;
  /** 最近采集时间（失败时为 '—'） */
  lastCollectTime: string;
  /** 采集失败原因 */
  collectFailReason?: string;
  /** 最近解析时间（失败时为 '—'） */
  lastParseTime: string;
  /** 解析失败原因 */
  parseFailReason?: string;
  /** 最新配置文件大小（采集成功后才有值） */
  configSize: string;
  /** 最新配置文件行数（采集成功后才有值） */
  configLines: string;
  /** 原始配置文件内容（最新版，用于下载/预览） */
  rawConfig: string;
  /** 上一次配置文件内容（用于对比） */
  previousConfig: string;
  backupEnabled: boolean;
  backupCount: number;
  /** 是否启用合规分析（仅防火墙） */
  complianceEnabled?: boolean;
  /** 最近合规分析结果（仅防火墙） */
  complianceStatus?: ComplianceResult;
  /** 最近合规分析时间 */
  complianceAnalyzeTime?: string;
  scoreInput: ConfigScoreInput;
  scoreResult: ConfigScoreResult;
}
