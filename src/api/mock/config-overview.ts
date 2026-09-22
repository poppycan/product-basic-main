/**
 * 策略分析-配置概览 — Mock 数据与评分计算
 *
 * 数据来源：
 * - 设备清单与对象/策略计数：复用设备配置页 mock（mockDeviceConfigSummaries 的 parseItems + mockInterfaceRows 补齐接口）
 * - 备份/合规/待优化/僵尸：本文件补充（设备配置页 mock 未覆盖）
 */
import {
  mockAclRows,
  mockAddressGroupRows,
  mockAddressObjectRows,
  mockAppGroupRows,
  mockAppObjectRows,
  mockDeviceConfigDevices,
  mockDeviceConfigSummaries,
  mockInterfaceRows,
  mockMemberRows,
  mockNatAddressObjectRows,
  mockNatRows,
  mockNetworkConfigRows,
  mockPolicyRouteRows,
  mockPoolRows,
  mockRouteRows,
  mockSecurityPolicyRows,
  mockServiceGroupRows,
  mockServiceObjectRows,
  mockTimeObjectRows,
  mockVlanRows,
  mockVsRows,
  mockVsysRows,
  mockZoneRows,
} from './device-config';
import type { DeviceType } from '@/types/security-policy';
import type { ComplianceResult } from '@/types/device-overview';
import type {
  ConfigObjectKey,
  ConfigPolicyKey,
  ConfigRatioDeduct,
  ConfigScoreDeductKey,
  ConfigScoreInput,
  ConfigScoreLevel,
  ConfigScoreResult,
  ConfigScoreSettings,
  ConfigTabCounts,
  DeviceConfigOverview,
  ObjectStatusDistribution,
  SecurityPolicyStatus,
} from '@/types/config-overview';

/* ==================== 默认评分设置 ==================== */

export function getDefaultConfigScoreSettings(): ConfigScoreSettings {
  return {
    emptyObject: { enabled: true, deduct: 5, cap: 20 },
    unreferencedObject: { enabled: true, deduct: 2, cap: 15 },
    parseFail: { enabled: true, deduct: 10, cap: 30 },
    backupDisabled: { enabled: true, deduct: 10, cap: 10 },
    expiredTimeObject: { enabled: true, deduct: 3, cap: 10 },
    complianceAbnormal: { enabled: true, deduct: 8, cap: 8 },
    optimizePolicy: { low: 0, mid: 15, high: 30 },
    zombiePolicy: { low: 0, mid: 10, high: 20 },
    thresholds: { excellent: 90, good: 75, fair: 60 },
  };
}

/* ==================== 评分计算 ==================== */

function ratioDeduct(ratio: number, rd: ConfigRatioDeduct): number {
  if (ratio >= 0.3) return rd.high;
  if (ratio >= 0.1) return rd.mid;
  return rd.low;
}

function scoreLevelOf(score: number, thresholds: ConfigScoreSettings['thresholds']): ConfigScoreLevel {
  if (score >= thresholds.excellent) return 'excellent';
  if (score >= thresholds.good) return 'good';
  if (score >= thresholds.fair) return 'fair';
  return 'poor';
}

