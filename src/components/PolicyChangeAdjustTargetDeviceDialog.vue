<script setup lang="ts">
/**
 * 【调整目标设备】弹窗
 *
 * 在策略开通"新建/查看"弹窗中点击"调整目标设备"按钮调起。
 *
 * 布局：
 * ┌──────────────────────────────────────────────────┐
 * │ 顶部：策略信息回显                                 │
 * ├──────────────────────┬───────────────────────────┤
 * │ 左侧：设备卡片列表    │ 右侧：设备分析详情面板      │
 * │ + 添加设备按钮       │                            │
 * │ + 网络拓扑迷你图     │                            │
 * ├──────────────────────┴───────────────────────────┤
 * │ [确定目标设备]  [取消]                             │
 * └──────────────────────────────────────────────────┘
 */
import { computed, reactive, ref, watch } from 'vue'
import {
  ElButton,
  ElDialog,
  ElIcon,
  ElInput,
  ElMessage,
  ElTable,
  ElTableColumn,
} from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import AdjustTargetDeviceCard from '@/components/AdjustTargetDeviceCard.vue'
import NetworkTopologyCanvas from '@/components/NetworkTopologyCanvas.vue'
import type { CanvasDevice, CanvasConnection, CanvasSecurityZoneNode } from '@/components/NetworkTopologyCanvas.vue'
import AdjustTargetDeviceDetailPanel from '@/components/AdjustTargetDeviceDetailPanel.vue'
import type { FirewallDevice, DeviceGroup } from '@/types/security-policy'
import type {
  AdjustTargetDeviceCard as DeviceCard,
  AdjustTargetDeviceSavePayload,
  AdjustTargetPolicyInfo,
  AdjustTopologyNode,
  AdjustTopologyConnection,
  DeviceAnalysisDetail,
  ZoneDefinition,
} from '@/types/policy-change-adjust-target-device'
import { getLitDeviceCards, type TopologyDeviceInput } from '@/utils/device-lighting-analysis'
import { analyzeDevice, type SimulatedPolicy, type DeviceAnalysisInput } from '@/utils/policy-route-analysis'

// ── Props ──

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    /** 当前开通策略信息（顶部回显） */
    policyInfo: AdjustTargetPolicyInfo
    /** 拓扑设备输入（含路由、区域等） */
    topologyDevices?: TopologyDeviceInput[]
    /** 拓扑节点（迷你图用） */
    topologyNodes?: AdjustTopologyNode[]
    /** 拓扑连线 */
    topologyConnections?: AdjustTopologyConnection[]
    /** 拓扑组列表（供切换） */
    topologyGroups?: Array<{ id: string; name: string }>
    /** 区域定义 */
    zones?: ZoneDefinition[]
    /** 全量相关策略 */
    allPolicies?: SimulatedPolicy[]
    /** 已有的设备卡片（编辑回显） */
    initialDeviceCards?: DeviceCard[]
    /** 全局设备树数据 */
    deviceTreeGroups?: DeviceGroup[]
    /** 设备分析结果（已有分析缓存） */
    initialAnalysisMap?: Record<string, DeviceAnalysisDetail>
  }>(),
  {
    topologyDevices: () => [],
    topologyNodes: () => [],
    topologyConnections: () => [],
    topologyGroups: () => [],
    zones: () => [],
    allPolicies: () => [],
    initialDeviceCards: () => [],
    deviceTreeGroups: () => [],
    initialAnalysisMap: () => ({}),
  },
)

// ── Emits ──

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [payload: AdjustTargetDeviceSavePayload]
}>()

// ── Visibility (双向同步) ──

const dialogOpen = ref(props.modelValue)

watch(() => props.modelValue, (v) => {
  dialogOpen.value = v
})

watch(dialogOpen, (v) => {
  if (v !== props.modelValue) {
    emit('update:modelValue', v)
  }
})

// ── 设备卡片状态 ──

const deviceCards = ref<DeviceCard[]>([])
const selectedCardId = ref<string | null>(null)

/** 当前选中卡片 */
const selectedCard = computed(() =>
  deviceCards.value.find((c) => c.id === selectedCardId.value) ?? null,
)

