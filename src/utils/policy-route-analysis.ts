/**
 * 策略路由分析工具
 *
 * 对单个设备进行分析：
 * 1. 相关策略匹配（按优先级降序，拒绝→需要开通，允许完全包含→无需开通）
 * 2. 去向路由分析（目的 IP 匹配设备出接口路由，最长前缀优先）
 * 3. 回向路由分析（源 IP 匹配设备入接口路由，最长前缀优先）
 * 4. 综合结论生成
 */

import type {
  DeviceAnalysisDetail,
  AnalysisConclusion,
  MatchedPolicy,
  PolicyMatchType,
  RouteMatch,
  DeviceRouteEntry,
  ZoneDefinition,
  NatMatchInfo,
  AdjustTargetPolicyInfo,
} from '@/types/policy-change-adjust-target-device'
import { matchBothZones } from './area-matching'

// ── IP 工具 ──

function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}

function parseCidr(cidr: string): { network: number; prefix: number; mask: number } | null {
  const parts = cidr.trim().split('/')
  if (parts.length !== 2) return null
  const ip = ipToInt(parts[0]!)
  const prefix = Number(parts[1])
  if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) return null
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  return { network: ip & mask, prefix, mask }
}

function ipInCidr(ip: string, cidr: string): boolean {
  const parsed = parseCidr(cidr)
  if (!parsed) return false
  const ipNum = ipToInt(ip)
  if (ipNum === 0) return false
  return (ipNum & parsed.mask) === parsed.network
}

function isAnyIp(ip: string): boolean {
  return !ip || ip === 'any' || ip === '0.0.0.0' || ip === '0.0.0.0/0'
}

// ── 最长前缀匹配 ──

/**
 * 最长前缀路由匹配：在路由表中找到目标网段包含 targetIp 的路由，
 * 取前缀最长的（最精确）路由。
 *
 * @param targetIp - 要匹配的 IP
 * @param routes - 设备路由表
 * @param matchField - 匹配字段：'targetSegment'（去向路由）或 'interfaceSegment'（回向路由）
 */
function longestPrefixMatch(
  targetIp: string,
  routes: DeviceRouteEntry[],
  matchField: 'targetSegment' | 'interfaceSegment',
): { route: DeviceRouteEntry; prefix: number } | null {
  if (isAnyIp(targetIp) || routes.length === 0) return null

  let best: { route: DeviceRouteEntry; prefix: number } | null = null

  for (const route of routes) {
    const cidr = route[matchField]
    const parsed = parseCidr(cidr)
    if (!parsed) continue
    if (!ipInCidr(targetIp, cidr)) continue
    if (!best || parsed.prefix > best.prefix) {
      best = { route, prefix: parsed.prefix }
    }
  }

  return best
}

// ── 策略匹配 ──

/**
 * 判断两个 IP 是否有交集
 * 简化实现：精确匹配或网段包含关系
 */
function ipOverlaps(ip1: string, ip2: string): boolean {
  if (isAnyIp(ip1) || isAnyIp(ip2)) return true
  if (ip1 === ip2) return true

  // 尝试 CIDR 包含
  const c1 = parseCidr(ip1)
  const c2 = parseCidr(ip2)
  if (c1 && c2) {
    return (c1.network & c2.mask) === (c2.network & c1.mask)
  }
  if (c1) return ipInCidr(ip2, ip1)
  if (c2) return ipInCidr(ip1, ip2)

  // 尝试 IP 范围（x.x.x.x-x.x.x.x）
  const range1 = ip1.split('-').map((s) => s.trim())
  const range2 = ip2.split('-').map((s) => s.trim())
  if (range1.length === 2 && range2.length === 2) {
    const s1 = ipToInt(range1[0]!), e1 = ipToInt(range1[1]!)
    const s2 = ipToInt(range2[0]!), e2 = ipToInt(range2[1]!)
    return !(e1 < s2 || e2 < s1)
  }

  return false
}

