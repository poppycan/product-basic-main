/**
 * 策略收敛引擎
 * 基于 01-策略命中计算方法 与 02-策略收敛方法 实现
 */
import type { HitAnalysisData, PolicyRow } from '@/types/security-policy';

// ====== 类型定义 ======

/** 单维命中率结果 */
export interface DimensionHitRate {
  /** 命中去重数（分子，有命中的配置项个数） */
  hitDistinctCount: number;
  /** 命中次数总和（所有命中项的 hitCount 之和） */
  totalHitCount: number;
  /** 策略配置范围大小（分母） */
  configRangeSize: number | null;
  /** 命中率（百分比），分母为 NA 时返回 null */
  rate: number | null;
  /** 命中IP/端口列表 */
  items: string[];
}

/** 命中率计算结果 */
export interface HitRateResult {
  src: DimensionHitRate;
  dst: DimensionHitRate;
  port: DimensionHitRate;
  /** 策略整体命中率：min(源,目的,端口)，NA 维不参与；无命中为 0% */
  overallRate: number;
  /** 命中次数合计 */
  totalHitCount: number;
}

/** 收敛配置 */
export interface ConvergeConfig {
  /** 采集时间范围 */
  timeRange: string;
  /** 收敛方式 */
  mode: 'addHit' | 'delUnhit';
  /** 子网掩码 */
  mask: number;
  /** 预定义地址范围（可选） */
  ipRange?: string;
  /** 地址收敛阈值：≤此值用具体IP，>此值按/24聚合，默认24 */
  addressThreshold?: number;
  /** 端口收敛最低命中次数门槛，默认3 */
  portMinHitThreshold?: number;
  /** 源IP收敛格式 */
  srcFormat?: 'mask' | 'ip' | 'none';
  /** 目的IP收敛格式 */
  dstFormat?: 'mask' | 'ip' | 'none';
  /** 端口是否收敛 */
  portEnabled?: boolean;
}

/** 单个分析对象的收敛状态 */
export interface ConvergeItem {
  /** 原始值（如 "1.1.1.1-1.1.1.2"、"Office"） */
  originalValue: string;
  /** 类型 */
  type: 'ip' | 'ipRange' | 'cidr' | 'object' | 'port' | 'unknown';
  /** 展开后的所有 IP/端口 */
  expandedValues: string[];
  /** 命中的 IP/端口子集 */
  hitValues: string[];
  /** 未命中的 IP/端口子集 */
  unhitValues: string[];
  /** 命中状态 */
  hitStatus: 'full' | 'partial' | 'none';
  /** 收敛后结果（部分命中时可编辑） */
  convergedValue: string;
  /** 是否可编辑 */
  editable: boolean;
}

/** 收敛操作类型 */
export type ConvergeActionType =
  | 'addHitObject'        // 新增命中IP/端口对象（对象部分命中默认）
  | 'keepObject'          // 保持对象不变
  | 'removeObject'        // 从策略移除对象
  | 'trimObjectUnhit'     // 去掉对象中未命中IP/端口
  | 'keepIp'              // 保持IP/端口不变（非对象部分命中）
  | 'trimIpUnhit'         // 去掉未命中IP/端口（非对象部分命中默认）
  | 'noConverge';         // 不收敛（全部未命中）

/** 逐行收敛数据（替换现有 ConvergeItem 用于6列表格展示） */
export interface ConvergeRowData {
  /** 原始信息（对象名、IP范围、端口等） */
  originalValue: string;
  /** 是否为对象 */
  isObject: boolean;
  /** 未命中的 IP/端口列表 */
  unhitValues: string[];
  /** 命中的 IP/端口列表 */
  hitValues: string[];
  /** 命中状态 */
  hitStatus: 'full' | 'partial' | 'none';
  /** 当前选中的收敛类型 */
  convergeAction: ConvergeActionType;
  /** 可选的收敛类型列表（根据命中状态+是否对象动态生成） */
  availableActions: ConvergeActionType[];
  /** 新增对象名称 */
  newObjectName: string;
  /** 新增对象名称是否可编辑 */
  objectNameEditable: boolean;
  /** 收敛后 IP/端口 */
  convergedValue: string;
  /** 收敛后 IP/端口是否可编辑 */
  convergedValueEditable: boolean;
}

/** 单维度的收敛分析数据 */
export interface ConvergeDimensionData {
  /** 对象级分析项（非对象IP/范围/CIDR 已汇聚为 nonObjectItem） */
  items: ConvergeItem[];
  /** 非对象汇聚项：单IP/范围/CIDR 的命中 IP 汇合 */
  nonObjectItem: ConvergeItem | null;
  /** 汇总收敛后地址/端口 */
  summaryValue: string;
  /** 默认收敛后对象名称 */
  defaultObjectName: string;
  /** 新增收敛对象地址（按掩码格式，可编辑） */
  newObjectAddress: string;
  /** 新增收敛对象地址原始 IP 列表（用于格式切换） */
  newObjectAddressIps: string[];
  /** 收敛引用对象名列表（全命中的对象） */
  referencedObjectNames: string[];
  /** 策略中可引用的对象列表（供选择弹窗） */
  availableObjectNames: string[];
}

/** 收敛结果 */
export interface ConvergeResult {
  config: ConvergeConfig;
  hitRates: HitRateResult;
  /** 收敛前源IP（策略原始配置） */
  beforeSrcIp: string;
  /** 收敛前目的IP（策略原始配置） */
  beforeDstIp: string;
  /** 收敛前目的端口（策略原始配置） */
  beforeDstPort: string;
  /** 收敛后源IP */
  convergedSrcIp: string;
  /** 收敛后目的IP */
  convergedDstIp: string;
  /** 收敛后目的端口 */
  convergedDstPort: string;
  /** 收敛后策略描述 */
  convergedPolicy: string;
  /** 是否涉及对象新建 */
  needsNewObject: boolean;
  /** 收敛建议结论（如：源IP命中率100%无需收敛，建议收敛目的IP） */
  convergeSuggestion: string;
  /** 逐对象收敛分析（源IP） */
  srcDimension: ConvergeDimensionData | null;
  /** 逐对象收敛分析（目的IP） */
  dstDimension: ConvergeDimensionData | null;
  /** 逐对象收敛分析（目的端口） */
  portDimension: ConvergeDimensionData | null;
}

// ====== 工具函数 ======

/** 判断字符串是否为 any */
function isAny(val: string): boolean {
  return val.trim().toLowerCase() === 'any';
}

/** 解析 CIDR 获取 IP 数量 */
function cidrToIpCount(cidr: string): number | null {
  const m = cidr.match(/^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/);
  if (!m) return null;
  const mask = parseInt(m[2]!, 10);
  if (mask < 0 || mask > 32) return null;
  if (mask === 32) return 1;
  return Math.pow(2, 32 - mask);
}

/** 判断字符串是否为 CIDR 格式 */
function isCidr(val: string): boolean {
  return /^\d+\.\d+\.\d+\.\d+\/\d+$/.test(val.trim());
}

