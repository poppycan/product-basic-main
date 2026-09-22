/**
 * 设备配置页 — 类型定义
 */

import type { DeviceType } from '@/types/security-policy';

/** 设备类型（与安全策略枚举保持一致） */
export type DeviceConfigDeviceType = DeviceType;

/** 标签语义色（对齐 Element Plus tag type） */
export type DeviceConfigTagType = 'primary' | 'success' | 'warning' | 'info' | 'danger';

/** 设备配置页左侧设备树内的设备（含所属分组信息） */
export interface DeviceConfigDevice {
  id: string;
  name: string;
  ip: string;
  deviceType: DeviceConfigDeviceType;
  brand: string;
  model: string;
  groupId: string;
  groupName: string;
}

/** 最后解析结果明细项（区域 / IP地址 / 路由 / NAT策略 / 时间对象 / 服务 / 安全策略） */
export interface DeviceConfigParseItem {
  key: string;
  value: string;
}

/** 顶部设备配置摘要 */
export interface DeviceConfigSummary {
  deviceId: string;
  configSize: string;
  configLines: string;
  parseTime: string;
  saveTime: string;
  parseSuccess: boolean;
  /** 解析失败原因（parseSuccess = false 时回显） */
  failReason?: string;
  lastCollectTime: string;
  lastParseTime: string;
  parseItems: DeviceConfigParseItem[];
}

/** 配置 Tab 通用行（宽松结构，由列配置驱动渲染） */
export interface DeviceConfigRow {
  id: string;
  deviceId: string;
  /** 对象/策略/接口名称（所有 Tab 行均包含） */
  name: string;
  /** 更新时间（所有 Tab 行均包含） */
  updatedAt: string;
  [key: string]: unknown;
}

/** 单元格渲染方式 */
export type DeviceConfigCellKind = 'text' | 'tag' | 'status';

/** 列配置（数据驱动渲染） */
export interface DeviceConfigColumn {
  key: string;
  label: string;
  width?: number;
  minWidth?: number;
  kind?: DeviceConfigCellKind;
  /** tag 单元格：语义色 */
  tagTypeFn?: (row: DeviceConfigRow) => DeviceConfigTagType;
  /** tag 单元格：显示文案（缺省取 row[key]） */
  tagTextFn?: (row: DeviceConfigRow) => string;
  /** status 单元格：状态点颜色（缺省绿色） */
  statusColorFn?: (row: DeviceConfigRow) => string;
}

/** 对象类 Tab 统计过滤键 */
export type ObjectStatKey = 'expired' | 'unexpired' | 'empty' | 'unreferenced' | 'referenced';

/** 对象类 Tab 统计过滤标签定义 */
export interface ObjectStatFilter {
  key: ObjectStatKey;
  label: string;
  type: DeviceConfigTagType;
}

/** 对象类行（地址/服务/时间/应用对象），含统计过滤所需字段 */
export interface ObjectRow extends DeviceConfigRow {
  refCount: number;
  /** 空对象（组内无成员 / 内容为空） */
  isEmpty?: boolean;
  /** 已过期（仅时间对象使用） */
  expired?: boolean;
}
