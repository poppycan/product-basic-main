<script setup lang="ts">
import { computed } from 'vue';
import { Clock, Edit } from '@element-plus/icons-vue';
import type { PolicyConverge } from '@/composables/usePolicyConverge';
import type { ConvergeActionType } from '@/utils/converge-engine';

const props = defineProps<{
  converge: PolicyConverge;
}>();

const {
  convergeTimeRange,
  convergeCustomRange,
  convergeAnalyzed,
  convergeData,
  convergePolicyName,
  convergeSrcFormat,
  convergeDstFormat,
  convergePortChecked,
  convergeSrcRows,
  convergeDstRows,
  convergePortRows,
  formatHitCount,
  getHitRateTagType,
  getHitRateClass,
  openConvergeEdit,
  onConvergeActionChange,
  getConvergeActionLabel,
  generateConvergeCommand,
  convergeWarnVisible,
  convergeWarnMessage,
  onConvergeWarnContinue,
  onConvergeWarnCancel,
  convergeEditVisible,
  convergeEditTempValue,
  convergeEditError,
  confirmConvergeEdit,
  cancelConvergeEdit,
} = props.converge;

/** 采集时间范围预设选项（枚举不变，仅展示/交互升级） */
const convergeTimeRangeOptions = [
  { label: '今日', value: 'today' },
  { label: '最近7天', value: '7d' },
  { label: '最近1个月', value: '1m' },
  { label: '最近3个月', value: '3m' },
  { label: '最近6个月', value: '6m' },
  { label: '最近1年', value: '1y' },
  { label: '自定义', value: 'custom' },
] as const;

type ConvergePresetKey = Exclude<(typeof convergeTimeRangeOptions)[number]['value'], 'custom'>;

/** 预设天数（今日为 0） */
const CONVERGE_PRESET_DAYS: Record<ConvergePresetKey, number> = {
  today: 0,
  '7d': 7,
  '1m': 30,
  '3m': 90,
  '6m': 180,
  '1y': 365,
};

/** 格式化为 YYYY-MM-DD */
function formatDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 计算预设对应的日期范围（相对当前时间） */
function computeConvergePresetRange(key: ConvergePresetKey): [string, string] {
  const end = new Date();
  const start = new Date();
  if (key === 'today') {
    start.setHours(0, 0, 0, 0);
  } else {
    start.setDate(start.getDate() - CONVERGE_PRESET_DAYS[key]);
  }
  return [formatDate(start), formatDate(end)];
}

/** 日期范围展示值：预设 → 计算值；自定义 → 手动选择值 */
const convergeDisplayRange = computed<[string, string] | null>(() => {
  if (convergeTimeRange.value === 'custom') return convergeCustomRange.value;
  return computeConvergePresetRange(convergeTimeRange.value);
});

/** 打开日期面板 → 切换为自定义并带入当前预设范围 */
function handleConvergeDateVisible(visible: boolean) {
  if (visible && convergeTimeRange.value !== 'custom') {
    convergeCustomRange.value = computeConvergePresetRange(convergeTimeRange.value);
    convergeTimeRange.value = 'custom';
  }
}

/** 自定义日期范围变更 */
function handleConvergeCustomRangeChange(val: [string, string] | null) {
  convergeCustomRange.value = val;
}
</script>