/**
 * 判断服务是否重叠
 */
function serviceOverlaps(s1: string, s2: string): boolean {
  if (!s1 || !s2) return true
  if (s1 === s2) return true
  if (s1 === 'any' || s2 === 'any') return true
  // 简化：协议相同则认为有交叉
  const proto1 = s1.split('_')[0]?.toUpperCase() ?? ''
  const proto2 = s2.split('_')[0]?.toUpperCase() ?? ''
  return proto1 === proto2
}

/** 模拟相关策略数据接口 */
export interface SimulatedPolicy {
  id: string
  name: string
  priority: number
  action: 'allow' | 'deny'
  srcZone: string
  dstZone: string
  srcIp: string
  dstIp: string
  service: string
}

/**
 * 查找相关策略并匹配
 *
 * 相关策略条件：
 * 1. 源区域相同 且 目的区域相同
 * 2. 源IP/目的IP/服务 与开通策略有交叉
 *
 * 匹配规则（按优先级降序）：
 * - 先匹配到拒绝策略 → 需要开通
 * - 匹配到完全包含开通策略的允许策略 → 无需开通
 * - 未找到相关策略 → 需要开通
 */
export function matchRelevantPolicies(
  policySrcIp: string,
  policyDstIp: string,
  policyService: string,
  srcZoneName: string,
  dstZoneName: string,
  allPolicies: SimulatedPolicy[],
): MatchedPolicy[] {
  // 筛选相关策略
  const relevant = allPolicies.filter((p) => {
    const zoneMatch = p.srcZone === srcZoneName && p.dstZone === dstZoneName
    if (!zoneMatch) return false
    const ipMatch = ipOverlaps(p.srcIp, policySrcIp) && ipOverlaps(p.dstIp, policyDstIp)
    const svcMatch = serviceOverlaps(p.service, policyService)
    return ipMatch && svcMatch
  })

  // 按优先级从高到低排序（数字越小优先级越高）
  const sorted = [...relevant].sort((a, b) => a.priority - b.priority)

  if (sorted.length === 0) {
    return [
      {
        id: '',
        name: '',
        priority: 0,
        action: 'allow',
        srcZone: srcZoneName,
        dstZone: dstZoneName,
        srcIp: '',
        dstIp: '',
        service: '',
        matchType: 'no_match',
        matchDetail: '未找到相关有效策略',
      },
    ]
  }

  return sorted.map((p) => {
    let matchType: PolicyMatchType
    let matchDetail: string

    if (p.action === 'deny') {
      matchType = 'deny'
      matchDetail = `命中拒绝策略「${p.name}」，优先级 ${p.priority}，需要开通允许策略`
    } else {
      // 判断是否完全包含：策略的 IP 范围完全覆盖开通策略的 IP 范围
      const fullContainSrc = isAnyIp(p.srcIp) || p.srcIp === policySrcIp
      const fullContainDst = isAnyIp(p.dstIp) || p.dstIp === policyDstIp
      const fullContainSvc = p.service === 'any' || p.service === policyService
      if (fullContainSrc && fullContainDst && fullContainSvc) {
        matchType = 'allow_contain'
        matchDetail = `命中允许策略「${p.name}」，优先级 ${p.priority}，完全包含开通策略，无需额外开通`
      } else {
        matchType = 'no_match'
        matchDetail = `允许策略「${p.name}」（优先级 ${p.priority}）不完全覆盖开通策略，可能需要补充`
      }
    }

    return {
      id: p.id,
      name: p.name,
      priority: p.priority,
      action: p.action,
      srcZone: p.srcZone,
      dstZone: p.dstZone,
      srcIp: p.srcIp,
      dstIp: p.dstIp,
      service: p.service,
      matchType,
      matchDetail,
    }
  })
}

// ── 路由分析 ──

/**
 * 去向路由分析：用目的 IP 匹配设备出接口路由的目标网段
 */
