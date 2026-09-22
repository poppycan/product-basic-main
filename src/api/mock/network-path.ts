/**
 * 网络路径分析 - Mock 数据
 *
 * 提供三套拓扑场景的示例数据：
 * 1. 办公出口拓扑 — 多起点/多终点，自动发现路径，设备状态各异
 * 2. 核心链路拓扑 — 单起点/单终点，一条路径
 * 3. 无路径拓扑 — 无起点/无终点，分析失败示列
 */

import type {
  SearchCondition,
  NetworkSession,
  LitDeviceInfo,
  DeviceRole,
  PathAnalysisResult,
  NetworkPath,
  PathNode,
  PathSegment,
  NatLabel,
  OpenPolicyDeviceCard,
} from '@/types/policy-change-network-path'

export type TopologyKey = 'office-egress' | 'core-link' | 'no-path'

// ── 工具函数 ──

function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0
}

function isIpInCidr(ip: string, cidr: string): boolean {
  const parts = cidr.trim().split('/')
  if (parts.length !== 2) return false
  const ipNum = ipToInt(parts[0]!)
  const prefix = Number(parts[1])
  if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) return false
  if (ipNum === 0 && prefix === 0) return false
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  const network = ipNum & mask
  const ipNum2 = ipToInt(ip)
  if (ipNum2 === 0) return false
  return (ipNum2 & mask) === network
}

// ═══════════════════════════════════════════════
// 场景数据定义
// ═══════════════════════════════════════════════

interface ScenarioDevice {
  id: string; name: string; ip: string; kind: 'firewall' | 'router' | 'load-balancer'
  interfaceRoutes: Array<{ segment: string; interfaceName: string; nextHop: string }>
  staticRoutes?: Array<{ destCidr: string; nextHop: string }>
  isDirectStart: boolean; isDirectEnd: boolean
  isNonDirectStart: boolean; isNonDirectEnd: boolean
}

interface ScenarioPath {
  deviceIds: string[]
  deviceStates: Array<{ routeOk: boolean; policyOk: boolean; natLabel?: NatLabel }>
  isLongestPrefix: boolean
}

// ── 办公出口拓扑（多起点/多终点） ──

const OFFICE_DEVICES: ScenarioDevice[] = [
  { id: 'fw-edge-1', name: 'FW-Edge-01', ip: '10.10.10.2', kind: 'firewall',
    interfaceRoutes: [
      { segment: '192.168.1.0/24', interfaceName: 'GE0/0/1', nextHop: '10.10.10.1' },
      { segment: '172.16.21.0/24', interfaceName: 'GE0/1/1', nextHop: '172.16.21.1' },
      { segment: '30.16.118.0/24', interfaceName: 'GE0/1/2', nextHop: '30.16.118.1' },
    ],
    staticRoutes: [{ destCidr: '10.10.0.0/16', nextHop: '172.16.21.1' }],
    isDirectStart: true, isDirectEnd: false, isNonDirectStart: true, isNonDirectEnd: false },
  { id: 'fw-core-1', name: 'FW-Core-01', ip: '192.168.15.1', kind: 'firewall',
    interfaceRoutes: [
      { segment: '192.168.15.0/24', interfaceName: 'GE0/0/1', nextHop: '192.168.15.254' },
      { segment: '172.16.10.0/24', interfaceName: 'GE0/0/2', nextHop: '172.16.10.1' },
    ],
    isDirectStart: true, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'rt-branch-1', name: 'RT-Branch-01', ip: '172.16.20.2', kind: 'router',
    interfaceRoutes: [
      { segment: '172.16.21.0/24', interfaceName: 'GE0/0/0', nextHop: '172.16.21.2' },
      { segment: '172.16.22.0/24', interfaceName: 'GE0/0/1', nextHop: '172.16.22.1' },
      { segment: '192.168.30.0/24', interfaceName: 'GE0/0/2', nextHop: '192.168.30.1' },
    ],
    staticRoutes: [{ destCidr: '10.10.0.0/16', nextHop: '172.16.22.1' }, { destCidr: '0.0.0.0/0', nextHop: '172.16.21.2' }],
    isDirectStart: false, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'lb-web-1', name: 'LB-Web-01', ip: '192.168.30.9', kind: 'load-balancer',
    interfaceRoutes: [
      { segment: '192.168.30.0/24', interfaceName: 'Eth1/0/1', nextHop: '192.168.30.254' },
      { segment: '192.168.32.0/24', interfaceName: 'Eth1/0/2', nextHop: '192.168.32.1' },
    ],
    isDirectStart: false, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'fw-dmz-1', name: 'FW-DMZ-01', ip: '10.10.10.10', kind: 'firewall',
    interfaceRoutes: [
      { segment: '10.10.10.0/24', interfaceName: 'GE0/0/1', nextHop: '10.10.10.254' },
      { segment: '10.10.20.0/24', interfaceName: 'GE0/0/2', nextHop: '10.10.20.1' },
    ],
    isDirectStart: false, isDirectEnd: true, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'fw-server-1', name: 'FW-Server-01', ip: '10.10.30.1', kind: 'firewall',
    interfaceRoutes: [
      { segment: '10.10.30.0/24', interfaceName: 'GE0/0/1', nextHop: '10.10.30.254' },
      { segment: '10.10.40.0/24', interfaceName: 'GE0/0/2', nextHop: '10.10.40.1' },
    ],
    isDirectStart: false, isDirectEnd: true, isNonDirectStart: false, isNonDirectEnd: true },
]

