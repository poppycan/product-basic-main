<script setup lang="ts">
/**
 * 网络拓扑画布 — 共享组件
 *
 * 从 PolicyChangeNetworkTopology.vue 提取核心画布渲染逻辑，
 * 供策略变更-网络拓扑页面 和 调整目标设备弹窗 复用。
 *
 * 支持：
 * - 设备节点（含设备 icon 图片、锚点）
 * - 自定义区域容器
 * - 安全域/子网节点
 * - 自动连线/手动连线/区域连线
 * - 点亮设备高亮
 * - 可选交互模式（拖拽、右键菜单等）
 */
import { computed } from 'vue'
import { InfoFilled, Plus, RefreshRight } from '@element-plus/icons-vue'
import { ElTooltip, ElIcon, ElButton, ElDropdown, ElDropdownMenu, ElDropdownItem, ElSelect, ElOption } from 'element-plus'
import firewallIconUrl from '@/assets/icons/防火墙@2x.png'
import routerIconUrl from '@/assets/icons/路由器.png'
import loadBalancerIconUrl from '@/assets/icons/负载均衡.png'

// ── 类型 ──

type DeviceKind = 'firewall' | 'router' | 'load-balancer'
type DeviceAnchor = 'top' | 'right' | 'bottom' | 'left'

export interface CanvasDevice {
  id: string
  name: string
  kind: DeviceKind
  ip: string
  x: number  // 百分比
  y: number  // 百分比
}

export interface CanvasZone {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
  readonly?: boolean
}

export interface CanvasConnection {
  id: string
  path: string       // SVG path d
  direct?: boolean   // true=实线, false=虚线
  highlighted?: boolean
}

export interface CanvasSecurityZoneNode {
  id: string
  name: string
  address: string
  x: number
  y: number
  assetType?: 'subnet' | 'security-zone'
  highlighted?: boolean
  source?: string
}

export interface CanvasLineLabel {
  id: string
  text: string
  x: number
  y: number
}

// ── Props ──

const props = withDefaults(
  defineProps<{
    /** 设备节点列表 */
    devices?: CanvasDevice[]
    /** 自定义区域列表 */
    zones?: CanvasZone[]
    /** 自动连线 */
    autoConnections?: CanvasConnection[]
    /** 手动连线 */
    manualConnections?: CanvasConnection[]
    /** 区域节点连线 */
    zoneNodeConnections?: CanvasConnection[]
    /** 安全域/子网节点 */
    securityZoneNodes?: CanvasSecurityZoneNode[]
    /** 连线 hover 标签 */
    lineLabels?: CanvasLineLabel[]
    /** 点亮的设备 ID 集合 */
    litDeviceIds?: string[]
    /** 高亮的安全域节点 ID 集合 */
    highlightedZoneNodeIds?: string[]
    /** 是否启用交互（拖拽/右键菜单/锚点连线） */
    interactive?: boolean
    /** 是否显示图例 */
    showLegend?: boolean
    /** 是否显示工具栏 */
    showToolbar?: boolean
    /** 最新更新时间 */
    updatedAt?: string
    /** 可选：选中设备 ID（交互模式） */
    selectedDeviceId?: string | null
    /** 可选：选中区域 ID（交互模式） */
    selectedZoneId?: string | null
    /** 可选：待连线设备 ID（交互模式） */
    pendingLineSourceId?: string | null
    /** 更新频率选项 */
    frequencyOptions?: Array<{ label: string; value: string }>
    /** 当前更新频率值 */
    frequencyModelValue?: string
    /** 拓扑图切换选项（可选） */
    topologySelectOptions?: Array<{ label: string; value: string }>
    /** 当前拓扑图值 */
    topologySelectValue?: string
  }>(),
  {
    devices: () => [],
    zones: () => [],
    autoConnections: () => [],
    manualConnections: () => [],
    zoneNodeConnections: () => [],
    securityZoneNodes: () => [],
    lineLabels: () => [],
    litDeviceIds: () => [],
    highlightedZoneNodeIds: () => [],
    interactive: false,
    showLegend: true,
    showToolbar: false,
    updatedAt: '',
    selectedDeviceId: null,
    selectedZoneId: null,
    pendingLineSourceId: null,
    frequencyOptions: () => [
      { label: '每天更新', value: 'daily' },
      { label: '每小时更新', value: 'hourly' },
      { label: '手动更新', value: 'none' },
    ],
    frequencyModelValue: 'daily',
    topologySelectOptions: undefined,
    topologySelectValue: '',
  },
)