<template>
  <div class="policy-converge-info">
    <!-- 采集时间范围 -->
    <div class="hit-converge-config">
      <div class="hit-converge-config-row">
        <ElTooltip content="采集时间范围" placement="top" :show-after="200">
          <ElIcon class="hit-converge-config-icon"><Clock /></ElIcon>
        </ElTooltip>
        <div class="hit-converge-time-group">
          <ElSelect v-model="convergeTimeRange" size="small" class="hit-converge-time-select">
            <ElOption
              v-for="opt in convergeTimeRangeOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
          <span class="hit-converge-time-divider" />
          <ElDatePicker
            :model-value="convergeDisplayRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始"
            end-placeholder="结束"
            size="small"
            format="YYYY-MM-DD"
            value-format="YYYY-MM-DD"
            :clearable="false"
            class="hit-converge-time-date"
            @visible-change="handleConvergeDateVisible"
            @update:model-value="handleConvergeCustomRangeChange"
          />
        </div>
      </div>
      <div v-if="convergeAnalyzed && convergeData" class="hit-converge-suggestion">
        {{ convergeData.convergeSuggestion }}
      </div>
    </div>

    <!-- 策略收敛信息 -->
    <div class="hit-converge-block">
      <div class="hit-converge-block-header">
        <span class="hit-converge-block-title">策略收敛</span>
        <span class="hit-converge-block-stats">
          <ElTag size="small" :type="getHitRateTagType(convergeData?.policyHitRate)">命中率：{{ convergeData?.policyHitRate ?? '-' }}%</ElTag>
          <ElTag size="small" :type="(convergeData?.policyHitCount ?? 0) > 0 ? undefined : 'info'">命中数：{{ formatHitCount(convergeData?.policyHitCount) || '-' }}</ElTag>
        </span>
      </div>
      <template v-if="convergeAnalyzed && convergeData">
        <div class="hit-converge-compare">
          <div class="hit-converge-policy-name-row">
            <span class="hit-converge-policy-name-label">收敛策略名称</span>
            <ElInput v-model="convergePolicyName" size="small" placeholder="收敛策略名称" class="hit-converge-policy-name-input" @input="generateConvergeCommand" />
          </div>

          <!-- 源IP -->
          <div class="hit-converge-compare-row">
            <div class="hit-converge-compare-header">
              <span class="hit-converge-compare-label"><span class="hit-converge-dim-name">源IP</span>（命中率<span :class="getHitRateClass(convergeData.srcHitRate)">{{ convergeData.srcHitRate != null ? convergeData.srcHitRate + '%' : '—' }}</span>）</span>
              <template v-if="convergeData.srcHitRate === 100">
                <ElTag size="small" type="success" class="converge-no-need-tag">无需收敛</ElTag>
              </template>
              <span v-else-if="(convergeData.srcHitCount ?? 0) > 0" class="hit-converge-compare-actions">
                <label class="converge-radio-label" :class="{ 'is-checked': convergeSrcFormat === 'mask' }" @click="convergeSrcFormat = 'mask'"><span class="converge-radio-dot"></span>按掩码收敛</label>
                <label class="converge-radio-label" :class="{ 'is-checked': convergeSrcFormat === 'ip' }" @click="convergeSrcFormat = 'ip'"><span class="converge-radio-dot"></span>按IP收敛</label>
                <label class="converge-radio-label converge-radio-label--none" :class="{ 'is-checked': convergeSrcFormat === 'none' }" @click="convergeSrcFormat = 'none'"><span class="converge-radio-dot"></span>不收敛</label>
              </span>
            </div>
            <template v-if="convergeData.srcHitRate !== 100 && convergeSrcFormat !== 'none' && convergeSrcRows.length > 0">
              <div class="converge-items-wrap converge-items-wrap--v4">
                <div class="converge-items-header converge-items-header--v4">
                  <span class="converge-items-cell converge-items-cell--name">原始信息</span>
                  <span class="converge-items-cell converge-items-cell--unhit">未命中IP</span>
                  <span class="converge-items-cell converge-items-cell--hit">命中IP</span>
                  <span class="converge-items-cell converge-items-cell--action">收敛类型</span>
                  <span class="converge-items-cell converge-items-cell--objname">新增对象名称</span>
                  <span class="converge-items-cell converge-items-cell--convval">收敛后IP</span>
                </div>
                <div v-for="row in convergeSrcRows" :key="row.originalValue + (row.isObject ? '-obj' : '-nonobj')" class="converge-items-row converge-items-row--v4" :class="'converge-items-row--' + row.hitStatus">
                  <span class="converge-items-cell converge-items-cell--name" :title="row.originalValue">{{ row.originalValue }}</span>
                  <span class="converge-items-cell converge-items-cell--unhit" :title="row.unhitValues.join(', ')">
                    <span v-if="row.unhitValues.length === 0 && row.hitStatus !== 'partial'" class="converge-empty-cell">—</span>
                    <span v-else-if="row.unhitValues.length > 0" class="converge-unhit-text">{{ row.unhitValues.join(', ') }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--hit" :title="row.hitValues.join(', ')">
                    <span v-if="row.hitStatus === 'none'" class="converge-empty-cell">—</span>
                    <span v-else class="converge-hit-text">{{ row.hitValues.join(', ') }}</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--action">
                    <ElSelect
                      :model-value="row.convergeAction"
                      size="small"
                      class="converge-action-select"
                      :disabled="row.availableActions.length <= 1"
                      @update:model-value="(val: ConvergeActionType) => onConvergeActionChange(row, val, 'src')"
                    >
                      <ElOption v-for="act in row.availableActions" :key="act" :label="getConvergeActionLabel(act, false)" :value="act" />
                    </ElSelect>
                  </span>
                  <span class="converge-items-cell converge-items-cell--objname" :title="row.newObjectName">
                    <span v-if="row.objectNameEditable" class="converge-editable-cell">
                      <span class="converge-readonly-text">{{ row.newObjectName }}</span>
                      <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'name', 'src')"><Edit /></ElIcon>
                    </span>
                    <span v-else-if="row.newObjectName" class="converge-readonly-text">{{ row.newObjectName }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--convval" :title="row.convergedValue">
                    <span v-if="row.convergedValueEditable" class="converge-editable-cell">
                      <span class="converge-readonly-text">{{ row.convergedValue }}</span>
                      <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'value', 'src')"><Edit /></ElIcon>
                    </span>
                    <span v-else-if="row.convergedValue" class="converge-readonly-text">{{ row.convergedValue }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                </div>
              </div>
            </template>
          </div>

          <!-- 目的IP -->
          <div class="hit-converge-compare-row">
            <div class="hit-converge-compare-header">
              <span class="hit-converge-compare-label"><span class="hit-converge-dim-name">目的IP</span>（命中率<span :class="getHitRateClass(convergeData.dstHitRate)">{{ convergeData.dstHitRate != null ? convergeData.dstHitRate + '%' : '—' }}</span>）</span>
              <template v-if="convergeData.dstHitRate === 100">
                <ElTag size="small" type="success" class="converge-no-need-tag">无需收敛</ElTag>
              </template>
              <span v-else-if="(convergeData.dstHitCount ?? 0) > 0" class="hit-converge-compare-actions">
                <label class="converge-radio-label" :class="{ 'is-checked': convergeDstFormat === 'mask' }" @click="convergeDstFormat = 'mask'"><span class="converge-radio-dot"></span>按掩码收敛</label>
                <label class="converge-radio-label" :class="{ 'is-checked': convergeDstFormat === 'ip' }" @click="convergeDstFormat = 'ip'"><span class="converge-radio-dot"></span>按IP收敛</label>
                <label class="converge-radio-label converge-radio-label--none" :class="{ 'is-checked': convergeDstFormat === 'none' }" @click="convergeDstFormat = 'none'"><span class="converge-radio-dot"></span>不收敛</label>
              </span>
            </div>
            <template v-if="convergeData.dstHitRate !== 100 && convergeDstFormat !== 'none' && convergeDstRows.length > 0">
              <div class="converge-items-wrap converge-items-wrap--v4">
                <div class="converge-items-header converge-items-header--v4">
                  <span class="converge-items-cell converge-items-cell--name">原始信息</span>
                  <span class="converge-items-cell converge-items-cell--unhit">未命中IP</span>
                  <span class="converge-items-cell converge-items-cell--hit">命中IP</span>
                  <span class="converge-items-cell converge-items-cell--action">收敛类型</span>
                  <span class="converge-items-cell converge-items-cell--objname">新增对象名称</span>
                  <span class="converge-items-cell converge-items-cell--convval">收敛后IP</span>
                </div>
                <div v-for="row in convergeDstRows" :key="row.originalValue + (row.isObject ? '-obj' : '-nonobj')" class="converge-items-row converge-items-row--v4" :class="'converge-items-row--' + row.hitStatus">
                  <span class="converge-items-cell converge-items-cell--name" :title="row.originalValue">{{ row.originalValue }}</span>
                  <span class="converge-items-cell converge-items-cell--unhit" :title="row.unhitValues.join(', ')">
                    <span v-if="row.unhitValues.length === 0 && row.hitStatus !== 'partial'" class="converge-empty-cell">—</span>
                    <span v-else-if="row.unhitValues.length > 0" class="converge-unhit-text">{{ row.unhitValues.join(', ') }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--hit" :title="row.hitValues.join(', ')">
                    <span v-if="row.hitStatus === 'none'" class="converge-empty-cell">—</span>
                    <span v-else class="converge-hit-text">{{ row.hitValues.join(', ') }}</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--action">
                    <ElSelect
                      :model-value="row.convergeAction"
                      size="small"
                      class="converge-action-select"
                      :disabled="row.availableActions.length <= 1"
                      @update:model-value="(val: ConvergeActionType) => onConvergeActionChange(row, val, 'dst')"
                    >
                      <ElOption v-for="act in row.availableActions" :key="act" :label="getConvergeActionLabel(act, false)" :value="act" />
                    </ElSelect>
                  </span>
                  <span class="converge-items-cell converge-items-cell--objname" :title="row.newObjectName">
                    <span v-if="row.objectNameEditable" class="converge-editable-cell">
                      <span class="converge-readonly-text">{{ row.newObjectName }}</span>
                      <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'name', 'dst')"><Edit /></ElIcon>
                    </span>
                    <span v-else-if="row.newObjectName" class="converge-readonly-text">{{ row.newObjectName }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--convval" :title="row.convergedValue">
                    <span v-if="row.convergedValueEditable" class="converge-editable-cell">
                      <span class="converge-readonly-text">{{ row.convergedValue }}</span>
                      <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'value', 'dst')"><Edit /></ElIcon>
                    </span>
                    <span v-else-if="row.convergedValue" class="converge-readonly-text">{{ row.convergedValue }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                </div>
              </div>
            </template>
          </div>

          <!-- 目的端口 -->
          <div class="hit-converge-compare-row">
            <div class="hit-converge-compare-header">
              <span class="hit-converge-compare-label"><span class="hit-converge-dim-name">目的端口</span>（命中率<span :class="getHitRateClass(convergeData.dstPortHitRate)">{{ convergeData.dstPortHitRate != null ? convergeData.dstPortHitRate + '%' : '—' }}</span>）</span>
              <template v-if="convergeData.dstPortHitRate === 100">
                <ElTag size="small" type="success" class="converge-no-need-tag">无需收敛</ElTag>
              </template>
              <span v-else-if="(convergeData.dstPortHitCount ?? 0) > 0" class="hit-converge-compare-actions">
                <label class="converge-radio-label" :class="{ 'is-checked': convergePortChecked }" @click="convergePortChecked = true"><span class="converge-radio-dot"></span>收敛端口</label>
                <label class="converge-radio-label converge-radio-label--none" :class="{ 'is-checked': !convergePortChecked }" @click="convergePortChecked = false"><span class="converge-radio-dot"></span>不收敛</label>
              </span>
            </div>
            <template v-if="convergeData.dstPortHitRate !== 100 && convergePortChecked && convergePortRows.length > 0">
              <div class="converge-items-wrap converge-items-wrap--v4">
                <div class="converge-items-header converge-items-header--v4">
                  <span class="converge-items-cell converge-items-cell--name">原始信息</span>
                  <span class="converge-items-cell converge-items-cell--unhit">未命中端口</span>
                  <span class="converge-items-cell converge-items-cell--hit">命中端口</span>
                  <span class="converge-items-cell converge-items-cell--action">收敛类型</span>
                  <span class="converge-items-cell converge-items-cell--objname">新增对象名称</span>
                  <span class="converge-items-cell converge-items-cell--convval">收敛后端口</span>
                </div>
                <div v-for="row in convergePortRows" :key="row.originalValue + (row.isObject ? '-obj' : '-nonobj')" class="converge-items-row converge-items-row--v4" :class="'converge-items-row--' + row.hitStatus">
                  <span class="converge-items-cell converge-items-cell--name" :title="row.originalValue">{{ row.originalValue }}</span>
                  <span class="converge-items-cell converge-items-cell--unhit" :title="row.unhitValues.join(', ')">
                    <span v-if="row.unhitValues.length === 0 && row.hitStatus !== 'partial'" class="converge-empty-cell">—</span>
                    <span v-else-if="row.unhitValues.length > 0" class="converge-unhit-text">{{ row.unhitValues.join(', ') }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--hit" :title="row.hitValues.join(', ')">
                    <span v-if="row.hitStatus === 'none'" class="converge-empty-cell">—</span>
                    <span v-else class="converge-hit-text">{{ row.hitValues.join(', ') }}</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--action">
                    <ElSelect
                      :model-value="row.convergeAction"
                      size="small"
                      class="converge-action-select"
                      :disabled="row.availableActions.length <= 1"
                      @update:model-value="(val: ConvergeActionType) => onConvergeActionChange(row, val, 'port')"
                    >
                      <ElOption v-for="act in row.availableActions" :key="act" :label="getConvergeActionLabel(act, true)" :value="act" />
                    </ElSelect>
                  </span>
                  <span class="converge-items-cell converge-items-cell--objname" :title="row.newObjectName">
                    <span v-if="row.objectNameEditable" class="converge-editable-cell">
                      <span class="converge-readonly-text">{{ row.newObjectName }}</span>
                      <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'name', 'port')"><Edit /></ElIcon>
                    </span>
                    <span v-else-if="row.newObjectName" class="converge-readonly-text">{{ row.newObjectName }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                  <span class="converge-items-cell converge-items-cell--convval" :title="row.convergedValue">
                    <span v-if="row.convergedValueEditable" class="converge-editable-cell">
                      <span class="converge-readonly-text">{{ row.convergedValue }}</span>
                      <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'value', 'port')"><Edit /></ElIcon>
                    </span>
                    <span v-else-if="row.convergedValue" class="converge-readonly-text">{{ row.convergedValue }}</span>
                    <span v-else class="converge-empty-cell">—</span>
                  </span>
                </div>
              </div>
            </template>
          </div>
        </div>
        <div class="hit-converge-confirm-row">
          <ElButton size="small" type="primary" @click="generateConvergeCommand()">更新配置命令</ElButton>
        </div>
      </template>
    </div>

    <!-- 对象引用检查警示弹窗 -->
    <ElDialog v-model="convergeWarnVisible" title="操作风险警示" width="520px" class="converge-warn-dialog" :close-on-click-modal="false" append-to-body>
      <div class="converge-warn-body">
        <ElAlert type="error" :closable="false" show-icon>
          <template #title>
            <div style="white-space: pre-line;">{{ convergeWarnMessage }}</div>
          </template>
        </ElAlert>
      </div>
      <template #footer>
        <div class="converge-warn-footer">
          <ElButton type="danger" @click="onConvergeWarnContinue">继续下发</ElButton>
          <ElButton @click="onConvergeWarnCancel">取消下发</ElButton>
        </div>
      </template>
    </ElDialog>

    <!-- 收敛编辑弹窗 -->
    <ElDialog v-model="convergeEditVisible" title="编辑" width="400px" class="converge-edit-dialog" :close-on-click-modal="false" append-to-body @close="cancelConvergeEdit">
      <div class="converge-edit-body">
        <ElInput v-model="convergeEditTempValue" type="textarea" :rows="3" size="small" placeholder="输入值" />
        <div v-if="convergeEditError" class="converge-edit-error">{{ convergeEditError }}</div>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <ElButton type="primary" @click="confirmConvergeEdit">确定</ElButton>
          <ElButton @click="cancelConvergeEdit">取消</ElButton>
        </div>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.policy-converge-info {
  width: 100%;
  min-width: 0;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.hit-converge-config {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 8px 14px;
  background: var(--el-fill-color-lighter);
  flex-shrink: 0;
}
.hit-converge-config-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  overflow: hidden;
}
.hit-converge-config-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.hit-converge-config-icon {
  color: var(--el-text-color-secondary);
  cursor: help;
  flex-shrink: 0;
  font-size: 15px;
}
.hit-converge-time-select {
  width: 130px;
  flex-shrink: 0;
}
/* 时间范围：预设下拉 + 日期范围 输入组一体化 */
.hit-converge-time-group {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  background: var(--el-fill-color-blank);
  border-radius: var(--el-border-radius-base, 4px);
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  transition: var(--el-transition-duration);
}
.hit-converge-time-group:hover {
  box-shadow: 0 0 0 1px var(--el-border-color-hover) inset;
}
.hit-converge-time-group:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}
.hit-converge-time-divider {
  width: 1px;
  height: 14px;
  flex-shrink: 0;
  background: var(--el-border-color);
}
.hit-converge-time-group :deep(.el-select__wrapper) {
  box-shadow: none;
  background: transparent;
  border-radius: var(--el-border-radius-base, 4px) 0 0 var(--el-border-radius-base, 4px);
}
.hit-converge-time-group :deep(.el-date-editor) {
  box-shadow: none;
  background: transparent;
  border-radius: 0 var(--el-border-radius-base, 4px) var(--el-border-radius-base, 4px) 0;
  flex: 0 0 auto;
  width: 230px;
}
.hit-converge-block {
  flex: 1;
  min-height: 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
.hit-converge-block-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  flex-wrap: wrap;
  gap: 4px;
}
.hit-converge-block-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.hit-converge-block-stats {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.hit-converge-compare-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 12px;
}
.hit-converge-compare-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin-left: auto;
}
.converge-radio-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  padding: 2px 6px;
  border-radius: 4px;
  transition: color 0.15s, background 0.15s;
}
.converge-radio-label:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.converge-no-need-tag {
  margin-left: 8px;
  flex-shrink: 0;
}
.converge-radio-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid var(--el-border-color);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: border-color 0.15s, background 0.15s;
}
.converge-radio-label.is-checked .converge-radio-dot {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
}
.converge-radio-label.is-checked .converge-radio-dot::after {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #fff;
}
.converge-radio-label.is-checked {
  color: var(--el-color-primary);
  font-weight: 600;
}
.converge-radio-label--none.is-checked {
  color: var(--el-text-color-placeholder);
  font-weight: 400;
}
.converge-radio-label--none.is-checked .converge-radio-dot {
  border-color: var(--el-text-color-placeholder);
  background: var(--el-text-color-placeholder);
}
.hit-converge-confirm-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-light);
  position: sticky;
  bottom: 0;
  background: var(--el-fill-color-blank, #fff);
  z-index: 2;
}
.hit-converge-compare {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 6px 0;
  font-size: 12px;
}
.hit-converge-policy-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-light);
}
.hit-converge-policy-name-label {
  flex-shrink: 0;
  color: var(--el-text-color-regular);
}
.hit-converge-policy-name-input {
  width: 260px;
}
.hit-converge-compare-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 6px 0;
  border-bottom: 1px dashed var(--el-border-color-light);
}
.hit-converge-compare-row:last-child {
  border-bottom: none;
}
.hit-converge-compare-label {
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
.hit-converge-dim-name {
  color: var(--el-text-color-primary);
  font-weight: 700;
}
.hit-converge-suggestion {
  margin-top: 8px;
  padding: 6px 10px;
  font-size: 12px;
  color: var(--el-color-warning-dark-2);
  background: var(--el-color-warning-light-9);
  border-radius: 4px;
  line-height: 1.5;
}
.converge-items-wrap {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
  margin-top: 4px;
}
.converge-items-header {
  display: flex;
  background: var(--el-fill-color-light);
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  border-bottom: 1px solid var(--el-border-color-light);
  padding: 4px 8px;
}
.converge-items-row {
  display: flex;
  font-size: 11px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding: 4px 8px;
  align-items: center;
  min-height: 30px;
}
.converge-items-row:last-child {
  border-bottom: none;
}
.converge-items-cell {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0 4px;
}
.converge-items-cell--name {
  flex: 1.5;
  font-family: monospace;
  font-size: 11px;
}
.converge-items-row--v4 {
  min-height: 36px;
  gap: 2px;
}
.converge-items-cell--unhit {
  flex: 1.2;
  display: flex;
  align-items: center;
  font-family: monospace;
  font-size: 11px;
  color: var(--el-text-color-regular);
}
.converge-items-cell--hit {
  flex: 1.2;
  display: flex;
  align-items: center;
  font-family: monospace;
  font-size: 11px;
  color: var(--el-color-success);
}
.converge-items-cell--action {
  flex: 0 0 140px;
  display: flex;
  align-items: center;
}
.converge-items-cell--objname {
  flex: 1.2;
  display: flex;
  align-items: center;
  min-width: 80px;
}
.converge-items-cell--convval {
  flex: 1.2;
  display: flex;
  align-items: center;
  min-width: 80px;
}
.converge-readonly-text {
  font-family: monospace;
  font-size: 11px;
  color: var(--el-text-color-regular);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.converge-empty-cell {
  color: var(--el-text-color-placeholder);
  font-size: 11px;
}
.converge-unhit-text {
  color: var(--el-text-color-regular);
  font-family: monospace;
  font-size: 11px;
  word-break: break-all;
}
.converge-hit-text {
  color: var(--el-color-success);
  font-family: monospace;
  font-size: 11px;
  word-break: break-all;
}
.converge-action-select {
  width: 100%;
}
.converge-action-select :deep(.el-select__wrapper) {
  padding: 0 4px;
  min-height: 24px;
  box-shadow: none !important;
}
.converge-action-select :deep(.el-select__placeholder) {
  font-size: 11px;
}
.converge-action-select :deep(.el-select__selected-item) {
  font-size: 11px;
}
.converge-editable-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}
.converge-edit-icon {
  cursor: pointer;
  color: var(--el-color-primary);
  flex-shrink: 0;
  opacity: 0.6;
  transition: opacity 0.15s;
}
.converge-edit-icon:hover {
  opacity: 1;
}
.converge-edit-body {
  padding: 8px 0;
}
.converge-edit-error {
  color: var(--el-color-danger);
  font-size: 12px;
  margin-top: 4px;
}
.converge-warn-body {
  padding: 8px 0;
}
.converge-warn-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
