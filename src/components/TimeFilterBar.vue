<script setup lang="ts">
/**
 * 时间过滤组件
 *
 * 日期时间范围选择 + 快捷按钮，用于列表按时间维度过滤；
 * 默认选中最近5分钟；支持 outside（外侧文本按钮）和 shortcut（下拉面板左侧快捷选项）两种模式。
 */
import { computed, ref } from 'vue';
import { ElDatePicker } from 'element-plus';

defineOptions({ name: 'TimeFilterBar' });

const modelValue = defineModel<[Date, Date] | null>({ default: null });

const props = withDefaults(
  defineProps<{
    /** 选择器区域宽度（px），与 datetimerange 两段「年月日 时分秒」展示匹配 */
    pickerWidth?: number;
    /**
     * 预设模式
     * - 'outside'（默认）：预设项显示在日期选择器外侧
     * - 'shortcut'：预设项作为日期选择器下拉面板左侧的快捷选项，外侧不显示
     */
    mode?: 'outside' | 'shortcut';
  }>(),
  {
    pickerWidth: 400,
    mode: 'outside',
  },
);

const pickerWrapStyle = computed(() => ({
  width: `${props.pickerWidth}px`,
  maxWidth: `min(100%, ${props.pickerWidth}px)`,
}));

// ── 快捷预设 ──
type QuickPreset = '5m' | '1h' | 'today' | 'yesterday' | '7d' | '1month' | '6months';
const activePreset = ref<QuickPreset | null>(null);

// 默认不限制时间，由用户按需选择

const presetButtons: Array<{ key: QuickPreset; label: string }> = [
  { key: '5m', label: '最近5分钟' },
  { key: '1h', label: '最近1小时' },
  { key: 'today', label: '今日' },
  { key: 'yesterday', label: '昨日' },
  { key: '7d', label: '最近7日' },
  { key: '1month', label: '最近1个月' },
  { key: '6months', label: '最近6个月' },
];

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function applyPreset(key: QuickPreset) {
  const now = new Date();
  let range: [Date, Date];

  switch (key) {
    case '5m':
      range = [new Date(now.getTime() - 5 * 60 * 1000), now];
      break;
    case '1h':
      range = [new Date(now.getTime() - 60 * 60 * 1000), now];
      break;
    case 'today':
      range = [startOfDay(now), endOfDay(now)];
      break;
    case 'yesterday': {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      range = [startOfDay(yesterday), endOfDay(yesterday)];
      break;
    }
    case '7d':
      range = [new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), now];
      break;
    case '1month':
      range = [new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), now];
      break;
    case '6months':
      range = [new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000), now];
      break;
    default:
      return;
  }

  activePreset.value = key;
  modelValue.value = range;
}

// ── 快捷选项（下拉面板左侧） ──
const shortcutOptions = computed(() =>
  presetButtons.map((btn) => ({
    text: btn.label,
    onClick: () => {
      applyPreset(btn.key);
    },
  })),
);

function handleClear() {
  activePreset.value = null;
  modelValue.value = null;
}
</script>

<template>
  <div class="time-filter-bar">
    <!-- 快捷切换区（外侧模式） -->
    <div v-if="mode === 'outside'" class="time-filter-bar__presets">
      <span
        v-for="btn in presetButtons"
        :key="btn.key"
        class="time-filter-bar__preset-item"
        :class="{ 'is-active': activePreset === btn.key }"
        @click="applyPreset(btn.key)"
      >
        {{ btn.label }}
      </span>
    </div>

    <div class="time-filter-bar__picker-wrap" :style="pickerWrapStyle">
      <ElDatePicker
        v-model="modelValue"
        type="datetimerange"
        clearable
        range-separator=" - "
        start-placeholder="开始时间"
        end-placeholder="结束时间"
        format="YYYY-MM-DD HH:mm:ss"
        :shortcuts="mode === 'shortcut' ? shortcutOptions : undefined"
        @clear="handleClear"
        @change="mode === 'outside' ? (activePreset = null) : undefined"
      />
    </div>
  </div>
</template>

<style scoped>
.time-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  flex-shrink: 0;
}

.time-filter-bar__presets {
  display: flex;
  align-items: center;
  gap: 0;
  flex-shrink: 0;
}

.time-filter-bar__preset-item {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  padding: 4px 10px;
  user-select: none;
  transition: color 0.2s;
  position: relative;
}

.time-filter-bar__preset-item:hover {
  color: var(--el-color-primary);
}

.time-filter-bar__preset-item.is-active {
  color: var(--el-color-primary);
  font-weight: 600;
}

.time-filter-bar__preset-item.is-active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 10px;
  right: 10px;
  height: 2px;
  background-color: var(--el-color-primary);
  border-radius: 1px;
}

.time-filter-bar__picker-wrap {
  flex: 0 0 auto;
  min-width: 0;
}

.time-filter-bar__picker-wrap :deep(.el-date-editor.el-date-editor--datetimerange) {
  width: 100% !important;
  max-width: 100%;
  box-sizing: border-box;
}
</style>