/** 解析服务为协议+端口范围，返回端口数量 */
function parseServicePortCount(service: string): number | null {
  // 格式: TCP_80, UDP_53, TCP_80-85, ICMP_8_0
  const upper = service.toUpperCase();
  if (upper === 'ANY') return null; // NA
  if (upper.startsWith('ICMP')) return null; // 默认不计入
  // 提取端口部分（协议_端口）
  const parts = service.split('_');
  if (parts.length < 2) return null;
  const portPart = parts.slice(1).join('_');
  // 端口范围
  const portMatch = portPart.match(/^(\d+)-(\d+)$/);
  /* eslint-disable @typescript-eslint/no-non-null-assertion */
  if (portMatch) {
    return parseInt(portMatch[1]!, 10) - parseInt(portMatch[2]!, 10) + 1;
  }
  // 单个端口
  if (/^\d+$/.test(portPart)) return 1;
  return null;
}

/** 计算策略配置中地址范围大小（IP 个数），CIDR 上限 256（/24）使比例有意义 */
function calcAddressRange(ipList: string[], objectIps?: Record<string, string[]>): number | null {
  if (!ipList.length) return null;
  let total = 0;
  for (const ip of ipList) {
    if (isAny(ip)) return null; // any → NA
    if (isCidr(ip)) {
      const c = cidrToIpCount(ip);
      if (c !== null) total += Math.min(c, 256); // 上限一个 /24
      else return null; // 无法解析
    } else if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
      // 单IP
      total += 1;
    } else {
      // IP 范围（如 1.1.1.1-1.1.1.2）
      const rangeMatch = ip.match(/^(\d+\.\d+\.\d+\.\d+)\s*-\s*(\d+\.\d+\.\d+\.\d+)$/);
      if (rangeMatch) {
        const expanded = expandIpRange(rangeMatch[1]!, rangeMatch[2]!);
        total += expanded.length;
      } else if (objectIps && objectIps[ip]) {
        // 对象名 → 展开为 IP 个数
        total += objectIps[ip]!.length;
      } else {
        // 无法识别的格式，保守计为 1
        total += 1;
      }
    }
  }
  return total;
}

/** 计算策略配置中端口范围大小 */
function calcPortRange(serviceList: string[], serviceObjectDetails?: Record<string, string[]>): number | null {
  if (!serviceList.length) return null;
  let total = 0;
  for (const svc of serviceList) {
    if (isAny(svc)) return null; // any → NA
    // 尝试展开对象
    const details = serviceObjectDetails?.[svc];
    if (details && details.length > 0) {
      for (const d of details) {
        const c = parseServicePortCount(d);
        if (c === null) return null;
        total += c;
      }
    } else {
      const c = parseServicePortCount(svc);
      if (c === null) return null;
      total += c;
    }
  }
  return total;
}

/** 按 /24 聚合一組 IP */
function aggregateToSlash24(ips: string[]): string[] {
  const cidrMap = new Map<string, Set<string>>();
  for (const ip of ips) {
    const parts = ip.split('.');
    if (parts.length !== 4) {
      // 无法聚合的单独保留
      const key = `_single_${ip}`;
      if (!cidrMap.has(key)) cidrMap.set(key, new Set());
      cidrMap.get(key)!.add(ip);
      continue;
    }
    const prefix = `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    if (!cidrMap.has(prefix)) cidrMap.set(prefix, new Set());
    cidrMap.get(prefix)!.add(ip);
  }
  return Array.from(cidrMap.keys()).map(k => {
    if (k.startsWith('_single_')) {
      return Array.from(cidrMap.get(k)!).join(',');
    }
    return k;
  });
}

/** 将 IP 列表收敛为紧凑表示（按IP：逗号分隔） */
function compactIpList(ips: string[], threshold: number): string {
  if (ips.length === 0) return '—';
  const sorted = [...new Set(ips)].sort();
  if (sorted.length <= threshold) {
    return sorted.join(',');
  }
  // 按 /24 聚合
  const aggregated = aggregateToSlash24(sorted);
  return aggregated.join(',');
}

/** 将 IP 列表收敛为子网掩码格式（按掩码收敛专用） */
export function compactIpMask(ips: string[]): string {
  if (ips.length === 0) return '—';
  // 去掉已有 CIDR 后缀，只保留纯 IP
  const clean = ips.map(ip => ip.replace(/\/\d+$/, '').trim());
  const sorted = [...new Set(clean)].sort();
  const aggregated = aggregateToBestCidr(sorted);
  return aggregated.join(',');
}

/** 将一组 IP 按最优 CIDR 聚合（尽可能紧凑的子网掩码） */
function aggregateToBestCidr(ips: string[]): string[] {
  const cidrMap = new Map<string, Set<string>>();

  for (const ip of ips) {
    const parts = ip.split('.');
    if (parts.length !== 4) {
      const key = `_single_${ip}`;
      if (!cidrMap.has(key)) cidrMap.set(key, new Set());
      cidrMap.get(key)!.add(ip);
      continue;
    }
    const prefix = `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    if (!cidrMap.has(prefix)) cidrMap.set(prefix, new Set());
    cidrMap.get(prefix)!.add(ip);
  }

  const result: string[] = [];
  for (const [prefix, ipSet] of cidrMap) {
    if (prefix.startsWith('_single_')) {
      result.push(Array.from(ipSet).join(','));
      continue;
    }
    const count = ipSet.size;
    if (count === 256) {
      // 完整的 /24 → 显示为 /24
      result.push(prefix);
    } else if (count === 1) {
      // 单个 IP → 显示为 /32
      const singleIp = Array.from(ipSet)[0]!;
      result.push(`${singleIp}/32`);
    } else {
      // 部分 IP → 尝试聚合到更小子网，否则逗号分隔
      const subCidrs = aggregatePartialCidr(Array.from(ipSet), prefix);
      result.push(subCidrs);
    }
  }
  return result;
}

/** 对 /24 内的部分 IP 尝试聚合到小子网（/30~/28等） */
function aggregatePartialCidr(ips: string[], slash24: string): string {
  const baseParts = slash24.replace('/24', '').split('.');
  const base = `${baseParts[0]}.${baseParts[1]}.${baseParts[2]}`;

  // 按 /28 聚合（每组16个IP）
  const subnets = new Map<number, Set<number>>();
  for (const ip of ips) {
    const lastOctet = parseInt(ip.split('.')[3]!, 10);
    const subnetIdx = Math.floor(lastOctet / 16);
    const hostIdx = lastOctet % 16;
    if (!subnets.has(subnetIdx)) subnets.set(subnetIdx, new Set());
    subnets.get(subnetIdx)!.add(hostIdx);
  }

  const result: string[] = [];
  const remaining: string[] = [];

  for (const [subnetIdx, hosts] of subnets) {
    const subnetIp = `${base}.${subnetIdx * 16}`;
    if (hosts.size === 16) {
      // 完整 /28
      result.push(`${subnetIp}/28`);
    } else if (hosts.size === 1) {
      const hostVal = Array.from(hosts)[0]!;
      remaining.push(`${base}.${subnetIdx * 16 + hostVal}/32`);
    } else {
      // 尝试更小子网
      const subResult = aggregateSmallCidr(`${base}.${subnetIdx * 16}`, Array.from(hosts).map(h => subnetIdx * 16 + h));
      if (subResult) {
        result.push(...subResult);
      } else {
        for (const h of hosts) remaining.push(`${base}.${subnetIdx * 16 + h}/32`);
      }
    }
  }

  return [...result, ...remaining].join(',');
}