export function computeConfigScore(
  input: ConfigScoreInput,
  settings: ConfigScoreSettings,
  deviceType: DeviceType,
): ConfigScoreResult {
  const breakdown: Record<ConfigScoreDeductKey, number> = {
    emptyObject: 0,
    unreferencedObject: 0,
    expiredTimeObject: 0,
    parseFail: 0,
    backupDisabled: 0,
    complianceAbnormal: 0,
    optimizePolicy: 0,
    zombiePolicy: 0,
  };

  if (deviceType === 'other') {
    return { score: null, level: null, breakdown };
  }

  // 通用基础项
  if (settings.emptyObject.enabled) {
    breakdown.emptyObject = Math.min(input.emptyObjects * settings.emptyObject.deduct, settings.emptyObject.cap);
  }
  if (settings.unreferencedObject.enabled) {
    breakdown.unreferencedObject = Math.min(
      input.unreferencedObjects * settings.unreferencedObject.deduct,
      settings.unreferencedObject.cap,
    );
  }
  if (settings.parseFail.enabled && input.parseFailed) {
    breakdown.parseFail = settings.parseFail.deduct;
  }
  if (settings.backupDisabled.enabled && !input.backupEnabled) {
    breakdown.backupDisabled = settings.backupDisabled.deduct;
  }

  // 防火墙专属项
  const isFirewall = deviceType === 'firewall';
  if (isFirewall) {
    if (settings.expiredTimeObject.enabled) {
      breakdown.expiredTimeObject = Math.min(
        input.expiredTimeObjects * settings.expiredTimeObject.deduct,
        settings.expiredTimeObject.cap,
      );
    }
    const complianceBad = input.complianceStatus === 'violation' || input.complianceStatus === 'abnormal';
    if (settings.complianceAbnormal.enabled && complianceBad) {
      breakdown.complianceAbnormal = settings.complianceAbnormal.deduct;
    }
    breakdown.optimizePolicy = ratioDeduct(input.optimizePolicyRatio, settings.optimizePolicy);
    breakdown.zombiePolicy = ratioDeduct(input.zombiePolicyRatio, settings.zombiePolicy);
  }

  const totalDeduct = Object.values(breakdown).reduce((s, v) => s + v, 0);
  const score = Math.max(0, 100 - totalDeduct);
  return { score, level: scoreLevelOf(score, settings.thresholds), breakdown };
}

/* ==================== 聚合对象/策略计数 ==================== */

const EMPTY_OBJECTS: Record<ConfigObjectKey, number> = {
  zone: 0,
  interface: 0,
  route: 0,
  nat: 0,
  addressObject: 0,
  serviceObject: 0,
  timeObject: 0,
  appObject: 0,
};

const EMPTY_POLICIES: Record<ConfigPolicyKey, number> = {
  securityPolicy: 0,
  acl: 0,
  pool: 0,
  vs: 0,
};

/** parseItems 中文 key → 对象/策略 key 映射 */
const PARSE_KEY_MAP: Record<string, ConfigObjectKey | ConfigPolicyKey> = {
  区域: 'zone',
  路由: 'route',
  NAT: 'nat',
  IP对象: 'addressObject',
  服务对象: 'serviceObject',
  时间对象: 'timeObject',
  应用对象: 'appObject',
  安全策略: 'securityPolicy',
  ACL: 'acl',
  VS: 'vs',
  Pool: 'pool',
};

function aggregateCounts(deviceId: string): {
  objects: Record<ConfigObjectKey, number>;
  policies: Record<ConfigPolicyKey, number>;
} {
  const objects: Record<ConfigObjectKey, number> = { ...EMPTY_OBJECTS };
  const policies: Record<ConfigPolicyKey, number> = { ...EMPTY_POLICIES };

  const summary = mockDeviceConfigSummaries[deviceId];
  if (summary) {
    for (const item of summary.parseItems) {
      const key = PARSE_KEY_MAP[item.key];
      if (!key) continue;
      const value = Number(item.value);
      if (Number.isNaN(value)) continue;
      if (key === 'securityPolicy' || key === 'acl' || key === 'pool' || key === 'vs') {
        policies[key] = value;
      } else {
        objects[key] = value;
      }
    }
  }

  // 补齐「接口」计数（摘要缺失，从接口行聚合）
  objects.interface = (mockInterfaceRows[deviceId] ?? []).length;

  return { objects, policies };
}

function countRows<T>(map: Record<string, T[]>, deviceId: string): number {
  return (map[deviceId] ?? []).length;
}

