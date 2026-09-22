<script setup lang="ts">
/**
 * 新变更 - 路径展示组件
 *
 * 展示路径 Tab、路径节点链、线段颜色、子网 NAT 标注。
 * 单路径时不显示 Tab 栏。
 */
import { computed } from 'vue'
import { ElTag, ElIcon, ElButton, ElTooltip } from 'element-plus'
import { Edit, CircleCheckFilled, CircleCloseFilled } from '@element-plus/icons-vue'
import type {
  NetworkPath,
  NetworkSession,
  NatMatchResult,
  RouteStatus,
  SegmentColorResult,
} from '@/types/new-change-open'
import firewallIconUrl from '@/assets/icons/防火墙@2x.png'
import routerIconUrl from '@/assets/icons/路由器.png'
import loadBalancerIconUrl from '@/assets/icons/负载均衡.png'

const props = defineProps<{
  session: NetworkSession | null
  paths: NetworkPath[]
  selectedPathId: string | null
  hasSinglePath: boolean
  routeStatuses: Record<string, RouteStatus>
  natMatches: Record<string, NatMatchResult>
  segmentColors: Record<string, SegmentColorResult[]>
}>()

const emit = defineEmits<{
  'selectPath': [pathId: string]
  'editSession': []
}>()

const deviceIconMap: Record<string, string> = {
  firewall: firewallIconUrl,
  router: routerIconUrl,
  'load-balancer': loadBalancerIconUrl,
}

const selectedPath = computed(() =>
  props.paths.find(p => p.id === props.selectedPathId) ?? null
)

const currentSegmentColors = computed<SegmentColorResult[]>(() => {
  if (!selectedPath.value) return []
  return props.segmentColors[selectedPath.value.id] ?? []
})

function isPathFullyOpen(path: NetworkPath): boolean {
  return path.nodes.every(n => props.routeStatuses[n.deviceId]?.overallOk === true)
}

function sessionText(session: NetworkSession): string {
  const proto = session.protocol === 'TCP/UDP' ? 'TCP/UDP' : session.protocol
  return `${session.sourceIp}>${session.destIp}:${proto}${session.destPort || ''}`
}

function getNatLabel(deviceId: string): {
  text: string
  show: boolean
  isNat: boolean
} {
  const nat = props.natMatches[deviceId]
  if (!nat?.matched) {
    const session = selectedPath.value?.session
    return {
      text: session ? sessionText(session) : '',
      show: true,
      isNat: false,
    }
  }
  return {
    text: `${nat.natType}: ${nat.beforeIp}>${nat.afterIp}:${selectedPath.value?.session.destPort ?? ''}`,
    show: true,
    isNat: true,
  }
}

function getColorClass(result: SegmentColorResult | undefined): string {
  if (!result) return ''
  return result.overallPassed ? 'segment--green' : 'segment--red'
}

/** 根据设备序号生成出接口名称（模拟） */
function getDeviceIface(deviceId: string): string {
  const hash = deviceId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
  const ifaceNum = (hash % 24) + 1
  return `eth0/${ifaceNum}`
}

function getDeviceColorClass(deviceId: string): string {
  const route = props.routeStatuses[deviceId]
  if (!route) return ''
  return route.overallOk ? 'device-node--green' : 'device-node--red'
}

function getRouteTooltip(deviceId: string): string {
  const route = props.routeStatuses[deviceId]
  if (!route) return '路由信息缺失'
  return `${route.forwardDetail}\n${route.returnDetail}`
}
</script>