/** 分析结果缓存（设备 ID → 分析详情） */
const analysisCache = ref<Record<string, DeviceAnalysisDetail>>({})

/** 获取当前选中设备的分析详情 */
const currentAnalysisDetail = computed<DeviceAnalysisDetail | null>(() => {
  if (!selectedCardId.value) return null
  const cached = analysisCache.value[selectedCardId.value]
  if (cached) return cached
  // 触发分析
  if (selectedCard.value) {
    const result = runAnalysisForCard(selectedCard.value)
    analysisCache.value[selectedCardId.value] = result
    return result
  }
  return null
})

/** 点亮设备 ID 集合 */
const litDeviceIds = computed(() =>
  deviceCards.value.map((c) => c.id),
)

// ── 拓扑图切换 ──

type TopologyViewKey = 'core-link' | 'office-egress'

const TOPOLOGY_VIEW_OPTIONS: Array<{ label: string; value: TopologyViewKey }> = [
  { label: '核心链路拓扑', value: 'core-link' },
  { label: '办公出口拓扑', value: 'office-egress' },
]

const topologyViewKey = ref<TopologyViewKey>('core-link')
const topologyUpdatedAt = ref('2026-05-27 14:30:00')

function onTopologyViewChange(key: string) {
  topologyViewKey.value = key as TopologyViewKey
}

// ── 拓扑画布数据（根据当前视图切换） ──

/** 办公出口拓扑 — 节点（百分比坐标 0-100） */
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

/** 当前视图的节点 */
const viewNodes = computed(() =>
  topologyViewKey.value === 'office-egress' ? OFFICE_TOPOLOGY_NODES : props.topologyNodes,
)

/** 当前视图的连线 */
const viewConnections = computed(() =>
  topologyViewKey.value === 'office-egress' ? OFFICE_TOPOLOGY_CONNECTIONS : props.topologyConnections,
)

/** 拖拽位移覆盖（设备ID → 偏移量px） */
const deviceDragOffsets = reactive<Record<string, { dx: number; dy: number }>>({})

/** 将 mock 拓扑节点转为画布设备（支持拖拽位移） */
const canvasDevices = computed<CanvasDevice[]>(() =>
  viewNodes.value
    .filter((n) => n.kind !== 'subnet')
    .map((n) => {
      const off = deviceDragOffsets[n.id] ?? { dx: 0, dy: 0 }
      return {
        id: n.id,
        name: n.name,
        kind: n.kind as 'firewall' | 'router' | 'load-balancer',
        ip: n.ip,
        x: n.x + off.dx,
        y: n.y + off.dy,
      }
    }),
)

/** 将 mock 拓扑连线转为画布连线 */
const canvasAutoConnections = computed<CanvasConnection[]>(() => {
  const nodePos = new Map<string, { x: number; y: number }>()
  // 设备节点（已含坐标转换 + 拖拽偏移）
  for (const d of canvasDevices.value) {
    nodePos.set(d.id, { x: d.x, y: d.y })
  }
  // 子网节点（已含坐标转换）
  for (const s of canvasSecurityZoneNodes.value) {
    nodePos.set(s.id, { x: s.x, y: s.y })
  }
  return viewConnections.value.map((conn) => {
    const src = nodePos.get(conn.sourceId)
    const tgt = nodePos.get(conn.targetId)
    if (!src || !tgt) return null
    return {
      id: conn.id,
      path: `M ${src.x} ${src.y} L ${tgt.x} ${tgt.y}`,
      direct: conn.style === 'straight',
      highlighted: litDeviceIds.value.includes(conn.sourceId) && litDeviceIds.value.includes(conn.targetId),
    }
  }).filter(Boolean) as CanvasConnection[]
})

/** 将 mock 子网节点转为安全域节点 */
const canvasSecurityZoneNodes = computed<CanvasSecurityZoneNode[]>(() =>
  viewNodes.value
    .filter((n) => n.kind === 'subnet')
    .map((n) => ({
      id: n.id,
      name: n.name,
      address: n.ip || n.name,
      x: n.x,
      y: n.y,
      assetType: 'subnet' as const,
      highlighted: n.lit,
    })),
)

// ── 设备选择弹窗 ──

