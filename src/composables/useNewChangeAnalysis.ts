/**
 * 新变更 - 开通分析引擎 composable
 *
 * 整合设备点亮、区域匹配、NAT 匹配、路径发现、线段判定
 * 的全链路分析能力。
 */

import { ref, computed } from 'vue'
import type {
  SearchCondition,
  ProtocolType,
} from '@/types/new-change-open'
import type {
  LitDeviceInfoExtended,
  LightingConditionDetail,
  ZoneMatchResult,
  NatMatchResult,
  RouteStatus,
  SegmentColorResult,
  OpenTargetDevice,
  AnalysisSummary,
  NewChangeAnalysisResult,
  ParsedSimpleInput,
  DeployConditionCheck,
} from '@/types/new-change-open'
import {
  analyzeNetworkPath,
} from '@/api/mock/network-path'
import { DEVICE_CATALOG, type DeviceRoute, type DeviceZoneEntry } from '@/api/mock/network-topology-catalog'

// ── 输入解析 ──

/**
 * 解析简单输入框的格式：源IP>目的IP:协议端口
 * 支持 any / 单IP / 多IP逗号分隔 / IP段 / CIDR掩码
 */
export function parseSimpleInput(input: string): ParsedSimpleInput {
  const text = input.trim()
  if (!text) {
    return {
      srcIps: [],
      dstIps: [],
      ports: [],
      protocol: 'TCP',
      valid: false,
      errorMessage: '请输入检索条件',
    }
  }

  // 匹配格式：srcIp>dstIp:protocolPort  或  srcIp>dstIp
  const mainMatch = text.match(/^(.+?)>(.+?)(?::(.+))?$/)
  if (!mainMatch) {
    return {
      srcIps: [],
      dstIps: [],
      ports: [],
      protocol: 'TCP',
      valid: false,
      errorMessage: '格式不正确，请使用：源IP>目的IP:协议端口',
    }
  }

  const rawSrc = (mainMatch[1] ?? '').trim()
  const rawDst = (mainMatch[2] ?? '').trim()
  const rawService = (mainMatch[3] ?? '').trim()

  // 解析源 IP
  const srcIps = parseIpTokens(rawSrc)

  // 解析目的 IP
  const dstIps = parseIpTokens(rawDst)

  // 解析协议和端口
  let protocol: ProtocolType = 'TCP'
  let ports: string[] = []

  if (rawService) {
    const upper = rawService.toUpperCase()
    if (upper.startsWith('TCP/UDP') || upper.startsWith('TCP-UDP')) {
      protocol = 'TCP/UDP'
      ports = parsePortTokens(rawService.replace(/^TCP[\/-]UDP/i, '').trim())
    } else if (upper.startsWith('TCP')) {
      protocol = 'TCP'
      ports = parsePortTokens(rawService.replace(/^TCP/i, '').trim())
    } else if (upper.startsWith('UDP')) {
      protocol = 'UDP'
      ports = parsePortTokens(rawService.replace(/^UDP/i, '').trim())
    } else if (upper.startsWith('ICMP')) {
      protocol = 'ICMP'
      // ICMP 无端口
    } else {
      // 默认 TCP + 整体作为端口
      protocol = 'TCP'
      ports = parsePortTokens(rawService)
    }
  }

  // 三者同时为空校验
  const allAny = srcIps.length === 1 && srcIps[0] === 'any'
    && dstIps.length === 1 && dstIps[0] === 'any'
    && ports.length === 1 && ports[0] === 'any'
  if (allAny) {
    return {
      srcIps, dstIps, ports, protocol,
      valid: false,
      errorMessage: '源、目的、端口不能同时为 any',
    }
  }

  const allEmpty = (srcIps.length === 0 || (srcIps.length === 1 && srcIps[0] === ''))
    && (dstIps.length === 0 || (dstIps.length === 1 && dstIps[0] === ''))
    && (ports.length === 0 || (ports.length === 1 && ports[0] === ''))
  if (allEmpty) {
    return {
      srcIps, dstIps, ports, protocol,
      valid: false,
      errorMessage: '源、目的、端口不能同时为空，请至少输入一项',
    }
  }

  return { srcIps, dstIps, ports, protocol, valid: true }
}

/** 解析 IP token 列表 */
function parseIpTokens(raw: string): string[] {
  if (!raw.trim()) return []
  const tokens = raw.split(',').map(t => t.trim()).filter(Boolean)
  if (tokens.length === 0) return []
  return tokens
}

/** 解析端口 token 列表 */
function parsePortTokens(raw: string): string[] {
  if (!raw.trim()) return ['any']
  return raw.split(',').map(t => t.trim()).filter(Boolean)
}

