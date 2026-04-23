/**
 * 命中分析 - Mock 数据与本地过滤
 * 时间类判断均以「当前查询日」日历日为基准（见页面 queryDay）。
 */
import type { HitRateThresholds, HitStatFilter, PolicyHitAnalysisRow } from '@/types/policy-hit-analysis';

const MS_DAY = 86400000;

export function startOfCalendarDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** 当前查询日：取时间范围结束日的日历日；未选范围时为「今天」日历日 */
export function resolveQueryDay(dateRangeEnd: Date | null | undefined): Date {
  const src = dateRangeEnd ?? new Date();
  return startOfCalendarDay(src);
}

/** 自然月加减 */
export function addCalendarMonths(d: Date, months: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setMonth(x.getMonth() + months);
  return x;
}

/** 两个日历日之间的整数天数差（queryDay - lastHitDay） */
export function calendarDaysSinceLastHit(lastHitAt: Date | null, queryDay: Date): number {
  if (!lastHitAt) return Infinity;
  const a = startOfCalendarDay(lastHitAt).getTime();
  const b = startOfCalendarDay(queryDay).getTime();
  return Math.round((b - a) / MS_DAY);
}

/** 命中率 = 命中次数 / 理论最大（0–100） */
export function hitRatePercent(row: PolicyHitAnalysisRow): number {
  if (row.theoreticalMax <= 0) return 0;
  return (row.hitCount / row.theoreticalMax) * 100;
}

/** 超半年未命中：无命中，或最近命中日晚于「查询日往前推 6 个自然月」的当日零点之前 */
export function isNoHitHalfNaturalYear(row: PolicyHitAnalysisRow, queryDay: Date): boolean {
  if (!row.lastHitAt) return true;
  const boundary = addCalendarMonths(startOfCalendarDay(queryDay), -6);
  return startOfCalendarDay(row.lastHitAt) < boundary;
}

export function rowMatchesHitStat(
  row: PolicyHitAnalysisRow,
  stat: HitStatFilter,
  queryDay: Date,
  thresholds: HitRateThresholds,
): boolean {
  const rate = hitRatePercent(row);
  if (stat === 'total') return true;
  if (stat === 'noHit7') {
    return !row.lastHitAt || calendarDaysSinceLastHit(row.lastHitAt, queryDay) > 7;
  }
  if (stat === 'noHit30') {
    return !row.lastHitAt || calendarDaysSinceLastHit(row.lastHitAt, queryDay) > 30;
  }
  if (stat === 'noHitHalfYear') {
    return isNoHitHalfNaturalYear(row, queryDay);
  }
  if (stat === 'lowHit') {
    return rate < thresholds.lowBelowPct;
  }
  if (stat === 'highHit') {
    return rate > thresholds.highAbovePct;
  }
  return true;
}