const addDevicePickerVisible = ref(false)
const addDeviceSelectedIds = ref<string[]>([])
const addDeviceSearchKeyword = ref('')
let addDeviceAllFirewalls: FirewallDevice[] = []

/** 从 DeviceGroup[] 中提取所有防火墙设备 */
function extractAllDevices(groups: DeviceGroup[]): FirewallDevice[] {
  const devices: FirewallDevice[] = []
  for (const g of groups) {
    for (const d of g.children) {
      devices.push(d)
    }
  }
  return devices
}

/** 搜索过滤后的设备列表 */
const filteredPickerDevices = computed(() => {
  const kw = addDeviceSearchKeyword.value.trim().toLowerCase()
  if (!kw) return addDeviceAllFirewalls
  return addDeviceAllFirewalls.filter(
    (d) =>
      d.name.toLowerCase().includes(kw) || (d.ip ?? '').toLowerCase().includes(kw),
  )
})

function openAddDevicePicker() {
  addDeviceAllFirewalls = extractAllDevices(props.deviceTreeGroups)
  addDeviceSelectedIds.value = []
  addDeviceSearchKeyword.value = ''
  addDevicePickerVisible.value = true
}

function onPickerSelectionChange(rows: FirewallDevice[]) {
  addDeviceSelectedIds.value = rows.map((r) => r.id)
}

function confirmAddDevicePicker() {
  const selectedDevices = addDeviceAllFirewalls.filter((d) =>
    addDeviceSelectedIds.value.includes(d.id),
  )

  for (const dev of selectedDevices) {
    // 去重
    if (deviceCards.value.some((c) => c.id === dev.id)) continue

    // 在拓扑设备中查找更多信息
    const topoDev = props.topologyDevices.find((t) => t.id === dev.id)

    const card: DeviceCard = {
      id: dev.id,
      deviceName: dev.name,
      deviceIp: dev.ip ?? '',
      needOpen: true, // 默认需要开通，后续分析更新
      fromTopology: false,
      kind: topoDev?.kind ?? 'firewall',
    }
    deviceCards.value.push(card)
  }

  addDevicePickerVisible.value = false
  if (selectedDevices.length > 0) {
    ElMessage.success(`已添加 ${selectedDevices.length} 台设备`)
  }
}

// ── 卡片操作 ──

function onSelectCard(card: DeviceCard) {
  selectedCardId.value = card.id
}

function onRemoveCard(cardId: string) {
  deviceCards.value = deviceCards.value.filter((c) => c.id !== cardId)
  if (selectedCardId.value === cardId) {
    selectedCardId.value = deviceCards.value[0]?.id ?? null
  }
}

// ── 分析逻辑 ──

function runAnalysisForCard(card: DeviceCard): DeviceAnalysisDetail {
  const topoDev = props.topologyDevices.find((t) => t.id === card.id)
  if (!topoDev) {
    return createEmptyAnalysis(card)
  }

  const input: DeviceAnalysisInput = {
    deviceId: card.id,
    deviceName: card.deviceName,
    deviceIp: card.deviceIp,
    routes: topoDev.routes,
    zones: props.zones,
    allPolicies: props.allPolicies,
    natInfo: topoDev.natInfo ?? null,
  }

  const result = analyzeDevice(input, props.policyInfo)

  // 同步 needOpen 状态到卡片
  const cardRef = deviceCards.value.find((c) => c.id === card.id)
  if (cardRef) {
    cardRef.needOpen = result.needOpen
  }

  return result
}

function createEmptyAnalysis(card: DeviceCard): DeviceAnalysisDetail {
  return {
    deviceId: card.id,
    deviceName: card.deviceName,
    deviceIp: card.deviceIp,
    needOpen: true,
    policySummary: `${props.policyInfo.name || '—'}: ${props.policyInfo.srcIp} → ${props.policyInfo.dstIp}：${props.policyInfo.service}`,
    natInfo: null,
    matchedPolicies: [],
    forwardRoute: null,
    returnRoute: null,
    conclusion: {
      needOpenPolicy: true,
      policyConclusionText: '该设备缺少路由数据，无法完成策略分析，默认需要开通',
      pathOk: false,
      pathConclusionText: '无路由数据，路径不可达',
      suggestion: '请补充设备路由信息后重新分析',
    },
  }
}

