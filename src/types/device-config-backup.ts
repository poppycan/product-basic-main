/**
 * 设备配置备份 / 备份管理 — 类型定义
 */

/** 采集来源类型 */
export type CollectSource = 'auto' | 'manual';

/** 配置变更类型 */
export type ChangeType = 'new' | 'edit' | 'delete';

/** 巡检对象 */
export type InspectObject = 'policy' | 'policy-object' | 'route';

/** 采集记录 */
export interface CollectLog {
  id: string;
  deviceId: string;
  deviceName: string;
  collectTime: string;
  source: CollectSource;
  status: 'success' | 'failed';
  fileSize: string;
  hasChanged: boolean;
  rawConfig?: string;
}

/** 配置变更明细 */
export interface ConfigChangeItem {
  id: string;
  deviceId: string;
  objectType: InspectObject;
  changeType: ChangeType;
  name: string;
  changeTime: string;
  beforeContent?: string;
  afterContent?: string;
}

/** 设备备份状态行 */
export interface DeviceBackupRow {
  deviceId: string;
  deviceName: string;
  ip: string;
  /** 设备类型，用于渲染 logo */
  deviceType: 'firewall' | 'router-switch' | 'load-balance' | 'other';
  /** 配置获取方式 */
  fetchMethod: string;
  /** 最后一次采集状态 */
  collectStatus: 'success' | 'failed' | 'none';
  /** 采集失败原因 */
  collectFailReason?: string;
  /** 最近采集时间（格式：月日时分） */
  lastCollectTime: string;
  /** 采集周期 */
  collectCycle: string;
  /** 最近 7 天内是否有采集（即使配置无变化） */
  recentCollected: boolean;
  /** 配置文件数量 */
  configFileCount: number;
  /** 最近配置更新时间（格式：月日时分） */
  lastConfigUpdateTime: string;
  /** 本次采集是否有配置变化 */
  hasConfigChanged: boolean;
  /** 配置是否可以解析（不可解析时策略/对象/路由全部为空） */
  canParse?: boolean;
  /** 策略变更统计 */
  policyChanges: { new: number; edit: number; delete: number };
  /** 策略对象变更统计 */
  objectChanges: { new: number; edit: number; delete: number };
  /** 路由变更统计 */
  routeChanges: { new: number; edit: number; delete: number };
}

/** 执行记录 */
export interface ExecutionLog {
  id: string;
  deviceId: string;
  deviceName: string;
  status: 'success' | 'failed';
  time: string;
  message?: string;
  /** 是否有配置变化（用于显示操作 icon） */
  hasConfigChanged?: boolean;
  /** 采集失败原因 */
  collectFailReason?: string;
}

/** 统计卡片数据 */
export interface BackupStats {
  totalDevices: number;
  successCount: number;
  failedCount: number;
  overWeekCount: number;
}
