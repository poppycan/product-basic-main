<template>
  <div class="device-card" @dblclick="emit('edit', device)">
    <!-- 头区：设备标识信息 -->
    <div class="card__header">
      <div class="card__identity">
        <div class="card__title-row">
          <span v-if="device.deviceType === 'other'" class="card__type-icon card__type-icon--other">📡</span>
          <img v-else :src="typeIcon" class="card__type-icon" :class="'icon--' + device.deviceType" :alt="deviceTypeLabel" />
          <span class="card__name">{{ device.deviceName }}</span>
          <!-- 主备标签 -->
          <el-tag v-if="device.deviceRole === 'master'" type="primary" effect="light" size="small">主</el-tag>
          <el-tag v-if="device.deviceRole === 'standby'" type="info" effect="light" size="small">备</el-tag>
          <!-- 告警标签（配色与安全策略评分标签 .policy-score-tag 高/中/低一致） -->
          <el-tag v-if="filteredAlarmBreakdown.high > 0" type="danger" effect="light" size="small" class="alarm-tag level-tag--high" @click.stop="emitAlarmLevel('high')">
            高 {{ filteredAlarmBreakdown.high }}
          </el-tag>
          <el-tag v-if="filteredAlarmBreakdown.medium > 0" type="warning" effect="light" size="small" class="alarm-tag level-tag--medium" @click.stop="emitAlarmLevel('medium')">
            中 {{ filteredAlarmBreakdown.medium }}
          </el-tag>
          <el-tag v-if="filteredAlarmBreakdown.low > 0" type="info" effect="light" size="small" class="alarm-tag level-tag--low" @click.stop="emitAlarmLevel('low')">
            低 {{ filteredAlarmBreakdown.low }}
          </el-tag>
          <!-- 右侧操作区（采集失败警告 + 更多操作） -->
          <span class="card__actions">
            <!-- 采集失败警示感叹号 -->
            <el-tooltip
              v-if="showCollectionFailIcon"
              placement="top"
              :show-after="200"
              effect="dark"
            >
              <template #content>
                <div class="card__fail-tooltip">
                  <div>{{ device.lastCollectionTime || '-' }}</div>
                  <div>采集失败：{{ device.collectionFailReason || '未知原因' }}</div>
                </div>
              </template>
              <span class="card__fail-warn-icon">
                <el-icon :size="15"><WarningFilled /></el-icon>
              </span>
            </el-tooltip>
            <!-- 右上角更多操作 -->
            <el-popover
              :visible="actionPopoverVisible"
              placement="bottom-end"
              :width="140"
              :trigger="('manual' as any)"
              popper-class="card-action-popover"
              @hide="actionPopoverVisible = false"
            >
              <template #reference>
                <span class="card__more-btn" @click.stop="toggleActionPopover">
                  <el-icon :size="16"><MoreFilled /></el-icon>
                </span>
              </template>
            <div class="action-popover-menu">
              <div class="action-menu-item" :class="{ 'action-menu-item--disabled': isNeverCollected }" @click="!isNeverCollected && emit('detail', device)">查看明细</div>
              <div class="action-menu-item" @click="emit('edit', device)">编辑设备</div>
              <div class="action-menu-item action-menu-item--danger" @click="handleDelete">取消监控</div>
            </div>
          </el-popover>
          </span>
        </div>
        <div class="card__meta">
          {{ device.deviceIp }} · {{ deviceTypeLabel }} · {{ device.groupName }}
          <template v-if="device.location">
            · {{ locationIcon }} {{ locationLabel }}
          </template>
        </div>
      </div>
    </div>

    <!-- 从未采集过数据 → 纯文字提示 -->
    <template v-if="isNeverCollected">
      <div class="card__fail">
        <span class="card__fail-msg">还未采集过数据</span>
      </div>
    </template>

    <!-- 采集失败（但有历史数据）→ 数值显示"-"，趋势图正常显示 -->
    <template v-else-if="isLastCollectionFailed">
    <div class="card__hardware" @click="emit('detail', device)">
      <!-- 四大统计块（数值显示"-"） -->
      <div class="hw-blocks">
        <!-- 接口 -->
        <div class="hw-block hw-block--narrow hw-block--ok">
          <span class="hw-block__value">
            <span class="hw-stat-down">-</span>
            <span class="hw-stat-sep">/</span>
            <span class="hw-stat-up">-</span>
          </span>
          <span class="hw-block__label">接口(DOWN/UP)</span>
        </div>
        <!-- 风扇 -->
        <div class="hw-block hw-block--narrow hw-block--ok">
          <span class="hw-block__value">
            <span class="hw-stat-down">-</span>
            <span class="hw-stat-sep">/</span>
            <span class="hw-stat-up">-</span>
          </span>
          <span class="hw-block__label">风扇(异常/正常)</span>
        </div>
        <!-- 电源 -->
        <div class="hw-block hw-block--narrow hw-block--ok">
          <span class="hw-block__value">
            <span class="hw-stat-down">-</span>
            <span class="hw-stat-sep">/</span>
            <span class="hw-stat-up">-</span>
          </span>
          <span class="hw-block__label">电源(离线/在线)</span>
        </div>
        <!-- CPU 温度 -->
        <div class="hw-block hw-block--narrow hw-block--ok">
          <span class="hw-block__value">-°C</span>
          <span class="hw-block__label">最高CPU温度</span>
        </div>
      </div>

      <!-- 趋势图（正常显示） -->
      <div class="hw-resources">
        <!-- 内存趋势（多实例） -->
        <div class="hw-resource-row">
          <div class="hw-resource-row__top">
            <span class="hw-resource-label">内存</span>
            <span class="hw-resource-pct usage--na">-</span>
          </div>
          <DeviceOverviewTrendSpark
            v-if="device.memoryUsageTrend.length"
            :values="device.memoryUsageTrend"
            :threshold="88"
            :width="500"
            :height="60"
            color="#8b949e"
            :area="true"
            :show-grid="false"
            class="hw-trend-full"
          />
        </div>
        <!-- CPU 趋势 -->
        <div class="hw-resource-row">
          <div class="hw-resource-row__top">
            <span class="hw-resource-label">CPU</span>
            <span class="hw-resource-pct usage--na">-</span>
          </div>
          <DeviceOverviewTrendSpark
            v-if="device.cpuUsageTrend.length"
            :values="device.cpuUsageTrend"
            :threshold="85"
            :width="500"
            :height="60"
            color="#8b949e"
            :area="true"
            :show-grid="false"
            class="hw-trend-full"
          />
        </div>
        <!-- 磁盘：纯数值显示"-" -->
        <div class="hw-resource-row hw-disk-row">
          <span class="hw-disk-label">磁盘</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">使用率</span>
            <span class="hw-disk-item__val usage--na">-</span>
          </span>
          <span class="hw-disk-sep">|</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">总量</span>
            <span class="hw-disk-item__val">-</span>
          </span>
          <span class="hw-disk-sep">|</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">占用</span>
            <span class="hw-disk-item__val usage--na">-</span>
          </span>
          <span class="hw-disk-sep">|</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">剩余</span>
            <span class="hw-disk-item__val usage--na">-</span>
          </span>
        </div>
      </div>
    </div>
    </template>

    <!-- 采集正常 → 显示硬件数据 -->
    <template v-else>
    <div class="card__hardware" @click="emit('detail', device)">
      <!-- 四大统计块 -->
      <div class="hw-blocks">
        <!-- 接口 -->
        <div class="hw-block hw-block--narrow" :class="device.interfaceDownCount === 0 ? 'hw-block--ok' : 'hw-block--bad'">
          <span class="hw-block__value">
            <span class="hw-stat-down" :class="{ 'has-down': device.interfaceDownCount > 0 }">{{ device.interfaceDownCount }}</span>
            <span class="hw-stat-sep">/</span>
            <span class="hw-stat-up">{{ device.interfaceUpCount }}</span>
          </span>
          <span class="hw-block__label">接口(DOWN/UP)</span>
        </div>
        <!-- 风扇 -->
        <div class="hw-block hw-block--narrow" :class="fanAbnormalCount === 0 ? 'hw-block--ok' : 'hw-block--bad'">
          <span class="hw-block__value">
            <span class="hw-stat-down" :class="{ 'has-down': fanAbnormalCount > 0 }">{{ fanAbnormalCount }}</span>
            <span class="hw-stat-sep">/</span>
            <span class="hw-stat-up">{{ fanNormalCount }}</span>
          </span>
          <span class="hw-block__label">风扇(异常/正常)</span>
        </div>
        <!-- 电源 -->
        <div class="hw-block hw-block--narrow" :class="powerOfflineCount === 0 ? 'hw-block--ok' : 'hw-block--bad'">
          <span class="hw-block__value">
            <span class="hw-stat-down" :class="{ 'has-down': powerOfflineCount > 0 }">{{ powerOfflineCount }}</span>
            <span class="hw-stat-sep">/</span>
            <span class="hw-stat-up">{{ powerOnlineCount }}</span>
          </span>
          <span class="hw-block__label">电源(离线/在线)</span>
        </div>
        <!-- CPU 温度（多CPU取最高） -->
        <div class="hw-block hw-block--narrow" :class="cpuTempBlockClass">
          <span class="hw-block__value">{{ device.temperature }}°C</span>
          <span class="hw-block__label">最高CPU温度</span>
        </div>
      </div>

      <!-- 趋势图（纵向占满行） -->
      <div class="hw-resources">
        <!-- 内存趋势（多实例多线段） -->
        <div class="hw-resource-row">
          <div class="hw-resource-row__top">
            <span class="hw-resource-label">内存</span>
            <span class="hw-resource-pct" :class="usageColorClass(device.memoryUsage)">{{ memoryInstanceLabel }}</span>
          </div>
          <DeviceOverviewTrendSpark
            v-if="device.memoryUsageTrend.length"
            :values="device.memoryUsageTrend"
            :threshold="88"
            :width="500"
            :height="60"
            :color="usageTrendColor(device.memoryUsage)"
            :area="true"
            :show-grid="false"
            class="hw-trend-full"
          />
        </div>
        <!-- CPU 趋势 -->
        <div class="hw-resource-row">
          <div class="hw-resource-row__top">
            <span class="hw-resource-label">CPU</span>
            <span class="hw-resource-pct" :class="usageColorClass(device.cpuUsage)">{{ cpuInstanceLabel }}</span>
          </div>
          <DeviceOverviewTrendSpark
            v-if="device.cpuUsageTrend.length"
            :values="device.cpuUsageTrend"
            :threshold="85"
            :width="500"
            :height="60"
            :color="usageTrendColor(device.cpuUsage)"
            :area="true"
            :show-grid="false"
            class="hw-trend-full"
          />
        </div>
        <!-- 磁盘：纯数值显示 -->
        <div class="hw-resource-row hw-disk-row">
          <span class="hw-disk-label">磁盘</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">使用率</span>
            <span class="hw-disk-item__val" :class="usageColorClass(device.diskUsage)">{{ device.diskUsage }}%</span>
          </span>
          <span class="hw-disk-sep">|</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">总量</span>
            <span class="hw-disk-item__val">{{ diskMax }}</span>
          </span>
          <span class="hw-disk-sep">|</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">占用</span>
            <span class="hw-disk-item__val" :class="usageColorClass(device.diskUsage)">{{ diskUsed }}</span>
          </span>
          <span class="hw-disk-sep">|</span>
          <span class="hw-disk-item">
            <span class="hw-disk-item__label">剩余</span>
            <span class="hw-disk-item__val" :class="usageColorClass(device.diskUsage)">{{ diskRemaining }}</span>
          </span>
        </div>
      </div>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { MoreFilled, WarningFilled } from '@element-plus/icons-vue'
