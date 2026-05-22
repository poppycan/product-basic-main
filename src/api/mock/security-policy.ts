/**
 * 安全策略页面 - Mock 数据与本地过滤逻辑
 * 用于开发阶段预览，后续可替换为真实 API
 */

import type {
  AnyMode,
  DeviceGroup,
  PolicyRow,
  TagStats,
  SearchParams,
  NatRule,
  NormalSearchTarget,
  NormalCompareOp,
  SecurityPolicyExtraFilters,
  SecurityPolicyScoreLevelKey,
  SecurityPolicyScoreLevelSetting,
  SecurityPolicyScoreSettings,
  SecurityPolicyScoreTypeKey,
  SecurityPolicyScoreReportItem,
} from '@/types/security-policy';
import { mockInterfaceRoutes } from '@/api/mock/device-interface-route';

const SCORE_SETTINGS_STORAGE_KEY = 'securityPolicy.scoreSettings';
const SCORE_LEVEL_ORDER: SecurityPolicyScoreLevelKey[] = ['veryBad', 'bad', 'normal', 'excellent'];
const EDITABLE_SCORE_LEVEL_KEYS: Array<Exclude<SecurityPolicyScoreLevelKey, 'excellent'>> = [
  'veryBad',
  'bad',
  'normal',
];

type SecurityPolicyScoreTypeMeta = {
  label: string;
  description: string;
  suggestion: string;
};

export const SECURITY_POLICY_SCORE_LEVEL_META: Record<SecurityPolicyScoreLevelKey, {
  label: string;
  score: number;
  description: string;
  color: 'danger' | 'warning' | 'success';
}> = {
  veryBad: {
    label: '高风险',
    score: 30,
    description: '已经构成越权、暴露、合规违规或策略失控，必须优先处理。',
    color: 'danger',
  },
  bad: {
    label: '中风险',
    score: 60,
    description: '已影响策略有效性、可审计性或配置正确性，需要尽快整改。',
    color: 'danger',
  },
  normal: {
    label: '低风险',
    score: 80,
    description: '更多是治理优化项，短期不一定造成事故，但会持续拉低策略质量。',
    color: 'warning',
  },
  excellent: {
    label: '无风险',
    score: 100,
    description: '未命中任何已定义问题项，或暂未纳入分级的类型默认落到无风险。',
    color: 'success',
  },
};

export const SECURITY_POLICY_SCORE_TYPE_META: Record<SecurityPolicyScoreTypeKey, SecurityPolicyScoreTypeMeta> = {
  redundant: {
    label: '冗余',
    description: '区域和动作完全相同，且当前策略被上位策略条件全集覆盖。',
    suggestion: '由上位策略覆盖，建议优先清理。',
  },
  noRoute: {
    label: '无路由',
    description: '策略目的 IP 未命中设备接口路由表的目标网络范围。',
    suggestion: '补齐路由信息或清理无效访问策略。',
  },
  conflict: {
    label: '冲突',
    description: '区域相同、动作相反、条件存在交集但互不包含。',
    suggestion: '明确业务意图后拆分条件集合，避免策略互相冲突。',
  },
  hidden: {
    label: '隐藏',
    description: '策略被上位策略完全覆盖，导致自身无法命中。',
    suggestion: '调整顺序或拆分上位策略，避免隐藏命中。',
  },
  duplicate: {
    label: '重复',
    description: '源域、目的域、源 IP、目的 IP、服务、动作完全相同。',
    suggestion: '保留一条主策略，其余重复策略清理。',
  },
  emptyZone: {
    label: '空区域',
    description: '源区域或目的区域为空，策略上下文不完整。',
    suggestion: '补齐区域信息，无法确认业务时建议删除。',
  },
  emptyObject: {
    label: '空对象',
    description: '策略引用的地址、服务或时间对象内容为空。',
    suggestion: '补齐对象成员或清理无效策略。',
  },
  disabled: {
    label: '已停用',
    description: '策略当前处于停用状态。',
    suggestion: '确认是否仍有业务需求，无需求建议删除。',
  },
  expired: {
    label: '已过期',
    description: '策略引用的时间对象已过有效期。',
    suggestion: '无持续需求建议删除，有需求则更新有效期。',
  },
  matrixViolation: {
    label: '矩阵访问违规',
    description: '不符合访问矩阵或合规访问规则。',
    suggestion: '按访问矩阵整改，无法合规时应及时下线。',
  },
  highRiskPort: {
    label: '高危端口',
    description: '策略放通高危端口，存在暴露风险。',
    suggestion: '优先替换高危端口或补充防护后再保留。',
  },
  broadPolicy: {
    label: '宽泛',
    description: '源、目的或服务范围过大，授权边界不清晰。',
    suggestion: '按最小权限原则收敛访问范围。',
  },
  containsAny: {
    label: '含any',
    description: '策略源、目的或服务中包含 any。',
    suggestion: '拆分为最小必要范围，避免一条策略覆盖过广。',
  },
  remarkEmpty: {
    label: '备注为空',
    description: '缺少可用于审计追踪的备注信息。',
    suggestion: '补充备注、用途和责任信息。',
  },
  logDisabled: {
    label: '日志未启用',
    description: '策略未开启日志，影响审计与排障。',
    suggestion: '建议启用日志，保留命中审计记录。',
  },
  lowHit: {
    label: '低命中',
    description: '统计周期内命中率长期偏低，策略价值有限。',
    suggestion: '结合业务确认后收敛条件或下线。',
  },
  noHit: {
    label: '无命中',
    description: '统计周期内无命中记录，策略可能已无业务使用。',
    suggestion: '优先确认是否还需保留，无需求建议清理。',
  },
  mergeable: {
    label: '可合并',
    description: '策略之间仅少量条件不同，具备合并空间。',
    suggestion: '合并同类规则，减少维护成本。',
  },
};