const OFFICE_PATHS: ScenarioPath[] = [
  { deviceIds: ['fw-edge-1', 'rt-branch-1', 'fw-dmz-1'],
    deviceStates: [
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: false,
        natLabel: { type: 'DNAT', natRuleName: 'dnat-web-01', beforeNatIp: '10.10.10.100', afterNatIp: '192.168.30.10' } },
    ], isLongestPrefix: true },
  { deviceIds: ['fw-edge-1', 'rt-branch-1', 'lb-web-1', 'fw-dmz-1'],
    deviceStates: [
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: true },
      { routeOk: false, policyOk: true },
      { routeOk: true, policyOk: false,
        natLabel: { type: 'DNAT', natRuleName: 'dnat-web-01', beforeNatIp: '10.10.10.100', afterNatIp: '192.168.30.10' } },
    ], isLongestPrefix: false },
  { deviceIds: ['fw-core-1', 'rt-branch-1', 'fw-server-1'],
    deviceStates: [
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: true,
        natLabel: { type: 'SNAT', natRuleName: 'snat-outbound-01', beforeNatIp: '192.168.15.10', afterNatIp: '172.16.20.100' } },
      { routeOk: true, policyOk: true },
    ], isLongestPrefix: false },
  { deviceIds: ['fw-core-1', 'rt-branch-1', 'fw-dmz-1'],
    deviceStates: [
      { routeOk: true, policyOk: false },
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: true },
    ], isLongestPrefix: false },
]

// ── 核心链路拓扑（单起点/单终点） ──

const CORE_DEVICES: ScenarioDevice[] = [
  { id: 'fw-core-1', name: 'FW-Core-01', ip: '192.168.15.1', kind: 'firewall',
    interfaceRoutes: [
      { segment: '192.168.15.0/24', interfaceName: 'GE0/0/1', nextHop: '192.168.15.254' },
      { segment: '10.0.1.0/24', interfaceName: 'GE0/0/2', nextHop: '10.0.1.2' },
    ],
    isDirectStart: true, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'rt-core-1', name: 'RT-Core-01', ip: '10.0.1.1', kind: 'router',
    interfaceRoutes: [
      { segment: '10.0.1.0/24', interfaceName: 'GE0/0/0', nextHop: '10.0.1.1' },
      { segment: '10.0.2.0/24', interfaceName: 'GE0/0/1', nextHop: '10.0.2.2' },
    ],
    isDirectStart: false, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'fw-edge-1', name: 'FW-Edge-01', ip: '10.0.2.1', kind: 'firewall',
    interfaceRoutes: [
      { segment: '10.0.2.0/24', interfaceName: 'GE0/0/1', nextHop: '10.0.2.254' },
      { segment: '10.10.10.0/24', interfaceName: 'GE0/0/2', nextHop: '10.10.10.254' },
    ],
    isDirectStart: false, isDirectEnd: true, isNonDirectStart: false, isNonDirectEnd: false },
]