import { ElMessage, ElPopover, ElMessageBox, ElTooltip } from 'element-plus'
import DeviceOverviewTrendSpark from '@/components/DeviceOverviewTrendSpark.vue'
import type { DeviceOverview } from '@/types/device-overview'
import { DEVICE_TYPE_LABEL, LOCATION_META } from '@/types/device-overview'

defineOptions({ name: 'DeviceOverviewCard' })

const props = defineProps<{
  device: DeviceOverview;
  /** 时间范围过滤 */
  timeRange?: [string, string] | null;
}>()
const emit = defineEmits<{
  (e: 'edit', d: DeviceOverview): void
  (e: 'alarm', d: DeviceOverview): void
  (e: 'detail', d: DeviceOverview): void
  (e: 'alarm-level', d: DeviceOverview, level: string): void
  (e: 'config-fail', d: DeviceOverview): void
  (e: 'delete', d: DeviceOverview): void
}>()

// ── 设备类型 icon ──
const typeIconMap: Record<string, string> = {
  firewall: '/src/assets/icons/防火墙@2x.png',
  'router-switch': '/src/assets/icons/路由器.png',
  'load-balance': '/src/assets/icons/负载均衡.png',
}
const typeIcon = computed(() => typeIconMap[props.device.deviceType] ?? '')
const deviceTypeLabel = computed(() => DEVICE_TYPE_LABEL[props.device.deviceType] ?? '')