// ── Emits ──

const emit = defineEmits<{
  (e: 'select-device', deviceId: string): void
  (e: 'select-zone', zoneId: string): void
  (e: 'device-dragstart', payload: { event: MouseEvent; deviceId: string }): void
  (e: 'zone-movestart', payload: { event: MouseEvent; zoneId: string }): void
  (e: 'device-contextmenu', payload: { event: MouseEvent; deviceId: string }): void
  (e: 'zone-contextmenu', payload: { event: MouseEvent; zoneId: string }): void
  (e: 'line-contextmenu', payload: { event: MouseEvent; lineId: string }): void
  (e: 'connect-anchor', payload: { deviceId: string; anchor: DeviceAnchor }): void
  (e: 'line-hover', lineId: string | null): void
  (e: 'clear-selection'): void
  (e: 'add-asset', kind: string): void
  (e: 'update-frequency', value: string): void
  (e: 'refresh'): void
  (e: 'update:topologySelectValue', value: string): void
}>()

// ── 常量 ──

const DEVICE_ANCHORS: Array<{ key: DeviceAnchor; className: string }> = [
  { key: 'top', className: 'is-top' },
  { key: 'right', className: 'is-right' },
  { key: 'bottom', className: 'is-bottom' },
  { key: 'left', className: 'is-left' },
]

// ── 辅助函数 ──

function labelForDeviceKind(kind: DeviceKind): string {
  const map: Record<DeviceKind, string> = {
    firewall: '防火墙',
    router: '路由器',
    'load-balancer': '负载均衡',
  }
  return map[kind]
}

function deviceTone(kind: DeviceKind): string {
  const map: Record<DeviceKind, string> = {
    firewall: 'is-firewall',
    router: 'is-router',
    'load-balancer': 'is-load-balancer',
  }
  return map[kind]
}

function deviceIconUrl(kind: DeviceKind): string {
  const map: Record<DeviceKind, string> = {
    firewall: firewallIconUrl,
    router: routerIconUrl,
    'load-balancer': loadBalancerIconUrl,
  }
  return map[kind]
}

// ── 点亮设备 ID 集合（快速查找） ──

const litSet = computed(() => new Set(props.litDeviceIds))

// ── 事件代理 ──

function onSelectDevice(deviceId: string) {
  emit('select-device', deviceId)
}

function onSelectZone(zoneId: string) {
  emit('select-zone', zoneId)
}

function onDeviceDragStart(event: MouseEvent, deviceId: string) {
  if (!props.interactive) return
  emit('device-dragstart', { event, deviceId })
}

function onZoneMoveStart(event: MouseEvent, zoneId: string) {
  if (!props.interactive) return
  emit('zone-movestart', { event, zoneId })
}

function onDeviceContextMenu(event: MouseEvent, deviceId: string) {
  if (!props.interactive) return
  emit('device-contextmenu', { event, deviceId })
}

function onZoneContextMenu(event: MouseEvent, zoneId: string) {
  if (!props.interactive) return
  emit('zone-contextmenu', { event, zoneId })
}

function onLineContextMenu(event: MouseEvent, lineId: string) {
  if (!props.interactive) return
  emit('line-contextmenu', { event, lineId })
}

function onConnectAnchor(deviceId: string, anchor: DeviceAnchor) {
  if (!props.interactive) return
  emit('connect-anchor', { deviceId, anchor })
}

