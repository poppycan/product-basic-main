<script setup lang="ts">
/**
 * 网络路径分析页面
 *
 * 布局：
 * ┌──────────────────────────────────────────────────────────┐
 * │ PageHeader                                               │
 * ├──────────────────────────────────────────────────────────┤
 * │ 板块1：检索分析区（固定高度）                             │
 * ├──────────────────────────────────────────────────────────┤
 * │ 板块2：网络拓扑区（可收起展开，含拓扑图+匹配详情）        │
 * ├──────────────────────────────────────────────────────────┤
 * │ 板块3：路径详情（默认仅显示标题，内容通过滑块展示）       │
 * ├──────────────────────────────────────────────────────────┤
 * │ 板块4：开通设备（通过滑块展示）                          │
 * └──────────────────────────────────────────────────────────┘
 */
import { computed, reactive, ref } from 'vue'
import {
  ElButton,
  ElDialog,
  ElDrawer,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMessage,
  ElOption,
  ElSelect,
  ElTag,
  ElTooltip,
  ElRadioGroup,
  ElRadio,
} from 'element-plus'
import {
  Search, Close, CloseBold, Select, Edit, CircleCheckFilled, CircleCloseFilled,
  Plus, InfoFilled, ArrowDown, ArrowRight,
} from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import PageContent from '@/components/PageContent.vue'
import PolicyChangeHeaderBreadcrumb from '@/components/PolicyChangeHeaderBreadcrumb.vue'
import PolicyChangeHeaderActions from '@/components/PolicyChangeHeaderActions.vue'
import NetworkTopologyCanvas from '@/components/NetworkTopologyCanvas.vue'
import AdjustTargetDeviceDetailPanel from '@/components/AdjustTargetDeviceDetailPanel.vue'
import AdjustTargetDeviceCard from '@/components/AdjustTargetDeviceCard.vue'
import PolicyChangeNetworkPathPrototypeDoc from '@/components/PolicyChangeNetworkPathPrototypeDoc.vue'
import { generateSessionByMode } from '@/utils/path-analysis-engine'
import { analyzeNetworkPath, calculateOpenPolicyDevices } from '@/api/mock/network-path'
import firewallIconUrl from '@/assets/icons/防火墙@2x.png'
import routerIconUrl from '@/assets/icons/路由器.png'
import loadBalancerIconUrl from '@/assets/icons/负载均衡.png'
import type {
  SearchCondition,
  IpInput,
  PortInput,
  ProtocolType,
  PathAnalysisResult,
  NetworkPath,
  LitDeviceInfo,
  NatLabel,
  OpenPolicyDeviceCard,
} from '@/types/policy-change-network-path'
import { DEVICE_CATALOG } from '@/api/mock/network-topology-catalog'
import type { DeviceAnalysisDetail, AdjustTopologyNode, AdjustTopologyConnection } from '@/types/policy-change-adjust-target-device'
import type { CanvasDevice, CanvasConnection, CanvasSecurityZoneNode } from '@/components/NetworkTopologyCanvas.vue'

// ── 检索条件 ──

const searchForm = reactive({
  sourceIp: '',
  destIp: '',
  port: '',
  protocol: 'TCP' as ProtocolType,
})

// ── 分析结果 ──

const analysisResult = ref<PathAnalysisResult | null>(null)
const isAnalyzing = ref(false)

// ── 起点/终点选择 ──

const startDeviceOptions = ref<LitDeviceInfo[]>([])
const endDeviceOptions = ref<LitDeviceInfo[]>([])
const selectedStartDeviceId = ref<string | null>(null)
const selectedEndDeviceId = ref<string | null>(null)

// ── 路径选择 ──

const selectedPathId = ref<string | null>(null)
const availablePaths = computed(() => analysisResult.value?.paths ?? [])

// ── 会话编辑弹窗 ──

const sessionDialogVisible = ref(false)
const sessionEditMode = ref<'max-ip' | 'min-ip' | 'custom'>('max-ip')
const sessionForm = reactive({
  sourceIp: '',
  sourcePort: 0,
  destIp: '',
  destPort: 0,
})

// ── 开通策略设备 ──

const openPolicyDevices = ref<OpenPolicyDeviceCard[]>([])
const selectedDeviceId = ref<string | null>(null)
const selectedDeviceDetail = computed<DeviceAnalysisDetail | null>(() => {
  if (!selectedDeviceId.value) return null
  // 简化：从路径中提取设备信息
  const path = availablePaths.value.find((p) => p.id === selectedPathId.value)
  const node = path?.nodes.find((n) => n.deviceId === selectedDeviceId.value)
  if (!node) return null
  return {
    deviceId: node.deviceId,
    deviceName: node.deviceName,
    deviceIp: node.deviceIp,
    needOpen: !(node.routeOk && node.policyOk),
    policySummary: node.policyOk ? '已匹配允许策略' : '未匹配允许策略',
    natInfo: null,
    matchedPolicies: [],
    forwardRoute: node.routeOk
      ? { deviceName: node.deviceName, interfaceName: 'eth0', targetSegment: '0.0.0.0/0', nextHop: '10.0.0.1', matched: true, matchDetail: '路由匹配成功', direction: 'forward' }
      : null,
    returnRoute: node.routeOk
      ? { deviceName: node.deviceName, interfaceName: 'eth0', targetSegment: '0.0.0.0/0', nextHop: '10.0.0.1', matched: true, matchDetail: '路由匹配成功', direction: 'return' }
      : null,
    conclusion: {
      needOpenPolicy: !(node.routeOk && node.policyOk),
      policyConclusionText: node.policyOk ? '策略通畅' : '策略不通，需要开通',
      pathOk: node.routeOk,
      pathConclusionText: node.routeOk ? '路径通畅' : '路径不通',
      suggestion: node.routeOk && node.policyOk ? '无需操作' : '需要开通策略',
    },
  }
})

// ── 错误信息 ──

const errorMessage = ref<string | null>(null)

// ── 板块展开/收起 ──

const topologyExpanded = ref(true)

// ── 滑块/抽屉 ──

const openDevicesDrawerVisible = ref(false)

// ── 设备添加 ──

const addDeviceDialogVisible = ref(false)
const addDeviceKeyword = ref('')
const addDeviceSelectedIds = ref<string[]>([])

const candidateDevices = computed(() => {
  const keyword = addDeviceKeyword.value.trim().toLowerCase()
  const existingIds = new Set(openPolicyDevices.value.map((d) => d.id))
  return DEVICE_CATALOG.filter((d) => {
    if (existingIds.has(d.id)) return false
    if (!keyword) return true
    return d.name.toLowerCase().includes(keyword) || d.ip.toLowerCase().includes(keyword)
  })
})

function openAddDevicePicker() {
  addDeviceKeyword.value = ''
  addDeviceSelectedIds.value = []
  addDeviceDialogVisible.value = true
}