// ── 位置 ──
const locationMeta = computed(() => props.device.location ? LOCATION_META[props.device.location] : null)
const locationLabel = computed(() => locationMeta.value?.label ?? '')
const locationIcon = computed(() => locationMeta.value?.icon ?? '📍')

// ── 采集失败判定（基于选中时间段内最后一次采集状态） ──
/** 设备从未采集过数据 */
const isNeverCollected = computed(() => props.device.neverCollected === true)

/** 选中时间段内最后一次采集失败（但有历史数据） */
const isLastCollectionFailed = computed(() =>
  !isNeverCollected.value && props.device.lastCollectionSuccess === false
)

/** 是否显示右上角采集失败警示感叹号 */
const showCollectionFailIcon = computed(() =>
  isNeverCollected.value || isLastCollectionFailed.value
)

// ── 告警数格式化 ──
function emitAlarmLevel(level: string) {
  emit('alarm-level', props.device, level)
}

// ── CPU 温度块颜色 ──
const cpuTempBlockClass = computed(() => {
  const t = props.device.temperature
  if (t > 90) return 'hw-block--bad'
  if (t >= 75) return 'hw-block--warn'
  return 'hw-block--ok'
})

// ── 多实例瞬时值标签 ──
const memoryInstanceLabel = computed(() => {
  const mods = props.device.memoryModules;
  if (!mods?.length) return props.device.memoryUsage + '%';
  return Math.max(...mods.map(m => m.usage)) + '%';
});