/** 尝试将少量 IP 聚合到 /30 或 /31 */
function aggregateSmallCidr(baseIp: string, lastOctets: number[]): string[] | null {
  if (lastOctets.length < 2) return null;
  const sorted = [...lastOctets].sort((a, b) => a - b);

  // 尝试 /30（4个连续IP）
  const subnetStart = Math.floor(sorted[0]! / 4) * 4;
  const subnetEnd = subnetStart + 3;
  if (sorted.length === 4 && sorted[0] === subnetStart && sorted[3] === subnetEnd) {
    const baseParts = baseIp.split('.');
    return [`${baseParts[0]}.${baseParts[1]}.${baseParts[2]}.${subnetStart}/30`];
  }

  // 尝试 /31（2个连续IP）
  if (sorted.length === 2) {
    const start = Math.floor(sorted[0]! / 2) * 2;
    if (sorted[0] === start && sorted[1] === start + 1) {
      const baseParts = baseIp.split('.');
      return [`${baseParts[0]}.${baseParts[1]}.${baseParts[2]}.${start}/31`];
    }
  }

  return null;
}

// ====== 核心函数 ======

/** 剥除 IP:端口 中的端口（支持 IPv4），无法解析时原样返回 */
function stripIpPort(value: string): string {
  const m = value.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/);
  return m ? m[1]! : value;
}

/**
 * 计算命中率（v2.0 口径，含 NAT）
 * - 数据基础：访问记录表（accessList）；命中次数 = 统计周期内计入的访问记录条数
 * - 各维度命中率 = 命中的元素数 ÷ 元素总数（命中元素按 NAT 口径映射回策略元素后判定）
 * - 策略命中率（综合） = 策略命中次数 ÷ 总规则数（源IP数 × 目的IP数 × 端口数）
 * - NAT 核心原则：计算考虑 NAT，但列表统计对象永远是策略本身的元素
 *   - 源IP：SNAT 后 IP（natSrcIp）命中 → 计入转换前策略源IP；转换前源IP自身命中（natSrcIp 为 '-'）不统计（可能为墙前流量，避免次数加倍与无关设备数据）
 *   - 目的IP/端口：按 dnatMatchMode——先策略后dnat 只统计转换前（transformDest 为 '-'）；先 dnat 后策略只统计转换后（transformDest 有值）但显示转换前 IP/端口；转换前命中不统计
 */
export function calculateHitRates(
  policy: PolicyRow,
  hitData: HitAnalysisData,
): HitRateResult {
  // === 分母（策略元素总数） ===
  const srcDenom = calcAddressRange(policy.srcIp ?? [], policy.srcIpObjectIps);
  const dstDenom = calcAddressRange(policy.dstIp ?? [], policy.dstIpObjectIps);
  const portDenom = calcPortRange(policy.service ?? [], (policy as any).serviceObjectDetails);

  // === NAT 配置 ===
  const snatRules = (policy.snatRules ?? []).filter((r) => r.valid !== false);
  const dnatRules = (policy.dnatRules ?? []).filter((r) => r.valid !== false);
  const dnatMode: '先策略后dnat' | '先dnat后策略' = policy.dnatMatchMode ?? '先策略后dnat';

  // === 按 NAT 口径统计访问记录（命中次数按记录条数，命中元素映射回策略元素） ===
  const srcHitMap = new Map<string, number>();   // 策略源IP → 记录条数
  const dstHitMap = new Map<string, number>();   // 策略目的IP → 记录条数
  const portHitMap = new Map<string, number>();  // 策略端口 → 记录条数
  let policyHitCount = 0;

  for (const rec of hitData.accessList ?? []) {
    // 源侧：有 SNAT 时只认转换后命中（映射回转换前），转换前命中忽略
    let srcIp: string | null;
    if (snatRules.length > 0) {
      const natIp = rec.natSrcIp && rec.natSrcIp !== '-' ? rec.natSrcIp : null;
      if (!natIp) continue; // 转换前源IP命中（墙前流量），整条记录不参与统计
      const rule = snatRules.find((r) => r.toIp === natIp);
      srcIp = rule && rule.fromIp && !isAny(rule.fromIp) ? rule.fromIp : rec.srcIp;
    } else {
      srcIp = rec.srcIp;
    }

    // 目的/端口侧：按 dnat 匹配方式判断转换前后
    const transformDest = rec.transformDest && rec.transformDest !== '-' ? rec.transformDest : null;
    const hasDnat = dnatRules.length > 0 || !!transformDest;
    let dstIp: string | null;
    let dstPort: string | null;
    if (!hasDnat) {
      dstIp = rec.dstIp;
      dstPort = rec.dstPort;
    } else if (dnatMode === '先dnat后策略') {
      // 只统计转换后目的命中，但显示转换前 IP/端口；转换前命中忽略
      if (!transformDest) continue;
      const destIp = stripIpPort(transformDest);
      const rule = dnatRules.find((r) => stripIpPort(r.toIp) === destIp);
      if (!rule) continue; // 转换后目的未命中该策略 dnat 规则
      dstIp = rec.dstIp;
      dstPort = rec.dstPort; // 端口同目的IP：统计对象显示转换前端口
    } else {
      // 先策略后 dnat：只统计转换前目的 IP/端口命中；转换后命中不统计
      if (transformDest) continue;
      dstIp = rec.dstIp;
      dstPort = rec.dstPort;
    }

    srcHitMap.set(srcIp, (srcHitMap.get(srcIp) ?? 0) + 1);
    dstHitMap.set(dstIp, (dstHitMap.get(dstIp) ?? 0) + 1);
    portHitMap.set(dstPort, (portHitMap.get(dstPort) ?? 0) + 1);
    policyHitCount += 1;
  }

  // === 分子：命中元素与配置取交集（只计仍落在配置内的元素） ===
  const srcItems = [...srcHitMap.keys()];
  const dstItems = [...dstHitMap.keys()];
  const portItems = [...portHitMap.keys()];
  const srcInConfig = filterByConfig(srcItems, policy.srcIp ?? [], policy.srcIpObjectIps);
  const dstInConfig = filterByConfig(dstItems, policy.dstIp ?? [], policy.dstIpObjectIps);
  const portInConfig = filterByPortConfig(portItems, policy.service ?? [], (policy as any).serviceObjectDetails);

  const srcInConfigSet = new Set(srcInConfig);
  const dstInConfigSet = new Set(dstInConfig);
  const portInConfigSet = new Set(portInConfig);

  const srcDistinct = srcDenom !== null ? Math.min(srcInConfig.length, srcDenom) : srcInConfig.length;
  const dstDistinct = dstDenom !== null ? Math.min(dstInConfig.length, dstDenom) : dstInConfig.length;
  const portDistinct = portDenom !== null ? Math.min(portInConfig.length, portDenom) : portInConfig.length;

  // === 各维命中率（上限100%，无命中为0） ===
  const srcRate = srcDenom !== null && srcDenom > 0
    ? (srcDistinct > 0 ? +Math.min((srcDistinct / srcDenom) * 100, 100).toFixed(1) : 0)
    : null;
  const dstRate = dstDenom !== null && dstDenom > 0
    ? (dstDistinct > 0 ? +Math.min((dstDistinct / dstDenom) * 100, 100).toFixed(1) : 0)
    : null;
  const portRate = portDenom !== null && portDenom > 0
    ? (portDistinct > 0 ? +Math.min((portDistinct / portDenom) * 100, 100).toFixed(1) : 0)
    : null;

  // === 策略命中率 = 策略命中次数（计入的访问记录条数） ÷ 总规则数 ===
  const allDenoms = [srcDenom, dstDenom, portDenom].filter((d): d is number => d !== null);
  const comboDenom = allDenoms.length > 0 ? allDenoms.reduce((p, d) => p * d, 1) : 0;
  const overallRate = comboDenom > 0
    ? (policyHitCount > 0 ? +Math.min((policyHitCount / comboDenom) * 100, 100).toFixed(1) : 0)
    : 0;

  // === 各维命中次数（计入该维的记录条数，只计落在配置内的元素） ===
  const srcTotalHitCount = [...srcHitMap.entries()]
    .filter(([ip]) => srcInConfigSet.has(ip))
    .reduce((sum, [, c]) => sum + c, 0);
  const dstTotalHitCount = [...dstHitMap.entries()]
    .filter(([ip]) => dstInConfigSet.has(ip))
    .reduce((sum, [, c]) => sum + c, 0);
  const portTotalHitCount = [...portHitMap.entries()]
    .filter(([p]) => portInConfigSet.has(p))
    .reduce((sum, [, c]) => sum + c, 0);

  return {
    src: { hitDistinctCount: srcDistinct, totalHitCount: srcTotalHitCount, configRangeSize: srcDenom, rate: srcRate, items: srcInConfig },
    dst: { hitDistinctCount: dstDistinct, totalHitCount: dstTotalHitCount, configRangeSize: dstDenom, rate: dstRate, items: dstInConfig },
    port: { hitDistinctCount: portDistinct, totalHitCount: portTotalHitCount, configRangeSize: portDenom, rate: portRate, items: portInConfig },
    overallRate,
    totalHitCount: policyHitCount,
  };
}