/** 聚合设备配置页各 Tab 的条目计数（覆盖该设备类型全部 Tab） */
function aggregateTabCounts(deviceId: string, deviceType: DeviceType): ConfigTabCounts {
  const counts: ConfigTabCounts = {};
  const put = (key: string, n: number) => {
    counts[key] = n;
  };
  if (deviceType === 'firewall') {
    put('zone', countRows(mockZoneRows, deviceId));
    put('interface', countRows(mockInterfaceRows, deviceId));
    put('route', countRows(mockRouteRows, deviceId));
    put('vsys', countRows(mockVsysRows, deviceId));
    put('security-policy', countRows(mockSecurityPolicyRows, deviceId));
    put('acl', countRows(mockAclRows, deviceId));
    put('nat', countRows(mockNatRows, deviceId));
    put('policy-route', countRows(mockPolicyRouteRows, deviceId));
    put('network-config', countRows(mockNetworkConfigRows, deviceId));
    put('address-object', countRows(mockAddressObjectRows, deviceId));
    put('address-group', countRows(mockAddressGroupRows, deviceId));
    put('nat-address-object', countRows(mockNatAddressObjectRows, deviceId));
    put('service-object', countRows(mockServiceObjectRows, deviceId));
    put('service-group', countRows(mockServiceGroupRows, deviceId));
    put('app-object', countRows(mockAppObjectRows, deviceId));
    put('app-group', countRows(mockAppGroupRows, deviceId));
    put('time-object', countRows(mockTimeObjectRows, deviceId));
    put('vlan', countRows(mockVlanRows, deviceId));
  } else if (deviceType === 'router-switch') {
    put('interface', countRows(mockInterfaceRows, deviceId));
    put('route', countRows(mockRouteRows, deviceId));
    put('acl', countRows(mockAclRows, deviceId));
    put('nat', countRows(mockNatRows, deviceId));
    put('policy-route', countRows(mockPolicyRouteRows, deviceId));
    put('network-config', countRows(mockNetworkConfigRows, deviceId));
    put('address-object', countRows(mockAddressObjectRows, deviceId));
    put('address-group', countRows(mockAddressGroupRows, deviceId));
    put('nat-address-object', countRows(mockNatAddressObjectRows, deviceId));
    put('service-object', countRows(mockServiceObjectRows, deviceId));
    put('service-group', countRows(mockServiceGroupRows, deviceId));
    put('vlan', countRows(mockVlanRows, deviceId));
  } else if (deviceType === 'load-balancer') {
    put('interface', countRows(mockInterfaceRows, deviceId));
    put('nat', countRows(mockNatRows, deviceId));
    put('vs', countRows(mockVsRows, deviceId));
    put('pool', countRows(mockPoolRows, deviceId));
    put('member', countRows(mockMemberRows, deviceId));
    put('network-config', countRows(mockNetworkConfigRows, deviceId));
    put('address-object', countRows(mockAddressObjectRows, deviceId));
    put('service-object', countRows(mockServiceObjectRows, deviceId));
  }
  return counts;
}

/* ==================== 设备补充评分输入与保障字段 ==================== */

/** 配置获取方式（config-import 为配置导入，不支持重新采集） */
const DEVICE_FETCH_MODE: Record<string, { mode: string; label: string }> = {
  'fw-cfg-1': { mode: 'ssh', label: 'SSH 直连' },
  'fw-cfg-2': { mode: 'config-import', label: '配置导入' },
  'rs-cfg-1': { mode: 'ssh', label: 'SSH 直连' },
  'lb-cfg-1': { mode: 'api', label: 'API 获取' },
  'ot-cfg-1': { mode: 'ssh', label: 'SSH 直连' },
};

interface DeviceExtra {
  deviceRole: 'master' | 'standby';
  scoreInput: ConfigScoreInput;
  backupEnabled: boolean;
  backupCount: number;
  complianceEnabled?: boolean;
  complianceStatus?: ComplianceResult;
  complianceAnalyzeTime?: string;
  collectFailReason?: string;
  objectStatus: {
    addressObject: ObjectStatusDistribution;
    serviceObject: ObjectStatusDistribution;
    timeObject?: ObjectStatusDistribution;
    appObject?: ObjectStatusDistribution;
  };
  securityPolicyStatus?: SecurityPolicyStatus;
}

