/**
 * 设备点亮分析工具
 *
 * 根据开通策略的源/目的 IP 判定网络拓扑中的设备是否被"点亮"（需要在该设备上开通策略）。
 * 五条规则满足任意一条即可点亮。
 */

import type {
  AdjustTargetDeviceCard,
  AdjustTopologyNode,
  DeviceRouteEntry,
  NatMatchInfo,
} from '@/types/policy-change-adjust-target-device'

// ── IP 工具 ──

/** 将 IPv4 地址转为 32 位整数 */
function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return 0
  }
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}

/** 解析 CIDR 为 { network: number, mask: number, prefix: number } */
function parseCidr(cidr: string): { network: number; mask: number; prefix: number } | null {
  const parts = cidr.trim().split('/')
  if (parts.length !== 2) return null
  const ip = ipToInt(parts[0]!)
  const prefix = Number(parts[1])
  if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) return null
  if (ip === 0 && prefix === 0) return null // skip 0.0.0.0/0
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  return { network: ip & mask, mask, prefix }
}

/** 判断 IP 是否在 CIDR 网段内 */
function ipInCidr(ip: string, cidr: string): boolean {
  const cidrParsed = parseCidr(cidr)
  if (!cidrParsed) return false
  const ipNum = ipToInt(ip)
  if (ipNum === 0) return false
  return (ipNum & cidrParsed.mask) === cidrParsed.network
}

/** 判断 IP 是否匹配任意网段 */
function ipInAnyCidr(ip: string, cidrs: string[]): boolean {
  return cidrs.some((cidr) => ipInCidr(ip, cidr))
}

// ── 设备路由匹配 ──

/**
 * 判断 IP 是否命中设备的某个路由接口网段
 * 返回匹配到的接口列表
 */
function ipHitsDeviceInterfaceSegments(
  ip: string,
  routes: DeviceRouteEntry[],
): DeviceRouteEntry[] {
  if (!ip || ip === 'any' || ip === '0.0.0.0') return []
  return routes.filter((r) => ipInCidr(ip, r.interfaceSegment))
}

/**
 * 判断 IP 是否命中设备路由的目标网段
 */
function ipHitsDeviceRouteTargets(
  ip: string,
  routes: DeviceRouteEntry[],
): DeviceRouteEntry[] {
  if (!ip || ip === 'any' || ip === '0.0.0.0') return []
  return routes.filter((r) => ipInCidr(ip, r.targetSegment))
}

// ── 核心点亮判定 ──

/**
 * 对单个设备判定：开通策略的源 IP / 目的 IP 是否"经过"该设备
 *
 * 规则（OR 逻辑）：
 * 1. 过两个不同接口（srcIp 命中接口 A，dstIp 命中接口 B，A≠B）
 * 2. 过两条不同路由（srcIp 命中路由目标 a，dstIp 命中路由目标 b，a≠b）
 * 3. 过两个不同区域（srcIp/dstIp 分别命中设备关联的不同区域）
 * 4. NAT 后地址复用 1-3 规则
 * 5. 单边 IP 为空：只匹配另一边，命中一个接口/路由/区域即可
 */
