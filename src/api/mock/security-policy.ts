/**
 * 安全策略页面 - Mock 数据与本地过滤逻辑
 * 用于开发阶段预览，后续可替换为真实 API
 */

import type {
  DeviceGroup,
  FirewallDevice,
  PolicyRow,
  TagStats,
  SearchParams,
  NormalSearchTarget,
  NormalCompareOp,
  SecurityPolicyScoreSettings,
  SecurityPolicyScoreLevelKey,
  SecurityPolicyScoreTypeKey,
  SecurityPolicyScoreReportItem,
  SecurityPolicyExtraFilters,
  NatRule,
  SuggestMatch,
  AdvancedExprNode,
} from '@/types/security-policy';
import { mockInterfaceRoutes } from '@/api/mock/device-interface-route';
import { mockAssets } from '@/api/mock/asset-inventory';
import { extractSingleIps, isIpInCidr, isIpInRange, isSingleIpv4 } from '@/utils/ip';

/** 补零 */
function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 生成相对当前时间偏移 N 天的 'YYYY-MM-DD HH:mm:ss'（用于演示「今日 / N天前」更新时间标签） */
function daysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** 配置更新时间标签示例设备（今日 / 2~8天前） */
function makeAgeDemoDevices(): FirewallDevice[] {
  const cases: Array<{ days: number; label: string }> = [
    { days: 0, label: '今日' },
    { days: 2, label: '2天前' },
    { days: 3, label: '3天前' },
    { days: 4, label: '4天前' },
    { days: 5, label: '5天前' },
    { days: 6, label: '6天前' },
    { days: 7, label: '7天前' },
    { days: 8, label: '8天前' },
  ];
  return cases.map((c, i) => {
    const ts = daysAgo(c.days);
    return {
      id: `fw-demo-age-${c.days}`,
      name: `更新时间·${c.label}`,
      ip: `10.99.2.${i + 1}`,
      model: '示例-更新时间',
      deviceType: 'firewall',
      brand: '示例',
      fetchMode: 'ssh',
      fetchModeLabel: 'SSH直连',
      collectCycle: '每日/次',
      location: '互联网边界',
      dnatMatchMode: '先dnat后匹配策略',
      webManage: 'https',
      complianceEnabled: false,
      backupEnabled: false,
      policyAnalysisEnabled: true,
      performanceEnabled: false,
      remark: `配置更新时间标签示例：${c.label}`,
      lastConfigUpdatedAt: ts,
      updatedAt: ts.slice(0, 16),
      createdAt: '2026-06-01 09:00',
      createdBy: 'admin',
      enabled: true,
      policyTotal: 10,
      problemCount: 0,
    };
  });
}