export function analyzeForwardRoute(
  deviceName: string,
  dstIp: string,
  routes: DeviceRouteEntry[],
): RouteMatch | null {
  if (isAnyIp(dstIp)) {
    return {
      deviceName,
      interfaceName: '',
      targetSegment: dstIp,
      nextHop: '',
      matched: false,
      matchDetail: '目的 IP 为 any，无需匹配路由',
      direction: 'forward',
    }
  }

  const best = longestPrefixMatch(dstIp, routes, 'targetSegment')
  if (best) {
    return {
      deviceName,
      interfaceName: best.route.interfaceName,
      targetSegment: best.route.targetSegment,
      nextHop: best.route.nextHop,
      matched: true,
      matchDetail: `最长前缀匹配：目标网段 ${best.route.targetSegment}（/${best.prefix}），接口 ${best.route.interfaceName}，下一跳 ${best.route.nextHop}`,
      direction: 'forward',
    }
  }

  return {
    deviceName,
    interfaceName: '',
    targetSegment: '',
    nextHop: '',
    matched: false,
    matchDetail: `去向路由不通：未找到包含目的 IP ${dstIp} 的路由条目，需要开通目标网段为 ${dstIp} 的路由条目`,
    direction: 'forward',
  }
}

/**
 * 回向路由分析：用源 IP 匹配设备入接口路由的目标网段
 * 判断源 IP 是否在设备路由的某个目标网段中
 */
export function analyzeReturnRoute(
  deviceName: string,
  srcIp: string,
  routes: DeviceRouteEntry[],
): RouteMatch | null {
  if (isAnyIp(srcIp)) {
    return {
      deviceName,
      interfaceName: '',
      targetSegment: srcIp,
      nextHop: '',
      matched: false,
      matchDetail: '源 IP 为 any，无需匹配回向路由',
      direction: 'return',
    }
  }

  // 回向路由：用源 IP 匹配路由的目标网段
  const best = longestPrefixMatch(srcIp, routes, 'targetSegment')
  if (best) {
    return {
      deviceName,
      interfaceName: best.route.interfaceName,
      targetSegment: best.route.targetSegment,
      nextHop: best.route.nextHop,
      matched: true,
      matchDetail: `最长前缀匹配：目标网段 ${best.route.targetSegment}（/${best.prefix}），接口 ${best.route.interfaceName}，下一跳 ${best.route.nextHop}`,
      direction: 'return',
    }
  }

  return {
    deviceName,
    interfaceName: '',
    targetSegment: '',
    nextHop: '',
    matched: false,
    matchDetail: `回向路由不通：未找到包含源 IP ${srcIp} 的路由条目，需要开通源网段为 ${srcIp} 的路由条目`,
    direction: 'return',
  }
}

// ── 综合结论生成 ──

function buildConclusion(
  relevantPolicies: MatchedPolicy[],
  forwardRoute: RouteMatch | null,
  returnRoute: RouteMatch | null,
): AnalysisConclusion {
  // 策略结论
  const firstHit = relevantPolicies[0]
  let needOpenPolicy = true
  let policyConclusionText = ''

  if (!firstHit || firstHit.matchType === 'no_match') {
    needOpenPolicy = true
    policyConclusionText = '未找到相关有效允许策略，需要开通策略'
  } else if (firstHit.matchType === 'deny') {
    needOpenPolicy = true
    policyConclusionText = `命中拒绝策略「${firstHit.name}」（优先级 ${firstHit.priority}），需要开通允许策略`
  } else if (firstHit.matchType === 'allow_contain') {
    needOpenPolicy = false
    policyConclusionText = `已存在完全包含开通策略的允许策略「${firstHit.name}」（优先级 ${firstHit.priority}），无需开通`
  } else if (firstHit.matchType === 'same_zone_no_need') {
    needOpenPolicy = false
    policyConclusionText = '源目的区域相同且存在相同策略，无需开通'
  }

  // 路径结论
  const fwdOk = forwardRoute?.matched ?? false
  const retOk = returnRoute?.matched ?? false
  const pathOk = fwdOk && retOk

  const pathParts: string[] = []
  if (!fwdOk && forwardRoute) {
    pathParts.push(forwardRoute.matchDetail)
  }
  if (!retOk && returnRoute) {
    pathParts.push(returnRoute.matchDetail)
  }
  if (pathOk) {
    pathParts.push('去向路由和回向路由均通，路径可达')
  }
  const pathConclusionText = pathParts.join('；') || '路径分析不可用'

  // 综合建议
  const suggestions: string[] = []
  if (needOpenPolicy) suggestions.push(policyConclusionText)
  if (!pathOk) suggestions.push(pathConclusionText)
  if (suggestions.length === 0) suggestions.push('当前设备策略与路径均正常，无需额外操作')

  return {
    needOpenPolicy,
    policyConclusionText,
    pathOk,
    pathConclusionText,
    suggestion: suggestions.join('；'),
  }
}

