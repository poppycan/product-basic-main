<template>
  <el-drawer
    :model-value="visible"
    :title="device?.deviceName ?? '设备详情'"
    direction="rtl"
    size="480px"
    class="device-detail-drawer"
    @close="emit('close')"
    @update:model-value="emit('close')"
  >
    <template v-if="device">
      <div class="detail-panel">
        <!-- 设备基本信息 -->
        <div class="detail__header">
          <div class="detail__title-row">
            <span class="detail__ip">{{ device.deviceIp }}</span>
            <span class="dot">·</span>
            <span>{{ deviceTypeLabel }}</span>
            <span class="dot">·</span>
            <span>{{ device.groupName }}</span>
          </div>
          <div v-if="device.location" class="detail__location">
            <el-tag :type="locationTagType" size="small" effect="light">
              {{ locationIcon }} {{ locationLabel }}
            </el-tag>
          </div>
          <div class="detail__score-row">
            <span class="detail__score-value">{{ device.overallScore }}分</span>
            <el-tag :type="scoreLevelTagType" size="small" effect="dark">
              {{ scoreLevelLabel }}
            </el-tag>
          </div>
        </div>

        <el-divider />

        <!-- 雷达图 -->
        <div ref="chartRef" class="detail__chart" />

        <el-divider />

        <!-- 原始数据摘要 -->
        <div class="detail__section">
          <h4 class="detail__section-title">原始数据摘要</h4>
          <table class="detail__table">
            <tbody>
              <tr>
                <td class="label">采集状态</td>
                <td>
                  <span class="status-indicator" :class="collectionStatusClass" />
                  {{ collectionStatusLabel }}
                </td>
              </tr>
              <tr><td class="label">策略分析</td><td>{{ device.analysisEnabled ? '✅ 已启用' : '❌ 未启用' }}</td></tr>
              <tr><td class="label">合规分析</td><td>{{ device.complianceEnabled ? '✅ 已启用' : '❌ 未启用' }}</td></tr>
              <tr><td class="label">配置备份</td><td>{{ device.backupEnabled ? '✅ 已启用' : '❌ 未启用' }}</td></tr>
              <tr><td class="label">策略总数</td><td>{{ device.policyTotal }}</td></tr>
              <tr><td class="label">问题策略</td><td><span class="text-danger">{{ device.policyProblemCount }}</span></td></tr>
              <tr><td class="label">命中率</td><td>{{ device.hitAnalysisEnabled ? device.hitRate + '%' : '未开启' }}</td></tr>
              <tr><td class="label">路由条目</td><td>{{ device.routeCount }}</td></tr>
              <tr><td class="label">本周告警</td><td>{{ device.alarmWeeklyTotal }}（{{ device.alarmPendingCount }} 待处理）</td></tr>
            </tbody>
          </table>
        </div>

        <el-divider />

        <!-- 快速跳转 -->
        <div class="detail__section">
          <h4 class="detail__section-title">快速跳转</h4>
          <div class="detail__actions">
            <el-button size="small" @click="jumpTo('policy-analysis')">→ 策略分析</el-button>
            <el-button size="small" @click="jumpTo('route')">→ 路由详情</el-button>
            <el-button size="small" @click="jumpTo('alarm')">→ 告警中心</el-button>
            <el-button size="small" @click="jumpTo('device-mgmt')">→ 设备管理</el-button>
          </div>
        </div>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElDrawer, ElTag, ElButton, ElDivider } from 'element-plus';
import * as echarts from 'echarts';
import type { DeviceOverview } from '@/types/device-overview';
import {
  LOCATION_META,
  DEVICE_TYPE_LABEL,
  COLLECTION_STATUS_LABEL,
  SCORE_LEVEL_LABEL,
  SCORE_LEVEL_TAG_TYPE,
} from '@/types/device-overview';

defineOptions({ name: 'DeviceOverviewDetailPanel' });

