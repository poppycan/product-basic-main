<template>
  <div class="overview-filters">
    <div class="overview-filters__row">
      <!-- 关键字查询（回车触发） -->
      <el-input
        v-model="localFilters.keyword"
        clearable
        class="overview-filters__input"
        placeholder="输入关键字查询"
        @keyup.enter="emitFilter"
        @clear="emitFilter"
      />

      <!-- 设备状态 -->
      <el-select
        v-model="localFilters.alarmStatus"
        clearable
        class="overview-filters__select"
        placeholder="设备状态"
        @change="emitFilter"
      >
        <el-option label="全部设备" value="" />
        <el-option label="异常设备" value="device-abnormal" />
        <el-option label="正常设备" value="device-normal" />
      </el-select>

      <!-- 告警类型 -->
      <el-select
        v-model="localFilters.alarmTypes"
        multiple
        clearable
        collapse-tags
        collapse-tags-tooltip
        class="overview-filters__select"
        placeholder="告警类型"
        @change="emitFilter"
      >
        <el-option
          v-for="opt in alarmTypeOptions"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>

      <!-- 时间范围：预设下拉 + 日期范围（输入组一体化） -->
      <div class="overview-filters__time-group">
        <el-select
          v-model="localFilters.timePreset"
          class="overview-filters__time-preset"
          @change="handlePresetChange"
        >
          <el-option
            v-for="opt in timePresetOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
        <span class="overview-filters__time-divider" />
        <el-date-picker
          v-model="localFilters.timeRange"
          type="datetimerange"
          range-separator="至"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          format="YYYY-MM-DD HH:mm"
          value-format="YYYY-MM-DD HH:mm"
          :clearable="false"
          :shortcuts="timeRangeShortcuts"
          unlink-panels
          class="overview-filters__date"
          @visible-change="handleDateVisible"
          @change="emitFilter"
        />
      </div>

      <!-- 自动刷新 -->
      <el-select
        v-model="autoRefreshSeconds"
        class="overview-filters__select"
        placeholder="自动刷新"
      >
        <el-option
          v-for="opt in autoRefreshOptions"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>

      <!-- 弹性占位 -->
      <span class="overview-filters__spacer" />

      <!-- 排序设置（暂隐藏） -->
      <!-- <TableSortSettingPopover v-if="sortApi" :api="sortApi" /> -->

      <!-- 视图切换（暂隐藏） -->
      <!--
      <span
        class="sort-setting-icon"
        :class="{ 'is-active': viewMode === 'icon' }"
        :title="viewMode === 'card' ? '切换为图标视图' : '切换为卡片视图'"
        @click="toggleViewMode"
      >
        <el-icon :size="18">
          <Grid v-if="viewMode === 'icon'" />
          <List v-else />
        </el-icon>
      </span>
      -->

      <!-- 重新采集 -->
      <span class="sort-setting-icon" title="重新采集全部设备" @click="handleReCollect">
        <el-icon :size="18"><Refresh /></el-icon>
      </span>

      <!-- 采集设置 -->
      <span class="sort-setting-icon" title="硬件数据采集配置" @click="collectSettingsVisible = true">
        <el-icon :size="18"><Setting /></el-icon>
      </span>

      <!-- 额外操作（页面说明等） -->
      <slot name="extra-actions" />
    </div>

    <!-- 采集配置弹窗 -->
    <CollectSettingsDialog
      :visible="collectSettingsVisible"
      @close="collectSettingsVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import {
  ElSelect,
  ElOption,
  ElInput,
  ElMessage,
  ElDatePicker,
} from 'element-plus';
import { Setting, Refresh } from '@element-plus/icons-vue';
import CollectSettingsDialog from '@/components/CollectSettingsDialog.vue';
import type { TableSortSettingsApi } from '@/composables/useTableSortSettings';
import type { FilterState, AlarmTypeFilter, TimePreset } from '@/types/device-overview';
import {
  ALARM_TYPE_LABEL,
} from '@/types/device-overview';

defineOptions({ name: 'DeviceOverviewFilterBar' });

interface GroupOption {
  id: string;
  name: string;
}

const props = withDefaults(
  defineProps<{
    modelValue: FilterState;
    groupOptions?: GroupOption[];
    sortApi?: TableSortSettingsApi;
    viewMode?: 'card' | 'icon';
  }>(),
  { groupOptions: () => [], viewMode: 'card' },
);

const emit = defineEmits<{
  'update:modelValue': [value: FilterState];
  'toggle-view-mode': [];
  'refresh': [];
}>();

const localFilters = reactive<FilterState>({
  ...props.modelValue,
  timePreset: props.modelValue.timePreset ?? '1h',
});

const collectSettingsVisible = ref(false);