/**
 * 从 IP token 列表中取最大 IP
 * IP段 (1.1.1.1-1.1.1.6) → 取 1.1.1.6
 * CIDR (/24) → 取广播地址-1
 */
export function pickMaxIp(ipToken: string): string {
  const t = ipToken.trim()
  // any
  if (t.toLowerCase() === 'any') return '0.0.0.0'

  // IP段: 1.1.1.1-1.1.1.6
  const rangeMatch = t.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s*-\s*(\d{1,3}(?:\.\d{1,3}){3})$/)
  if (rangeMatch) {
    return rangeMatch[2]!
  }

  // CIDR: 1.1.1.0/24
  const cidrMatch = t.match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/)
  if (cidrMatch) {
    const ip = cidrMatch[1]!
    const prefix = Number(cidrMatch[2])
    if (!Number.isNaN(prefix) && prefix >= 0 && prefix <= 32) {
      // 取广播地址 - 1 作为最大可用 IP
      const ipInt = ipToInt(ip)
      const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
      const broadcast = (ipInt | (~mask >>> 0)) >>> 0
      return intToIp(broadcast > 0 ? broadcast - 1 : broadcast)
    }
    return ip
  }

  // 单 IP
  return t
}

/** IP 字符串 → 32位整数 */
function ipToInt(ip: string): number {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) return 0
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}

/** 32位整数 → IP 字符串 */
function intToIp(num: number): string {
  return [
    (num >>> 24) & 0xFF,
    (num >>> 16) & 0xFF,
    (num >>> 8) & 0xFF,
    num & 0xFF,
  ].join('.')
}

// ── 设备点亮 ──

/** 路由目标网段（缺省时视为直连网段） */
function routeDestCidr(route: DeviceRoute): string {
  return route.destCidr ?? route.interfaceSegment
}

/**
 * 检查设备是否被点亮（五项条件任一条满足）
 */
export function checkDeviceLighting(
  deviceId: string,
  srcIp: string,
  dstIp: string,
): { lit: boolean; details: LightingConditionDetail } {
  const device = DEVICE_CATALOG.find(d => d.id === deviceId)
  const details: LightingConditionDetail = {
    condition1_dualInterface: false,
    condition2_dualRoute: false,
    condition3_dualZone: false,
    condition4_natExtended: false,
    condition5_singleSide: false,
  }

  if (!device) return { lit: false, details }

  const srcIsAny = srcIp === '0.0.0.0' || srcIp.toLowerCase() === 'any' || !srcIp
  const dstIsAny = dstIp === '0.0.0.0' || dstIp.toLowerCase() === 'any' || !dstIp

  // 条件5：单边 IP 匹配
  if (srcIsAny || dstIsAny) {
    const activeIp = srcIsAny ? dstIp : srcIp
    // 简化判定：检测是否命中任意接口/路由/区域
    const hitInterface = device.interfaces?.some(iface =>
      isIpInSubnet(activeIp, iface.subnet)
    )
    const hitRoute = device.routes?.some(route =>
      isIpInSubnet(activeIp, routeDestCidr(route))
    )
    const hitZone = device.zones?.some(zone =>
      zone.effectiveIps?.some(ip => isIpInSubnet(activeIp, ip))
    )
    details.condition5_singleSide = Boolean(hitInterface || hitRoute || hitZone)
    if (details.condition5_singleSide) {
      return { lit: true, details }
    }
  }

  if (!srcIsAny && !dstIsAny) {
    // 条件1：过两个不同接口
    const srcInterfaces = (device.interfaces || []).filter(iface => isIpInSubnet(srcIp, iface.subnet))
    const dstInterfaces = (device.interfaces || []).filter(iface => isIpInSubnet(dstIp, iface.subnet))
    const srcIfaceNames = new Set(srcInterfaces.map(i => i.name))
    const dstIfaceNames = new Set(dstInterfaces.map(i => i.name))
    const allIfaceNames = new Set([...srcIfaceNames, ...dstIfaceNames])
    details.condition1_dualInterface = allIfaceNames.size >= 2

    // 条件2：过两条不同路由
    const srcRoutes = (device.routes || []).filter(r => isIpInSubnet(srcIp, routeDestCidr(r)))
    const dstRoutes = (device.routes || []).filter(r => isIpInSubnet(dstIp, routeDestCidr(r)))
    const srcRouteKeys = new Set(srcRoutes.map(r => `${routeDestCidr(r)}_${r.nextHop}`))
    const dstRouteKeys = new Set(dstRoutes.map(r => `${routeDestCidr(r)}_${r.nextHop}`))
    const allRouteKeys = new Set([...srcRouteKeys, ...dstRouteKeys])
    details.condition2_dualRoute = allRouteKeys.size >= 2

    // 条件3：过两个不同区域
    const srcZones = (device.zones || []).filter(zone =>
      zone.effectiveIps?.some(ip => isIpInSubnet(srcIp, ip))
    )
    const dstZones = (device.zones || []).filter(zone =>
      zone.effectiveIps?.some(ip => isIpInSubnet(dstIp, ip))
    )
    const srcZoneNames = new Set(srcZones.map(z => z.name))
    const dstZoneNames = new Set(dstZones.map(z => z.name))
    const allZoneNames = new Set([...srcZoneNames, ...dstZoneNames])
    details.condition3_dualZone = allZoneNames.size >= 2
  }

  const lit = details.condition1_dualInterface
    || details.condition2_dualRoute
    || details.condition3_dualZone
    || details.condition5_singleSide

  return { lit, details }
}

