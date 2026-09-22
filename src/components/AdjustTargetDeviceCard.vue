<script setup lang="ts">
/**
 * 调整目标设备 — 设备卡片组件
 *
 * 展示单个设备的基本信息：名称、IP、需要开通/无需开通标签。
 * 支持 hover 显示删除图标、点击选中。
 */
import { computed, ref } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { ElTag, ElTooltip } from 'element-plus'
import type { AdjustTargetDeviceCard } from '@/types/policy-change-adjust-target-device'

const props = defineProps<{
  card: AdjustTargetDeviceCard
  /** 是否选中 */
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', card: AdjustTargetDeviceCard): void
  (e: 'remove', cardId: string): void
}>()

const isHovering = ref(false)

const tagType = computed(() => (props.card.needOpen ? 'danger' : 'success'))
const tagText = computed(() => (props.card.needOpen ? '需要开通' : '无需开通'))

const kindIcon = computed(() => {
  const map: Record<string, string> = {
    firewall: '🛡',
    router: '📡',
    'load-balancer': '⚖',
  }
  return map[props.card.kind] ?? '💻'
})

function onClick() {
  emit('select', props.card)
}

function onRemove(e: MouseEvent) {
  e.stopPropagation()
  emit('remove', props.card.id)
}
</script>

<template>
  <div
    class="adjust-device-card"
    :class="{ 'adjust-device-card--selected': selected }"
    @click="onClick"
    @mouseenter="isHovering = true"
    @mouseleave="isHovering = false"
  >
    <!-- 删除按钮 -->
    <Transition name="fade-scale">
      <span
        v-if="isHovering"
        class="adjust-device-card__remove"
        title="移除该设备"
        @click="onRemove"
      >
        <ElIcon :size="14"><Close /></ElIcon>
      </span>
    </Transition>

    <!-- 设备类型 icon -->
    <span class="adjust-device-card__kind-icon">{{ kindIcon }}</span>

    <!-- 名称 + IP + 标签 -->
    <div class="adjust-device-card__body">
      <ElTooltip :content="card.deviceName" placement="top" :show-after="400">
        <span class="adjust-device-card__name">{{ card.deviceName }}</span>
      </ElTooltip>
      <span class="adjust-device-card__ip">{{ card.deviceIp }}</span>
      <ElTag :type="tagType" size="small" effect="light" class="adjust-device-card__tag">
        {{ tagText }}
      </ElTag>
    </div>
  </div>
</template>

<style scoped>
.adjust-device-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.15s;
  user-select: none;
  min-height: 36px;
}

.adjust-device-card:hover {
  border-color: var(--el-color-primary-light-3);
}

.adjust-device-card--selected {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.adjust-device-card__remove {
  position: absolute;
  top: -5px;
  right: -5px;
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--el-color-danger);
  color: #fff;
  cursor: pointer;
  z-index: 2;
  line-height: 1;
}

.adjust-device-card__remove:hover {
  background: var(--el-color-danger-dark-2);
}

.adjust-device-card__kind-icon {
  font-size: 16px;
  line-height: 1;
  flex-shrink: 0;
}

.adjust-device-card__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.adjust-device-card__name {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.3;
}

.adjust-device-card__ip {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-family: 'SF Mono', 'Menlo', monospace;
  line-height: 1.2;
}

.adjust-device-card__tag {
  flex-shrink: 0;
  align-self: flex-start;
}

/* Transition */
.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: opacity 0.15s, transform 0.15s;
}
.fade-scale-enter-from,
.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.7);
}
</style>