const cpuInstanceLabel = computed(() => {
  const cpus = props.device.cpus;
  if (!cpus?.length) return props.device.cpuUsage + '%';
  return Math.max(...cpus.map(c => c.usage)) + '%';
});

// ── 风扇统计 ──
const fanNormalCount = computed(() => props.device.hardwareStatus?.fanNormal !== false ? 2 : 1)
const fanAbnormalCount = computed(() => props.device.hardwareStatus?.fanNormal !== false ? 0 : 1)

// ── 电源统计 ──
const powerOnlineCount = computed(() => props.device.hardwareStatus?.powerNormal !== false ? 2 : 1)
const powerOfflineCount = computed(() => props.device.hardwareStatus?.powerNormal !== false ? 0 : 1)

// ── 磁盘数值（模拟） ──
const diskTotalTB = 2.1
const diskMax = computed(() => diskTotalTB + 'T')
const diskUsed = computed(() => {
  const used = (props.device.diskUsage / 100) * diskTotalTB
  return used >= 1 ? used.toFixed(0) + 'G' : (used * 1024).toFixed(0) + 'M'
})
const diskRemaining = computed(() => {
  const remain = ((100 - props.device.diskUsage) / 100) * diskTotalTB
  return remain >= 1 ? remain.toFixed(1) + 'T' : (remain * 1024).toFixed(0) + 'G'
})