function onLineMouseEnter(lineId: string) {
  emit('line-hover', lineId)
}

function onLineMouseLeave() {
  emit('line-hover', null)
}

function onClearSelection() {
  emit('clear-selection')
}

// ── 工具栏事件 ──

const currentFrequency = computed({
  get: () => props.frequencyModelValue,
  set: (v) => emit('update-frequency', v),
})

function onAddAsset(command: string) {
  emit('add-asset', command)
}

function onRefresh() {
  emit('refresh')
}
</script>

<template>
  <div class="network-topology-canvas">
    <!-- 图例 & 工具栏 — 复刻网络拓扑页完整 meta 栏 -->
    <div v-if="showLegend || showToolbar" class="network-topology-canvas__meta">
      <!-- 左侧：拓扑切换 + 添加 + 更新频率 -->
      <div class="network-topology-canvas__toolbar">
        <!-- 拓扑图切换（可选） -->
        <ElSelect
          v-if="topologySelectOptions?.length"
          :model-value="topologySelectValue"
          style="width: 110px"
          @change="$emit('update:topologySelectValue', $event)"
        >
          <ElOption
            v-for="opt in topologySelectOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>

        <ElDropdown @command="onAddAsset">
          <ElTooltip content="添加设备" placement="bottom">
            <ElButton type="primary" :icon="Plus" />
          </ElTooltip>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="firewall">防火墙</ElDropdownItem>
              <ElDropdownItem command="router">路由器</ElDropdownItem>
              <ElDropdownItem command="load-balancer">负载均衡</ElDropdownItem>
              <ElDropdownItem command="security-zone">自定义区域</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>

        <div class="network-topology-toolbar__select">
          <ElSelect v-model="currentFrequency" style="width: 108px">
            <ElOption
              v-for="item in frequencyOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </ElSelect>
        </div>
      </div>

      <!-- 中间：图例 -->
      <div v-if="showLegend" class="network-topology-canvas__legend">
        <span class="legend-item">
          <i class="legend-line legend-line--solid" />
          直线
        </span>
        <span class="legend-item">
          <i class="legend-node legend-node--security-zone" />
          安全域
        </span>
        <span class="legend-item">
          <i class="legend-node legend-node--subnet" />
          子网
        </span>
        <ElTooltip placement="bottom" content="以设备接口路由的目标网段作为子网来源，相同目标网段合并为一个子网节点。安全域需关联到自定义区域才会在拓扑图中显示。">
          <ElIcon class="network-topology-canvas__info"><InfoFilled /></ElIcon>
        </ElTooltip>
      </div>

      <!-- 右侧：更新时间 + 刷新按钮紧挨其后 -->
      <div v-if="showToolbar && updatedAt" class="network-topology-canvas__actions">
        <span>{{ updatedAt }}</span>
        <ElButton
          text
          type="primary"
          :icon="RefreshRight"
          @click="onRefresh"
          class="network-topology-canvas__refresh-btn"
        />
      </div>
    </div>

    <!-- 画布主体 -->
    <div
      class="network-topology-canvas__surface"
      :class="{ 'network-topology-canvas__surface--static': !interactive }"
      @mousedown.self="onClearSelection"
    >
      <!-- SVG 连线层 -->
      <svg class="network-topology-canvas__lines" viewBox="0 0 100 100" preserveAspectRatio="none">
        <!-- 自动连线 -->
        <path
          v-for="line in autoConnections"
          :key="line.id"
          :d="line.path"
          class="network-topology-canvas__auto-line"
          :class="{ 'is-dashed': !line.direct, 'is-highlighted': line.highlighted }"
          @mouseenter="onLineMouseEnter(line.id)"
          @mouseleave="onLineMouseLeave"
        />
        <!-- 手动连线 -->
        <path
          v-for="line in manualConnections"
          :key="line.id"
          :d="line.path"
          class="network-topology-canvas__manual-line"
          @contextmenu.prevent="onLineContextMenu($event, line.id)"
        />
        <!-- 区域节点连线 -->
        <path
          v-for="conn in zoneNodeConnections"
          :key="conn.id"
          :d="conn.path"
          class="network-topology-canvas__zone-conn-line"
          :class="{ 'is-highlighted': conn.highlighted }"
        />
      </svg>

      <!-- 连线 hover 标签 -->
      <div
        v-for="label in lineLabels"
        :key="label.id"
        class="network-topology-canvas__line-label"
        :style="{ left: `${label.x}%`, top: `${label.y}%` }"
      >
        {{ label.text }}
      </div>

      <!-- 自定义区域 -->
      <div
        v-for="zone in zones"
        :key="zone.id"
        class="network-topology-zone"
        :class="{
          'is-readonly': zone.readonly,
          'is-selected': selectedZoneId === zone.id,
        }"
        :style="{
          left: `${zone.x}%`,
          top: `${zone.y}%`,
          width: `${zone.width}%`,
          height: `${zone.height}%`,
          zIndex: 1,
        }"
        @click.stop="onSelectZone(zone.id)"
        @mousedown.stop="onZoneMoveStart($event, zone.id)"
        @contextmenu.prevent="onZoneContextMenu($event, zone.id)"
      >
        <div class="network-topology-zone__header">
          <strong>{{ zone.name }}</strong>
        </div>
      </div>

      <!-- 设备节点 -->
      <button
        v-for="device in devices"
        :key="device.id"
        class="network-topology-device"
        :class="[
          deviceTone(device.kind),
          {
            'is-pending-line': pendingLineSourceId === device.id,
            'is-selected': selectedDeviceId === device.id,
            'is-lit': litSet.has(device.id),
          },
        ]"
        :style="{ left: `${device.x}%`, top: `${device.y}%` }"
        type="button"
        @click.stop="onSelectDevice(device.id)"
        @mousedown.stop="onDeviceDragStart($event, device.id)"
        @contextmenu.prevent="onDeviceContextMenu($event, device.id)"
      >
        <span class="network-topology-device__connection-shell">
          <span
            v-for="anchor in DEVICE_ANCHORS"
            :key="anchor.key"
            class="network-topology-device__anchor"
            :class="anchor.className"
            @mousedown.stop.prevent
            @click.stop.prevent="onConnectAnchor(device.id, anchor.key)"
          />
          <span class="network-topology-device__icon-wrap">
            <img
              class="network-topology-device__icon"
              :src="deviceIconUrl(device.kind)"
              :alt="labelForDeviceKind(device.kind)"
            />
          </span>
        </span>
        <strong>{{ device.name }}</strong>
        <small>{{ device.ip }}</small>
      </button>

      <!-- 安全域/子网节点 -->
      <div
        v-for="szNode in securityZoneNodes"
        :key="szNode.id"
        class="network-topology-security-zone-node"
        :class="{
          'is-highlighted': highlightedZoneNodeIds?.includes(szNode.id) ?? szNode.highlighted,
          'is-subnet': szNode.assetType === 'subnet',
        }"
        :style="{ left: `${szNode.x}%`, top: `${szNode.y}%` }"
      >
        <span class="network-topology-security-zone-node__icon">◎</span>
        <span class="network-topology-security-zone-node__meta">
          <span v-if="szNode.name" class="network-topology-security-zone-node__name">{{ szNode.name }}</span>
          <span class="network-topology-security-zone-node__addr">{{ szNode.address }}</span>
        </span>
      </div>

      <!-- 空态 -->
      <div v-if="devices.length === 0" class="network-topology-canvas__empty">
        当前拓扑组还没有设备。
      </div>
    </div>
  </div>