// ── 完整设备分析 ──

export interface DeviceAnalysisInput {
  deviceId: string
  deviceName: string
  deviceIp: string
  routes: DeviceRouteEntry[]
  zones: ZoneDefinition[]
  allPolicies: SimulatedPolicy[]
  natInfo?: NatMatchInfo | null
}

/**
 * 对单个设备执行完整分析，生成右侧面板所需的 DeviceAnalysisDetail
 */
export function analyzeDevice(
  input: DeviceAnalysisInput,
  policy: AdjustTargetPolicyInfo,
): DeviceAnalysisDetail {
  const { deviceId, deviceName, deviceIp, routes, zones, allPolicies, natInfo } = input

  // 区域匹配
  const { srcZone, dstZone, sameZone } = matchBothZones(policy.srcIp, policy.dstIp, zones)

  // 策略匹配
  const srcZoneName = srcZone.zoneName ?? ''
  const dstZoneName = dstZone.zoneName ?? ''
  const matchedPolicies = matchRelevantPolicies(
    policy.srcIp,
    policy.dstIp,
    policy.service,
    srcZoneName,
    dstZoneName,
    allPolicies,
  )

  // 路由分析
  const forwardRoute = analyzeForwardRoute(deviceName, policy.dstIp, routes)
  const returnRoute = analyzeReturnRoute(deviceName, policy.srcIp, routes)

  // 如果区域相同 → 无需开通
  if (sameZone) {
    matchedPolicies.unshift({
      id: '',
      name: '',
      priority: 0,
      action: 'allow',
      srcZone: srcZoneName,
      dstZone: dstZoneName,
      srcIp: policy.srcIp,
      dstIp: policy.dstIp,
      service: policy.service,
      matchType: 'same_zone_no_need',
      matchDetail: `源区域「${srcZoneName}」与目的区域「${dstZoneName}」相同，且存在相同策略，建议无需开通，不支持下发`,
    })
  }

  const conclusion = buildConclusion(matchedPolicies, forwardRoute, returnRoute)

  const policySummary = `${policy.name || '—'}: ${policy.srcIp || 'any'} → ${policy.dstIp || 'any'}：${policy.service || 'any'}`

  return {
    deviceId,
    deviceName,
    deviceIp,
    needOpen: conclusion.needOpenPolicy,
    policySummary,
    natInfo: natInfo ?? null,
    matchedPolicies: matchedPolicies.filter((p) => p.name !== ''), // 过滤占位项
    forwardRoute,
    returnRoute,
    conclusion,
  }
}

/**
 * 批量分析多个设备
 */
export function analyzeDevices(
  devices: DeviceAnalysisInput[],
  policy: AdjustTargetPolicyInfo,
): DeviceAnalysisDetail[] {
  return devices.map((d) => analyzeDevice(d, policy))
}
