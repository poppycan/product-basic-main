/**
 * 网络路径分析引擎
 *
 * 实现路径生成的核心判定逻辑，包括：
 * - 设备点亮分析（同策略开通-调整目标设备）
 * - 起点/终点设备判定（直连→非直连两级）
 * - 路径发现与排序（最长前缀路由优先）
 * - 去向/回向路径比较与合并
 * - NAT 标注
 * - 开通策略设备计算
 */

import type {
  SearchCondition,
  NetworkSession,
  LitDeviceInfo,
  DeviceRole,
  NetworkPath,
  PathNode,
  PathSegment,
  PathAnalysisResult,
  OpenPolicyDeviceCard,
  IpInput,
} from '@/types/policy-change-network-path'

// ── IP 工具函数 ──

/** 将 IPv4 地址转为 32 位整数 */
function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}

/** 解析 CIDR 为 { network: number, mask: number } */
function parseCidr(cidr: string): { network: number; mask: number } | null {
  const parts = cidr.trim().split('/')
  if (parts.length !== 2) return null
  const ip = ipToInt(parts[0]!)
  const prefix = Number(parts[1])
  if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) return null
  if (ip === 0 && prefix === 0) return null
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  return { network: ip & mask, mask }
}

/** 判断 IP 是否在 CIDR 网段内 */
function isIpInCidr(ip: string, cidr: string): boolean {
  const cidrParsed = parseCidr(cidr)
  if (!cidrParsed) return false
  const ipNum = ipToInt(ip)
  if (ipNum === 0) return false
  return (ipNum & cidrParsed.mask) === cidrParsed.network
}

// ── 路由类型定义 ──

export interface DeviceRouteInfo {
  /** 接口名称 */
  interfaceName: string
  /** 接口网段（CIDR） */
  interfaceSegment: string
  /** 接口 IP */
  interfaceIp: string
  /** 下一跳地址 */
  nextHop: string
  /** 路由类型 */
  routeType: 'interface' | 'static' | 'policy'
  /** 目标网段（静态/策略路由使用） */
  destCidr?: string
}

export interface TopologyDeviceInfo {
  id: string
  name: string
  ip: string
  kind: 'firewall' | 'router' | 'load-balancer'
  routes: DeviceRouteInfo[]
}

export interface TopologyConnectionInfo {
  id: string
  sourceId: string
  targetId: string
  direct: boolean
  style: 'straight' | 'polyline' | 'curve'
  sourceInterfaceName?: string
  targetInterfaceName?: string
}

// ── IP 工具 ──

/** 将 IP 字符串转为数字 */
function ipToNum(ip: string): number {
  return ip.split('.').reduce((acc, oct) => (acc << 8) + parseInt(oct, 10), 0) >>> 0
}

/** 将数字转为 IP 字符串 */
function numToIp(num: number): string {
  return [24, 16, 8, 0].map((shift) => (num >>> shift) & 0xff).join('.')
}

/** 获取 CIDR 的起始、结束 IP */
function cidrRange(cidr: string): { start: number; end: number } {
  const [ip, bits] = cidr.split('/')
  const ipNum = ipToNum(ip!)
  const prefix = parseInt(bits!, 10)
  const hostBits = 32 - prefix
  const mask = prefix === 0 ? 0 : (~0 << hostBits) >>> 0
  const start = (ipNum & mask) >>> 0
  const end = start + (1 << hostBits) - 1
  return { start, end }
}

/** 展开 IP 输入为数字列表 */
function expandIpInput(input: IpInput): number[] {
  if (input.type === 'single') return [ipToNum(input.value)]
  if (input.type === 'range') {
    const start = ipToNum(input.start!)
    const end = ipToNum(input.end!)
    const results: number[] = []
    for (let i = start; i <= end; i++) results.push(i)
    return results
  }
  if (input.type === 'cidr') {
    const { start, end } = cidrRange(input.cidr!)
    const results: number[] = []
    for (let i = start; i <= end; i++) results.push(i)
    return results
  }
  return []
}

function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!
}

// ── 设备点亮分析 ──

/**
 * 设备点亮判定
 * 同策略开通-调整目标设备逻辑：
 * 1. 两不同接口
 * 2. 两不同路由
 * 3. 两不同区域
 * 4. NAT 后地址参与 1/2/3
 * 5. 单边 IP 命中
 */
