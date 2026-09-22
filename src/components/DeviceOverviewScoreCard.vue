<template>
  <div class="stat-cards" :class="{ 'is-loading': loading }">
    <div v-if="allDevices.length === 0 && !loading" class="stat-cards__empty">
      <el-empty description="暂无设备数据" :image-size="60" />
    </div>

    <template v-else>
      <div class="stat-cards__row">
        <!-- 总设备 - 蓝色 -->
        <div
          class="stat-card stat-card--blue"
          :class="{ 'is-active': activeFilter === 'all' }"
          @click="selectFilter('all')"
        >
          <div class="stat-card__icon">
            <span class="diamond diamond--blue">◆</span>
          </div>
          <div class="stat-card__body">
            <div class="stat-card__num">{{ totalCount }}</div>
            <div class="stat-card__label">
              全部设备
              <span class="stat-card__pct">{{ totalCount ? '100 %' : '—' }}</span>
            </div>
          </div>
        </div>

        <!-- 有告警设备 - 红色 -->
        <div
          class="stat-card stat-card--red"
          :class="{ 'is-active': activeFilter === 'has-alarm' }"
          @click="selectFilter('has-alarm')"
        >
          <div class="stat-card__icon">
            <span class="diamond diamond--red">◆</span>
          </div>
          <div class="stat-card__body">
            <div class="stat-card__num">{{ alarmCount }}</div>
            <div class="stat-card__label">
              有告警设备
              <span class="stat-card__pct">{{ alarmPct }}</span>
            </div>
          </div>
        </div>

        <!-- 无告警设备 - 绿色 -->
        <div
          class="stat-card stat-card--green"
          :class="{ 'is-active': activeFilter === 'no-alarm' }"
          @click="selectFilter('no-alarm')"
        >
          <div class="stat-card__icon">
            <span class="diamond diamond--green">◆</span>
          </div>
          <div class="stat-card__body">
            <div class="stat-card__num">{{ noAlarmCount }}</div>
            <div class="stat-card__label">
              无告警设备
              <span class="stat-card__pct">{{ noAlarmPct }}</span>
            </div>
          </div>
        </div>

        <!-- 在线设备 - 青色 -->
        <div
          class="stat-card stat-card--cyan"
          :class="{ 'is-active': activeFilter === 'online' }"
          @click="selectFilter('online')"
        >
          <div class="stat-card__icon">
            <span class="diamond diamond--cyan">◆</span>
          </div>
          <div class="stat-card__body">
            <div class="stat-card__num">{{ onlineCount }}</div>
            <div class="stat-card__label">
              在线设备
              <span class="stat-card__pct">{{ onlinePct }}</span>
            </div>
          </div>
        </div>

        <!-- 离线设备 - 灰色 -->
        <div
          class="stat-card stat-card--gray"
          :class="{ 'is-active': activeFilter === 'offline' }"
          @click="selectFilter('offline')"
        >
          <div class="stat-card__icon">
            <span class="diamond diamond--gray">◆</span>
          </div>
          <div class="stat-card__body">
            <div class="stat-card__num">{{ offlineCount }}</div>
            <div class="stat-card__label">
              离线设备
              <span class="stat-card__pct">{{ offlinePct }}</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ElEmpty } from 'element-plus';
import type { DeviceOverview } from '@/types/device-overview';

defineOptions({ name: 'DeviceOverviewScoreCard' });

export type StatFilterValue = 'all' | 'has-alarm' | 'no-alarm' | 'online' | 'offline';

const props = withDefaults(
  defineProps<{
    allDevices: DeviceOverview[];
    activeFilter: StatFilterValue;
    loading?: boolean;
  }>(),
  { loading: false },
);

const emit = defineEmits<{
  'update:activeFilter': [value: StatFilterValue];
}>();

const totalCount = computed(() => props.allDevices.length);
const alarmCount = computed(() => props.allDevices.filter((d) => d.alarmWeeklyTotal > 0).length);
const noAlarmCount = computed(() => props.allDevices.filter((d) => d.alarmWeeklyTotal === 0).length);
const onlineCount = computed(() => props.allDevices.filter((d) => d.onlineStatus === 'online').length);
const offlineCount = computed(() => props.allDevices.filter((d) => d.onlineStatus === 'offline').length);

const total = computed(() => props.allDevices.length || 1);

const alarmPct = computed(() => {
  return Math.round((alarmCount.value / total.value) * 100) + ' %';
});

const noAlarmPct = computed(() => {
  return Math.round((noAlarmCount.value / total.value) * 100) + ' %';
});

const onlinePct = computed(() => {
  return Math.round((onlineCount.value / total.value) * 100) + ' %';
});

const offlinePct = computed(() => {
  return Math.round((offlineCount.value / total.value) * 100) + ' %';
});

function selectFilter(value: StatFilterValue) {
  emit('update:activeFilter', value);
}
</script>

<style scoped>
.stat-cards {
  margin-bottom: 12px;
}

.stat-cards.is-loading {
  opacity: 0.6;
  pointer-events: none;
}

.stat-cards__empty {
  padding: 8px 0;
}

.stat-cards__row {
  display: flex;
  gap: 8px;
}

/* ── 卡片基础 ── */
.stat-card {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 8px;
  cursor: pointer;
  user-select: none;
  transition: transform 0.15s, box-shadow 0.15s;
  position: relative;
  overflow: hidden;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
}

.stat-card.is-active {
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.6), 0 4px 16px rgba(0, 0, 0, 0.18);
  transform: translateY(-2px);
}

/* ── 菱形图标 ── */
.stat-card__icon {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.diamond {
  font-size: 28px;
  line-height: 1;
}

/* ── 内容区 ── */
.stat-card__body {
  min-width: 0;
}

.stat-card__num {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
  color: #fff;
}

.stat-card__label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.85);
  white-space: nowrap;
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.stat-card__pct {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.65);
}

/* ── 蓝色（总设备） ── */
.stat-card--blue {
  background: linear-gradient(135deg, #4b8cf7 0%, #3672e8 100%);
}
.diamond--blue { color: rgba(255, 255, 255, 0.5); }

/* ── 红色（有告警设备） ── */
.stat-card--red {
  background: linear-gradient(135deg, var(--el-color-danger) 0%, var(--el-color-danger-dark-2) 100%);
}
.diamond--red { color: rgba(255, 255, 255, 0.5); }

/* ── 绿色（无告警设备） ── */
.stat-card--green {
  background: linear-gradient(135deg, var(--el-color-success) 0%, var(--el-color-success-dark-2) 100%);
}
.diamond--green { color: rgba(255, 255, 255, 0.5); }

/* ── 青色（在线设备） ── */
.stat-card--cyan {
  background: linear-gradient(135deg, #36cfc9 0%, #13a8a2 100%);
}
.diamond--cyan { color: rgba(255, 255, 255, 0.5); }

/* ── 灰色（离线设备） ── */
.stat-card--gray {
  background: linear-gradient(135deg, #909399 0%, #73767a 100%);
}
.diamond--gray { color: rgba(255, 255, 255, 0.5); }
</style>