function confirmAddDevices() {
  for (const id of addDeviceSelectedIds.value) {
    const device = DEVICE_CATALOG.find((d) => d.id === id)
    if (!device) continue
    if (openPolicyDevices.value.some((d) => d.id === id)) continue
    openPolicyDevices.value.push({
      id: device.id,
      deviceName: device.name,
      deviceIp: device.ip,
      kind: device.kind as 'firewall' | 'router' | 'load-balancer',
      needOpen: true,
      fromTopology: false,
    })
  }
  addDeviceDialogVisible.value = false
  ElMessage.success(`已添加 ${addDeviceSelectedIds.value.length} 台设备`)
}

function removeDeviceCard(cardId: string) {
  openPolicyDevices.value = openPolicyDevices.value.filter((d) => d.id !== cardId)
  if (selectedDeviceId.value === cardId) {
    selectedDeviceId.value = openPolicyDevices.value[0]?.id ?? null
  }
}

// ── 拓扑图设备点击联动详情面板 ──

function onTopologyDeviceSelect(deviceId: string) {
  selectedDeviceId.value = deviceId
}

// ── 拓扑图切换（同调整目标设备弹窗） ──

type TopologyViewKey = 'office-egress' | 'core-link' | 'no-path'

const TOPOLOGY_VIEW_OPTIONS: Array<{ label: string; value: TopologyViewKey }> = [
  { label: '办公出口拓扑', value: 'office-egress' },
  { label: '核心链路拓扑', value: 'core-link' },
  { label: '无路径拓扑', value: 'no-path' },
]

const topologyViewKey = ref<TopologyViewKey>('core-link')
const topologyUpdatedAt = ref('2026-05-27 14:30:00')

function onTopologyViewChange(key: string) {
  topologyViewKey.value = key as TopologyViewKey
}

const CORE_TOPOLOGY_NODES: AdjustTopologyNode[] = [
  { id: 'fw-core-1', name: 'FW-Core-01', kind: 'firewall', ip: '192.168.15.1', x: 15, y: 50, lit: false, linkedNodeIds: ['subnet-101'] },
  { id: 'subnet-101', name: '10.0.1.0/24', kind: 'subnet', ip: '', x: 35, y: 50, lit: false, linkedNodeIds: ['fw-core-1', 'rt-core-1'] },
  { id: 'rt-core-1', name: 'RT-Core-01', kind: 'router', ip: '10.0.1.1', x: 50, y: 50, lit: false, linkedNodeIds: ['subnet-101', 'subnet-102'] },
  { id: 'subnet-102', name: '10.0.2.0/24', kind: 'subnet', ip: '', x: 65, y: 50, lit: false, linkedNodeIds: ['rt-core-1', 'fw-edge-1'] },
  { id: 'fw-edge-1', name: 'FW-Edge-01', kind: 'firewall', ip: '10.0.2.1', x: 82, y: 50, lit: false, linkedNodeIds: ['subnet-102'] },
]

const CORE_TOPOLOGY_CONNECTIONS: AdjustTopologyConnection[] = [
  { id: 'cc1', sourceId: 'fw-core-1', targetId: 'subnet-101', style: 'straight', subnetNodeId: 'subnet-101' },
  { id: 'cc2', sourceId: 'subnet-101', targetId: 'rt-core-1', style: 'straight', subnetNodeId: 'subnet-101' },
  { id: 'cc3', sourceId: 'rt-core-1', targetId: 'subnet-102', style: 'straight', subnetNodeId: 'subnet-102' },
  { id: 'cc4', sourceId: 'subnet-102', targetId: 'fw-edge-1', style: 'straight', subnetNodeId: 'subnet-102' },
]

const OFFICE_TOPOLOGY_NODES: AdjustTopologyNode[] = [
  { id: 'fw-edge-1', name: 'FW-Edge-01', kind: 'firewall', ip: '10.10.10.2', x: 44, y: 50, lit: false, linkedNodeIds: ['subnet-1010', 'subnet-21', 'subnet-118'] },
  { id: 'rt-branch-1', name: 'RT-Branch-01', kind: 'router', ip: '172.16.20.2', x: 69, y: 35, lit: false, linkedNodeIds: ['subnet-21', 'subnet-30', 'subnet-22'] },
  { id: 'lb-web-1', name: 'LB-Web-01', kind: 'load-balancer', ip: '192.168.30.9', x: 25, y: 25, lit: false, linkedNodeIds: ['subnet-30', 'subnet-1010', 'subnet-32'] },
  { id: 'subnet-1010', name: '10.10.10.0/24', kind: 'subnet', ip: '', x: 35, y: 40, lit: false, linkedNodeIds: ['fw-edge-1', 'lb-web-1'] },
  { id: 'subnet-21', name: '172.16.21.0/24', kind: 'subnet', ip: '', x: 56, y: 45, lit: false, linkedNodeIds: ['fw-edge-1', 'rt-branch-1'] },
  { id: 'subnet-30', name: '192.168.30.0/24', kind: 'subnet', ip: '', x: 48, y: 25, lit: false, linkedNodeIds: ['rt-branch-1', 'lb-web-1'] },
  { id: 'subnet-22', name: '172.16.22.0/24', kind: 'subnet', ip: '', x: 75, y: 50, lit: false, linkedNodeIds: ['rt-branch-1'] },
  { id: 'subnet-32', name: '192.168.32.0/24', kind: 'subnet', ip: '', x: 19, y: 15, lit: false, linkedNodeIds: ['lb-web-1'] },
  { id: 'subnet-118', name: '30.16.118.0/24', kind: 'subnet', ip: '', x: 38, y: 65, lit: false, linkedNodeIds: ['fw-edge-1'] },
]

const OFFICE_TOPOLOGY_CONNECTIONS: AdjustTopologyConnection[] = [
  { id: 'oc1', sourceId: 'fw-edge-1', targetId: 'subnet-1010', style: 'straight', subnetNodeId: 'subnet-1010' },
  { id: 'oc2', sourceId: 'fw-edge-1', targetId: 'subnet-21', style: 'straight', subnetNodeId: 'subnet-21' },
  { id: 'oc3', sourceId: 'fw-edge-1', targetId: 'subnet-118', style: 'straight', subnetNodeId: 'subnet-118' },
  { id: 'oc4', sourceId: 'rt-branch-1', targetId: 'subnet-21', style: 'straight', subnetNodeId: 'subnet-21' },
  { id: 'oc5', sourceId: 'rt-branch-1', targetId: 'subnet-30', style: 'straight', subnetNodeId: 'subnet-30' },
  { id: 'oc6', sourceId: 'rt-branch-1', targetId: 'subnet-22', style: 'straight', subnetNodeId: 'subnet-22' },
  { id: 'oc7', sourceId: 'lb-web-1', targetId: 'subnet-30', style: 'straight', subnetNodeId: 'subnet-30' },
  { id: 'oc8', sourceId: 'lb-web-1', targetId: 'subnet-1010', style: 'straight', subnetNodeId: 'subnet-1010' },
  { id: 'oc9', sourceId: 'lb-web-1', targetId: 'subnet-32', style: 'straight', subnetNodeId: 'subnet-32' },
]