<template>
  <section class="path-display">
    <!-- 会话行 -->
    <div class="path-display__session" v-if="session">
      <span class="path-display__session-label">会话：</span>
      <span class="path-display__session-text">{{ sessionText(session) }}</span>
      <ElTooltip content="编辑会话" placement="top">
        <ElButton :icon="Edit" circle size="small" link @click="emit('editSession')" />
      </ElTooltip>
    </div>

    <!-- 路径 Tab（多条时显示） -->
    <div v-if="!hasSinglePath && paths.length > 0" class="path-display__tabs">
      <button
        v-for="path in paths"
        :key="path.id"
        type="button"
        class="path-tab"
        :class="{
          'path-tab--active': path.id === selectedPathId,
          'path-tab--open': isPathFullyOpen(path),
          'path-tab--blocked': !isPathFullyOpen(path),
        }"
        @click="emit('selectPath', path.id)"
      >
        <ElIcon :size="14" v-if="isPathFullyOpen(path)" class="path-tab__icon--open">
          <CircleCheckFilled />
        </ElIcon>
        <ElIcon :size="14" v-else class="path-tab__icon--blocked">
          <CircleCloseFilled />
        </ElIcon>
        <span>{{ '路径' + (paths.indexOf(path) + 1) }}</span>
        <ElTag v-if="path.isLongestPrefix" size="small" type="info" class="path-tab__tag">最长前缀</ElTag>
      </button>
    </div>

    <!-- 路径节点链 -->
    <div v-if="selectedPath" class="path-display__chain">
      <div class="path-chain">
        <template v-for="(node, nodeIdx) in selectedPath.nodes" :key="node.deviceId">
          <!-- 子网节点（第一个设备前） -->
          <div v-if="nodeIdx === 0" class="path-chain__subnet">
            <div class="subnet-node">
              <span class="subnet-node__nat-label">
                {{ getNatLabel(node.deviceId).text }}
              </span>
              <span class="subnet-node__icon">🌐</span>
              <span class="subnet-node__info">{{ selectedPath.session.sourceIp.split('.').slice(0, 3).join('.') }}.0/24</span>
            </div>
          </div>

          <!-- 线段 (子网 → 设备) -->
          <div
            class="path-chain__segment"
            :class="getColorClass(currentSegmentColors[nodeIdx])"
          >
            <div class="segment-line"></div>
            <span class="segment-iface">{{ getDeviceIface(node.deviceId) }}</span>
          </div>

          <!-- 设备节点 -->
          <div class="path-chain__device" :class="getDeviceColorClass(node.deviceId)">
            <ElTooltip :content="getRouteTooltip(node.deviceId)" placement="top">
              <div class="device-node">
                <div class="device-node__route-indicator" v-if="!routeStatuses[node.deviceId]?.overallOk">
                  <ElIcon :size="12" color="var(--el-color-danger)"><CircleCloseFilled /></ElIcon>
                </div>
                <img
                  :src="deviceIconMap[node.kind] ?? firewallIconUrl"
                  :alt="node.kind"
                  class="device-node__icon"
                />
              </div>
            </ElTooltip>
            <div class="device-node__info">
              <span class="device-node__name">{{ node.deviceName }}</span>
              <span class="device-node__ip">{{ node.deviceIp }}</span>
            </div>
          </div>

          <!-- 子网节点（设备后） -->
          <div
            v-if="nodeIdx < selectedPath.nodes.length - 1"
            class="path-chain__subnet"
          >
            <div class="subnet-node">
              <span class="subnet-node__nat-label">
                {{ getNatLabel(selectedPath.nodes[nodeIdx + 1]!.deviceId).text }}
              </span>
              <span class="subnet-node__icon">🌐</span>
              <span class="subnet-node__info">192.168.{{ nodeIdx + 1 }}.0/24</span>
            </div>
          </div>
        </template>

        <!-- 终点子网 -->
        <template v-if="selectedPath.nodes.length > 0">
          <div
            class="path-chain__segment"
            :class="getColorClass(currentSegmentColors[selectedPath.nodes.length - 1])"
          >
            <div class="segment-line"></div>
            <span class="segment-iface">{{ getDeviceIface(selectedPath.nodes[selectedPath.nodes.length - 1]!.deviceId) }}</span>
          </div>
          <div class="path-chain__subnet">
            <div class="subnet-node">
              <span class="subnet-node__icon">🌐</span>
              <span class="subnet-node__info">{{ selectedPath.session.destIp.split('.').slice(0, 3).join('.') }}.0/24</span>
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- 空态 -->
    <div v-if="!selectedPath && paths.length === 0" class="path-display__empty">
      <p>暂无路径数据</p>
    </div>
  </section>
</template>

<style scoped>
.path-display {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.path-display__session {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--color-background-soft);
  border-radius: 8px;
  font-size: 13px;
}

.path-display__session-label {
  color: var(--color-text-soft);
}

.path-display__session-text {
  font-weight: 600;
  font-family: monospace;
  color: var(--el-color-primary);
}

.path-display__tabs {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.path-tab {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  cursor: pointer;
  font-size: 13px;
  transition: all 0.2s;
}

.path-tab:hover {
  border-color: var(--el-color-primary);
}

.path-tab--active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.path-tab--open {
  color: var(--el-color-success);
}

.path-tab--blocked {
  color: var(--el-color-danger);
}

.path-tab__icon--open {
  color: var(--el-color-success);
}

.path-tab__icon--blocked {
  color: var(--el-color-danger);
}

.path-tab__tag {
  margin-left: 4px;
}

/* 路径节点链 */
.path-display__chain {
  margin-top: 4px;
  overflow-x: auto;
}

.path-chain {
  display: flex;
  align-items: center;
  gap: 0;
  padding: 12px 8px;
}

/* 子网节点 */
.subnet-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 80px;
}

.subnet-node__nat-label {
  font-size: 10px;
  color: var(--el-color-warning);
  max-width: 100px;
  text-align: center;
  line-height: 1.2;
  word-break: break-all;
}

.subnet-node__icon {
  font-size: 16px;
}

.subnet-node__info {
  font-size: 11px;
  color: var(--color-text-soft);
  font-family: monospace;
}

/* 线段 */
.path-chain__segment {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 60px;
}

.segment-line {
  width: 100%;
  height: 2px;
  border-radius: 1px;
}

.segment--green .segment-line {
  background: var(--el-color-success);
}

.segment--red .segment-line {
  background: var(--el-color-danger);
}

.segment-iface {
  font-size: 10px;
  color: var(--color-text-soft);
  font-family: monospace;
  white-space: nowrap;
}

/* 设备节点 */
.device-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  position: relative;
}

.device-node__route-indicator {
  position: absolute;
  top: -8px;
  right: -4px;
}

.device-node__icon {
  width: 32px;
  height: 32px;
  object-fit: contain;
  border-radius: 6px;
  padding: 2px;
}

.device-node--green .device-node__icon {
  border: 2px solid var(--el-color-success);
}

.device-node--red .device-node__icon {
  border: 2px solid var(--el-color-danger);
}

.device-node__info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
}

.device-node__name {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text);
}

.device-node__ip {
  font-size: 10px;
  color: var(--color-text-soft);
  font-family: monospace;
}

.path-display__empty {
  text-align: center;
  padding: 24px;
  color: var(--color-text-soft);
  font-size: 13px;
}
</style>