const DEVICE_EXTRA: Record<string, DeviceExtra> = {
  'fw-cfg-1': {
    deviceRole: 'master',
    scoreInput: {
      emptyObjects: 2,
      unreferencedObjects: 8,
      expiredTimeObjects: 1,
      parseFailed: false,
      backupEnabled: true,
      complianceStatus: 'violation',
      optimizePolicyRatio: 0.25,
      zombiePolicyRatio: 0.05,
    },
    backupEnabled: true,
    backupCount: 12,
    complianceEnabled: true,
    complianceStatus: 'violation',
    complianceAnalyzeTime: '2026-09-08 08:00',
    objectStatus: {
      addressObject: { total: 12, referenced: 9, empty: 1, unreferenced: 2 },
      serviceObject: { total: 26, referenced: 22, empty: 1, unreferenced: 3 },
      timeObject: { total: 4, referenced: 2, empty: 0, unreferenced: 2, expired: 1, unexpired: 3 },
      appObject: { total: 6, referenced: 5, empty: 0, unreferenced: 1 },
    },
    securityPolicyStatus: { total: 152, optimize: 38, noHit: 8 },
  },
  'fw-cfg-2': {
    deviceRole: 'standby',
    scoreInput: {
      emptyObjects: 0,
      unreferencedObjects: 5,
      expiredTimeObjects: 1,
      parseFailed: false,
      backupEnabled: false,
      complianceStatus: 'unanalyzed',
      optimizePolicyRatio: 0.08,
      zombiePolicyRatio: 0.12,
    },
    backupEnabled: false,
    backupCount: 0,
    complianceEnabled: false,
    complianceStatus: 'unanalyzed',
    collectFailReason: 'SSH 连接超时，请检查获取命令。',
    objectStatus: {
      addressObject: { total: 6, referenced: 5, empty: 0, unreferenced: 1 },
      serviceObject: { total: 14, referenced: 12, empty: 0, unreferenced: 2 },
      timeObject: { total: 2, referenced: 1, empty: 0, unreferenced: 1, expired: 1, unexpired: 1 },
      appObject: { total: 3, referenced: 2, empty: 0, unreferenced: 1 },
    },
    securityPolicyStatus: { total: 45, optimize: 4, noHit: 6 },
  },
  'rs-cfg-1': {
    deviceRole: 'master',
    scoreInput: {
      emptyObjects: 1,
      unreferencedObjects: 4,
      expiredTimeObjects: 0,
      parseFailed: false,
      backupEnabled: false,
      optimizePolicyRatio: 0,
      zombiePolicyRatio: 0,
    },
    backupEnabled: false,
    backupCount: 0,
    objectStatus: {
      addressObject: { total: 18, referenced: 15, empty: 1, unreferenced: 2 },
      serviceObject: { total: 9, referenced: 7, empty: 0, unreferenced: 2 },
    },
  },
  'lb-cfg-1': {
    deviceRole: 'standby',
    scoreInput: {
      emptyObjects: 0,
      unreferencedObjects: 0,
      expiredTimeObjects: 0,
      parseFailed: false,
      backupEnabled: true,
      optimizePolicyRatio: 0,
      zombiePolicyRatio: 0,
    },
    backupEnabled: true,
    backupCount: 8,
    objectStatus: {
      addressObject: { total: 10, referenced: 10, empty: 0, unreferenced: 0 },
      serviceObject: { total: 7, referenced: 7, empty: 0, unreferenced: 0 },
    },
  },
  'ot-cfg-1': {
    deviceRole: 'master',
    scoreInput: {
      emptyObjects: 0,
      unreferencedObjects: 0,
      expiredTimeObjects: 0,
      parseFailed: true,
      backupEnabled: false,
      optimizePolicyRatio: 0,
      zombiePolicyRatio: 0,
    },
    backupEnabled: false,
    backupCount: 0,
    objectStatus: {
      addressObject: { total: 0, referenced: 0, empty: 0, unreferenced: 0 },
      serviceObject: { total: 0, referenced: 0, empty: 0, unreferenced: 0 },
    },
  },
};

/* ==================== 构建设备卡片数据 ==================== */