const DEFAULT_SECURITY_POLICY_SCORE_SETTINGS: SecurityPolicyScoreSettings = {
  veryBad: {
    key: 'veryBad',
    label: SECURITY_POLICY_SCORE_LEVEL_META.veryBad.label,
    score: SECURITY_POLICY_SCORE_LEVEL_META.veryBad.score,
    description: SECURITY_POLICY_SCORE_LEVEL_META.veryBad.description,
    selectedTypes: ['matrixViolation', 'highRiskPort', 'conflict'],
  },
  bad: {
    key: 'bad',
    label: SECURITY_POLICY_SCORE_LEVEL_META.bad.label,
    score: SECURITY_POLICY_SCORE_LEVEL_META.bad.score,
    description: SECURITY_POLICY_SCORE_LEVEL_META.bad.description,
    selectedTypes: ['broadPolicy', 'containsAny', 'expired', 'noRoute', 'hidden', 'emptyZone', 'emptyObject', 'logDisabled', 'noHit'],
  },
  normal: {
    key: 'normal',
    label: SECURITY_POLICY_SCORE_LEVEL_META.normal.label,
    score: SECURITY_POLICY_SCORE_LEVEL_META.normal.score,
    description: SECURITY_POLICY_SCORE_LEVEL_META.normal.description,
    selectedTypes: ['redundant', 'duplicate', 'disabled', 'remarkEmpty', 'lowHit', 'mergeable'],
  },
};

type LegacySecurityPolicyScoreSettings = Partial<SecurityPolicyScoreSettings> & {
  quality?: unknown;
  effectiveness?: unknown;
  risk?: unknown;
  lowHit?: unknown;
  scoreLevelThresholds?: unknown;
  lowScoreThreshold?: number;
};

function cloneScoreSettings(settings: SecurityPolicyScoreSettings): SecurityPolicyScoreSettings {
  return JSON.parse(JSON.stringify(settings)) as SecurityPolicyScoreSettings;
}

function sanitizeSelectedTypes(
  selectedTypes: SecurityPolicyScoreTypeKey[] | undefined,
  fallback: SecurityPolicyScoreTypeKey[]
): SecurityPolicyScoreTypeKey[] {
  const filtered = (selectedTypes ?? []).filter((key): key is SecurityPolicyScoreTypeKey => key in SECURITY_POLICY_SCORE_TYPE_META);
  return filtered.length ? Array.from(new Set(filtered)) : [...fallback];
}

