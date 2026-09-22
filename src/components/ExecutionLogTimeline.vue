<script setup lang="ts">
import { ElButton, ElIcon, ElTooltip } from 'element-plus';
import {
  CircleCheckFilled,
  CircleCloseFilled,
  DArrowLeft,
  DArrowRight,
  View,
  List,
  Delete,
} from '@element-plus/icons-vue';
import type { ExecutionLog } from '@/types/device-config-backup';

defineProps<{
  logs: ExecutionLog[];
  collapsed: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:collapsed', v: boolean): void;
  (e: 'preview-config', log: ExecutionLog): void;
  (e: 'change-detail', log: ExecutionLog): void;
  (e: 'delete-config', log: ExecutionLog): void;
}>();

function formatTime(time: string | undefined): string {
  if (!time) return '-';
  const parts = time.split(' ');
  return parts.length > 1 ? (parts[1] ?? time) : time;
}

function showActions(log: ExecutionLog): boolean {
  return log.status === 'success' && !!log.hasConfigChanged;
}
</script>

<template>
  <div class="execution-log-panel" :class="{ 'execution-log-panel--collapsed': collapsed }">
    <!-- 收起态 -->
    <template v-if="collapsed">
      <div class="elp-toggle-bar" @click="emit('update:collapsed', false)">
        <span class="elp-toggle-btn" title="展开执行记录">
          <ElIcon :size="16"><DArrowLeft /></ElIcon>
        </span>
        <span class="elp-toggle-label">执行</span>
      </div>
    </template>

    <!-- 展开态 -->
    <template v-else>
      <div class="elp-header">
        <span class="elp-title">执行记录</span>
        <span class="elp-collapse-btn" title="收起" @click="emit('update:collapsed', true)">
          <ElIcon :size="16"><DArrowRight /></ElIcon>
        </span>
      </div>
      <div class="elp-list">
        <div v-for="log in logs" :key="log.id" class="elp-item">
          <ElIcon :size="14" class="elp-dot">
            <CircleCheckFilled v-if="log.status === 'success'" style="color: #00AB79;" />
            <CircleCloseFilled v-else style="color: #FA3F3F;" />
          </ElIcon>
          <div class="elp-info">
            <!-- 第一行：采集时间（icon 之后） -->
            <div class="elp-time-row">
              <span class="elp-time">{{ formatTime(log.time) }}</span>
            </div>
            <!-- 第二行：设备名称（与时间左对齐） -->
            <div class="elp-device-row">
              <span class="elp-device">{{ log.deviceName }}</span>
            </div>
            <!-- 第三行：配置有变化/无变化 + icon，失败时显示失败原因 -->
            <div v-if="log.status === 'failed'" class="elp-fail-reason">
              {{ log.collectFailReason || log.message || '采集失败' }}
            </div>
            <!-- 成功 + 配置有变化 -->
            <div v-else-if="showActions(log)" class="elp-change-row">
              <span class="elp-change-text elp-change-text--changed">配置有变化</span>
              <ElTooltip content="配置预览">
                <ElButton link type="primary" size="small" class="elp-action-btn" @click.stop="emit('preview-config', log)">
                  <ElIcon :size="13"><View /></ElIcon>
                </ElButton>
              </ElTooltip>
              <ElTooltip content="变更明细">
                <ElButton link type="primary" size="small" class="elp-action-btn" @click.stop="emit('change-detail', log)">
                  <ElIcon :size="13"><List /></ElIcon>
                </ElButton>
              </ElTooltip>
              <ElTooltip content="删除配置">
                <ElButton link type="danger" size="small" class="elp-action-btn" @click.stop="emit('delete-config', log)">
                  <ElIcon :size="13"><Delete /></ElIcon>
                </ElButton>
              </ElTooltip>
            </div>
            <!-- 成功 + 配置无变化 -->
            <div v-else class="elp-change-row">
              <span class="elp-change-text elp-change-text--unchanged">配置无变化</span>
            </div>
          </div>
        </div>
        <div v-if="!logs.length" class="elp-empty">暂无执行记录</div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.execution-log-panel {
  width: 200px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  background: var(--color-surface-secondary, #f8fafc);
  overflow: hidden;
  transition: width 0.2s ease;
}

.execution-log-panel--collapsed {
  width: 36px;
}

.elp-toggle-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 0;
  gap: 4px;
  cursor: pointer;
  height: 100%;
}

.elp-toggle-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  color: var(--color-text-secondary, #64748b);
}
.elp-toggle-btn:hover {
  background: rgba(0,0,0,0.06);
}

.elp-toggle-label {
  writing-mode: vertical-rl;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
  letter-spacing: 2px;
}

.elp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  flex-shrink: 0;
}

.elp-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #1e293b);
}

.elp-collapse-btn {
  cursor: pointer;
  color: var(--color-text-secondary, #64748b);
  display: flex;
  align-items: center;
}
.elp-collapse-btn:hover { color: var(--color-primary, #409EFF); }

.elp-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.elp-item {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12px;
  padding: 4px 0;
  border-bottom: 1px dashed rgba(148,163,184,0.2);
}
.elp-item:last-child { border-bottom: none; }

.elp-dot { flex-shrink: 0; margin-top: 2px; }

.elp-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.35;
}

.elp-time-row {
  display: flex;
  align-items: center;
}

.elp-device-row {
  display: flex;
  align-items: center;
  margin-top: 2px;
  min-width: 0;
}

.elp-change-row {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 2px;
}

.elp-change-text {
  font-size: 11px;
  flex-shrink: 0;
}

.elp-change-text--changed {
  color: #00AB79;
}

.elp-change-text--unchanged {
  color: var(--color-text-tertiary, #94a3b8);
}

.elp-action-btn {
  padding: 0 !important;
  min-height: auto;
  line-height: 1;
}

.elp-fail-reason {
  font-size: 11px;
  color: #FA3F3F;
  margin-top: 2px;
  word-break: break-all;
}

.elp-device {
  color: var(--color-text-primary, #1e293b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.elp-time {
  color: var(--color-text-tertiary, #94a3b8);
  font-size: 11px;
}

.elp-empty {
  color: var(--color-text-tertiary, #94a3b8);
  text-align: center;
  padding: 20px 0;
}
</style>