</template>

<style scoped>
/* === 复用 policy-change-network-topology 的画布样式 === */

.network-topology-canvas {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
  padding: 10px 10px 8px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.94));
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.04);
}

.network-topology-canvas__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  flex-shrink: 0;
  flex-wrap: nowrap;
  overflow: hidden;
}

.network-topology-canvas__toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  white-space: nowrap;
}

.network-topology-canvas__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.network-topology-toolbar__select {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #475569;
}

.network-topology-canvas__legend,
.network-topology-canvas__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  color: #475569;
  font-size: 12px;
  flex-shrink: 0;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend-line {
  width: 24px;
  border-top: 2px solid #2563eb;
}

.legend-line--dashed {
  border-top-style: dashed;
}

.legend-node {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  border: 2px solid #64748b;
  background: rgba(255, 255, 255, 0.92);
  box-sizing: border-box;
}

.legend-node--security-zone {
  border-color: #64748b;
}

.legend-node--subnet {
  border-color: #1d4ed8;
}

.network-topology-canvas__info {
  color: #94a3b8;
}

.network-topology-canvas__surface {
  position: relative;
  flex: 1;
  min-height: 280px;
  overflow: hidden;
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background:
    radial-gradient(circle at top left, rgba(14, 165, 233, 0.14), transparent 28%),
    radial-gradient(circle at right 20%, rgba(37, 99, 235, 0.08), transparent 20%),
    linear-gradient(180deg, rgba(248, 250, 252, 0.92), rgba(241, 245, 249, 0.98));
}