const NO_PATH_NODES: AdjustTopologyNode[] = [
  { id: 'fw-isolated-1', name: 'FW-Isolated-01', kind: 'firewall', ip: '192.168.99.1', x: 30, y: 40, lit: false, linkedNodeIds: [] },
  { id: 'rt-isolated-1', name: 'RT-Isolated-01', kind: 'router', ip: '172.16.99.1', x: 60, y: 40, lit: false, linkedNodeIds: [] },
]

const viewNodes = computed(() => {
  if (topologyViewKey.value === 'office-egress') return OFFICE_TOPOLOGY_NODES
  if (topologyViewKey.value === 'core-link') return CORE_TOPOLOGY_NODES
  return NO_PATH_NODES
})

const viewConnections = computed(() => {
  if (topologyViewKey.value === 'office-egress') return OFFICE_TOPOLOGY_CONNECTIONS
  if (topologyViewKey.value === 'core-link') return CORE_TOPOLOGY_CONNECTIONS
  return []
})

const canvasDevices = computed<CanvasDevice[]>(() =>
  viewNodes.value.filter((n) => n.kind !== 'subnet').map((n) => ({
    id: n.id, name: n.name, kind: n.kind as 'firewall' | 'router' | 'load-balancer',
    ip: n.ip, x: n.x, y: n.y,
  })),
)

const canvasSecurityZoneNodes = computed<CanvasSecurityZoneNode[]>(() =>
  viewNodes.value.filter((n) => n.kind === 'subnet').map((n) => ({
    id: n.id, name: n.name, address: n.ip || n.name, x: n.x, y: n.y, assetType: 'subnet' as const,
    highlighted: n.lit,
  })),
)

const canvasAutoConnections = computed<CanvasConnection[]>(() => {
  const nodePos = new Map<string, { x: number; y: number }>()
  for (const d of canvasDevices.value) nodePos.set(d.id, { x: d.x, y: d.y })
  for (const s of canvasSecurityZoneNodes.value) nodePos.set(s.id, { x: s.x, y: s.y })
  return viewConnections.value.map((conn) => {
    const src = nodePos.get(conn.sourceId)
    const tgt = nodePos.get(conn.targetId)
    if (!src || !tgt) return null as unknown as CanvasConnection
    return {
      id: conn.id,
      path: `M ${src.x} ${src.y} L ${tgt.x} ${tgt.y}`,
      direct: conn.style === 'straight',
      highlighted: false,
    }
  }).filter(Boolean)
})

// ── 解析 IP 输入 ──

function parseIpInput(value: string): IpInput {
  const trimmed = value.trim()
  if (!trimmed) return { type: 'single', value: '' }

  // CIDR
  if (trimmed.includes('/')) {
    return { type: 'cidr', value: trimmed, cidr: trimmed }
  }

  // Range
  if (trimmed.includes('-')) {
    const [start, end] = trimmed.split('-')
    return { type: 'range', value: trimmed, start: start?.trim(), end: end?.trim() }
  }

  // Single
  return { type: 'single', value: trimmed }
}

function parsePortInput(value: string): PortInput {
  const trimmed = value.trim()
  if (!trimmed) return { type: 'single', value: '' }
  if (trimmed.includes('-')) {
    const [start, end] = trimmed.split('-')
    return { type: 'range', value: trimmed, start: parseInt(start || '0', 10), end: parseInt(end || '0', 10) }
  }
  return { type: 'single', value: trimmed }
}

// ── 执行分析 ──

function doAnalysis() {
  if (!searchForm.sourceIp && !searchForm.destIp) {
    ElMessage.warning('请至少输入源IP或目的IP')
    return
  }

  isAnalyzing.value = true
  errorMessage.value = null
  analysisResult.value = null
  selectedPathId.value = null
  selectedDeviceId.value = null
  openPolicyDevices.value = []

  try {
    const condition: SearchCondition = {
      sourceIp: parseIpInput(searchForm.sourceIp),
      destIp: parseIpInput(searchForm.destIp),
      port: parsePortInput(searchForm.port),
      protocol: searchForm.protocol,
    }

    // 执行分析
    const result = analyzeNetworkPath(condition, topologyViewKey.value)
    analysisResult.value = result

    if (result.errorMessage) {
      errorMessage.value = result.errorMessage
      ElMessage.warning(result.errorMessage)
    } else {
      // 设置起点/终点选项
      startDeviceOptions.value = result.directStartDevices.length > 0
        ? result.directStartDevices
        : result.nonDirectStartDevices
      endDeviceOptions.value = result.directEndDevices.length > 0
        ? result.directEndDevices
        : result.nonDirectEndDevices

      selectedStartDeviceId.value = result.selectedStartDeviceId
      selectedEndDeviceId.value = result.selectedEndDeviceId
      selectedPathId.value = result.selectedPathId

      // 计算开通策略设备
      if (result.paths.length > 0) {
        const litDevices = result.litDevices
        openPolicyDevices.value = calculateOpenPolicyDevices(result.paths, litDevices)
        if (result.paths.length > 5) {
          ElMessage.info('发现超过5条路径，仅展示前5条')
        }
        // 默认选中第一个开通策略设备
        if (openPolicyDevices.value.length > 0) {
          selectedDeviceId.value = openPolicyDevices.value[0]!.id
        }
      }
    }
  } catch (e: any) {
    errorMessage.value = e.message || '分析失败'
    if (errorMessage.value) {
      ElMessage.error(errorMessage.value)
    }
  } finally {
    isAnalyzing.value = false
  }
}

// ── 清除检索条件 ──

function resetSearch() {
  searchForm.sourceIp = ''
  searchForm.destIp = ''
  searchForm.port = ''
  searchForm.protocol = 'TCP'
  analysisResult.value = null
  errorMessage.value = null
  selectedPathId.value = null
  selectedDeviceId.value = null
  openPolicyDevices.value = []
}

// ── 切换起点/终点 ──

function switchStartDevice(deviceId: string) {
  selectedStartDeviceId.value = deviceId
  // 重新分析
  doAnalysis()
}

function switchEndDevice(deviceId: string) {
  selectedEndDeviceId.value = deviceId
  doAnalysis()
}

// ── 路径切换 ──

function selectPath(pathId: string) {
  selectedPathId.value = pathId
}

// ── 路径详情展开/收起 ──

const pathDetailExpanded = ref(true)

// ── 会话编辑 ──

function openSessionEditor() {
  if (!analysisResult.value?.session) return
  sessionForm.sourceIp = analysisResult.value.session.sourceIp
  sessionForm.sourcePort = analysisResult.value.session.sourcePort
  sessionForm.destIp = analysisResult.value.session.destIp
  sessionForm.destPort = analysisResult.value.session.destPort
  sessionDialogVisible.value = true
}