/** 判断 IP 是否在子网范围内（简化） */
function isIpInSubnet(ip: string, subnet: string): boolean {
  if (!ip || !subnet) return false
  const ipNum = ipToInt(ip)
  if (ipNum === 0 && ip !== '0.0.0.0') return false
  // 支持 CIDR 和单 IP
  const cidrMatch = subnet.match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/)
  if (cidrMatch) {
    const network = ipToInt(cidrMatch[1]!)
    const prefix = Number(cidrMatch[2])
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
    return (ipNum & mask) === (network & mask)
  }
  return ipNum === ipToInt(subnet)
}

// ── 区域匹配 ──

/**
 * 匹配源区域和目的区域
 */
export function matchZones(
  deviceId: string,
  srcIp: string,
  dstIp: string,
): ZoneMatchResult {
  const device = DEVICE_CATALOG.find(d => d.id === deviceId)
  const emptyResult: ZoneMatchResult = {
    srcZone: null,
    dstZone: null,
    srcZoneTypeId: null,
    dstZoneTypeId: null,
    isSameZone: false,
    noNeedOpen: false,
    matchDetail: '无匹配区域',
    matchedZones: [],
  }

  if (!device?.zones?.length) return emptyResult

  // 源侧命中区域
  const srcMatchedZones = device.zones.filter(zone =>
    zone.effectiveIps?.some(ip => isIpInSubnet(srcIp, ip))
  )

  // 目的侧命中区域
  const dstMatchedZones = device.zones.filter(zone =>
    zone.effectiveIps?.some(ip => isIpInSubnet(dstIp, ip))
  )

  if (srcMatchedZones.length === 0 && dstMatchedZones.length === 0) {
    return emptyResult
  }

  // 分别挑选最优区域（同类型优先 → 小类型 ID 优先）
  const srcZone = pickBestZone(srcMatchedZones)
  const dstZone = pickBestZone(dstMatchedZones)

  const isSameZone = srcZone?.id === dstZone?.id

  const result: ZoneMatchResult = {
    srcZone: srcZone?.name ?? null,
    dstZone: dstZone?.name ?? null,
    srcZoneTypeId: srcZone?.typeId ?? null,
    dstZoneTypeId: dstZone?.typeId ?? null,
    isSameZone,
    noNeedOpen: isSameZone,
    matchDetail: isSameZone
      ? `源目同区域「${srcZone?.name}」，无需开通，可调整区域后下发`
      : `源区域「${srcZone?.name}」→ 目的区域「${dstZone?.name}」`,
    matchedZones: [
      ...new Set(
        [...srcMatchedZones, ...dstMatchedZones].map(z => z.name)
      ),
    ],
  }

  return result
}

/** 从命中区域列表中选最优区域（同类型→小类型ID） */
function pickBestZone(zones: DeviceZoneEntry[]): DeviceZoneEntry | undefined {
  if (zones.length === 0) return undefined
  if (zones.length === 1) return zones[0]

  // 按类型 ID 排序（小的在前）
  const sorted = [...zones].sort((a, b) => a.typeId - b.typeId)
  return sorted[0]
}

// ── NAT 匹配 ──

/**
 * 检查设备的 NAT 匹配状态
 */