/** 设备树 Mock */
export const mockDeviceTree: DeviceGroup[] = [
  {
    id: 'group-1',
    name: '华东区',
    children: [
      {
        id: 'fw-1',
        name: 'FG-101C',
        ip: '10.0.1.101',
        model: '华为usg9580',
        deviceType: 'firewall',
        brand: '华为',
        fetchMode: 'ssh',
        fetchModeLabel: 'SSH直连',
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
        lastFetchSuccess: false,
        lastConfigUpdatedAt: '2026-05-25 08:30:00',
        updatedAt: '2026-03-11 10:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 150,
        problemCount: 3,
        abnormalCount: 2,
        accessDataLink: '链路-A-华东核心',
        syslogClientIp: '10.0.1.101',
        lastHitTime: '2026-07-22T11:30:00',
      },
      {
        id: 'fw-2',
        name: 'FG-102A',
        ip: '10.0.1.102',
        model: '华为usg9580',
        deviceType: 'firewall',
        brand: '华为',
        fetchMode: 'ssh',
        fetchModeLabel: 'SSH直连',
        collectCycle: '每周/次',
        location: '互联网边界',
        dnatMatchMode: '先匹配策略后dnat',
        webManage: 'https',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        accessDataLink: '链路-B-华东核心',
        syslogClientIp: '10.0.1.102',
        lastHitTime: '2026-07-21T16:45:00',
        hardwareVersion: 'HW-1.1',
        remark: '占位备注',
        lastConfigUpdatedAt: '2026-05-24 16:20:00',
        updatedAt: '2026-03-11 10:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: false,
        policyTotal: 88,
        problemCount: 1,
      },
      {
        id: 'fw-5',
        name: 'FG-核心-01',
        ip: '10.0.3.1',
        model: '华为usg9600',
        deviceType: 'firewall',
        brand: '华为',
        fetchMode: 'ssh',
        collectCycle: '每日/次',
        location: '内网核心',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        accessDataLink: '链路-C-内网核心',
        syslogClientIp: '10.0.3.1',
        lastHitTime: '2026-07-20T08:15:00',
        hardwareVersion: 'HW-3.0',
        remark: '核心防火墙，运行状态良好',
        lastConfigUpdatedAt: '2026-06-24 22:00:00',
        updatedAt: '2026-06-24 22:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 65,
        problemCount: 1,
        abnormalCount: 0,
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
        deviceType: 'firewall',
        brand: '华为',
        fetchMode: 'api',
        fetchModeLabel: 'AIP获取',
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
        lastConfigUpdatedAt: '2026-05-10 14:00:00',
        updatedAt: '2026-03-11 10:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 220,
        problemCount: 5,
        accessDataLink: '链路-D-华北区',
        syslogClientIp: '192.168.10.15',
        lastHitTime: '2026-07-19T14:30:00',
      },
    ],
  },
  {
    id: 'group-3',
    name: '配置导入设备',
    children: [
      {
        id: 'fw-4',
        name: '运维-配置导入',
        ip: '10.0.2.1',
        model: '深信服AF-2000',
        deviceType: 'firewall',
        brand: '深信服',
        fetchMode: 'config-import',
        fetchModeLabel: '配置导入',
        collectCycle: '手动',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: false,
        hardwareVersion: 'AF-2.0',
        remark: '通过配置文件导入方式纳管',
        lastConfigUpdatedAt: '2026-06-01 10:00:00',
        updatedAt: '2026-06-01 10:00',
        createdAt: '2026-05-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 45,
        problemCount: 2,
        abnormalCount: 1,
        accessDataLink: '',
        syslogClientIp: '',
        lastHitTime: '',
      },
    ],
  },
  {
    id: 'group-demo-tags',
    name: '标签示例',
    children: [
      ...makeAgeDemoDevices(),
      {
        id: 'fw-demo-never',
        name: '从未更新',
        ip: '10.99.1.1',
        model: '示例-无配置',
        deviceType: 'firewall',
        brand: '示例',
        fetchMode: 'config-import',
        fetchModeLabel: '配置导入',
        collectCycle: '手动',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: false,
        backupEnabled: false,
        policyAnalysisEnabled: true,
        performanceEnabled: false,
        remark: '从未更新过配置的设备（无 lastConfigUpdatedAt）',
        updatedAt: '2026-06-01 10:00',
        createdAt: '2026-06-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 10,
        problemCount: 0,
      },
      {
        id: 'fw-demo-long',
        name: '长期未更新',
        ip: '10.99.1.2',
        model: '示例-过期配置',
        deviceType: 'firewall',
        brand: '示例',
        fetchMode: 'agent',
        fetchModeLabel: 'Agent转发',
        collectCycle: '每周/次',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: false,
        remark: '长期未更新配置的设备',
        lastConfigUpdatedAt: '2025-12-01 08:00:00',
        updatedAt: '2025-12-01 08:00',
        createdAt: '2025-06-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 5,
        problemCount: 1,
        abnormalCount: 0,
      },
      {
        id: 'fw-demo-nohit',
        name: 'FW-无命中数据',
        ip: '10.99.1.3',
        model: '示例-无命中',
        deviceType: 'firewall',
        brand: '示例',
        fetchMode: 'config-import',
        fetchModeLabel: '配置导入',
        collectCycle: '手动',
        location: '内网核心',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: '',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: false,
        performanceEnabled: false,
        remark: '未开启命中分析的防火墙，展示无命中状态',
        updatedAt: '2026-06-01 10:00',
        createdAt: '2026-06-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 12,
        problemCount: 0,
      },
      {
        id: 'fw-demo-clean',
        name: 'FW-健康设备',
        ip: '10.99.1.4',
        model: '示例-健康',
        deviceType: 'firewall',
        brand: '示例',
        fetchMode: 'ssh',
        collectCycle: '每日/次',
        location: '内网核心',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        remark: '运行健康的防火墙，无可优化项、无告警',
        lastConfigUpdatedAt: '2026-06-24 22:00:00',
        updatedAt: '2026-06-24 22:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 38,
        problemCount: 0,
      },
      {
        id: 'fw-demo-compfail',
        name: 'FW-合规异常',
        ip: '10.99.1.5',
        model: '示例-合规异常',
        fetchMode: 'ssh',
        collectCycle: '每日/次',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        remark: '合规分析异常的防火墙，展示合规分析异常状态',
        lastConfigUpdatedAt: '2026-06-24 22:00:00',
        updatedAt: '2026-06-24 22:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 22,
        problemCount: 2,
      },
      {
        id: 'fw-demo-compviolation',
        name: 'FW-合规违规',
        ip: '10.99.1.6',
        model: '示例-合规违规',
        fetchMode: 'ssh',
        collectCycle: '每日/次',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: true,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        remark: '合规分析违规的防火墙，展示分析失败状态',
        lastConfigUpdatedAt: '2026-06-22 14:00:00',
        updatedAt: '2026-06-22 14:00',
        createdAt: '2026-01-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 30,
        problemCount: 5,
      },
    ],
  },
  {
    id: 'group-mixed',
    name: '混合设备组',
    children: [
      {
        id: 'sw-1',
        name: 'SW-Core-01',
        ip: '172.16.0.20',
        model: '华为S5700',
        fetchMode: 'ssh',
        collectCycle: '每日/次',
        location: '内网核心',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        hardwareVersion: 'S5700-V2',
        remark: '核心汇聚交换机',
        lastConfigUpdatedAt: '2026-06-20 06:00:00',
        updatedAt: '2026-06-20 06:00',
        createdAt: '2026-01-15 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 45,
        problemCount: 1,
        abnormalCount: 0,
      },
      {
        id: 'lb-1',
        name: 'LB-APP-01',
        ip: '192.168.30.7',
        model: 'F5-BIGIP-4000',
        fetchMode: 'api',
        collectCycle: '每日/次',
        location: '互联网边界',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: 'https',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: true,
        performanceEnabled: true,
        hardwareVersion: 'BIGIP-4000-V1',
        remark: '应用负载均衡器',
        lastConfigUpdatedAt: '2026-06-24 12:00:00',
        updatedAt: '2026-06-24 12:00',
        createdAt: '2026-02-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 78,
        problemCount: 2,
        abnormalCount: 1,
      },
      {
        id: 'other-1',
        name: 'X-OTHER-01',
        ip: '10.10.10.9',
        model: '通用设备',
        fetchMode: 'local',
        collectCycle: '手动',
        location: '内网核心',
        dnatMatchMode: '先dnat后匹配策略',
        webManage: '',
        complianceEnabled: false,
        backupEnabled: true,
        policyAnalysisEnabled: false,
        performanceEnabled: false,
        hardwareVersion: '',
        remark: '其他类型设备',
        lastConfigUpdatedAt: '2026-06-01 08:00:00',
        updatedAt: '2026-06-01 08:00',
        createdAt: '2026-03-01 09:00',
        createdBy: 'admin',
        enabled: true,
        policyTotal: 6,
        problemCount: 0,
        abnormalCount: 0,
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

/** 为合规设备补充的示例策略（精简字段） */
function demoPolicy(
  id: string,
  name: string,
  deviceId: string,
  deviceName: string,
  overrides: Partial<PolicyRow> = {},
): PolicyRow {
  return {
    id,
    name,
    deviceId,
    deviceName,
    enabled: true,
    priority: 10,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.0/8'],
    dstIp: ['192.168.1.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    ...overrides,
  };
}

/** 策略列表 Mock */
export const mockPolicies: PolicyRow[] = [
  // ── 0. IP 画像多 IP 示例：源侧 6 个 IP（1 匹配资产 + 1 仅应用 + 1 仅网段 + 3 无数据）──────
  {
    id: '06514',
    name: 'ip-portrait-multi-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 7,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.1', '10.20.30.40', '10.20.30.50', '10.20.30.60', '10.20.30.61', '10.20.30.62'],
    dstIp: ['10.2.1.0/24'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: 'IP 画像多 IP 示例：10.0.0.1 匹配资产、10.20.30.40 仅应用、10.20.30.50 仅网段、其余 3 个无数据',
    remarkFlags: {},
    hitCount: 0,
    hitFirstTime: '',
    hitLastTime: '',
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: 'IP画像测试组',
  },

  // ── 0. IP 画像单 IP 示例（源IP 为单个资产主 IP）──────
  {
    id: '06515',
    name: 'ip-portrait-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 8,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.100.1'],
    dstIp: ['10.2.1.0/24'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: 'IP 画像示例：源 IP 为单个资产主 IP（FW-Core-01）',
    remarkFlags: {},
    hitCount: 5600,
    hitFirstTime: '2026-04-22 08:00',
    hitLastTime: '2026-05-22 09:00',
    hitPolicyRate: 82,
    hitSrcRate: 80,
    hitDstRate: 76,
    hitSvcRate: 84,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
  },

  // ── 1. 可合并策略 ──────────────────────────────────────
  // 源区域、目的区域、源IP、服务完全相同，仅目的IP不同 → A/B/C 两两可合并
  {
    id: '06516',
    name: 'merge-A',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统A',
    enabled: true,
    priority: 10,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.1', '10.1.0.0/16'],
    dstIp: ['10.0.0.1', '10.0.0.8'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [natRule('10.1.0.100', '203.0.113.10', 'snatrule_merge_a', true)],
    dnatRules: [],
    snatSourceIps: ['203.0.113.10'],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '可合并策略A（高优先级）',
    remarkFlags: {},
    hitCount: 150000,
    hitFirstTime: '2026-04-20 08:00',
    hitLastTime: '2026-05-20 10:00',
    hitPolicyRate: 85,
    hitSrcRate: 80,
    hitDstRate: 75,
    hitSvcRate: 70,
    tags: ['办公网'],
    lifecycleFlags: ['snatPolicy'],
    qualityFlags: ['mergeable'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
    timeObjectName: 'work-time',
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri] t:[08:00:00-18:00:00]',
    domainNames: ['office.example.com', 'mail.example.com'],
    logEnabled: true,
    logTypes: ['策略拒绝', '会话开始', '会话结束'],
  },
  {
    id: '06516-B',
    name: 'merge-B',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统A',
    enabled: true,
    priority: 20,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.1,10.0.0.5', '192.168.1.0/24'],
    dstIp: ['10.2.1.0/24'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '可合并策略B（中优先级）',
    remarkFlags: {},
    hitCount: 23456,
    hitFirstTime: '2026-04-19 10:00',
    hitLastTime: '2026-05-19 15:00',
    hitPolicyRate: 75,
    hitSrcRate: 70,
    hitDstRate: 65,
    hitSvcRate: 60,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: ['mergeable'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
    timeObjectName: 'work-time',
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri] t:[08:00:00-18:00:00]',
    domainNames: ['office.example.com', 'calendar.example.com', 'docs.example.com', 'chat.example.com'],
    logEnabled: true,
    logTypes: ['启用', '命中日志'],
  },
  {
    id: '06516-C',
    name: 'merge-C',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 30,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.1.0.0/16'],
    dstIp: ['192.168.5.0/24'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '可合并策略C（低优先级）',
    remarkFlags: {},
    hitCount: 1234,
    hitFirstTime: '2026-04-18 08:00',
    hitLastTime: '2026-05-18 09:00',
    hitPolicyRate: 65,
    hitSrcRate: 60,
    hitDstRate: 55,
    hitSvcRate: 50,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: ['mergeable'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
    timeObjectName: 'work-time',
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri] t:[08:00:00-18:00:00]',
  },

  // ── 中风险示例（宽泛策略）──────────────────────────────
  {
    id: '06599',
    name: 'broad-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 40,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.0/8'],
    dstIp: ['10.2.1.0/24', '192.168.5.0/24'],
    service: ['TCP_443', 'TCP_80'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'], 'TCP_80': ['TCP_80'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '宽泛策略（源/目的范围过大，中风险示例）',
    remarkFlags: {},
    hitCount: 3200,
    hitFirstTime: '2026-04-22 08:00',
    hitLastTime: '2026-05-22 09:00',
    hitPolicyRate: 70,
    hitSrcRate: 68,
    hitDstRate: 66,
    hitSvcRate: 72,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['broadPolicy'],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
  },

  // ── 2. 重复策略 ────────────────────────────────────────
  // 所有字段完全相同 → A/B 重复
  {
    id: '06517',
    name: 'dup-A',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统B',
    enabled: true,
    priority: 5,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.10.0/24'],
    dstIp: ['172.20.0.0/24'],
    service: ['网络安全', 'TCP_80'],
    serviceObjectDetails: { '网络安全': ['TCP_443', 'TCP_255'], 'TCP_80': ['TCP_80'] },
    snatRules: [
      natRule('192.168.10.50', '203.0.113.20', 'snatrule_dup_a1', true),
      natRule('192.168.10.51', '203.0.113.20', 'snatrule_dup_a2', true),
    ],
    dnatRules: [natRule('203.0.113.30', '172.20.0.10', 'dnatrule_dup_a', true)],
    snatSourceIps: ['203.0.113.20'],
    dnatDest: '203.0.113.30:8080',
    lines: ['专线001'],
    archive: '财务系统｜访问数据库｜申请人：张三｜负责人：李四｜工单：inc-2043｜执行人：王五/2026-04-23',
    remark: '重复策略A（高优先级）',
    remarkFlags: {},
    hitCount: 5000,
    hitFirstTime: '2026-04-20 08:30',
    hitLastTime: '2026-05-20 08:30',
    hitPolicyRate: 95,
    hitSrcRate: 90,
    hitDstRate: 88,
    hitSvcRate: 92,
    tags: ['财务系统'],
    lifecycleFlags: ['snatPolicy', 'dnatPolicy'],
    qualityFlags: ['duplicate'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '财务系统组',
    timeObjectName: 'finance-hours',
    logEnabled: true,
    logTypes: ['策略拒绝', '会话开始', '会话结束', '启用', '命中日志', '会话日志', '流量日志'],
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri,Sat] t:[06:00:00-22:00:00]',
    appNames: ['财务ERP', 'OA系统'],
  },
  {
    id: '06517-B',
    name: 'dup-B',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 10,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.10.0/24'],
    dstIp: ['172.20.0.0/24'],
    service: ['网络安全', 'TCP_80'],
    serviceObjectDetails: { '网络安全': ['TCP_443', 'TCP_255'], 'TCP_80': ['TCP_80'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: ['专线001'],
    archive: '',
    remark: '重复策略B（低优先级）',
    remarkFlags: {},
    hitCount: 3000,
    hitFirstTime: '2026-04-19 10:00',
    hitLastTime: '2026-05-19 10:00',
    hitPolicyRate: 90,
    hitSrcRate: 85,
    hitDstRate: 82,
    hitSvcRate: 88,
    tags: ['财务系统'],
    lifecycleFlags: [],
    qualityFlags: ['duplicate'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '财务系统组',
    appNames: ['财务ERP', 'OA系统'],
    logEnabled: true,
    logTypes: ['流量日志'],
  },

  // ── 3. 冗余有效 + 冗余无效 ────────────────────────────
  // A(priority 5, 10.0.0.0/16) 完全包含 B(priority 15, 10.0.1.0/24)
  // → A = 冗余有效, B = 冗余无效
  {
    id: '06518-A',
    name: 'redundant-eff-A',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统A',
    enabled: true,
    priority: 5,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.0/16'],
    dstIp: ['172.16.0.0/24'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '冗余有效A（高优先级，完全包含B）',
    remarkFlags: {},
    hitCount: 2000,
    hitFirstTime: '2026-04-21 09:00',
    hitLastTime: '2026-05-21 09:00',
    hitPolicyRate: 88,
    hitSrcRate: 82,
    hitDstRate: 80,
    hitSvcRate: 85,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['redundantEffective'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
  },
  {
    id: '06518-B',
    name: 'redundant-ineff-B',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统B',
    enabled: true,
    priority: 15,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.1.0/24'],
    dstIp: ['172.16.0.0/24'],
    service: ['TCP_443'],
    serviceObjectDetails: { 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '冗余无效B（低优先级，被A完全包含）',
    remarkFlags: {},
    hitCount: 500,
    hitFirstTime: '2026-04-18 14:00',
    hitLastTime: '2026-05-18 14:00',
    hitPolicyRate: 60,
    hitSrcRate: 55,
    hitDstRate: 50,
    hitSvcRate: 58,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['redundantIneffective'],
    riskFlags: [],
    containsAny: false,
  },

  // ── 4. 隐藏拒绝 ────────────────────────────────────────
  // A(allow, priority 5, 10.0.0.0/8) 大范围 → B(deny, priority 20, 10.1.0.0/16) 被隐藏
  {
    id: '06518-C',
    name: 'hidden-allow-A',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统A',
    enabled: true,
    priority: 5,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.0/8'],
    dstIp: ['172.16.0.0/16'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '大范围允许策略A（隐藏了下面的拒绝策略）',
    remarkFlags: {},
    hitCount: 8000,
    hitFirstTime: '2026-04-22 11:00',
    hitLastTime: '2026-05-22 11:00',
    hitPolicyRate: 98,
    hitSrcRate: 95,
    hitDstRate: 93,
    hitSvcRate: 96,
    tags: ['内网管理'],
    lifecycleFlags: [],
    qualityFlags: ['hidden'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '内网管理组',
    domainNames: ['mgmt.example.com', 'monitor.example.com'],
    logEnabled: false,
    logTypes: [],
  },
  {
    id: '06518-D',
    name: 'hidden-deny-B',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 20,
    action: 'deny',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.1.0.0/16'],
    dstIp: ['172.16.1.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '隐藏拒绝B（被A完全隐藏）',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: ['内网管理'],
    lifecycleFlags: [],
    qualityFlags: ['hidden'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '内网管理组',
    logEnabled: false,
    logTypes: [],
  },

  // ── 5. 冲突策略 ────────────────────────────────────────
  // A(allow) vs B(deny)，区域/IP/服务完全相同
  {
    id: '06518-E',
    name: 'conflict-allow-A',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 10,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.5.0.0/16'],
    dstIp: ['172.30.0.0/24'],
    service: ['TCP_8080'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '冲突策略A（allow）',
    remarkFlags: {},
    hitCount: 300,
    hitFirstTime: '2026-04-15 08:00',
    hitLastTime: '2026-05-15 08:00',
    hitPolicyRate: 55,
    hitSrcRate: 50,
    hitDstRate: 45,
    hitSvcRate: 52,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['conflict'],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06518-F',
    name: 'conflict-deny-B',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 20,
    action: 'deny',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.5.0.0/16'],
    dstIp: ['172.30.0.0/24'],
    service: ['TCP_8080'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '冲突策略B（deny，与A冲突）',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['conflict'],
    riskFlags: [],
    containsAny: false,
  },

  // ── 6. 空对象策略 ──────────────────────────────────────
  {
    id: '06518-G',
    name: 'empty-obj',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 25,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['obj-empty-group'],
    srcIpObjectIps: { 'obj-empty-group': [] },
    dstIp: ['obj-empty-group-dst'],
    dstIpObjectIps: { 'obj-empty-group-dst': [] },
    service: ['svc-empty-group'],
    serviceObjectDetails: { 'svc-empty-group': [] },
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '空对象策略：引用的地址/服务对象内容为空',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['emptyObject'],
    riskFlags: [],
    containsAny: false,
  },

  // ── 7. 空区域 ──────────────────────────────────────────
  {
    id: '06518-H',
    name: 'empty-zone',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 30,
    action: 'allow',
    srcZone: '',
    dstZone: 'Untrust',
    srcIp: ['192.168.1.0/24'],
    dstIp: ['172.16.10.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '空区域策略：源区域为空',
    remarkFlags: {},
    hitCount: 50,
    hitFirstTime: '2026-03-02 10:00',
    hitLastTime: '2026-04-01 10:00',
    hitPolicyRate: 30,
    hitSrcRate: 25,
    hitDstRate: 20,
    hitSvcRate: 28,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['emptyZone'],
    riskFlags: [],
    containsAny: false,
  },

  // ── 8. 无路由（已有） ───────────────────────────────────
  {
    id: '06520',
    name: 'allow-app-no-route-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 35,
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
    remark: '无路由示例：目的IP未命中设备接口路由表',
    remarkFlags: {},
    hitCount: 23,
    hitFirstTime: '2026-04-18 09:20',
    hitLastTime: '2026-04-21 16:40',
    hitPolicyRate: 20,
    hitSrcRate: 15,
    hitDstRate: 10,
    hitSvcRate: 18,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: ['noRoute'],
    riskFlags: [],
    containsAny: false,
  },

  // ── 9. 宽泛策略 ────────────────────────────────────────
  {
    id: '06518-I',
    name: 'broad-policy',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 40,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['any'],
    dstIp: ['any'],
    service: ['TCP_1-TCP_65535'],
    snatRules: [
      natRule('any', '203.0.113.50', 'snatrule_broad_1', true),
      natRule('any', '203.0.113.51', 'snatrule_broad_2', false),
    ],
    dnatRules: [],
    snatSourceIps: ['203.0.113.50', '203.0.113.51'],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '宽泛策略：源IP为any且端口范围过大',
    remarkFlags: {},
    hitCount: 150000,
    hitFirstTime: '2026-04-25 18:00',
    hitLastTime: '2026-05-25 18:00',
    hitPolicyRate: 99,
    hitSrcRate: 98,
    hitDstRate: 97,
    hitSvcRate: 99,
    tags: [],
    lifecycleFlags: ['snatPolicy'],
    qualityFlags: [],
    riskFlags: ['broadPolicy', 'srcAny', 'dstAny'],
    containsAny: true,
    policyGroupTitle: '办公网出口组',
  },

  // ── 10. 含any策略 ──────────────────────────────────────
  {
    id: '06518-J',
    name: 'contains-any',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 45,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['any'],
    dstIp: ['172.16.1.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '含any策略：源IP为any',
    remarkFlags: {},
    hitCount: 12000,
    hitFirstTime: '2026-04-25 16:00',
    hitLastTime: '2026-05-25 16:00',
    hitPolicyRate: 96,
    hitSrcRate: 92,
    hitDstRate: 90,
    hitSvcRate: 94,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['srcAny'],
    containsAny: true,
  },

  // ── 10b. 含any策略（目的any） ────────────────────────────
  {
    id: '06518-J2',
    name: 'contains-any-dst',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 46,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.1.0.0/16'],
    dstIp: ['any'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '含any策略：目的IP为any',
    remarkFlags: {},
    hitCount: 8000,
    hitFirstTime: '2026-04-26 10:00',
    hitLastTime: '2026-05-26 10:00',
    hitPolicyRate: 90,
    hitSrcRate: 85,
    hitDstRate: 88,
    hitSvcRate: 82,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['dstAny'],
    containsAny: true,
  },

  // ── 10c. 含any策略（服务any） ────────────────────────────
  {
    id: '06518-J3',
    name: 'contains-any-svc',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 47,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.1.0.0/16'],
    dstIp: ['172.16.1.0/24'],
    service: ['any'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '含any策略：服务为any',
    remarkFlags: {},
    hitCount: 15000,
    hitFirstTime: '2026-04-27 12:00',
    hitLastTime: '2026-05-27 12:00',
    hitPolicyRate: 93,
    hitSrcRate: 88,
    hitDstRate: 85,
    hitSvcRate: 91,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['svcAny'],
    containsAny: true,
  },

  // ── 10d. 含any策略（源any+目的any） ──────────────────────
  {
    id: '06518-J4',
    name: 'contains-any-src-dst',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 48,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['any'],
    dstIp: ['any'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '含any策略：源IP和目的IP均为any',
    remarkFlags: {},
    hitCount: 20000,
    hitFirstTime: '2026-04-28 08:00',
    hitLastTime: '2026-05-28 08:00',
    hitPolicyRate: 98,
    hitSrcRate: 96,
    hitDstRate: 95,
    hitSvcRate: 94,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['srcAny', 'dstAny'],
    containsAny: true,
  },

  // ── 10e. 含any策略（源any+目的any+服务any） ──────────────
  {
    id: '06518-J5',
    name: 'contains-any-all',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 49,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['any'],
    dstIp: ['any'],
    service: ['any'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '含any策略：源IP、目的IP、服务均为any',
    remarkFlags: {},
    hitCount: 50000,
    hitFirstTime: '2026-04-29 10:00',
    hitLastTime: '2026-05-29 10:00',
    hitPolicyRate: 99,
    hitSrcRate: 99,
    hitDstRate: 98,
    hitSvcRate: 99,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['srcAny', 'dstAny', 'svcAny'],
    containsAny: true,
  },

  // ── 10f. 含any策略（源any）- 独立示例 ────────────────────
  {
    id: '06518-J6',
    name: 'any-example-src',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 51,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'DMZ',
    srcIp: ['any'],
    dstIp: ['10.50.1.0/24'],
    service: ['TCP_8080'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '源any示例：源IP为any，目的有固定范围',
    remarkFlags: {},
    hitCount: 3000,
    hitFirstTime: '2026-05-01 08:00',
    hitLastTime: '2026-06-01 08:00',
    hitPolicyRate: 70,
    hitSrcRate: 65,
    hitDstRate: 60,
    hitSvcRate: 68,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['srcAny'],
    containsAny: true,
  },

  // ── 10g. 含any策略（目的any）- 独立示例 ──────────────────
  {
    id: '06518-J7',
    name: 'any-example-dst',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 52,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.50.0/24'],
    dstIp: ['any'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '目的any示例：目的IP为any，源有固定范围',
    remarkFlags: {},
    hitCount: 6000,
    hitFirstTime: '2026-05-02 10:00',
    hitLastTime: '2026-06-02 10:00',
    hitPolicyRate: 80,
    hitSrcRate: 75,
    hitDstRate: 78,
    hitSvcRate: 72,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['dstAny'],
    containsAny: true,
  },

  // ── 10h. 含any策略（源any+目的any）- 独立示例 ────────────
  {
    id: '06518-J8',
    name: 'any-example-src-dst',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 53,
    action: 'deny',
    srcZone: 'Untrust',
    dstZone: 'Trust',
    srcIp: ['any'],
    dstIp: ['any'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '源+目的any示例：源IP和目的IP均为any',
    remarkFlags: {},
    hitCount: 100,
    hitFirstTime: '2026-04-15 14:00',
    hitLastTime: '2026-05-15 14:00',
    hitPolicyRate: 30,
    hitSrcRate: 25,
    hitDstRate: 20,
    hitSvcRate: 28,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['srcAny', 'dstAny'],
    containsAny: true,
  },

  // ── 11. 过期策略 ────────────────────────────────────────
  {
    id: '06518-K',
    name: 'expired-policy',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 50,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.5.0/24'],
    dstIp: ['172.16.5.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '过期策略：引用时间对象已过有效期',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: ['expired'],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
  },

  // ── 12. 高危端口策略 ──────────────────────────────────
  {
    id: '06518-L',
    name: 'high-risk-port',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 55,
    action: 'allow',
    srcZone: 'Untrust',
    dstZone: 'Trust',
    srcIp: ['10.0.0.0/8'],
    dstIp: ['192.168.1.0/24'],
    service: ['TCP_3389', 'TCP_22', 'TCP_443'],
    serviceObjectDetails: { 'TCP_3389': ['TCP_3389'], 'TCP_22': ['TCP_22'], 'TCP_443': ['TCP_443'] },
    snatRules: [],
    dnatRules: [
      natRule('203.0.113.40', '192.168.1.10', 'dnatrule_rdp', true),
      natRule('203.0.113.41', '192.168.1.20', 'dnatrule_ssh', false),
    ],
    snatSourceIps: [],
    dnatDest: '203.0.113.40:3389',
    lines: [],
    archive: '',
    remark: '高危端口策略：包含RDP(3389)和SSH(22)',
    remarkFlags: {},
    hitCount: 200,
    hitFirstTime: '2026-04-20 09:00',
    hitLastTime: '2026-05-20 09:00',
    hitPolicyRate: 50,
    hitSrcRate: 45,
    hitDstRate: 40,
    hitSvcRate: 48,
    tags: [],
    lifecycleFlags: ['dnatPolicy'],
    qualityFlags: [],
    riskFlags: ['highRiskPort'],
    containsAny: false,
  },

  // ── 13. 矩阵访问违规 ──────────────────────────────────
  {
    id: '06518-M',
    name: 'matrix-violation',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 60,
    action: 'allow',
    srcZone: 'Untrust',
    dstZone: 'Trust',
    srcIp: ['10.0.0.0/8'],
    dstIp: ['192.168.2.0/24'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '矩阵访问违规：外网可直接SSH访问内网',
    remarkFlags: {},
    hitCount: 100,
    hitFirstTime: '2026-04-22 14:00',
    hitLastTime: '2026-05-22 14:00',
    hitPolicyRate: 40,
    hitSrcRate: 35,
    hitDstRate: 30,
    hitSvcRate: 38,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['matrixViolation'],
    containsAny: false,
  },

  // ── 14. 停用 ────────────────────────────────────────────
  {
    id: '06519',
    name: 'deny-malicious',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: false,
    priority: 0,
    action: 'deny',
    srcZone: 'untrust',
    srcIp: ['any'],
    dstZone: 'trust',
    dstIp: ['192.168.0.0/16'],
    service: ['TCP_22', 'TCP_3389'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '停用策略：已停用状态',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: ['disabled'],
    qualityFlags: [],
    riskFlags: ['srcAny'],
    containsAny: true,
  },

  // ── 15. 日志未启用 ──────────────────────────────────────
  {
    id: '06518-N',
    name: 'log-disabled',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 65,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.10.0/24'],
    dstIp: ['172.16.20.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '日志未启用策略',
    remarkFlags: {},
    hitCount: 1500,
    hitFirstTime: '2026-04-24 08:00',
    hitLastTime: '2026-05-24 08:00',
    hitPolicyRate: 82,
    hitSrcRate: 78,
    hitDstRate: 75,
    hitSvcRate: 80,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['logDisabled'],
    containsAny: false,
    logEnabled: false,
  },

  // ── 16. 备注为空 ────────────────────────────────────────
  {
    id: '06518-O',
    name: 'remark-empty',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 70,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.15.0/24'],
    dstIp: ['172.16.25.0/24'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '',
    remarkFlags: { empty: true },
    hitCount: 200,
    hitFirstTime: '2026-04-10 12:00',
    hitLastTime: '2026-05-10 12:00',
    hitPolicyRate: 45,
    hitSrcRate: 42,
    hitDstRate: 38,
    hitSvcRate: 44,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['remarkEmpty'],
    containsAny: false,
  },

  // ── 17. 无风险策略（规范配置） ──────────────────────────
  {
    id: '06518-P',
    name: 'allow-https-office',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 8,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.10.0/24'],
    dstIp: ['203.0.113.100/32'],
    service: ['TCP_443'],
    snatRules: [natRule('192.168.10.0/24', '203.0.113.10', 'snatrule_office_https', true)],
    dnatRules: [],
    snatSourceIps: ['203.0.113.10'],
    dnatDest: '',
    lines: ['专线001'],
    archive: '办公网｜HTTPS外网访问｜申请人：张三｜负责人：李四｜工单：inc-2045｜执行人：王五/2026-05-15',
    remark: '办公网标准HTTPS出口策略，配置规范无问题',
    remarkFlags: {},
    hitCount: 3500,
    hitFirstTime: '2026-05-15 10:00',
    hitLastTime: '2026-05-28 09:00',
    hitPolicyRate: 92,
    hitSrcRate: 88,
    hitDstRate: 85,
    hitSvcRate: 90,
    tags: ['办公网'],
    lifecycleFlags: ['snatPolicy'],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
    timeObjectName: 'business-hours',
    logEnabled: true,
    logTypes: ['命中日志', '会话日志'],
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri] t:[09:00:00-18:00:00]',
    appNames: ['企业微信', '视频会议'],
    domainNames: ['portal.example.com', 'api.example.com', 'cdn.example.com', 'log.example.com'],
  },

  // ── 18. 复杂示例（含地址对象 + SNAT + DNAT）──────────
  {
    id: '06518-Q',
    name: 'complex-demo',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 6,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['1.1.1.1', 'Office IP'],
    srcIpObjectIps: { 'Office IP': ['192.16.10.159', '192.168.20.45'] },
    dstIp: ['Office', 'BR-DC'],
    dstIpObjectIps: { Office: ['10.2.1.1', '10.2.1.2'], 'BR-DC': ['192.168.5.10'] },
    service: ['TCP_80', 'TCP_443'],
    snatRules: [
      natRule('1.1.1.1', '203.0.113.10', 'snatrule_1', true),
      natRule('192.16.10.159', '203.0.113.11', 'snatrule_2', false),
    ],
    dnatRules: [
      natRule('203.0.113.30', '10.2.1.1', 'dnatrule_1', true),
      natRule('203.0.113.31', '192.168.5.10', 'dnatrule_2', false),
    ],
    snatSourceIps: ['203.0.113.10', '203.0.113.11'],
    dnatDest: '203.0.113.30:80',
    lines: ['专线001'],
    archive: '办公网｜Web+ERP访问｜申请人：张三｜负责人：李四｜工单：inc-3001｜执行人：王五/2026-05-20',
    remark: '复杂示例：源含 IP + 地址对象，SNAT 含有效/无效规则，目的含地址对象 + DNAT',
    remarkFlags: {},
    hitCount: 2800,
    hitFirstTime: '2026-05-20 08:00',
    hitLastTime: '2026-05-28 10:00',
    hitPolicyRate: 78,
    hitSrcRate: 72,
    hitDstRate: 68,
    hitSvcRate: 80,
    tags: ['办公网'],
    lifecycleFlags: ['snatPolicy', 'dnatPolicy'],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
    timeObjectName: 'work-time',
    logEnabled: true,
    logTypes: ['会话开始', '会话结束', '会话日志', '流量日志'],
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri] t:[08:00:00-18:00:00]',
    appNames: ['企业微信'],
    domainNames: ['portal.example.com', 'api.example.com'],
  },

  // ── 19-21. 配置导入设备策略 ──────────────────────────
  {
    id: '06519-A',
    name: 'cfg-import-web',
    deviceId: 'fw-4',
    deviceName: '运维-配置导入',
    deviceIp: '10.0.2.1',
    enabled: true,
    priority: 10,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.10.1.0/24'],
    dstIp: ['203.0.113.200/32'],
    service: ['TCP_443', 'TCP_80'],
    snatRules: [natRule('10.10.1.0/24', '203.0.113.200', 'snat_cfg_web', true)],
    dnatRules: [],
    snatSourceIps: ['203.0.113.200'],
    dnatDest: '',
    lines: [],
    archive: '办公网｜Web访问｜申请人：张三',
    remark: '配置导入设备-办公网WEB策略',
    remarkFlags: {},
    hitCount: 1200,
    hitFirstTime: '2026-05-20 08:00',
    hitLastTime: '2026-06-08 10:00',
    hitPolicyRate: 88,
    hitSrcRate: 82,
    hitDstRate: 80,
    hitSvcRate: 85,
    tags: ['办公网'],
    lifecycleFlags: ['snatPolicy'],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
    timeObjectName: 'work-time',
    logEnabled: true,
    logTypes: ['策略拒绝', '启用'],
    timeObjectSource: 'w:[Mon,Tue,Wed,Thu,Fri] t:[08:00:00-18:00:00]',
  },
  {
    id: '06519-B',
    name: 'cfg-import-any-src',
    deviceId: 'fw-4',
    deviceName: '运维-配置导入',
    deviceIp: '10.0.2.1',
    enabled: true,
    priority: 20,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['any'],
    dstIp: ['10.20.0.0/16'],
    service: ['TCP_3389'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '配置导入设备-源any高危端口',
    remarkFlags: {},
    hitCount: 500,
    hitFirstTime: '2026-05-18 09:00',
    hitLastTime: '2026-06-07 15:00',
    hitPolicyRate: 60,
    hitSrcRate: 55,
    hitDstRate: 50,
    hitSvcRate: 58,
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: ['srcAny', 'highRiskPort'],
    containsAny: true,
  },
  {
    id: '06519-C',
    name: 'cfg-import-expired',
    deviceId: 'fw-4',
    deviceName: '运维-配置导入',
    deviceIp: '10.0.2.1',
    enabled: true,
    priority: 30,
    action: 'deny',
    srcZone: 'Untrust',
    dstZone: 'Trust',
    srcIp: ['any'],
    dstIp: ['10.10.0.0/24'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '配置导入设备-过期策略',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: ['expired'],
    qualityFlags: [],
    riskFlags: ['broadPolicy', 'srcAny'],
    containsAny: true,
  },

  // ── 22-23. 标签示例设备策略 ──────────────────────────
  {
    id: '06522-A',
    name: 'demo-never-policy',
    deviceId: 'fw-demo-never',
    deviceName: '从未更新',
    deviceIp: '10.99.1.1',
    enabled: true,
    priority: 5,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.100.0/24'],
    dstIp: ['203.0.113.50/32'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '从未更新配置设备的示例策略',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
  },
  {
    id: '06522-B',
    name: 'demo-long-expired',
    deviceId: 'fw-demo-long',
    deviceName: '长期未更新',
    deviceIp: '10.99.1.2',
    enabled: false,
    priority: 10,
    action: 'deny',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['192.168.200.0/24'],
    dstIp: ['10.0.0.0/8'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '长期未更新配置设备的示例策略（已停用）',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: ['disabled'],
    qualityFlags: [],
    riskFlags: ['matrixViolation'],
    containsAny: false,
  },

  // ── 关键词联想演示（源IP单IP + 目的IP单IP + 备注含关联网络）──
  {
    id: 'kw-demo-suggest',
    name: 'pol_sw_distri',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 30,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['1.1.1.2'],
    dstIp: ['1.1.3.3'],
    service: ['TCP_80'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '关键词联想演示：办公区汇聚链路 SW-Distri网络 放行',
    remarkFlags: {},
    hitCount: 520,
    hitFirstTime: '2026-07-10 08:20',
    hitLastTime: '2026-07-22 17:10',
    hitPolicyRate: 72,
    hitSrcRate: 70,
    hitDstRate: 74,
    hitSvcRate: 60,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
  },
];

export const mockTagStats: TagStats = {
  lifecycle: {
    disabled: 2,
    expired: 2,
    expire5d: 0,
    expire30d: 0,
    archiveMissing: 0,
    snatPolicy: 6,
    dnatPolicy: 3,
  },
  quality: {
    mergeable: 3,
    duplicate: 2,
    redundantEffective: 1,
    redundantIneffective: 1,
    hidden: 2,
    conflict: 2,
    emptyObject: 1,
    emptyZone: 1,
    noRoute: 1,
  },
  risk: {
    matrixViolation: 2,
    highRiskPort: 2,
    srcAny: 9,
    dstAny: 6,
    svcAny: 2,
    broadPolicy: 2,
    logDisabled: 1,
    remarkEmpty: 1,
  },
  business: {
    '办公网': 6,
    '财务系统': 2,
    '内网管理': 2,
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
  { id: 'tag-1', name: '财务系统', createdAt: '2026-01-15 10:00', createdBy: 'admin' },
  { id: 'tag-2', name: '办公网', createdAt: '2026-01-16 11:30', createdBy: '张三' },
  { id: 'tag-3', name: '内网管理', createdAt: '2026-01-17 09:00', createdBy: '李四' },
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

/** 策略行可检索全文（普通检索兜底：全部列表字段） */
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
    ...(p.appNames ?? []),
    ...(p.domainNames ?? []),
    p.timeObjectName ?? '',
    ...(p.logTypes ?? []),
    ...(p.lines ?? []),
    ...(p.tags ?? []),
    p.archive ?? '',
    p.remark ?? '',
    ...Object.values(p.srcIpObjectIps ?? {}).flatMap((list) => list ?? []),
    ...Object.values(p.dstIpObjectIps ?? {}).flatMap((list) => list ?? []),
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

function getEffectiveQualityFlags(p: PolicyRow): string[] {
  const flags = (p.qualityFlags ?? []).filter((flag) => flag !== 'noRoute');
  if (isNoRoutePolicy(p)) flags.push('noRoute');
  return flags;
}

/** 根据策略的质量标记和当前评分设置，计算评分等级与明细 */
function computePolicyScore(p: PolicyRow): {
  score: number;
  scoreLevel: SecurityPolicyScoreLevelKey;
  scoreLevelLabel: string;
  scoreMatchedTypes: SecurityPolicyScoreTypeKey[];
  scoreReportItems: SecurityPolicyScoreReportItem[];
} {
  // 合并 qualityFlags 和 riskFlags 用于评分判定（部分风险标记也参与评分）
  const qualityFlags = p.qualityFlags ?? [];
  const riskFlags = p.riskFlags ?? [];
  const flags = [...new Set([...qualityFlags, ...riskFlags])];
  const settings = currentScoreSettings;
  const matchedTypes: SecurityPolicyScoreTypeKey[] = [];
  const reportItems: SecurityPolicyScoreReportItem[] = [];

  // 按严重程度从高到低匹配：veryBad → bad → normal → excellent
  const LEVEL_ORDER: Exclude<SecurityPolicyScoreLevelKey, 'excellent'>[] = ['veryBad', 'bad', 'normal'];

  let determinedLevel: SecurityPolicyScoreLevelKey = 'excellent';
  let determinedScore = SECURITY_POLICY_SCORE_LEVEL_META.excellent.score;
  let determinedLabel = SECURITY_POLICY_SCORE_LEVEL_META.excellent.label;

  for (const levelKey of LEVEL_ORDER) {
    const levelSetting = settings[levelKey];
    for (const flag of flags) {
      if ((levelSetting.selectedTypes as string[]).includes(flag)) {
        const typeKey = flag as SecurityPolicyScoreTypeKey;
        if (!matchedTypes.includes(typeKey)) {
          matchedTypes.push(typeKey);
          const typeMeta = SECURITY_POLICY_SCORE_TYPE_META[typeKey];
          if (typeMeta) {
            reportItems.push({
              typeKey,
              typeLabel: typeMeta.label,
              levelKey,
              levelLabel: levelSetting.label,
              score: levelSetting.score,
              description: SECURITY_POLICY_SCORE_LEVEL_META[levelKey].description,
              suggestion: typeMeta.suggestion,
            });
          }
        }
      }
    }
    if (matchedTypes.length > 0 && determinedLevel === 'excellent') {
      determinedLevel = levelKey;
      determinedScore = levelSetting.score;
      determinedLabel = levelSetting.label;
    }
  }

  return {
    score: determinedScore,
    scoreLevel: determinedLevel,
    scoreLevelLabel: determinedLabel,
    scoreMatchedTypes: matchedTypes,
    scoreReportItems: reportItems,
  };
}

function toEffectivePolicyRow(p: PolicyRow): PolicyRow {
  const effectiveFlags = getEffectiveQualityFlags(p);
  const rowWithFlags = { ...p, qualityFlags: effectiveFlags };
  const scoreResult = computePolicyScore(rowWithFlags);
  return {
    ...rowWithFlags,
    score: scoreResult.score,
    scoreLevel: scoreResult.scoreLevel,
    scoreLevelLabel: scoreResult.scoreLevelLabel,
    scoreMatchedTypes: scoreResult.scoreMatchedTypes,
    scoreReportItems: scoreResult.scoreReportItems,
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

/** 高级检索数值比较字段（>=/<= 与 = 均按数值比较） */
const ADVANCED_NUMERIC_KEYS = new Set(['priority', 'port', 'hitPolicyRate', 'hitCount']);

/** 高级检索优化类型：quality/risk/lifecycle flag -> 中文标签（与列表优化类型列一致） */
const ADVANCED_OPTIMIZE_TYPE_LABELS: Record<string, string> = {
  redundantEffective: '冗余有效',
  redundantIneffective: '冗余无效',
  conflict: '冲突',
  hidden: '隐藏拒绝',
  duplicate: '重复',
  emptyZone: '空区域',
  emptyObject: '空对象',
  mergeable: '可合并',
  noRoute: '无路由',
  matrixViolation: '矩阵访问违规',
  highRiskPort: '高危端口',
  srcAny: '含any',
  dstAny: '含any',
  svcAny: '含any',
  broadPolicy: '宽泛',
  logDisabled: '日志未启用',
  remarkEmpty: '备注为空',
  containsAny: '含any',
  expired: '过期',
  disabled: '停用',
};

/** src/dst 列表项拆分：单 IP 归 ips，对象名归 objects（IP 段/CIDR 不含单 IP 时按对象名处理） */
function advancedIpPartItems(list: string[]): { ips: string[]; objects: string[] } {
  const ips = new Set<string>();
  const objects = new Set<string>();
  for (const item of list) {
    const singles = extractSingleIps(item);
    if (singles.length) {
      for (const ip of singles) ips.add(ip);
    } else {
      objects.add(item);
    }
  }
  return { ips: [...ips], objects: [...objects] };
}

/** 服务对象 token 集合：service 名 + 对象明细（协议端口） */
function advancedServiceTokens(p: PolicyRow): string[] {
  const set = new Set<string>();
  for (const s of p.service ?? []) set.add(s);
  for (const list of Object.values(p.serviceObjectDetails ?? {})) {
    for (const d of list) set.add(d);
  }
  return [...set];
}

/** 端口集合：从服务 token（TCP_443）提取末尾端口数字 */
function advancedPortValues(p: PolicyRow): string[] {
  const ports = new Set<string>();
  for (const t of advancedServiceTokens(p)) {
    const m = t.match(/(\d+)$/);
    if (m?.[1]) ports.add(m[1]);
  }
  return [...ports];
}

/** 协议集合：从服务 token 提取协议前缀（TCP/UDP/ICMP） */
function advancedProtocolValues(p: PolicyRow): string[] {
  const protos = new Set<string>();
  for (const t of advancedServiceTokens(p)) {
    const m = t.match(/^(tcp|udp|icmp)/i);
    if (m?.[1]) protos.add(m[1].toLowerCase());
  }
  return [...protos];
}

/** 工单信息取值：档案中「工单:xxx」字段，无则回退档案全文 */
function advancedTicketValues(p: PolicyRow): string[] {
  const arc = p.archive ?? '';
  const m = arc.match(/工单[:：]?\s*([^｜|]+)/);
  if (m?.[1]) return [m[1].trim()];
  return arc.trim() ? [arc] : [];
}

/** 资产名称取值：行内单 IP（源/目的/SNAT/DNAT）命中的资产名称与画像维度 */
function advancedAssetNames(p: PolicyRow): string[] {
  const ips = new Set<string>();
  for (const item of [...(p.srcIp ?? []), ...(p.dstIp ?? []), ...(p.snatSourceIps ?? [])]) {
    for (const ip of extractSingleIps(item)) ips.add(ip);
  }
  for (const r of [...(p.snatRules ?? []), ...(p.dnatRules ?? [])]) {
    if (r.toIp) ips.add(r.toIp);
  }
  if (p.dnatDest) {
    for (const ip of extractSingleIps(p.dnatDest)) ips.add(ip);
  }
  const names = new Set<string>();
  for (const ip of ips) {
    const a = mockAssets.find((x) => x.mainIp === ip || (x.otherIps ?? []).includes(ip));
    if (!a) continue;
    names.add(a.name);
    if (a.alias) names.add(a.alias);
    names.add(a.category);
    if (a.assetGroup) names.add(a.assetGroup);
    for (const t of a.tags ?? []) names.add(t);
  }
  return [...names];
}

/** 高级检索字段 -> 行取值（列表全字段口径） */
function advancedFieldValues(p: PolicyRow, key: string): string[] {
  switch (key) {
    case 'policyName': return [p.name];
    case 'policyId': return [p.id];
    case 'device': return [p.deviceName, p.deviceIp ?? ''].filter(Boolean);
    case 'scoreLevel': {
      const label = computePolicyScore(p).scoreLevelLabel;
      return label ? [label] : [];
    }
    case 'srcZone': return [p.srcZone];
    case 'dstZone': return [p.dstZone];
    case 'srcIp': {
      const { ips } = advancedIpPartItems(p.srcIp ?? []);
      const objIps = Object.values(p.srcIpObjectIps ?? {}).flat();
      return [...ips, ...objIps];
    }
    case 'srcObject': {
      const { objects } = advancedIpPartItems(p.srcIp ?? []);
      return [...objects, ...Object.keys(p.srcIpObjectIps ?? {})];
    }
    case 'snatToIp': {
      return [...(p.snatSourceIps ?? []), ...(p.snatRules ?? []).map((r) => r.toIp)];
    }
    case 'dstIp': {
      const { ips } = advancedIpPartItems(p.dstIp ?? []);
      const objIps = Object.values(p.dstIpObjectIps ?? {}).flat();
      return [...ips, ...objIps];
    }
    case 'dstObject': {
      const { objects } = advancedIpPartItems(p.dstIp ?? []);
      return [...objects, ...Object.keys(p.dstIpObjectIps ?? {})];
    }
    case 'app': return [...(p.appNames ?? [])];
    case 'domain': return [...(p.domainNames ?? [])];
    case 'dnatToIp': {
      const list = [...(p.dnatRules ?? []).map((r) => r.toIp)];
      if (p.dnatDest) {
        for (const ip of extractSingleIps(p.dnatDest)) list.push(ip);
      }
      return list;
    }
    case 'serviceObject': return [...(p.service ?? [])];
    case 'port': return advancedPortValues(p);
    case 'protocol': return advancedProtocolValues(p);
    case 'action': return [p.action === 'allow' ? '允许' : '拒绝'];
    case 'timeObject': return p.timeObjectName ? [p.timeObjectName] : [];
    case 'status': return [p.enabled ? '启用' : '停用'];
    case 'priority': return [String(p.priority)];
    case 'logEnabled': return [p.logEnabled ? '是' : '否'];
    case 'optimizeType': {
      const flags = [...getEffectiveQualityFlags(p), ...(p.riskFlags ?? [])];
      for (const lf of p.lifecycleFlags ?? []) {
        if (lf === 'disabled' || lf === 'expired') flags.push(lf);
      }
      return flags.map((k) => ADVANCED_OPTIMIZE_TYPE_LABELS[k] ?? k);
    }
    case 'remark': return [p.remark];
    case 'policyGroup': return p.policyGroupTitle ? [p.policyGroupTitle] : [];
    case 'businessTag': return [...(p.tags ?? [])];
    case 'ticket': return advancedTicketValues(p);
    case 'lines': return [...(p.lines ?? [])];
    case 'assetName': return advancedAssetNames(p);
    case 'hitPolicyRate': return p.hitPolicyRate != null ? [String(p.hitPolicyRate)] : [];
    case 'hitCount': return [String(p.hitCount)];
    default: return [];
  }
}

/** 高级检索单条件判定：数值字段按数值比较，其余按字符串包含（叠加匹配模式四档语义） */
function advancedConditionMatches(
  p: PolicyRow,
  cond: Extract<AdvancedExprNode, { type: 'condition' }>,
  matchMode: SearchParams['matchMode'],
): boolean {
  const field = cond.field;
  const op = cond.operator;
  const keywords = (cond.values ?? []).map((v) => v.trim()).filter(Boolean);
  if (!keywords.length) return true;
  const fieldVals = advancedFieldValues(p, field).map((v) => String(v).toLowerCase());
  const negate = op === '!=' || op === 'nin';

  if (ADVANCED_NUMERIC_KEYS.has(field)) {
    const nums = fieldVals.map(Number).filter((n) => Number.isFinite(n));
    const targets = keywords.map(Number).filter((n) => Number.isFinite(n));
    let hit = false;
    if (op === '>=') hit = targets.some((t) => nums.some((n) => n >= t));
    else if (op === '<=') hit = targets.some((t) => nums.some((n) => n <= t));
    else hit = targets.some((t) => nums.includes(t));
    return negate ? !hit : hit;
  }

  const ks = keywords.map((k) => k.toLowerCase());
  let hit: boolean;
  if (matchMode === 'equal') {
    hit = ks.some((k) => fieldVals.includes(k));
  } else if (matchMode === 'fullInclude') {
    hit = ks.every((k) => fieldVals.some((f) => f.includes(k)));
  } else {
    hit = ks.some((k) => fieldVals.some((f) => f.includes(k)));
  }
  return negate ? !hit : hit;
}

/** 高级检索表达式树（and/or + 括号） */
type AdvancedEvalTree =
  | { kind: 'cond'; field: string; operator: string; values: string[] }
  | { kind: 'op'; value: 'and' | 'or'; children: AdvancedEvalTree[] };

function buildAdvancedTree(nodes: AdvancedExprNode[]): AdvancedEvalTree | null {
  let i = 0;
  const parseAtom = (): AdvancedEvalTree | null => {
    const n = nodes[i];
    if (!n) return null;
    if (n.type === 'paren' && n.value === '(') {
      i += 1;
      const inner = parseOr();
      const closer = nodes[i];
      if (closer?.type === 'paren' && closer.value === ')') i += 1;
      return inner;
    }
    if (n.type === 'condition') {
      i += 1;
      return { kind: 'cond', field: n.field, operator: n.operator, values: [...(n.values ?? [])] };
    }
    return null;
  };
  const parseAnd = (): AdvancedEvalTree | null => {
    const first = parseAtom();
    if (!first) return null;
    const children = [first];
    while (true) {
      const conn = nodes[i];
      if (!conn || conn.type !== 'connector' || conn.value !== 'and') break;
      i += 1;
      const next = parseAtom();
      if (next) children.push(next);
    }
    return children.length === 1 ? first : { kind: 'op', value: 'and', children };
  };
  const parseOr = (): AdvancedEvalTree | null => {
    const first = parseAnd();
    if (!first) return null;
    const children = [first];
    while (true) {
      const conn = nodes[i];
      if (!conn || conn.type !== 'connector' || conn.value !== 'or') break;
      i += 1;
      const next = parseAnd();
      if (next) children.push(next);
    }
    return children.length === 1 ? first : { kind: 'op', value: 'or', children };
  };
  return parseOr();
}

function evaluateAdvancedTree(
  tree: AdvancedEvalTree | null,
  p: PolicyRow,
  matchMode: SearchParams['matchMode'],
): boolean {
  if (!tree) return true;
  if (tree.kind === 'cond') {
    return advancedConditionMatches(
      p,
      { type: 'condition', field: tree.field, operator: tree.operator, values: tree.values },
      matchMode,
    );
  }
  const results = tree.children.map((c) => evaluateAdvancedTree(c, p, matchMode));
  return tree.value === 'and' ? results.every(Boolean) : results.some(Boolean);
}

/** 结构化高级检索：解析 advancedExprJson 并按字段级条件过滤（解析失败返回 true 不阻断） */
function advancedStructuredMatches(
  p: PolicyRow,
  exprJson: string,
  matchMode: SearchParams['matchMode'],
): boolean {
  try {
    const nodes = JSON.parse(exprJson) as AdvancedExprNode[];
    if (!Array.isArray(nodes) || nodes.length === 0) return true;
    return evaluateAdvancedTree(buildAdvancedTree(nodes), p, matchMode);
  } catch {
    return true;
  }
}

/** 高级检索（旧文本回退）：名称 / ID / 区域，与普检相同的四种匹配语义（按词） */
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

/** 策略行关联的资产类别集合：行内 src/dst 单 IP 命中资产主 IP → 取资产类别 */
function policyAssetCategories(p: PolicyRow): Set<string> {
  const cats = new Set<string>();
  const ips = [...(p.srcIp ?? []), ...(p.dstIp ?? [])];
  for (const raw of ips) {
    for (const ip of extractSingleIps(raw)) {
      const asset = mockAssets.find((a) => a.mainIp === ip);
      if (asset) cats.add(asset.category);
    }
  }
  return cats;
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
      // 未选联想行的兜底：格式识别 → 最小候选字段 → 包含匹配
      const hitIds = new Set(keywordSearchPolicies(legacy, result, matchMode).map((p) => p.id));
      result = result.filter((p) => hitIds.has(p.id));
    }
  } else if (params.queryText?.trim() && (params.searchMode === 'advanced' || params.searchMode == null)) {
    const q = params.queryText.trim().toLowerCase();
    if (params.advancedExprJson?.trim()) {
      // 结构化表达式：字段级过滤（列表全字段）
      result = result.filter((p) => advancedStructuredMatches(p, params.advancedExprJson!, matchMode));
    } else {
      result = result.filter((p) => advancedFilterRow(p, q, matchMode));
    }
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
        if (f.category === 'business') {
          // 匹配 p.tags 或 archive 中的业务标签
          if (p.tags.includes(f.label)) return true;
          const archiveBizTags = (p.archive || '').split('｜')[0] || '';
          return archiveBizTags.split(',').some((t) => t.trim() === f.label);
        }
        if (f.category === 'policyGroup') return (p.policyGroupTitle || '') === f.label;
        if (f.category === 'vsys') return (p.vsys || '') === f.label;
        if (f.category === 'assetCategory') return policyAssetCategories(p).has(f.label);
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

// ═══════════════════════════════════════════════════════
// 关键词联想 v2.0：仅资产 IP 联想 + 兜底检索
// （覆盖 v1.0「全字段格式识别联想 + 字段 chip 锁定」逻辑）
// ═══════════════════════════════════════════════════════

export type { SuggestMatch } from '@/types/security-policy';

/** 值是否为 IP 形态（单IP/网段/IP段/逗号多IP），用于区分【源IP】与【源对象】 */
function isIpLikeValue(value: string): boolean {
  return /^\d{1,3}\.\d{1,3}/.test(value.trim());
}

/** 拆出 IP 字段元素中的单项（逗号分隔） */
function splitIpParts(items: string[] | undefined): string[] {
  const out: string[] = [];
  for (const item of items ?? []) {
    for (const part of item.split(',')) {
      const t = part.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

/** token 是否命中资产主IP：前缀 / 完整IP / CIDR / IP段 / IPv6（前缀与网段按前缀近似匹配） */
export function assetMainIpMatchesToken(token: string, mainIp: string): boolean {
  const t = token.trim();
  if (!t || !mainIp) return false;
  const m = mainIp.trim();

  // IPv6 形态：完整相等 / 前缀开头（以冒号结尾视为前缀）/ 网段取地址部分（IP 段暂不支持）
  if (t.includes(':')) {
    if (t.includes('-')) return false;
    const tAddr = t.includes('/') ? (t.split('/')[0] ?? t) : t;
    const ml = m.toLowerCase();
    const tl = tAddr.toLowerCase();
    if (ml === tl) return true;
    return t.endsWith(':') && ml.startsWith(tl);
  }

  // IPv4 形态
  if (m.includes(':')) return false;
  if (t.includes('/')) return isIpInCidr(m, t);
  if (t.includes('-')) return isIpInRange(m, t);
  if (isSingleIpv4(t)) return m === t;
  return m.startsWith(t);
}

/** 关键词联想：不区分输入形态，资产主IP/其他IP、资产名称、所属项目名称三维度并行匹配（资产名称可能是 IP 形态）
 * - 资产行：IP 规则命中回显命中 IP，资产名称包含命中回显主 IP；行 = 【资产】资产名 + IP
 * - 所属项目行：所属项目名称包含命中，回显组内主 IP 列表（逗号分隔）；行 = 【所属项目】所属项目名 + 主 IP 列表
 * - 最多 10 行 */
export function suggestFieldMatches(query: string): SuggestMatch[] {
  const q = query.trim();
  if (q.length < 2) return [];

  const tokens = q.split(/[\s,，]+/).map((s) => s.trim()).filter(Boolean);
  if (!tokens.length) return [];

  const seen = new Set<string>();
  const rows: SuggestMatch[] = [];

  // 1) 资产维度：IP 与名称并行匹配，不按输入形态分叉
  for (const asset of mockAssets) {
    const ips = [asset.mainIp, ...(asset.otherIps ?? [])].filter(Boolean);
    let value = '';
    for (const t of tokens) {
      const hitIp = ips.find((ip) => assetMainIpMatchesToken(t, ip));
      if (hitIp) {
        value = hitIp;
        break;
      }
    }
    if (!value) {
      const nameHit = tokens.some((t) => asset.name.toLowerCase().includes(t.toLowerCase()));
      if (nameHit) value = asset.mainIp;
    }
    if (!value) continue;
    const dedupKey = `asset|${asset.name}|${value}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    rows.push({ label: '资产', name: asset.name, value, fillValue: value });
    if (rows.length >= 10) return sortSuggestRows(rows);
  }

  // 2) 所属项目维度：名称包含匹配，回显组内主 IP 列表
  const groupMap = new Map<string, string[]>();
  for (const asset of mockAssets) {
    const g = asset.assetGroup?.trim();
    if (!g) continue;
    if (!groupMap.has(g)) groupMap.set(g, []);
    if (!groupMap.get(g)!.includes(asset.mainIp)) groupMap.get(g)!.push(asset.mainIp);
  }
  for (const [groupName, mainIps] of groupMap) {
    const hit = tokens.some((t) => groupName.toLowerCase().includes(t.toLowerCase()));
    if (!hit) continue;
    const ipList = mainIps.join('，');
    const dedupKey = `group|${groupName}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    rows.push({ label: '所属项目', name: groupName, value: ipList, fillValue: ipList });
    if (rows.length >= 10) break;
  }

  return sortSuggestRows(rows);
}

/** 联想行排序：资产行在前、所属项目行在后，组内按回显值排序 */
function sortSuggestRows(rows: SuggestMatch[]): SuggestMatch[] {
  return [...rows].sort((a, b) => {
    const order = (r: SuggestMatch) => (r.label === '所属项目' ? 1 : 0);
    const d = order(a) - order(b);
    if (d !== 0) return d;
    return a.fillValue.localeCompare(b.fillValue);
  });
}

/** 策略行「IP 相关字段」候选值：src/dst IP形元素 + 对象IP成员 + SNAT/DNAT 转换后 toIp */
function collectPolicyIpFieldValues(p: PolicyRow): string[] {
  const set = new Set<string>();
  for (const ip of splitIpParts(p.srcIp)) if (isIpLikeValue(ip)) set.add(ip);
  for (const ip of splitIpParts(p.dstIp)) if (isIpLikeValue(ip)) set.add(ip);
  for (const members of [p.srcIpObjectIps, p.dstIpObjectIps]) {
    for (const list of Object.values(members ?? {})) {
      for (const ip of list ?? []) if (ip) set.add(ip.trim());
    }
  }
  for (const r of p.snatRules ?? []) if (r.toIp) set.add(r.toIp.trim());
  for (const r of p.dnatRules ?? []) if (r.toIp) set.add(r.toIp.trim());
  return [...set];
}

/** 策略行是否命中 IP 检索（字符串包含，速度优先：1.1.1.1 可命中 11.1.1.10） */
export function policyMatchesIpQuery(p: PolicyRow, raw: string): boolean {
  const v = raw.trim().toLowerCase();
  if (!v) return false;
  return collectPolicyIpFieldValues(p).some((x) => x.toLowerCase().includes(v));
}

/** 兜底检索结果缓存：按列表实例 + query 缓存，同一输入联想/回车不复扫 */
const keywordSearchCache = new WeakMap<PolicyRow[], Map<string, PolicyRow[]>>();

/**
 * 未选联想行的兜底检索（普通检索回车/搜索）：
 * - 不区分输入形态，按策略全部列表字段字符串包含匹配（策略ID/名称/设备/IP/区域/端口/SNAT/DNAT/应用/域名/服务/时间对象/状态/优先级/日志/优化/档案/备注等，含对象 IP 成员）
 * - 匹配模式四档语义（部分/全包含/排除/精准）保留，精准 = 名称/ID 完全等于
 */
export function keywordSearchPolicies(
  query: string,
  list: PolicyRow[],
  matchMode: SearchParams['matchMode']
): PolicyRow[] {
  const q = query.trim();
  if (!q) return [...list];

  const mode = normalizeMatchMode(matchMode);
  const ql = q.toLowerCase();

  if (mode === 'equal') {
    return list.filter((p) => p.name.toLowerCase() === ql || p.id.toLowerCase() === ql);
  }

  const cacheKey = `${q}|${mode}`;
  let cache = keywordSearchCache.get(list);
  if (cache) {
    const hit = cache.get(cacheKey);
    if (hit) return hit;
  } else {
    cache = new Map<string, PolicyRow[]>();
    keywordSearchCache.set(list, cache);
  }

  const tokens = tokenizeQuery(q);
  if (!tokens.length) return [...list];

  // 不区分输入形态：按策略全部列表字段字符串包含匹配
  const hitTokenCount = (p: PolicyRow) => {
    let count = 0;
    for (const t of tokens) {
      if (tokenMatchesRow(t, p)) count += 1;
    }
    return count;
  };

  let result: PolicyRow[];
  if (mode === 'exclude') {
    result = list.filter((p) => hitTokenCount(p) < tokens.length);
  } else if (mode === 'fullInclude') {
    result = list.filter((p) => hitTokenCount(p) === tokens.length);
  } else {
    result = list.filter((p) => hitTokenCount(p) > 0);
  }
  cache.set(cacheKey, result);
  return result;
}

/** 模拟搜索接口 */
export function searchPolicies(params: SearchParams): {
  items: PolicyRow[];
  total: number;
  tagStats: TagStats;
} {
  let items = filterPolicies(mockPolicies, params).map(toEffectivePolicyRow);

  // 评分等级筛选（在评分计算后过滤）
  const scoreLevelFilters = params.filterSelections?.scoreLevel;
  if (scoreLevelFilters && scoreLevelFilters.length > 0) {
    items = items.filter((p) => scoreLevelFilters.includes(p.scoreLevel ?? 'excellent'));
  }

  return {
    items,
    total: items.length,
    tagStats: computeTagStatsForItems(items),
  };
}

// ──────────────────────────────────────────
// 评分设置相关
// ──────────────────────────────────────────

/** 评分等级元信息 */
export const SECURITY_POLICY_SCORE_LEVEL_META: Record<
  SecurityPolicyScoreLevelKey,
  { label: string; score: number; description: string; color: 'success' | 'warning' | 'danger' | 'info' }
> = {
  excellent: { label: '无风险', score: 100, description: '策略配置规范，风险可控', color: 'success' },
  normal: { label: '低风险', score: 70, description: '策略存在少量优化空间', color: 'warning' },
  bad: { label: '中风险', score: 60, description: '策略存在较多问题，需重点治理', color: 'warning' },
  veryBad: { label: '高风险', score: 30, description: '策略存在严重问题，亟需整改', color: 'danger' },
};

/** 评分类型元信息 */
export const SECURITY_POLICY_SCORE_TYPE_META: Record<
  SecurityPolicyScoreTypeKey,
  { label: string; suggestion: string }
> = {
  redundantEffective: { label: '冗余有效', suggestion: '若为预期业务配置可加白保留，否则建议拆分大范围策略' },
  redundantIneffective: { label: '冗余无效', suggestion: '被优先级高的大范围策略覆盖，建议删除冗余无效策略' },
  noRoute: { label: '无路由', suggestion: '目的地址无有效路由，建议补齐路由或删除策略' },
  conflict: { label: '冲突', suggestion: '明确业务意图清理不符合业务的策略' },
  hidden: { label: '隐藏拒绝', suggestion: '被优先级高的大范围允许策略隐藏，建议调整顺序将拒绝策略移到允许策略之前' },
  duplicate: { label: '重复', suggestion: '保留优先级最高的策略，其余清理' },
  emptyZone: { label: '空区域', suggestion: '补齐区域或清理无效策略' },
  emptyObject: { label: '空对象', suggestion: '补齐对象成员或清理无效策略' },
  disabled: { label: '停用', suggestion: '恢复业务可启用；无业务可删除' },
  expired: { label: '过期', suggestion: '无持续需求建议删除' },
  matrixViolation: { label: '矩阵访问违规', suggestion: '按访问矩阵整改或下线' },
  highRiskPort: { label: '高危端口', suggestion: '评估后替代或加固后保留' },
  broadPolicy: { label: '宽泛', suggestion: '缩小源/目的/服务范围' },
  containsAny: { label: '含any', suggestion: '收敛为最小必要范围' },
  remarkEmpty: { label: '备注为空', suggestion: '补充备注满足审计追溯' },
  logDisabled: { label: '日志未启用', suggestion: '建议启用日志便于审计' },
  lowHit: { label: '低价值', suggestion: '建议评估策略有效性，考虑优化或移除' },
  noHit: { label: '长期无使用', suggestion: '建议确认后清理闲置策略' },
  mergeable: { label: '可合并', suggestion: '合并同类规则减少维护成本' },
  abnormal: { label: '异常策略', suggestion: 'IP或端口格式错误，请下载查看' },
};

/** 默认评分设置 */
const DEFAULT_SCORE_SETTINGS: SecurityPolicyScoreSettings = {
  veryBad: {
    key: 'veryBad',
    label: '高风险',
    score: 30,
    description: '策略存在严重问题，亟需整改',
    selectedTypes: ['conflict', 'noRoute', 'hidden', 'emptyZone', 'emptyObject'],
  },
  bad: {
    key: 'bad',
    label: '中风险',
    score: 60,
    description: '策略存在较多问题，需重点治理',
    selectedTypes: ['redundantEffective', 'redundantIneffective', 'duplicate', 'matrixViolation', 'highRiskPort', 'broadPolicy', 'containsAny'],
  },
  normal: {
    key: 'normal',
    label: '低风险',
    score: 70,
    description: '策略存在少量优化空间',
    selectedTypes: ['disabled', 'expired', 'remarkEmpty', 'logDisabled', 'mergeable'],
  },
};

/** 当前评分设置（运行时可变） */
let currentScoreSettings: SecurityPolicyScoreSettings = structuredClone(DEFAULT_SCORE_SETTINGS);

/** 获取默认评分设置 */
export function getDefaultSecurityPolicyScoreSettings(): SecurityPolicyScoreSettings {
  return structuredClone(DEFAULT_SCORE_SETTINGS);
}

/** 获取当前评分设置 */
export function getSecurityPolicyScoreSettings(): SecurityPolicyScoreSettings {
  return structuredClone(currentScoreSettings);
}

/** 保存评分设置 */
export function setSecurityPolicyScoreSettings(settings: SecurityPolicyScoreSettings): void {
  currentScoreSettings = structuredClone(settings);
}

// ──────────────────────────────────────────
// 附加筛选辅助
// ──────────────────────────────────────────

/** 判断附加筛选条件中是否有任意有效值 */
export function extraFiltersHasAny(filters: SecurityPolicyExtraFilters): boolean {
  return (
    (filters.policyId ?? '') !== '' ||
    (filters.policyName ?? '') !== '' ||
    (filters.scoreLevelLabel ?? '') !== '' ||
    (filters.priority ?? '') !== '' ||
    (filters.action ?? '') !== '' ||
    (filters.optimizeType ?? '') !== '' ||
    (filters.status ?? '') !== '' ||
    (filters.archive ?? '') !== '' ||
    (filters.srcZones ?? []).length > 0 ||
    (filters.dstZones ?? []).length > 0 ||
    (filters.srcObjects ?? []).length > 0 ||
    (filters.dstObjects ?? []).length > 0 ||
    (filters.serviceObjects ?? []).length > 0
  );
}

// ====== 命中分析 Mock 数据生成 ======

import type { HitAnalysisData, HitTrendPoint, HitStatItem, HitServiceItem, PolicyAccessRecord } from '@/types/security-policy';

/** 生成随机 IP */
function randomIp(): string {
  return `${Math.floor(Math.random() * 223) + 1}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
}

/** 在 CIDR 范围内随机生成 IP */
function randomIpInCidr(cidr: string): string {
  const m = cidr.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/);
  if (!m) return randomIp();
  const base = (parseInt(m[1]!) << 24) | (parseInt(m[2]!) << 16) | (parseInt(m[3]!) << 8) | parseInt(m[4]!);
  const mask = parseInt(m[5]!);
  const hostBits = 32 - mask;
  const maxHosts = Math.min(1 << hostBits, 256); // 最多在 /24 内取
  const offset = Math.floor(Math.random() * maxHosts);
  const ipInt = (base & (~0 << hostBits)) + offset;
  return `${(ipInt >> 24) & 0xFF}.${(ipInt >> 16) & 0xFF}.${(ipInt >> 8) & 0xFF}.${ipInt & 0xFF}`;
}

/** 为指定策略生成命中分析模拟数据，命中 IP 落在策略 CIDR 范围内，数量多样化呈现高/中/低命中率 */
export function generateHitAnalysisData(policy: { id: string; srcIp?: string[]; dstIp?: string[]; service?: string[] }): HitAnalysisData {
  const now = Date.now();
  const dayMs = 86400000;

  // ── 命中分析专用策略：hit-demo-no-hit（无命中）──
  if (policy.id === 'hit-demo-no-hit') {
    return {
      trend: [],
      accessList: [],
      srcIpHits: [],
      dstIpHits: [],
      dstPortHits: [],
      serviceHits: [],
    };
  }

  // ── 收敛演示策略：返回固定命中数据 ──
  if (policy.id === 'converge-demo') {
    const demoNow = new Date('2026-07-22T10:00:00').getTime();
    const dateStr = (offset: number) => {
      const d = new Date(demoNow - offset * dayMs);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const trend: HitTrendPoint[] = [];
    for (let i = 29; i >= 0; i--) {
      trend.push({
        date: dateStr(i),
        count: Math.floor(Math.random() * 150 + 50),
        policyRate: +(Math.random() * 15 + 50).toFixed(1),
        srcRate: +(Math.random() * 15 + 45).toFixed(1),
        dstRate: +(Math.random() * 15 + 60).toFixed(1),
        portRate: +(Math.random() * 15 + 55).toFixed(1),
        svcRate: +(Math.random() * 10 + 40).toFixed(1),
      });
    }

    const accessList: PolicyAccessRecord[] = [
      { srcIp: '1.1.1.1', natSrcIp: '203.0.113.10', dstIp: '192.168.100.1', transformDest: '10.0.0.5:8443', dstPort: '443', protocol: 'TCP', firstTime: '2026-07-20 08:00', lastTime: '2026-07-22 10:00', count: 120, firstLink: '专线001' },
      { srcIp: '10.0.0.1', natSrcIp: '172.16.1.50', dstIp: '192.168.100.1', transformDest: '10.0.0.5:8443', dstPort: '443', protocol: 'TCP', firstTime: '2026-07-19 09:00', lastTime: '2026-07-22 09:30', count: 85, firstLink: '专线001' },
      { srcIp: '3.3.3.1', natSrcIp: '10.0.0.8', dstIp: '192.168.100.1', transformDest: '10.0.0.5:8443', dstPort: '443', protocol: 'TCP', firstTime: '2026-07-18 10:00', lastTime: '2026-07-21 18:00', count: 45, firstLink: '专线002' },
      { srcIp: '3.3.3.2', natSrcIp: '10.0.0.5', dstIp: '192.168.100.1', transformDest: '10.0.0.5:8443', dstPort: '443', protocol: 'TCP', firstTime: '2026-07-17 14:00', lastTime: '2026-07-22 08:00', count: 30, firstLink: '专线002' },
      { srcIp: '4.4.4.4', natSrcIp: '-', dstIp: '192.168.100.1', transformDest: '10.0.0.5:8443', dstPort: '443', protocol: 'TCP', firstTime: '2026-07-21 11:00', lastTime: '2026-07-22 11:00', count: 60, firstLink: '专线003' },
      { srcIp: '1.1.1.1', natSrcIp: '-', dstIp: '192.168.100.1', transformDest: '10.0.0.5:8443', dstPort: '442', protocol: 'TCP', firstTime: '2026-01-15 08:00', lastTime: '2026-01-20 10:00', count: 12, firstLink: '专线001' },
    ];

    // 源IP命中：1.1.1.1、10.0.0.1（资产主 IP，命中资产）、3.3.3.1-3.3.3.2（Office部分命中）、4.4.4.4（test全命中）; CD无命中；snatIp 为转换后源IP（源IP ≠ snat）
    const srcIpHits: HitStatItem[] = [
      { name: '1.1.1.1', hitCount: 120, lastHitTime: '2026-07-22 10:00', snatIp: '203.0.113.10' },
      { name: '10.0.0.1', hitCount: 85, lastHitTime: '2026-07-22 09:30', snatIp: '172.16.1.50' },
      { name: '3.3.3.1', hitCount: 45, lastHitTime: '2026-07-21 18:00', snatIp: '10.0.0.8' },
      { name: '3.3.3.2', hitCount: 30, lastHitTime: '2026-07-22 08:00', snatIp: '10.0.0.5' },
      { name: '4.4.4.4', hitCount: 60, lastHitTime: '2026-07-22 11:00', snatIp: '-' },
    ];

    // 目的IP命中：仅 192.168.100.1（100%命中，资产主 IP 命中资产）；dnatIp 为转换后目的IP（目的IP ≠ dnat）
    const dstIpHits: HitStatItem[] = [
      { name: '192.168.100.1', hitCount: 1, lastHitTime: '2026-07-22 10:00', dnatIp: '10.0.0.5' },
    ];

    // 目的端口命中：仅 TCP_443 命中（TCP_442-443 对象中含 TCP_442+TCP_443，仅443命中; TCP_80 未命中），命中率 1/3 ≈ 33.3%；transformedPort 为转换后端口
    const dstPortHits: HitStatItem[] = [
      { name: '443', hitCount: 2, lastHitTime: '2026-07-22 10:00', transformedPort: '8443' },
    ];

    const serviceHits: HitServiceItem[] = [
      { destIp: '192.168.100.1', port: '443', protocol: 'TCP', hitCount: 2, lastHitTime: '2026-07-22 10:00' },
    ];

    return { trend, accessList, srcIpHits, dstIpHits, dstPortHits, serviceHits };
  }

  // 根据策略 id 后缀确定命中率等级（A=高, B=中, 默认=低），确保数据多样化
  const idSuffix = policy.id.split('-').pop()?.toUpperCase() || '';
  const isHighDensity = idSuffix === 'A' || idSuffix.includes('HIGH');
  const isMidDensity = idSuffix === 'B' || idSuffix.includes('MID');

  // 命中 IP 生成数量：高密度 180-220，中密度 80-120，低密度 15-40
  const genCount = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
  const srcIpCount = isHighDensity ? genCount(180, 220) : isMidDensity ? genCount(80, 120) : genCount(15, 40);
  const dstIpCount = isHighDensity ? genCount(180, 220) : isMidDensity ? genCount(80, 120) : genCount(15, 40);
  const portCount  = isHighDensity ? genCount(8, 10)   : isMidDensity ? genCount(5, 8)    : genCount(2, 5);

  // CIDR 生成辅助
  const pickCidr = (ips?: string[]) => (ips && ips.length > 0 && isCidrStr(ips[0]!)) ? ips[0]! : null;

  function isCidrStr(val: string): boolean {
    return /^\d+\.\d+\.\d+\.\d+\/\d+$/.test(val.trim());
  }

  const srcCidr = pickCidr(policy.srcIp);
  const dstCidr = pickCidr(policy.dstIp);

  // 命中趋势：过去30天
  const trend: HitTrendPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now - i * dayMs);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const baseCount = Math.floor(Math.random() * 200) + 10;
    // 趋势中的命中率也要多样化
    const trendPolicyRate = isHighDensity ? +(Math.random() * 20 + 75).toFixed(1) : isMidDensity ? +(Math.random() * 20 + 45).toFixed(1) : +(Math.random() * 20 + 10).toFixed(1);
    const trendSrcRate = isHighDensity ? +(Math.random() * 20 + 70).toFixed(1) : isMidDensity ? +(Math.random() * 20 + 40).toFixed(1) : +(Math.random() * 15 + 8).toFixed(1);
    const trendDstRate = isHighDensity ? +(Math.random() * 20 + 68).toFixed(1) : isMidDensity ? +(Math.random() * 20 + 38).toFixed(1) : +(Math.random() * 15 + 6).toFixed(1);
    const trendPortRate = isHighDensity ? +(Math.random() * 20 + 72).toFixed(1) : isMidDensity ? +(Math.random() * 20 + 42).toFixed(1) : +(Math.random() * 10 + 5).toFixed(1);
    trend.push({
      date: dateStr,
      count: baseCount,
      policyRate: trendPolicyRate,
      srcRate: trendSrcRate,
      dstRate: trendDstRate,
      portRate: trendPortRate,
      svcRate: +(Math.random() * 10 + 3).toFixed(1),
    });
  }

  // 策略访问记录
  const accessList: PolicyAccessRecord[] = [
    { srcIp: '192.168.1.5', natSrcIp: '110.1.1.1', dstIp: '10.0.0.5', transformDest: '172.168.8.12:80', dstPort: '80', protocol: 'TCP', firstTime: '2026-03-06 11:10', lastTime: '2026-03-07 12:10', count: 22, firstLink: '专线001' },
    { srcIp: '192.168.1.6', natSrcIp: '-', dstIp: '10.0.0.6', transformDest: '10.0.0.6', dstPort: '443', protocol: 'TCP', firstTime: '2026-03-05 09:00', lastTime: '2026-03-07 14:30', count: 15, firstLink: '专线002' },
    { srcIp: '10.10.10.1', natSrcIp: '110.1.1.2', dstIp: '172.16.0.10', transformDest: '172.168.8.12:8080', dstPort: '8080', protocol: 'TCP', firstTime: '2026-03-04 08:20', lastTime: '2026-03-06 18:00', count: 31, firstLink: '专线003' },
    { srcIp: '192.168.2.10', natSrcIp: '-', dstIp: '10.0.1.20', transformDest: '10.0.1.20', dstPort: '3306', protocol: 'TCP', firstTime: '2026-03-03 14:00', lastTime: '2026-03-07 09:15', count: 8, firstLink: '专线001' },
    { srcIp: '172.16.1.50', natSrcIp: '110.1.1.3', dstIp: '10.0.2.30', transformDest: '172.168.9.50:443', dstPort: '443', protocol: 'TCP', firstTime: '2026-03-02 10:30', lastTime: '2026-03-05 16:45', count: 18, firstLink: '专线004' },
  ];

  // 源IP命中：在策略 CIDR 范围内生成
  const srcIpHits: HitStatItem[] = Array.from({ length: srcIpCount }, () => ({
    name: srcCidr ? randomIpInCidr(srcCidr) : randomIp(),
    hitCount: Math.floor(Math.random() * 500) + 1,
    lastHitTime: new Date(now - Math.floor(Math.random() * 7 * dayMs)).toISOString().replace('T', ' ').slice(0, 19),
  })).sort((a, b) => b.hitCount - a.hitCount);

  // 目的IP命中：在策略 CIDR 范围内生成
  const dstIpHits: HitStatItem[] = Array.from({ length: dstIpCount }, () => ({
    name: dstCidr ? randomIpInCidr(dstCidr) : randomIp(),
    hitCount: Math.floor(Math.random() * 300) + 1,
    lastHitTime: new Date(now - Math.floor(Math.random() * 7 * dayMs)).toISOString().replace('T', ' ').slice(0, 19),
  })).sort((a, b) => b.hitCount - a.hitCount);

  // 目的端口命中
  const commonPorts = [22, 80, 443, 3306, 8080, 8443, 6379, 5432, 27017, 9090];
  const dstPortHits: HitStatItem[] = commonPorts.slice(0, portCount).map((port) => ({
    name: String(port),
    hitCount: Math.floor(Math.random() * 400) + 1,
    lastHitTime: new Date(now - Math.floor(Math.random() * 7 * dayMs)).toISOString().replace('T', ' ').slice(0, 19),
  })).sort((a, b) => b.hitCount - a.hitCount);

  // 服务命中
  const protocols = ['TCP', 'UDP', 'TCP', 'TCP', 'UDP', 'TCP', 'TCP', 'UDP', 'TCP', 'TCP'];
  const serviceHits: HitServiceItem[] = Array.from({ length: 10 }, (_, i) => ({
    destIp: dstCidr ? randomIpInCidr(dstCidr) : randomIp(),
    port: String(commonPorts[i % commonPorts.length]),
    protocol: protocols[i] ?? 'TCP',
    hitCount: Math.floor(Math.random() * 250) + 1,
    lastHitTime: new Date(now - Math.floor(Math.random() * 7 * dayMs)).toISOString().replace('T', ' ').slice(0, 19),
  })).sort((a, b) => b.hitCount - a.hitCount);

  return { trend, accessList, srcIpHits, dstIpHits, dstPortHits, serviceHits };
}

// ====== 命中分析页面专用 Mock 数据（仅3条） ======

/** 命中分析页面专用的策略列表（不影响安全策略表） */
export const mockHitAnalysisPolicies: PolicyRow[] = [
  // ── 1. 无命中策略 ──
  {
    id: 'hit-demo-no-hit',
    name: 'pol_no_hit',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统A',
    enabled: true,
    priority: 50,
    action: 'deny',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.0/8'],
    dstIp: ['172.16.0.0/16'],
    service: ['TCP_443'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '无命中示例：策略长期无流量命中',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: ['测试'],
    lifecycleFlags: [],
    qualityFlags: ['redundantIneffective'],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '测试组',
  },

  // ── 2. 收敛演示策略（含对象、单IP、IP段）──
  {
    id: 'converge-demo',
    name: 'pol_test2026',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 15,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['1.1.1.1-1.1.1.2', '10.0.0.1', 'Office', 'CD', 'test'],
    srcIpObjectIps: {
      'Office': ['3.3.3.1', '3.3.3.2', '3.3.3.3', '3.3.3.4', '3.3.3.5'],
      'CD': ['5.5.5.1', '5.5.5.2', '5.5.5.3', '5.5.5.4', '5.5.5.5'],
      'test': ['4.4.4.4'],
    },
    dstIp: ['192.168.100.1'],
    service: ['TCP_442-443', 'TCP_80'],
    serviceObjectDetails: {
      'TCP_442-443': ['TCP_442', 'TCP_443'],
    },
    snatRules: [
      natRule('1.1.1.1', '203.0.113.10', 'snatrule_conv_1', true),
      natRule('10.0.0.1', '172.16.1.50', 'snatrule_conv_2', true),
      natRule('3.3.3.1', '10.0.0.8', 'snatrule_conv_3', true),
      natRule('3.3.3.2', '10.0.0.5', 'snatrule_conv_4', true),
    ],
    dnatRules: [natRule('192.168.100.1', '10.0.0.5', 'dnatrule_conv', true)],
    dnatMatchMode: '先dnat后策略',
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '收敛演示：源IP含IP范围/单IP/对象，目的IP=192.168.100.1(100%命中)，端口TCP_442-443(对象含TCP_442+TCP_443,仅TCP_443命中33.3%)+TCP_80(非对象,未命中)',
    remarkFlags: {},
    hitCount: 340,
    hitFirstTime: '2026-05-20 08:00',
    hitLastTime: '2026-07-22 10:00',
    hitPolicyRate: 50,
    hitSrcRate: 80,
    hitDstRate: 100,
    hitSvcRate: 33.3,
    tags: ['测试'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '测试组',
  },

  // ── 3. 资产匹配演示（源IP逗号多IP + 目的IP单IP，均命中资产梳理表）──
  {
    id: 'hit-demo-asset-match',
    name: 'pol_asset_match',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    vsys: '虚系统B',
    enabled: true,
    priority: 25,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['10.0.0.1,10.0.0.5', '192.168.1.0/24'],
    dstIp: ['10.0.0.8', '192.168.100.1'],
    service: ['TCP_22'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '资产匹配演示：源IP逗号多IP(10.0.0.1,10.0.0.5)与目的IP(10.0.0.8,192.168.100.1)均命中资产主IP',
    remarkFlags: {},
    hitCount: 1280,
    hitFirstTime: '2026-07-01 09:00',
    hitLastTime: '2026-07-22 18:30',
    hitPolicyRate: 90,
    hitSrcRate: 88,
    hitDstRate: 92,
    hitSvcRate: 85,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
  },

  // ── 4. 关键词联想演示（源IP单IP + 目的IP单IP + 备注含关联网络）──
  {
    id: 'kw-demo-suggest',
    name: 'pol_sw_distri',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    enabled: true,
    priority: 30,
    action: 'allow',
    srcZone: 'Trust',
    dstZone: 'Untrust',
    srcIp: ['1.1.1.2'],
    dstIp: ['1.1.3.3'],
    service: ['TCP_80'],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    archive: '',
    remark: '关键词联想演示：办公区汇聚链路 SW-Distri网络 放行',
    remarkFlags: {},
    hitCount: 520,
    hitFirstTime: '2026-07-10 08:20',
    hitLastTime: '2026-07-22 17:10',
    hitPolicyRate: 72,
    hitSrcRate: 70,
    hitDstRate: 74,
    hitSvcRate: 60,
    tags: ['办公网'],
    lifecycleFlags: [],
    qualityFlags: [],
    riskFlags: [],
    containsAny: false,
    policyGroupTitle: '办公网出口组',
  },

  // ── 合规设备补充策略（用于违规忽略-指定策略按防火墙选择）──
  demoPolicy('cmp-fw2-1', '办公网访问-Web', 'fw-2', 'FG-102C', {
    service: ['TCP_80', 'TCP_443'],
    dstIp: ['10.2.1.0/24'],
  }),
  demoPolicy('cmp-fw2-2', '运维远程', 'fw-2', 'FG-102C', {
    service: ['TCP_22'],
    dstIp: ['10.2.2.0/24'],
  }),
  demoPolicy('cmp-fw3-1', '数据库访问', 'fw-3', 'FG-201C', {
    service: ['TCP_3306'],
    dstIp: ['10.2.3.0/24'],
  }),
  demoPolicy('cmp-fw3-2', '监控访问', 'fw-3', 'FG-201C', {
    service: ['TCP_8080'],
    dstIp: ['10.2.4.0/24'],
  }),
  demoPolicy('cmp-fw5-1', '应用发布', 'fw-5', 'FG-301C', {
    service: ['TCP_8443'],
    dstIp: ['10.2.5.0/24'],
  }),
  demoPolicy('cmp-fw5-2', '文件传输', 'fw-5', 'FG-301C', {
    service: ['TCP_21'],
    dstIp: ['10.2.6.0/24'],
  }),
  demoPolicy('cmp-fw6-1', '邮件访问', 'fw-6', 'FG-302C', {
    service: ['TCP_25', 'TCP_110'],
    dstIp: ['10.2.7.0/24'],
  }),
  demoPolicy('cmp-fw6-2', '堡垒机访问', 'fw-6', 'FG-302C', {
    service: ['TCP_3389'],
    dstIp: ['10.2.8.0/24'],
  }),
];

/**
 * 命中分析页面专用搜索（从 mockHitAnalysisPolicies 中检索）
 * 不影响安全策略页面的 mockPolicies
 */
export function searchHitAnalysisPolicies(params: SearchParams): {
  items: PolicyRow[];
  total: number;
  tagStats: TagStats;
} {
  let items = filterPolicies(mockHitAnalysisPolicies, params).map(toEffectivePolicyRow);

  // 评分等级筛选
  const scoreLevelFilters = params.filterSelections?.scoreLevel;
  if (scoreLevelFilters && scoreLevelFilters.length > 0) {
    items = items.filter((p) => scoreLevelFilters.includes(p.scoreLevel ?? 'excellent'));
  }

  return {
    items,
    total: items.length,
    tagStats: computeTagStatsForItems(items),
  };
}
