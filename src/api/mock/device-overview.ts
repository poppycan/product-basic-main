/**
 * 网络设备概览 - Mock 数据聚合
 *
 * 基于现有 Mock 数据源聚合生成设备概览数据。
 * 后续可替换为后端 API 调用。
 */

import { mockDeviceTree } from '@/api/mock/security-policy';
import { mockPolicyHitAnalysisRows } from '@/api/mock/policy-hit-analysis';
import { mockInterfaceRoutes } from '@/api/mock/device-interface-route';
import { generateMockAlarmEvents } from '@/api/mock/alarm-center';
import { generateHitAnalysisData } from '@/api/mock/security-policy';
import type {
  DeviceOverview,
  DeviceLocation,
  CollectionStatus,
  ScoreSettings,
  GlobalOverview,
  ScoreBreakdown,
  ScoreLevel,
  FeatureStatus,
  ComplianceResult,
  HitLevel,
  ObjectProblemDetail,
  PolicyDetail,
  CpuInfo,
  MemoryInfo,
  DiskInfo,
} from '@/types/device-overview';
import type { FirewallDevice } from '@/types/security-policy';

// ── 默认评分设置 ──

const SCORE_SETTINGS_STORAGE_KEY = 'deviceOverview.scoreSettings';

export const DEFAULT_SCORE_SETTINGS: ScoreSettings = {
  weights: {
    collection: 20,
    alarm: 30,
    configHealth: 20,
    hardware: 30,
  },
  levels: {
    poorFair: 50,
    fairGood: 70,
    goodExcellent: 90,
  },
};

export function getScoreSettings(): ScoreSettings {
  try {
    const raw = localStorage.getItem(SCORE_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ScoreSettings;
      // 基本校验：权重和等级区间都存在
      if (parsed.weights && parsed.levels) return parsed;
    }
  } catch {
    /* ignore */
  }
  return JSON.parse(JSON.stringify(DEFAULT_SCORE_SETTINGS));
}

export function saveScoreSettings(settings: ScoreSettings): void {
  localStorage.setItem(SCORE_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

const ALARM_STORAGE_KEY = 'deviceOverview.alarmSettings';

function getAlarmThreshold(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(ALARM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed[key] === 'number') return parsed[key];
    }
  } catch { /* ignore */ }
  return fallback;
}

// ── 设备名称映射（告警 → 概览） ──

const DEVICE_NAME_ALIAS_MAP: Record<string, string> = {
  'FW-Beijing-01': 'FG-101C',
  'FW-Shanghai-02': 'FG-102A',
  'SW-Core-01': 'SW-201',
  'WAF-DMZ-01': 'LB-301',
};

function mapAlarmDeviceName(alarmName: string): string {
  return DEVICE_NAME_ALIAS_MAP[alarmName] ?? alarmName;
}

// ── 工具函数 ──

/** 近7天日期数组（从昨天往前推7天） */
function getLast7Days(): string[] {
  const days: string[] = [];
  const now = Date.now();
  const dayMs = 86400000;
  for (let i = 7; i >= 1; i--) {
    const d = new Date(now - i * dayMs);
    days.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    );
  }
  return days;
}

/** 解析设备位置 */
function resolveLocation(device: FirewallDevice): DeviceLocation | undefined {
  const loc = device.location;
  if (!loc) return undefined;
  if (loc.includes('互联网') || loc.includes('边界')) return 'internet-boundary';
  if (loc.includes('核心')) return 'intranet-inner';
  if (loc.includes('外侧')) return 'intranet-edge';
  return undefined;
}

/** 解析采集状态 */
function resolveCollectionStatus(device: FirewallDevice): CollectionStatus {
  if (!device.enabled) return 'stopped';
  // 明确采集失败
  if (device.lastFetchSuccess === false) return 'abnormal';
  // 有采集成功记录或配置更新时间 → 正常
  if (device.lastFetchAt || device.lastFetchSuccess || device.lastConfigUpdatedAt) return 'normal';
  // 从无采集
  return 'stopped';
}

/** 随机决定是否让采集失败（约 20% 概率） */
function shouldBeAbnormal(deviceName: string): boolean {
  // 固定让某些设备异常方便测试
  if (deviceName.includes('FW-Beijing')) return true;
  if (deviceName.includes('WAF')) return true;
  return Math.random() < 0.2;
}