export function matchNat(
  deviceId: string,
  srcIp: string,
  dstIp: string,
): NatMatchResult {
  const device = DEVICE_CATALOG.find(d => d.id === deviceId)

  // 简化：基于设备名称/规则模拟 NAT 匹配
  // 实际项目需对接真实 NAT 规则数据
  const natRules = device?.natRules ?? []

  // 查找匹配的 NAT 规则
  for (const rule of natRules) {
    const srcMatch = isIpInSubnet(srcIp, rule.srcSubnet)
    const dstMatch = isIpInSubnet(dstIp, rule.dstSubnet)
    if (srcMatch && dstMatch) {
      return {
        matched: true,
        natType: rule.type,
        natRuleName: rule.name,
        beforeIp: rule.type === 'SNAT' ? srcIp : dstIp,
        afterIp: rule.translatedIp,
        transformCondition: rule.type === 'SNAT' ? '源地址转换' : '目的地址转换',
        isMissing: false,
        missingType: null,
        missingPolicyInfo: '',
      }
    }
  }

  // 未匹配，检查是否是专线缺失
  // 简化逻辑：若设备在专线列表中但无 NAT 规则，判定为缺失
  const isDedicatedLineDevice = device?.isDedicatedLine ?? false
  const needNat = device?.needNatCheck ?? false

  if (needNat && isDedicatedLineDevice) {
    // 判断入方向/出方向来决定 SNAT 还是 DNAT 缺失
    const isInbound = checkIsInbound(dstIp)
    return {
      matched: false,
      natType: isInbound ? 'DNAT' : 'SNAT',
      natRuleName: '',
      beforeIp: '',
      afterIp: '',
      transformCondition: '',
      isMissing: true,
      missingType: isInbound ? 'DNAT缺失' : 'SNAT缺失',
      missingPolicyInfo: isInbound
        ? `入方向缺少目的地址转换(DNAT)规则，需将公网IP转换为内网IP`
        : `出方向缺少源地址转换(SNAT)规则，需将内网IP转换为公网IP`,
    }
  }

  return {
    matched: false,
    natType: null,
    natRuleName: '',
    beforeIp: '',
    afterIp: '',
    transformCondition: '',
    isMissing: false,
    missingType: null,
    missingPolicyInfo: '',
  }
}

/** 判断是否入方向（简化：目的IP在公网地址池） */
function checkIsInbound(dstIp: string): boolean {
  // 简化：公网地址段判断
  const firstOctet = parseInt(dstIp.split('.')[0] ?? '0', 10)
  // 非私有地址视为公网
  return !(
    firstOctet === 10
    || (firstOctet === 172 && parseInt(dstIp.split('.')[1] ?? '0', 10) >= 16 && parseInt(dstIp.split('.')[1] ?? '0', 10) <= 31)
    || firstOctet === 192 && parseInt(dstIp.split('.')[1] ?? '0', 10) === 168
  )
}

// ── 路由判定 ──

/**
 * 判断设备路由状态
 */
export function judgeRouteStatus(
  deviceId: string,
  srcIp: string,
  dstIp: string,
  dnatMode: 'pre-policy' | 'pre-nat' = 'pre-nat',
): RouteStatus {
  const device = DEVICE_CATALOG.find(d => d.id === deviceId)

  if (!device?.routes?.length) {
    return {
      forwardOk: false,
      returnOk: false,
      overallOk: false,
      forwardDetail: '路由信息缺失',
      returnDetail: '路由信息缺失',
    }
  }

  // 去向路由：DNAT 先策略后NAT → 转换前目的IP，否则 → 转换后目的IP
  const forwardTargetIp = dnatMode === 'pre-policy' ? dstIp : dstIp
  const forwardRoute = device.routes.find(r => isIpInSubnet(forwardTargetIp, routeDestCidr(r)))

  // 回向路由：用转换前源IP匹配
  const returnRoute = device.routes.find(r => isIpInSubnet(srcIp, routeDestCidr(r)))

  const forwardOk = Boolean(forwardRoute)
  const returnOk = Boolean(returnRoute)

  return {
    forwardOk,
    returnOk,
    overallOk: forwardOk && returnOk,
    forwardDetail: forwardOk
      ? `去向路由匹配: ${routeDestCidr(forwardRoute!)} → ${forwardRoute!.nextHop}`
      : '去向路由未匹配',
    returnDetail: returnOk
      ? `回向路由匹配: ${routeDestCidr(returnRoute!)} → ${returnRoute!.nextHop}`
      : '回向路由未匹配',
  }
}

// ── 线段颜色判定 ──

/**
 * 判定线段颜色（ACL + 安全策略 + NAT）
 */