// ── 使用率颜色 ──
function usageColorClass(usage: number): string {
  if (usage >= 85) return 'usage--danger'
  if (usage >= 60) return 'usage--warn'
  return 'usage--ok'
}

function usageTrendColor(usage: number): string {
  if (usage >= 85) return '#f85149'
  if (usage >= 60) return '#d29922'
  return '#3fb950'
}

// ── 右上角操作弹窗 ──
const actionPopoverVisible = ref(false)

function toggleActionPopover() {
  actionPopoverVisible.value = !actionPopoverVisible.value
}

function handleDelete() {
  actionPopoverVisible.value = false
  ElMessageBox.confirm(
    `确定取消对设备「${props.device.deviceName}」的监控吗？取消后该设备将不再出现在概览列表中。`,
    '取消监控',
    {
      confirmButtonText: '确定取消',
      cancelButtonText: '再想想',
      type: 'warning',
    },
  )
    .then(() => {
      emit('delete', props.device)
    })
    .catch(() => {
      // 用户取消，不做操作
    })
}

void ElMessage;

// ── 按时间范围过滤后的告警数 ──
const filteredAlarmWeeklyTotal = computed(() => {
  if (!props.timeRange || props.timeRange.length !== 2) {
    return props.device.alarmWeeklyTotal;
  }
  try {
    const [startStr, endStr] = props.timeRange;
    const startTs = new Date(startStr).getTime();
    const endTs = new Date(endStr).getTime();
    const rangeDays = Math.max(0, (endTs - startTs) / (1000 * 60 * 60 * 24));
    // 告警数据为最近7天周级汇总，按选中天数比例折算
    const baseDays = 7;
    const ratio = Math.min(1, rangeDays / baseDays);
    return Math.max(0, Math.round(props.device.alarmWeeklyTotal * ratio));
  } catch {
    return props.device.alarmWeeklyTotal;
  }
});

const filteredAlarmBreakdown = computed(() => {
  if (!props.timeRange || props.timeRange.length !== 2) {
    return props.device.alarmLevelBreakdown;
  }
  const orig = props.device.alarmLevelBreakdown;
  const origTotal = orig.high + orig.medium + orig.low || 1;
  const filtered = filteredAlarmWeeklyTotal.value || 0;
  const scale = origTotal > 0 ? filtered / origTotal : 0;
  let h = Math.round(orig.high * scale);
  let m = Math.round(orig.medium * scale);
  let l = filtered - h - m;
  if (l < 0) { m += l; l = 0; }
  if (m < 0) { h += m; m = 0; }
  return {
    high: Math.max(0, h),
    medium: Math.max(0, m),
    low: Math.max(0, l),
  };
});
</script>

<style scoped>
.device-card {
  background: var(--dov-bg-panel);
  border: 1px solid var(--dov-border);
  border-radius: 6px;
  padding: 10px 12px 8px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--dov-text);
  cursor: default;
  transition: border-color 0.15s, box-shadow 0.15s;
  display: flex;
  flex-direction: column;
  border-left: 3px solid var(--dov-border);
}
.device-card:hover {
  box-shadow: 0 2px 12px rgba(0,0,0,0.4);
  border-color: var(--dov-accent);
}

/* ── 头区 ── */
.card__header {
  margin-bottom: 8px;
}
.card__title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.card__type-icon { width: 16px; height: 16px; flex-shrink: 0; }
.card__name { font-size: 14px; font-weight: 600; color: var(--dov-text-strong); }