function refreshAllAnalysis() {
  analysisCache.value = {}
  for (const card of deviceCards.value) {
    analysisCache.value[card.id] = runAnalysisForCard(card)
  }
}

// ── 确定 / 取消 ──

function onConfirm() {
  if (deviceCards.value.length === 0) {
    ElMessage.warning('请至少选择一个目标设备')
    return
  }

  emit('confirm', {
    deviceCards: [...deviceCards.value],
    policyId: props.policyInfo.name || '',
  })
  dialogOpen.value = false
}

function onCancel() {
  dialogOpen.value = false
}

// ── 初始化 ──

function initDeviceCards() {
  if (props.initialDeviceCards.length > 0) {
    deviceCards.value = [...props.initialDeviceCards]
    selectedCardId.value = deviceCards.value[0]?.id ?? null
    refreshAllAnalysis()
    return
  }

  const usedSrc = props.policyInfo.srcIp || DEMO_SRC_IP
  const usedDst = props.policyInfo.dstIp || DEMO_DST_IP
  const litCards = getLitDeviceCards(usedSrc, usedDst, props.topologyDevices)

  if (litCards.length === 0 && props.topologyDevices.length > 0) {
    analysisCache.value = {}
    deviceCards.value = buildDemoDeviceCards()
    selectedCardId.value = deviceCards.value[0]?.id ?? null
    for (const c of deviceCards.value) {
      analysisCache.value[c.id] = buildDemoAnalysisDetail(c)
    }
    return
  }

  deviceCards.value = litCards
  selectedCardId.value = litCards[0]?.id ?? null
  analysisCache.value = { ...props.initialAnalysisMap }
  refreshAllAnalysis()
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      initDeviceCards()
    }
  },
)

// ── 拓扑事件 ──

// ── 设备拖拽 ──