/** 随机决定是否为"从未采集过数据"（约 10% 概率） */
function shouldBeNeverCollected(deviceName: string): boolean {
  // 固定让某设备从未采集过方便测试
  if (deviceName.includes('LB')) return true;
  return Math.random() < 0.1;
}

/** 采集失败原因池 */
const FAIL_REASONS = [
  'SNMP连接超时',
  'Community认证失败',
  '设备无响应',
  'SNMP版本不匹配',
  'OID不可达',
  '网络不可达',
];

/** 生成最近时间戳（模拟选中时间段内最后一次采集时间） */
function randomRecentTime(): string {
  const now = Date.now();
  const offset = Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000); // 最近7天内
  const d = new Date(now - offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 生成趋势点数组 */
function generateTrend(len: number, base: number, variance: number, maxVal = 100): number[] {
  const points: number[] = [];
  let val = base;
  for (let i = 0; i < len; i++) {
    val += (Math.random() - 0.5) * variance;
    val = Math.max(0, Math.min(maxVal, Math.round(val)));
    points.push(val);
  }
  return points;
}

/** 生成多实例 CPU 数据 */
function generateCpus(count: number, isDemo: boolean): CpuInfo[] {
  const cpus: CpuInfo[] = [];
  for (let i = 0; i < count; i++) {
    const usage = isDemo ? 80 + Math.floor(Math.random() * 15) : Math.floor(Math.random() * 40) + 25;
    const temp = isDemo ? 65 + Math.floor(Math.random() * 20) : Math.floor(Math.random() * 30) + 25;
    cpus.push({
      name: `CPU ${i + 1}`,
      usage,
      temperature: temp,
      usageTrend: generateTrend(14, usage, isDemo ? 16 : 10),
      tempTrend: generateTrend(14, temp, isDemo ? 10 : 6, 100),
    });
  }
  return cpus;
}

/** 生成多实例内存数据 */
function generateMemories(count: number, isDemo: boolean): MemoryInfo[] {
  const sizes = ['8GB', '16GB', '32GB', '64GB'];
  const memories: MemoryInfo[] = [];
  for (let i = 0; i < count; i++) {
    const usage = isDemo ? 82 + Math.floor(Math.random() * 13) : Math.floor(Math.random() * 50) + 20;
    memories.push({
      name: `DIMM-${String.fromCharCode(65 + i)}1`,
      usage,
      total: sizes[Math.floor(Math.random() * sizes.length)]!,
      usageTrend: generateTrend(14, usage, isDemo ? 14 : 8),
    });
  }
  return memories;
}

/** 生成多实例磁盘数据 */
function generateDisks(count: number): DiskInfo[] {
  const totals = ['500GB', '1TB', '2TB', '256GB', '4TB'];
  const disks: DiskInfo[] = [];
  for (let i = 0; i < count; i++) {
    const pct = Math.floor(Math.random() * 60) + 10;
    const total = totals[Math.floor(Math.random() * totals.length)]!;
    disks.push({
      name: `sd${String.fromCharCode(97 + i)}`,
      usage: pct,
      total,
      used: pct + '%',
      remaining: (100 - pct) + '%',
    });
  }
  return disks;
}

// ── 主聚合函数 ──

export function generateMockDeviceOverviews(): DeviceOverview[] {
  const overviews: DeviceOverview[] = [];

  // 预加载告警数据
  const allAlarms = generateMockAlarmEvents(200);
  const alarmByDevice = new Map<string, typeof allAlarms>();
  for (const alarm of allAlarms) {
    const mappedName = mapAlarmDeviceName(alarm.deviceName);
    if (!alarmByDevice.has(mappedName)) alarmByDevice.set(mappedName, []);
    alarmByDevice.get(mappedName)!.push(alarm);
  }

  // 预加载命中分析数据（按设备名缓存）
  const hitCache = new Map<string, number[]>();
  const hitAnalysisDeviceIds = new Set(
    mockPolicyHitAnalysisRows.map((r) => r.deviceId),
  );

  // 预加载路由数据
  const routesByDevice = new Map<string, typeof mockInterfaceRoutes>();
  for (const route of mockInterfaceRoutes) {
    if (!routesByDevice.has(route.deviceId)) routesByDevice.set(route.deviceId, []);
    routesByDevice.get(route.deviceId)!.push(route);
  }

  // 遍历设备树
  for (const group of mockDeviceTree) {
    const groupId = group.id;
    const groupName = group.name;

    for (const device of group.children) {
      const deviceId = device.id;
      const deviceName = device.name;

      // 制造一个高占用的示例设备：FG-101C（定义在采集状态之前）
      const isDemoDevice = deviceName === 'FG-101C';

      // ── 采集状态 ──
      const neverCollected = shouldBeNeverCollected(deviceName);
      const isAbnormalDevice = shouldBeAbnormal(deviceName);
      const collectionStatus = neverCollected
        ? 'stopped'
        : isDemoDevice
          ? 'normal'
          : isAbnormalDevice
            ? 'abnormal'
            : resolveCollectionStatus(device);

      // ── 采集失败/从未采集字段 ──
      const lastCollectionSuccess = neverCollected ? false : !isAbnormalDevice;
      const lastCollectionTime = neverCollected ? undefined : randomRecentTime();
      const collectionFailReason = (neverCollected || isAbnormalDevice)
        ? FAIL_REASONS[Math.floor(Math.random() * FAIL_REASONS.length)]
        : undefined;

      // ── 策略概况 ──
      const policyTotal = device.policyTotal;
      const policyProblemCount = device.problemCount;
      const policyAbnormalCount = device.abnormalCount ?? 0;

      // ── 对象概况（mock 数据，按比例生成） ──
      const objectTotal = Math.floor(Math.random() * 80) + 10;
      const objectReferenced = Math.floor(objectTotal * (0.3 + Math.random() * 0.5));

      // ── 命中概况 ──
      const deviceHits = mockPolicyHitAnalysisRows.filter((r) => r.deviceId === deviceId);
      const hitRate = deviceHits.length
        ? Math.round(deviceHits.reduce((s, r) => s + r.hitLevelPct, 0) / deviceHits.length)
        : 0;
      const noHitPolicyCount = deviceHits.filter((r) => r.hitCount === 0).length;
      const lowHitPolicyCount = deviceHits.filter((r) => r.hitCount > 0 && r.hitLevelPct < 30).length;

      // ── 命中趋势 ──
      const hasHitTrend = device.policyAnalysisEnabled ?? false;
      let hitWeeklyTrend: number[] = [];
      let avgDailyHits = 0;
      if (hasHitTrend && hitAnalysisDeviceIds.has(deviceId)) {
        // 从缓存或生成趋势数据
        if (!hitCache.has(deviceId)) {
          const hitData = generateHitAnalysisData({ id: deviceId });
          const last7 = hitData.trend.slice(-7);
          hitCache.set(deviceId, last7.map((p) => p.count));
        }
        hitWeeklyTrend = hitCache.get(deviceId) ?? [];
        avgDailyHits = hitWeeklyTrend.length
          ? Math.round(hitWeeklyTrend.reduce((a, b) => a + b, 0) / hitWeeklyTrend.length)
          : 0;
      }

      // ── 路由概况 ──
      const deviceRoutes = routesByDevice.get(deviceId) ?? [];
      const routeCount = deviceRoutes.length;
      const interfaceCount = new Set(deviceRoutes.map((r) => r.interfaceName)).size;
      const directConnectionCount = deviceRoutes.filter((r) => r.source === 'config').length;
      const indirectConnectionCount = deviceRoutes.filter((r) => r.source === 'custom').length;

      // ── 告警趋势（仅统计硬件设备相关告警） ──
      const HARDWARE_ALARM_CATEGORIES = ['device_alarm', 'device_perf_alarm', 'system_resource_alarm'];
      const deviceAlarms = (alarmByDevice.get(deviceName) ?? []).filter(
        (a) => HARDWARE_ALARM_CATEGORIES.includes(a.categoryKey)
      );
      const last7Days = getLast7Days();
      const alarmWeeklyTrend: number[] = [];
      let alarmWeeklyTotal = 0;
      let alarmPendingCount = 0;
      const alarmLevelBreakdown = { high: 0, medium: 0, low: 0 };

      for (const dayStr of last7Days) {
        const dayStart = new Date(dayStr).getTime();
        const dayEnd = dayStart + 86400000;
        const dayCount = deviceAlarms.filter((a) => {
          const t = new Date(a.time).getTime();
          return t >= dayStart && t < dayEnd;
        }).length;
        alarmWeeklyTrend.push(dayCount);
        alarmWeeklyTotal += dayCount;
      }
      // 待处理告警仅统计近7天内的，确保 ≤ alarmWeeklyTotal
      const weekAgo = Date.now() - 7 * 86400000;
      alarmPendingCount = deviceAlarms.filter((a) => a.status === 'pending' && new Date(a.time).getTime() >= weekAgo).length;
      alarmPendingCount = Math.min(alarmPendingCount, alarmWeeklyTotal); // 确保待处理数不超总数
      for (const alarm of deviceAlarms) {
        if (alarm.level === 'high') alarmLevelBreakdown.high++;
        else if (alarm.level === 'medium') alarmLevelBreakdown.medium++;
        else alarmLevelBreakdown.low++;
      }

      // ── 设备类型 ──
      const deviceType = mapDeviceKindToType(deviceName, device.model);

      // ── 按设备类型限制功能可用性 ──
      const isFirewall = deviceType === 'firewall';
      const isRouterLb = deviceType === 'router-switch' || deviceType === 'load-balance';

      const analysisEnabled = (isFirewall || isRouterLb) ? (device.policyAnalysisEnabled ?? false) : false;
      const complianceEnabled = isFirewall ? (device.complianceEnabled ?? false) : false;
      const backupEnabled = device.backupEnabled ?? false;
      const pathAnalysisEnabled = device.performanceEnabled ?? false;
      const performanceEnabled = device.performanceEnabled ?? false;
      const hitAnalysisEnabled = isFirewall ? (device.policyAnalysisEnabled ?? false) : false;

      // ── 功能模块状态 ──
      const policyAnalysisStatus: FeatureStatus = collectionStatus === 'normal' ? 'normal' : 'abnormal';
      const complianceStatus: ComplianceResult = complianceEnabled
        ? (device.id === 'fw-demo-compfail' ? 'abnormal' : (device.id === 'fw-demo-compviolation' ? 'violation' : (Math.random() > 0.3 ? 'compliant' : 'violation')))
        : 'unanalyzed';
      const backupStatus: FeatureStatus = backupEnabled
        ? (Math.random() > 0.2 ? 'normal' : 'abnormal')
        : 'abnormal';

      // ── 对象问题 ──
      const objectProblemDetail: ObjectProblemDetail = {
        emptyObjects: Math.floor(Math.random() * 5),
        unreferencedObjects: Math.floor(Math.random() * 8),
        expiredObjects: Math.floor(Math.random() * 3),
        duplicateObjects: Math.floor(Math.random() * 4),
      };
      const objectProblemCount =
        objectProblemDetail.emptyObjects +
        objectProblemDetail.unreferencedObjects +
        objectProblemDetail.expiredObjects +
        objectProblemDetail.duplicateObjects;

      // ── 命中等级与统计 ──
      const hitLevel: HitLevel = hitRate >= 70 ? 'high' : hitRate > 0 ? (hitRate >= 30 ? 'medium' : 'low') : 'zero';
      // 命中各等级计数（仅防火墙，其他设备填0）
      const hasHitStats = isFirewall && hitAnalysisEnabled;
      const hitTotal = policyTotal || 1;
      const hitCountHigh = hasHitStats ? Math.floor(hitTotal * (hitRate / 100) * 0.35) : 0;
      const hitCountMedium = hasHitStats ? Math.floor(hitTotal * (hitRate / 100) * 0.40) : 0;
      const hitCountLow = hasHitStats ? Math.floor(hitTotal * ((100 - hitRate) / 100) * 0.5) : 0;
      const hitCountZero = hasHitStats ? policyTotal - hitCountHigh - hitCountMedium - hitCountLow : 0;

      // ── 按设备类型的策略详情 ──
      const policyDetail: PolicyDetail = {};
      if (deviceType === 'firewall') {
        policyDetail.securityPolicyTotal = policyTotal;
        policyDetail.securityPolicyProblem = policyProblemCount;
      } else if (deviceType === 'router-switch') {
        policyDetail.aclPolicyTotal = Math.floor(policyTotal * 0.6);
        policyDetail.aclPolicyProblem = Math.floor(policyProblemCount * 0.5);
      } else if (deviceType === 'load-balance') {
        policyDetail.vsPolicyTotal = Math.floor(policyTotal * 0.4);
        policyDetail.poolPolicyTotal = Math.floor(policyTotal * 0.6);
        // 负载均衡不显示问题数
      } else {
        policyDetail.otherPolicyCount = policyTotal;
      }

      // ── 构建 DeviceOverview（评分暂为占位，由评分引擎计算） ──
      // 在线状态：采集正常的设备大概率在线，采集异常/停用的设备随机
      const onlineStatus = collectionStatus === 'normal'
        ? (Math.random() > 0.15 ? 'online' as const : 'offline' as const)
        : (Math.random() > 0.5 ? 'online' as const : 'offline' as const);

      // ── 多实例硬件数据 ──
      const cpuCount = isDemoDevice ? 4 : (Math.floor(Math.random() * 3) + 1);  // 1-4 CPUs
      const memCount = isDemoDevice ? 2 : (Math.floor(Math.random() * 2) + 1);   // 1-2 内存模块
      const diskCount = Math.floor(Math.random() * 3) + 1;                        // 1-3 磁盘

      const cpus = generateCpus(cpuCount, isDemoDevice);
      const memoryModules = generateMemories(memCount, isDemoDevice);
      const disks = generateDisks(diskCount);

      // 从多实例派生聚合值
      // CPU：所有实例逐点平均 → 趋势 + 最后点数值
      const hwCpuTrend = cpus.length
        ? cpus[0]!.usageTrend.map((_, i) =>
            Math.round(cpus.reduce((s, c) => s + (c.usageTrend[i] ?? 0), 0) / cpus.length)
          )
        : [];
      const hwCpuUsage = hwCpuTrend.length ? hwCpuTrend[hwCpuTrend.length - 1] : 0;
      // 内存：只有一个模块，直接取趋势最后点
      const hwMemTrend = memoryModules[0]?.usageTrend ?? [];
      const hwMemUsage = hwMemTrend.length ? hwMemTrend[hwMemTrend.length - 1] : 0;
      // 磁盘：加权使用率 = sum(已用) / sum(总量) × 100
      const parseDiskGB = (s: string) => {
        const num = parseFloat(s);
        if (s.endsWith('TB') || s.endsWith('T')) return num * 1024;
        return num; // GB
      };
      const diskTotalGB = disks.reduce((s, d) => s + parseDiskGB(d.total), 0);
      const diskUsedGB = disks.reduce((s, d) => s + parseDiskGB(d.total) * d.usage / 100, 0);
      const hwDiskUsage = diskTotalGB > 0 ? Math.round(diskUsedGB / diskTotalGB * 100) : 0;
      const hwTemperature = Math.max(...cpus.map(c => c.temperature));
      const hwDiskTrend: number[] = [];

      const hwCpuNormal = cpus.every(c => c.usage < getAlarmThreshold('cpuThreshold', 85));
      const hwMemNormal = memoryModules.every(m => m.usage < getAlarmThreshold('memoryThreshold', 88));
      const hwTempNormal = cpus.every(c => c.temperature < getAlarmThreshold('temperatureThreshold', 68));
      const hwFanNormal = Math.random() > 0.08;
      const hwPowerNormal = onlineStatus === 'online';
      const hwDiskNormal = disks.every(d => d.usage < getAlarmThreshold('diskThreshold', 85));
      const hwInterfaceDown = Math.random() > 0.85 ? Math.floor(Math.random() * 3) + 1 : 0;

      const hardwareStatus = {
        cpuNormal: hwCpuNormal,
        memoryNormal: hwMemNormal,
        temperatureNormal: hwTempNormal,
        fanNormal: hwFanNormal,
        powerNormal: hwPowerNormal,
        diskNormal: hwDiskNormal,
      };
      const hardwareAbnormalCount = Object.values(hardwareStatus).filter(v => !v).length;

      // ── 统计处于告警状态的指标数（卡片上显示红/橙色的项目） ──
      let alarmIndicators = 0;
      if (hwInterfaceDown > 0) alarmIndicators++;                          // 接口 DOWN
      if (!hwFanNormal) alarmIndicators++;                                  // 风扇异常
      if (!hwPowerNormal) alarmIndicators++;                                // 电源离线
      if (!hwTempNormal || hwTemperature >= 75) alarmIndicators++;          // 温度异常/偏高
      if (!hwMemNormal || hwMemUsage! >= 60) alarmIndicators++;              // 内存异常/偏高
      if (!hwCpuNormal || hwCpuUsage! >= 60) alarmIndicators++;              // CPU异常/偏高
      if (!hwDiskNormal || hwDiskUsage >= 60) alarmIndicators++;            // 磁盘异常/偏高

      // ── 确保告警总数 ≥ 告警指标数 ──
      const minAlarmTotal = alarmIndicators;
      const adjustedAlarmTotal = Math.max(alarmWeeklyTotal, minAlarmTotal + Math.floor(Math.random() * 5));
      const adjustedAlarmPending = Math.min(
        Math.max(alarmPendingCount, alarmIndicators > 0 ? Math.ceil(alarmIndicators / 2) : 0),
        adjustedAlarmTotal,
      );

      // ── 确保 alarmLevelBreakdown 总和 == adjustedAlarmTotal ──
      const origBreakdownTotal = alarmLevelBreakdown.high + alarmLevelBreakdown.medium + alarmLevelBreakdown.low;
      if (origBreakdownTotal > 0) {
        const scale = adjustedAlarmTotal / origBreakdownTotal;
        let h = Math.round(alarmLevelBreakdown.high * scale);
        let m = Math.round(alarmLevelBreakdown.medium * scale);
        let l = adjustedAlarmTotal - h - m;
        if (l < 0) { m += l; l = 0; }
        if (m < 0) { h += m; m = 0; }
        alarmLevelBreakdown.high = Math.max(0, h);
        alarmLevelBreakdown.medium = Math.max(0, m);
        alarmLevelBreakdown.low = Math.max(0, l);
      } else {
        alarmLevelBreakdown.high = Math.floor(adjustedAlarmTotal * 0.3);
        alarmLevelBreakdown.medium = Math.floor(adjustedAlarmTotal * 0.4);
        alarmLevelBreakdown.low = adjustedAlarmTotal - alarmLevelBreakdown.high - alarmLevelBreakdown.medium;
      }

      overviews.push({
        deviceId,
        deviceName,
        deviceIp: device.ip ?? '-',
        deviceType,
        deviceRole: isFirewall ? (Math.random() > 0.6 ? 'master' as const : 'standby' as const) : undefined,
        groupId,
        groupName,
        location: resolveLocation(device),
        enabled: device.enabled,
        collectionStatus,
        lastCollectionSuccess,
        lastCollectionTime,
        collectionFailReason,
        neverCollected,
        onlineStatus,
        fetchMode: device.fetchMode,
        lastConfigUpdatedAt: device.lastConfigUpdatedAt,
        analysisEnabled,
        complianceEnabled,
        backupEnabled,
        performanceEnabled,
        hitAnalysisEnabled,
        pathAnalysisEnabled,
        lastFetchAt: device.lastConfigUpdatedAt,
        policyAnalysisStatus,
        complianceStatus,
        backupStatus,
        backupCount: backupEnabled ? Math.floor(Math.random() * 30) + 1 : 0,
        backupLatestAt: backupEnabled
          ? new Date(Date.now() - Math.floor(Math.random() * 7) * 86400000)
              .toISOString().slice(0, 16).replace('T', ' ')
          : undefined,
        compliancePassCount: complianceEnabled ? Math.floor(policyTotal * 0.8) : 0,
        complianceFailCount: complianceEnabled ? Math.floor(policyTotal * 0.2) : 0,
        complianceLatestAt: complianceEnabled && complianceStatus === 'compliant'
          ? new Date(Date.now() - Math.floor(Math.random() * 14) * 86400000)
              .toISOString().slice(0, 16).replace('T', ' ')
          : undefined,
        policyTotal,
        policyProblemCount,
        policyAbnormalCount,
        policyDetail,
        objectTotal,
        objectReferenced,
        objectProblemDetail,
        objectProblemCount,
        hitRate,
        hitLevel,
        noHitPolicyCount,
        lowHitPolicyCount,
        hitCountHigh,
        hitCountMedium,
        hitCountLow,
        hitCountZero,
        interfaceCount,
        routeCount,
        directConnectionCount,
        indirectConnectionCount,
        hitWeeklyTrend,
        avgDailyHits,
        alarmWeeklyTrend,
        alarmWeeklyTotal: adjustedAlarmTotal,
        alarmPendingCount: adjustedAlarmPending,
        alarmLevelBreakdown,
        // ── 硬件状态 ──
        hardwareStatus,
        hardwareAbnormalCount,
        // ── 多实例硬件数据 ──
        cpus,
        memoryModules,
        disks,
        // ── 硬件实时指标（由多实例派生） ──
        cpuUsage: hwCpuUsage!,
        memoryUsage: hwMemUsage!,
        diskUsage: hwDiskUsage,
        cpuUsageTrend: hwCpuTrend,
        memoryUsageTrend: hwMemTrend,
        diskUsageTrend: hwDiskTrend,
        temperature: hwTemperature,
        fanStatus: (hwFanNormal ? 'normal' : 'abnormal') as 'normal' | 'abnormal',
        interfaceUpCount: Math.floor(Math.random() * 20) + 4,
        interfaceDownCount: hwInterfaceDown,
        // 评分占位，由评分引擎填充
        overallScore: 0,
        scoreLevel: 'fair',
        scoreBreakdown: {
          collection: 0,
          alarm: 0,
          configHealth: 0,
          hardware: 0,
        },
      });
    }
  }

  return overviews;
}

/** 根据设备名称和型号猜测设备类型 */
function mapDeviceKindToType(name: string, model?: string): DeviceOverview['deviceType'] {
  const lower = name.toLowerCase();
  if (lower.includes('fw') || lower.includes('防火墙') || lower.includes('firewall') || model?.includes('usg')) {
    return 'firewall';
  }
  if (lower.includes('sw') || lower.includes('交换机') || lower.includes('switch')) {
    return 'router-switch';
  }
  if (lower.includes('lb') || lower.includes('负载') || lower.includes('load')) {
    return 'load-balance';
  }
  if (lower.includes('rt') || lower.includes('路由') || lower.includes('router')) {
    return 'router-switch';
  }
  return 'other';
}

/** 计算全局概览聚合（需先调用评分引擎填充评分后再调用此函数） */
export function computeGlobalOverview(devices: DeviceOverview[]): GlobalOverview {
  const totalDevices = devices.length;
  if (totalDevices === 0) {
    return {
      totalDevices: 0,
      overallScore: 0,
      scoreLevel: 'fair',
      summary: {
        collectionNormal: 0,
        analysisEnabled: 0,
        totalPolicies: 0,
        totalProblems: 0,
        totalObjects: 0,
        avgHitRate: 0,
        totalRoutes: 0,
        alarmWeeklyTotal: 0,
        alarmPendingTotal: 0,
      },
      dimensionAverages: {
        collection: 0,
        alarm: 0,
        configHealth: 0,
        hardware: 0,
      },
    };
  }

  const avgScore = Math.round(devices.reduce((s, d) => s + d.overallScore, 0) / totalDevices);
  const scoreLevel = mapScoreLevel(avgScore);

  const dimKeys: (keyof ScoreBreakdown)[] = [
    'collection', 'alarm', 'configHealth', 'hardware',
  ];
  const dimensionAverages = {} as ScoreBreakdown;
  for (const key of dimKeys) {
    dimensionAverages[key] = Math.round(devices.reduce((s, d) => s + d.scoreBreakdown[key], 0) / totalDevices);
  }

  return {
    totalDevices,
    overallScore: avgScore,
    scoreLevel,
    summary: {
      collectionNormal: devices.filter((d) => d.collectionStatus === 'normal').length,
      analysisEnabled: devices.filter((d) => d.analysisEnabled).length,
      totalPolicies: devices.reduce((s, d) => s + d.policyTotal, 0),
      totalProblems: devices.reduce((s, d) => s + d.policyProblemCount, 0),
      totalObjects: devices.reduce((s, d) => s + d.objectTotal, 0),
      avgHitRate: Math.round(devices.reduce((s, d) => s + d.hitRate, 0) / totalDevices),
      totalRoutes: devices.reduce((s, d) => s + d.routeCount, 0),
      alarmWeeklyTotal: devices.reduce((s, d) => s + d.alarmWeeklyTotal, 0),
      alarmPendingTotal: devices.reduce((s, d) => s + d.alarmPendingCount, 0),
    },
    dimensionAverages,
  };
}

function mapScoreLevel(score: number): ScoreLevel {
  if (score >= 90) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'fair';
  return 'poor';
}
