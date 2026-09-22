/**
 * 策略变更 - 【网络路径】页面 类型定义
 *
 * 用于网络路径分析页面的完整数据类型，包括：
 * - 检索条件 / 会话
 * - 起点/终点设备
 * - 路径定义与路径段
 * - NAT 标注
 * - 路径分析结果
 */

// ── 检索条件 ──

/** IP 输入（单IP / IP段 / IP掩码） */
export interface IpInput {
  type: 'single' | 'range' | 'cidr'
  value: string
  start?: string  // range 时
  end?: string    // range 时
  cidr?: string   // cidr 时
}

/** 端口输入（单端口 / 端口段） */
export interface PortInput {
  type: 'single' | 'range'
  value: string
  start?: number
  end?: number
}

/** 协议类型 */
export type ProtocolType = 'TCP/UDP' | 'TCP' | 'UDP' | 'ICMP'

/** 检索条件 */
export interface SearchCondition {
  sourceIp: IpInput
  destIp: IpInput
  port: PortInput
  protocol: ProtocolType
}

// ── 会话 ──

/** 生成的会话（源→目的） */
export interface NetworkSession {
  sourceIp: string
  sourcePort: number
  destIp: string
  destPort: number
  protocol: ProtocolType
}

// ── 设备分类 ──

/** 设备角色分类 */
export type DeviceRole = 'direct-start' | 'direct-end' | 'non-direct-start' | 'non-direct-end' | 'transit'

/** 设备点亮信息 */
export interface LitDeviceInfo {
  deviceId: string
  deviceName: string
  deviceIp: string
  kind: 'firewall' | 'router' | 'load-balancer'
  /** 设备角色 */
  roles: DeviceRole[]
  /** 是否点亮 */
  lit: boolean
  /** 点亮条件编号（1-5） */
  litConditions: number[]
  /** 是否直连起点 */
  isDirectStart: boolean
  /** 是否直连终点 */
  isDirectEnd: boolean
  /** 是否非直连起点 */
  isNonDirectStart: boolean
  /** 是否非直连终点 */
  isNonDirectEnd: boolean
}

// ── 路径 ──

/** 路径方向 */
export type PathDirection = 'forward' | 'return'

/** 路径节点（单个设备在路径中的节点） */
export interface PathNode {
  deviceId: string
  deviceName: string
  deviceIp: string
  kind: 'firewall' | 'router' | 'load-balancer'
  /** 路径是否通（路由） */
  routeOk: boolean
  /** 策略是否通 */
  policyOk: boolean
  /** NAT 标注（如有） */
  natLabel?: NatLabel
  /** 节点在路径中的位置（百分比位置，用于渲染） */
  positionRatio: number
}

/** NAT 标注 */
export interface NatLabel {
  type: 'SNAT' | 'DNAT'
  natRuleName: string
  /** NAT 前的 IP */
  beforeNatIp: string
  /** NAT 后的 IP */
  afterNatIp: string
}

/** 路径段（两节点间的连线） */
export interface PathSegment {
  sourceId: string
  targetId: string
  /** 连线样式（继承拓扑图） */
  lineStyle: 'straight' | 'polyline' | 'curve'
  direct: boolean
  /** 该段上经过的会话信息 */
  sessionInfo: string
  /** NAT 标注（如有） */
  natLabel?: NatLabel
  /** 方向（去向/回向） */
  direction: PathDirection
}

/** 单条路径 */
export interface NetworkPath {
  id: string
  /** 路径中的设备节点列表（有序） */
  nodes: PathNode[]
  /** 路径段列表 */
  segments: PathSegment[]
  /** 总跳数 */
  hopCount: number
  /** 是否最长前缀路由 */
  isLongestPrefix: boolean
  /** 去向路径是否等于回向路径 */
  forwardEqualsReturn: boolean
  /** 路径方向 */
  direction: PathDirection
  /** 会话 */
  session: NetworkSession
}

// ── 路径分析结果 ──

/** 路径分析结果 */
export interface PathAnalysisResult {
  /** 检索条件快照 */
  searchCondition: SearchCondition
  /** 所有点亮设备 */
  litDevices: LitDeviceInfo[]
  /** 直连起点设备列表 */
  directStartDevices: LitDeviceInfo[]
  /** 直连终点设备列表 */
  directEndDevices: LitDeviceInfo[]
  /** 非直连起点设备列表 */
  nonDirectStartDevices: LitDeviceInfo[]
  /** 非直连终点设备列表 */
  nonDirectEndDevices: LitDeviceInfo[]
  /** 当前选中的起点设备 ID */
  selectedStartDeviceId: string | null
  /** 当前选中的终点设备 ID */
  selectedEndDeviceId: string | null
  /** 当前会话 */
  session: NetworkSession
  /** 所有发现的路径（去向+回向） */
  paths: NetworkPath[]
  /** 当前选中的路径 ID */
  selectedPathId: string | null
  /** 错误信息（空表示分析成功） */
  errorMessage: string | null
  /** 是否分析完成 */
  analyzed: boolean
}

// ── 开通策略设备 ──

/** 开通策略设备卡片（同 AdjustTargetDeviceCard 结构） */
export interface OpenPolicyDeviceCard {
  id: string
  deviceName: string
  deviceIp: string
  kind: 'firewall' | 'router' | 'load-balancer'
  needOpen: boolean
  fromTopology: boolean
}