export function evaluateDeviceLighting(
  device: TopologyDeviceInfo,
  srcIp: string,
  dstIp: string,
  natBeforeSrcIp?: string,
  natAfterSrcIp?: string,
  natBeforeDstIp?: string,
  natAfterDstIp?: string,
): { lit: boolean; conditions: number[] } {
  const conditions: number[] = []
  const routes = device.routes

  // 收集所有需要匹配的 IP 集合
  const srcIps = [srcIp]
  const dstIps = [dstIp]
  if (natBeforeSrcIp) srcIps.push(natBeforeSrcIp)
  if (natAfterSrcIp) srcIps.push(natAfterSrcIp)
  if (natBeforeDstIp) dstIps.push(natBeforeDstIp)
  if (natAfterDstIp) dstIps.push(natAfterDstIp)

  // 去重 IP
  const uniqueSrcIps = [...new Set(srcIps)]
  const uniqueDstIps = [...new Set(dstIps)]

  // 条件1：两个不同接口
  const srcInterfaces = new Set<string>()
  const dstInterfaces = new Set<string>()
  for (const sip of uniqueSrcIps) {
    for (const r of routes) {
      if (isIpInCidr(sip, r.interfaceSegment)) srcInterfaces.add(r.interfaceName)
    }
  }
  for (const dip of uniqueDstIps) {
    for (const r of routes) {
      if (isIpInCidr(dip, r.interfaceSegment)) dstInterfaces.add(r.interfaceName)
    }
  }
  const allInterfaces = new Set([...srcInterfaces, ...dstInterfaces])
  if (allInterfaces.size >= 2 && srcInterfaces.size > 0 && dstInterfaces.size > 0) {
    conditions.push(1)
  }

  // 条件2：两条不同路由
  const hasSrcRoute = uniqueSrcIps.some((sip) => routes.some((r) => isIpInCidr(sip, r.interfaceSegment)))
  const hasDstRoute = uniqueDstIps.some((dip) => routes.some((r) => isIpInCidr(dip, r.interfaceSegment)))
  if (hasSrcRoute && hasDstRoute) {
    conditions.push(2)
  }

  // 条件3：两个不同区域（基于接口名称模拟区域）
  if (srcInterfaces.size > 0 && dstInterfaces.size > 0) {
    conditions.push(3)
  }

  // 条件5：一边 IP 为空
  if (!srcIp || !dstIp) {
    const singleIp = srcIp || dstIp
    if (singleIp) {
      const hit = routes.some((r) => isIpInCidr(singleIp, r.interfaceSegment))
      if (hit) conditions.push(5)
    }
  }

  return {
    lit: conditions.length > 0,
    conditions,
  }
}

// ── 起点/终点判定 ──

/**
 * 判定直连起点/终点（接口路由匹配）
 */
export function isDirectStartDevice(device: TopologyDeviceInfo, srcIp: string): boolean {
  return device.routes.some((r) => r.routeType === 'interface' && isIpInCidr(srcIp, r.interfaceSegment))
}

export function isDirectEndDevice(device: TopologyDeviceInfo, dstIp: string): boolean {
  return device.routes.some((r) => r.routeType === 'interface' && isIpInCidr(dstIp, r.interfaceSegment))
}

/**
 * 判定非直连起点/终点（静态路由/策略路由匹配）
 */
export function isNonDirectStartDevice(device: TopologyDeviceInfo, srcIp: string): boolean {
  return device.routes.some((r) =>
    (r.routeType === 'static' || r.routeType === 'policy') &&
    r.destCidr &&
    isIpInCidr(srcIp, r.destCidr),
  )
}

export function isNonDirectEndDevice(device: TopologyDeviceInfo, dstIp: string): boolean {
  return device.routes.some((r) =>
    (r.routeType === 'static' || r.routeType === 'policy') &&
    r.destCidr &&
    isIpInCidr(dstIp, r.destCidr),
  )
}

// ── 会话生成 ──

/**
 * 根据检索条件随机生成一个会话
 */
