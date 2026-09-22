/**
 * 策略开通 - 【调整目标设备】弹窗 类型定义
 *
 * 用途：策略开通"新建/查看"弹窗中"调整目标设备"按钮调起的全功能弹窗，
 * 集成网络拓扑设备点亮分析、设备卡片管理、拓扑迷你图和右侧分析面板。
 */

// ── 设备卡片 ──

/** 设备卡片（左侧列表中的单个设备项） */
export interface AdjustTargetDeviceCard {
  /** 唯一标识，来源设备 ID */
  id: string
  /** 设备名称 */
  deviceName: string
  /** 设备管理 IP */
  deviceIp: string
  /** 是否需要开通安全策略 */
  needOpen: boolean
  /** 是否从拓扑点亮分析而来（vs 用户手动添加） */
  fromTopology: boolean
  /** 设备类型 */
  kind: DeviceKind
}

export type DeviceKind = 'firewall' | 'router' | 'load-balancer'

// ── 拓扑相关 ──

/** 拓扑节点（迷你拓扑图中展示） */
export interface AdjustTopologyNode {
  id: string
  name: string
  kind: 'firewall' | 'router' | 'load-balancer' | 'subnet'
  ip: string
  x: number
  y: number
  /** 是否被当前开通策略点亮 */
  lit: boolean
  /** 关联节点 ID 列表 */
  linkedNodeIds: string[]
}

/** 拓扑连线 */
export interface AdjustTopologyConnection {
  id: string
  sourceId: string
  targetId: string
  style: 'straight' | 'polyline' | 'curve'
  sourceInterfaceName?: string
  targetInterfaceName?: string
  subnetNodeId?: string
}

/** 拓扑组（简化版，仅供迷你拓扑图使用） */
export interface AdjustTopologyGroup {
  id: string
  name: string
  devices: AdjustTopologyNode[]
  connections: AdjustTopologyConnection[]
}

// ── 区域匹配 ──

/** 区域类型 ID */
export type ZoneTypeId = 2 | 3 | 4 | 5 | 6 | 7

/** 区域类型名称映射 */
export const ZONE_TYPE_LABELS: Record<ZoneTypeId, string> = {
  2: 'L2(二层区)',
  3: 'L3(三层区)',
  4: 'Tap(镜像区)',
  5: 'Virtual Wire(虚拟线区)',
  6: 'Tunnel(隧道区)',
  7: 'mgt(管理区)',
}

/** 区域定义 */
export interface ZoneDefinition {
  id: string
  name: string
  typeId: ZoneTypeId
  /** 区域有效 IP 列表（接口 IP + 策略范围处理后的地址段） */
  effectiveIps: string[]
  /** 关联设备 ID 列表 */
  linkedDeviceIds: string[]
}

// ── 策略匹配 ──

/** 相关策略 */
export interface MatchedPolicy {
  id: string
  name: string
  priority: number
  action: 'allow' | 'deny'
  srcZone: string
  dstZone: string
  srcIp: string
  dstIp: string
  service: string
  /** 匹配结果类型 */
  matchType: PolicyMatchType
  /** 匹配说明 */
  matchDetail: string
}

export type PolicyMatchType =
  | 'deny'              // 命中拒绝策略 → 需要开通
  | 'allow_contain'     // 命中完全包含开通策略的允许策略 → 无需开通
  | 'no_match'          // 未找到相关策略 → 需要开通
  | 'same_zone_no_need' // 源目的区域相同且有相同策略 → 无需开通，不支持下发

// ── 路由匹配 ──

/** 路由匹配结果 */
export interface RouteMatch {
  /** 设备名称 */
  deviceName: string
  /** 接口名称 */
  interfaceName: string
  /** 目标网段 */
  targetSegment: string
  /** 下一跳 */
  nextHop: string
  /** 是否匹配成功 */
  matched: boolean
  /** 匹配说明（最长前缀匹配详情） */
  matchDetail: string
  /** 路由方向 */
  direction: 'forward' | 'return'
}

// ── NAT 信息 ──

/** NAT 匹配信息 */
export interface NatMatchInfo {
  /** NAT 类型 */
  natType: 'SNAT' | 'DNAT' | 'none'
  /** 转换前 IP */
  beforeNatIp: string
  /** 转换后 IP */
  afterNatIp: string
  /** 匹配到 NAT 规则的设备 ID */
  natDeviceId: string
  /** 匹配到 NAT 规则的设备名称 */
  natDeviceName: string
}

// ── 设备分析详情（右侧面板） ──

/** 单个设备的完整分析结果 */
export interface DeviceAnalysisDetail {
  /** 设备 ID */
  deviceId: string
  /** 设备名称 */
  deviceName: string
  /** 设备 IP */
  deviceIp: string
  /** 是否需要开通安全策略 */
  needOpen: boolean
  /** 开通策略摘要 */
  policySummary: string
  /** NAT 匹配信息（可为 null） */
  natInfo: NatMatchInfo | null
  /** 相关策略列表（按优先级降序） */
  matchedPolicies: MatchedPolicy[]
  /** 去向路由匹配 */
  forwardRoute: RouteMatch | null
  /** 回向路由匹配 */
  returnRoute: RouteMatch | null
  /** 分析结论 */
  conclusion: AnalysisConclusion
}

/** 分析结论 */
export interface AnalysisConclusion {
  /** 是否需要开通安全策略 */
  needOpenPolicy: boolean
  /** 安全策略结论文案 */
  policyConclusionText: string
  /** 路径是否通 */
  pathOk: boolean
  /** 路径结论文案 */
  pathConclusionText: string
  /** 综合建议 */
  suggestion: string
}

// ── 开通策略信息（弹窗顶部回显） ──

/** 传入弹窗的开通策略信息 */
export interface AdjustTargetPolicyInfo {
  /** 策略名称 */
  name: string
  /** 源 IP */
  srcIp: string
  /** 目的 IP */
  dstIp: string
  /** 协议_端口，如 TCP_80 */
  service: string
  /** 域名（可选） */
  domain?: string
  /** 动作 */
  action?: string
}

// ── 保存载荷 ──

/** 确定目标设备后回传的载荷 */
export interface AdjustTargetDeviceSavePayload {
  /** 最终确认的设备卡片列表 */
  deviceCards: AdjustTargetDeviceCard[]
  /** 关联的开通策略 ID（用于父弹窗回写） */
  policyId: string
}

// ── 路由表条目（设备路由数据） ──

/** 设备路由条目 */
export interface DeviceRouteEntry {
  interfaceName: string
  /** 接口 IP */
  interfaceIp: string
  /** 目标网段（路由的目的网段） */
  targetSegment: string
  /** 下一跳 */
  nextHop: string
  /** 出接口网段 */
  interfaceSegment: string
}