/**
 * 简单判断命中 IP 是否仍在当前配置范围内
 */
function filterByConfig(hitIps: string[], configIps: string[], objectIps?: Record<string, string[]>): string[] {
  if (!configIps.length) return hitIps;
  const hasAny = configIps.some(isAny);
  if (hasAny) return hitIps;
  // 构建允许的 IP 集合：展开 IP 范围、单IP、CIDR、对象
  return hitIps.filter(hitIp => {
    return configIps.some(configItem => {
      if (isCidr(configItem)) {
        const cidrParts = configItem.split('/');
        if (cidrParts.length === 2) {
          const mask = parseInt(cidrParts[1]!, 10);
          const hitParts = hitIp.split('.');
          const cidrIpParts = cidrParts[0]!.split('.');
          if (mask >= 24) return hitParts[0] === cidrIpParts[0] && hitParts[1] === cidrIpParts[1] && hitParts[2] === cidrIpParts[2];
          if (mask >= 16) return hitParts[0] === cidrIpParts[0] && hitParts[1] === cidrIpParts[1];
          return hitParts[0] === cidrIpParts[0];
        }
        return false;
      }
      if (/^\d+\.\d+\.\d+\.\d+$/.test(configItem)) {
        return configItem === hitIp;
      }
      // IP 范围 1.1.1.1-1.1.1.2
      const rangeMatch = configItem.match(/^(\d+\.\d+\.\d+\.\d+)\s*-\s*(\d+\.\d+\.\d+\.\d+)$/);
      if (rangeMatch) {
        const expanded = expandIpRange(rangeMatch[1]!, rangeMatch[2]!);
        return expanded.includes(hitIp);
      }
      // 对象名：检查对象内是否包含该 IP
      if (objectIps && objectIps[configItem]) {
        return objectIps[configItem]!.includes(hitIp);
      }
      // 未知类型：保守通过
      return true;
    });
  });
}

/** 判断命中端口是否在配置范围内（含服务对象展开） */
function filterByPortConfig(hitPorts: string[], configServices: string[], serviceObjectDetails?: Record<string, string[]>): string[] {
  if (!configServices.length) return hitPorts;
  const hasAny = configServices.some(isAny);
  if (hasAny) return hitPorts;
  // 从配置服务项中提取纯端口号集合（含服务对象展开）
  const configPortSet = new Set<string>();
  for (const svc of configServices) {
    // 先检查是否为服务对象（如 TCP_442-443）
    const details = serviceObjectDetails?.[svc];
    if (details && details.length > 0) {
      for (const d of details) {
        const m = d.match(/^(TCP|UDP|ICMP)_(.+)$/i);
        if (m) {
          configPortSet.add(m[2]!);
        } else {
          configPortSet.add(d);
        }
      }
      continue;
    }
    const svcMatch = svc.match(/^(TCP|UDP|ICMP)_(.+)$/i);
    if (svcMatch) {
      configPortSet.add(svcMatch[2]!);
    } else {
      configPortSet.add(svc); // 纯端口号直接加入
    }
  }
  const filtered = hitPorts.filter(p => configPortSet.has(p));
  // 如果严格过滤后为空，回退返回全部命中端口（保持数据显示）
  return filtered.length > 0 ? filtered : hitPorts;
}



/**
 * 生成收敛结果
 * @param policy 策略行数据
 * @param hitData 命中分析数据
 * @param config 收敛配置
 */