function onDeviceDragStart(payload: { event: MouseEvent; deviceId: string }) {
  const rect = (payload.event.target as HTMLElement)
    .closest('.network-topology-canvas__surface')
    ?.getBoundingClientRect()
  if (!rect) return

  const startX = payload.event.clientX
  const startY = payload.event.clientY
  const off = deviceDragOffsets[payload.deviceId] ?? { dx: 0, dy: 0 }
  const baseDx = off.dx
  const baseDy = off.dy

  const onMove = (e: MouseEvent) => {
    deviceDragOffsets[payload.deviceId] = {
      dx: baseDx + (e.clientX - startX) / rect.width * 100,
      dy: baseDy + (e.clientY - startY) / rect.height * 100,
    }
  }

  const onUp = () => {
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

// ── 策略信息显示文本 ──

const policyDisplayText = computed(() => {
  const p = props.policyInfo
  return `名称：${p.name || '—'}：${p.srcIp || 'any'} → ${p.dstIp || 'any'}：${p.service || 'any'}`
})

// ── 演示数据 ──

const DEMO_SRC_IP = '192.168.15.10'
const DEMO_DST_IP = '10.10.10.100'

function buildDemoDeviceCards(): DeviceCard[] {
  return props.topologyDevices.map((d, idx) => ({
    id: d.id, deviceName: d.name, deviceIp: d.ip, kind: d.kind,
    fromTopology: true,
    needOpen: idx % 3 !== 1,
  }))
}

function buildDemoAnalysisDetail(card: DeviceCard): DeviceAnalysisDetail {
  const isNeed = card.needOpen
  const isEdge = card.id === 'fw-edge-1'
  const isCore = card.id === 'fw-core-1'
  const summary = `${DEMO_SRC_IP} → ${DEMO_DST_IP}：TCP_80`
  return {
    deviceId: card.id, deviceName: card.deviceName, deviceIp: card.deviceIp,
    needOpen: isNeed, policySummary: summary,
    natInfo: isEdge ? { natType: 'SNAT', beforeNatIp: '192.168.3.10', afterNatIp: '1.1.1.1', natDeviceId: 'fw-edge-1', natDeviceName: 'FW-Edge-01' } : null,
    matchedPolicies: isNeed ? [
      { id: 'pd1', name: isCore ? 'deny-core-ssh' : 'deny-biz', priority: 5, action: 'deny', srcZone: isCore ? 'trust' : '核心业务区', dstZone: isCore ? 'untrust' : 'DMZ', srcIp: DEMO_SRC_IP, dstIp: DEMO_DST_IP, service: 'TCP_80', matchType: 'deny', matchDetail: `命中拒绝策略「${isCore ? 'deny-core-ssh' : 'deny-biz'}」（优先级 5），需要开通允许策略` },
    ] : [
      { id: 'pa1', name: 'allow-trust-web', priority: 10, action: 'allow', srcZone: 'trust', dstZone: 'untrust', srcIp: '192.168.15.0/24', dstIp: '10.10.10.0/24', service: 'TCP_80', matchType: 'allow_contain', matchDetail: '命中允许策略「allow-trust-web」（优先级 10），完全包含开通策略，无需额外开通' },
    ],
    forwardRoute: { deviceName: card.deviceName, direction: 'forward', interfaceName: isEdge ? 'GE0/1/1' : isCore ? 'GE0/0/2' : 'Eth1/0/3', targetSegment: isEdge ? '10.10.10.0/24' : isCore ? '172.16.10.0/24' : '172.16.20.0/24', nextHop: isEdge ? '172.16.21.1' : isCore ? '192.168.20.8' : '10.10.10.2', matched: isNeed, matchDetail: '' },
    returnRoute: { deviceName: card.deviceName, direction: 'return', interfaceName: isEdge ? 'GE0/1/2' : isCore ? 'GE0/0/1' : 'Eth1/0/1', targetSegment: isEdge ? '172.16.21.0/24' : isCore ? '192.168.15.0/24' : '172.16.10.0/24', nextHop: isEdge ? '192.168.30.2' : isCore ? '172.16.10.1' : '192.168.15.10', matched: true, matchDetail: '' },
    conclusion: { needOpenPolicy: isNeed, policyConclusionText: isNeed ? '需要开通策略' : '无需开通', pathOk: isNeed, pathConclusionText: isNeed ? '路径可达' : '去向路由不通', suggestion: isNeed ? '需要开通策略；路径可达' : '无需开通；去向路由不通，需开通路由' },
  }
}
</script>

<template>
  <ElDialog
    v-model="dialogOpen"
    title="调整目标设备"
    fullscreen
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    append-to-body
    class="adjust-target-device-dialog"
  >
    <!-- 顶部：策略信息回显 -->
    <div class="atd-top-bar">
      <span class="atd-top-bar__text">{{ policyDisplayText }}</span>
    </div>

    <!-- 主体：左侧（设备卡片 + 拓扑）+ 右侧（分析面板） -->
    <div class="atd-body">
      <!-- 左侧面板 -->
      <div class="atd-left" :class="{ 'atd-left--no-cards': deviceCards.length === 0 }">
        <!-- 网络拓扑（上） — 复用网络拓扑页完整渲染 -->
        <div class="atd-left__section">
          <NetworkTopologyCanvas
            :devices="canvasDevices"
            :auto-connections="canvasAutoConnections"
            :security-zone-nodes="canvasSecurityZoneNodes"
            :lit-device-ids="litDeviceIds"
            :show-legend="true"
            :show-toolbar="true"
            :updated-at="topologyUpdatedAt"
            :topology-select-options="TOPOLOGY_VIEW_OPTIONS"
            :topology-select-value="topologyViewKey"
            :interactive="true"
            @device-dragstart="onDeviceDragStart"
            @update:topology-select-value="onTopologyViewChange"
          />
        </div>

        <!-- 开通策略设备（下） — 无设备时仅保留标题栏，拓扑区撑满 -->
        <div
          class="atd-left__section"
          :class="{ 'atd-left__section--collapsed': deviceCards.length === 0 }"
        >
          <div class="atd-left__section-head">
            <span class="atd-left__section-title">开通策略设备</span>
            <ElIcon
              class="atd-left__add-icon"
              :size="16"
              @click="openAddDevicePicker"
            >
              <Plus />
            </ElIcon>
          </div>

          <div v-if="deviceCards.length > 0" class="atd-left__card-list">
            <AdjustTargetDeviceCard
              v-for="card in deviceCards"
              :key="card.id"
              :card="card"
              :selected="card.id === selectedCardId"
              @select="onSelectCard"
              @remove="onRemoveCard"
            />
          </div>
        </div>
      </div>

      <!-- 右侧面板 -->
      <div class="atd-right">
        <div class="atd-right__head">
          <span class="atd-right__title">开通信息及建议</span>
        </div>
        <AdjustTargetDeviceDetailPanel
          :detail="currentAnalysisDetail"
        />
      </div>
    </div>

    <!-- 底部按钮 -->
    <template #footer>
      <ElButton @click="onCancel">取消</ElButton>
      <ElButton type="primary" @click="onConfirm">确定目标设备</ElButton>
    </template>

    <!-- 添加设备弹窗（内嵌）— 参考 NAT开通选择区域样式 -->
    <ElDialog
      v-model="addDevicePickerVisible"
      title="选择设备"
      width="520px"
      destroy-on-close
      align-center
      class="atd-picker-dialog"
    >
      <ElInput
        v-model="addDeviceSearchKeyword"
        clearable
        placeholder="按名称或 IP 搜索"
        size="small"
        class="atd-picker-dialog__search"
        :prefix-icon="Search"
      />
      <ElTable
        :data="filteredPickerDevices"
        border
        stripe
        size="small"
        max-height="360"
        style="width: 100%"
        @selection-change="onPickerSelectionChange"
      >
        <ElTableColumn type="selection" width="50" align="center" />
        <ElTableColumn prop="name" label="设备名称" min-width="160" />
        <ElTableColumn prop="ip" label="IP 地址" min-width="140" />
      </ElTable>
      <template #footer>
        <ElButton size="small" @click="addDevicePickerVisible = false">取消</ElButton>
        <ElButton
          size="small"
          type="primary"
          :disabled="addDeviceSelectedIds.length === 0"
          @click="confirmAddDevicePicker"
        >
          确定 ({{ addDeviceSelectedIds.length }})
        </ElButton>
      </template>
    </ElDialog>
  </ElDialog>
</template>

<style scoped>
.adjust-target-device-dialog :deep(.el-dialog__body) {
  padding: 8px 24px 16px;
}

/* Top bar */
.atd-top-bar {
  padding: 10px 14px;
  margin-bottom: 12px;
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-5);
  border-radius: 8px;
}

.atd-top-bar__text {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-color-primary-dark-2);
  font-family: 'SF Mono', 'Menlo', monospace;
  word-break: break-all;
}

