<template>
  <div
    ref="wrapperRef"
    class="trend-spark"
    :class="{ 'trend-spark--area': area, 'trend-spark--bar': mode === 'bar' }"
    @mousemove="onMouseMove"
    @mouseleave="onMouseLeave"
  >
    <!-- 多系列折线模式 -->
    <svg
      v-if="series.length"
      :width="width"
      :height="height"
      :viewBox="`0 0 ${width} ${height}`"
      class="trend-spark__svg"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient
          v-for="(s, si) in series"
          :key="'grad-'+si"
          :id="gid() + '-s' + si"
          x1="0" y1="0" x2="0" y2="1"
        >
          <stop offset="0%" :stop-color="s.color" stop-opacity="0.25" />
          <stop offset="100%" :stop-color="s.color" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      <polygon
        v-for="(_s, si) in series"
        v-if="area"
        :key="'area-'+si"
        :points="multiAreaPoints(si)"
        :fill="`url(#${gid()}-s${si})`"
      />
      <polyline
        v-for="(s, si) in series"
        :key="'line-'+si"
        :points="multiLinePoints(si)"
        fill="none"
        :stroke="s.color"
        :stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <!-- 阈值红点 -->
      <template v-if="threshold != null">
        <circle
          v-for="(dot, di) in multiThresholdDots"
          :key="'dot-'+di"
          :cx="dot.x"
          :cy="dot.y"
          r="2.5"
          fill="#f85149"
        />
      </template>
    </svg>

    <!-- 单系列柱状图模式 -->
    <svg
      v-else-if="mode === 'bar'"
      :width="width"
      :height="height"
      :viewBox="`0 0 ${width} ${height}`"
      class="trend-spark__svg"
      preserveAspectRatio="none"
    >
      <rect
        v-for="(bar, i) in barRects"
        :key="i"
        :x="bar.x"
        :y="bar.y"
        :width="bar.w"
        :height="bar.h"
        :fill="bar.fill"
        rx="1"
      />
    </svg>
    <!-- 折线图模式 -->
    <svg
      v-else
      :width="width"
      :height="height"
      :viewBox="`0 0 ${width} ${height}`"
      class="trend-spark__svg"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient :id="gid()" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="color" stop-opacity="0.35" />
          <stop offset="100%" :stop-color="color" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <!-- 网格线 -->
      <template v-if="showGrid">
        <line
          v-for="lv in gridLines"
          :key="'g'+lv.y"
          :x1="0" :y1="lv.y" :x2="width" :y2="lv.y"
          :stroke="lv.isMajor ? '#30363d' : '#21262d'"
          stroke-width="0.5"
        />
      </template>
      <polygon
        v-if="area"
        :points="areaPoints"
        :fill="`url(#${gid()})`"
      />
      <polyline
        :points="polylinePoints"
        fill="none"
        :stroke="color"
        :stroke-width="area ? 1.5 : 1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <!-- 阈值红点 -->
      <template v-if="threshold != null">
        <circle
          v-for="(dot, di) in singleThresholdDots"
          :key="'sdot-'+di"
          :cx="dot.x"
          :cy="dot.y"
          r="2.5"
          fill="#f85149"
        />
      </template>
    </svg>
    <!-- 悬浮提示 -->
    <div
      v-if="tooltip.visible"
      class="trend-spark__tooltip"
      :style="{ left: tooltip.x + 'px', top: tooltip.y + 'px' }"
    >
      <div class="trend-spark__tooltip-time">{{ tooltip.time }}</div>
      <div
        v-for="(v, i) in tooltip.values"
        :key="i"
        class="trend-spark__tooltip-val"
        :style="{ color: tooltip.colors?.[i] ?? '#c9d1d9' }"
      >{{ v }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';

const props = withDefaults(
  defineProps<{
    values?: number[];
    /** 多系列数据（优先级高于 values） */
    series?: { name: string; values: number[]; color: string }[];
    width?: number;
    height?: number;
    color?: string;
    /** 是否显示面积填充（折线模式） */
    area?: boolean;
    /** 图表模式：'line' 折线 | 'bar' 柱状 */
    mode?: 'line' | 'bar';
    /** 单位后缀 */
    unit?: string;
    /** 是否显示网格辅助线 */
    showGrid?: boolean;
    /** 阈值，超过该值的数据点用红点标记 */
    threshold?: number;
  }>(),
  {
    width: 60,
    height: 18,
    color: '#c9cdd4',
    area: false,
    mode: 'line',
    unit: '',
    showGrid: true,
    series: () => [],
    values: () => [],
  },
);

let globalUid = 0;
let uidSuffix = '';
const gradientId = `trend-grad-${++globalUid}`;
const wrapperRef = ref<HTMLDivElement>();

// 每个实例生成唯一后缀，避免 SVG gradient ID 冲突
function gid(): string {
  if (!uidSuffix) uidSuffix = Math.random().toString(36).slice(2, 8);
  return `${gradientId}-${uidSuffix}`;
}

void uidSuffix;
void gradientId;

const maxVal = computed(() => Math.max(...props.values, 1) || 1);

// 网格线（仅在 area 模式显示）
const gridLines = computed(() => {
  if (!props.area) return [];
  const h = props.height;
  const levels = [0, 0.25, 0.5, 0.75, 1];
  return levels.map(frac => ({
    y: h - 2 - frac * (h - 4),
    isMajor: frac === 0.5,
  }));
});

// ── 折线模式 ──
const polylinePoints = computed(() => {
  const w = props.width;
  const h = props.height;
  const padding = props.area ? 0 : 1;
  const bottomPad = props.area ? 2 : 0;

  return props.values
    .map((v, i) => {
      const x = props.values.length > 1
        ? (i / (props.values.length - 1)) * (w - padding * 2) + padding
        : w / 2;
      const y = h - bottomPad - (v / maxVal.value) * (h - padding * 2 - bottomPad);
      return `${x},${y}`;
    })
    .join(' ');
});

const areaPoints = computed(() => {
  if (!props.area) return '';
  const w = props.width;
  const h = props.height;
  const padding = 0;
  const bottomPad = 2;

  const topPoints = props.values.map((v, i) => {
    const x = props.values.length > 1
      ? (i / (props.values.length - 1)) * (w - padding * 2) + padding
      : w / 2;
    const y = h - bottomPad - (v / maxVal.value) * (h - padding * 2 - bottomPad);
    return `${x},${y}`;
  });

  const lastX = props.values.length > 1 ? w - padding : w / 2;
  return [...topPoints, `${lastX},${h}`, `${padding},${h}`].join(' ');
});

// ── 多系列模式 ──
const multiAllValues = computed(() =>
  (props.series ?? []).flatMap(s => s.values)
);
const multiMaxVal = computed(() => {
  const all = multiAllValues.value;
  return all.length ? Math.max(...all, 1) : 1;
});

function multiLinePoints(si: number): string {
  const w = props.width;
  const h = props.height;
  const vals = props.series[si]?.values ?? [];
  const max = multiMaxVal.value;
  const padding = props.area ? 0 : 1;
  const bottomPad = props.area ? 2 : 0;
  const count = vals.length;
  return vals
    .map((v, i) => {
      const x = count > 1 ? (i / (count - 1)) * (w - padding * 2) + padding : w / 2;
      const y = h - bottomPad - (v / max) * (h - padding * 2 - bottomPad);
      return `${x},${y}`;
    })
    .join(' ');
}

function multiAreaPoints(si: number): string {
  if (!props.area) return '';
  const w = props.width;
  const h = props.height;
  const vals = props.series[si]?.values ?? [];
  const max = multiMaxVal.value;
  const count = vals.length;
  const topPoints = vals.map((v, i) => {
    const x = count > 1 ? (i / (count - 1)) * w : w / 2;
    const y = h - 2 - (v / max) * (h - 4);
    return `${x},${y}`;
  });
  const lastX = count > 1 ? w : w / 2;
  return [...topPoints, `${lastX},${h}`, `0,${h}`].join(' ');
}

// ── 阈值红点位置 ──
interface DotPos { x: number; y: number }

/** 多系列模式：所有超过阈值的点 */
const multiThresholdDots = computed<DotPos[]>(() => {
  const t = props.threshold;
  if (t == null) return [];
  const dots: DotPos[] = [];
  const w = props.width;
  const h = props.height;
  const max = multiMaxVal.value;
  const padding = props.area ? 0 : 1;
  const bottomPad = props.area ? 2 : 0;
  for (const s of props.series!) {
    const vals = s.values;
    const count = vals.length;
    for (let i = 0; i < count; i++) {
      if (vals[i]! > t!) {
        const x = count > 1 ? (i / (count - 1)) * (w - padding * 2) + padding : w / 2;
        const y = h - bottomPad - (vals[i]! / max) * (h - padding * 2 - bottomPad);
        dots.push({ x, y });
      }
    }
  }
  return dots;
});

/** 单系列模式：超过阈值的点 */
const singleThresholdDots = computed<DotPos[]>(() => {
  const t = props.threshold;
  if (t == null) return [];
  const vals = props.values!;
  if (!vals.length) return [];
  const dots: DotPos[] = [];
  const w = props.width;
  const h = props.height;
  const max = maxVal.value;
  const padding = props.area ? 0 : 1;
  const bottomPad = props.area ? 2 : 0;
  const count = vals.length;
  for (let i = 0; i < count; i++) {
    if (vals[i]! > t!) {
      const x = count > 1 ? (i / (count - 1)) * (w - padding * 2) + padding : w / 2;
      const y = h - bottomPad - (vals[i]! / max) * (h - padding * 2 - bottomPad);
      dots.push({ x, y });
    }
  }
  return dots;
});
const barRects = computed(() => {
  const w = props.width;
  const h = props.height;
  const count = props.values.length;
  if (count === 0) return [];

  const gap = 1;
  const barW = Math.max(2, (w - (count - 1) * gap) / count);

  return props.values.map((v, i) => {
    const x = i * (barW + gap);
    const barH = Math.max(1, (v / maxVal.value) * (h - 1));
    const y = h - barH;
    return { x, y, w: barW, h: barH, fill: barColor(v) };
  });
});

function barColor(v: number): string {
  if (v >= 85) return '#f85149';
  if (v >= 60) return '#d29922';
  return '#3fb950';
}

// ── 悬浮提示 ──
const tooltip = reactive({
  visible: false,
  x: 0,
  y: 0,
  time: '',
  values: [] as string[],
  colors: [] as string[],
});

function formatTimeAgo(index: number, total: number): string {
  const minutesAgo = total - 1 - index;
  if (minutesAgo === 0) return '现在';
  if (minutesAgo < 60) return minutesAgo + '分钟前';
  const hours = Math.floor(minutesAgo / 60);
  if (hours < 24) return hours + '小时前';
  return Math.floor(hours / 24) + '天前';
}

function onMouseMove(e: MouseEvent) {
  if (!wrapperRef.value) return;

  // 多系列模式
  if (props.series.length) {
    const s0 = props.series[0]!;
    const total = s0.values.length;
    if (total === 0) return;
    const rect = wrapperRef.value.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, x / rect.width));
    const index = Math.round(ratio * (total - 1));

    tooltip.visible = true;
    tooltip.time = formatTimeAgo(index, total);
    tooltip.values = props.series.map(s => `${s.name}: ${s.values[index]!}%`);
    tooltip.colors = props.series.map(s => s.color);
    tooltip.x = x + 8;
    tooltip.y = Math.max(-50, e.clientY - rect.top - 50);
    return;
  }

  // 单系列模式（兼容旧逻辑）
  if (props.values.length === 0) return;
  const rect = wrapperRef.value.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const ratio = Math.max(0, Math.min(1, x / rect.width));
  const index = Math.round(ratio * (props.values.length - 1));
  const val = props.values[index];

  tooltip.visible = true;
  tooltip.time = formatTimeAgo(index, props.values.length);
  tooltip.values = [String(val) + props.unit];
  tooltip.colors = [props.color];
  tooltip.x = x + 8;
  tooltip.y = Math.max(-30, e.clientY - rect.top - 36);
}

function onMouseLeave() {
  tooltip.visible = false;
}
</script>

<style scoped>
.trend-spark {
  display: inline-flex;
  align-items: center;
  position: relative;
  cursor: crosshair;
}

.trend-spark--area,
.trend-spark--bar {
  width: 100%;
}

.trend-spark__svg {
  flex-shrink: 0;
}

.trend-spark__tooltip {
  position: absolute;
  z-index: 10;
  pointer-events: none;
  background: #21262d;
  border: 1px solid #30363d;
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 10px;
  white-space: nowrap;
  line-height: 1.4;
}

.trend-spark__tooltip-time {
  color: #8b949e;
}

.trend-spark__tooltip-val {
  color: #e6edf3;
  font-weight: 600;
}
</style>
