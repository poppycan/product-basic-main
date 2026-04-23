/**
 * 安全策略页面 - Mock 数据与本地过滤逻辑
 * 用于开发阶段预览，后续可替换为真实 API
 */

import type {
  DeviceGroup,
  PolicyRow,
  TagStats,
  SearchParams,
  NatRule,
  NormalSearchTarget,
  NormalCompareOp,
  SecurityPolicyScoreDimensionSettings,
  SecurityPolicyScoreLevelThresholds,
  SecurityPolicyScoreSettings,
  SecurityPolicySeverityMap,
} from '@/types/security-policy';
import { mockInterfaceRoutes } from '@/api/mock/device-interface-route';

const SCORE_SETTINGS_STORAGE_KEY = 'securityPolicy.scoreSettings';
const DEFAULT_SCORE_LEVEL_THRESHOLDS: SecurityPolicyScoreLevelThresholds = {
  low: 60,
  medium: 80,
  high: 90,
};

const QUALITY_SEVERITY: SecurityPolicySeverityMap = {
  redundant: 70,
  noRoute: 85,
  conflict: 90,
  hidden: 85,
  duplicate: 75,
  emptyZone: 95,
  emptyObject: 95,
  mergeable: 40,
};

const EFFECTIVENESS_SEVERITY: SecurityPolicySeverityMap = {
  disabled: 70,
  expired: 90,
};

const RISK_SEVERITY: SecurityPolicySeverityMap = {
  matrixViolation: 95,
  highRiskPort: 90,
  broadPolicy: 85,
  containsAny: 80,
  remarkEmpty: 40,
  logDisabled: 60,
};

const LOW_HIT_SEVERITY: SecurityPolicySeverityMap = {
  lowHit: 60,
};

const DEFAULT_SECURITY_POLICY_SCORE_SETTINGS: SecurityPolicyScoreSettings = {
  quality: {
    enabled: true,
    weight: 30,
    selectedTypes: ['redundant', 'noRoute', 'conflict', 'hidden', 'duplicate', 'emptyZone', 'emptyObject', 'mergeable'],
    severities: { ...QUALITY_SEVERITY },
  },
  effectiveness: {
    enabled: true,
    weight: 20,
    selectedTypes: ['disabled', 'expired'],
    severities: { ...EFFECTIVENESS_SEVERITY },
  },
  risk: {
    enabled: true,
    weight: 40,
    selectedTypes: ['matrixViolation', 'highRiskPort', 'broadPolicy', 'containsAny', 'remarkEmpty', 'logDisabled'],
    severities: { ...RISK_SEVERITY },
  },
  lowHit: {
    enabled: true,
    weight: 10,
    selectedTypes: ['lowHit'],
    severities: { ...LOW_HIT_SEVERITY },
  },
  scoreLevelThresholds: { ...DEFAULT_SCORE_LEVEL_THRESHOLDS },
};

type LegacySecurityPolicyScoreSettings = Partial<SecurityPolicyScoreSettings> & {
  lowScoreThreshold?: number;
};

function cloneScoreSettings(settings: SecurityPolicyScoreSettings): SecurityPolicyScoreSettings {
  return JSON.parse(JSON.stringify(settings)) as SecurityPolicyScoreSettings;
}

function sanitizeSeverityMap(severities: SecurityPolicySeverityMap | undefined, fallback: SecurityPolicySeverityMap): SecurityPolicySeverityMap {
  return Object.keys(fallback).reduce<SecurityPolicySeverityMap>((result, key) => {
    const value = severities?.[key];
    result[key] = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(Number(value)))) : (fallback[key] ?? 0);
    return result;
  }, {});
}

function sanitizeScoreLevelThresholds(
  thresholds: Partial<SecurityPolicyScoreLevelThresholds> | undefined,
  legacyLowScoreThreshold: number | undefined,
  fallback: SecurityPolicyScoreLevelThresholds
): SecurityPolicyScoreLevelThresholds {
  const fallbackLow = fallback.low;
  const fallbackMedium = fallback.medium;
  const fallbackHigh = fallback.high;

  const rawLow = Number.isFinite(thresholds?.low)
    ? Number(thresholds?.low)
    : Number.isFinite(legacyLowScoreThreshold)
      ? Number(legacyLowScoreThreshold)
      : fallbackLow;
  const low = Math.min(98, Math.max(0, Math.round(rawLow)));

  const rawMedium = Number.isFinite(thresholds?.medium) ? Number(thresholds?.medium) : fallbackMedium;
  const medium = Math.min(99, Math.max(low + 1, Math.round(rawMedium)));

  const rawHigh = Number.isFinite(thresholds?.high) ? Number(thresholds?.high) : fallbackHigh;
  const high = Math.min(100, Math.max(medium + 1, Math.round(rawHigh)));

  return {
    low,
    medium: Math.min(medium, high - 1),
    high,
  };
}

function sanitizeSelectedTypes(selectedTypes: string[] | undefined, fallback: string[]): string[] {
  const list = (selectedTypes ?? []).filter(Boolean);
  return list.length ? Array.from(new Set(list)) : [...fallback];
}

function sanitizeDimensionSettings(
  settings: Partial<SecurityPolicyScoreDimensionSettings> | undefined,
  fallback: SecurityPolicyScoreDimensionSettings
): SecurityPolicyScoreDimensionSettings {
  if (!settings || typeof settings !== 'object') return { ...fallback, selectedTypes: [...fallback.selectedTypes] };
  return {
    enabled: settings.enabled !== undefined ? Boolean(settings.enabled) : fallback.enabled,
    weight: Number.isFinite(settings.weight) ? Math.max(0, Number(settings.weight)) : fallback.weight,
    selectedTypes: sanitizeSelectedTypes(settings.selectedTypes, fallback.selectedTypes),
    severities: sanitizeSeverityMap(settings.severities, fallback.severities),
  };
}