.card__meta { font-size: 11px; color: var(--dov-text-secondary); margin-top: 2px; }

/* ── 更新时间标签 ── */
.config-fetch-tag {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 6px;
  height: 17px;
  font-size: 11px;
  line-height: 17px;
  border-radius: 3px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  background: var(--dov-status-success-bg);
  color: var(--dov-status-success-text);
  transition: none;
}
.config-fetch-tag:hover {
  opacity: 0.8;
}
.config-fetch-tag--warning {
  background: var(--dov-status-danger-bg);
  color: var(--dov-status-danger-text);
}
.config-fetch-tag--warning:hover {
  opacity: 0.8;
}

/* ── 采集失败提示 ── */
.card__fail {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px 12px;
  background: var(--dov-bg-deep);
  border-radius: 8px;
  border: 1px solid var(--dov-bg-soft);
  margin-bottom: 8px;
}

.card__fail-msg {
  font-size: 11px;
  color: var(--dov-text-secondary);
}

/* ══════════════════════════════════════════════ */
/*  ⭐ 硬件状态区（点击弹出明细）                    */
/* ══════════════════════════════════════════════ */
.card__hardware {
  background: var(--dov-bg-deep);
  border-radius: 8px;
  padding: 10px 10px 8px;
  border: 1px solid var(--dov-bg-soft);
  cursor: pointer;
  transition: border-color 0.15s;
}
.card__hardware:hover {
  border-color: var(--dov-accent);
}

/* 四大色块（接口/风扇/电源/CPU温度） */
.hw-blocks {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}
.hw-block {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 4px 4px;
  border-radius: 6px;
  border: 1px solid transparent;
  transition: background 0.15s;
}
.hw-block--ok {
  background: var(--dov-status-success-bg);
  border-color: var(--dov-status-success-border);
}
.hw-block--bad {
  background: var(--dov-status-danger-bg);
  border-color: var(--dov-status-danger-border);
}
.hw-block--warn {
  background: var(--dov-status-warning-bg);
  border-color: var(--dov-status-warning-border);
}
.hw-block__value { font-size: 13px; font-weight: 700; line-height: 1.2; }
.hw-block--ok .hw-block__value { color: var(--dov-status-success-text); }
.hw-block--bad .hw-block__value { color: var(--dov-status-danger-text); }
.hw-block--warn .hw-block__value { color: var(--dov-status-warning-text); }
.hw-block__label { font-size: 10px; color: var(--dov-text-secondary); margin-top: 1px; white-space: nowrap; }

.hw-block--narrow {
  flex: 1;
  min-width: 0;
}

/* 统计数值分色 */
.hw-stat-down {
  transition: color 0.15s;
}
.hw-stat-down.has-down {
  color: var(--dov-status-danger-text);
}
.hw-block--ok .hw-stat-down {
  color: var(--dov-status-success-text);
}
.hw-stat-sep {
  color: var(--dov-text-secondary);
  margin: 0 1px;
}
.hw-stat-up {
  color: var(--dov-status-success-text);
}
.hw-block--bad .hw-stat-up {
  color: var(--dov-status-success-text);
}

/* ── 右上角更多操作按钮 ── */
.card__more-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  color: var(--dov-text-secondary);
  cursor: pointer;
  transition: background 0.15s;
}

/* 右侧操作区 */
.card__actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
/* ── 采集失败警示感叹号 ── */
.card__fail-warn-icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  color: var(--dov-status-danger-text);
  cursor: help;
  transition: opacity 0.15s;
}
.card__fail-warn-icon:hover {
  opacity: 0.75;
}