.network-topology-canvas__surface--static {
  /* 静态模式：禁止鼠标交互（拖拽、锚点等） */
}

.network-topology-canvas__lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.network-topology-canvas__auto-line,
.network-topology-canvas__manual-line {
  fill: none;
  stroke-width: 0.48;
  vector-effect: non-scaling-stroke;
}

.network-topology-canvas__auto-line {
  stroke: #334155;
  pointer-events: stroke;
}

.network-topology-canvas__auto-line.is-highlighted {
  stroke: #f59e0b;
  stroke-width: 0.56;
}

.network-topology-canvas__auto-line.is-dashed {
  stroke-dasharray: 1.4 0.9;
}

.network-topology-canvas__line-label {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.82);
  color: #f8fafc;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
  z-index: 4;
}

.network-topology-canvas__manual-line {
  stroke: #0d6657;
  pointer-events: stroke;
  cursor: context-menu;
}

.network-topology-canvas__zone-conn-line {
  fill: none;
  stroke: #334155;
  stroke-width: 0.4;
  stroke-dasharray: 1.2 0.8;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}

.network-topology-canvas__zone-conn-line.is-highlighted {
  stroke: #f59e0b;
  stroke-width: 0.54;
  stroke-dasharray: none;
}

/* 安全域/子网节点 */
.network-topology-security-zone-node {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  background: transparent;
  box-shadow: none;
  pointer-events: auto;
  z-index: 5;
  text-align: center;
}

.network-topology-security-zone-node__meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
}

.network-topology-security-zone-node.is-highlighted {
  z-index: 6;
}

.network-topology-security-zone-node__icon {
  font-size: 16px;
  line-height: 1;
  color: #64748b;
  position: relative;
  z-index: 1;
}

.network-topology-security-zone-node.is-subnet .network-topology-security-zone-node__icon {
  color: #1d4ed8;
}

.network-topology-security-zone-node.is-highlighted .network-topology-security-zone-node__icon {
  color: #f59e0b;
  text-shadow: 0 0 8px rgba(245, 158, 11, 0.35);
}

.network-topology-security-zone-node__name {
  font-size: 12px;
  font-weight: 600;
  color: #374151;
  white-space: nowrap;
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.network-topology-security-zone-node__addr {
  font-size: 11px;
  color: #6b7280;
  white-space: nowrap;
}

.network-topology-security-zone-node.is-highlighted .network-topology-security-zone-node__name,
.network-topology-security-zone-node.is-highlighted .network-topology-security-zone-node__addr {
  color: #b45309;
}

/* 自定义区域 */
.network-topology-zone {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 16px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: rgba(186, 230, 253, 0.3);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.36);
  cursor: move;
}