/* Body */
.atd-body {
  display: flex;
  gap: 16px;
  height: calc(100vh - 200px);
  min-height: 500px;
}

/* Left panel — 主要展示区 */
.atd-left {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 360px;
  overflow: hidden;
}

.atd-left__section {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.atd-left__section:first-child {
  /* 网络拓扑 — 占主要高度，弹性撑满 */
  flex: 1 1 auto;
  min-height: 400px;
}

.atd-left__section:last-child {
  /* 开通策略设备 — 仅占自身内容所需高度 */
  flex: 0 1 auto;
  min-height: 0;
  max-height: 50%;
}

/* 无设备卡片时：卡片区折叠，拓扑撑满 */
.atd-left--no-cards .atd-left__section:first-child {
  flex: 1 1 auto;
}
.atd-left--no-cards .atd-left__section:last-child {
  flex: 0 0 auto;
  min-height: unset;
}

.atd-left__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.atd-left__section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.atd-left__add-icon {
  color: var(--el-color-primary);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.2s;
}

.atd-left__add-icon:hover {
  color: var(--el-color-primary-light-3);
}

.atd-left__card-list {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 5px;
  overflow-y: auto;
  padding-right: 4px;
}

.atd-left__card-list > * {
  flex: 0 0 calc(25% - 4px);
  min-width: 0;
  box-sizing: border-box;
}

.atd-right__head {
  margin-bottom: 8px;
  flex-shrink: 0;
}

.atd-right__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* Right panel — 紧凑分析区 */
.atd-right {
  flex: 0 0 340px;
  min-width: 280px;
  max-width: 380px;
  border-left: 1px solid var(--el-border-color-lighter);
  padding-left: 14px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 设备选择弹窗 — 参考 NAT开通表格选择样式 */
.atd-picker-dialog__search {
  margin-bottom: 10px;
}
</style>