/** 固定 Mock 列表 */
export const mockPolicyHitAnalysisRows: PolicyHitAnalysisRow[] = [
  {
    id: 'pha-1',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    policyName: 'allow-web-demo',
    policyId: '06516',
    srcLine: 'MPLS / 192.168.10.0/24',
    srcRatio: 34.77,
    srcRatioDetail: '89/256',
    dstLine: 'DMZ / 10.0.2.10',
    dstRatio: 62.5,
    dstRatioDetail: '5/8',
    service: 'TCP/22',
    serviceRatio: 80,
    hitCount: 1280,
    theoreticalMax: 2000,
    lastHitAt: new Date('2026-04-07T10:30:00'),
    hitLevelPct: 72,
    hitSrcIps: '192.168.10.15, 192.168.10.22',
  },
  {
    id: 'pha-2',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    policyName: 'db-access-prod',
    policyId: '06517',
    srcLine: '办公网 / 172.20.0.0/16',
    srcRatio: 12.5,
    srcRatioDetail: '32/256',
    dstLine: '核心区 / 10.0.3.8',
    dstRatio: 90,
    dstRatioDetail: '9/10',
    service: 'TCP/3306',
    serviceRatio: 45,
    hitCount: 42,
    theoreticalMax: 5000,
    lastHitAt: new Date('2026-03-01T08:00:00'),
    hitLevelPct: 25,
    hitSrcIps: '172.20.5.1',
  },
  {
    id: 'pha-3',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    policyName: 'deny-temp-scan',
    policyId: '06518',
    srcLine: 'any',
    srcRatio: 0,
    srcRatioDetail: '0/256',
    dstLine: 'DMZ / 10.0.2.0/24',
    dstRatio: 10,
    dstRatioDetail: '1/10',
    service: 'TCP/445',
    serviceRatio: 0,
    hitCount: 0,
    theoreticalMax: 8000,
    lastHitAt: null,
    hitLevelPct: 0,
    hitSrcIps: '',
  },
  {
    id: 'pha-4',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    policyName: 'vpn-to-office',
    policyId: '06519',
    srcLine: 'VPN / 10.8.0.0/24',
    srcRatio: 55,
    srcRatioDetail: '11/20',
    dstLine: '办公 / 172.16.1.0/24',
    dstRatio: 40,
    dstRatioDetail: '4/10',
    service: 'UDP/500',
    serviceRatio: 60,
    hitCount: 560,
    theoreticalMax: 800,
    lastHitAt: new Date('2026-04-08T14:20:00'),
    hitLevelPct: 88,
    hitSrcIps: '10.8.0.3, 10.8.0.9',
  },
  {
    id: 'pha-5',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    policyName: 'east-west-api',
    policyId: '06520',
    srcLine: '业务区A / 10.10.1.0/24',
    srcRatio: 78.9,
    srcRatioDetail: '150/190',
    dstLine: '业务区B / 10.10.2.0/24',
    dstRatio: 33.3,
    dstRatioDetail: '1/3',
    service: 'TCP/443',
    serviceRatio: 92,
    hitCount: 8900,
    theoreticalMax: 10000,
    lastHitAt: new Date('2026-04-08T09:00:00'),
    hitLevelPct: 95,
    hitSrcIps: '10.10.1.12',
  },
  {
    id: 'pha-6',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    policyName: 'legacy-icmp',
    policyId: '06521',
    srcLine: '监控 / 172.30.1.5',
    srcRatio: 100,
    srcRatioDetail: '1/1',
    dstLine: '服务器 / 10.20.1.1',
    dstRatio: 100,
    dstRatioDetail: '1/1',
    service: 'ICMP',
    serviceRatio: 100,
    hitCount: 15,
    theoreticalMax: 10000,
    lastHitAt: new Date('2025-12-01T12:00:00'),
    hitLevelPct: 5,
    hitSrcIps: '172.30.1.5',
  },
  {
    id: 'pha-7',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    policyName: 'smtp-relay',
    policyId: '06522',
    srcLine: '邮件 / 192.168.5.0/24',
    srcRatio: 20,
    srcRatioDetail: '4/20',
    dstLine: '互联网 / any',
    dstRatio: 5,
    dstRatioDetail: '1/20',
    service: 'TCP/25',
    serviceRatio: 12,
    hitCount: 3,
    theoreticalMax: 10000,
    lastHitAt: new Date('2026-01-15T09:00:00'),
    hitLevelPct: 2,
    hitSrcIps: '192.168.5.88',
  },
  {
    id: 'pha-8',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    deviceIp: '10.0.1.101',
    policyName: 'ssh-admin',
    policyId: '06523',
    srcLine: '堡垒机 / 10.0.99.1',
    srcRatio: 100,
    srcRatioDetail: '1/1',
    dstLine: '核心区 / 10.0.1.1',
    dstRatio: 100,
    dstRatioDetail: '1/1',
    service: 'TCP/22',
    serviceRatio: 100,
    hitCount: 320,
    theoreticalMax: 500,
    lastHitAt: new Date('2026-04-06T18:00:00'),
    hitLevelPct: 45,
    hitSrcIps: '10.0.99.1',
  },
  {
    id: 'pha-9',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    deviceIp: '10.0.1.102',
    policyName: 'guest-wifi-http',
    policyId: '06524',
    srcLine: '访客 / 192.168.100.0/24',
    srcRatio: 45,
    srcRatioDetail: '45/100',
    dstLine: 'DMZ / Web',
    dstRatio: 70,
    dstRatioDetail: '7/10',
    service: 'TCP/80',
    serviceRatio: 55,
    hitCount: 210,
    theoreticalMax: 2000,
    lastHitAt: new Date('2026-04-05T11:00:00'),
    hitLevelPct: 30,
    hitSrcIps: '192.168.100.10',
  },
  {
    id: 'pha-10',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    deviceIp: '192.168.10.15',
    policyName: 'batch-no-hit-demo',
    policyId: '06525',
    srcLine: '测试 / 10.99.0.0/24',
    srcRatio: 10,
    srcRatioDetail: '1/10',
    dstLine: '测试 / 10.99.1.0/24',
    dstRatio: 10,
    dstRatioDetail: '1/10',
    service: 'TCP/8080',
    serviceRatio: 0,
    hitCount: 0,
    theoreticalMax: 3000,
    lastHitAt: null,
    hitLevelPct: 0,
    hitSrcIps: '',
  },
];

const SEED_ROWS = mockPolicyHitAnalysisRows;

function expandToDemoVolume(): PolicyHitAnalysisRow[] {
  const target = 500;
  const out: PolicyHitAnalysisRow[] = [];
  for (let i = 0; i < target; i++) {
    const seed = SEED_ROWS[i % SEED_ROWS.length]!;
    const suffix = String(i).padStart(4, '0');
    const hitCount =
      i % 17 === 0 ? 0 : Math.max(0, seed.hitCount + (i % 31) * 7);
    const theoreticalMax = Math.max(100, seed.theoreticalMax + (i % 17) * 80);
    const lastHitAt =
      i % 23 === 0
        ? null
        : seed.lastHitAt
          ? new Date(seed.lastHitAt.getTime() - (i % 40) * MS_DAY)
          : null;
    out.push({
      ...seed,
      id: `pha-${suffix}`,
      policyId: String(6516 + i),
      policyName: i < SEED_ROWS.length ? seed.policyName : `${seed.policyName}-${i}`,
      hitCount,
      theoreticalMax,
      hitLevelPct: Math.min(100, Math.round((hitCount / theoreticalMax) * 100)),
      lastHitAt,
    });
  }
  return out;
}

export const mockPolicyHitAnalysisRows500: PolicyHitAnalysisRow[] = expandToDemoVolume();