/* ── 采集失败 tooltip 内容 ── */
.card__fail-tooltip {
  font-size: 12px;
  line-height: 1.6;
}
.card__more-btn:hover {
  background: var(--dov-bg-soft);
  color: var(--dov-accent);
}
.action-popover-menu {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.action-menu-item {
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
  border-radius: 4px;
  color: var(--dov-text);
  transition: background 0.15s;
  white-space: nowrap;
}
.action-menu-item:hover {
  background: var(--dov-bg-soft);
}
.action-menu-item--danger {
  color: var(--dov-status-danger-text);
}
.action-menu-item--danger:hover {
  background: var(--dov-status-danger-bg);
}
.action-menu-item--disabled {
  color: var(--dov-status-muted);
  cursor: not-allowed;
  pointer-events: none;
}

/* 趋势图 — 纵向单列占满行 */
.hw-resources {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hw-resource-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.hw-resource-row__top {
  display: flex;
  align-items: center;
  gap: 4px;
}

.hw-resource-label {
  font-size: 11px;
  color: var(--dov-text-secondary);
  font-weight: 500;
  flex-shrink: 0;
}

.hw-resource-pct {
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}
.usage--ok { color: var(--dov-status-success-text); }
.usage--warn { color: var(--dov-status-warning-text); }
.usage--danger { color: var(--dov-status-danger-text); }
.usage--na { color: var(--dov-text-secondary); }

/* 趋势图铺满行 */
.hw-trend-full {
  width: 100%;
}
.hw-trend-full :deep(.trend-spark__svg) {
  width: 100% !important;
  flex-shrink: 1;
  max-width: 100%;
}

/* ── 磁盘数值行 ── */
.hw-disk-row {
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
}

.hw-disk-label {
  font-size: 11px;
  color: var(--dov-text-secondary);
  font-weight: 500;
  flex-shrink: 0;
}

.hw-disk-item {
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 11px;
}

.hw-disk-item__label {
  color: var(--dov-text-secondary);
}

.hw-disk-item__val {
  font-weight: 600;
}

.hw-disk-sep {
  color: var(--dov-border);
  font-size: 10px;
}

/* ── 采集失败提示 ── */
.card__fail {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 12px;
  background: var(--dov-bg-deep);
  border-radius: 8px;
  border: 1px solid var(--dov-bg-soft);
  margin-bottom: 8px;
}

.card__fail-icon {
  color: var(--dov-text-secondary);
}

.card__fail-text {
  font-size: 13px;
  color: var(--dov-text-secondary);
}

.card__fail :deep(.el-button--primary.is-link) {
  font-size: 11px;
  color: var(--dov-status-success-text);
}

/* ── 告警标签（ElTag，点击按等级过滤） ── */
.alarm-tag {
  cursor: pointer;
  flex-shrink: 0;
}
.alarm-tag:hover {
  opacity: 0.8;
}

/* 配置更新弹窗 */
.card__type-icon.icon--firewall { filter: hue-rotate(200deg) saturate(1.2); }
.card__type-icon.icon--router-switch { filter: sepia(0.3) hue-rotate(320deg); border-radius: 2px; }
.card__type-icon.icon--load-balance { filter: hue-rotate(280deg) saturate(1.3); border-radius: 2px; }
.card__type-icon--other { font-size: 14px; line-height: 16px; }

/* 配置更新弹窗 */
.config-info { margin-bottom: 16px; }
.config-info__row { display: flex; align-items: center; padding: 4px 0; font-size: 13px; }
.config-info__row .k { width: 90px; color: var(--dov-text-secondary); flex-shrink: 0; }
.config-info__row .v { color: var(--dov-text); }
.config-upload { margin-top: 12px; }
.config-file-name { font-size: 12px; color: var(--dov-accent); margin-top: 8px; }
</style>

<style>
/* 卡片操作弹窗深色主题（仅深色主题生效）— 渲染在 body 下，需非 scoped */
html[data-theme='dark'] .card-action-popover {
  background: #1c2128 !important;
  border: 1px solid #30363d !important;
  color: #c9d1d9 !important;
  padding: 4px !important;
}
html[data-theme='dark'] .card-action-popover .el-popper__arrow::before {
  background: #1c2128 !important;
  border: 1px solid #30363d !important;
}
</style>