export function judgeSegmentColor(
  deviceId: string,
  srcIp: string,
  dstIp: string,
  natMatchResult: NatMatchResult,
): SegmentColorResult {
  const device = DEVICE_CATALOG.find(d => d.id === deviceId)

  // ACL 判定（简化）
  const aclPassed = !(device?.aclRules || []).some(r =>
    r.action === 'deny' && isIpInSubnet(srcIp, r.srcSubnet) && isIpInSubnet(dstIp, r.dstSubnet)
  )
  const aclDetail = aclPassed ? 'ACL 无阻断' : 'ACL 存在阻断规则'

  // 安全策略判定（简化）
  const policies = device?.securityPolicies || []
  const matchingAllow = policies.find(p =>
    p.action === 'allow' && isIpInSubnet(srcIp, p.srcSubnet) && isIpInSubnet(dstIp, p.dstSubnet)
  )
  const matchingDeny = policies.find(p =>
    p.action === 'deny' && isIpInSubnet(srcIp, p.srcSubnet) && isIpInSubnet(dstIp, p.dstSubnet)
  )

  const securityPolicyPassed = Boolean(matchingAllow && !matchingDeny)
  const policyDetail = securityPolicyPassed
    ? `安全策略通过: ${matchingAllow!.name}`
    : matchingDeny
      ? `安全策略阻断: ${matchingDeny.name}`
      : '无匹配安全策略'

  // NAT 判定
  const natPassed = !natMatchResult.isMissing
  const natDetail = natPassed
    ? (natMatchResult.matched
      ? `NAT 正常: ${natMatchResult.natRuleName}`
      : 'NAT 无缺失')
    : `NAT 缺失: ${natMatchResult.missingType}`

  return {
    aclPassed,
    securityPolicyPassed,
    natPassed,
    overallPassed: aclPassed && securityPolicyPassed && natPassed,
    aclDetail,
    policyDetail,
    natDetail,
  }
}

// ── 下发条件检查 ──

/**
 * 检查是否满足下发条件
 * 三项全部满足才可下发：
 * 1. 策略名称符合厂商格式
 * 2. 防火墙设备获取方式不是"配置导入"
 * 3. 防火墙已开启"允许策略下发"
 */
export function checkDeployCondition(device: OpenTargetDevice): DeployConditionCheck {
  // 策略名称格式检查（简化：不含特殊字符）
  const policyNameFormatOk = /^[\u4e00-\u9fa5\w\-\|｜\.\/\s]+$/.test(device.policyName)
    && device.policyName.length <= 128

  // 设备获取方式（简化：默认通过）
  const deviceAccessOk = true

  // 防火墙允许下发（简化：默认通过）
  const deployAllowedOk = true

  const blockReasons: string[] = []
  if (!policyNameFormatOk) blockReasons.push('策略名称不符合厂商格式')
  if (!deviceAccessOk) blockReasons.push('防火墙设备获取方式为"配置导入"，不支持下发')
  if (!deployAllowedOk) blockReasons.push('防火墙未开启"允许策略下发"')

  return {
    policyNameFormatOk,
    deviceAccessOk,
    deployAllowedOk,
    canDeploy: policyNameFormatOk && deviceAccessOk && deployAllowedOk,
    blockReasons,
  }
}

// ── 策略名称自动生成 ──

/**
 * 自动生成策略名称
 * 格式：源区域-目的区域｜源IP-目的IP｜端口｜备注
 */
export function generatePolicyName(
  srcZone: string | null,
  dstZone: string | null,
  srcIp: string,
  dstIp: string,
  port: string,
  remark: string,
): string {
  const zonePart = `${srcZone || 'any'}-${dstZone || 'any'}`
  const ipPart = `${srcIp || 'any'}-${dstIp || 'any'}`
  const portPart = port || 'any'
  const remarkPart = remark || ''
  return `${zonePart}｜${ipPart}｜${portPart}${remarkPart ? `｜${remarkPart}` : ''}`
}

// ── Composable 主入口 ──

export type LegacyOpenTargetDeviceRow = {
  id: string
  firewall: string
  policyName: string
  src: string
  dst: string
  service: string
  action: string
  validUntil: string
  analysisResult: 'none' | 'need'
  openMethod: string
  abnormal: string
  execStatusTag: '待下发' | '下发成功' | '下发失败' | '回撤成功' | '回撤失败'
  execStatusTime: string
  verifyNeedManual: boolean
  verifyManualOk: boolean
  remark: string
  verifyHint: string
  verifyBlockIssuance: boolean
  errorInfo: string
  createdAt: string
  approvalStatus: '未提交' | '待审批' | '同意' | '拒绝' | '已超时'
  approvalRemark: string
  approvalSubmitTime: string
  approvalTime: string
}

