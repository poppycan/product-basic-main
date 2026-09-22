<script setup lang="ts">
/**
 * 调整目标设备 — 网络拓扑迷你视图
 *
 * 仅展示设备和子网节点，被点亮的设备高亮显示。
 * 支持拓扑图切换和安全域管理入口。
 */
import { computed, ref } from 'vue'
import { ElButton } from 'element-plus'
import { RefreshRight, Setting } from '@element-plus/icons-vue'
import type { AdjustTopologyNode, AdjustTopologyConnection } from '@/types/policy-change-adjust-target-device'

const props = defineProps<{
  nodes: AdjustTopologyNode[]
  connections: AdjustTopologyConnection[]
  litDeviceIds: string[]
  topologyGroups?: Array<{ id: string; name: string }>
}>()

const emit = defineEmits<{
  (e: 'switch-topology', groupId: string): void
  (e: 'open-security-zone'): void
}>()

const currentGroupId = ref(props.topologyGroups?.[0]?.id ?? 'default')

const deviceNodes = computed(() =>
  props.nodes.filter((n) => n.kind !== 'subnet'),
)

const subnetNodes = computed(() =>
  props.nodes.filter((n) => n.kind === 'subnet'),
)

const litSet = computed(() => new Set(props.litDeviceIds))

function onSwitchTopology() {
  const groups = props.topologyGroups ?? []
  if (groups.length <= 1) return
  const idx = groups.findIndex((g) => g.id === currentGroupId.value)
  const next = groups[(idx + 1) % groups.length]
  if (next) {
    currentGroupId.value = next.id
    emit('switch-topology', next.id)
  }
}

function onOpenSecurityZone() {
  emit('open-security-zone')
}
</script>

<template>
  <div class="topology-mini">
    <!-- 工具栏 -->
    <div class="topology-mini__toolbar">
      <ElButton
        v-if="topologyGroups && topologyGroups.length > 1"
        size="small"
        text
        :icon="RefreshRight"
        @click="onSwitchTopology"
      >
        切换拓扑
      </ElButton>
      <ElButton
        size="small"
        text
        :icon="Setting"
        @click="onOpenSecurityZone"
      >
        安全域管理
      </ElButton>
    </div>

    <!-- 拓扑画布 -->
    <div class="topology-mini__canvas">
      <svg
        width="100%"
        height="100%"
        class="topology-mini__svg"
        :viewBox="`0 0 800 400`"
      >
        <!-- 连线 -->
        <g class="topology-mini__lines">
          <line
            v-for="conn in connections"
            :key="conn.id"
            :x1="(nodes.find(n => n.id === conn.sourceId)?.x ?? 0)"
            :y1="(nodes.find(n => n.id === conn.sourceId)?.y ?? 0)"
            :x2="(nodes.find(n => n.id === conn.targetId)?.x ?? 0)"
            :y2="(nodes.find(n => n.id === conn.targetId)?.y ?? 0)"
            class="topology-mini__line"
            :class="{
              'topology-mini__line--lit':
                litSet.has(conn.sourceId) && litSet.has(conn.targetId),
            }"
            stroke-width="1.5"
          />
        </g>

        <!-- 子网节点 -->
        <g class="topology-mini__subnets">
          <g
            v-for="node in subnetNodes"
            :key="node.id"
            :transform="`translate(${node.x}, ${node.y})`"
            class="topology-mini__subnet-node"
            :class="{ 'topology-mini__subnet-node--lit': node.lit }"
          >
            <rect x="-20" y="-10" width="40" height="20" rx="3" />
            <text y="4" text-anchor="middle" font-size="10">{{ node.name }}</text>
          </g>
        </g>

        <!-- 设备节点 -->
        <g class="topology-mini__devices">
          <g
            v-for="node in deviceNodes"
            :key="node.id"
            :transform="`translate(${node.x}, ${node.y})`"
            class="topology-mini__device-node"
            :class="{ 'topology-mini__device-node--lit': litSet.has(node.id) }"
          >
            <!-- 图标占位：圆形 -->
            <circle r="8" />
            <text
              :y="16"
              text-anchor="middle"
              font-size="8"
              class="topology-mini__device-label"
            >
              {{ node.name.length > 12 ? node.name.slice(0, 12) + '…' : node.name }}
            </text>
            <text
              :y="24"
              text-anchor="middle"
              font-size="7"
              class="topology-mini__device-ip"
            >
              {{ node.ip }}
            </text>
          </g>
        </g>
      </svg>

      <!-- 空态 -->
      <div v-if="nodes.length === 0" class="topology-mini__empty">
        <span>暂无拓扑数据</span>
      </div>
    </div>

    <!-- 图例 -->
    <div class="topology-mini__legend">
      <span class="topology-mini__legend-item">
        <span class="topology-mini__legend-dot topology-mini__legend-dot--lit"></span>
        点亮设备
      </span>
      <span class="topology-mini__legend-item">
        <span class="topology-mini__legend-dot topology-mini__legend-dot--dim"></span>
        未点亮设备
      </span>
      <span class="topology-mini__legend-item">
        <span class="topology-mini__legend-dot topology-mini__legend-dot--subnet"></span>
        子网
      </span>
    </div>
  </div>
</template>

<style scoped>
.topology-mini {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
  background: var(--el-bg-color-page);
}

.topology-mini__toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.topology-mini__canvas {
  position: relative;
  flex: 1;
  min-height: 240px;
  overflow: hidden;
}

.topology-mini__svg {
  display: block;
}

.topology-mini__line {
  stroke: var(--el-border-color);
  fill: none;
}

.topology-mini__line--lit {
  stroke: var(--el-color-primary);
  stroke-width: 2;
}

.topology-mini__subnet-node rect {
  fill: var(--el-color-info-light-8);
  stroke: var(--el-color-info-light-5);
  stroke-width: 1;
}

.topology-mini__subnet-node text {
  fill: var(--el-color-info-dark-2);
}

.topology-mini__subnet-node--lit rect {
  fill: var(--el-color-primary-light-8);
  stroke: var(--el-color-primary-light-3);
}

.topology-mini__device-node circle {
  fill: var(--el-fill-color);
  stroke: var(--el-border-color);
  stroke-width: 1.5;
}

.topology-mini__device-node--lit circle {
  fill: var(--el-color-primary-light-9);
  stroke: var(--el-color-primary);
  stroke-width: 2;
  filter: drop-shadow(0 0 3px var(--el-color-primary-light-5));
}

.topology-mini__device-label {
  fill: var(--el-text-color-primary);
}

.topology-mini__device-ip {
  fill: var(--el-text-color-placeholder);
}

.topology-mini__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}

.topology-mini__legend {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 6px 10px;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.topology-mini__legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.topology-mini__legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}

.topology-mini__legend-dot--lit {
  background: var(--el-color-primary);
  box-shadow: 0 0 2px var(--el-color-primary-light-3);
}

.topology-mini__legend-dot--dim {
  background: var(--el-fill-color-dark);
  border: 1px solid var(--el-border-color);
}

.topology-mini__legend-dot--subnet {
  background: var(--el-color-info-light-6);
  border-radius: 3px;
}
</style>