const CORE_PATHS: ScenarioPath[] = [
  { deviceIds: ['fw-core-1', 'rt-core-1', 'fw-edge-1'],
    deviceStates: [
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: true },
      { routeOk: true, policyOk: true, natLabel: { type: 'SNAT', natRuleName: 'snat-core-01', beforeNatIp: '192.168.15.10', afterNatIp: '10.0.2.100' } },
    ], isLongestPrefix: true },
]

// ── 无路径拓扑（无起点/无终点） ──

const NO_PATH_DEVICES: ScenarioDevice[] = [
  { id: 'fw-isolated-1', name: 'FW-Isolated-01', ip: '192.168.99.1', kind: 'firewall',
    interfaceRoutes: [{ segment: '192.168.99.0/24', interfaceName: 'GE0/0/1', nextHop: '192.168.99.254' }],
    isDirectStart: false, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
  { id: 'rt-isolated-1', name: 'RT-Isolated-01', ip: '172.16.99.1', kind: 'router',
    interfaceRoutes: [{ segment: '172.16.99.0/24', interfaceName: 'GE0/0/0', nextHop: '172.16.99.254' }],
    isDirectStart: false, isDirectEnd: false, isNonDirectStart: false, isNonDirectEnd: false },
]

// ── 主分析函数 ──

export function analyzeNetworkPath(
  condition: SearchCondition,
  topologyKey: string = 'office-egress',
): PathAnalysisResult {
  const srcIpStr = condition.sourceIp.type === 'single' ? condition.sourceIp.value : '192.168.1.100'
  const dstIpStr = condition.destIp.type === 'single' ? condition.destIp.value : '10.10.10.100'

  const scenarios: Record<string, { devices: ScenarioDevice[]; paths: ScenarioPath[] }> = {
    'office-egress': { devices: OFFICE_DEVICES, paths: OFFICE_PATHS },
    'core-link': { devices: CORE_DEVICES, paths: CORE_PATHS },
    'no-path': { devices: NO_PATH_DEVICES, paths: [] },
  }

  const scenario = scenarios[topologyKey]
  if (!scenario) {
    return {
      searchCondition: condition, litDevices: [],
      directStartDevices: [], directEndDevices: [],
      nonDirectStartDevices: [], nonDirectEndDevices: [],
      selectedStartDeviceId: null, selectedEndDeviceId: null,
      session: { sourceIp: srcIpStr, sourcePort: 0, destIp: dstIpStr, destPort: 0, protocol: condition.protocol },
      paths: [], selectedPathId: null,
      errorMessage: '未知的拓扑场景', analyzed: false,
    }
  }

  // 设备点亮
  const litDeviceInfos = scenario.devices.map((d) => {
    const roles: DeviceRole[] = []
    const conditions: number[] = []
    const srcHitInterface = d.interfaceRoutes.some((r) => isIpInCidr(srcIpStr, r.segment))
    const dstHitInterface = d.interfaceRoutes.some((r) => isIpInCidr(dstIpStr, r.segment))
    const srcHitStatic = d.staticRoutes?.some((r) => isIpInCidr(srcIpStr, r.destCidr)) ?? false
    const dstHitStatic = d.staticRoutes?.some((r) => isIpInCidr(dstIpStr, r.destCidr)) ?? false

    if (d.isDirectStart || srcHitInterface) roles.push('direct-start')
    if (d.isDirectEnd || dstHitInterface) roles.push('direct-end')
    if (!roles.includes('direct-start') && (d.isNonDirectStart || srcHitStatic)) roles.push('non-direct-start')
    if (!roles.includes('direct-end') && (d.isNonDirectEnd || dstHitStatic)) roles.push('non-direct-end')

    if (srcHitInterface || dstHitInterface) conditions.push(1)
    const lit = roles.length > 0
    if (lit && roles.length === 0) roles.push('transit')

    return {
      deviceId: d.id, deviceName: d.name, deviceIp: d.ip, kind: d.kind,
      roles, lit, litConditions: conditions,
      isDirectStart: roles.includes('direct-start'),
      isDirectEnd: roles.includes('direct-end'),
      isNonDirectStart: roles.includes('non-direct-start'),
      isNonDirectEnd: roles.includes('non-direct-end'),
    } as LitDeviceInfo
  })

  const directStartDevices = litDeviceInfos.filter((d) => d.isDirectStart)
  const directEndDevices = litDeviceInfos.filter((d) => d.isDirectEnd)
  const nonDirectStartDevices = litDeviceInfos.filter((d) => d.isNonDirectStart && !d.isDirectStart)
  const nonDirectEndDevices = litDeviceInfos.filter((d) => d.isNonDirectEnd && !d.isDirectEnd)

  const startDevices = directStartDevices.length > 0 ? directStartDevices : nonDirectStartDevices
  const endDevices = directEndDevices.length > 0 ? directEndDevices : nonDirectEndDevices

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
    session = { sourceIp: srcIpStr, sourcePort: 1024, destIp: dstIpStr, destPort: 8080, protocol: condition.protocol }

    const deviceMap = new Map(scenario.devices.map((d) => [d.id, d]))
    paths = scenario.paths.map((sp, index) => {
      const nodes: PathNode[] = sp.deviceIds.map((did, i) => {
        const dev = deviceMap.get(did)
        const state = sp.deviceStates[i] || { routeOk: true, policyOk: true }
        return {
          deviceId: did, deviceName: dev?.name || did, deviceIp: dev?.ip || '',
          kind: dev?.kind || 'firewall',
          routeOk: state.routeOk, policyOk: state.policyOk,
          natLabel: state.natLabel,
          positionRatio: sp.deviceIds.length > 1 ? i / (sp.deviceIds.length - 1) : 0,
        }
      })
      const segments: PathSegment[] = []
      for (let i = 0; i < sp.deviceIds.length - 1; i++) {
        segments.push({
          sourceId: sp.deviceIds[i]!, targetId: sp.deviceIds[i + 1]!,
          lineStyle: 'straight' as const, direct: true,
          sessionInfo: `${session!.sourceIp}:${session!.sourcePort} → ${session!.destIp}:${session!.destPort}`,
          natLabel: sp.deviceStates[i + 1]?.natLabel,
          direction: 'forward' as const,
        })
      }
      return {
        id: `path-${index}-${Date.now()}`, nodes, segments,
        hopCount: sp.deviceIds.length - 1, isLongestPrefix: sp.isLongestPrefix,
        forwardEqualsReturn: true, direction: 'forward' as const, session: session!,
      }
    })
    selectedPathId = paths[0]?.id ?? null
  }

  return {
    searchCondition: condition, litDevices: litDeviceInfos.filter((d) => d.lit),
    directStartDevices, directEndDevices,
    nonDirectStartDevices, nonDirectEndDevices,
    selectedStartDeviceId, selectedEndDeviceId,
    session: session || { sourceIp: srcIpStr, sourcePort: 0, destIp: dstIpStr, destPort: 0, protocol: condition.protocol },
    paths, selectedPathId, errorMessage, analyzed,
  }
}

// ── 计算开通策略设备 ──

export function calculateOpenPolicyDevices(paths: NetworkPath[], _litDevices: LitDeviceInfo[]): OpenPolicyDeviceCard[] {
  const deviceMap = new Map<string, OpenPolicyDeviceCard>()
  for (const path of paths) {
    for (const node of path.nodes) {
      const needOpen = !(node.routeOk && node.policyOk)
      if (!deviceMap.has(node.deviceId)) {
        deviceMap.set(node.deviceId, {
          id: node.deviceId, deviceName: node.deviceName, deviceIp: node.deviceIp,
          kind: node.kind, needOpen, fromTopology: true,
        })
      } else if (needOpen) {
        deviceMap.get(node.deviceId)!.needOpen = true
      }
    }
  }
  return Array.from(deviceMap.values())
}