function computeAbnormal(extra: DeviceExtra, parseFailed: boolean): boolean {
  const os = extra.objectStatus;
  const hasObjectAbnormal =
    os.addressObject.empty > 0 ||
    os.addressObject.unreferenced > 0 ||
    os.serviceObject.empty > 0 ||
    os.serviceObject.unreferenced > 0 ||
    (os.timeObject?.empty ?? 0) > 0 ||
    (os.timeObject?.unreferenced ?? 0) > 0 ||
    (os.timeObject?.expired ?? 0) > 0 ||
    (os.appObject?.empty ?? 0) > 0 ||
    (os.appObject?.unreferenced ?? 0) > 0;
  const complianceBad = extra.complianceStatus === 'violation' || extra.complianceStatus === 'abnormal';
  const collectFailed = extra.collectFailReason != null;
  return hasObjectAbnormal || parseFailed || collectFailed || complianceBad;
}

export function getConfigOverviewDevices(settings: ConfigScoreSettings = getDefaultConfigScoreSettings()): DeviceConfigOverview[] {
  return mockDeviceConfigDevices.map((d) => {
    const { objects, policies } = aggregateCounts(d.id);
    const summary = mockDeviceConfigSummaries[d.id];
    const extra: DeviceExtra = DEVICE_EXTRA[d.id] ?? {
      deviceRole: 'master',
      scoreInput: {
        emptyObjects: 0,
        unreferencedObjects: 0,
        expiredTimeObjects: 0,
        parseFailed: false,
        backupEnabled: false,
        optimizePolicyRatio: 0,
        zombiePolicyRatio: 0,
      },
      backupEnabled: false,
      backupCount: 0,
      objectStatus: {
        addressObject: { total: 0, referenced: 0, empty: 0, unreferenced: 0 },
        serviceObject: { total: 0, referenced: 0, empty: 0, unreferenced: 0 },
      },
    };

    const scoreResult = computeConfigScore(extra.scoreInput, settings, d.deviceType);

    return {
      deviceId: d.id,
      deviceName: d.name,
      deviceIp: d.ip,
      deviceType: d.deviceType,
      brand: d.brand,
      model: d.model,
      groupId: d.groupId,
      groupName: d.groupName,
      deviceRole: extra.deviceRole,
      fetchMode: (DEVICE_FETCH_MODE[d.id] ?? { mode: 'ssh', label: 'SSH 直连' }).mode,
      fetchModeLabel: (DEVICE_FETCH_MODE[d.id] ?? { mode: 'ssh', label: 'SSH 直连' }).label,
      objects,
      policies,
      tabCounts: aggregateTabCounts(d.id, d.deviceType),
      objectStatus: extra.objectStatus,
      securityPolicyStatus: extra.securityPolicyStatus,
      abnormal: computeAbnormal(extra, summary?.parseSuccess === false),
      lastCollectTime: extra.collectFailReason ? '—' : (summary?.lastCollectTime ?? '—'),
      collectFailReason: extra.collectFailReason,
      lastParseTime: summary?.parseSuccess === false ? '—' : (summary?.lastParseTime ?? '—'),
      parseFailReason: summary?.parseSuccess === false ? summary.failReason : undefined,
      configSize: summary?.configSize ?? '',
      configLines: summary?.configLines ?? '',
      rawConfig: buildRawConfig(d.name, d.ip),
      previousConfig: buildPreviousConfig(d.name, d.ip),
      backupEnabled: extra.backupEnabled,
      backupCount: extra.backupCount,
      complianceEnabled: extra.complianceEnabled,
      complianceStatus: extra.complianceStatus,
      complianceAnalyzeTime: extra.complianceAnalyzeTime,
      scoreInput: extra.scoreInput,
      scoreResult,
    };
  });
}

/* ==================== 设备类型能力映射（供卡片显隐） ==================== */

/** 对象类别 → 可见设备类型 */
export const OBJECT_VISIBLE_TYPES: Record<ConfigObjectKey, DeviceType[]> = {
  zone: ['firewall'],
  interface: ['firewall', 'router-switch', 'load-balancer'],
  route: ['firewall', 'router-switch', 'load-balancer'],
  nat: ['firewall', 'router-switch', 'load-balancer'],
  addressObject: ['firewall', 'router-switch', 'load-balancer'],
  serviceObject: ['firewall', 'router-switch', 'load-balancer'],
  timeObject: ['firewall'],
  appObject: ['firewall'],
};

