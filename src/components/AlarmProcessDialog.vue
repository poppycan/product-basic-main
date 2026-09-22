<script setup lang="ts">
/**
 * 告警处理弹窗 — 加白/事件确认 + 批量处理同类告警
 */
import { computed, ref, watch } from 'vue';
import {
  ElDialog,
  ElButton,
  ElRadio,
  ElRadioGroup,
  ElDatePicker,
  ElInput,
  ElForm,
  ElFormItem,
  ElMessage,
} from 'element-plus';
import type { AlarmEvent, ProcessType } from '@/types/alarm-center';

defineOptions({ name: 'AlarmProcessDialog' });

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    row: AlarmEvent | null;
  }>(),
  { modelValue: false, row: null },
);

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'submit': [payload: {
    row: AlarmEvent;
    processType: ProcessType;
    processSameAlert: 'yes' | 'no';
    sameAlertTimeRange: [Date, Date] | null;
    processInfo: string;
  }];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
});

// ---- 表单状态 ----
const processType = ref<ProcessType | ''>('');
const processSameAlert = ref<'yes' | 'no'>('no');
const sameAlertTimeRange = ref<[Date, Date] | null>(null);
const processInfo = ref('');
const submitting = ref(false);

// 时段查询（mock）
const sameAlertCount = ref<number | null>(null);
const sameAlertCountLoading = ref(false);

// 弹窗打开时重置
watch(visible, (v) => {
  if (v) {
    processType.value = '';
    processSameAlert.value = 'no';
    sameAlertTimeRange.value = null;
    processInfo.value = '';
    sameAlertCount.value = null;
    submitting.value = false;
  }
});

// 时段变更时查询相同告警数量
watch(sameAlertTimeRange, async (range) => {
  if (!range || !range[0] || !range[1]) {
    sameAlertCount.value = null;
    return;
  }
  sameAlertCountLoading.value = true;
  try {
    // Mock: 模拟查询延迟
    await new Promise((r) => setTimeout(r, 500));
    sameAlertCount.value = Math.floor(Math.random() * 50);
  } catch {
    sameAlertCount.value = null;
  } finally {
    sameAlertCountLoading.value = false;
  }
});

// 表单校验
function validate(): boolean {
  if (!processType.value) {
    ElMessage.warning('请选择处理方式');
    return false;
  }
  if (!processSameAlert.value) {
    ElMessage.warning('请选择是否处理相同告警');
    return false;
  }
  if (processSameAlert.value === 'yes') {
    if (!sameAlertTimeRange.value || !sameAlertTimeRange.value[0] || !sameAlertTimeRange.value[1]) {
      ElMessage.warning('请选择相同告警时段');
      return false;
    }
  }
  if (processInfo.value.length > 128) {
    ElMessage.warning('处理信息不能超过128个字符');
    return false;
  }
  return true;
}

async function handleSubmit() {
  if (!validate() || !props.row) return;
  submitting.value = true;
  try {
    emit('submit', {
      row: props.row,
      processType: processType.value as ProcessType,
      processSameAlert: processSameAlert.value,
      sameAlertTimeRange: processSameAlert.value === 'yes' ? sameAlertTimeRange.value : null,
      processInfo: processInfo.value,
    });
    visible.value = false;
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <ElDialog
    v-model="visible"
    title="告警处理"
    width="520px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <template v-if="row">
      <!-- 告警摘要 -->
      <div class="alarm-process__summary">
        <div class="alarm-process__summary-item">
          <span class="alarm-process__summary-label">告警名称：</span>
          <span>{{ row.name || row.categoryLabel }}</span>
        </div>
        <div class="alarm-process__summary-item">
          <span class="alarm-process__summary-label">类型：</span>
          <span>{{ row.categoryLabel }} / {{ row.subCategoryLabel }}</span>
        </div>
        <div class="alarm-process__summary-item">
          <span class="alarm-process__summary-label">等级：</span>
          <span>{{ row.level === 'high' ? '高' : row.level === 'medium' ? '中' : '低' }}</span>
        </div>
      </div>

      <ElForm label-position="top" class="alarm-process__form">
        <!-- 处理方式 -->
        <ElFormItem label="处理方式" required>
          <ElRadioGroup v-model="processType">
            <ElRadio value="whitelist">加白</ElRadio>
            <ElRadio value="event_confirm">事件确认</ElRadio>
          </ElRadioGroup>
        </ElFormItem>

        <!-- 处理相同告警 -->
        <ElFormItem label="处理相同告警" required>
          <ElRadioGroup v-model="processSameAlert">
            <ElRadio value="no">否</ElRadio>
            <ElRadio value="yes">是</ElRadio>
          </ElRadioGroup>
        </ElFormItem>

        <!-- 相同告警时段（条件展示） -->
        <template v-if="processSameAlert === 'yes'">
          <ElFormItem label="相同告警时段" required>
            <ElDatePicker
              v-model="sameAlertTimeRange"
              type="datetimerange"
              range-separator="至"
              start-placeholder="起始时间"
              end-placeholder="结束时间"
              format="YYYY-MM-DD HH:mm:ss"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 100%"
            />
          </ElFormItem>

          <!-- 相同告警数量反馈 -->
          <div v-if="sameAlertTimeRange?.[0] && sameAlertTimeRange?.[1]" class="alarm-process__count-feedback">
            <span v-if="sameAlertCountLoading">查询中...</span>
            <span v-else-if="sameAlertCount !== null">
              该时段相同告警数量：<strong>{{ sameAlertCount }}</strong> 条
            </span>
            <span v-else class="alarm-process__count-error">查询失败</span>
          </div>
        </template>

        <!-- 处理信息 -->
        <ElFormItem label="处理信息">
          <ElInput
            v-model="processInfo"
            type="textarea"
            :rows="3"
            maxlength="128"
            show-word-limit
            placeholder="请输入处理信息（非必填，最多128字符）"
          />
        </ElFormItem>
      </ElForm>
    </template>

    <template #footer>
      <div class="alarm-process__footer">
        <ElButton @click="visible = false">取消</ElButton>
        <ElButton type="primary" :loading="submitting" @click="handleSubmit">确定</ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
.alarm-process__summary {
  background: var(--el-fill-color-light);
  border-radius: 6px;
  padding: 10px 14px;
  margin-bottom: 16px;
}

.alarm-process__summary-item {
  font-size: 13px;
  line-height: 22px;
}

.alarm-process__summary-label {
  color: var(--el-text-color-secondary);
}

.alarm-process__form {
  margin-top: 4px;
}

.alarm-process__count-feedback {
  padding: 8px 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.alarm-process__count-error {
  color: var(--el-color-danger);
}

.alarm-process__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