// ── 自动刷新 ──
/** 自动刷新选项：单位秒，0 表示不刷新 */
const autoRefreshOptions = [
  { label: '1分钟刷新1次', value: 60 },
  { label: '5分钟刷新1次', value: 300 },
  { label: '不刷新', value: 0 },
];

/** 当前自动刷新间隔（秒），默认1分钟刷新1次 */
const autoRefreshSeconds = ref(60);
let autoRefreshTimer: number | null = null;

function stopAutoRefresh() {
  if (autoRefreshTimer !== null) {
    window.clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

function startAutoRefresh() {
  stopAutoRefresh();
  const seconds = autoRefreshSeconds.value;
  if (seconds <= 0) return;
  autoRefreshTimer = window.setInterval(() => {
    emit('refresh');
  }, seconds * 1000);
}

watch(autoRefreshSeconds, startAutoRefresh);

onMounted(startAutoRefresh);

onBeforeUnmount(() => {
  stopAutoRefresh();
  stopPresetRolling();
});

watch(
  () => props.modelValue,
  (val) => {
    Object.assign(localFilters, val);
    if (val.timePreset == null) localFilters.timePreset = '1h';
  },
  { deep: true },
);

const alarmTypeOptions = computed(() =>
  (Object.entries(ALARM_TYPE_LABEL) as [AlarmTypeFilter, string][]).map(
    ([value, label]) => ({ value, label }),
  ),
);

/** 时间范围快捷选项 */
const timeRangeShortcuts = [
  {
    text: '今天',
    value: () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date();
      return [start, end];
    },
  },
  {
    text: '最近1小时',
    value: () => {
      const end = new Date();
      const start = new Date();
      start.setHours(start.getHours() - 1);
      return [start, end];
    },
  },
  {
    text: '最近7天',
    value: () => {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      return [start, end];
    },
  },
  {
    text: '最近30天',
    value: () => {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 30);
      start.setHours(0, 0, 0, 0);
      return [start, end];
    },
  },
];

/** 时间范围预设选项 */
const timePresetOptions: Array<{ label: string; value: TimePreset }> = [
  { label: '近5分钟', value: '5m' },
  { label: '近1小时', value: '1h' },
  { label: '近2小时', value: '2h' },
  { label: '近3小时', value: '3h' },
  { label: '近6小时', value: '6h' },
  { label: '自定义', value: 'custom' },
];

/** 预设时长（分钟） */
const PRESET_MINUTES: Record<Exclude<TimePreset, 'custom'>, number> = {
  '5m': 5,
  '1h': 60,
  '2h': 120,
  '3h': 180,
  '6h': 360,
};

/** 格式化为 YYYY-MM-DD HH:mm */
function formatDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 计算预设对应的时间范围（相对当前时间） */
function computePresetRange(preset: Exclude<TimePreset, 'custom'>): [string, string] {
  const now = new Date();
  const start = new Date(now.getTime() - PRESET_MINUTES[preset] * 60 * 1000);
  return [formatDateTime(start), formatDateTime(now)];
}

/** 下拉切换预设 */
function handlePresetChange(preset: TimePreset) {
  if (preset !== 'custom') {
    localFilters.timeRange = computePresetRange(preset);
  }
  emitFilter();
}

/** 打开日期面板 → 切换为自定义 */
function handleDateVisible(visible: boolean) {
  if (visible && localFilters.timePreset !== 'custom') {
    localFilters.timePreset = 'custom';
    emitFilter();
  }
}

/** 预设模式下每分钟滚动刷新时间范围（相对当前时间） */
let presetRollingTimer: number | null = null;

function stopPresetRolling() {
  if (presetRollingTimer !== null) {
    window.clearInterval(presetRollingTimer);
    presetRollingTimer = null;
  }
}

function startPresetRolling() {
  stopPresetRolling();
  if (localFilters.timePreset === 'custom') return;
  presetRollingTimer = window.setInterval(() => {
    if (localFilters.timePreset === 'custom') return;
    localFilters.timeRange = computePresetRange(
      localFilters.timePreset as Exclude<TimePreset, 'custom'>,
    );
    emitFilter();
  }, 60 * 1000);
}

watch(() => localFilters.timePreset, startPresetRolling);

function emitFilter() {
  emit('update:modelValue', { ...localFilters });
}

function handleReCollect() {
  ElMessage.success('已触发全部设备重新采集（占位）');
}

// 视图切换（暂隐藏）
// function toggleViewMode() {
//   emit('toggle-view-mode');
// }
</script>

<style scoped>
.overview-filters {
  padding: 12px 14px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border-radius: 8px;
  margin-bottom: 12px;
}

.overview-filters__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.overview-filters__input {
  width: 180px;
}

.overview-filters__select {
  width: 140px;
}

.overview-filters__date {
  width: 340px;
}