export function isDeviceLit(
  srcIp: string,
  dstIp: string,
  routes: DeviceRouteEntry[],
  zoneIps: string[],          // 设备关联区域的 IP 列表
  natInfo?: NatMatchInfo | null,
): boolean {
  const hasSrc = Boolean(srcIp) && srcIp !== 'any' && srcIp !== '0.0.0.0'
  const hasDst = Boolean(dstIp) && dstIp !== 'any' && dstIp !== '0.0.0.0'

  // ── 收集要匹配的 IP 对 ──
  const ipPairs: Array<{ src: string; dst: string }> = [{ src: srcIp, dst: dstIp }]
  if (natInfo && natInfo.natType !== 'none') {
    // NAT 后地址：原地址 + NAT 后地址一起匹配
    if (natInfo.natType === 'SNAT') {
      ipPairs.push({ src: natInfo.afterNatIp, dst: dstIp })
    } else if (natInfo.natType === 'DNAT') {
      ipPairs.push({ src: srcIp, dst: natInfo.afterNatIp })
    }
  }

  for (const pair of ipPairs) {
    const srcEffective = hasSrc ? pair.src : ''
    const dstEffective = hasDst ? pair.dst : ''

    // 规则 5：单边 IP 为空
    if (!hasSrc || !hasDst) {
      const singleIp = hasSrc ? srcIp : dstIp
      // 命中一个接口
      const hitInterfaces = ipHitsDeviceInterfaceSegments(singleIp, routes)
      if (hitInterfaces.length > 0) return true
      // 命中一个路由目标
      const hitRoutes = ipHitsDeviceRouteTargets(singleIp, routes)
      if (hitRoutes.length > 0) return true
      // 命中一个区域
      if (ipInAnyCidr(singleIp, zoneIps)) return true
      continue
    }

    // 规则 1：过两个不同接口
    const srcInterfaces = ipHitsDeviceInterfaceSegments(srcEffective, routes)
    const dstInterfaces = ipHitsDeviceInterfaceSegments(dstEffective, routes)
    if (srcInterfaces.length > 0 && dstInterfaces.length > 0) {
      for (const si of srcInterfaces) {
        for (const di of dstInterfaces) {
          if (si.interfaceName !== di.interfaceName) return true
        }
      }
    }

    // 规则 2：过两条不同路由目标
    const srcRoutes = ipHitsDeviceRouteTargets(srcEffective, routes)
    const dstRoutes = ipHitsDeviceRouteTargets(dstEffective, routes)
    if (srcRoutes.length > 0 && dstRoutes.length > 0) {
      for (const sr of srcRoutes) {
        for (const dr of dstRoutes) {
          if (sr.targetSegment !== dr.targetSegment) return true
        }
      }
    }

    // 规则 3：过两个不同区域
    const srcZones = zoneIps.filter((z) => ipInCidr(srcEffective, z))
    const dstZones = zoneIps.filter((z) => ipInCidr(dstEffective, z))
    if (srcZones.length > 0 && dstZones.length > 0) {
      for (const sz of srcZones) {
        for (const dz of dstZones) {
          if (sz !== dz) return true
        }
      }
    }
  }

  return false
}

// ── 拓扑设备信息接口 ──

/** 拓扑设备输入参数 */
export interface TopologyDeviceInput {
  id: string
  name: string
  kind: 'firewall' | 'router' | 'load-balancer'
  ip: string
  routes: DeviceRouteEntry[]
  zoneIps: string[]
  natInfo?: NatMatchInfo | null
}

/**
 * 从全量拓扑设备中筛选点亮的设备
 * 返回设备卡片列表（默认 fromTopology = true）
 */
export function getLitDeviceCards(
  srcIp: string,
  dstIp: string,
  devices: TopologyDeviceInput[],
): AdjustTargetDeviceCard[] {
  return devices
    .filter((d) => isDeviceLit(srcIp, dstIp, d.routes, d.zoneIps, d.natInfo))
    .map((d) => ({
      id: d.id,
      deviceName: d.name,
      deviceIp: d.ip,
      needOpen: true, // 默认需要开通，后续由策略分析更新
      fromTopology: true,
      kind: d.kind,
    }))
}

/**
 * 获取拓扑节点（用于迷你拓扑图渲染）
 * 仅返回设备和子网节点
 */
export function getLitTopologyNodes(
  srcIp: string,
  dstIp: string,
  devices: TopologyDeviceInput[],
  existingNodes: AdjustTopologyNode[],
): AdjustTopologyNode[] {
  const litDeviceIds = new Set(
    devices
      .filter((d) => isDeviceLit(srcIp, dstIp, d.routes, d.zoneIps, d.natInfo))
      .map((d) => d.id),
  )

  return existingNodes.map((node) => ({
    ...node,
    lit: node.kind !== 'subnet' ? litDeviceIds.has(node.id) : node.lit,
  }))
}