function confirmSessionEdit() {
  if (!analysisResult.value) return
  const condition = analysisResult.value.searchCondition

  const newSession = generateSessionByMode(condition, sessionEditMode.value, {
    sourceIp: sessionForm.sourceIp,
    sourcePort: sessionForm.sourcePort,
    destIp: sessionForm.destIp,
    destPort: sessionForm.destPort,
  })

  analysisResult.value = {
    ...analysisResult.value,
    session: newSession,
  }

  sessionDialogVisible.value = false
  ElMessage.success('会话已更新')
}

// ── 路径展示数据（设备-子网-设备 结构） ──

interface EnrichedPathNode {
  type: 'source' | 'device' | 'subnet' | 'destination'
  id: string
  name: string
  ip?: string
  kind?: string
  routeOk?: boolean
  policyOk?: boolean
  natLabel?: NatLabel | null
}

interface EnrichedPathConnector {
  id: string
  sourceId: string
  targetId: string
  label: string
  natLabel?: NatLabel | null
}

/** 从拓扑连接中构建 (deviceA, deviceB) → subnetId 的查找表 */
function buildSubnetLookup(
  conns: AdjustTopologyConnection[],
): Map<string, string> {
  const subnetDevices = new Map<string, Set<string>>()
  for (const conn of conns) {
    if (!conn.subnetNodeId) continue
    if (!subnetDevices.has(conn.subnetNodeId)) {
      subnetDevices.set(conn.subnetNodeId, new Set())
    }
    const devices = subnetDevices.get(conn.subnetNodeId)!
    if (conn.sourceId !== conn.subnetNodeId) devices.add(conn.sourceId)
    if (conn.targetId !== conn.subnetNodeId) devices.add(conn.targetId)
  }
  const lookup = new Map<string, string>()
  for (const [subnetId, devIds] of subnetDevices) {
    const arr = Array.from(devIds)
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const key = [arr[i], arr[j]].sort().join('::')
        lookup.set(key, subnetId)
      }
    }
  }
  return lookup
}

const subnetLookup = computed(() => {
  const conns = topologyViewKey.value === 'office-egress'
    ? OFFICE_TOPOLOGY_CONNECTIONS
    : topologyViewKey.value === 'core-link'
      ? CORE_TOPOLOGY_CONNECTIONS
      : []
  return buildSubnetLookup(conns)
})

const viewNodesMap = computed(() => {
  const map = new Map<string, AdjustTopologyNode>()
  for (const n of viewNodes.value) map.set(n.id, n)
  return map
})

/** 将一条路径展开为带子网节点和源/目的节点的展示数据 */
function enrichPath(path: NetworkPath): { nodes: EnrichedPathNode[]; connectors: EnrichedPathConnector[] } {
  const nodes: EnrichedPathNode[] = []
  const connectors: EnrichedPathConnector[] = []
  const session = path.session || analysisResult.value?.session

  // 源节点
  nodes.push({
    type: 'source',
    id: '__source__',
    name: session ? `${session.sourceIp}` : '源',
    ip: session?.sourceIp,
  })

  for (let idx = 0; idx < path.nodes.length; idx++) {
    const node = path.nodes[idx]!
    const prevDevice = idx > 0 ? path.nodes[idx - 1] : null
    const segment = idx > 0 ? path.segments[idx - 1] : null

    if (idx === 0) {
      // 第一个设备前：显示"过设备前"会话
      connectors.push({
        id: `conn-source-${node.deviceId}`,
        sourceId: '__source__',
        targetId: node.deviceId,
        label: `过设备前 ${session ? `${session.sourceIp}:${session.sourcePort} → ${session.destIp}:${session.destPort}` : ''}`,
      })
    } else if (prevDevice) {
      // 查找两设备间的子网
      const key = [prevDevice.deviceId, node.deviceId].sort().join('::')
      const subnetId = subnetLookup.value.get(key)
      const subnetNodeData = subnetId ? viewNodesMap.value.get(subnetId) : null

      if (subnetId && subnetNodeData) {
        // 过前一个设备后的连接 → 子网
        const afterPrevLabel = segment?.natLabel
          ? `过设备后 NAT后 ${segment.natLabel.afterNatIp}`
          : `过设备后 ${session ? `${session.sourceIp}:${session.sourcePort} → ${session.destIp}:${session.destPort}` : ''}`
        connectors.push({
          id: `conn-${prevDevice.deviceId}-${subnetId}`,
          sourceId: prevDevice.deviceId,
          targetId: subnetId,
          label: afterPrevLabel,
          natLabel: segment?.natLabel || prevDevice.natLabel,
        })

        // 子网节点
        nodes.push({
          type: 'subnet',
          id: subnetId,
          name: subnetNodeData.name,
          ip: subnetNodeData.ip || subnetNodeData.name,
          kind: 'subnet',
        })

        // 子网 → 当前设备前
        const beforeCurrLabel = `过设备前 ${session ? `${session.sourceIp}:${session.sourcePort} → ${session.destIp}:${session.destPort}` : ''}`
        connectors.push({
          id: `conn-${subnetId}-${node.deviceId}`,
          sourceId: subnetId,
          targetId: node.deviceId,
          label: beforeCurrLabel,
          natLabel: node.natLabel,
        })
      } else {
        // 没有子网，直接连接
        const label = segment?.natLabel
          ? `过设备后 NAT后 ${segment.natLabel.afterNatIp}`
          : `过设备后 ${session ? `${session.sourceIp}:${session.sourcePort} → ${session.destIp}:${session.destPort}` : ''}`
        connectors.push({
          id: `conn-${prevDevice.deviceId}-${node.deviceId}`,
          sourceId: prevDevice.deviceId,
          targetId: node.deviceId,
          label,
          natLabel: segment?.natLabel || node.natLabel,
        })
      }
    }

    // 设备节点
    nodes.push({
      type: 'device',
      id: node.deviceId,
      name: node.deviceName,
      ip: node.deviceIp,
      kind: node.kind,
      routeOk: node.routeOk,
      policyOk: node.policyOk,
      natLabel: node.natLabel,
    })

    // 最后一个设备后 → 目的节点
    if (idx === path.nodes.length - 1) {
      const lastSegment = path.segments[path.segments.length - 1]
      const afterLastLabel = lastSegment?.natLabel
        ? `过设备后 NAT后 ${lastSegment.natLabel.afterNatIp}`
        : `过设备后 ${session ? `${session.sourceIp}:${session.sourcePort} → ${session.destIp}:${session.destPort}` : ''}`
      connectors.push({
        id: `conn-${node.deviceId}-__dest__`,
        sourceId: node.deviceId,
        targetId: '__dest__',
        label: afterLastLabel,
        natLabel: lastSegment?.natLabel || node.natLabel,
      })
    }
  }

  // 目的节点
  nodes.push({
    type: 'destination',
    id: '__dest__',
    name: session ? `${session.destIp}` : '目的',
    ip: session?.destIp,
  })

  return { nodes, connectors }
}