function sanitizeLevelSettings(
  key: Exclude<SecurityPolicyScoreLevelKey, 'excellent'>,
  settings: Partial<SecurityPolicyScoreLevelSetting> | undefined,
  fallback: SecurityPolicyScoreLevelSetting
): SecurityPolicyScoreLevelSetting {
  if (!settings || typeof settings !== 'object') {
    return { ...fallback, selectedTypes: [...fallback.selectedTypes] };
  }
  const meta = SECURITY_POLICY_SCORE_LEVEL_META[key];
  return {
    key,
    label: meta.label,
    score: meta.score,
    description: meta.description,
    selectedTypes: sanitizeSelectedTypes(settings.selectedTypes, fallback.selectedTypes),
  };
}

function sanitizeScoreSettings(input?: LegacySecurityPolicyScoreSettings): SecurityPolicyScoreSettings {
  return {
    veryBad: sanitizeLevelSettings('veryBad', input?.veryBad, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.veryBad),
    bad: sanitizeLevelSettings('bad', input?.bad, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.bad),
    normal: sanitizeLevelSettings('normal', input?.normal, DEFAULT_SECURITY_POLICY_SCORE_SETTINGS.normal),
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
    policyGroupTitle: 'Web服务组',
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
    name: 'deny-web-subset',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    enabled: true,
    priority: 6,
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
    tags: ['冗余策略', '对比样例'],
    policyGroupTitle: '数据库访问组',
    lifecycleFlags: [],
    qualityFlags: ['redundant'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06521',
    name: 'deny-web-superset',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    enabled: true,
    priority: 5,
    action: 'deny',
    srcZone: 'trust',
    srcIp: ['192.168.10.0/24'],
    dstZone: 'untrust',
    dstIp: ['110.1.1.0/24'],
    service: ['TCP_80', 'UDP_90', 'TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线001'],
    policyGroupTitle: '远程管理组',
    archive: '远程管理｜冗余覆盖上位策略｜申请人：李莉丝｜负责人：章三｜工单：inc-2044｜执行人：王武/2026-04-23',
    remark: '冗余样例：该策略条件集合覆盖 deny-web-subset',
    remarkFlags: {},
    hitCount: 26500,
    hitFirstTime: '2026-03-05 10:10',
    hitLastTime: '2026-03-08 16:20',
    tags: ['冗余策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['redundant'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06522',
    name: 'allow-db-partial',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 7,
    action: 'allow',
    srcZone: 'trust',
    srcIp: ['10.10.1.0/24'],
    dstZone: 'dmz',
    dstIp: ['172.16.20.10'],
    service: ['TCP_3306'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线010'],
    policyGroupTitle: '数据库访问组',
    archive: '财务系统｜访问数据库｜申请人：周一｜负责人：刘二｜工单：inc-3301｜执行人：赵九/2026-04-20',
    remark: '冲突样例A：允许策略',
    remarkFlags: {},
    hitCount: 420,
    hitFirstTime: '2026-04-20 09:00',
    hitLastTime: '2026-04-30 18:20',
    tags: ['冲突策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['conflict'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06523',
    name: 'deny-db-overlap',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 8,
    action: 'deny',
    srcZone: 'trust',
    srcIp: ['10.10.1.128/25'],
    dstZone: 'dmz',
    dstIp: ['172.16.20.10'],
    service: ['TCP_3306'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线010'],
    archive: '财务系统｜访问数据库｜申请人：周一｜负责人：刘二｜工单：inc-3302｜执行人：赵九/2026-04-20',
    remark: '冲突样例B：与 allow-db-partial 条件有交集且动作相反',
    remarkFlags: {},
    hitCount: 160,
    hitFirstTime: '2026-04-21 10:15',
    hitLastTime: '2026-04-29 13:40',
    tags: ['冲突策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['conflict'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06524',
    name: 'deny-ssh-broad',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    enabled: true,
    priority: 2,
    action: 'deny',
    srcZone: 'office',
    srcIp: ['192.168.50.0/24'],
    dstZone: 'server',
    dstIp: ['10.20.1.10'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线020'],
    archive: '运维系统｜SSH管控｜申请人：吴三｜负责人：钱四｜工单：inc-3601｜执行人：孙十/2026-04-22',
    remark: '隐藏样例A：上位 deny 规则',
    remarkFlags: {},
    hitCount: 1200,
    hitFirstTime: '2026-04-10 08:20',
    hitLastTime: '2026-05-01 21:10',
    tags: ['隐藏拒绝', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['hidden'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06525',
    name: 'allow-ssh-narrow',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    enabled: true,
    priority: 3,
    action: 'allow',
    srcZone: 'office',
    srcIp: ['192.168.50.10'],
    dstZone: 'server',
    dstIp: ['10.20.1.10'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线020'],
    archive: '运维系统｜SSH管控｜申请人：吴三｜负责人：钱四｜工单：inc-3602｜执行人：孙十/2026-04-22',
    remark: '隐藏样例B：被 deny-ssh-broad 完全覆盖',
    remarkFlags: {},
    hitCount: 2,
    hitFirstTime: '2026-04-22 14:10',
    hitLastTime: '2026-04-22 14:12',
    tags: ['隐藏拒绝', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['hidden'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06526',
    name: 'allow-oracle-main',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    enabled: true,
    priority: 11,
    action: 'allow',
    srcZone: 'prod',
    srcIp: ['10.30.1.10'],
    dstZone: 'db',
    dstIp: ['10.40.1.20'],
    service: ['TCP_1521'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线030'],
    archive: '数据库访问｜Oracle 主策略｜申请人：郑一｜负责人：蒋二｜工单：inc-3901｜执行人：沈六/2026-04-25',
    remark: '重复样例A',
    remarkFlags: {},
    hitCount: 860,
    hitFirstTime: '2026-04-01 08:00',
    hitLastTime: '2026-05-02 09:30',
    tags: ['重复策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['duplicate'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06527',
    name: 'allow-oracle-copy',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    enabled: true,
    priority: 12,
    action: 'allow',
    srcZone: 'prod',
    srcIp: ['10.30.1.10'],
    dstZone: 'db',
    dstIp: ['10.40.1.20'],
    service: ['TCP_1521'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线030'],
    archive: '数据库访问｜Oracle 复制策略｜申请人：郑一｜负责人：蒋二｜工单：inc-3902｜执行人：沈六/2026-04-25',
    remark: '重复样例B：字段与 allow-oracle-main 完全一致',
    remarkFlags: {},
    hitCount: 850,
    hitFirstTime: '2026-04-01 08:05',
    hitLastTime: '2026-05-02 09:31',
    tags: ['重复策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['duplicate'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06528',
    name: 'allow-pg-5432',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 13,
    action: 'allow',
    srcZone: 'app',
    srcIp: ['10.60.1.10'],
    dstZone: 'db',
    dstIp: ['10.70.1.20'],
    service: ['TCP_5432'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线040'],
    archive: '应用访问｜PostgreSQL 主端口｜申请人：高一｜负责人：林二｜工单：inc-4201｜执行人：冯七/2026-04-28',
    remark: '可合并样例A：与 06529 仅服务端口不同',
    remarkFlags: {},
    hitCount: 310,
    hitFirstTime: '2026-04-28 09:20',
    hitLastTime: '2026-05-03 11:00',
    tags: ['可合并策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['mergeable'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06529',
    name: 'allow-pg-5433',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 14,
    action: 'allow',
    srcZone: 'app',
    srcIp: ['10.60.1.10'],
    dstZone: 'db',
    dstIp: ['10.70.1.20'],
    service: ['TCP_5433'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线040'],
    archive: '应用访问｜PostgreSQL 备用端口｜申请人：高一｜负责人：林二｜工单：inc-4202｜执行人：冯七/2026-04-28',
    remark: '可合并样例B：与 06528 仅服务维度不同',
    remarkFlags: {},
    hitCount: 220,
    hitFirstTime: '2026-04-28 09:30',
    hitLastTime: '2026-05-03 11:05',
    tags: ['可合并策略', '对比样例'],
    lifecycleFlags: [],
    qualityFlags: ['mergeable'],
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
    policyGroupTitle: '遗留策略组',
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
    id: '06530',
    name: 'allow-legacy-lowhit',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    enabled: true,
    priority: 20,
    action: 'allow',
    srcZone: 'legacy',
    srcIp: ['172.19.1.0/24'],
    dstZone: 'legacy-db',
    dstIp: ['172.19.8.10'],
    service: ['TCP_1433'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '老系统｜低频访问数据库｜申请人：何一｜负责人：宋二｜工单：inc-4501｜执行人：韩八/2026-04-30',
    remark: '低命中示例',
    remarkFlags: {},
    hitCount: 1,
    hitFirstTime: '2026-04-30 10:00',
    hitLastTime: '2026-04-30 10:00',
    tags: ['低命中'],
    lifecycleFlags: [],
    qualityFlags: ['lowHit'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06531',
    name: 'allow-empty-zone-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 21,
    action: 'allow',
    srcZone: '',
    srcIp: ['192.168.88.10'],
    dstZone: 'server',
    dstIp: ['10.80.10.10'],
    service: ['TCP_8080'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '运维系统｜区域信息异常样例｜申请人：齐一｜负责人：鲁二｜工单：inc-4601｜执行人：魏九/2026-05-01',
    remark: '空区域示例',
    remarkFlags: {},
    hitCount: 76,
    hitFirstTime: '2026-05-01 09:00',
    hitLastTime: '2026-05-03 12:20',
    tags: ['空区域'],
    lifecycleFlags: [],
    qualityFlags: ['emptyZone'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06532',
    name: 'allow-empty-object-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 22,
    action: 'allow',
    srcZone: 'trust',
    srcIp: ['OBJ_EMPTY_SRC'],
    srcIpObjectIps: { OBJ_EMPTY_SRC: [] },
    dstZone: 'server',
    dstIp: ['10.81.10.10'],
    service: ['TCP_8081'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '对象治理｜空对象样例｜申请人：卫一｜负责人：韩二｜工单：inc-4701｜执行人：朱十/2026-05-01',
    remark: '空对象示例：源对象成员为空',
    remarkFlags: {},
    hitCount: 0,
    hitFirstTime: '',
    hitLastTime: '',
    tags: ['空对象'],
    lifecycleFlags: [],
    qualityFlags: ['emptyObject'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06533',
    name: 'allow-matrix-violation-demo',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    enabled: true,
    priority: 23,
    action: 'allow',
    srcZone: 'office',
    srcIp: ['192.168.90.0/24'],
    dstZone: 'finance-db',
    dstIp: ['10.90.0.10'],
    service: ['TCP_1521'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '合规矩阵｜违规访问样例｜申请人：楚一｜负责人：秦二｜工单：inc-4801｜执行人：郑十/2026-05-02',
    remark: '矩阵访问违规示例',
    remarkFlags: {},
    hitCount: 56,
    hitFirstTime: '2026-05-02 10:00',
    hitLastTime: '2026-05-04 17:30',
    tags: ['矩阵访问违规'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['matrixViolation'],
    containsAny: false,
  },
  {
    id: '06534',
    name: 'allow-broad-policy-demo',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    enabled: true,
    priority: 24,
    action: 'allow',
    srcZone: 'any-zone',
    srcIp: ['0.0.0.0/0'],
    dstZone: 'any-zone',
    dstIp: ['10.0.0.0/8'],
    service: ['TCP_21', 'TCP_22', 'TCP_23', 'TCP_80', 'TCP_443', 'UDP_53'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '网络互访｜宽泛策略治理样例｜申请人：梁一｜负责人：韩二｜工单：inc-4901｜执行人：沈十一/2026-05-03',
    remark: '宽泛策略示例：源/目的范围与服务端口过大',
    remarkFlags: {},
    hitCount: 9800,
    hitFirstTime: '2026-03-15 08:30',
    hitLastTime: '2026-05-05 22:00',
    tags: ['宽泛策略'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['broadPolicy'],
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
  const snapshot = getPolicyScoreSnapshot(p);
  const parts: string[] = [
    p.name,
    p.id,
    p.deviceName,
    p.deviceIp ?? '',
    snapshot.scoreLevelLabel,
    String(snapshot.score),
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

  // partial：每个输入条件都必须与对应字段有交叉
  return looseAll;
}

const IPv4_CHUNK = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/;

/** 运算符仅在这些检索对象下生效（与产品约定一致） */
export function normalCompareOpEnabledForTarget(target: NormalSearchTarget | undefined): boolean {
  const t = target ?? 'ip_port';
  return (
    t === 'fixed_quad' ||
    t === 'ip_port' ||
    t === 'dstip_dstport' ||
    t === 'src_dst_dstport' ||
    t === 'id' ||
    t === 'priority'
  );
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

function buildPolicyIssueTypes(p: PolicyRow): SecurityPolicyScoreTypeKey[] {
  const types = new Set<SecurityPolicyScoreTypeKey>();
  for (const flag of p.qualityFlags ?? []) {
    if (flag === 'noRoute' || flag === 'lowScore') continue;
    if (flag in SECURITY_POLICY_SCORE_TYPE_META) {
      types.add(flag as SecurityPolicyScoreTypeKey);
    }
  }
  for (const flag of p.lifecycleFlags ?? []) {
    if (flag in SECURITY_POLICY_SCORE_TYPE_META) {
      types.add(flag as SecurityPolicyScoreTypeKey);
    }
  }
  for (const flag of p.riskFlags ?? []) {
    if (flag in SECURITY_POLICY_SCORE_TYPE_META) {
      types.add(flag as SecurityPolicyScoreTypeKey);
    }
  }
  if (isNoRoutePolicy(p)) types.add('noRoute');
  if ((p.qualityFlags ?? []).includes('lowHit')) types.add('lowHit');
  if ((p.hitCount ?? 0) <= 0) {
    types.add('noHit');
  }
  return [...types];
}

function getPolicyScoreSnapshot(p: PolicyRow) {
  const settings = currentScoreSettings;
  const issueTypes = buildPolicyIssueTypes(p);
  const matchedTypesByLevel: Record<SecurityPolicyScoreLevelKey, SecurityPolicyScoreTypeKey[]> = {
    veryBad: [],
    bad: [],
    normal: [],
    excellent: [],
  };

  for (const typeKey of issueTypes) {
    const level = EDITABLE_SCORE_LEVEL_KEYS.find((scoreLevelKey) =>
      settings[scoreLevelKey].selectedTypes.includes(typeKey)
    );
    if (level) {
      matchedTypesByLevel[level].push(typeKey);
    }
  }

  const scoreLevel = SCORE_LEVEL_ORDER.find((level) => matchedTypesByLevel[level].length > 0) ?? 'excellent';
  const scoreMeta = SECURITY_POLICY_SCORE_LEVEL_META[scoreLevel];
  const matchedTypes =
    scoreLevel === 'excellent'
      ? []
      : SCORE_LEVEL_ORDER.flatMap((level) => matchedTypesByLevel[level]);
  const scoreReportItems: SecurityPolicyScoreReportItem[] = matchedTypes.map((typeKey) => {
    const levelKey = EDITABLE_SCORE_LEVEL_KEYS.find((candidate) => settings[candidate].selectedTypes.includes(typeKey)) ?? 'excellent';
    const levelMeta = SECURITY_POLICY_SCORE_LEVEL_META[levelKey];
    const typeMeta = SECURITY_POLICY_SCORE_TYPE_META[typeKey];
    return {
      typeKey,
      typeLabel: typeMeta.label,
      levelKey,
      levelLabel: levelMeta.label,
      score: levelMeta.score,
      description: typeMeta.description,
      suggestion: typeMeta.suggestion,
    };
  });

  return {
    score: scoreMeta.score,
    scoreLevel,
    scoreLevelLabel: scoreMeta.label,
    matchedTypes,
    scoreReportItems,
  } as const;
}

function getEffectiveQualityFlags(p: PolicyRow): string[] {
  const flags = (p.qualityFlags ?? []).filter((flag) => flag !== 'noRoute' && flag !== 'lowScore');
  if (isNoRoutePolicy(p)) flags.push('noRoute');
  if (getPolicyScoreSnapshot(p).scoreLevel === 'veryBad') flags.push('lowScore');
  return flags;
}

function toEffectivePolicyRow(p: PolicyRow): PolicyRow {
  const snapshot = getPolicyScoreSnapshot(p);
  return {
    ...p,
    qualityFlags: getEffectiveQualityFlags(p),
    score: snapshot.score,
    scoreLevel: snapshot.scoreLevel,
    scoreLevelLabel: snapshot.scoreLevelLabel,
    scoreMatchedTypes: snapshot.matchedTypes,
    scoreReportItems: snapshot.scoreReportItems,
    hitPolicyRate: p.hitCount > 0 ? Math.min(100, Math.round(p.hitCount / (p.hitCount + Math.floor(Math.random() * 100) + 1) * 100)) : undefined,
    hitSrcRate: p.hitCount > 0 ? Math.round(Math.random() * 100) : undefined,
    hitDstRate: p.hitCount > 0 ? Math.round(Math.random() * 100) : undefined,
    hitSvcRate: p.hitCount > 0 ? Math.round(Math.random() * 100) : undefined,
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

function isAnyIpToken(value: string): boolean {
  return value.trim().toLowerCase() === 'any';
}

function listHasAnyIp(list: string[]): boolean {
  return list.some((item) => isAnyIpToken(item));
}

function ipLooseInRow(ip: string, src: string[], dst: string[], anyMode: AnyMode = ''): boolean {
  return ipLooseInLists(ip, [src, dst], anyMode);
}
function ipLooseInLists(ip: string, lists: string[][], anyMode: AnyMode = ''): boolean {
  const explicitMatch = lists.some((list) => list.some((x) => !isAnyIpToken(x) && ipInField(ip, x)));
  if (explicitMatch) return true;
  if (anyMode === 'include') {
    return lists.some((list) => listHasAnyIp(list));
  }
  return false;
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
  const anyMode = params.anyMode ?? '';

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
        loose.push(ipLooseInRow(ip, p.srcIp ?? [], p.dstIp ?? [], anyMode));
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
        loose.push(ipLooseInLists(dip, [p.dstIp ?? []], anyMode));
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
        loose.push(ipLooseInLists(sip, [p.srcIp ?? []], anyMode));
        strict.push(ipExactInList(sip, p.srcIp ?? []));
      }
      if (dip) {
        loose.push(ipLooseInLists(dip, [p.dstIp ?? []], anyMode));
        strict.push(ipExactInList(dip, p.dstIp ?? []));
      }
      if (port) {
        loose.push(portSegmentLoose(p, port, op));
        strict.push(portSegmentStrict(p, port, op));
      }
      break;
    }
    case 'fixed_quad': {
      const ip0 = segs[0] ?? '';
      const sip = segs[1] ?? '';
      const dip = segs[2] ?? '';
      const port = segs[3] ?? '';
      if (ip0) {
        loose.push(ipLooseInRow(ip0, p.srcIp ?? [], p.dstIp ?? [], anyMode));
        strict.push(ipStrictInRow(ip0, p.srcIp ?? [], p.dstIp ?? []));
      }
      if (sip) {
        loose.push(ipLooseInLists(sip, [p.srcIp ?? []], anyMode));
        strict.push(ipExactInList(sip, p.srcIp ?? []));
      }
      if (dip) {
        loose.push(ipLooseInLists(dip, [p.dstIp ?? []], anyMode));
        strict.push(ipExactInList(dip, p.dstIp ?? []));
      }
      if (port) {
        loose.push(portSegmentLoose(p, port, ''));
        strict.push(portSegmentStrict(p, port, ''));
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
    case 'scoreLevel':
      if (segs[0]) pushText(p.scoreLevelLabel ?? getPolicyScoreSnapshot(p).scoreLevelLabel, segs[0]);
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
    // 部分匹配：每个已填写条件都必须与对应字段有交叉（AND），而非任一命中即可（OR）
    return looseForPartial.every(Boolean);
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
  return looseForPartial.every(Boolean);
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
  const looseAll = tokens.every((t) => combined.includes(t));

  if (mode === 'equal') return strictNameId;
  if (mode === 'exclude') return !looseAll;
  if (mode === 'fullInclude') return looseAll;
  // partial：每个输入条件都必须与对应字段有交叉
  return looseAll;
}

/** 更多弹窗：是否至少有一项有值 */
export function extraFiltersHasAny(f: SecurityPolicyExtraFilters | undefined): boolean {
  if (!f) return false;
  if (f.policyId?.trim()) return true;
  if (f.policyName?.trim()) return true;
  if (f.scoreLevelLabel) return true;
  if (f.priority?.trim()) return true;
  if (f.srcZones?.length) return true;
  if (f.dstZones?.length) return true;
  if (f.srcObjects?.length) return true;
  if (f.dstObjects?.length) return true;
  if (f.serviceObjects?.length) return true;
  if (f.action) return true;
  if (f.optimizeType?.trim()) return true;
  if (f.status) return true;
  if (f.archive?.trim()) return true;
  return false;
}

function rowMatchesExtraFilters(p: PolicyRow, f: SecurityPolicyExtraFilters): boolean {
  if (f.policyId?.trim() && !textIncludes(p.id, f.policyId.trim())) return false;
  if (f.policyName?.trim() && !textIncludes(p.name, f.policyName.trim())) return false;
  if (f.scoreLevelLabel) {
    const lab = p.scoreLevelLabel ?? '';
    if (lab !== f.scoreLevelLabel) return false;
  }
  if (f.priority?.trim()) {
    const pr = String(p.priority);
    if (!textIncludes(pr, f.priority.trim()) && pr !== f.priority.trim()) return false;
  }
  if (f.srcZones?.length && !f.srcZones.includes(p.srcZone)) return false;
  if (f.dstZones?.length && !f.dstZones.includes(p.dstZone)) return false;
  const srcList = p.srcIp ?? [];
  if (f.srcObjects?.length) {
    const hit = f.srcObjects.some((sel) => srcList.some((cell) => textIncludes(cell, sel) || cell === sel));
    if (!hit) return false;
  }
  const dstList = p.dstIp ?? [];
  if (f.dstObjects?.length) {
    const hit = f.dstObjects.some((sel) => dstList.some((cell) => textIncludes(cell, sel) || cell === sel));
    if (!hit) return false;
  }
  const svc = p.service ?? [];
  if (f.serviceObjects?.length) {
    const hit = f.serviceObjects.some((sel) => svc.some((cell) => textIncludes(cell, sel) || cell === sel));
    if (!hit) return false;
  }
  if (f.action === 'allow' && p.action !== 'allow') return false;
  if (f.action === 'deny' && p.action !== 'deny') return false;
  if (f.status === 'enabled' && !p.enabled) return false;
  if (f.status === 'disabled' && p.enabled) return false;
  if (f.optimizeType?.trim()) {
    const blob = [
      ...(p.qualityFlags ?? []),
      ...(p.riskFlags ?? []),
      ...(p.lifecycleFlags ?? []),
    ]
      .map((k) => SECURITY_POLICY_SCORE_TYPE_META[k as SecurityPolicyScoreTypeKey]?.label ?? k)
      .join(' ');
    if (!textIncludes(blob, f.optimizeType.trim())) return false;
  }
  if (f.archive?.trim() && !textIncludes(p.archive ?? '', f.archive.trim())) return false;
  return true;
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
    const extraOn = extraFiltersHasAny(params.extraFilters);
    if (kw || segHas) {
      result = result.filter((p) => rowMatchesNormalStructured(p, params));
    } else if (legacy) {
      result = result.filter((p) => rowMatchesNormalQuery(p, legacy, matchMode));
    }
    const extraFilters = params.extraFilters;
    if (extraOn && extraFilters) {
      result = result.filter((p) => rowMatchesExtraFilters(p, extraFilters));
    }
  } else if (params.queryText?.trim() && (params.searchMode === 'advanced' || params.searchMode == null)) {
    const q = params.queryText.trim().toLowerCase();
    result = result.filter((p) => advancedFilterRow(p, q, matchMode));
  } else if (params.normalQueryText?.trim()) {
    result = result.filter((p) => rowMatchesNormalQuery(p, params.normalQueryText!.trim(), matchMode));
  } else if (params.policyNameOrId?.trim()) {
    result = result.filter((p) => rowMatchesNormalQuery(p, params.policyNameOrId!.trim(), matchMode));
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
  add('等级', (p) => p.scoreLevelLabel ?? getPolicyScoreSnapshot(p).scoreLevelLabel);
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
    等级: (p) => p.scoreLevelLabel ?? getPolicyScoreSnapshot(p).scoreLevelLabel,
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