export function generateConvergence(
  policy: PolicyRow,
  hitData: HitAnalysisData,
  config: ConvergeConfig,
): ConvergeResult {
  const hitRates = calculateHitRates(policy, hitData);
  const threshold = config.addressThreshold ?? 24;
  const portMinHit = config.portMinHitThreshold ?? 3;

  // === 地址收敛 ===
  const srcIps = hitRates.src.items;
  const dstIps = hitRates.dst.items;

  const srcConverged = config.mode === 'addHit'
    ? ((config.srcFormat ?? 'mask') === 'ip' ? compactIpList(srcIps, threshold) : compactIpMask(srcIps))
    : removeUnhitIps(policy.srcIp ?? [], srcIps);

  const dstConverged = config.mode === 'addHit'
    ? ((config.dstFormat ?? 'mask') === 'ip' ? compactIpList(dstIps, threshold) : compactIpMask(dstIps))
    : removeUnhitIps(policy.dstIp ?? [], dstIps);

  // === 端口收敛 ===
  let portConverged: string;
  if (config.mode === 'addHit') {
    // 过滤偶发端口（命中次数 < 门槛）
    const portMap = new Map<string, number>();
    for (const item of hitData.dstPortHits) {
      portMap.set(item.name, (portMap.get(item.name) || 0) + item.hitCount);
    }
    const filteredPorts = hitRates.port.items.filter(p => (portMap.get(p) || 0) >= portMinHit);
    portConverged = filteredPorts.length > 0 ? filteredPorts.join(',') : hitRates.port.items.join(',');
  } else {
    portConverged = removeUnhitPorts(policy.service ?? [], hitRates.port.items);
  }

  // === 收敛后策略描述 ===
  const convergedPolicy = `${srcConverged || 'any'}→${dstConverged || 'any'}:${portConverged || 'any'}`;

  // === 收敛前原始配置 ===
  const beforeSrcIp = (policy.srcIp ?? []).join(', ') || 'any';
  const beforeDstIp = (policy.dstIp ?? []).join(', ') || 'any';
  const beforeDstPort = (policy.service ?? []).join(', ') || 'any';

  // === 对象共用判断 ===
  const needsNewObject = checkObjectSharing(policy);

  // === 收敛建议结论 ===
  const parts: string[] = [];
  const r = hitRates;
  if (r.src.rate != null) {
    if (r.src.rate >= 100) parts.push(`源IP命中率${r.src.rate}%无需收敛`);
    else parts.push(`建议收敛源IP（命中率${r.src.rate}%）`);
  }
  if (r.dst.rate != null) {
    if (r.dst.rate >= 100) parts.push(`目的IP命中率${r.dst.rate}%无需收敛`);
    else parts.push(`建议收敛目的IP（命中率${r.dst.rate}%）`);
  }
  if (r.port.rate != null) {
    if (r.port.rate >= 100) parts.push(`目的端口命中率${r.port.rate}%无需收敛`);
    else parts.push(`建议收敛目的端口（命中率${r.port.rate}%）`);
  }
  const convergeSuggestion = parts.length > 0
    ? parts.join('，') + '。'
    : '暂无收敛建议。';

  // === 逐对象收敛分析 ===
  const srcFormat = config.srcFormat ?? 'mask';
  const dstFormat = config.dstFormat ?? 'mask';
  const portEnabled = config.portEnabled ?? true;

  const srcAllItems = analyzeConvergeItems(
    policy.srcIp ?? [],
    hitRates.src.items,
    policy.srcIpObjectIps,
    threshold,
    srcFormat,
  );
  const dstAllItems = analyzeConvergeItems(
    policy.dstIp ?? [],
    hitRates.dst.items,
    policy.dstIpObjectIps,
    threshold,
    dstFormat,
  );
  const portConfigItems = policy.service ?? [];
  const portAllItems: ConvergeItem[] = hitRates.port.items.length > 0 && portEnabled
    ? analyzeConvergeItems(
        portConfigItems.length > 0 ? portConfigItems : hitRates.port.items,
        hitRates.port.items,
        (policy as any).serviceObjectDetails as Record<string, string[]> | undefined,
        threshold,
        portEnabled ? 'mask' : 'none',
      )
    : [];
  // 保底：如果端口有命中但逐对象分析结果为空，用命中端口直接构建维度
  if (portAllItems.length === 0 && hitRates.port.items.length > 0 && portEnabled) {
    const fallbackItems: ConvergeItem[] = hitRates.port.items.map(name => ({
      originalValue: name,
      type: 'port' as const,
      expandedValues: [name],
      hitValues: [name],
      unhitValues: [],
      hitStatus: 'full' as const,
      convergedValue: name,
      editable: false,
    }));
    portAllItems.push(...fallbackItems);
  }

  const srcDim = createConvergeDimension(srcAllItems, policy.srcIp ?? [], policy.srcIpObjectIps);
  srcDim.defaultObjectName = generateDefaultObjectName(policy.name, 'src');

  const dstDim = createConvergeDimension(dstAllItems, policy.dstIp ?? [], policy.dstIpObjectIps);
  dstDim.defaultObjectName = generateDefaultObjectName(policy.name, 'dst');

  const portDim = createConvergeDimension(portAllItems, policy.service ?? [], policy.serviceObjectDetails as Record<string, string[]> | undefined, true);
  portDim.defaultObjectName = generateDefaultObjectName(policy.name, 'port');

  return {
    config,
    hitRates,
    beforeSrcIp,
    beforeDstIp,
    beforeDstPort,
    convergedSrcIp: srcConverged,
    convergedDstIp: dstConverged,
    convergedDstPort: portConverged,
    convergedPolicy,
    needsNewObject,
    convergeSuggestion,
    srcDimension: srcDim,
    dstDimension: dstDim,
    portDimension: portDim,
  };
}

/** 删除未命中：从配置 IP 列表中移除无命中的项 */
function removeUnhitIps(configIps: string[], hitIps: string[]): string {
  if (hitIps.length === 0) return configIps.join(',') || '—';
  // 若命中 IP 均在配置 CIDR 范围内，则保留命中 IP 作为收敛结果
  const hasAny = configIps.some(isAny);
  if (hasAny) return compactIpList(hitIps, 24);
  // 检查配置中是否有 CIDR 或对象名（非确切IP匹配），若有则用命中 IP 替代
  const allCidrOrObject = configIps.every(ip => isCidr(ip) || (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) && !isAny(ip)));
  if (allCidrOrObject) return compactIpList(hitIps, 24);
  // 配置为确切 IP 列表时，保留命中命中的
  const hitSet = new Set(hitIps);
  const remaining = configIps.filter(ip => hitSet.has(ip) || isAny(ip));
  return remaining.length > 0 ? remaining.join(',') : '—';
}

/** 删除未命中端口 */
function removeUnhitPorts(configServices: string[], hitPorts: string[]): string {
  if (hitPorts.length === 0) return configServices.join(',') || '—';
  const hasAny = configServices.some(isAny);
  if (hasAny) return hitPorts.join(',');
  const hitSet = new Set(hitPorts);
  const remaining = configServices.filter(svc => {
    if (isAny(svc)) return true;
    const port = svc.split('_').slice(1).join('_');
    return hitSet.has(port);
  });
  return remaining.length > 0 ? remaining.map(s => s.split('_').slice(1).join('_')).join(',') : hitPorts.join(',');
}

/** 检查对象是否被多条策略共用 */
function checkObjectSharing(policy: PolicyRow): boolean {
  // Mock 阶段：检查是否有对象名称（非 CIDR、非 any、非单 IP）
  const srcHasObjects = (policy.srcIp ?? []).some(ip => !isAny(ip) && !isCidr(ip) && !/^\d+\.\d+\.\d+\.\d+$/.test(ip));
  const dstHasObjects = (policy.dstIp ?? []).some(ip => !isAny(ip) && !isCidr(ip) && !/^\d+\.\d+\.\d+\.\d+$/.test(ip));
  return srcHasObjects || dstHasObjects;
}

// ====== 逐对象收敛分析 ======