function deviceIconPath(kind?: string): string {
  if (kind === 'firewall') return firewallIconUrl
  if (kind === 'router') return routerIconUrl
  if (kind === 'load-balancer') return loadBalancerIconUrl
  return ''
}

/** 预计算的路径展示数据（避免模板中多次调用 enrichPath） */
const enrichedPaths = computed(() => {
  return availablePaths.value.map(path => ({
    path,
    data: enrichPath(path),
  }))
})
</script>

<template>
  <section class="network-path-page">
    <PageHeader title="网络路径" subtitle="分析网络路径与开通策略" variant="simple">
      <template #breadcrumb>
        <PolicyChangeHeaderBreadcrumb />
      </template>
      <template #actions>
        <PolicyChangeHeaderActions />
        <PolicyChangeNetworkPathPrototypeDoc />
      </template>
    </PageHeader>

    <PageContent class="network-path-page__content">
      <!-- ═══ 板块1：检索分析区 ═══ -->
      <section class="np-section np-section--search search-bar--engine">
        <div class="search-row search-row--engine">
          <div class="search-input search-input--engine search-input--segmented network-path-search__segmented">
            <div class="network-path-search__field">
              <span class="network-path-search__field-label">源IP</span>
              <ElInput v-model="searchForm.sourceIp" placeholder="支持IP, IP1-IP2, IP/24, 多个用" clearable class="network-path-search__field-input" @keydown.enter="doAnalysis" />
            </div>
            <span class="network-path-search__divider" />
            <div class="network-path-search__field">
              <span class="network-path-search__field-label">目的IP</span>
              <ElInput v-model="searchForm.destIp" placeholder="支持IP, IP1-IP2, IP/24, 多个" clearable class="network-path-search__field-input" @keydown.enter="doAnalysis" />
            </div>
            <span class="network-path-search__divider" />
            <div class="network-path-search__field">
              <span class="network-path-search__field-label">目的端口</span>
              <ElInput v-model="searchForm.port" placeholder="支持端口, 端口1-端口2, 多" clearable class="network-path-search__field-input" @keydown.enter="doAnalysis" />
            </div>
            <span class="network-path-search__divider" />
            <div class="network-path-search__field network-path-search__field--protocol">
              <span class="network-path-search__field-label">协议</span>
              <ElSelect v-model="searchForm.protocol" class="network-path-search__field-select">
                <ElOption label="TCP" value="TCP" />
                <ElOption label="TCP/UDP" value="TCP/UDP" />
                <ElOption label="UDP" value="UDP" />
                <ElOption label="ICMP" value="ICMP" />
              </ElSelect>
            </div>
            <div class="network-path-search__suffix">
              <ElTooltip content="清空条件">
                <span class="network-path-search__reset-btn" role="button" tabindex="0" @click="resetSearch">
                  <ElIcon class="network-path-search__reset-icon"><Close /></ElIcon>
                </span>
              </ElTooltip>
              <ElTooltip content="分析" placement="bottom">
                <ElButton type="primary" size="small" class="search-submit-btn" :icon="Search" :loading="isAnalyzing" aria-label="分析" @click="doAnalysis" />
              </ElTooltip>
            </div>
          </div>
        </div>
      </section>

      <!-- ═══ 板块2：网络拓扑区（可展开/收起） ═══ -->
      <section class="np-section np-section--topology">
        <div class="np-section__header" @click="topologyExpanded = !topologyExpanded">
          <span class="np-section__title">网络拓扑</span>
          <div class="np-section__actions">
            <span class="np-section__collapse-icon">
              <ElIcon><component :is="topologyExpanded ? ArrowDown : ArrowRight" /></ElIcon>
            </span>
          </div>
        </div>
        <div v-show="topologyExpanded" class="np-section__body np-section__body--topology">
          <div class="np-topology-left">
            <NetworkTopologyCanvas
              :devices="canvasDevices"
              :auto-connections="canvasAutoConnections"
              :security-zone-nodes="canvasSecurityZoneNodes"
              :lit-device-ids="analysisResult?.litDevices.map(d => d.deviceId) ?? []"
              :selected-device-id="selectedDeviceId"
              :show-legend="true"
              :show-toolbar="true"
              :updated-at="topologyUpdatedAt"
              :topology-select-options="TOPOLOGY_VIEW_OPTIONS"
              :topology-select-value="topologyViewKey"
              :interactive="true"
              @update:topology-select-value="onTopologyViewChange"
              @select-device="onTopologyDeviceSelect"
            />
          </div>
          <div class="np-topology-right">
            <div class="np-section__sub-title">设备规则匹配详情</div>
            <AdjustTargetDeviceDetailPanel :detail="selectedDeviceDetail" />
          </div>
        </div>
      </section>

      <!-- ═══ 板块3：路径详情（内联展示） ═══ -->
      <section class="np-section np-section--path">
        <div class="np-section__header" @click="pathDetailExpanded = !pathDetailExpanded">
          <span class="np-section__title">路径详情</span>
          <div class="np-section__actions">
            <span class="np-section__collapse-icon">
              <ElIcon><component :is="pathDetailExpanded ? ArrowDown : ArrowRight" /></ElIcon>
            </span>
          </div>
        </div>
        <div v-show="pathDetailExpanded" class="np-section__body np-section__body--path">
          <template v-if="analysisResult?.analyzed">
            <!-- 会话信息 -->
            <div class="np-path-session">
              <span class="np-path-session__label">当前会话：</span>
              <span class="np-path-session__value">
                {{ analysisResult.session.sourceIp }}:{{ analysisResult.session.sourcePort }}
                → {{ analysisResult.session.destIp }}:{{ analysisResult.session.destPort }}
                （{{ analysisResult.session.protocol }}）
              </span>
              <ElButton circle size="small" @click="openSessionEditor">
                <ElIcon><Edit /></ElIcon>
              </ElButton>
            </div>

            <!-- 起点/终点选择 -->
            <div v-if="startDeviceOptions.length > 1 || endDeviceOptions.length > 1" class="np-path-device-select">
              <div v-if="startDeviceOptions.length > 1">
                <span>起点设备：</span>
                <ElSelect :model-value="selectedStartDeviceId" size="small" style="width:200px" @change="switchStartDevice">
                  <ElOption v-for="d in startDeviceOptions" :key="d.deviceId" :label="`${d.deviceName} (${d.deviceIp})`" :value="d.deviceId" />
                </ElSelect>
              </div>
              <div v-if="endDeviceOptions.length > 1">
                <span>终点设备：</span>
                <ElSelect :model-value="selectedEndDeviceId" size="small" style="width:200px" @change="switchEndDevice">
                  <ElOption v-for="d in endDeviceOptions" :key="d.deviceId" :label="`${d.deviceName} (${d.deviceIp})`" :value="d.deviceId" />
                </ElSelect>
              </div>
            </div>

            <!-- 路径卡片列表（内联） -->
            <div class="np-path-list">
              <div v-for="{ path, data: pathData } in enrichedPaths.slice(0, 5)" :key="path.id"
                class="np-path-card" :class="{ 'is-selected': selectedPathId === path.id }"
                @click="selectPath(path.id)">
                <div class="np-path-card__header">
                  <span>
                    路径 #{{ availablePaths.indexOf(path) + 1 }}
                    <ElTag v-if="path.isLongestPrefix" size="small" type="primary">最长前缀路由</ElTag>
                  </span>
                  <span class="np-path-card__hops">{{ path.hopCount }} 跳</span>
                </div>
                <div class="np-path-card__flow">
                  <template v-for="(displayNode, dnIdx) in pathData.nodes" :key="displayNode.id">
                    <!-- 连接线（除第一个节点外） -->
                    <div v-if="dnIdx > 0" class="np-path-flow__connector">
                      <ElTooltip
                        placement="top"
                        :content="pathData.connectors[dnIdx - 1]?.label || ''"
                        :show-after="300"
                      >
                        <div class="np-path-flow__line-wrap">
                          <svg class="np-path-flow__line-svg" viewBox="0 0 40 20" preserveAspectRatio="none">
                            <line x1="0" y1="10" x2="38" y2="10" stroke="#94a3b8" stroke-width="1.5" />
                            <polygon points="38,10 33,7 33,13" fill="#94a3b8" />
                          </svg>
                        </div>
                      </ElTooltip>
                      <ElTag
                        v-if="pathData.connectors[dnIdx - 1]?.natLabel"
                        size="small"
                        type="warning"
                        class="np-path-flow__nat-tag"
                      >
                        {{ pathData.connectors[dnIdx - 1]?.natLabel?.type }}
                      </ElTag>
                    </div>

                    <!-- 源/目的节点 -->
                    <div v-if="displayNode.type === 'source'" class="np-path-flow__node np-path-flow__node--source-dest">
                      <div class="np-path-flow__node-status">
                        <ElIcon :size="10" color="var(--el-color-primary)">
                          <CircleCheckFilled />
                        </ElIcon>
                      </div>
                      <div class="np-path-flow__node-icon np-path-flow__node-icon--endpoint">
                        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
                          <circle cx="12" cy="12" r="10" />
                          <circle cx="12" cy="12" r="4" fill="currentColor" />
                        </svg>
                      </div>
                      <div class="np-path-flow__node-label">
                        <span class="np-path-flow__node-name">源</span>
                        <span class="np-path-flow__node-ip">{{ displayNode.name }}</span>
                      </div>
                    </div>

                    <div v-else-if="displayNode.type === 'destination'" class="np-path-flow__node np-path-flow__node--source-dest">
                      <div class="np-path-flow__node-status">
                        <ElIcon :size="10" color="var(--el-color-primary)">
                          <CircleCheckFilled />
                        </ElIcon>
                      </div>
                      <div class="np-path-flow__node-icon np-path-flow__node-icon--endpoint">
                        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
                          <rect x="4" y="4" width="16" height="16" rx="3" />
                          <circle cx="12" cy="12" r="4" fill="currentColor" />
                        </svg>
                      </div>
                      <div class="np-path-flow__node-label">
                        <span class="np-path-flow__node-name">目的</span>
                        <span class="np-path-flow__node-ip">{{ displayNode.name }}</span>
                      </div>
                    </div>

                    <!-- 子网节点 -->
                    <div v-else-if="displayNode.type === 'subnet'" class="np-path-flow__node np-path-flow__node--subnet">
                      <div class="np-path-flow__node-status" />
                      <div class="np-path-flow__node-icon np-path-flow__node-icon--subnet">
                        <svg viewBox="0 0 24 24" width="24" height="24" fill="none">
                          <rect x="3" y="3" width="18" height="18" rx="4" stroke="#1d4ed8" stroke-width="1.5" />
                          <circle cx="12" cy="12" r="3" fill="#1d4ed8" />
                          <line x1="12" y1="3" x2="12" y2="21" stroke="#1d4ed8" stroke-width="0.8" stroke-dasharray="2 2" />
                          <line x1="3" y1="12" x2="21" y2="12" stroke="#1d4ed8" stroke-width="0.8" stroke-dasharray="2 2" />
                        </svg>
                      </div>
                      <div class="np-path-flow__node-label">
                        <span class="np-path-flow__node-name">{{ displayNode.name }}</span>
                      </div>
                    </div>

                    <!-- 设备节点 -->
                    <div v-else class="np-path-flow__node np-path-flow__node--device"
                      :class="{ 'is-warning': !(displayNode.routeOk && displayNode.policyOk) }">
                      <!-- 路由/策略状态 (设备icon上方) -->
                      <div class="np-path-flow__node-status">
                        <ElTooltip :content="`路由${displayNode.routeOk ? '通' : '不通'}`" placement="top">
                          <ElIcon :size="10" :color="displayNode.routeOk ? 'var(--el-color-success)' : 'var(--el-color-danger)'">
                            <component :is="displayNode.routeOk ? CircleCheckFilled : CircleCloseFilled" />
                          </ElIcon>
                        </ElTooltip>
                        <ElTooltip :content="`策略${displayNode.policyOk ? '通' : '不通'}`" placement="top">
                          <ElIcon :size="10" :color="displayNode.policyOk ? 'var(--el-color-success)' : 'var(--el-color-danger)'">
                            <component :is="displayNode.policyOk ? Select : CloseBold" />
                          </ElIcon>
                        </ElTooltip>
                        <ElTag v-if="displayNode.natLabel" size="small" type="warning" class="np-path-flow__nat-tag">
                          {{ displayNode.natLabel.type }}
                        </ElTag>
                      </div>
                      <!-- 设备icon -->
                      <div class="np-path-flow__node-icon np-path-flow__node-icon--device">
                        <img
                          :src="deviceIconPath(displayNode.kind)"
                          :alt="displayNode.kind"
                          class="np-path-flow__device-img"
                        />
                      </div>
                      <!-- 设备名称 -->
                      <div class="np-path-flow__node-label">
                        <span class="np-path-flow__node-name">{{ displayNode.name }}</span>
                        <span v-if="displayNode.ip" class="np-path-flow__node-ip">{{ displayNode.ip }}</span>
                      </div>
                    </div>
                  </template>
                </div>
                <div class="np-path-card__footer">
                  <span v-if="path.forwardEqualsReturn">去向和回向路径相同</span>
                  <span v-else>{{ path.direction === 'forward' ? '去向路径' : '回向路径' }}</span>
                </div>
              </div>
            </div>
          </template>
          <div v-else class="np-section__empty">暂无路径数据</div>
        </div>
      </section>

      <!-- ═══ 板块4：开通策略设备（始终显示标题+添加按钮） ═══ -->
      <section class="np-section np-section--devices">
        <div class="np-section__header np-section__header--devices">
          <span class="np-section__title">开通策略设备</span>
          <ElIcon class="np-devices-add-btn" :size="16" @click="openAddDevicePicker">
            <Plus />
          </ElIcon>
        </div>
        <div v-if="openPolicyDevices.length > 0" class="np-section__body np-device-grid">
          <AdjustTargetDeviceCard
            v-for="card in openPolicyDevices" :key="card.id"
            :card="card" :selected="card.id === selectedDeviceId"
            @select="selectedDeviceId = card.id"
            @remove="removeDeviceCard"
          />
        </div>
        <div v-else class="np-section__body np-device-empty">
          <span class="np-device-empty__text">暂无设备，点击右侧 + 添加设备</span>
        </div>
      </section>

      <!-- ═══ 空态（仅在有输入条件但未分析时显示） ═══ -->
      <section v-if="!analysisResult && !errorMessage && !isAnalyzing && (searchForm.sourceIp || searchForm.destIp || searchForm.port)" class="np-section np-section--empty">
        <ElIcon :size="48" color="var(--el-text-color-placeholder)"><InfoFilled /></ElIcon>
        <p>请输入检索条件并点击"分析"开始网络路径分析</p>
      </section>

      <!-- ═══ 页面内容结束 ═══ -->
    </PageContent>

    <!-- ═══ 添加设备弹窗 ═══ -->
    <ElDialog v-model="addDeviceDialogVisible" title="选择设备" width="560px" append-to-body>
      <div style="margin-bottom:12px">
        <ElInput v-model="addDeviceKeyword" placeholder="搜索设备名称或IP" clearable />
      </div>
      <ElTable :data="candidateDevices" style="width:100%" max-height="360" @selection-change="(rows: any[]) => addDeviceSelectedIds = rows.map((r: any) => r.id)">
        <ElTableColumn type="selection" width="50" />
        <ElTableColumn prop="name" label="设备名称" min-width="160" />
        <ElTableColumn prop="ip" label="IP" min-width="140" />
        <ElTableColumn prop="kind" label="类型" min-width="100">
          <template #default="{ row }">
            {{ row.kind === 'firewall' ? '防火墙' : row.kind === 'router' ? '路由器' : '负载均衡' }}
          </template>
        </ElTableColumn>
      </ElTable>
      <template #footer>
        <ElButton @click="addDeviceDialogVisible = false">取消</ElButton>
        <ElButton type="primary" :disabled="addDeviceSelectedIds.length === 0" @click="confirmAddDevices">
          确定 ({{ addDeviceSelectedIds.length }})
        </ElButton>
      </template>
    </ElDialog>

    <!-- ═══ 开通设备抽屉 ═══ -->
    <ElDrawer v-model="openDevicesDrawerVisible" title="开通策略设备" size="40%" direction="btt">
      <div v-if="openPolicyDevices.length > 0" class="np-drawer-devices">
        <AdjustTargetDeviceCard
          v-for="card in openPolicyDevices" :key="card.id"
          :card="card" :selected="card.id === selectedDeviceId"
          @select="selectedDeviceId = card.id"
        />
      </div>
      <div v-else class="np-drawer-empty">暂无开通策略设备</div>
    </ElDrawer>

    <!-- ═══ 会话编辑弹窗 ═══ -->
    <ElDialog v-model="sessionDialogVisible" title="编辑会话" width="520px">
      <ElForm label-width="100px">
        <ElFormItem label="生成方式">
          <ElRadioGroup v-model="sessionEditMode">
            <ElRadio value="max-ip">按最大IP</ElRadio>
            <ElRadio value="min-ip">按最小IP</ElRadio>
            <ElRadio value="custom">自定义</ElRadio>
          </ElRadioGroup>
        </ElFormItem>
        <template v-if="sessionEditMode === 'custom'">
          <ElFormItem label="源IP"><ElInput v-model="sessionForm.sourceIp" /></ElFormItem>
          <ElFormItem label="源端口"><ElInput v-model.number="sessionForm.sourcePort" type="number" /></ElFormItem>
          <ElFormItem label="目的IP"><ElInput v-model="sessionForm.destIp" /></ElFormItem>
          <ElFormItem label="目的端口"><ElInput v-model.number="sessionForm.destPort" type="number" /></ElFormItem>
        </template>
        <template v-else>
          <ElFormItem label="源IP"><ElInput :model-value="sessionForm.sourceIp" disabled /></ElFormItem>
          <ElFormItem label="源端口"><ElInput :model-value="sessionForm.sourcePort" disabled /></ElFormItem>
          <ElFormItem label="目的IP"><ElInput :model-value="sessionForm.destIp" disabled /></ElFormItem>
          <ElFormItem label="目的端口"><ElInput :model-value="sessionForm.destPort" disabled /></ElFormItem>
        </template>
      </ElForm>
      <template #footer>
        <ElButton @click="sessionDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmSessionEdit">确定</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
