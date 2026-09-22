<script setup lang="ts">
import { CopyDocument, Download } from '@element-plus/icons-vue';
import type { PolicyConverge } from '@/composables/usePolicyConverge';

const props = defineProps<{
  converge: PolicyConverge;
}>();

const {
  convergeMode,
  convergeCommand,
  convergeAnalyzed,
  isDispatching,
  onConvergeAnalyze,
  onCopyConvergeCmd,
  onDownloadConvergeCmd,
  onTicketDispatch,
  onDirectDispatch,
} = props.converge;

function onModeChange() {
  if (convergeAnalyzed.value) onConvergeAnalyze();
}
</script>

<template>
  <div class="policy-converge-command">
    <div class="hit-converge-cmd-head">
      <span class="hit-converge-panel-title">配置命令</span>
      <div class="hit-converge-cmd-actions">
        <ElRadioGroup v-model="convergeMode" size="small" @change="onModeChange">
          <ElRadioButton value="addHit">新增策略</ElRadioButton>
          <ElRadioButton value="delUnhit">修改策略</ElRadioButton>
        </ElRadioGroup>
        <ElButton size="small" :icon="CopyDocument" @click="onCopyConvergeCmd">复制</ElButton>
        <ElButton size="small" :icon="Download" @click="onDownloadConvergeCmd">下载</ElButton>
      </div>
    </div>
    <div class="hit-converge-cmd-body">
      <ElInput
        v-model="convergeCommand"
        type="textarea"
        readonly
        :autosize="{ minRows: 16, maxRows: 28 }"
        class="hit-converge-cmd-text"
        placeholder="请先选择收敛维度与收敛类型生成命令"
      />
    </div>
    <div class="hit-converge-cmd-footer">
      <ElButton size="small" type="primary" @click="onTicketDispatch">工单下发</ElButton>
      <ElButton size="small" type="primary" :loading="isDispatching" @click="onDirectDispatch">直接下发</ElButton>
    </div>
  </div>
</template>

<style scoped>
.policy-converge-command {
  width: 100%;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  overflow: hidden;
}
.hit-converge-cmd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-lighter);
}
.hit-converge-panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.hit-converge-cmd-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}
.hit-converge-cmd-body {
  flex: 1;
  padding: 8px;
  min-height: 0;
}
.hit-converge-cmd-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-light);
}
.hit-converge-cmd-text :deep(textarea) {
  font-family: 'SF Mono', 'Monaco', 'Menlo', 'Consolas', monospace;
  font-size: 12px;
  line-height: 1.5;
  background: #1e1e1e;
  color: #d4d4d4;
  border-radius: 4px;
}
</style>