/* 时间范围：预设下拉 + 日期范围 输入组一体化 */
.overview-filters__time-group {
  display: flex;
  align-items: center;
  background: var(--el-input-bg-color, var(--el-fill-color-blank));
  border-radius: var(--el-border-radius-base, 4px);
  box-shadow: 0 0 0 1px var(--el-input-border-color, var(--el-border-color)) inset;
  transition: var(--el-transition-box-shadow);
}

.overview-filters__time-group:hover {
  box-shadow: 0 0 0 1px var(--el-input-hover-border-color, var(--el-border-color-hover)) inset;
}

.overview-filters__time-group:focus-within {
  box-shadow: 0 0 0 1px var(--el-input-focus-border-color, var(--el-color-primary)) inset;
}

.overview-filters__time-preset {
  width: 100px;
  flex-shrink: 0;
}

.overview-filters__time-divider {
  width: 1px;
  height: 20px;
  flex-shrink: 0;
  background: var(--el-border-color);
}

.overview-filters__time-group :deep(.el-select__wrapper) {
  box-shadow: none;
  background: transparent;
  border-radius: var(--el-border-radius-base, 4px) 0 0 var(--el-border-radius-base, 4px);
}

.overview-filters__time-group :deep(.el-date-editor) {
  box-shadow: none;
  background: transparent;
  border-radius: 0 var(--el-border-radius-base, 4px) var(--el-border-radius-base, 4px) 0;
  flex: 0 0 auto;
  width: 340px;
}

.overview-filters__spacer {
  flex: 1;
  min-width: 0;
}
</style>

<style>
/* 设备概览过滤栏深色主题（仅深色主题生效） */
html[data-theme='dark'] .overview-filters .el-input__wrapper {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] .overview-filters .el-input__inner {
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .overview-filters .el-input__inner::placeholder {
  color: #6e7681 !important;
}
html[data-theme='dark'] .overview-filters .el-select .el-input__wrapper {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] .overview-filters .el-select .el-input__inner {
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .overview-filters .el-select__wrapper {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] .overview-filters .el-button:not(.el-button--primary) {
  background: #21262d !important;
  border-color: #30363d !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .overview-filters .el-button:not(.el-button--primary):hover {
  background: #30363d !important;
  border-color: #58a6ff !important;
  color: #e6edf3 !important;
}
html[data-theme='dark'] .overview-filters .el-select .el-select__caret {
  color: #8b949e !important;
}
html[data-theme='dark'] .overview-filters .el-select .el-icon {
  color: #8b949e !important;
}
/* 更多条件弹窗深色 */
html[data-theme='dark'] .filter-more-popover {
  background: #1c2128 !important;
  border: 1px solid #30363d !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .filter-more-popover .el-popper__arrow::before {
  background: #1c2128 !important;
  border: 1px solid #30363d !important;
}
html[data-theme='dark'] .filter-more-popover .el-select__wrapper {
  background: #161b22 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] .filter-more-popover .el-select__placeholder {
  color: #8b949e !important;
}
html[data-theme='dark'] .filter-more-popover .overview-filters__more-label {
  color: #8b949e !important;
}
/* 下拉选项列表深色 - 针对设备概览页面的全局 select 下拉 */
html[data-theme='dark'] .el-select-dropdown {
  background: #1c2128 !important;
  border: 1px solid #30363d !important;
}
html[data-theme='dark'] .el-select-dropdown .el-select-dropdown__item {
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .el-select-dropdown .el-select-dropdown__item:hover,
html[data-theme='dark'] .el-select-dropdown .el-select-dropdown__item.is-hovering {
  background: #21262d !important;
}
html[data-theme='dark'] .el-select-dropdown .el-select-dropdown__item.selected {
  color: #58a6ff !important;
  font-weight: 600 !important;
}
html[data-theme='dark'] .el-select-dropdown .el-popper__arrow::before {
  background: #1c2128 !important;
  border: 1px solid #30363d !important;
}

/* 日期选择器深色主题 */
html[data-theme='dark'] .overview-filters .el-date-editor .el-range-input {
  color: #c9d1d9 !important;
  background: transparent !important;
}
html[data-theme='dark'] .overview-filters .el-date-editor .el-range-separator {
  color: #8b949e !important;
}
html[data-theme='dark'] .overview-filters .el-date-editor {
  --el-date-editor-datetimerange-width: 340px;
}

/* 时间范围输入组深色主题（合并边框一体化） */
html[data-theme='dark'] .overview-filters .overview-filters__time-group {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}

html[data-theme='dark'] .overview-filters .overview-filters__time-group:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset !important;
}

html[data-theme='dark'] .overview-filters .overview-filters__time-divider {
  background: #30363d !important;
}

html[data-theme='dark'] .overview-filters .overview-filters__time-group .el-select__wrapper {
  background: transparent !important;
  box-shadow: none !important;
}

html[data-theme='dark'] .overview-filters .overview-filters__time-group .el-date-editor {
  background: transparent !important;
  box-shadow: none !important;
}
</style>