/* ═══════════════════════════════════════════
   网络路径页面 — 四板块布局
   ═══════════════════════════════════════════ */

.network-path-page {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
}

.network-path-page__content {
  display: block;
  padding: 0;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  background: var(--el-bg-color-page);
}

.network-path-page__content > :first-child {
  margin-top: 12px;
}

.network-path-page__content > :last-child {
  margin-bottom: 12px;
}

/* ── 通用板块样式 ── */

.np-section {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
  flex-shrink: 0;
  margin-left: 12px;
  margin-right: 12px;
  margin-bottom: 8px;
}

.np-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s;
}

.np-section__header:hover {
  background-color: var(--el-fill-color-light);
}

.np-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.np-section__sub-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}

.np-section__actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.np-section__collapse-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.np-section__body {
  padding: 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.np-section__empty {
  padding: 24px;
  text-align: center;
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}

/* ── 路径详情区 ── */

.np-section__body--path {
  padding: 8px 12px;
}

.np-path-session {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--el-color-info-light-9);
  border-radius: 4px;
  margin-bottom: 8px;
  font-size: 12px;
}

.np-path-session__label {
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.np-path-session__value {
  font-family: monospace;
  font-weight: 600;
  color: var(--el-color-primary);
  flex: 1;
}

.np-path-device-select {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  align-items: center;
}

/* ── 开通策略设备网格 ── */

.np-section--devices {
  flex-shrink: 0;
}

.np-section__header--devices {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  cursor: default;
}

.np-devices-add-btn {
  color: var(--el-color-primary);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.2s;
}

.np-devices-add-btn:hover {
  color: var(--el-color-primary-light-3);
}

.np-device-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 10px;
}