/** 解析单个配置项的类型并展开 IP/端口列表 */
function parseConvergeItem(
  val: string,
  objectIps?: Record<string, string[]>,
): { type: ConvergeItem['type']; expandedValues: string[] } {
  const trimmed = val.trim();
  if (isAny(trimmed)) return { type: 'ip', expandedValues: [] };
  if (isCidr(trimmed)) return { type: 'cidr', expandedValues: [] };
  // Object name (IP or service object) — 优先于协议_端口格式，因为对象可能命名为 TCP_xxx
  if (objectIps && objectIps[trimmed]) {
    const rawValues = objectIps[trimmed]!;
    // 服务对象：内容为 TCP_xxx 格式时，提取端口号用于命中匹配
    const expandedValues = rawValues.map(v => {
      const m = v.match(/^(TCP|UDP|ICMP)_(.+)$/i);
      return m ? m[2]! : v;
    });
    return { type: 'object', expandedValues };
  }
  // 服务项：TCP_80、UDP_53 等协议_端口格式
  const svcMatch = trimmed.match(/^(TCP|UDP|ICMP)_(.+)$/i);
  if (svcMatch) return { type: 'port', expandedValues: [svcMatch[2]!] };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(trimmed)) return { type: 'ip', expandedValues: [trimmed] };
  // IP range
  const rangeMatch = trimmed.match(/^(\d+\.\d+\.\d+\.\d+)\s*-\s*(\d+\.\d+\.\d+\.\d+)$/);
  if (rangeMatch) {
    return { type: 'ipRange', expandedValues: expandIpRange(rangeMatch[1]!, rangeMatch[2]!) };
  }
  return { type: 'unknown', expandedValues: [trimmed] };
}

/** 展开 IP 范围 1.1.1.1-1.1.1.5 → ['1.1.1.1','1.1.1.2',...] */
function expandIpRange(startIp: string, endIp: string): string[] {
  const startParts = startIp.split('.').map(Number);
  const endParts = endIp.split('.').map(Number);
  if (startParts.length !== 4 || endParts.length !== 4) return [startIp];
  const startInt = ((startParts[0]! << 24) | (startParts[1]! << 16) | (startParts[2]! << 8) | startParts[3]!) >>> 0;
  const endInt = ((endParts[0]! << 24) | (endParts[1]! << 16) | (endParts[2]! << 8) | endParts[3]!) >>> 0;
  const result: string[] = [];
  const maxCount = 256;
  for (let i = startInt; i <= endInt && result.length < maxCount; i++) {
    result.push(`${(i >>> 24) & 0xFF}.${(i >>> 16) & 0xFF}.${(i >>> 8) & 0xFF}.${i & 0xFF}`);
  }
  return result;
}

/** 判断命中状态 */
function classifyHitStatus(expanded: string[], hitValues: string[]): 'full' | 'partial' | 'none' {
  if (hitValues.length === 0) return 'none';
  if (expanded.length === 0) return 'full'; // CIDR/unknown 视为整体命中
  // 如果展开的都是命中的，则是 full
  const allHit = expanded.every(ip => hitValues.includes(ip));
  return allHit ? 'full' : 'partial';
}

/**
 * 逐对象分析收敛
 * @param configItems 策略配置项列表（如 srcIp 数组）
 * @param hitItemNames 命中的 IP/端口名称列表
 * @param objectIps 对象名到 IP 列表的映射
 * @param addressThreshold 聚合阈值
 * @param format 收敛格式：'mask'（按掩码聚合）| 'ip'（不聚合）| 'none'（不收敛）
 */
export function analyzeConvergeItems(
  configItems: string[],
  hitItemNames: string[],
  objectIps?: Record<string, string[]>,
  _addressThreshold = 24,
  format: 'mask' | 'ip' | 'none' = 'mask',
): ConvergeItem[] {
  const hitSet = new Set(hitItemNames);
  const items: ConvergeItem[] = configItems.map(raw => {
    const trimmed = raw.trim();
    const { type, expandedValues } = parseConvergeItem(trimmed, objectIps);
    let hitValues: string[];
    let unhitValues: string[];
    let hitStatus: 'full' | 'partial' | 'none';

    if (type === 'cidr') {
      // CIDR：不能展开，需判断是否有命中 IP 落在范围内
      const hasHit = hitItemNames.length > 0;
      hitValues = hasHit ? [...hitItemNames] : [];
      unhitValues = hasHit ? [] : [trimmed];
      hitStatus = hasHit ? 'full' : 'none';
    } else {
      hitValues = expandedValues.filter(ip => hitSet.has(ip));
      unhitValues = expandedValues.filter(ip => !hitSet.has(ip));
      hitStatus = classifyHitStatus(expandedValues, hitValues);
    }

    const editable = hitStatus === 'partial' && format !== 'none';
    let convergedValue: string;
    if (hitStatus === 'none') {
      convergedValue = '';
    } else if (hitStatus === 'full') {
      convergedValue = type === 'cidr' ? hitValues.join(',') : trimmed;
    } else if (format === 'none') {
      convergedValue = '';
    } else {
      convergedValue = hitValues.join(',');
    }
    return { originalValue: trimmed, type, expandedValues, hitValues, unhitValues, hitStatus, convergedValue, editable };
  });

  // 排序：部分命中 > 整体命中 > 未命中
  const sortWeight: Record<string, number> = { partial: 0, full: 1, none: 2 };
  items.sort((a, b) => (sortWeight[a.hitStatus] ?? 0) - (sortWeight[b.hitStatus] ?? 0));

  return items;
}

// ====== 逐行收敛数据构建 ======

/** 收敛操作选项标签 */
export const CONVERGE_ACTION_LABELS: Record<ConvergeActionType, string> = {
  addHitObject: '新增命中IP对象',
  keepObject: '保持对象不变',
  removeObject: '从策略移除对象',
  trimObjectUnhit: '去掉对象中未命中IP',
  keepIp: '保持IP不变',
  trimIpUnhit: '去掉未命中IP',
  noConverge: '从策略移除对象',
};

/** 收敛操作选项标签（端口维度专用） */
export const CONVERGE_PORT_ACTION_LABELS: Record<ConvergeActionType, string> = {
  addHitObject: '新增命中端口对象',
  keepObject: '保持对象不变',
  removeObject: '从策略移除对象',
  trimObjectUnhit: '去掉对象中未命中端口',
  keepIp: '保持端口不变',
  trimIpUnhit: '去掉未命中端口',
  noConverge: '从策略移除端口',
};

/**
 * 根据命中状态 + 是否对象，计算可用的收敛操作列表
 */
export function computeAvailableActions(
  isObject: boolean,
  hitStatus: 'full' | 'partial' | 'none',
): ConvergeActionType[] {
  if (isObject) {
    switch (hitStatus) {
      case 'partial':
        return ['addHitObject', 'keepObject', 'removeObject', 'trimObjectUnhit'];
      case 'full':
        return ['keepObject'];
      case 'none':
        return ['noConverge'];
    }
  } else {
    switch (hitStatus) {
      case 'partial':
        return ['keepIp', 'trimIpUnhit'];
      case 'full':
        return ['keepIp'];
      case 'none':
        return ['noConverge'];
    }
  }
}