.network-topology-zone.is-selected {
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.36),
    0 0 0 2px rgba(2, 132, 199, 0.28);
}

.network-topology-zone.is-readonly {
  border-style: dashed;
  background: rgba(186, 230, 253, 0.2);
}

.network-topology-zone__header {
  display: flex;
  align-items: center;
  font-size: 12px;
  color: #0f172a;
}

.network-topology-zone__header strong {
  font-size: 13px;
}

/* 设备节点 */
.network-topology-device {
  position: absolute;
  z-index: 2;
  transform: translate(-50%, -50%);
  display: grid;
  justify-items: center;
  gap: 3px;
  width: 30px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: move;
}

.network-topology-device__connection-shell {
  position: relative;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.network-topology-device__anchor {
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.96);
  border: 2px solid rgba(255, 255, 255, 0.96);
  box-shadow: 0 0 0 1px rgba(15, 118, 110, 0.16);
  cursor: crosshair;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.network-topology-device__anchor.is-top {
  top: 3px;
  left: 50%;
  transform: translate(-50%, -50%);
}

.network-topology-device__anchor.is-right {
  top: 50%;
  right: 3px;
  transform: translate(50%, -50%);
}

.network-topology-device__anchor.is-bottom {
  bottom: 3px;
  left: 50%;
  transform: translate(-50%, 50%);
}

.network-topology-device__anchor.is-left {
  top: 50%;
  left: 3px;
  transform: translate(-50%, -50%);
}

.network-topology-device:hover .network-topology-device__anchor,
.network-topology-device.is-pending-line .network-topology-device__anchor {
  opacity: 1;
  pointer-events: auto;
}

.network-topology-device strong {
  font-size: 9px;
  line-height: 1.2;
  color: #0f172a;
  text-align: center;
}

.network-topology-device small {
  font-size: 8px;
  line-height: 1.2;
  color: #475569;
  text-align: center;
}

.network-topology-device__icon-wrap {
  width: 18px;
  height: 18px;
  padding: 5px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(148, 163, 184, 0.22);
  box-shadow: 0 14px 26px rgba(15, 23, 42, 0.08);
}

.network-topology-device__icon {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

/* 设备颜色变体 */
.network-topology-device.is-firewall .network-topology-device__icon-wrap {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(254, 242, 242, 0.96));
  border-color: rgba(239, 68, 68, 0.22);
}

.network-topology-device.is-router .network-topology-device__icon-wrap {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(239, 246, 255, 0.96));
  border-color: rgba(59, 130, 246, 0.22);
}

.network-topology-device.is-load-balancer .network-topology-device__icon-wrap {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(236, 254, 255, 0.96));
  border-color: rgba(14, 165, 233, 0.24);
}

/* 点亮设备高亮 */
.network-topology-device.is-lit .network-topology-device__icon-wrap {
  box-shadow:
    0 0 0 3px rgba(37, 99, 235, 0.28),
    0 14px 26px rgba(15, 23, 42, 0.08) !important;
  border-color: rgba(37, 99, 235, 0.56) !important;
}

.network-topology-device.is-lit strong,
.network-topology-device.is-lit small {
  color: #1d4ed8;
}

/* 选中态 */
.network-topology-device.is-selected .network-topology-device__icon-wrap {
  box-shadow:
    0 0 0 4px rgba(245, 158, 11, 0.24),
    0 14px 26px rgba(15, 23, 42, 0.08);
  border-color: rgba(245, 158, 11, 0.72);
}

.network-topology-device.is-pending-line .network-topology-device__icon-wrap {
  box-shadow:
    0 0 0 3px rgba(15, 118, 110, 0.22),
    0 14px 26px rgba(15, 23, 42, 0.08);
}

/* 空态 */
.network-topology-canvas__empty {
  position: absolute;
  inset: 50% auto auto 50%;
  transform: translate(-50%, -50%);
  padding: 14px 18px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.92);
  color: #64748b;
  font-size: 13px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.06);
}
</style>