export function generateSession(condition: SearchCondition): NetworkSession {
  const srcIps = expandIpInput(condition.sourceIp)
  const dstIps = expandIpInput(condition.destIp)

  let srcPort: number
  let dstPort: number

  if (condition.port.type === 'single') {
    srcPort = parseInt(condition.port.value, 10)
    dstPort = srcPort
  } else {
    srcPort = condition.port.start || 1024
    dstPort = condition.port.end || 8080
  }

  return {
    sourceIp: numToIp(randomPick(srcIps)),
    sourcePort: srcPort,
    destIp: numToIp(randomPick(dstIps)),
    destPort: dstPort,
    protocol: condition.protocol,
  }
}

/**
 * 按指定方式生成会话
 */
export function generateSessionByMode(
  condition: SearchCondition,
  mode: 'max-ip' | 'min-ip' | 'custom',
  customValues?: { sourceIp: string; sourcePort: number; destIp: string; destPort: number },
): NetworkSession {
  if (mode === 'custom' && customValues) {
    return {
      sourceIp: customValues.sourceIp,
      sourcePort: customValues.sourcePort,
      destIp: customValues.destIp,
      destPort: customValues.destPort,
      protocol: condition.protocol,
    }
  }

  const srcIps = expandIpInput(condition.sourceIp).sort((a, b) => a - b)
  const dstIps = expandIpInput(condition.destIp).sort((a, b) => a - b)

  const srcPort = condition.port.type === 'single'
    ? parseInt(condition.port.value, 10)
    : (condition.port.start || 1024)

  const dstPort = condition.port.type === 'single'
    ? parseInt(condition.port.value, 10)
    : (condition.port.end || 8080)

  if (mode === 'max-ip') {
    // 源最小IP + 目的最小IP
    return {
      sourceIp: numToIp(srcIps[0]!),
      sourcePort: srcPort,
      destIp: numToIp(dstIps[0]!),
      destPort: dstPort,
      protocol: condition.protocol,
    }
  }

  // min-ip: 源最大IP + 目的最大IP
  return {
    sourceIp: numToIp(srcIps[srcIps.length - 1]!),
    sourcePort: srcPort,
    destIp: numToIp(dstIps[dstIps.length - 1]!),
    destPort: dstPort,
    protocol: condition.protocol,
  }
}

// ── 路径发现 ──

/**
 * 在拓扑连线中基于会话发现路径
 * 使用 BFS 从起点搜索到终点的所有路径，最多返回5条
 * 默认按最长前缀路由排序
 */
