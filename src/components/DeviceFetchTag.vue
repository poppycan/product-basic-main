<script setup lang="ts">
/**
 * 设备配置获取方式标签组件
 * - 显示配置更新时间（相对时间）
 * - 配置导入设备显示 UploadFilled 图标
 * - 超7天未更新自动变红
 * - 点击弹出操作菜单
 */
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { ElIcon, ElPopover, ElTooltip } from 'element-plus';
import { UploadFilled, WarningFilled } from '@element-plus/icons-vue';
import type { FirewallDevice } from '@/types/security-policy';

const props = defineProps<{
  device: FirewallDevice;
  /** 由父组件控制：同一时间只有一个标签弹窗打开 */
  active?: boolean;
  /** 异常策略数量（>0时显示感叹号图标） */
  abnormalCount?: number;
}>();

const emit = defineEmits<{
  (e: 'open', device: FirewallDevice): void;
  (e: 'update-config', device: FirewallDevice): void;
  (e: 'download-config', device: FirewallDevice): void;
  (e: 'edit-device', device: FirewallDevice): void;
  (e: 'device-detail', device: FirewallDevice): void;
  (e: 'web-login', device: FirewallDevice): void;
  (e: 'device-manage', device: FirewallDevice): void;
  (e: 'delete-device', device: FirewallDevice): void;
  (e: 'properties', device: FirewallDevice): void;
  (e: 'download-abnormal', device: FirewallDevice): void;
}>();

/* ========== 内部状态 ========== */

const popoverVisible = ref(false);
const popoverContentRef = ref<HTMLElement | null>(null);

// 父组件标记非活跃时自动关闭
watch(() => props.active, (val) => {
  if (!val) popoverVisible.value = false;
});

function handleDocumentClick(e: MouseEvent) {
  if (!popoverVisible.value) return;
  const target = e.target as Node;
  // 如果点击在弹窗内容内部，不关闭
  if (popoverContentRef.value?.contains(target)) return;
  closePopover();
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick);
});

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick);
});

function openPopover() {
  popoverVisible.value = true;
  emit('open', props.device);
}

function closePopover() {
  popoverVisible.value = false;
}

/* ========== 工具函数 ========== */

function getRelativeTime(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const now = Date.now();
  const time = new Date(dateStr).getTime();
  if (isNaN(time)) return '';
  const diff = now - time;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 30) return `${days}天前`;
  if (days < 365) return `${Math.floor(days / 30)}个月前`;
  return `${Math.floor(days / 365)}年前`;
}

function isConfigImport(mode: string | undefined): boolean {
  return mode === 'config-import';
}

function isExpired(device: FirewallDevice): boolean {
  if (!device.lastConfigUpdatedAt) return false;
  const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
  const lastUpdate = new Date(device.lastConfigUpdatedAt).getTime();
  if (isNaN(lastUpdate)) return false;
  return Date.now() - lastUpdate > SEVEN_DAYS;
}

/* ========== 操作转发 ========== */

function emitAction(action: 'update-config' | 'download-config' | 'edit-device' | 'device-detail' | 'web-login' | 'device-manage' | 'delete-device' | 'properties') {
  closePopover();
  (emit as any)(action, props.device);
}
</script>

<template>
  <ElPopover
    :visible="popoverVisible"
    :trigger="'manual' as any"
    placement="right"
    :width="160"
    :teleported="true"
    @hide="closePopover"
  >
    <template #reference>
      <span
        class="fetch-tag"
        :class="{ 'fetch-tag--warning': isExpired(device) }"
        title="配置更新时间"
        @click.stop="openPopover"
      >
        <template v-if="isConfigImport(device.fetchMode)">
          <ElIcon :size="14"><UploadFilled /></ElIcon>
        </template>
        {{ getRelativeTime(device.lastConfigUpdatedAt) || '--' }}
      </span>
      <ElTooltip
        v-if="props.abnormalCount && props.abnormalCount > 0"
        content="异常策略"
        placement="top"
      >
        <span
          class="abnormal-icon"
          @click.stop="emit('download-abnormal', props.device)"
        >
          <ElIcon :size="14" style="cursor:pointer;color:var(--el-color-danger)"><WarningFilled /></ElIcon>
        </span>
      </ElTooltip>
    </template>
    <div ref="popoverContentRef" class="tag-action-menu" @click.stop>
      <div class="tag-action-item" @click="emitAction('update-config')">更新配置</div>
      <div class="tag-action-item" @click="emitAction('download-config')">下载配置</div>
      <div class="tag-action-item" @click="emitAction('edit-device')">编辑设备</div>
      <div class="tag-action-item" @click="emitAction('device-detail')">设备详情</div>
      <div class="tag-action-item" @click="emitAction('web-login')">Web 登录</div>
      <div class="tag-action-item" @click="emitAction('device-manage')">设备管理</div>
      <div class="tag-action-item tag-action-item--danger" @click="emitAction('delete-device')">删除设备</div>
      <div class="tag-action-item" @click="emitAction('properties')">属性</div>
    </div>
  </ElPopover>
</template>

<style scoped>
.fetch-tag {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 6px;
  height: 18px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 18px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  border: 1px solid var(--el-color-primary-light-5);
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}
.fetch-tag:hover {
  background: var(--el-color-primary-light-8);
  border-color: var(--el-color-primary-light-3);
}
.fetch-tag--warning {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
  border-color: var(--el-color-danger-light-5);
}
.fetch-tag--warning:hover {
  background: var(--el-color-danger-light-8);
  border-color: var(--el-color-danger-light-3);
}

.abnormal-icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  margin-left: 4px;
}

.tag-action-menu {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tag-action-item {
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
  border-radius: 4px;
  color: var(--el-text-color-primary);
  transition: background 0.15s;
}
.tag-action-item:hover {
  background: var(--el-fill-color);
}
.tag-action-item--danger {
  color: var(--el-color-danger);
}
.tag-action-item--danger:hover {
  background: var(--el-color-danger-light-9);
}
</style>