const props = withDefaults(
  defineProps<{
    visible: boolean;
    device?: DeviceOverview | null;
  }>(),
  { visible: false, device: null },
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const chartRef = ref<HTMLDivElement | null>(null);
let chartInstance: echarts.ECharts | null = null;

// 基本信息
const deviceTypeLabel = computed(() => DEVICE_TYPE_LABEL[props.device?.deviceType ?? 'other'] ?? '');
const locationMeta = computed(() => {
  if (!props.device?.location) return null;
  return LOCATION_META[props.device.location];
});
const locationLabel = computed(() => locationMeta.value?.label ?? '');
const locationIcon = computed(() => locationMeta.value?.icon ?? '📍');
const locationTagType = computed(() => 'info' as const);

// 评分
const scoreLevelLabel = computed(() => SCORE_LEVEL_LABEL[props.device?.scoreLevel ?? 'fair']);
const scoreLevelTagType = computed(() => SCORE_LEVEL_TAG_TYPE[props.device?.scoreLevel ?? 'fair']);

// 采集状态
const collectionStatusLabel = computed(() => COLLECTION_STATUS_LABEL[props.device?.collectionStatus ?? 'stopped']);
const collectionStatusClass = computed(() => {
  const map: Record<string, string> = {
    normal: 'status--green',
    abnormal: 'status--red',
    stopped: 'status--gray',
  };
  return map[props.device?.collectionStatus ?? 'stopped'] ?? 'status--gray';
});

/** 渲染雷达图 */
function renderRadar() {
  if (!chartRef.value || !props.device) return;

  if (!chartInstance) {
    chartInstance = echarts.init(chartRef.value);
  }

  const dims = [
    { name: '采集状态', key: 'collection' as const },
    { name: '告警状况', key: 'alarm' as const },
    { name: '配置健康', key: 'configHealth' as const },
    { name: '硬件状态', key: 'hardware' as const },
  ];

  const breakdown = props.device.scoreBreakdown;

  chartInstance.setOption({
    tooltip: { trigger: 'item' },
    radar: {
      indicator: dims.map((d) => ({
        name: d.name,
        max: 100,
      })),
      center: ['50%', '50%'],
      radius: '65%',
      axisName: {
        color: 'var(--color-text-secondary, #909399)',
        fontSize: 11,
      },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            value: dims.map((d) => breakdown[d.key]),
            name: props.device?.deviceName ?? '',
            areaStyle: {
              color: 'rgba(64,158,255,0.2)',
            },
            lineStyle: {
              color: '#409EFF',
              width: 2,
            },
            itemStyle: {
              color: '#409EFF',
            },
          },
        ],
      },
    ],
  });
}

/** 跳转 */
function jumpTo(target: string) {
  const baseRoutes: Record<string, string> = {
    'policy-analysis': '/policy-analysis/security-policy',
    route: '/device-management/device-config',
    alarm: '/alarm-center',
    'device-mgmt': '/device-management',
  };
  const route = baseRoutes[target];
  if (route) {
    window.open(route, '_blank');
  } else {
    // eslint-disable-next-line no-console
    console.warn('Unknown jump target:', target);
  }
}

watch(
  () => props.visible,
  (val) => {
    if (val) {
      nextTick(() => renderRadar());
    }
  },
);

watch(
  () => props.device,
  () => {
    if (props.visible) {
      nextTick(() => renderRadar());
    }
  },
);

onMounted(() => {
  if (props.visible) {
    nextTick(() => renderRadar());
  }
});

onUnmounted(() => {
  chartInstance?.dispose();
  chartInstance = null;
});
</script>

<style scoped>
.detail-panel {
  padding: 0 4px;
  color: var(--dov-text);
}

.detail__header {
  margin-bottom: 8px;
}

.detail__title-row {
  font-size: 12px;
  color: var(--dov-text-secondary);
  margin-bottom: 6px;
}

.detail__title-row .dot {
  margin: 0 3px;
}

.detail__location {
  margin-bottom: 6px;
}

.detail__score-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail__score-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--dov-text-strong);
}

.detail__chart {
  width: 100%;
  height: 280px;
}

.detail__section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--dov-text-strong);
  margin: 0 0 10px;
}

.detail__table {
  width: 100%;
  font-size: 12px;
  border-collapse: collapse;
  color: var(--dov-text);
}

.detail__table td {
  padding: 4px 8px;
  border-bottom: 1px solid var(--dov-bg-soft);
}

.detail__table td.label {
  color: var(--dov-text-secondary);
  width: 80px;
  white-space: nowrap;
}

.status-indicator {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-right: 4px;
}

.status--green { background-color: var(--dov-status-success-text); }
.status--red { background-color: var(--dov-status-danger-text); }
.status--gray { background-color: var(--dov-status-muted); }

.text-danger {
  color: var(--dov-status-danger-text);
  font-weight: 600;
}

.detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>

<style>
/* 设备详情抽屉深色主题（仅深色主题生效） */
html[data-theme='dark'] .device-detail-drawer {
  background: #161b22 !important;
}
html[data-theme='dark'] .device-detail-drawer .el-drawer__header {
  background: #161b22 !important;
  border-bottom: 1px solid #21262d !important;
  color: #e6edf3 !important;
}
html[data-theme='dark'] .device-detail-drawer .el-drawer__title {
  color: #e6edf3 !important;
}
html[data-theme='dark'] .device-detail-drawer .el-drawer__body {
  background: #161b22 !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .device-detail-drawer .el-drawer__close-btn {
  color: #8b949e !important;
}
html[data-theme='dark'] .device-detail-drawer .el-drawer__close-btn:hover {
  color: #e6edf3 !important;
}
</style>
