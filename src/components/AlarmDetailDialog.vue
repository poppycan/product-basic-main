<script setup lang="ts">
/**
 * 告警明细弹窗 — 展示单条告警的完整信息
 * 底部按钮根据状态区分：待处理→处理/关闭；已处理（加白）→取消加白/重新处理/查看处理记录/关闭
 */
import { computed } from 'vue';
import {
  ElDialog,
  ElButton,
  ElTag,
  ElMessageBox,
} from 'element-plus';
import {
  WarningFilled,
} from '@element-plus/icons-vue';
import type { AlarmEvent, AlarmLevel } from '@/types/alarm-center';

defineOptions({ name: 'AlarmDetailDialog' });

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    row: AlarmEvent | null;
  }>(),
  { modelValue: false, row: null },
);

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'process': [row: AlarmEvent];
  'cancel-whitelist': [row: AlarmEvent];
  'reprocess': [row: AlarmEvent];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
});

const levelMeta = computed(() => {
  const map: Record<AlarmLevel, { label: string; color: string; icon: typeof WarningFilled }> = {
    high: { label: '高', color: '#F56C6C', icon: WarningFilled },
    medium: { label: '中', color: '#E6A23C', icon: WarningFilled },
    low: { label: '低', color: '#409EFF', icon: WarningFilled },
  };
  return map[props.row?.level ?? 'low'];
});

const showCancelWhitelist = computed(
  () => props.row?.status === 'processed' && props.row?.processType === 'whitelist',
);

function handleProcess() {
  if (props.row) emit('process', props.row);
}

function handleReprocess() {
  if (props.row) emit('reprocess', props.row);
}

function handleCancelWhitelist() {
  ElMessageBox.confirm(
    '确定取消该告警的加白状态？取消后告警将恢复为待处理。',
    '取消加白确认',
    { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
  )
    .then(() => {
      if (props.row) emit('cancel-whitelist', props.row);
    })
    .catch(() => {});
}

</script>

<template>
  <ElDialog
    v-model="visible"
    title="告警明细"
    width="800px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <template v-if="row">
      <!-- ═══ 告警信息头 — 等级 + 告警内容 着重显示 ═══ -->
      <div class="alarm-detail__hero">
        <div class="alarm-detail__hero-level">
          <ElTag
            :color="levelMeta.color"
            :style="{ color: '#fff', border: 'none' }"
            size="large"
          >
            <span style="font-size: 14px; font-weight: 700">{{ levelMeta.label }}</span>
          </ElTag>
        </div>
        <div class="alarm-detail__hero-content">
          <div class="alarm-detail__hero-text">{{ row.content }}</div>
          <div class="alarm-detail__hero-meta">
            <span>{{ row.name || row.categoryLabel }}</span>
            <span class="alarm-detail__hero-sep">|</span>
            <span>{{ row.time }}</span>
          </div>
        </div>
      </div>

      <!-- 基本信息区 -->
      <div class="alarm-detail__section">
        <div class="alarm-detail__section-title">基本信息</div>
        <div class="alarm-detail__grid">
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">告警名称</span>
            <span class="alarm-detail__value">{{ row.name || row.categoryLabel }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">类型</span>
            <span class="alarm-detail__value">{{ row.categoryLabel }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">子类型</span>
            <span class="alarm-detail__value">{{ row.subCategoryLabel }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">状态</span>
            <ElTag :type="row.status === 'pending' ? 'warning' : 'success'" size="small">
              {{ row.status === 'pending' ? '待处理' : '已处理' }}
            </ElTag>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">时间</span>
            <span class="alarm-detail__value">{{ row.time }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">次数</span>
            <span class="alarm-detail__value">{{ row.count }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">设备类型</span>
            <span class="alarm-detail__value">{{ row.deviceType }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">设备名称</span>
            <span class="alarm-detail__value">{{ row.deviceName }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">关联应用</span>
            <span class="alarm-detail__value">{{ row.relatedApp || '-' }}</span>
          </div>
        </div>
      </div>

      <!-- 会话信息区 -->
      <div v-if="row.srcIp" class="alarm-detail__section">
        <div class="alarm-detail__section-title">会话信息</div>
        <div class="alarm-detail__grid">
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">源IP</span>
            <span class="alarm-detail__value">{{ row.srcIp }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">目的IP</span>
            <span class="alarm-detail__value">{{ row.dstIp }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">目的端口</span>
            <span class="alarm-detail__value">{{ row.dstPort }}</span>
          </div>
        </div>
      </div>

      <!-- 处理信息区（已处理时展示） -->
      <div v-if="row.status === 'processed'" class="alarm-detail__section">
        <div class="alarm-detail__section-title">处理信息</div>
        <div class="alarm-detail__grid">
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">处理方式</span>
            <span class="alarm-detail__value">
              {{ row.processType === 'whitelist' ? '加白' : row.processType === 'event_confirm' ? '事件确认' : '-' }}
            </span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">处理人</span>
            <span class="alarm-detail__value">{{ row.processor }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">处理时间</span>
            <span class="alarm-detail__value">{{ row.processTime }}</span>
          </div>
          <div class="alarm-detail__field">
            <span class="alarm-detail__label">处理备注</span>
            <span class="alarm-detail__value">{{ row.processRemark || '-' }}</span>
          </div>
        </div>
      </div>
    </template>

    <!-- 底部按钮 -->
    <template #footer>
      <div class="alarm-detail__footer">
        <!-- 待处理：处理 + 关闭 -->
        <template v-if="row?.status === 'pending'">
          <ElButton type="primary" @click="handleProcess">处理</ElButton>
          <ElButton @click="visible = false">关闭</ElButton>
        </template>

        <!-- 已处理（加白）：取消加白 + 重新处理 + 查看处理记录 + 关闭 -->
        <template v-else-if="row?.status === 'processed'">
          <ElButton v-if="showCancelWhitelist" type="warning" plain @click="handleCancelWhitelist">
            取消加白
          </ElButton>
          <ElButton type="primary" plain @click="handleReprocess">重新处理</ElButton>
          <ElButton @click="visible = false">关闭</ElButton>
        </template>

        <!-- 兜底 -->
        <template v-else>
          <ElButton @click="visible = false">关闭</ElButton>
        </template>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
/* ═══ 告警信息头 — 着重显示 ═══ */
.alarm-detail__hero {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  padding: 16px 20px;
  margin-bottom: 16px;
  background: var(--el-fill-color-lighter);
  border-radius: 8px;
  border-left: 4px solid v-bind('levelMeta.color');
}

.alarm-detail__hero-level {
  flex-shrink: 0;
  padding-top: 2px;
}

.alarm-detail__hero-content {
  flex: 1;
  min-width: 0;
}

.alarm-detail__hero-text {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.5;
  word-break: break-word;
}

.alarm-detail__hero-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.alarm-detail__hero-sep {
  color: var(--el-border-color);
}

.alarm-detail__section {
  margin-bottom: 16px;
}

.alarm-detail__section-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
}

.alarm-detail__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 24px;
}

.alarm-detail__field {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.alarm-detail__label {
  flex-shrink: 0;
  width: 70px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.alarm-detail__value {
  color: var(--el-text-color-primary);
  font-size: 13px;
  word-break: break-all;
}

.alarm-detail__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