export function discoverPaths(
  session: NetworkSession,
  startDeviceId: string,
  endDeviceId: string,
  devices: TopologyDeviceInfo[],
  connections: TopologyConnectionInfo[],
): NetworkPath[] {
  // 构建邻接表
  const adjList = new Map<string, Array<{ targetId: string; conn: TopologyConnectionInfo }>>()
  for (const conn of connections) {
    if (!adjList.has(conn.sourceId)) adjList.set(conn.sourceId, [])
    if (!adjList.has(conn.targetId)) adjList.set(conn.targetId, [])
    adjList.get(conn.sourceId)!.push({ targetId: conn.targetId, conn })
    adjList.get(conn.targetId)!.push({ targetId: conn.sourceId, conn })
  }

  // BFS 搜索所有路径
  const allPaths: string[][] = []
  const queue: Array<{ node: string; path: string[]; visited: Set<string> }> = []
  const startVisited = new Set<string>([startDeviceId])
  queue.push({ node: startDeviceId, path: [startDeviceId], visited: startVisited })

  while (queue.length > 0) {
    const { node, path, visited } = queue.shift()!

    if (node === endDeviceId) {
      allPaths.push(path)
      continue
    }

    const neighbors = adjList.get(node) || []
    for (const { targetId } of neighbors) {
      if (!visited.has(targetId)) {
        const newVisited = new Set(visited)
        newVisited.add(targetId)
        queue.push({ node: targetId, path: [...path, targetId], visited: newVisited })
      }
    }
  }

  // 按最长前缀路由排序（路径中设备路由网段前缀长度之和越大越优先）
  const scoredPaths = allPaths.map((path) => {
    let totalPrefixLen = 0
    for (let i = 0; i < path.length - 1; i++) {
      const device = devices.find((d) => d.id === path[i])
      if (device) {
        const routes = device.routes.filter((r) => r.routeType === 'interface')
        for (const route of routes) {
          const [ip, bits] = route.interfaceSegment.split('/')
          if (ip && bits) {
            // 检查下一跳是否指向路径中的下一个设备
            const nextDevice = devices.find((d) => d.id === path[i + 1])
            if (nextDevice && route.nextHop === nextDevice.ip) {
              totalPrefixLen += parseInt(bits, 10)
            }
          }
        }
      }
    }
    return { path, score: totalPrefixLen }
  })

  scoredPaths.sort((a, b) => b.score - a.score)

  // 取前5条
  const topPaths = scoredPaths.slice(0, 5)

  // 转换为 NetworkPath 结构
  const deviceMap = new Map(devices.map((d) => [d.id, d]))
  const connMap = new Map(connections.map((c) => [`${c.sourceId}-${c.targetId}`, c]))

  return topPaths.map(({ path }, index) => {
    const nodes: PathNode[] = path.map((deviceId, i) => {
      const device = deviceMap.get(deviceId)
      return {
        deviceId,
        deviceName: device?.name || deviceId,
        deviceIp: device?.ip || '',
        kind: device?.kind || 'firewall',
        routeOk: true, // 将在分析后更新
        policyOk: true, // 将在分析后更新
        positionRatio: path.length > 1 ? i / (path.length - 1) : 0,
      }
    })

    const segments: PathSegment[] = []
    for (let i = 0; i < path.length - 1; i++) {
      const srcId = path[i]!
      const tgtId = path[i + 1]!
      const conn = connMap.get(`${srcId}-${tgtId}`) || connMap.get(`${tgtId}-${srcId}`)
      segments.push({
        sourceId: srcId,
        targetId: tgtId,
        lineStyle: conn?.style || 'straight',
        direct: conn?.direct ?? true,
        sessionInfo: `${session.sourceIp}:${session.sourcePort} → ${session.destIp}:${session.destPort}`,
        direction: 'forward',
      })
    }

    return {
      id: `path-${index}-${Date.now()}`,
      nodes,
      segments,
      hopCount: path.length - 1,
      isLongestPrefix: index === 0, // 第一条为最长前缀路由
      forwardEqualsReturn: true, // 将在比较后更新
      direction: 'forward',
      session,
    }
  })
}

// ── 去向/回向路径比较 ──

/**
 * 比较去向和回向路径是否相同（设备序列相同）
 */
export function compareForwardReturnPaths(
  forwardPath: NetworkPath,
  returnPath: NetworkPath,
): { same: boolean } {
  const fwdIds = forwardPath.nodes.map((n) => n.deviceId)
  const retIds = returnPath.nodes.map((n) => n.deviceId)

  return {
    same: fwdIds.length === retIds.length && fwdIds.every((id, i) => id === retIds[i]),
  }
}

/**
 * 合并去向和回向路径为一条展示
 */
export function mergeForwardReturnPaths(
  forwardPath: NetworkPath,
  returnPath: NetworkPath,
): NetworkPath {
  const mergedNodes = forwardPath.nodes.map((node, i) => {
    const retNode = returnPath.nodes[i]
    return {
      ...node,
      routeOk: node.routeOk && (retNode?.routeOk ?? true),
      policyOk: node.policyOk && (retNode?.policyOk ?? true),
    }
  })

  return {
    ...forwardPath,
    nodes: mergedNodes,
    forwardEqualsReturn: true,
    segments: forwardPath.segments.map((seg, i) => ({
      ...seg,
      sessionInfo: `去向: ${forwardPath.segments[i]?.sessionInfo || ''}\n回向: ${returnPath.segments[i]?.sessionInfo || ''}`,
    })),
  }
}

// ── 开通策略设备计算 ──

/**
 * 计算开通策略设备列表
 * 同策略开通逻辑：
 * - 路由通 = 去向路由匹配成功 AND 回向路由匹配成功
 * - 策略通 = 匹配到允许相关策略
 * - 设备无需开通 = 路由通 AND 策略通
 * - 设备需要开通 = 路由不通 OR 策略不通
 */