function sanitizeScoreSettings(input?: LegacySecurityPolicyScoreSettings): SecurityPolicyScoreSettings {
  return {
    quality: sanitizeDimensionSettings(input?.quality, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.quality),
    effectiveness: sanitizeDimensionSettings(input?.effectiveness, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.effectiveness),
    risk: sanitizeDimensionSettings(input?.risk, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.risk),
    lowHit: {
      ...sanitizeDimensionSettings(input?.lowHit, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.lowHit),
      selectedTypes: ['lowHit'],
    },
    scoreLevelThresholds: sanitizeScoreLevelThresholds(
      input?.scoreLevelThresholds,
      input?.lowScoreThreshold,
      DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.scoreLevelThresholds
    ),
  };
}

function loadScoreSettingsFromStorage(): SecurityPolicyScoreSettings {
  if (typeof window === 'undefined') return cloneScoreSettings(DEFAULT_SECURITY_POLICY_SCORE_SETTINGS);
  try {
    const raw = window.localStorage.getItem(SCORE_SETTINGS_STORAGE_KEY);
    if (!raw) return cloneScoreSettings(DEFAULT_SECURITY_POLICY_SCORE_SETTINGS);
    return sanitizeScoreSettings(JSON.parse(raw) as LegacySecurityPolicyScoreSettings);
  } catch {
    return cloneScoreSettings(DEFAULT_SECURITY_POLICY_SCORE_SETTINGS);
  }
}

let currentScoreSettings = loadScoreSettingsFromStorage();

export function getDefaultSecurityPolicyScoreSettings(): SecurityPolicyScoreSettings {
  return cloneScoreSettings(DEFAULT_SECURITY_POLICY_SCORE_SETTINGS);
}

export function getSecurityPolicyScoreSettings(): SecurityPolicyScoreSettings {
  return cloneScoreSettings(currentScoreSettings);
}

export function setSecurityPolicyScoreSettings(settings: Partial<SecurityPolicyScoreSettings>): SecurityPolicyScoreSettings {
  currentScoreSettings = sanitizeScoreSettings(settings);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SCORE_SETTINGS_STORAGE_KEY, JSON.stringify(currentScoreSettings));
  }
  return getSecurityPolicyScoreSettings();
}

/** 设备树 Mock */
export const mockDeviceTree: DeviceGroup[] = [
  {
    id: 'group-default',
    name: '默认组',
    isDefault: true,
    remark: '系统内置；未指定自定义组的新设备将归入此处',
    children: [],
  },
  {
    id: 'group-1',
    name: '华东区',
    children: [
      {
        id: 'fw-1',
        name: 'FG-101C',
        ip: '10.0.1.101',
        model: '华为usg9580',
        fetchMode: '直连',
        collectCycle: '每周/次',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: false,
        hardwareVersion: 'HW-1.0',
        remark: '占位备注',
        updatedAt: '2026-03-11 10:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 150,
        problemCount: 3,
      },
      {
        id: 'fw-2',
        name: 'FG-102A',
        ip: '10.0.1.102',
        model: '华为usg9580',
        fetchMode: '直连',
        collectCycle: '每周/次',
        location: '互联网边界',
        dnatMatchMode: '先匹配策略后dnat',
        webManage: 'https',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        hardwareVersion: 'HW-1.1',
        remark: '占位备注',
        updatedAt: '2026-03-11 10:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: false,
        policyTotal: 88,
        problemCount: 1,
      },
    ],
  },
  {
    id: 'group-2',
    name: '华北区',
    children: [
      {
        id: 'fw-3',
        name: '网间-亚信',
        ip: '192.168.10.15',
        model: '华为usg9580',
        fetchMode: '直连',
        collectCycle: '每周/次',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        hardwareVersion: 'HW-2.0',
        remark: '占位备注',
        updatedAt: '2026-03-11 10:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 220,
        problemCount: 5,
      },
    ],
  },
];

const natRule = (from: string, to: string, name: string, valid: boolean): NatRule => ({
  fromIp: from,
  toIp: to,
  ruleName: name,
  valid,
});