export function buildLegacyOpenTargetDeviceRows(devices: OpenTargetDevice[]): LegacyOpenTargetDeviceRow[] {
  return devices.map(device => ({
    id: device.id,
    firewall: device.deviceName,
    policyName: device.policyName || '未命名策略',
    src: device.srcIp || '0.0.0.0',
    dst: device.dstIp || '0.0.0.0',
    service: device.service || 'ANY',
    action: device.action || '允许',
    validUntil: device.validUntil || '永久有效',
    analysisResult: device.needOpen ? 'need' : 'none',
    openMethod: device.openMethod || '自动开通',
    abnormal: device.abnormal || '',
    execStatusTag: (device.execStatusTag as LegacyOpenTargetDeviceRow['execStatusTag']) || '待下发',
    execStatusTime: device.execStatusTime || '',
    verifyNeedManual: !!device.verifyNeedManual,
    verifyManualOk: device.verifyManualOk !== false,
    remark: device.remark || '',
    verifyHint: device.verifyHint || '',
    verifyBlockIssuance: !!device.verifyBlockIssuance,
    errorInfo: device.errorInfo || '',
    createdAt: device.createdAt || device.execStatusTime || '',
    approvalStatus: device.approvalStatus || '未提交',
    approvalRemark: device.approvalRemark || '',
    approvalSubmitTime: device.approvalSubmitTime || '',
    approvalTime: device.approvalTime || '',
  }))
}