/**
 * 获取默认收敛操作
 */
export function getDefaultConvergeAction(
  isObject: boolean,
  hitStatus: 'full' | 'partial' | 'none',
): ConvergeActionType {
  if (isObject) {
    if (hitStatus === 'partial') return 'addHitObject';
    if (hitStatus === 'full') return 'keepObject';
    return 'noConverge';
  } else {
    if (hitStatus === 'partial') return 'trimIpUnhit';
    if (hitStatus === 'full') return 'keepIp';
    return 'noConverge';
  }
}

/**
 * 根据收敛操作计算新增对象名称
 */
export function computeObjectName(
  action: ConvergeActionType,
  _isObject: boolean,
  originalValue: string,
  hitValues: string[],
  convergeSuffix: string,
): { name: string; editable: boolean } {
  switch (action) {
    case 'addHitObject':
      return { name: hitValues.join(',') + convergeSuffix, editable: true };
    case 'keepObject':
      return { name: '', editable: false };
    case 'removeObject':
    case 'trimObjectUnhit':
      return { name: '', editable: false };
    case 'trimIpUnhit': {
      const ipList = hitValues.join(',');
      const suffix = convergeSuffix;
      const maxLen = 32;
      const suffixLen = suffix.length;
      if (ipList.length + suffixLen > maxLen) {
        const truncated = ipList.substring(0, maxLen - suffixLen);
        return { name: truncated + suffix, editable: true };
      }
      return { name: ipList + suffix, editable: true };
    }
    case 'keepIp': {
      const ipList = originalValue;
      const suffix = convergeSuffix;
      const maxLen = 32;
      const suffixLen = suffix.length;
      if (ipList.length + suffixLen > maxLen) {
        const truncated = ipList.substring(0, maxLen - suffixLen);
        return { name: truncated + suffix, editable: true };
      }
      return { name: ipList + suffix, editable: true };
    }
    case 'noConverge':
      return { name: '', editable: false };
    default:
      return { name: '', editable: false };
  }
}

/**
 * 根据收敛操作计算收敛后 IP/端口
 */
export function computeConvergedValue(
  action: ConvergeActionType,
  _isObject: boolean,
  originalValue: string,
  hitValues: string[],
): { value: string; editable: boolean } {
  switch (action) {
    case 'addHitObject':
      return { value: hitValues.join(','), editable: true };
    case 'keepObject':
      return { value: '', editable: false };
    case 'removeObject':
    case 'trimObjectUnhit':
      return { value: '', editable: false };
    case 'trimIpUnhit':
      return { value: hitValues.join(','), editable: true };
    case 'keepIp':
      return { value: originalValue, editable: false };
    case 'noConverge':
      return { value: '', editable: false };
    default:
      return { value: '', editable: false };
  }
}

/**
 * 从逐对象分析结果构建逐行收敛数据列表
 * @param allItems 逐对象分析结果
 * @param configItems 原始配置项
 * @param objectIps 对象→IP映射
 * @param convergeSuffix 收敛后缀（如 "_i"）
 * @param isPortDimension 是否为端口维度（影响标签显示）
 */
export function buildConvergeRowDataList(
  allItems: ConvergeItem[],
  _configItems: string[],
  _objectIps?: Record<string, string[]>,
  convergeSuffix = '_i',
  _isPortDimension = false,
): ConvergeRowData[] {
  const objectItems: ConvergeItem[] = [];
  const nonObjectItems: ConvergeItem[] = [];

  for (const item of allItems) {
    if (item.type === 'object') {
      objectItems.push(item);
    } else {
      nonObjectItems.push(item);
    }
  }

  // 汇聚非对象项为一个聚合行
  let nonObjectRow: ConvergeRowData | null = null;
  if (nonObjectItems.length > 0) {
    const mergedHitValues: string[] = [];
    const mergedUnhitValues: string[] = [];
    const seenHit = new Set<string>();
    const seenUnhit = new Set<string>();
    for (const i of nonObjectItems) {
      for (const ip of i.hitValues) {
        if (!seenHit.has(ip)) { seenHit.add(ip); mergedHitValues.push(ip); }
      }
      for (const ip of i.unhitValues) {
        if (!seenUnhit.has(ip)) { seenUnhit.add(ip); mergedUnhitValues.push(ip); }
      }
    }
    const mergedOriginal = nonObjectItems.map(i => i.originalValue).join(', ');
    const hasHit = mergedHitValues.length > 0;
    // hitStatus computed inline below

    // Gather all expanded values from non-object items
    const allExpanded: string[] = [];
    const seenExp = new Set<string>();
    for (const i of nonObjectItems) {
      for (const ip of i.expandedValues) {
        if (!seenExp.has(ip)) { seenExp.add(ip); allExpanded.push(ip); }
      }
    }
    const allHit = allExpanded.length > 0 && mergedHitValues.length >= allExpanded.length;
    const finalHitStatus: 'full' | 'partial' | 'none' = hasHit ? (allHit ? 'full' : 'partial') : 'none';

    const defaultAction = getDefaultConvergeAction(false, finalHitStatus);
    const objName = computeObjectName(defaultAction, false, mergedOriginal, mergedHitValues, convergeSuffix);
    const convVal = computeConvergedValue(defaultAction, false, mergedOriginal, mergedHitValues);

    nonObjectRow = {
      originalValue: mergedOriginal,
      isObject: false,
      unhitValues: mergedUnhitValues,
      hitValues: mergedHitValues,
      hitStatus: finalHitStatus,
      convergeAction: defaultAction,
      availableActions: computeAvailableActions(false, finalHitStatus),
      newObjectName: objName.name,
      objectNameEditable: objName.editable,
      convergedValue: convVal.value,
      convergedValueEditable: convVal.editable,
    };
  }

  // 对象行
  const objectRows: ConvergeRowData[] = objectItems.map(item => {
    const defaultAction = getDefaultConvergeAction(true, item.hitStatus);
    const objName = computeObjectName(defaultAction, true, item.originalValue, item.hitValues, convergeSuffix);
    const convVal = computeConvergedValue(defaultAction, true, item.originalValue, item.hitValues);

    return {
      originalValue: item.originalValue,
      isObject: true,
      unhitValues: item.unhitValues,
      hitValues: item.hitValues,
      hitStatus: item.hitStatus,
      convergeAction: defaultAction,
      availableActions: computeAvailableActions(true, item.hitStatus),
      newObjectName: objName.name,
      objectNameEditable: objName.editable,
      convergedValue: convVal.value,
      convergedValueEditable: convVal.editable,
    };
  });

  // 排序：部分命中 > 整体命中 > 未命中
  const sortWeight: Record<string, number> = { partial: 0, full: 1, none: 2 };
  const allRows = nonObjectRow ? [nonObjectRow, ...objectRows] : objectRows;
  allRows.sort((a, b) => (sortWeight[a.hitStatus] ?? 0) - (sortWeight[b.hitStatus] ?? 0));

  return allRows;
}

/**
 * 模拟检查对象是否被其他策略引用
 * @param objectName 对象名称
 * @param currentPolicyId 当前策略ID
 * @returns 引用该对象的其他策略名称列表；空数组表示未被其他策略引用
 */