export function calculateOpenPolicyDevices(
  paths: NetworkPath[],
  _allDevices: TopologyDeviceInfo[],
): OpenPolicyDeviceCard[] {
  const deviceMap = new Map<string, OpenPolicyDeviceCard>()

  for (const path of paths) {
    for (const node of path.nodes) {
      const needOpen = !(node.routeOk && node.policyOk)
      if (!deviceMap.has(node.deviceId)) {
        deviceMap.set(node.deviceId, {
          id: node.deviceId,
          deviceName: node.deviceName,
          deviceIp: node.deviceIp,
          kind: node.kind,
          needOpen,
          fromTopology: true,
        })
      } else {
        const existing = deviceMap.get(node.deviceId)!
        if (needOpen) existing.needOpen = true
      }
    }
  }

  return Array.from(deviceMap.values())
}

// ── 主分析函数 ──

/**
 * 执行完整路径分析
 */
export function analyzePath(
  condition: SearchCondition,
  devices: TopologyDeviceInfo[],
  connections: TopologyConnectionInfo[],
): PathAnalysisResult {
  const srcIpStr = condition.sourceIp.type === 'single'
    ? condition.sourceIp.value
    : (condition.sourceIp.start || '')
  const dstIpStr = condition.destIp.type === 'single'
    ? condition.destIp.value
    : (condition.destIp.start || '')

  // 1. 设备点亮分析
  const litDeviceInfos: LitDeviceInfo[] = devices.map((device) => {
    const { lit, conditions } = evaluateDeviceLighting(device, srcIpStr, dstIpStr)
    const roles: DeviceRole[] = []
    const isDStart = isDirectStartDevice(device, srcIpStr)
    const isDEnd = isDirectEndDevice(device, dstIpStr)
    const isNDStart = isNonDirectStartDevice(device, srcIpStr)
    const isNDEnd = isNonDirectEndDevice(device, dstIpStr)

    if (isDStart) roles.push('direct-start')
    if (isDEnd) roles.push('direct-end')
    if (isNDStart) roles.push('non-direct-start')
    if (isNDEnd) roles.push('non-direct-end')
    if (lit && roles.length === 0) roles.push('transit')

    return {
      deviceId: device.id,
      deviceName: device.name,
      deviceIp: device.ip,
      kind: device.kind,
      roles,
      lit,
      litConditions: conditions,
      isDirectStart: isDStart,
      isDirectEnd: isDEnd,
      isNonDirectStart: isNDStart,
      isNonDirectEnd: isNDEnd,
    }
  })

  // 2. 分类设备
  const directStartDevices = litDeviceInfos.filter((d) => d.isDirectStart)
  const directEndDevices = litDeviceInfos.filter((d) => d.isDirectEnd)
  const nonDirectStartDevices = litDeviceInfos.filter((d) => d.isNonDirectStart && !d.isDirectStart)
  const nonDirectEndDevices = litDeviceInfos.filter((d) => d.isNonDirectEnd && !d.isDirectEnd)

  // 3. 确定起点/终点
  let startDevices = directStartDevices.length > 0 ? directStartDevices : nonDirectStartDevices
  let endDevices = directEndDevices.length > 0 ? directEndDevices : nonDirectEndDevices

  // 4. 边界检查
  let errorMessage: string | null = null
  let analyzed = false
  let session: NetworkSession | null = null
  let paths: NetworkPath[] = []
  let selectedPathId: string | null = null
  let selectedStartDeviceId: string | null = null
  let selectedEndDeviceId: string | null = null

  if (startDevices.length === 0 && endDevices.length === 0) {
    errorMessage = '未找到起点设备和终点设备'
  } else if (startDevices.length === 0) {
    errorMessage = '未找到起点设备'
  } else if (endDevices.length === 0) {
    errorMessage = '未找到终点设备'
  } else {
    analyzed = true
    selectedStartDeviceId = startDevices[0]!.deviceId
    selectedEndDeviceId = endDevices[0]!.deviceId
    session = generateSession(condition)
    paths = discoverPaths(session, selectedStartDeviceId, selectedEndDeviceId, devices, connections)
    selectedPathId = paths[0]?.id ?? null
  }

  return {
    searchCondition: condition,
    litDevices: litDeviceInfos.filter((d) => d.lit),
    directStartDevices,
    directEndDevices,
    nonDirectStartDevices,
    nonDirectEndDevices,
    selectedStartDeviceId,
    selectedEndDeviceId,
    session: session || {
      sourceIp: srcIpStr,
      sourcePort: 0,
      destIp: dstIpStr,
      destPort: 0,
      protocol: condition.protocol,
    },
    paths,
    selectedPathId,
    errorMessage,
    analyzed,
  }
}