/** 策略类别 → 可见设备类型 */
export const POLICY_VISIBLE_TYPES: Record<ConfigPolicyKey, DeviceType[]> = {
  securityPolicy: ['firewall'],
  acl: ['firewall', 'router-switch'],
  pool: ['load-balancer'],
  vs: ['load-balancer'],
};

/** 对象类别展示文案与跳转 Tab key */
export const OBJECT_META: Record<ConfigObjectKey, { label: string; tab: string }> = {
  zone: { label: '区域', tab: 'zone' },
  interface: { label: '接口', tab: 'interface' },
  route: { label: '路由', tab: 'interface-route' },
  nat: { label: 'NAT', tab: 'nat' },
  addressObject: { label: '地址对象', tab: 'address-object' },
  serviceObject: { label: '服务对象', tab: 'service-object' },
  timeObject: { label: '时间对象', tab: 'time-object' },
  appObject: { label: '应用对象', tab: 'app-object' },
};

/** 策略类别展示文案与跳转 Tab key（安全策略跳安全策略页） */
export const POLICY_META: Record<ConfigPolicyKey, { label: string; tab: string }> = {
  securityPolicy: { label: '安全策略', tab: '' },
  acl: { label: 'ACL', tab: 'acl' },
  pool: { label: 'Pool', tab: 'pool' },
  vs: { label: 'VS', tab: 'vs' },
};

/** 设备配置页各 Tab 的展示文案与跳转方式（安全策略跳安全策略页，其余跳设备配置对应 Tab） */
export const CONFIG_TAB_META: Record<string, { label: string; nav: 'object' | 'security' }> = {
  zone: { label: '区域', nav: 'object' },
  interface: { label: '接口', nav: 'object' },
  route: { label: '路由', nav: 'object' },
  vsys: { label: '虚系统', nav: 'object' },
  'security-policy': { label: '安全策略', nav: 'security' },
  acl: { label: 'ACL', nav: 'object' },
  nat: { label: 'NAT', nav: 'object' },
  'policy-route': { label: '策略路由', nav: 'object' },
  vs: { label: 'VS', nav: 'object' },
  pool: { label: 'POOL', nav: 'object' },
  member: { label: 'MEMBER', nav: 'object' },
  'network-config': { label: '网络配置', nav: 'object' },
  'address-object': { label: '地址对象', nav: 'object' },
  'address-group': { label: '地址对象组', nav: 'object' },
  'nat-address-object': { label: 'NAT地址对象', nav: 'object' },
  'service-object': { label: '服务对象', nav: 'object' },
  'service-group': { label: '服务对象组', nav: 'object' },
  'app-object': { label: '应用对象', nav: 'object' },
  'app-group': { label: '应用对象组', nav: 'object' },
  'time-object': { label: '时间对象', nav: 'object' },
  vlan: { label: 'VLAN', nav: 'object' },
};

/** 各设备类型的 Tab 展示顺序（重要参数在前，用于卡片统计横排） */
export const CONFIG_TAB_ORDER: Record<DeviceType, string[]> = {
  firewall: [
    'security-policy',
    'zone',
    'address-object',
    'address-group',
    'service-object',
    'service-group',
    'app-object',
    'app-group',
    'time-object',
    'nat-address-object',
    'interface',
    'route',
    'nat',
    'acl',
    'policy-route',
    'vsys',
    'vlan',
    'network-config',
  ],
  'router-switch': [
    'route',
    'interface',
    'acl',
    'policy-route',
    'address-object',
    'address-group',
    'nat-address-object',
    'service-object',
    'service-group',
    'nat',
    'vlan',
    'network-config',
  ],
  'load-balancer': ['vs', 'pool', 'member', 'interface', 'nat', 'address-object', 'service-object', 'network-config'],
  other: [],
};