.np-device-grid > * {
  flex: 0 0 calc(25% - 4px);
  min-width: 0;
  box-sizing: border-box;
}

.np-device-empty {
  padding: 24px;
  text-align: center;
}

.np-device-empty__text {
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

/* ── 板块1：检索区（固定不滚动） ── */

.np-section--search {
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  position: sticky;
  top: 0;
  z-index: 10;
  margin-left: 12px;
  margin-right: 12px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.np-section--search:first-child {
  margin-top: 12px;
}

.np-section--search .search-input--segmented {
  display: flex !important;
  align-items: center;
  gap: 0;
  padding: 0 4px 0 8px;
  min-height: 36px;
  background: var(--el-bg-color);
  border-radius: 6px;
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  transition: box-shadow 0.2s;
}

.np-section--search .search-input--segmented:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

/* ── 板块2：网络拓扑区（固定高度） ── */

.np-section--topology {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
}

.np-section__body--topology {
  display: flex;
  gap: 0;
  height: 500px;
  flex-shrink: 0;
}

.np-topology-left {
  flex: 1;
  min-width: 360px;
  overflow: hidden;
  padding: 10px;
  display: flex;
  flex-direction: column;
}

.np-topology-left :deep(.network-topology-canvas) {
  flex: 1;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
}

.np-topology-right {
  flex: 0 0 320px;
  min-width: 260px;
  max-width: 360px;
  border-left: 1px solid var(--el-border-color-lighter);
  padding: 10px 12px;
}

/* ── 板块3：路径详情区 ── */

.np-section--path {
  flex-shrink: 0;
}

.np-section__body--path {
  padding: 8px 12px;
}

.np-path-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.np-path-preview__session {
  font-family: monospace;
  color: var(--el-color-primary);
  font-weight: 500;
}

.np-path-preview__count {
  color: var(--el-text-color-secondary);
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ── 空态 ── */

.np-section--empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 48px;
  color: var(--el-text-color-placeholder);
  font-size: 14px;
  flex: 1;
}

/* ═══════════════════════════════════════════
   检索栏子元素
   ═══════════════════════════════════════════ */

.network-path-search__field {
  display: flex;
  align-items: center;
  gap: 3px;
  flex: 1;
  min-width: 0;
  height: 100%;
}

.network-path-search__field--protocol {
  flex: 0 0 90px;
  min-width: 90px;
}

.network-path-search__field-label {
  font-size: 11px;
  color: #606266;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  user-select: none;
}

.network-path-search__field-input {
  flex: 1;
  min-width: 50px;
}

.network-path-search__field-input :deep(.el-input__wrapper) {
  background: transparent !important;
  box-shadow: none !important;
  border: none !important;
  padding: 0 2px;
  height: 28px;
}

.network-path-search__field-input :deep(.el-input__inner) {
  background: transparent;
  font-size: 11px;
  height: 26px;
  padding: 0;
}

.network-path-search__field-input :deep(.el-input__inner::placeholder) {
  color: #bfc6d4;
  font-size: 11px;
}

.network-path-search__field-input :deep(.el-input__clear) {
  font-size: 11px;
  color: #bfc6d4;
}

.network-path-search__field-select {
  flex: 1;
  min-width: 0;
}

.network-path-search__field-select :deep(.el-select__wrapper) {
  background: transparent !important;
  box-shadow: none !important;
  border: none !important;
  padding: 0 2px;
  min-height: 28px;
}

.network-path-search__field-select :deep(.el-select__selected-item) {
  font-size: 11px;
  padding: 0;
}

.network-path-search__field-select :deep(.el-select__caret) {
  font-size: 11px;
  color: #bfc6d4;
}

.network-path-search__divider {
  display: inline-block;
  width: 0;
  height: 20px;
  border-left: 1px solid var(--el-border-color);
  flex-shrink: 0;
  margin: 0 2px;
}

.network-path-search__suffix {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  margin-left: 4px;
  padding-left: 4px;
  height: 100%;
}

.network-path-search__reset-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 4px;
  cursor: pointer;
  color: #94a3b8;
  font-size: 13px;
  transition: color 0.2s, background-color 0.2s;
}

.network-path-search__reset-btn:hover {
  color: #475569;
  background-color: #f1f5f9;
}

.network-path-search__reset-icon {
  font-size: 13px;
}

/* ═══════════════════════════════════════════
   抽屉样式
   ═══════════════════════════════════════════ */

.np-drawer-section {
  margin-bottom: 16px;
}

.np-drawer-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.np-drawer-section__hint {
  font-size: 11px;
  color: var(--el-color-warning);
  font-weight: 400;
}

.np-drawer-session {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: monospace;
  font-size: 13px;
  color: var(--el-color-primary);
  font-weight: 500;
  padding: 8px 12px;
  background: var(--el-color-info-light-9);
  border-radius: 4px;
}

.np-drawer-device-select {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  align-items: center;
}

/* 路径卡片列表 */
.np-path-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.np-path-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.np-path-card:hover {
  border-color: var(--el-color-primary-light-5);
}

.np-path-card.is-selected {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.np-path-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.np-path-card__hops {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-weight: 400;
}

.np-path-card__flow {
  display: flex;
  align-items: stretch;
  gap: 0;
  padding: 8px 4px;
  overflow-x: auto;
  min-height: 108px;
}

/* ── 连接线 ── */

.np-path-flow__connector {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  position: relative;
  padding-top: 18px;
}

.np-path-flow__line-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 24px;
  cursor: pointer;
}

.np-path-flow__line-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.np-path-flow__nat-tag {
  position: absolute;
  bottom: 0;
  font-size: 10px;
  line-height: 1;
  height: auto;
  padding: 1px 4px;
  border: 0;
}

/* ── 通用节点 ── */

.np-path-flow__node {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  gap: 2px;
  position: relative;
  padding: 2px 4px;
  border-radius: 6px;
  min-width: 64px;
  max-width: 100px;
  transition: background-color 0.15s;
}

/* ── 状态icon行（设备icon上方） ── */

.np-path-flow__node-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 16px;
  min-height: 16px;
}

