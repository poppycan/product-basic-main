<script setup lang="ts">
import { computed } from 'vue';
import { ElButton, ElDialog, ElMessage } from 'element-plus';
import { Download } from '@element-plus/icons-vue';

const props = defineProps<{
  visible: boolean;
  deviceName: string;
  deviceIp: string;
  collectTime: string;
  rawConfig: string;
}>();

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void;
}>();

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
});

function handleDownload() {
  if (!props.rawConfig) {
    ElMessage.warning('暂无配置文件内容');
    return;
  }
  const blob = new Blob([props.rawConfig], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${props.deviceName}_config_${props.collectTime.replace(/[:\s]/g, '_')}.txt`;
  link.click();
  URL.revokeObjectURL(url);
  ElMessage.success('配置文件下载中');
}
</script>

<template>
  <ElDialog
    v-model="dialogVisible"
    :title="`配置预览 - ${deviceName} (${deviceIp})`"
    width="720px"
    top="5vh"
    append-to-body
    class="config-preview-dialog"
  >
    <div class="cpd-meta">
      <span>采集时间：{{ collectTime || '-' }}</span>
    </div>
    <div class="cpd-toolbar">
      <ElButton type="primary" size="small" :icon="Download" @click="handleDownload">
        下载配置文件
      </ElButton>
    </div>
    <div class="cpd-content">
      <pre v-if="rawConfig" class="cpd-code">{{ rawConfig }}</pre>
      <div v-else class="cpd-empty">暂无配置文件内容</div>
    </div>
    <template #footer>
      <ElButton @click="dialogVisible = false">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.cpd-meta {
  font-size: 13px;
  color: var(--color-text-secondary, #64748b);
  margin-bottom: 8px;
}

.cpd-toolbar {
  margin-bottom: 10px;
}

.cpd-content {
  max-height: 55vh;
  overflow: auto;
  border: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  border-radius: 6px;
  background: var(--color-surface-secondary, #f8fafc);
}

.cpd-code {
  margin: 0;
  padding: 14px 16px;
  font-size: 13px;
  font-family: 'Menlo', 'Consolas', 'Courier New', monospace;
  line-height: 1.6;
  white-space: pre;
  color: var(--color-text-primary, #1e293b);
  tab-size: 4;
}

.cpd-empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--color-text-tertiary, #94a3b8);
}
</style>