export function useNewChangeAnalysis() {
  // 状态
  const inputText = ref('')
  const isAnalyzing = ref(false)
  const analysisResult = ref<NewChangeAnalysisResult | null>(null)
  const showSummary = ref(false)
  const showFullDetail = ref(false)
  const selectedPathId = ref<string | null>(null)
  const manualDevices = ref<OpenTargetDevice[]>([])

  // 计算属性
  const hasSinglePath = computed(() =>
    (analysisResult.value?.paths?.length ?? 0) === 1
  )

  const currentPathDevices = computed<OpenTargetDevice[]>(() => {
    if (!analysisResult.value || !selectedPathId.value) return []
    const path = analysisResult.value.paths.find(p => p.id === selectedPathId.value)
    if (!path) return []
    const pathDeviceIds = new Set(path.nodes.map(n => n.deviceId))
    return (
      analysisResult.value?.pathComputedDevices.filter(d =>
        pathDeviceIds.has(d.id)
      ) ?? []
    )
  })

  const allTargetDevices = computed<OpenTargetDevice[]>(() => {
    const computed = analysisResult.value?.pathComputedDevices ?? []
    // 合并手动添加设备（去重）
    const computedIds = new Set(computed.map(d => d.id))
    const uniqueManual = manualDevices.value.filter(d => !computedIds.has(d.id))
    return [...computed, ...uniqueManual]
  })

  /**
   * 执行分析
   * @param options.policyName 更多信息表单传入的策略名称（优先于自动生成）
   */
  function analyze(options?: { policyName?: string }): void {
    const parsed = parseSimpleInput(inputText.value)
    if (!parsed.valid) {
      analysisResult.value = {
        searchCondition: {
          sourceIp: { type: 'single', value: '' },
          destIp: { type: 'single', value: '' },
          port: { type: 'single', value: '' },
          protocol: 'TCP',
        },
        session: { sourceIp: '', sourcePort: 0, destIp: '', destPort: 0, protocol: 'TCP' },
        litDevices: [],
        paths: [],
        zoneMatches: {},
        natMatches: {},
        routeStatuses: {},
        segmentColors: {},
        pathComputedDevices: [],
        summary: createEmptySummary(),
        selectedPathId: null,
        errorMessage: parsed.errorMessage ?? '输入格式错误',
        analyzed: false,
      }
      return
    }

    isAnalyzing.value = true

    try {
      // 生成会话（最大 IP 规则）
      const maxSrcIp = parsed.srcIps.length > 0
        ? pickMaxIp(parsed.srcIps[parsed.srcIps.length - 1]!)
        : '0.0.0.0'
      const maxDstIp = parsed.dstIps.length > 0
        ? pickMaxIp(parsed.dstIps[parsed.dstIps.length - 1]!)
        : '0.0.0.0'

      const searchCondition: SearchCondition = {
        sourceIp: { type: 'single', value: maxSrcIp },
        destIp: { type: 'single', value: maxDstIp },
        port: { type: 'single', value: parsed.ports[0] ?? 'any' },
        protocol: parsed.protocol,
      }

      // 调用现有路径分析引擎
      const pathResult = analyzeNetworkPath(searchCondition)

      if (!pathResult.analyzed || pathResult.errorMessage) {
        analysisResult.value = {
          searchCondition,
          session: pathResult.session,
          litDevices: [],
          paths: [],
          zoneMatches: {},
          natMatches: {},
          routeStatuses: {},
          segmentColors: {},
          pathComputedDevices: [],
          summary: createEmptySummary(),
          selectedPathId: null,
          errorMessage: pathResult.errorMessage ?? '分析失败',
          analyzed: false,
        }
        return
      }

      // 扩展分析：区域匹配 + NAT 匹配 + 路由判定
      const zoneMatches: Record<string, ZoneMatchResult> = {}
      const natMatches: Record<string, NatMatchResult> = {}
      const routeStatuses: Record<string, RouteStatus> = {}
      const segmentColors: Record<string, SegmentColorResult[]> = {}
      const extendedLitDevices: LitDeviceInfoExtended[] = []

      for (const device of pathResult.litDevices) {
        const lighting = checkDeviceLighting(device.deviceId, maxSrcIp, maxDstIp)
        extendedLitDevices.push({
          ...device,
          litConditionDetails: lighting.details,
        })
        zoneMatches[device.deviceId] = matchZones(device.deviceId, maxSrcIp, maxDstIp)
        natMatches[device.deviceId] = matchNat(device.deviceId, maxSrcIp, maxDstIp)
        routeStatuses[device.deviceId] = judgeRouteStatus(device.deviceId, maxSrcIp, maxDstIp)
      }

      // 线段颜色判定
      for (const path of pathResult.paths) {
        const colors: SegmentColorResult[] = []
        for (const node of path.nodes) {
          const nat = natMatches[node.deviceId]
          colors.push(judgeSegmentColor(node.deviceId, maxSrcIp, maxDstIp, nat ?? {
            matched: false, natType: null, natRuleName: '',
            beforeIp: '', afterIp: '', transformCondition: '',
            isMissing: false, missingType: null, missingPolicyInfo: '',
          }))
        }
        segmentColors[path.id] = colors
      }

      // 生成开通目标设备列表（路径计算）
      const pathComputedDevices: OpenTargetDevice[] = []
      const seenDeviceIds = new Set<string>()
      for (const path of pathResult.paths) {
        for (const node of path.nodes) {
          if (seenDeviceIds.has(node.deviceId)) continue
          seenDeviceIds.add(node.deviceId)

          const zone = zoneMatches[node.deviceId]
          const nat = natMatches[node.deviceId]
          const route = routeStatuses[node.deviceId]

          const needOpen = !route?.overallOk || zone?.noNeedOpen === false

          pathComputedDevices.push({
            id: node.deviceId,
            source: '路径计算',
            deviceName: node.deviceName,
            deviceIp: node.deviceIp,
            kind: node.kind,
            needOpen,
            policyName: options?.policyName?.trim()
              || generatePolicyName(
                zone?.srcZone ?? null,
                zone?.dstZone ?? null,
                maxSrcIp,
                maxDstIp,
                parsed.ports[0] ?? 'any',
                '',
              ),
            srcIp: maxSrcIp,
            dstIp: maxDstIp,
            service: `${parsed.protocol}_${parsed.ports[0] ?? 'any'}`,
            action: '允许',
            validUntil: '永久有效',
            openMethod: '自动开通',
            abnormal: nat?.isMissing ? `${nat.missingType}: ${nat.missingPolicyInfo}` : '',
            execStatusTag: '待下发',
            execStatusTime: '',
            verifyNeedManual: false,
            verifyManualOk: true,
            verifyBlockIssuance: false,
            verifyHint: '',
            errorInfo: '',
            pathIds: [path.id],
            natMissing: nat?.missingType ?? null,
            natMissingPolicyInfo: nat?.missingPolicyInfo ?? '',
          })
        }
      }

      // 摘要
      const summary: AnalysisSummary = {
        searchCondition,
        session: pathResult.session,
        analyzedAt: new Date().toISOString(),
        litDeviceCount: extendedLitDevices.length,
        totalPathCount: pathResult.paths.length,
        fullyOpenPathCount: pathResult.paths.filter(p =>
          p.nodes.every(n => routeStatuses[n.deviceId]?.overallOk === true)
        ).length,
        partiallyOpenPathCount: pathResult.paths.filter(p =>
          p.nodes.some(n => routeStatuses[n.deviceId]?.overallOk === true)
          && p.nodes.some(n => routeStatuses[n.deviceId]?.overallOk === false)
        ).length,
        fullyBlockedPathCount: pathResult.paths.filter(p =>
          p.nodes.every(n => routeStatuses[n.deviceId]?.overallOk === false)
        ).length,
        hasNatMissing: Object.values(natMatches).some(n => n.isMissing),
        natMissingDevices: Object.entries(natMatches)
          .filter(([, n]) => n.isMissing)
          .map(([id, n]) => ({
            deviceName: DEVICE_CATALOG.find(d => d.id === id)?.name ?? id,
            missingType: n.missingType,
          })),
        hasRouteIssue: Object.values(routeStatuses).some(r => !r.overallOk),
        hasSameZone: Object.values(zoneMatches).some(z => z.isSameZone),
        errorMessage: null,
        manualConnectionCount: 0,
      }

      // 默认选中路径
      const fullyOpenPath = pathResult.paths.find(p =>
        p.nodes.every(n => routeStatuses[n.deviceId]?.overallOk === true)
      )
      const longestPrefixPath = pathResult.paths.find(p => p.isLongestPrefix)
      const defaultPathId = fullyOpenPath?.id
        ?? longestPrefixPath?.id
        ?? pathResult.paths[0]?.id
        ?? null

      analysisResult.value = {
        searchCondition,
        session: pathResult.session,
        litDevices: extendedLitDevices,
        paths: pathResult.paths,
        zoneMatches,
        natMatches,
        routeStatuses,
        segmentColors,
        pathComputedDevices,
        summary,
        selectedPathId: defaultPathId,
        errorMessage: null,
        analyzed: true,
      }

      selectedPathId.value = defaultPathId
      showSummary.value = false
      showFullDetail.value = true
    } catch (err) {
      analysisResult.value = {
        searchCondition: {
          sourceIp: { type: 'single', value: '' },
          destIp: { type: 'single', value: '' },
          port: { type: 'single', value: '' },
          protocol: 'TCP',
        },
        session: { sourceIp: '', sourcePort: 0, destIp: '', destPort: 0, protocol: 'TCP' },
        litDevices: [],
        paths: [],
        zoneMatches: {},
        natMatches: {},
        routeStatuses: {},
        segmentColors: {},
        pathComputedDevices: [],
        summary: createEmptySummary(),
        selectedPathId: null,
        errorMessage: `分析异常: ${String(err)}`,
        analyzed: false,
      }
    } finally {
      isAnalyzing.value = false
    }
  }

  /**
   * 选择路径
   */
  function selectPath(pathId: string) {
    selectedPathId.value = pathId
    if (analysisResult.value) {
      analysisResult.value.selectedPathId = pathId
    }
  }

  /**
   * 展开详情
   */
  function expandDetail() {
    showSummary.value = false
    showFullDetail.value = true
  }

  /**
   * 收起详情（摘要面板常驻拓扑上方，不再弹窗）
   */
  function collapseDetail() {
    showFullDetail.value = false
    showSummary.value = false
  }

  /**
   * 一键展开全部
   */
  function expandAll() {
    showSummary.value = false
    showFullDetail.value = true
  }

  /**
   * 添加手动设备
   */
  function addManualDevice(device: OpenTargetDevice) {
    manualDevices.value.push(device)
  }

  /**
   * 移除设备
   */
  function removeDevice(deviceId: string) {
    manualDevices.value = manualDevices.value.filter(d => d.id !== deviceId)
  }

  /**
   * 重置
   */
  function reset() {
    inputText.value = ''
    analysisResult.value = null
    showSummary.value = false
    showFullDetail.value = false
    selectedPathId.value = null
    manualDevices.value = []
  }

  return {
    // 状态
    inputText,
    isAnalyzing,
    analysisResult,
    showSummary,
    showFullDetail,
    selectedPathId,
    manualDevices,

    // 计算
    hasSinglePath,
    currentPathDevices,
    allTargetDevices,

    // 方法
    analyze,
    selectPath,
    expandDetail,
    collapseDetail,
    expandAll,
    addManualDevice,
    removeDevice,
    reset,
  }
}

function createEmptySummary(): AnalysisSummary {
  return {
    searchCondition: {
      sourceIp: { type: 'single', value: '' },
      destIp: { type: 'single', value: '' },
      port: { type: 'single', value: '' },
      protocol: 'TCP',
    },
    session: { sourceIp: '', sourcePort: 0, destIp: '', destPort: 0, protocol: 'TCP' },
    analyzedAt: '',
    litDeviceCount: 0,
    totalPathCount: 0,
    fullyOpenPathCount: 0,
    partiallyOpenPathCount: 0,
    fullyBlockedPathCount: 0,
    hasNatMissing: false,
    natMissingDevices: [],
    hasRouteIssue: false,
    hasSameZone: false,
    errorMessage: null,
    manualConnectionCount: 0,
  }
}