/* ==================== 跨页设备 id 映射 ==================== */
/* 设备配置页 / 安全策略页 / 设备备份页的 mock 设备 id 体系不一致，
   跳转时按映射转换，保证目标页设备树能正确选中。 */

/** 配置概览设备 id → 安全策略页设备 id */
export const SECURITY_POLICY_DEVICE_ID_MAP: Record<string, string> = {
  'fw-cfg-1': 'fw-1',
  'fw-cfg-2': 'fw-2',
};

/** 配置概览设备 id → 设备备份页设备 id */
export const BACKUP_DEVICE_ID_MAP: Record<string, string> = {
  'fw-cfg-1': 'fw-1',
  'fw-cfg-2': 'fw-2',
};

/* ==================== 相对时间工具 ==================== */

export interface RelativeTimeInfo {
  /** 相对时间文案（如「3天2小时前」「5小时30分钟前」「10分钟前」） */
  text: string;
  /** 是否超过 7 天（用于数值橙色高亮） */
  over7Days: boolean;
}

/** 将 'YYYY-MM-DD HH:mm' 时间转为相对时间文案，并标记是否超过 7 天 */
export function getRelativeTimeInfo(timeStr: string | undefined): RelativeTimeInfo {
  if (!timeStr || timeStr === '—') return { text: timeStr || '—', over7Days: false };
  const m = timeStr.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (!m) return { text: timeStr, over7Days: false };
  const time = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])).getTime();
  const minutes = Math.floor((Date.now() - time) / 60000);
  const over7Days = minutes >= 7 * 24 * 60;
  let text: string;
  if (minutes < 1) {
    text = '刚刚';
  } else if (minutes < 60) {
    text = `${minutes}分钟前`;
  } else {
    const hours = Math.floor(minutes / 60);
    const remainMinutes = minutes % 60;
    if (hours < 24) {
      text = remainMinutes > 0 ? `${hours}小时${remainMinutes}分钟前` : `${hours}小时前`;
    } else {
      const days = Math.floor(hours / 24);
      const remainHours = hours % 24;
      text = remainHours > 0 ? `${days}天${remainHours}小时前` : `${days}天前`;
    }
  }
  return { text, over7Days };
}

/** 仅返回相对时间文案 */
export function formatRelativeTime(timeStr: string | undefined): string {
  return getRelativeTimeInfo(timeStr).text;
}

/* ==================== 原始配置文本（用于下载/预览/对比） ==================== */

function buildRawConfig(deviceName: string, deviceIp: string): string {
  return `# ${deviceName} 防火墙配置
# 版本 2.6.8  (更新时间 2026-09-08 09:30)
sysname ${deviceName}
#
interface GigabitEthernet0/0/0
 ip address ${deviceIp} 255.255.255.0
 zone trust
#
interface GigabitEthernet0/0/1
 ip address 172.16.0.88 255.255.255.0
 zone untrust
#
firewall zone trust
 add interface GigabitEthernet0/0/0
#
security-policy
 rule name allow-web
  source-zone trust
  destination-zone untrust
  source-address 10.0.0.0/8
  service http
  service https
  action permit
 rule name deny-telnet
  source-zone untrust
  destination-zone trust
  service telnet
  action deny
#
nat-policy
 rule name snat-out
  source-zone trust
  destination-zone untrust
  action source-nat
  address-group nat-pool-1
#
return`;
}

function buildPreviousConfig(deviceName: string, deviceIp: string): string {
  return `# ${deviceName} 防火墙配置
# 版本 2.6.7  (更新时间 2026-08-30 14:20)
sysname ${deviceName}
#
interface GigabitEthernet0/0/0
 ip address ${deviceIp} 255.255.255.0
 zone trust
#
interface GigabitEthernet0/0/1
 ip address 172.16.0.88 255.255.255.0
 zone untrust
#
firewall zone trust
 add interface GigabitEthernet0/0/0
#
security-policy
 rule name deny-telnet
  source-zone untrust
  destination-zone trust
  service telnet
  action deny
#
nat-policy
 rule name snat-out
  source-zone trust
  destination-zone untrust
  action source-nat
  address-group nat-pool-1
#
return`;
}