/** 策略列表 Mock */
export const mockPolicies: PolicyRow[] = [
  {
    id: '06516',
    name: 'allow-web-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 3,
    action: 'allow',
    srcZone: 'MPLS',
    srcIp: ['192.168.10.15', '172.23.5.12', 'MPLS10.0'],
    srcIpObjectIps: { 'MPLS10.0': ['110.11.1.2', '10.1.3.1'] },
    dstZone: 'dmz',
    dstIp: ['Office', 'BR-DC'],
    dstIpObjectIps: { Office: ['10.2.1.1', '10.2.1.2'], 'BR-DC': ['192.168.5.10'] },
    service: ['T-3398', 'T-443', 'T-80'],
    serviceObjectDetails: { 'T-3398': 'TCP_33-98', 'T-443': 'TCP_443', 'T-80': 'TCP_80' },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '办公网｜Web访问｜申请人：张三｜负责人：李四｜工单：inc-2024｜执行人：王五/2026-03-01',
    remark: '示例策略',
    remarkFlags: {},
    hitCount: 5000,
    hitFirstTime: '2026-03-01 09:00',
    hitLastTime: '2026-03-11 14:30',
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06517',
    name: 'block651',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.5',
    enabled: true,
    priority: 1,
    action: 'deny',
    srcZone: 'trust',
    srcIp: ['192.168.10.15'],
    dstZone: 'untrust',
    dstIp: ['110.1.1.10'],
    service: ['TCP_80', 'UDP_90'],
    snatRules: [
      natRule('183.230.7.2', '110.1.1.1', 'snatrule_7', true),
      natRule('192.168.1.2', '110.1.1.2', 'snatrule_8', false),
    ],
    dnatRules: [natRule('192.168.23.7', '110.10.10.1', 'dnatrule_2', false)],
    snatSourceIps: ['192.168.1.2', '10.0.0.1'],
    dnatDest: '172.168.8.12:80',
    lines: ['专线001', '专线002'],
    archive: '财务系统｜允许办公网访问数据库3306｜申请人：李莉丝｜负责人：章三｜工单：inc-2043｜执行人：王武/2026-04-23',
    remark:
      '申请人：张三，财务系统，允许办公网访问数据库3306，申请人：李莉丝，负责人：章三，工单：inc-2043，长期有效，王武/2026-04-23',
    remarkFlags: {},
    hitCount: 22200,
    hitFirstTime: '2026-03-06 11:10',
    hitLastTime: '2026-03-07 12:10',
    tags: ['冗余策略', '远程管理'],
    lifecycleFlags: [],
    qualityFlags: ['redundant'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06518',
    name: 'allow-web',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 2,
    action: 'allow',
    srcZone: 'dmz',
    srcIp: ['10.0.0.0/24'],
    dstZone: 'untrust',
    dstIp: ['any'],
    service: ['TCP_443'],
    snatRules: [natRule('10.0.0.5', '192.168.0.3', 'snatrule_allow_web', true)],
    dnatRules: [natRule('10.0.0.5', '192.168.0.3', 'dnatrule_allow_web', true)],
    snatSourceIps: [],
    dnatDest: '192.168.0.3',
    lines: ['专线003'],
    archive: '',
    remark: '',
    remarkFlags: { empty: true },
    hitCount: 1500,
    hitLastTime: '2026-03-10 08:00',
    tags: ['僵尸策略'],
    lifecycleFlags: ['zombie'],
    qualityFlags: [],
    riskFlags: ['containsAny', 'remarkEmpty'],
    containsAny: true,
  },
  {
    id: '06519',
    name: 'deny-malicious',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.102',
    enabled: false,
    priority: 0,
    action: 'deny',
    srcZone: 'untrust',
    srcIp: ['0.0.0.0/0'],
    dstZone: 'trust',
    dstIp: ['192.168.0.0/16'],
    service: ['TCP_22', 'TCP_3389'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '申请人：李四，无用途，负责人：无，工单：-，到期：2025-12-01，张三/2025-01-01',
    remarkFlags: { missingPurpose: true, missingOwner: true },
    hitCount: 0,
    hitLastTime: '',
    tags: ['已停用', '信息缺失'],
    lifecycleFlags: ['disabled', 'expired'],
    qualityFlags: ['invalid'],
    riskFlags: ['logDisabled', 'highRiskPort'],
    containsAny: false,
  },
  {
    id: '06520',
    name: 'allow-app-no-route-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 5,
    action: 'allow',
    srcZone: 'trust',
    srcIp: ['192.168.20.10'],
    dstZone: 'server',
    dstIp: ['172.31.99.10'],
    service: ['TCP_8443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线009'],
    archive: '应用发布｜访问外置应用服务｜申请人：赵七｜负责人：周八｜工单：inc-3021｜执行人：李四/2026-04-18',
    remark: '无路由联动示例：目的IP未命中设备接口路由表',
    remarkFlags: {},
    hitCount: 23,
    hitFirstTime: '2026-04-18 09:20',
    hitLastTime: '2026-04-21 16:40',
    tags: ['无路由示例'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
  },
];

export const mockTagStats: TagStats = {
  lifecycle: {
    disabled: 8,
    expired: 12,
    expire5d: 3,
    expire30d: 5,
    archiveMissing: 2,
    snatPolicy: 0,
    dnatPolicy: 0,
  },
  quality: {
    redundant: 4,
    conflict: 2,
    hidden: 1,
    duplicate: 0,
    emptyZone: 1,
    emptyObject: 2,
    mergeable: 0,
    lowHit: 0,
    noRoute: 1,
    lowScore: 0,
  },
  risk: {
    matrixViolation: 2,
    highRiskPort: 1,
    containsAny: 3,
    broadPolicy: 4,
    logDisabled: 6,
    remarkEmpty: 5,
  },
  business: {
    '远程管理': 10,
    '财务系统': 6,
    '办公网': 20,
  },
};

/** 业务标签列表（档案编辑用：标签名称、创建时间、创建人） */
export interface BusinessTagItem {
  id: string;
  name: string;
  createdAt: string;
  createdBy: string;
}
export const mockBusinessTagList: BusinessTagItem[] = [
  { id: 'tag-1', name: '远程管理', createdAt: '2026-01-15 10:00', createdBy: 'admin' },
  { id: 'tag-2', name: '财务系统', createdAt: '2026-01-16 11:30', createdBy: '张三' },
  { id: 'tag-3', name: '办公网', createdAt: '2026-01-17 09:00', createdBy: '李四' },
  { id: 'tag-4', name: '临时策略', createdAt: '2026-02-01 14:00', createdBy: '王五' },
];

function normalizeMatchMode(m: SearchParams['matchMode'] | string | undefined): SearchParams['matchMode'] {
  if (m === 'all') return 'partial';
  if (m === 'include') return 'fullInclude';
  if (m === 'fullInclude' || m === 'exclude' || m === 'equal' || m === 'partial') return m;
  return 'partial';
}

export function tokenizeQuery(raw: string): string[] {
  return raw
    .trim()
    .split(/[\s,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 策略行可检索全文（普通检索） */
function rowSearchBlob(p: PolicyRow): string {
  const parts: string[] = [
    p.name,
    p.id,
    p.deviceName,
    p.deviceIp ?? '',
    String(p.priority),
    p.action,
    p.srcZone,
    p.dstZone,
    ...(p.srcIp ?? []),
    ...(p.dstIp ?? []),
    ...(p.service ?? []),
    ...(p.snatSourceIps ?? []),
    p.dnatDest ?? '',
    ...(p.lines ?? []),
    ...(p.tags ?? []),
    p.archive ?? '',
    p.remark ?? '',
    ...(p.snatRules ?? []).map((r) => `${r.fromIp} ${r.toIp} ${r.ruleName}`),
    ...(p.dnatRules ?? []).map((r) => `${r.fromIp} ${r.toIp} ${r.ruleName}`),
  ];
  return parts.join(' ').toLowerCase();
}

function tokenMatchesRow(token: string, p: PolicyRow): boolean {
  const t = token.toLowerCase();
  if (!t) return true;
  return rowSearchBlob(p).includes(t);
}

function rowMatchesNormalQuery(p: PolicyRow, raw: string, matchMode: SearchParams['matchMode']): boolean {
  const mode = normalizeMatchMode(matchMode);
  const q = raw.trim();
  if (!q) return true;
  const tokens = tokenizeQuery(q);
  if (!tokens.length) return true;

  const ql = q.toLowerCase();
  const strictNameId = p.name.toLowerCase() === ql || p.id.toLowerCase() === ql;
  const looseAny = tokens.some((tok) => tokenMatchesRow(tok, p));
  const looseAll = tokens.every((tok) => tokenMatchesRow(tok, p));

  if (mode === 'equal') {
    return strictNameId;
  }

  /** 全部排除：仅当「全部输入条件」同时命中该行时才排除 → 保留 NOT(全部命中) */
  if (mode === 'exclude') {
    return !looseAll;
  }

  if (mode === 'fullInclude') {
    return looseAll;
  }

  // partial：任一输入条件命中
  return looseAny;
}

const IPv4_CHUNK = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/;

/** 运算符仅在这些检索对象下生效（与产品约定一致） */
export function normalCompareOpEnabledForTarget(target: NormalSearchTarget | undefined): boolean {
  const t = target ?? 'ip_port';
  return t === 'ip_port' || t === 'dstip_dstport' || t === 'src_dst_dstport' || t === 'id' || t === 'priority';
}

function compareNums(a: number, b: number, op: NormalCompareOp): boolean {
  if (!op || op === '=') return a === b;
  if (op === '>') return a > b;
  if (op === '<') return a < b;
  if (op === '>=') return a >= b;
  if (op === '<=') return a <= b;
  return true;
}

function extractFirstPortFromServiceToken(s: string): number | null {
  const m = s.match(/(\d{1,5})/);
  if (!m) return null;
  const n = parseInt(m[1] ?? '', 10);
  if (Number.isNaN(n) || n < 1 || n > 65535) return null;
  return n;
}

function rowPortsSample(p: PolicyRow): number[] {
  const set = new Set<number>();
  for (const s of p.service ?? []) {
    const n = extractFirstPortFromServiceToken(s);
    if (n != null) set.add(n);
  }
  return [...set];
}

function textIncludes(hay: string, needle: string): boolean {
  if (!needle.trim()) return true;
  return hay.toLowerCase().includes(needle.trim().toLowerCase());
}

function rowOptimizeBlob(p: PolicyRow): string {
  return [...getEffectiveQualityFlags(p), ...(p.riskFlags ?? [])].join(' ');
}

function hasAnyDestinationIp(p: PolicyRow): boolean {
  return (p.dstIp ?? []).some((item) => item.trim().toLowerCase() === 'any');
}

function isValidIpv4(input: string): boolean {
  const parts = input.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d+$/.test(part)) return false;
    const value = Number(part);
    return value >= 0 && value <= 255;
  });
}

function ipv4ToNumber(input: string): number | null {
  if (!isValidIpv4(input)) return null;
  return input.split('.').reduce((acc, part) => acc * 256 + Number(part), 0);
}

function parseIpv4Cidr(input: string): { network: number; prefix: number } | null {
  const [ip, prefixRaw] = input.split('/');
  if (!ip || prefixRaw == null || !/^\d+$/.test(prefixRaw)) return null;
  const prefix = Number(prefixRaw);
  if (prefix < 0 || prefix > 32) return null;
  const ipNum = ipv4ToNumber(ip);
  if (ipNum == null) return null;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return {
    network: ipNum & mask,
    prefix,
  };
}

function normalizeIpTarget(raw: string): string {
  return raw.trim();
}

function isRouteCoveringTarget(routeNetwork: string, target: string): boolean {
  const normalizedTarget = normalizeIpTarget(target);
  const routeCidr = parseIpv4Cidr(routeNetwork);
  const targetCidr = parseIpv4Cidr(normalizedTarget);
  const routeIp = ipv4ToNumber(routeNetwork);
  const targetIp = ipv4ToNumber(normalizedTarget);

  if (routeCidr && targetCidr) {
    if (routeCidr.prefix > targetCidr.prefix) return false;
    const mask = routeCidr.prefix === 0 ? 0 : (0xffffffff << (32 - routeCidr.prefix)) >>> 0;
    return (targetCidr.network & mask) === routeCidr.network;
  }

  if (routeCidr && targetIp != null) {
    const mask = routeCidr.prefix === 0 ? 0 : (0xffffffff << (32 - routeCidr.prefix)) >>> 0;
    return (targetIp & mask) === routeCidr.network;
  }

  if (routeIp != null && targetIp != null) {
    return routeIp === targetIp;
  }

  if (routeIp != null && targetCidr) {
    if (targetCidr.prefix !== 32) return false;
    return routeIp === targetCidr.network;
  }

  return routeNetwork.trim().toLowerCase() === normalizedTarget.toLowerCase();
}

function resolvePolicyDestinationTargets(p: PolicyRow): string[] {
  return (p.dstIp ?? []).flatMap((item) => {
    const normalized = item.trim();
    if (!normalized || normalized.toLowerCase() === 'any') return [];
    const objectTargets = p.dstIpObjectIps?.[item]?.map((ip) => ip.trim()).filter(Boolean) ?? [];
    if (objectTargets.length) return objectTargets;
    return [normalized];
  });
}

function isNoRoutePolicy(p: PolicyRow): boolean {
  if (hasAnyDestinationIp(p)) return false;
  const targets = resolvePolicyDestinationTargets(p);
  if (!targets.length) return false;
  const routes = mockInterfaceRoutes.filter((route) => route.deviceId === p.deviceId);
  if (!routes.length) return true;
  return targets.some(
    (target) => !routes.some((route) => isRouteCoveringTarget(route.targetNetwork, target))
  );
}

function getScoreDimensionPenalty(matchedKeys: string[], severityMap: SecurityPolicySeverityMap): number {
  if (!matchedKeys.length) return 0;
  const severities = matchedKeys.map((key) => severityMap[key] ?? 0).filter((value) => value > 0);
  if (!severities.length) return 0;
  const maxSeverity = Math.max(...severities);
  const extraPenalty = Math.max(0, matchedKeys.length - 1) * 5;
  return Math.min(100, maxSeverity + extraPenalty);
}

function getPolicyScoreSnapshot(p: PolicyRow) {
  const settings = currentScoreSettings;
  const thresholds = settings.scoreLevelThresholds;
  const qualityFlags = (p.qualityFlags ?? []).filter((flag) => flag !== 'lowScore');
  const effectiveQualityFlags = Array.from(new Set([...qualityFlags.filter((flag) => flag !== 'noRoute'), ...(isNoRoutePolicy(p) ? ['noRoute'] : [])]));
  const lifecycleFlags = p.lifecycleFlags ?? [];
  const riskFlags = p.riskFlags ?? [];

  const qualityMatched = settings.quality.enabled
    ? effectiveQualityFlags.filter((key) => settings.quality.selectedTypes.includes(key))
    : [];
  const effectivenessMatched = settings.effectiveness.enabled
    ? lifecycleFlags.filter((key) => settings.effectiveness.selectedTypes.includes(key))
    : [];
  const riskMatched = settings.risk.enabled
    ? riskFlags.filter((key) => settings.risk.selectedTypes.includes(key))
    : [];
  const lowHitMatched = settings.lowHit.enabled && qualityFlags.includes('lowHit') ? ['lowHit'] : [];

  const dimensionPenalties = {
    quality: settings.quality.enabled ? getScoreDimensionPenalty(qualityMatched, settings.quality.severities) : 0,
    effectiveness: settings.effectiveness.enabled ? getScoreDimensionPenalty(effectivenessMatched, settings.effectiveness.severities) : 0,
    risk: settings.risk.enabled ? getScoreDimensionPenalty(riskMatched, settings.risk.severities) : 0,
    lowHit: settings.lowHit.enabled ? getScoreDimensionPenalty(lowHitMatched, settings.lowHit.severities) : 0,
  };

  const totalPenalty =
    (settings.quality.enabled ? (settings.quality.weight / 100) * dimensionPenalties.quality : 0) +
    (settings.effectiveness.enabled ? (settings.effectiveness.weight / 100) * dimensionPenalties.effectiveness : 0) +
    (settings.risk.enabled ? (settings.risk.weight / 100) * dimensionPenalties.risk : 0) +
    (settings.lowHit.enabled ? (settings.lowHit.weight / 100) * dimensionPenalties.lowHit : 0);

  const score = Math.max(0, Math.min(100, Math.round(100 - totalPenalty)));
  const lowScoreFlag = score <= thresholds.low;
  const scoreLevel = score <= thresholds.low ? 'low' : score <= thresholds.medium ? 'attention' : 'healthy';

  return {
    score,
    lowScoreFlag,
    scoreLevel,
    matchedTypes: Array.from(new Set([...qualityMatched, ...effectivenessMatched, ...riskMatched, ...lowHitMatched])),
  } as const;
}

function getEffectiveQualityFlags(p: PolicyRow): string[] {
  const flags = (p.qualityFlags ?? []).filter((flag) => flag !== 'noRoute' && flag !== 'lowScore');
  if (isNoRoutePolicy(p)) flags.push('noRoute');
  if (getPolicyScoreSnapshot(p).lowScoreFlag) flags.push('lowScore');
  return flags;
}

function toEffectivePolicyRow(p: PolicyRow): PolicyRow {
  const snapshot = getPolicyScoreSnapshot(p);
  return {
    ...p,
    qualityFlags: getEffectiveQualityFlags(p),
    score: snapshot.score,
    lowScoreFlag: snapshot.lowScoreFlag,
    scoreLevel: snapshot.scoreLevel,
    scoreMatchedTypes: snapshot.matchedTypes,
  };
}

function rowActionLabel(p: PolicyRow): string {
  return p.action === 'allow' ? '允许' : '拒绝';
}

function rowStatusLabel(p: PolicyRow): string {
  return p.enabled ? '启用' : '停用';
}

function ipExactInList(ip: string, list: string[]): boolean {
  const a = ip.trim().toLowerCase();
  if (!a) return false;
  return list.some((x) => x.trim().toLowerCase() === a);
}

function ipLooseInRow(ip: string, src: string[], dst: string[]): boolean {
  return ipLooseInLists(ip, [src, dst]);
}
function ipLooseInLists(ip: string, lists: string[][]): boolean {
  return lists.some((list) => list.some((x) => ipInField(ip, x)));
}
function ipStrictInRow(ip: string, src: string[], dst: string[]): boolean {
  return ipExactInList(ip, src) || ipExactInList(ip, dst);
}

function portSegmentLoose(p: PolicyRow, port: string, op: NormalCompareOp): boolean {
  const n = parseInt(port, 10);
  if (Number.isNaN(n)) return (p.service ?? []).some((s) => textIncludes(s, port));
  if (op) return rowPortsSample(p).some((pv) => compareNums(pv, n, op));
  return (
    rowPortsSample(p).some((pv) => pv === n) || (p.service ?? []).some((s) => textIncludes(s, port))
  );
}

function portSegmentStrict(p: PolicyRow, port: string, op: NormalCompareOp): boolean {
  const n = parseInt(port, 10);
  if (Number.isNaN(n)) {
    return (p.service ?? []).some((s) => s.trim().toLowerCase() === port.trim().toLowerCase());
  }
  if (op) return rowPortsSample(p).some((pv) => compareNums(pv, n, op));
  return rowPortsSample(p).includes(n);
}

/** 各分段一条 loose/strict；关键字单独给出 looseOr（部分匹配）与 looseAnd（全包含） */
function structuredPartPredicates(
  p: PolicyRow,
  params: SearchParams
): {
  segmentLoose: boolean[];
  segmentStrict: boolean[];
  kw: { looseOr: boolean; looseAnd: boolean; strict: boolean } | null;
} {
  const target: NormalSearchTarget = params.normalSearchTarget ?? 'ip_port';
  const segs = (params.normalSegmentValues ?? []).map((s) => (s ?? '').trim());
  const opRaw = (params.normalCompareOp ?? '') as NormalCompareOp;
  const op: NormalCompareOp = normalCompareOpEnabledForTarget(target) ? opRaw : '';

  const loose: boolean[] = [];
  const strict: boolean[] = [];

  const pushText = (fieldLoose: string, needle: string) => {
    loose.push(textIncludes(fieldLoose, needle));
    strict.push(fieldLoose.trim().toLowerCase() === needle.trim().toLowerCase());
  };

  switch (target) {
    case 'ip_port': {
      const ip = segs[0] ?? '';
      const port = segs[1] ?? '';
      if (ip) {
        loose.push(ipLooseInRow(ip, p.srcIp ?? [], p.dstIp ?? []));
        strict.push(ipStrictInRow(ip, p.srcIp ?? [], p.dstIp ?? []));
      }
      if (port) {
        loose.push(portSegmentLoose(p, port, op));
        strict.push(portSegmentStrict(p, port, op));
      }
      break;
    }
    case 'dstip_dstport': {
      const dip = segs[0] ?? '';
      const port = segs[1] ?? '';
      if (dip) {
        loose.push(ipLooseInLists(dip, [p.dstIp ?? []]));
        strict.push(ipExactInList(dip, p.dstIp ?? []));
      }
      if (port) {
        loose.push(portSegmentLoose(p, port, op));
        strict.push(portSegmentStrict(p, port, op));
      }
      break;
    }
    case 'src_dst_dstport': {
      const sip = segs[0] ?? '';
      const dip = segs[1] ?? '';
      const port = segs[2] ?? '';
      if (sip) {
        loose.push(ipLooseInLists(sip, [p.srcIp ?? []]));
        strict.push(ipExactInList(sip, p.srcIp ?? []));
      }
      if (dip) {
        loose.push(ipLooseInLists(dip, [p.dstIp ?? []]));
        strict.push(ipExactInList(dip, p.dstIp ?? []));
      }
      if (port) {
        loose.push(portSegmentLoose(p, port, op));
        strict.push(portSegmentStrict(p, port, op));
      }
      break;
    }
    case 'id': {
      const v = segs[0] ?? '';
      if (!v) break;
      const n = parseInt(v, 10);
      if (!Number.isNaN(n) && /^\d+$/.test(v.trim()) && op) {
        const pid = parseInt(p.id, 10);
        const ok = !Number.isNaN(pid) && compareNums(pid, n, op);
        loose.push(ok);
        strict.push(ok);
      } else {
        loose.push(textIncludes(p.id, v));
        strict.push(p.id.trim().toLowerCase() === v.trim().toLowerCase());
      }
      break;
    }
    case 'priority': {
      const v = segs[0] ?? '';
      if (!v) break;
      const n = parseInt(v, 10);
      if (Number.isNaN(n)) {
        pushText(String(p.priority), v);
      } else if (op) {
        const ok = compareNums(p.priority, n, op);
        loose.push(ok);
        strict.push(ok);
      } else {
        loose.push(String(p.priority).includes(v));
        strict.push(p.priority === n);
      }
      break;
    }
    case 'name':
      if (segs[0]) pushText(p.name, segs[0]);
      break;
    case 'desc':
      if (segs[0]) pushText(p.remark ?? '', segs[0]);
      break;
    case 'optimizeType':
      if (segs[0]) pushText(rowOptimizeBlob(p), segs[0]);
      break;
    case 'srcZone':
      if (segs[0]) pushText(p.srcZone, segs[0]);
      break;
    case 'dstZone':
      if (segs[0]) pushText(p.dstZone, segs[0]);
      break;
    case 'action': {
      const v = segs[0] ?? '';
      if (!v) break;
      loose.push(textIncludes(rowActionLabel(p), v) || textIncludes(p.action, v));
      strict.push(rowActionLabel(p) === v.trim() || p.action === v.trim().toLowerCase());
      break;
    }
    case 'status': {
      const v = segs[0] ?? '';
      if (!v) break;
      loose.push(textIncludes(rowStatusLabel(p), v));
      strict.push(rowStatusLabel(p) === v.trim());
      break;
    }
    default:
      break;
  }

  const kwRaw = (params.normalKeyword ?? '').trim();
  let kw: { looseOr: boolean; looseAnd: boolean; strict: boolean } | null = null;
  if (kwRaw) {
    const tokens = tokenizeQuery(kwRaw);
    if (tokens.length) {
      const looseOr = tokens.some((t) => tokenMatchesRow(t, p));
      const looseAnd = tokens.every((t) => tokenMatchesRow(t, p));
      const q = kwRaw.toLowerCase();
      const strictKw = p.name.toLowerCase() === q || p.id.toLowerCase() === q;
      kw = { looseOr, looseAnd, strict: strictKw };
    }
  }

  return { segmentLoose: loose, segmentStrict: strict, kw };
}

/** 结构化普通检索：分段 + 关键字；匹配方式作用于「全部输入条件」组合 */
function rowMatchesNormalStructured(p: PolicyRow, params: SearchParams): boolean {
  const mode = normalizeMatchMode(params.matchMode);
  const { segmentLoose, segmentStrict, kw } = structuredPartPredicates(p, params);

  const looseForPartial = kw ? [...segmentLoose, kw.looseOr] : [...segmentLoose];
  const looseForFullInclude = kw ? [...segmentLoose, kw.looseAnd] : [...segmentLoose];
  const strictAll = kw ? [...segmentStrict, kw.strict] : [...segmentStrict];

  if (looseForPartial.length === 0 && !kw) return true;

  if (mode === 'partial') {
    return looseForPartial.some(Boolean);
  }
  if (mode === 'exclude') {
    if (strictAll.length === 0) return true;
    return !strictAll.every(Boolean);
  }
  if (mode === 'fullInclude') {
    if (looseForFullInclude.length === 0) return true;
    return looseForFullInclude.every(Boolean);
  }
  if (mode === 'equal') {
    if (strictAll.length === 0) return true;
    return strictAll.every(Boolean);
  }
  return looseForPartial.some(Boolean);
}

/** 高级检索：名称 / ID / 区域，与普检相同的四种匹配语义（按词） */
function advancedFilterRow(p: PolicyRow, qLower: string, matchMode: SearchParams['matchMode']): boolean {
  const mode = normalizeMatchMode(matchMode);
  const name = p.name.toLowerCase();
  const id = p.id.toLowerCase();
  const sz = p.srcZone.toLowerCase();
  const dz = p.dstZone.toLowerCase();
  const combined = `${name} ${id} ${sz} ${dz}`;
  const tokens = tokenizeQuery(qLower);
  if (!tokens.length) return true;

  const ql = qLower.trim().toLowerCase();
  const strictNameId = name === ql || id === ql;
  const looseAny = tokens.some(
    (t) => name.includes(t) || id.includes(t) || sz.includes(t) || dz.includes(t)
  );
  const looseAll = tokens.every((t) => combined.includes(t));

  if (mode === 'equal') return strictNameId;
  if (mode === 'exclude') return !looseAll;
  if (mode === 'fullInclude') return looseAll;
  return looseAny;
}

function filterPolicies(list: PolicyRow[], params: SearchParams): PolicyRow[] {
  let result = [...list];

  if (params.deviceIds?.length) {
    result = result.filter((p) => params.deviceIds!.includes(p.deviceId));
  }

  const matchMode = normalizeMatchMode(params.matchMode);

  if (params.searchMode === 'normal') {
    const kw = (params.normalKeyword ?? '').trim();
    const segHas = (params.normalSegmentValues ?? []).some((s) => (s ?? '').trim());
    const legacy = params.normalQueryText?.trim();
    if (kw || segHas) {
      result = result.filter((p) => rowMatchesNormalStructured(p, params));
    } else if (legacy) {
      result = result.filter((p) => rowMatchesNormalQuery(p, legacy, matchMode));
    }
  } else if (params.queryText?.trim() && (params.searchMode === 'advanced' || params.searchMode == null)) {
    const q = params.queryText.trim().toLowerCase();
    result = result.filter((p) => advancedFilterRow(p, q, matchMode));
  } else if (params.normalQueryText?.trim()) {
    result = result.filter((p) => rowMatchesNormalQuery(p, params.normalQueryText!.trim(), matchMode));
  } else if (params.policyNameOrId?.trim()) {
    result = result.filter((p) => rowMatchesNormalQuery(p, params.policyNameOrId!.trim(), matchMode));
  }

  if (params.anyMode === 'include') {
    result = result.filter((p) => p.containsAny);
  } else if (params.anyMode === 'exclude') {
    result = result.filter((p) => !p.containsAny);
  }

  if (params.tagFilters?.length) {
    result = result.filter((p) =>
      params.tagFilters!.some((f) => {
        if (f.category === 'lifecycle') return p.lifecycleFlags.includes(f.key);
        if (f.category === 'quality') return getEffectiveQualityFlags(p).includes(f.key);
        if (f.category === 'risk') return (p.riskFlags ?? []).includes(f.key);
        if (f.category === 'business') return p.tags.includes(f.label);
        return false;
      })
    );
  }

  return result;
}

function computeTagStatsForItems(items: PolicyRow[]): TagStats {
  const out: TagStats = {
    lifecycle: {},
    quality: {},
    risk: {},
    business: {},
  };

  const real = items.filter((p) => p.id);
  const inc = (m: Record<string, number>, k: string) => {
    if (!k) return;
    m[k] = (m[k] ?? 0) + 1;
  };

  for (const p of real) {
    for (const k of p.lifecycleFlags ?? []) inc(out.lifecycle, k);
    for (const k of getEffectiveQualityFlags(p)) inc(out.quality, k);
    for (const k of p.riskFlags ?? []) inc(out.risk, k);
    for (const t of p.tags ?? []) inc(out.business, t);
  }

  // 保持 key 至少存在（便于前端 checkbox 展示）
  for (const k of Object.keys(mockTagStats.lifecycle)) out.lifecycle[k] = out.lifecycle[k] ?? 0;
  for (const k of Object.keys(mockTagStats.quality)) out.quality[k] = out.quality[k] ?? 0;
  for (const k of Object.keys(mockTagStats.risk)) out.risk[k] = out.risk[k] ?? 0;
  for (const k of Object.keys(mockTagStats.business)) out.business[k] = out.business[k] ?? 0;

  return out;
}

function ipInField(ip: string, hay: string): boolean {
  if (!ip || !hay) return false;
  return hay.toLowerCase().includes(ip.toLowerCase());
}

function hasSnatNatInfo(p: PolicyRow): boolean {
  // Keep tag hit criteria consistent with NAT column visibility:
  // SNAT line is shown only when snatSourceIps has data.
  return (p.snatSourceIps?.length ?? 0) > 0;
}

function hasDnatNatInfo(p: PolicyRow): boolean {
  // Keep tag hit criteria consistent with NAT column visibility:
  // DNAT line is shown only when dnatDest has data.
  return !!(p.dnatDest && p.dnatDest.length > 0);
}

/** 条件分布：IP 泛搜 / 仅源 / 仅目的（与检索对象 + 分段输入组合有关） */
export type NormalFieldDistMode = 'generic-ip' | 'src-only' | 'dst-only' | null;

export interface NormalFieldStatItem {
  label: string;
  count: number;
  /** 为 false 时不展示数量（仅展示命中维度） */
  showCount?: boolean;
}

export function resolveNormalFieldDistributionMode(
  target: NormalSearchTarget,
  segments: string[],
  keyword: string
): NormalFieldDistMode {
  const kw = keyword.trim();
  const s = segments.map((x) => (x ?? '').trim());
  if (kw) return null;

  const only = (idx: number) => Boolean(s[idx]) && s.every((v, i) => i === idx || !v);

  if (target === 'ip_port') {
    if (s[0] && IPv4_CHUNK.test(s[0]) && !s[1]) return 'generic-ip';
  }
  if (target === 'src_dst_dstport') {
    if (only(0) && s[0] && IPv4_CHUNK.test(s[0])) return 'src-only';
    if (only(1) && s[1] && IPv4_CHUNK.test(s[1])) return 'dst-only';
  }
  if (target === 'dstip_dstport') {
    if (only(0) && s[0] && IPv4_CHUNK.test(s[0]) && !s[1]) return 'dst-only';
  }
  return null;
}

function computeNormalFieldStatsLegacy(rows: PolicyRow[], query: string): NormalFieldStatItem[] {
  const q = query.trim();
  if (!q) return [];

  const looksLikeIp = IPv4_CHUNK.test(q);
  const stats: NormalFieldStatItem[] = [];

  if (looksLikeIp) {
    const ip = q.match(IPv4_CHUNK)?.[0] ?? q;
    let src = 0;
    let dst = 0;
    let snat = 0;
    let dnat = 0;
    for (const p of rows) {
      const srcHit = (p.srcIp ?? []).some((x) => ipInField(ip, x));
      const dstHit = (p.dstIp ?? []).some((x) => ipInField(ip, x));
      const snatHit =
        hasSnatNatInfo(p) ? ipInField(ip, (p.snatSourceIps ?? []).join(' ')) : false;
      const dnatHit =
        hasDnatNatInfo(p) ? ipInField(ip, p.dnatDest ?? '') : false;
      if (srcHit) src++;
      if (dstHit) dst++;
      if (snatHit) snat++;
      if (dnatHit) dnat++;
    }
    if (src) stats.push({ label: '源IP', count: src });
    if (dst) stats.push({ label: '目的IP', count: dst });
    if (snat) stats.push({ label: 'SNAT', count: snat });
    if (dnat) stats.push({ label: 'DNAT', count: dnat });
    return stats;
  }

  const qLower = q.toLowerCase();
  const add = (label: string, fn: (p: PolicyRow) => string) => {
    let c = 0;
    for (const p of rows) {
      const s = fn(p);
      if (!s || String(s).trim() === '') continue;
      if (String(s).toLowerCase().includes(qLower)) c++;
    }
    if (c) stats.push({ label, count: c });
  };

  add('策略名称', (p) => p.name);
  add('策略ID', (p) => p.id);
  add('设备名', (p) => p.deviceName);
  add('设备IP', (p) => p.deviceIp ?? '');
  add('优先级', (p) => String(p.priority));
  add('动作', (p) => p.action);
  add('源区域', (p) => p.srcZone);
  add('目的区域', (p) => p.dstZone);
  add('源IP', (p) => (p.srcIp ?? []).join(' '));
  add('目的IP', (p) => (p.dstIp ?? []).join(' '));
  add('端口/服务', (p) => (p.service ?? []).join(' '));
  add('专线', (p) => (p.lines ?? []).join(' '));
  add('标签', (p) => (p.tags ?? []).join(' '));
  add('档案', (p) => p.archive ?? '');
  add('备注', (p) => p.remark ?? '');

  return stats.sort((a, b) => b.count - a.count);
}

/** 普通检索：条件分布（结构化 + 关键字） */
export function computeNormalFieldStats(
  rows: PolicyRow[],
  ctx: { target: NormalSearchTarget; segments: string[]; keyword: string }
): NormalFieldStatItem[] {
  const mode = resolveNormalFieldDistributionMode(ctx.target, ctx.segments, ctx.keyword);

  const pushDimIfHit = (labels: readonly string[], ip: string): NormalFieldStatItem[] => {
    const out: NormalFieldStatItem[] = [];
    for (const lab of labels) {
      let hit = false;
      for (const p of rows) {
        if (policyRowMatchesFieldLabel(p, lab, ip)) {
          hit = true;
          break;
        }
      }
      if (hit) out.push({ label: lab, count: 0, showCount: false });
    }
    return out;
  };

  if (mode === 'generic-ip') {
    const ip = (ctx.segments[0] ?? '').match(IPv4_CHUNK)?.[0] ?? ctx.segments[0] ?? '';
    return pushDimIfHit(['源IP', '目的IP', 'SNAT', 'DNAT'], ip);
  }
  if (mode === 'src-only') {
    const ip = (ctx.segments[0] ?? '').match(IPv4_CHUNK)?.[0] ?? ctx.segments[0] ?? '';
    return pushDimIfHit(['源IP', 'SNAT'], ip);
  }
  if (mode === 'dst-only') {
    const seg = ctx.target === 'dstip_dstport' ? ctx.segments[0] : ctx.segments[1];
    const ip = (seg ?? '').match(IPv4_CHUNK)?.[0] ?? seg ?? '';
    return pushDimIfHit(['目的IP', 'DNAT'], ip);
  }

  const q = [ctx.keyword, ...ctx.segments].map((x) => (x ?? '').trim()).filter(Boolean).join(' ').trim();
  return computeNormalFieldStatsLegacy(rows, q);
}

/** 判断某行在指定「条件分布」字段上是否命中当前检索词（用于点击分布标签过滤列表） */
export function policyRowMatchesFieldLabel(row: PolicyRow, label: string, query: string): boolean {
  const q = query.trim();
  if (!q) return true;

  const looksLikeIp = IPv4_CHUNK.test(q);
  const ip = q.match(IPv4_CHUNK)?.[0] ?? q;

  if (looksLikeIp) {
    if (label === '源IP') return (row.srcIp ?? []).some((x) => ipInField(ip, x));
    if (label === '目的IP') return (row.dstIp ?? []).some((x) => ipInField(ip, x));
    if (label === 'SNAT') {
      if (!hasSnatNatInfo(row)) return false;
      return ipInField(ip, (row.snatSourceIps ?? []).join(' '));
    }
    if (label === 'DNAT') {
      if (!hasDnatNatInfo(row)) return false;
      return ipInField(ip, row.dnatDest ?? '');
    }
    return false;
  }

  const qLower = q.toLowerCase();
  const map: Record<string, (p: PolicyRow) => string> = {
    策略名称: (p) => p.name,
    策略ID: (p) => p.id,
    设备名: (p) => p.deviceName,
    设备IP: (p) => p.deviceIp ?? '',
    优先级: (p) => String(p.priority),
    动作: (p) => p.action,
    源区域: (p) => p.srcZone,
    目的区域: (p) => p.dstZone,
    源IP: (p) => (p.srcIp ?? []).join(' '),
    目的IP: (p) => (p.dstIp ?? []).join(' '),
    '端口/服务': (p) => (p.service ?? []).join(' '),
    专线: (p) => (p.lines ?? []).join(' '),
    标签: (p) => (p.tags ?? []).join(' '),
    档案: (p) => p.archive ?? '',
    备注: (p) => p.remark ?? '',
  };
  const fn = map[label];
  if (!fn) return false;
  const s = fn(row);
  if (!s || String(s).trim() === '') return false;
  return String(s).toLowerCase().includes(qLower);
}

/** 模拟搜索接口 */
export function searchPolicies(params: SearchParams): {
  items: PolicyRow[];
  total: number;
  tagStats: TagStats;
} {
  const items = filterPolicies(mockPolicies, params).map(toEffectivePolicyRow);
  return {
    items,
    total: items.length,
    tagStats: computeTagStatsForItems(items),
  };
}
