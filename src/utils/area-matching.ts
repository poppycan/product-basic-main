/**
 * 区域匹配工具
 *
 * 负责将 IP 匹配到对应的安全区域。
 * 匹配规则：
 * 1. IP 命中区域有效 IP（区域接口 IP + 已有策略范围 <510 或掩码 >=23 的地址 → 按 /24 掩码处理）
 * 2. 命中多个时取两边类型一致的区域
 * 3. 命中多个相同类型时取类型 ID 最小的区域（2<3<4<5<6<7）
 * 4. 有相同策略时回填策略区域，建议"无需开通"
 */

import type { ZoneDefinition, ZoneTypeId } from '@/types/policy-change-adjust-target-device'

// ── IP 工具 ──

function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}

function intToIp(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')
}

function parseCidr(cidr: string): { network: number; prefix: number; mask: number } | null {
  const parts = cidr.trim().split('/')
  if (parts.length !== 2) return null
  const ip = ipToInt(parts[0]!)
  const prefix = Number(parts[1])
  if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) return null
  if (ip === 0 && prefix === 0) return null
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

/** 将 CIDR 范围按 /24 掩码展开（处理大段地址） */
export function expandTo24Mask(cidr: string): string[] {
  const parsed = parseCidr(cidr)
  if (!parsed) return [cidr]
  if (parsed.prefix >= 24) return [cidr]

  // 按 /24 拆分
  const results: string[] = []
  const start = parsed.network
  const end = start + (1 << (32 - parsed.prefix))
  const step = 1 << 8 // /24 = 256 addresses
  for (let net = start; net < end; net += step) {
    results.push(`${intToIp(net)}/24`)
  }
  return results
}

/** 判断 CIDR 是否需要按 /24 展开（掩码 >=23 即 prefix >= 23，范围 >= 512） */
function shouldExpand24(cidr: string): boolean {
  const parsed = parseCidr(cidr)
  if (!parsed) return false
  // 掩码 >= 23 位：prefix 23 或 24... → 不展开
  // 掩码 < 23 位：prefix 0-22 → 需要展开
  return parsed.prefix < 23
}

/** 判断地址范围是否 < 510 个 IP */
function isRangeSmall(cidr: string): boolean {
  const parsed = parseCidr(cidr)
  if (!parsed) return true
  const size = 1 << (32 - parsed.prefix)
  return size < 510
}

/**
 * 将区域有效 IP 展开为标准 /24 地址列表
 * 规则：范围 <510 或掩码 >=23 的保留原样，其余按 /24 展开
 */
function normalizeZoneIps(zoneIps: string[]): string[] {
  const result: string[] = []
  for (const ip of zoneIps) {
    if (ip === 'any' || ip === '0.0.0.0/0') continue
    if (isRangeSmall(ip) || !shouldExpand24(ip)) {
      result.push(ip)
    } else {
      result.push(...expandTo24Mask(ip))
    }
  }
  return result
}

// ── 区域匹配核心 ──

export interface MatchedAreaResult {
  zoneId: string | null
  zoneName: string | null
  zoneTypeId: ZoneTypeId | null
  matched: boolean
  /** 命中多个区域的列表 */
  candidates: ZoneDefinition[]
}

/** 区域类型优先级（数字越小优先级越高） */
const ZONE_TYPE_PRIORITY: ZoneTypeId[] = [2, 3, 4, 5, 6, 7]

/**
 * 将 IP 匹配到最合适的区域
 *
 * @param ip - 要匹配的 IP 地址
 * @param zones - 所有区域定义
 * @param preferTypeId - 偏好的区域类型（取两边一致时使用）
 */
export function matchIpToZone(
  ip: string,
  zones: ZoneDefinition[],
  preferTypeId?: ZoneTypeId | null,
): MatchedAreaResult {
  if (!ip || ip === 'any' || ip === '0.0.0.0') {
    return { zoneId: null, zoneName: null, zoneTypeId: null, matched: false, candidates: [] }
  }

  // 命中区域有效 IP 的区域
  const candidates = zones.filter((zone) => {
    const normalizedIps = normalizeZoneIps(zone.effectiveIps)
    return normalizedIps.some((cidr) => ipInCidr(ip, cidr))
  })

  if (candidates.length === 0) {
    return { zoneId: null, zoneName: null, zoneTypeId: null, matched: false, candidates: [] }
  }

  // 规则 4：有相同策略 → 回填策略区域（由调用方传入 preferTypeId）
  if (preferTypeId) {
    const sameZone = candidates.find((z) => z.typeId === preferTypeId)
    if (sameZone) {
      return {
        zoneId: sameZone.id,
        zoneName: sameZone.name,
        zoneTypeId: sameZone.typeId,
        matched: true,
        candidates,
      }
    }
  }

  // 规则 3：多个相同类型 → 取类型 ID 最小的
  if (candidates.length > 1) {
    const typeGroups = new Map<ZoneTypeId, ZoneDefinition[]>()
    for (const c of candidates) {
      const list = typeGroups.get(c.typeId) || []
      list.push(c)
      typeGroups.set(c.typeId, list)
    }

    // 按优先级最小的类型取
    for (const typeId of ZONE_TYPE_PRIORITY) {
      const group = typeGroups.get(typeId)
      if (group && group.length > 0) {
        // 同一类型取第一个
        return {
          zoneId: group[0]!.id,
          zoneName: group[0]!.name,
          zoneTypeId: group[0]!.typeId,
          matched: true,
          candidates,
        }
      }
    }
  }

  // 只有一个候选
  const first = candidates[0]!
  return {
    zoneId: first.id,
    zoneName: first.name,
    zoneTypeId: first.typeId,
    matched: true,
    candidates,
  }
}

/**
 * 判断源目的区域是否相同（相同区域 → 建议无需开通）
 */
export function isSameZone(srcZoneId: string | null, dstZoneId: string | null): boolean {
  if (!srcZoneId || !dstZoneId) return false
  return srcZoneId === dstZoneId
}

/**
 * 为源 IP 和目的 IP 分别匹配区域，返回匹配结果
 */
export function matchBothZones(
  srcIp: string,
  dstIp: string,
  zones: ZoneDefinition[],
): {
  srcZone: MatchedAreaResult
  dstZone: MatchedAreaResult
  sameZone: boolean
} {
  const srcZone = matchIpToZone(srcIp, zones)
  // 用源 IP 匹配到的区域类型作为目的 IP 的偏好
  const dstZone = matchIpToZone(dstIp, zones, srcZone.zoneTypeId)
  return {
    srcZone,
    dstZone,
    sameZone: isSameZone(srcZone.zoneId, dstZone.zoneId),
  }
}