export function checkObjectReferencedByOtherPolicies(
  _objectName: string,
  _currentPolicyId: string,
): string[] {
  // Mock 阶段：返回空数组（未被引用）
  // 实际实现时需查询策略库中是否有其他策略引用了该对象
  // 如需模拟引用场景，可在此返回如 ['pol_test2026_D', 'pol_test2026_E']
  return [];
}

/** 从逐对象分析结果计算汇总地址/端口 */
export function calculateConvergeSummary(items: ConvergeItem[]): string {
  // 从所有非"未命中"项的 hitValues 中收集 IP，再聚合
  const rawValues = items
    .filter(item => item.hitStatus !== 'none' && item.hitValues.length > 0)
    .flatMap(item => item.hitValues);
  if (rawValues.length === 0) return '—';
  // 去掉已有的 CIDR 后缀（/32 等），提取纯 IP 进行聚合
  const cleanIps = rawValues.map(v => v.replace(/\/\d+$/, ''));
  return compactIpMask(cleanIps);
}

/** 生成默认收敛后对象名称 */
export function generateDefaultObjectName(
  policyName: string,
  dim: 'src' | 'dst' | 'port',
  timestamp?: string,
): string {
  const suffix = dim === 'src' ? 'S' : dim === 'dst' ? 'D' : 'P';
  const ts = timestamp ?? new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `收敛${policyName}${ts}-${suffix}`;
}

/**
 * 从逐对象分析结果构建维度数据
 * - 非对象 IP/范围/CIDR 汇聚为一个 nonObjectItem
 * - 命中IP 汇合为 newObjectAddress
 * - 全命中对象列入 referencedObjectNames（服务维度除外）
 * @param isServiceDimension 是否为服务（端口）维度：全命中对象归入 newObjectAddress 而非 referencedObjectNames
 */
export function createConvergeDimension(
  allItems: ConvergeItem[],
  configItems: string[],
  objectIps?: Record<string, string[]>,
  isServiceDimension = false,
): ConvergeDimensionData {
  const objectItems: ConvergeItem[] = [];
  const nonObjectItems: ConvergeItem[] = [];

  for (const item of allItems) {
    if (item.type === 'object') {
      objectItems.push(item);
    } else {
      nonObjectItems.push(item);
    }
  }

  // 汇聚非对象项
  let nonObjectItem: ConvergeItem | null = null;
  if (nonObjectItems.length > 0) {
    const mergedHitValues: string[] = [];
    const seenHit = new Set<string>();
    for (const i of nonObjectItems) {
      for (const ip of i.hitValues) {
        if (!seenHit.has(ip)) { seenHit.add(ip); mergedHitValues.push(ip); }
      }
    }
    const mergedExpanded: string[] = [];
    const seenExp = new Set<string>();
    for (const i of nonObjectItems) {
      for (const ip of i.expandedValues) {
        if (!seenExp.has(ip)) { seenExp.add(ip); mergedExpanded.push(ip); }
      }
    }
    const mergedUnhitValues: string[] = [];
    const seenUnhit = new Set<string>();
    for (const i of nonObjectItems) {
      for (const ip of i.unhitValues) {
        if (!seenUnhit.has(ip)) { seenUnhit.add(ip); mergedUnhitValues.push(ip); }
      }
    }

    const mergedOriginal = nonObjectItems.map(i => i.originalValue).join(', ');

    const hasHit = mergedHitValues.length > 0;
    const hasAllHit = mergedExpanded.length > 0 && mergedHitValues.length >= mergedExpanded.length;

    nonObjectItem = {
      originalValue: mergedOriginal,
      type: 'ip',
      expandedValues: mergedExpanded,
      hitValues: mergedHitValues,
      unhitValues: mergedUnhitValues,
      hitStatus: hasHit ? (hasAllHit ? 'full' : 'partial') : 'none',
      convergedValue: hasHit ? mergedHitValues.join(',') : '',
      editable: hasHit && !hasAllHit,
    };
  }

  // 全命中对象列入引用
  const referencedObjectNames = objectItems
    .filter(i => i.hitStatus === 'full')
    .map(i => i.originalValue);

  // 可引用对象列表
  const availableObjectNames = configItems.filter(
    item => objectIps && objectIps[item],
  );

  // newObjectAddress：IP 维度 = 部分命中 IP；服务维度 = 所有命中对象（含全命中）
  const newAddrValues: string[] = [];
  const seenNewAddr = new Set<string>();
  if (nonObjectItem?.hitValues) {
    for (const ip of nonObjectItem.hitValues) {
      if (!seenNewAddr.has(ip)) { seenNewAddr.add(ip); newAddrValues.push(ip); }
    }
  }
  for (const item of objectItems) {
    const shouldInclude = isServiceDimension
      ? item.hitStatus !== 'none'   // 服务维度：所有命中对象
      : item.hitStatus === 'partial'; // IP 维度：仅部分命中
    if (shouldInclude) {
      for (const ip of item.hitValues) {
        if (!seenNewAddr.has(ip)) { seenNewAddr.add(ip); newAddrValues.push(ip); }
      }
    }
  }

  // 服务维度：将端口号还原为协议_端口格式（从对象 originalValue 推断协议前缀）
  const newAddrFormatted = isServiceDimension
    ? newAddrValues.map(port => {
        // 查找该端口号属于哪个对象，取其 originalValue 作为协议前缀参考
        for (const obj of objectItems) {
          if (obj.hitValues.includes(port)) {
            const objName = obj.originalValue;
            const svcMatch = objName.match(/^(TCP|UDP|ICMP)_/i);
            if (svcMatch) return `${svcMatch[0]}${port}`;
          }
        }
        return port; // 回退：纯端口号
      }).join(',')
    : (newAddrValues.length > 0 ? compactIpMask(newAddrValues) : '—');

  // summaryValue = 所有命中 IP 汇合（含全命中对象）
  const allHitIps: string[] = [];
  const seenAll = new Set<string>();
  if (nonObjectItem?.hitValues) {
    for (const ip of nonObjectItem.hitValues) {
      if (!seenAll.has(ip)) { seenAll.add(ip); allHitIps.push(ip); }
    }
  }
  for (const item of objectItems) {
    if (item.hitStatus !== 'none') {
      for (const ip of item.hitValues) {
        if (!seenAll.has(ip)) { seenAll.add(ip); allHitIps.push(ip); }
      }
    }
  }

  // 构建 newObjectAddress 字符串
  const newObjectAddressStr = isServiceDimension
    ? (newAddrFormatted as string)
    : (newAddrValues.length > 0 ? compactIpMask(newAddrValues) : '—');

  return {
    items: objectItems,
    nonObjectItem,
    summaryValue: allHitIps.length > 0 ? (isServiceDimension ? allHitIps.join(',') : compactIpMask(allHitIps)) : '—',
    defaultObjectName: '',
    newObjectAddress: newObjectAddressStr,
    newObjectAddressIps: newAddrValues,
    referencedObjectNames,
    availableObjectNames,
  };
}
