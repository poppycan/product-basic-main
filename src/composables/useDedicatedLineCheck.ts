/**
 * 外联专线 NAT 缺失检查 composable
 *
 * 在开通分析时轮询外联专线映射表，判断是否存在 NAT 缺失。
 * - 若专线表指定了防火墙 → 仅对指定墙检查
 * - 若未指定 → 对所有支持路径开通的设备轮询
 */

import { ref } from 'vue'
import type { NatMissingType } from '@/types/new-change-open'

/** 外联专线映射条目 */
export interface DedicatedLineMapping {
  id: string
  /** 公网地址 */
  publicIp: string
  /** 映射内网地址 */
  privateIp: string
  /** 方向 */
  direction: 'inbound' | 'outbound'
  /** 指定防火墙 ID 列表（空 = 所有墙） */
  firewallIds: string[]
  /** 映射类型 */
  mappingType: 'DNAT' | 'SNAT' | 'static'
}

/** 专线缺失检查结果 */
export interface DedicatedLineCheckResult {
  deviceId: string
  deviceName: string
  /** 是否缺失 */
  isMissing: boolean
  /** 缺失类型 */
  missingType: NatMissingType
  /** 缺失详情 */
  detail: string
}

export function useDedicatedLineCheck() {
  const mappings = ref<DedicatedLineMapping[]>([])
  const checkResults = ref<DedicatedLineCheckResult[]>([])

  /**
   * 加载专线映射表
   */
  function loadMappings(data: DedicatedLineMapping[]) {
    mappings.value = data
  }

  /**
   * 检查指定设备是否存在 NAT 缺失
   * @param deviceId 设备 ID
   * @param deviceName 设备名称
   * @param srcIp 源 IP
   * @param dstIp 目的 IP
   */
  function checkDevice(
    deviceId: string,
    deviceName: string,
    srcIp: string,
    dstIp: string,
  ): DedicatedLineCheckResult {
    // 确定需要检查的映射规则
    const relevantMappings = mappings.value.filter(m => {
      // 如果指定了防火墙，仅检查指定墙
      if (m.firewallIds.length > 0 && !m.firewallIds.includes(deviceId)) {
        return false
      }
      return true
    })

    if (relevantMappings.length === 0) {
      return {
        deviceId,
        deviceName,
        isMissing: false,
        missingType: null,
        detail: '无相关专线映射规则',
      }
    }

    // 判断 IP 是否在映射地址池
    const dstInPublicPool = relevantMappings.some(m =>
      m.direction === 'inbound' && isIpMatch(dstIp, m.publicIp)
    )
    const srcInPrivatePool = relevantMappings.some(m =>
      m.direction === 'outbound' && isIpMatch(srcIp, m.privateIp)
    )

    // DNAT 缺失：入方向 + 公网→内网 + 无 DNAT 规则
    if (dstInPublicPool) {
      const hasDnat = relevantMappings.some(m =>
        m.direction === 'inbound' && m.mappingType === 'DNAT'
      )
      if (!hasDnat) {
        const result: DedicatedLineCheckResult = {
          deviceId,
          deviceName,
          isMissing: true,
          missingType: 'DNAT缺失',
          detail: `入方向：目的IP ${dstIp} 命中公网地址池，但缺少 DNAT 规则进行目的地址转换`,
        }
        checkResults.value.push(result)
        return result
      }
    }

    // SNAT 缺失：出方向 + 内网→外网 + 无 SNAT 规则
    if (srcInPrivatePool) {
      const hasSnat = relevantMappings.some(m =>
        m.direction === 'outbound' && m.mappingType === 'SNAT'
      )
      if (!hasSnat) {
        const result: DedicatedLineCheckResult = {
          deviceId,
          deviceName,
          isMissing: true,
          missingType: 'SNAT缺失',
          detail: `出方向：源IP ${srcIp} 命中内网地址池，但缺少 SNAT 规则进行源地址转换`,
        }
        checkResults.value.push(result)
        return result
      }
    }

    // 无缺失
    return {
      deviceId,
      deviceName,
      isMissing: false,
      missingType: null,
      detail: dstInPublicPool || srcInPrivatePool
        ? 'NAT 规则已配置'
        : 'IP 不在映射地址池，属普通路由缺失',
    }
  }

  /**
   * 清空检查结果
   */
  function clearResults() {
    checkResults.value = []
  }

  return {
    mappings,
    checkResults,
    loadMappings,
    checkDevice,
    clearResults,
  }
}

/** 简单 IP 匹配（支持 CIDR） */
function isIpMatch(ip: string, pattern: string): boolean {
  if (!ip || !pattern) return false
  if (ip === pattern) return true

  const cidrMatch = pattern.match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/)
  if (cidrMatch) {
    const network = ipToInt(cidrMatch[1]!)
    const prefix = Number(cidrMatch[2])
    const ipNum = ipToInt(ip)
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
    return (ipNum & mask) === (network & mask)
  }

  // IP 段
  const rangeMatch = pattern.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s*-\s*(\d{1,3}(?:\.\d{1,3}){3})$/)
  if (rangeMatch) {
    const ipNum = ipToInt(ip)
    const start = ipToInt(rangeMatch[1]!)
    const end = ipToInt(rangeMatch[2]!)
    return ipNum >= start && ipNum <= end
  }

  return false
}

function ipToInt(ip: string): number {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return 0
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}
