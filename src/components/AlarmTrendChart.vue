<script setup lang="ts">
/**
 * 告警事件趋势图 — 柱状图
 * X 轴：时间（可拖拽缩放）
 * Y 轴：次数（可切换字段）
 * 支持框选联动过滤列表
 */
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { ElSelect, ElOption, ElEmpty } from 'element-plus';
import * as echarts from 'echarts';
import type { TrendDataPoint } from '@/types/alarm-center';

defineOptions({ name: 'AlarmTrendChart' });

const props = withDefaults(
  defineProps<{
    data: TrendDataPoint[];
    loading?: boolean;
    compact?: boolean;
  }>(),
  { loading: false, compact: false },
);

const emit = defineEmits<{
  'brush-select': [range: { startTime: string; endTime: string } | null];
}>();

const chartContainer = ref<HTMLDivElement | null>(null);
let chartInstance: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;

const yAxisField = ref<'count'>('count');
const yAxisOptions = [
  { value: 'count' as const, label: '次数' },
];

function buildOption(): echarts.EChartsOption {
  const times = props.data.map((d) => d.time);
  const counts = props.data.map((d) => d.count);

  const isCompact = props.compact;

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      ...(isCompact ? { confine: true, backgroundColor: 'rgba(255,255,255,0.95)' } : {}),
    },
    grid: {
      left: isCompact ? 36 : 50,
      right: isCompact ? 8 : 20,
      top: isCompact ? 8 : 20,
      bottom: isCompact ? 4 : 40,
    },
    dataZoom: isCompact
      ? [{ type: 'inside', start: 0, end: 100 }]
      : [
          { type: 'slider', start: 0, end: 100, height: 20, bottom: 4 },
          { type: 'inside', start: 0, end: 100 },
        ],
    brush: isCompact
      ? undefined
      : {
          toolbox: ['rect', 'clear'],
          brushLink: [],
          xAxisIndex: 0,
          throttleType: 'debounce',
          throttleDelay: 300,
        },
    xAxis: {
      type: 'category',
      data: times,
      axisLabel: {
        rotate: isCompact ? 0 : 45,
        fontSize: isCompact ? 10 : 11,
        show: !isCompact,
      },
      axisTick: { show: !isCompact },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      name: isCompact ? '' : '次数',
      minInterval: 1,
      splitLine: { show: !isCompact },
      axisLabel: { show: !isCompact },
      axisTick: { show: !isCompact },
    },
    series: [
      {
        type: 'bar',
        data: counts,
        barWidth: isCompact ? '60%' : undefined,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#409EFF' },
            { offset: 1, color: '#79bbff' },
          ]),
          borderRadius: isCompact ? [2, 2, 0, 0] : [4, 4, 0, 0],
        },
        emphasis: {
          itemStyle: { color: '#337ecc' },
        },
      },
    ],
  };
}

function initChart() {
  if (!chartContainer.value) return;
  chartInstance = echarts.init(chartContainer.value);
  chartInstance.setOption(buildOption());

  // 框选事件
  chartInstance.on('brushSelected', (params: unknown) => {
    const p = params as { batch?: Array<{ selected?: Array<{ dataIndex: number[] }> }> };
    const batch = p.batch;
    if (!batch || batch.length === 0) {
      emit('brush-select', null);
      return;
    }
    const selected = batch[0]?.selected;
    if (!selected || selected.length === 0 || !selected[0]?.dataIndex?.length) {
      emit('brush-select', null);
      return;
    }
    const indices = selected[0].dataIndex;
    if (indices.length === 0) {
      emit('brush-select', null);
      return;
    }
    const minIdx = Math.min(...indices);
    const maxIdx = Math.max(...indices);
    const startTime = props.data[minIdx]?.time ?? '';
    const endTime = props.data[maxIdx]?.time ?? '';
    emit('brush-select', { startTime, endTime });
  });

  // 点击空白清除框选（brush-end 返回空）
  chartInstance.on('globalout', () => {
    // 不在这里清除，用户需要点击清除按钮
  });

  resizeObserver = new ResizeObserver(() => {
    chartInstance?.resize();
  });
  resizeObserver.observe(chartContainer.value);
}

function destroyChart() {
  resizeObserver?.disconnect();
  resizeObserver = null;
  chartInstance?.dispose();
  chartInstance = null;
}

watch(
  () => props.data,
  () => {
    if (chartInstance) {
      chartInstance.setOption(buildOption(), { notMerge: true });
    }
  },
  { deep: true },
);

onMounted(() => {
  initChart();
});

onUnmounted(() => {
  destroyChart();
});
</script>

<template>
  <div class="alarm-trend-chart" :class="{ 'is-compact': compact }">
    <div v-if="!compact" class="alarm-trend-chart__header">
      <span class="alarm-trend-chart__title">事件趋势</span>
      <div class="alarm-trend-chart__y-select">
        <span class="alarm-trend-chart__y-label">Y轴：</span>
        <ElSelect v-model="yAxisField" size="small" style="width: 100px">
          <ElOption
            v-for="opt in yAxisOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
      </div>
    </div>

    <div v-if="!loading && data.length > 0" class="alarm-trend-chart__body">
      <div ref="chartContainer" class="alarm-trend-chart__canvas" />
    </div>

    <div v-else-if="loading" class="alarm-trend-chart__empty">
      <span>加载中...</span>
    </div>

    <div v-else class="alarm-trend-chart__empty">
      <ElEmpty description="暂无趋势数据" :image-size="60" />
    </div>
  </div>
</template>

<style scoped>
.alarm-trend-chart {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 280px;
  background: var(--color-surface, #fff);
  border: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  border-radius: 8px;
  overflow: hidden;
}

.alarm-trend-chart.is-compact {
  min-height: 0;
  height: 100%;
  border: none;
  border-radius: 0;
}

.alarm-trend-chart__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px 6px;
  flex-shrink: 0;
}

.alarm-trend-chart__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.alarm-trend-chart__y-select {
  display: flex;
  align-items: center;
  gap: 4px;
}

.alarm-trend-chart__y-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.alarm-trend-chart__body {
  flex: 1;
  min-height: 0;
  padding: 0 4px 4px;
}

.alarm-trend-chart.is-compact .alarm-trend-chart__body {
  padding: 0;
}

.alarm-trend-chart__canvas {
  width: 100%;
  height: 100%;
  min-height: 240px;
}

.alarm-trend-chart.is-compact .alarm-trend-chart__canvas {
  min-height: 0;
}

.alarm-trend-chart__empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.alarm-trend-chart.is-compact .alarm-trend-chart__empty {
  min-height: 60px;
}
</style>