/* ── 节点icon ── */

.np-path-flow__node-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
}

.np-path-flow__node-icon--device {
  width: 32px;
  height: 32px;
}

.np-path-flow__node-icon--subnet {
  width: 28px;
  height: 28px;
  color: #1d4ed8;
}

.np-path-flow__node-icon--endpoint {
  width: 28px;
  height: 28px;
  color: var(--el-color-primary);
}

.np-path-flow__device-img {
  width: 28px;
  height: 28px;
  object-fit: contain;
}

/* ── 节点标签 ── */

.np-path-flow__node-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  text-align: center;
}

.np-path-flow__node-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 90px;
}

.np-path-flow__node-ip {
  font-size: 10px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 90px;
}

/* ── 源/目的节点 ── */

.np-path-flow__node--source-dest {
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 8px;
  padding: 4px 8px;
  min-width: 60px;
}

/* ── 子网节点 ── */

.np-path-flow__node--subnet {
  border-radius: 6px;
  background: #eff6ff;
  padding: 2px 6px;
}

/* ── 设备节点 ── */

.np-path-flow__node--device {
  background: var(--el-fill-color-light);
  padding: 2px 6px;
}

.np-path-flow__node--device.is-warning {
  border-color: var(--el-color-danger-light-5);
  background: var(--el-color-danger-light-9);
}

.np-path-card__footer {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.np-drawer-devices {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.np-drawer-devices > * {
  flex: 0 0 calc(33.33% - 4px);
  min-width: 0;
}

.np-drawer-empty {
  text-align: center;
  padding: 40px;
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}
</style>
