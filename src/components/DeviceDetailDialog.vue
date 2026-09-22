<template>
  <el-dialog
    :model-value="visible"
    :width="isFullscreen ? '100%' : '800px'"
    :top="isFullscreen ? '0' : '3vh'"
    :fullscreen="isFullscreen"
    destroy-on-close
    class="device-detail-dialog"
    @close="emit('close')"
  >
    <!-- 自定义 header：标题 + 按钮 -->
    <template #header>
      <div class="detail-dialog-header">
        <span class="detail-dialog-header__title">
          设备明细：{{ device?.deviceName ?? '' }}
        </span>
        <div class="detail-dialog-header__right">
          <el-button @click="isFullscreen = !isFullscreen" size="small">
            <el-icon><FullScreen v-if="!isFullscreen" /><CopyDocument v-else /></el-icon>
            {{ isFullscreen ? '还原' : '最大化' }}
          </el-button>
          <el-button @click="emit('close')" size="small">关闭</el-button>
        </div>
      </div>
    </template>
    <div v-if="device" class="detail-body" :class="{ 'detail-body--full': isFullscreen }">
      <!-- ═══ 设备基础信息概要（顶部） ═══ -->
      <div class="detail-summary-bar">
        <div class="detail-summary-bar__left">
          <img v-if="typeIconSrc" :src="typeIconSrc" class="detail-summary-icon" :alt="deviceTypeLabel" />
          <span v-else class="detail-summary-icon detail-summary-icon--text">📡</span>
          <span class="detail-summary-name">{{ device.deviceName }}</span>
          <span class="detail-summary-meta">
            {{ device.deviceIp }} · {{ deviceTypeLabel }}
            <template v-if="device.groupName"> · {{ device.groupName }}</template>
            <template v-if="device.location"> · {{ detailLocationLabel }}</template>
          </span>
        </div>
        <div class="detail-summary-bar__right">
          <el-date-picker
            v-model="detailTimeRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            format="YYYY-MM-DD HH:mm"
            value-format="YYYY-MM-DD HH:mm"
            :shortcuts="detailTimeShortcuts"
            unlink-panels
            size="small"
            class="detail-time-picker"
          />
        </div>
      </div>

      <!-- ═══ 设备硬件信息 ═══ -->
      <h4 class="detail-section__title">设备硬件信息</h4>
      <!-- 采集失败/从未采集 警示横幅 -->
      <div v-if="isDetailFailed" class="detail-fail-banner">
        <el-icon :size="16"><WarningFilled /></el-icon>
        <span v-if="device?.neverCollected">该设备还未采集过数据，以下数值暂不可用。</span>
        <span v-else>
          最近一次采集（{{ device?.lastCollectionTime || '-' }}）失败：{{ device?.collectionFailReason || '未知原因' }}，以下数值取自选中时间段内最后一次采集成功的数据，当前最新值为「-」。
        </span>
      </div>
      <!-- ═══ 第一行：CPU · 内存 · 温度（三列） ═══ -->
      <div class="hardware-row">
        <!-- CPU 使用率 -->
        <div class="hw-card">
          <div class="hw-card__header">
            <span class="hw-card__label">CPU 使用率</span>
            <div class="hw-card__val-wrap">
              <span v-if="isDetailFailed" class="hw-card__val usage--na">-</span>
              <span v-else class="hw-card__val" :class="usageColor(device.cpuUsage)">{{ device.cpuUsage }}%</span>
              <span class="hw-card__latest">最高</span>
            </div>
          </div>
          <div class="hw-card__chart">
            <DeviceOverviewTrendSpark :values="device.cpuUsageTrend" :threshold="85" :width="400" :height="60" :color="isDetailFailed ? '#8b949e' : '#409EFF'" :area="true" />
          </div>
        </div>

        <!-- 内存使用率 -->
        <div class="hw-card">
          <div class="hw-card__header">
            <span class="hw-card__label">内存使用率</span>
            <div class="hw-card__val-wrap">
              <span v-if="isDetailFailed" class="hw-card__val usage--na">-</span>
              <span v-else class="hw-card__val" :class="usageColor(device.memoryUsage)">{{ device.memoryUsage }}%</span>
              <span class="hw-card__latest">最高</span>
            </div>
          </div>
          <div class="hw-card__chart">
            <DeviceOverviewTrendSpark :values="device.memoryUsageTrend" :threshold="88" :width="400" :height="60" :color="isDetailFailed ? '#8b949e' : '#E6A23C'" :area="true" />
          </div>
        </div>

        <!-- CPU 温度 -->
        <div class="hw-card hw-card--temp">
          <div class="hw-card__header">
            <span class="hw-card__label">CPU温度</span>
            <el-tag v-if="isDetailFailed" type="info" size="small" effect="dark">采集失败</el-tag>
            <el-tag v-else :type="cpuTempTagType(device.temperature)" size="small" effect="dark">{{ cpuTempText(device.temperature) }}</el-tag>
          </div>
          <div class="hw-card__val-wrap hw-card__val-wrap--temp">
            <div v-if="isDetailFailed" class="hw-temp-value usage--na">-°C</div>
            <div v-else class="hw-temp-value" :class="tempColor(device.temperature)">
              {{ device.temperature }}°C
            </div>
            <span class="hw-card__latest">最高</span>
          </div>
        </div>
      </div>

      <!-- ═══ 第二行起：硬件网格 ═══ -->
      <div class="hardware-grid">
        <div v-if="device.disks?.length" class="hw-card hw-card--full">
          <div class="hw-card__header">
            <span class="hw-card__label">磁盘（×{{ device.disks.length }}）</span>
          </div>
          <div class="hw-full-grid hw-full-grid--disk">
            <div
              v-for="disk in device.disks"
              :key="disk.name"
              class="hw-full-item hw-full-item--disk"
            >
              <div class="hw-full-item__header">
                <span class="hw-full-item__name">{{ disk.name }}</span>
                <span v-if="isDetailFailed" class="hw-card__val usage--na">-</span>
                <span v-else class="hw-card__val" :class="usageColor(disk.usage)">{{ disk.usage }}%</span>
              </div>
              <div class="hw-disk-bar">
                <el-progress
                  :percentage="isDetailFailed ? 0 : disk.usage"
                  :color="diskItemProgressColor(disk.usage)"
                  :stroke-width="12"
                  :show-text="false"
                />
              </div>
              <div class="hw-disk-info">
                <span v-if="isDetailFailed">剩余 - | 总 -</span>
                <span v-else>剩余 {{ disk.remaining }} | 总 {{ disk.total }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- ═══ 风扇 ═══ -->
        <div class="hw-card hw-card--fan">
          <div class="hw-card__header">
            <span v-if="isDetailFailed" class="hw-card__label">风扇（总数 <em class="hw-stat-blue">-</em> | 正常 <em class="hw-stat-green">-</em> | 异常 <em class="hw-stat-red">-</em>）</span>
            <span v-else class="hw-card__label">风扇（总数 <em class="hw-stat-blue">{{ fans.length }}</em> | 正常 <em class="hw-stat-green">{{ fans.filter(f => f.status === 'normal').length }}</em> | 异常 <em class="hw-stat-red">{{ fans.filter(f => f.status === 'abnormal').length }}</em>）</span>
          </div>
          <div v-if="isDetailFailed" class="hw-fan-list hw-fan-list--empty">
            <span class="hw-fan-empty">暂无数据</span>
          </div>
          <div v-else class="hw-fan-list">
            <div
              v-for="fan in fans"
              :key="fan.name"
              class="hw-fan-tag"
              :class="fan.status === 'normal' ? 'hw-fan-tag--normal' : 'hw-fan-tag--abnormal'"
            >
              <span class="hw-fan-tag__name">{{ fan.name }}</span>
              <span class="hw-fan-tag__speed">{{ fan.speed }} RPM</span>
            </div>
          </div>
        </div>
        <!-- 接口状态 -->
        <div class="hw-card hw-card--fan">
          <div class="hw-card__header">
            <span v-if="isDetailFailed" class="hw-card__label">接口状态（总数 <em class="hw-stat-blue">-</em> | UP <em class="hw-stat-green">-</em> | DOWN <em class="hw-stat-gray">-</em>）</span>
            <span v-else class="hw-card__label">接口状态（总数 <em class="hw-stat-blue">{{ interfaces.length }}</em> | UP <em class="hw-stat-green">{{ device.interfaceUpCount }}</em> | DOWN <em class="hw-stat-gray">{{ device.interfaceDownCount }}</em>）</span>
          </div>
          <div v-if="isDetailFailed" class="hw-intf-list hw-intf-list--empty">
            <span class="hw-fan-empty">暂无数据</span>
          </div>
          <div v-else class="hw-intf-list">
            <span
              v-for="intf in interfaces"
              :key="intf.name"
              class="hw-intf-item"
              :class="intf.status === 'UP' ? 'hw-intf-up' : 'hw-intf-down'"
            >
              {{ intf.name }} {{ intf.status }}
            </span>
          </div>
        </div>
        <!-- 电源状态 -->
        <div class="hw-card hw-card--fan">
          <div class="hw-card__header">
            <span v-if="isDetailFailed" class="hw-card__label">电源状态（总数 <em class="hw-stat-blue">-</em> | 在线 <em class="hw-stat-green">-</em> | 离线 <em class="hw-stat-gray">-</em>）</span>
            <span v-else class="hw-card__label">电源状态（总数 <em class="hw-stat-blue">{{ powerSupplies.length }}</em> | 在线 <em class="hw-stat-green">{{ powerSupplies.filter(p => p.status === 'online').length }}</em> | 离线 <em class="hw-stat-gray">{{ powerSupplies.filter(p => p.status === 'offline').length }}</em>）</span>
          </div>
          <div v-if="isDetailFailed" class="hw-intf-list hw-intf-list--empty">
            <span class="hw-fan-empty">暂无数据</span>
          </div>
          <div v-else class="hw-intf-list">
            <span
              v-for="psu in powerSupplies"
              :key="psu.name"
              class="hw-intf-item"
              :class="psu.status === 'online' ? 'hw-intf-up' : 'hw-intf-down'"
            >
              {{ psu.name }} {{ psu.status === 'online' ? '在线' : '离线' }}
            </span>
          </div>
        </div>
      </div>

      <!-- ═══ 设备告警信息 ═══ -->
      <h4 class="detail-section__title">设备告警信息</h4>
      <div class="detail-alarm-bar">
        <span class="detail-alarm-label">{{ detailTimeRangeLabel }}：</span>
        <span class="detail-alarm-tag detail-alarm-tag--total" @click="alarmFilterLevel = null; alarmFilterStatus = null">
          🔔 {{ alarmSummary.total }}
        </span>
        <span class="detail-alarm-tag detail-alarm-tag--high" :class="{ 'is-active': alarmFilterLevel === 'high' }" @click="toggleLevelFilter('high')">
          高 {{ alarmSummary.high }}
        </span>
        <span class="detail-alarm-tag detail-alarm-tag--medium" :class="{ 'is-active': alarmFilterLevel === 'medium' }" @click="toggleLevelFilter('medium')">
          中 {{ alarmSummary.medium }}
        </span>
        <span class="detail-alarm-tag detail-alarm-tag--low" :class="{ 'is-active': alarmFilterLevel === 'low' }" @click="toggleLevelFilter('low')">
          低 {{ alarmSummary.low }}
        </span>
        <span class="detail-alarm-sep">|</span>
        <span class="detail-alarm-tag detail-alarm-tag--pending" :class="{ 'is-active': alarmFilterStatus === 'pending' }" @click="toggleStatusFilter('pending')">
          待处理 {{ alarmSummary.pending }}
        </span>
        <span class="detail-alarm-tag detail-alarm-tag--done" :class="{ 'is-active': alarmFilterStatus === 'done' }" @click="toggleStatusFilter('done')">
          已处理 {{ alarmSummary.done }}
        </span>
      </div>
      <el-table :data="filteredAlarmTableData" size="small" max-height="240" stripe>
        <el-table-column label="等级" width="60" align="left">
          <template #default="{ row }">
            <span class="detail-alarm-tag" :class="'detail-alarm-tag--' + row.level">{{ levelLabel(row.level) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="100" align="left">
          <template #default="{ row }">{{ formatTime(row.time) }}</template>
        </el-table-column>
        <el-table-column prop="content" label="告警内容" min-width="140" show-overflow-tooltip />
        <el-table-column label="状态" width="100" align="left">
          <template #default="{ row }">
            <template v-if="row.status === 'pending'">
              <span class="detail-alarm-tag detail-alarm-tag--pending">待处理</span>
              <el-tooltip content="去处理" placement="top">
                <el-button type="success" link size="small" @click="handleAlarm(row)"><el-icon><ArrowRight /></el-icon></el-button>
              </el-tooltip>
            </template>
            <span v-else class="detail-alarm-tag detail-alarm-tag--done">已处理</span>
          </template>
        </el-table-column>
      </el-table>

      <!-- ═══ 设备配置信息 ═══ -->
      <h4 class="detail-section__title">设备配置信息</h4>
      <div class="info-grid">
        <div class="info-item"><span class="k">获取方式</span><span class="v">
          <el-tag :type="collectTagType" size="small" effect="dark">{{ fetchModeLabel }}</el-tag>
          <el-tooltip content="刷新配置" placement="top">
            <el-button text size="small" @click="refreshConfig" style="margin-left:4px"><el-icon><Refresh /></el-icon></el-button>
          </el-tooltip>
        </span></div>
        <div class="info-item"><span class="k">采集状态</span><span class="v">
          <el-tag :type="collectTagType" size="small" effect="dark">{{ collectionLabel }}</el-tag>
        </span></div>
        <div class="info-item">
          <span class="k">配置数</span>
          <span class="v v--link" @click="goPage('config-backup')">{{ cfg.configCount }}</span>
        </div>
        <div class="info-item"><span class="k">配置大小</span><span class="v">{{ cfg.configSize }}</span></div>
        <div class="info-item"><span class="k">行数</span><span class="v">{{ cfg.configLines }}</span></div>
        <div class="info-item"><span class="k">解析耗时</span><span class="v">{{ cfg.parseTime }} ms</span></div>
        <div class="info-item"><span class="k">保存耗时</span><span class="v">{{ cfg.saveTime }} ms</span></div>
        <div class="info-item"><span class="k">最近获取时间</span><span class="v">{{ cfg.lastFetchTime || '—' }}</span></div>
        <div class="info-item"><span class="k">最近解析时间</span><span class="v">{{ cfg.lastParseTime || '—' }}</span></div>
        <div class="info-item">
          <span class="k">{{ policyLabel }}</span>
          <span class="v v--link" @click="goPage('policy')">{{ cfg.policyCount }}</span>
        </div>
        <div class="info-item">
          <span class="k">对象数</span>
          <span class="v v--link" @click="goPage('object')">{{ cfg.objectCount }}</span>
        </div>
        <div class="info-item">
          <span class="k">路由数</span>
          <span class="v v--link" @click="goPage('route')">{{ cfg.routeCount }}</span>
        </div>
      </div>

      <!-- 解析结果 -->
      <div class="info-grid">
        <div v-for="item in parseResults" :key="item.name" class="info-item">
          <span class="k">{{ item.name }}</span>
          <span class="v v--link" @click="goPage(item.pageKey)">{{ item.count }}</span>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElDialog, ElTag, ElTable, ElTableColumn, ElButton, ElMessage, ElIcon, ElTooltip, ElProgress, ElDatePicker } from 'element-plus';
import { Refresh, ArrowRight, FullScreen, CopyDocument, WarningFilled } from '@element-plus/icons-vue';
import DeviceOverviewTrendSpark from '@/components/DeviceOverviewTrendSpark.vue';
import type { DeviceOverview, DeviceConfigInfo } from '@/types/device-overview';
import {
  DEVICE_TYPE_LABEL,
  COLLECTION_STATUS_LABEL,
} from '@/types/device-overview';

defineOptions({ name: 'DeviceDetailDialog' });

const props = defineProps<{
  visible: boolean;
  device: DeviceOverview | null;
  /** 从主页传入的初始时间范围 */
  initialTimeRange?: [string, string] | null;
}>();

const emit = defineEmits<{ close: [] }>();

const isFullscreen = ref(true);

// ── 明细弹窗内独立的时间范围 ──
const detailTimeRange = ref<[string, string] | null>(null);

watch(
  () => [props.visible, props.initialTimeRange] as const,
  ([visible, tr]) => {
    if (visible && tr) {
      detailTimeRange.value = [...tr] as [string, string];
    } else if (visible && !tr) {
      detailTimeRange.value = null;
    }
  },
  { immediate: true },
);

/** 明细弹窗时间范围快捷选项 */
const detailTimeShortcuts = [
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

/** 时间范围动态标签文案 */
const detailTimeRangeLabel = computed(() => {
  const tr = detailTimeRange.value;
  if (!tr || tr.length !== 2) return '全部时段';
  try {
    const start = new Date(tr[0]);
    const end = new Date(tr[1]);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '全部时段';
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const today = new Date();
    const todayStr = today.toLocaleDateString();
    if (start.toLocaleDateString() === todayStr && end.toLocaleDateString() === todayStr) return '今日';
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);
    if (start.getTime() === sevenDaysAgo.getTime()) return '最近7天';
    return `${fmt(start)} ~ ${fmt(end)}`;
  } catch {
    return '全部时段';
  }
});

// ── 基础信息 ──
const deviceTypeLabel = computed(() =>
  props.device ? DEVICE_TYPE_LABEL[props.device.deviceType] : '',
);
const collectionLabel = computed(() =>
  props.device ? COLLECTION_STATUS_LABEL[props.device.collectionStatus] : '',
);
const collectTagType = computed(() => {
  const s = props.device?.collectionStatus;
  if (s === 'normal') return 'success';
  if (s === 'abnormal') return 'danger';
  return 'info';
});

function refreshConfig() {
  ElMessage.success('触发配置更新：' + (props.device?.deviceName ?? '') + '（占位）');
}
const fetchModeLabel = computed(() => {
  const map: Record<string, string> = {
    'config-import': '配置导入',
    ssh: 'SSH直连',
    api: 'API获取',
    agent: 'Agent转发',
    local: '本地',
    telnet: 'Telnet',
  };
  return map[props.device?.fetchMode ?? ''] ?? 'SSH直连';
});

// ── 顶部概要信息 ──
const typeIconMap: Record<string, string> = {
  firewall: '/src/assets/icons/防火墙@2x.png',
  'router-switch': '/src/assets/icons/路由器.png',
  'load-balance': '/src/assets/icons/负载均衡.png',
};
const typeIconSrc = computed(() => typeIconMap[props.device?.deviceType ?? ''] ?? '');
const detailLocationLabel = computed(() => {
  if (!props.device?.location) return '';
  const meta: Record<string, { label: string }> = {
    'internet-boundary': { label: '互联网边界' },
    'intranet-edge': { label: '内网外侧' },
    'intranet-inner': { label: '内网内侧' },
  };
  return meta[props.device.location]?.label ?? '';
});

// ── 硬件着色 ──
function usageColor(v: number): string {
  if (v > 80) return 'text-danger';
  if (v >= 60) return 'text-warn';
  return 'text-ok';
}
function tempColor(v: number): string {
  if (v > 90) return 'text-danger';
  if (v >= 75) return 'text-warn';
  return 'text-ok';
}

/** CPU 温度 tag 类型（每个 CPU 独立） */
function cpuTempTagType(v: number): 'danger' | 'warning' | 'success' {
  if (v > 90) return 'danger';
  if (v >= 75) return 'warning';
  return 'success';
}

/** CPU 温度 tag 文案 */
function cpuTempText(v: number): string {
  if (v > 90) return '温度过高';
  if (v >= 75) return '温度偏高';
  return '温度正常';
}

/** 磁盘进度条颜色（每个磁盘独立） */
function diskItemProgressColor(v: number): string {
  if (v > 80) return '#f85149';
  if (v >= 60) return '#d29922';
  return '#3fb950';
}

// ── 硬件信息 ──

/** 明细弹窗内的采集失败判定（与外层卡片联动） */
const policyLabel = computed(() => {
  const t = props.device?.deviceType;
  if (t === 'firewall') return '安全策略数';
  if (t === 'router-switch') return 'ACL策略数';
  if (t === 'load-balance') return 'VS/POOL数';
  return '策略数';
});

// ── 硬件信息（多实例，直接使用 device.cpus / memoryModules / disks） ──

/** 明细弹窗内的采集失败判定（与外层卡片联动） */
const isDetailFailed = computed(() => {
  const d = props.device;
  if (!d) return false;
  return d.neverCollected === true || d.lastCollectionSuccess === false;
});

/** 风扇列表（模拟多个风扇） */
interface FanInfo {
  name: string;
  speed: number;
  status: 'normal' | 'abnormal';
}

/** 接口列表 */
const interfaces = computed<{ name: string; status: 'UP' | 'DOWN' }[]>(() => {
  const up = props.device?.interfaceUpCount ?? 0;
  const down = props.device?.interfaceDownCount ?? 0;
  const total = up + down;
  const list: { name: string; status: 'UP' | 'DOWN' }[] = [];
  for (let i = 1; i <= total; i++) {
    const idx = i;
    if (idx <= 10) {
      list.push({ name: 'GE0/0/' + idx, status: idx <= up ? 'UP' : 'DOWN' });
    } else if (idx <= 20) {
      list.push({ name: 'GE0/1/' + (idx - 10), status: idx <= up ? 'UP' : 'DOWN' });
    } else {
      list.push({ name: 'Eth0/' + (idx - 20), status: idx <= up ? 'UP' : 'DOWN' });
    }
  }
  return list;
});

/** 电源列表（模拟多个电源） */
interface PowerSupplyInfo {
  name: string;
  status: 'online' | 'offline';
}

const powerSupplies = computed<PowerSupplyInfo[]>(() => {
  return [
    { name: '电源 1', status: 'online' },
    { name: '电源 2', status: 'online' },
    { name: '电源 3', status: 'offline' },
  ];
});

const fans = computed<FanInfo[]>(() => {
  // 保证示例同时有正常和异常风扇
  const list: FanInfo[] = [
    { name: '风扇 1', speed: 4500, status: 'normal' },
    { name: '风扇 2', speed: 4200, status: 'normal' },
    { name: '风扇 3', speed: 0, status: 'abnormal' },
  ];
  return list;
});

// ── 配置信息 ──
const cfg = computed<DeviceConfigInfo>(() => {
  const d = props.device;
  return {
    configCount: d?.backupCount ?? 0,
    configSize: ((d?.backupCount ?? 0) * 3.5).toFixed(1) + ' MB',
    configLines: (d?.backupCount ?? 0) * 420,
    parseTime: Math.floor(Math.random() * 200) + 50,
    saveTime: Math.floor(Math.random() * 80) + 20,
    lastFetchTime: d?.lastConfigUpdatedAt ?? '',
    lastParseTime: d?.lastConfigUpdatedAt ?? '',
    policyCount: d?.policyTotal ?? 0,
    policyOptimizeCount: d?.policyProblemCount ?? 0,
    objectCount: d?.objectTotal ?? 0,
    objectOptimizeCount: d?.objectProblemCount ?? 0,
    routeCount: d?.routeCount ?? 0,
  };
});

/** 解析结果明细 */
const parseResults = computed(() => {
  const items = [
    { name: '接口', count: 6, pageKey: 'interface' },
    { name: '区域', count: 13, pageKey: 'zone' },
    { name: 'IP地址', count: 20, pageKey: 'ip-address' },
    { name: 'NAT策略', count: 26, pageKey: 'nat' },
  ];
  return items;
});

/** 统一跳转（当前无页面则占位提示） */
function goPage(target: string) {
  const deviceId = props.device?.deviceId ?? '';
  const routes: Record<string, string> = {
    'config-backup': `/config-backup?deviceId=${deviceId}`,
    policy: `/policy-analysis/security-policy?deviceId=${deviceId}`,
    object: `/policy-analysis/object-hosting?deviceId=${deviceId}`,
    route: `/device-management/interface-route?deviceId=${deviceId}`,
    interface: `/device-management/interface-route?deviceId=${deviceId}`,
    zone: '',
    'ip-address': '',
    nat: '',
  };
  const url = routes[target];
  if (url) {
    window.open(url, '_blank');
  } else {
    ElMessage.info(`跳转${target}页面（占位，URL待定）`);
  }
}

/** 去处理告警 */
function handleAlarm(row: any) {
  ElMessage.info('打开告警处理弹窗：' + row.id + '（占位，取告警中心处理弹窗）');
}

// ── 告警 ──
const alarmFilterLevel = ref<string | null>(null)
const alarmFilterStatus = ref<string | null>(null)

function toggleLevelFilter(level: string) {
  alarmFilterLevel.value = alarmFilterLevel.value === level ? null : level
  alarmFilterStatus.value = null
}

function toggleStatusFilter(status: string) {
  alarmFilterStatus.value = alarmFilterStatus.value === status ? null : status
  alarmFilterLevel.value = null
}

const alarmSummary = computed(() => {
  const data = alarmTableData.value;
  return {
    total: data.length,
    high: data.filter(a => a.level === 'high').length,
    medium: data.filter(a => a.level === 'medium').length,
    low: data.filter(a => a.level === 'low').length,
    pending: data.filter(a => a.status === 'pending').length,
    done: data.filter(a => a.status === 'done').length,
  };
});

const filteredAlarmTableData = computed(() => {
  let data = alarmTableData.value
  if (alarmFilterLevel.value) {
    data = data.filter(a => a.level === alarmFilterLevel.value)
  }
  if (alarmFilterStatus.value) {
    data = data.filter(a => a.status === alarmFilterStatus.value)
  }
  return data
})

const alarmTableData = computed(() => {
  const d = props.device;
  if (!d) return [];
  const sampleContents = [
    '合规分析失败',
    '备份失败',
    '超7天未备份',
    'CPU使用率超阈值',
    '发现含any策略',
    '内存使用率过高',
    '磁盘空间不足',
    '风扇转速异常',
  ];
  const levels: Array<'high' | 'medium' | 'low'> = ['high', 'medium', 'medium', 'high', 'low', 'medium', 'medium', 'low'];
  const statuses: Array<'pending' | 'done'> = ['pending', 'done', 'done', 'pending', 'pending', 'done', 'pending', 'done'];
  const alarmTypes = ['设备硬件告警', '配置备份告警', '配置备份告警', '设备硬件告警', '合规分析告警', '设备硬件告警', '设备硬件告警', '设备硬件告警'];
  const count = Math.min(d.alarmWeeklyTotal, 8);

  // 告警时间在选中时间范围内均匀分布
  const tr = detailTimeRange.value;
  let rangeStart = Date.now() - 7 * 86400000;
  let rangeEnd = Date.now();
  if (tr && tr.length === 2) {
    const s = new Date(tr[0]).getTime();
    const e = new Date(tr[1]).getTime();
    if (!Number.isNaN(s) && !Number.isNaN(e)) {
      rangeStart = s;
      rangeEnd = e;
    }
  }
  const rangeSpan = rangeEnd - rangeStart || 3600000;

  let raw = Array.from({ length: count }, (_, i) => ({
    level: levels[i],
    alarmType: alarmTypes[i],
    content: (d.deviceName ?? '设备') + sampleContents[i],
    status: statuses[i],
    time: new Date(rangeEnd - (i / Math.max(count - 1, 1)) * rangeSpan).toISOString(),
    id: `${d.deviceId}-alarm-${i}`,
  }));

  return raw.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
});

const LEVEL_MAP: Record<string, string> = { high: '高', medium: '中', low: '低' };
function levelLabel(l: string) { return LEVEL_MAP[l] ?? l; }

function formatTime(t: string) {
  try {
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return t;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const todayStr = now.toLocaleDateString();
    const alarmStr = d.toLocaleDateString();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toLocaleDateString();
    if (alarmStr === todayStr) return hm;
    if (alarmStr === yesterdayStr) return '昨天';
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`;
  } catch { return t; }
}
</script>

<style scoped>
.detail-body {
  max-height: 65vh;
  overflow-y: auto;
  padding-right: 4px;
  color: var(--dov-text);
}
.detail-body--full {
  max-height: calc(100vh - 140px);
}

/* ── 自定义弹窗 header ── */
.detail-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 12px;
}

.detail-dialog-header__title {
  font-size: 16px;
  font-weight: 600;
  color: var(--dov-text-strong);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}

.detail-dialog-header__right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.detail-time-picker {
  width: 320px;
}

.detail-section__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--dov-text-strong);
  margin: 16px 0 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--dov-bg-soft);
}
.detail-section__title:first-child { margin-top: 0; }
.detail-section__sub {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
  margin-left: 8px;
}

/* 综合评分 */
.total-score {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.total-score__num { font-size: 36px; font-weight: 700; color: #1d2129; line-height: 1; }
.total-score__unit { font-size: 14px; color: #86909c; }
.total-score__summary {
  font-size: 13px;
  color: #606266;
  background: #f5f7fa;
  padding: 3px 10px;
  border-radius: 4px;
  margin-left: 4px;
  white-space: nowrap;
}

.score-cell__detail { font-size: 10px; color: #c9cdd4; margin-top: 2px; }

/* 评分网格 */
.score-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.score-cell {
  flex: 0 0 calc(25% - 6px);
  text-align: center;
  padding: 10px 6px;
  background: #f7f8fa;
  border-radius: 6px;
}
.score-cell__label { font-size: 11px; color: #86909c; margin-bottom: 2px; }
.score-cell__val { font-size: 20px; font-weight: 700; }
.score--excellent { color: #00b42a; }
.score--good      { color: #00AB79; }
.score--fair      { color: #ff7d00; }
.score--poor      { color: #f53f3f; }

/* 硬件信息：第一行三列 flex */
.hardware-row {
  display: flex;
  gap: 10px;
  margin-bottom: 10px;
}

.hardware-row .hw-card {
  flex: 1;
  min-width: 0;
}

/* 硬件信息卡片网格 */
.hardware-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.hw-card {
  padding: 12px 14px;
  background: var(--dov-bg-deep);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  border: 1px solid var(--dov-bg-soft);
}

.hw-card--fan {
  grid-column: 1 / -1;
}

/* ── 大区域块（CPU、磁盘整体容器） ── */
.hw-card--full {
  grid-column: 1 / -1;
}

/* ── 大区域块内分项网格 ── */
.hw-full-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

/* CPU 分项：每个 320px 宽 */
.hw-full-grid--cpu .hw-full-item {
  flex: 0 0 320px;
  min-width: 200px;
}

/* 磁盘分项：每个 320px 宽 */
.hw-full-grid--disk .hw-full-item {
  flex: 0 0 320px;
  min-width: 200px;
}

.hw-full-item {
  background: var(--dov-bg-page);
  border: 1px solid var(--dov-bg-soft);
  border-radius: 6px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hw-full-item__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.hw-full-item__name {
  font-size: 12px;
  font-weight: 600;
  color: var(--dov-text-strong);
}

.hw-full-item__temp {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 4px;
  border-top: 1px solid var(--dov-bg-soft);
}

.hw-full-item__temp-label {
  font-size: 11px;
  color: var(--dov-text-secondary);
}

.hw-full-item__temp-val {
  font-size: 13px;
  font-weight: 600;
  color: var(--dov-text);
}

.hw-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.hw-card__label {
  font-size: 12px;
  color: var(--dov-text-secondary);
}

/* 统计数字颜色 */
.hw-stat-green {
  font-style: normal;
  color: var(--dov-status-success-text);
}
.hw-stat-blue {
  font-style: normal;
  color: #409eff;
}
.hw-stat-red {
  font-style: normal;
  color: var(--dov-status-danger-text);
}
.hw-stat-gray {
  font-style: normal;
  color: var(--dov-text-secondary);
}

/* ── 顶部设备基础信息概要 ── */
.detail-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  background: var(--dov-bg-deep);
  border: 1px solid var(--dov-bg-soft);
  border-radius: 8px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.detail-summary-bar__left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
}

.detail-summary-bar__right {
  flex-shrink: 0;
}

.detail-summary-icon {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}
.detail-summary-icon--text {
  font-size: 18px;
  line-height: 1;
}

.detail-summary-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--dov-text-strong);
  white-space: nowrap;
}

.detail-summary-meta {
  font-size: 12px;
  color: var(--dov-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hw-label-stats {
  font-size: 12px;
  color: var(--dov-text);
}

.hw-card__val {
  font-size: 18px;
  font-weight: 700;
  color: var(--dov-text-strong);
}

.hw-card__val-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
}

.hw-card__val-wrap--temp {
  align-items: center;
  gap: 2px;
}

.hw-card__latest {
  font-size: 12px;
  line-height: 1;
  color: var(--dov-text-secondary);
}

/* ── 采集失败横幅 ── */
.detail-fail-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 14px;
  background: var(--dov-status-warning-bg);
  border: 1px solid var(--dov-status-warning-border);
  border-radius: 6px;
  margin-bottom: 12px;
  color: var(--dov-status-warning-text);
  font-size: 12px;
  line-height: 1.6;
}

.detail-fail-banner .el-icon {
  flex-shrink: 0;
  margin-top: 1px;
}

/* ── 采集失败时数值灰显 ── */
.usage--na {
  color: var(--dov-text-secondary);
}

/* ── 风扇/接口/电源列表空态 ── */
.hw-fan-list--empty,
.hw-intf-list--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.hw-fan-empty {
  font-size: 12px;
  color: var(--dov-text-secondary);
}

/* 分栏统计行（放在标签下方、列表上方，左对齐） */
.hw-stat-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 14px 6px;
  font-size: 13px;
  color: var(--dov-text);
}

.hw-stat-block {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

.hw-stat-num {
  font-style: normal;
}

.hw-stat-num--total {
  color: var(--dov-text);
}

.hw-stat-sep {
  color: var(--dov-border);
  font-size: 12px;
}

.hw-card__chart {
  width: 100%;
  overflow: hidden;
}

/* 磁盘进度条 */
.hw-disk-bar {
  width: 100%;
}

.hw-disk-info {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  font-size: 11px;
  color: var(--dov-text-secondary);
}

/* 风扇列表 */
.hw-fan-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hw-fan-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.6;
  white-space: nowrap;
}

.hw-fan-tag--normal {
  background: var(--dov-status-success-bg);
  color: var(--dov-status-success-text);
}

.hw-fan-tag--abnormal {
  background: var(--dov-status-danger-bg);
  color: var(--dov-status-danger-text);
}

.hw-fan-tag__speed {
  color: inherit;
  opacity: 0.75;
}

.fan-normal { color: var(--dov-status-success-text); font-weight: 600; }
.fan-abnormal { color: var(--dov-status-danger-text); font-weight: 600; }

.psu-online { color: var(--dov-status-success-text); font-weight: 600; }
.psu-offline { color: var(--dov-text-secondary); font-weight: 600; }

.intf-up { color: var(--dov-status-success-text); }
.intf-down { color: var(--dov-text-secondary); }
.intf-suffix { font-size: 12px; color: var(--dov-text-secondary); font-weight: 400; margin-left: 2px; }

.hw-intf-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 80px;
  overflow-y: auto;
}
.hw-intf-item {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  font-size: 11px;
  border-radius: 3px;
  line-height: 1.6;
  white-space: nowrap;
}
.hw-intf-up {
  background: var(--dov-status-success-bg);
  color: var(--dov-status-success-text);
}
.hw-intf-down {
  background: var(--dov-bg-soft);
  color: var(--dov-text-secondary);
}

/* 信息网格 */
.info-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px 12px;
}
.info-item {
  display: flex;
  gap: 6px;
  font-size: 13px;
  padding: 4px 0;
}
.info-item .k { color: var(--dov-text-secondary); flex-shrink: 0; }
.info-item .v { color: var(--dov-text); }
.v--link { color: var(--dov-status-success-text); cursor: pointer; text-decoration: underline; }
.v--link:hover { color: #56d364; }
.v--optimize { color: var(--dov-status-danger-text); cursor: pointer; }
.v--optimize:hover { color: var(--dov-status-success-text); text-decoration: underline; }

/* ── 告警信息过滤标签 ── */
.detail-alarm-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--dov-bg-deep);
  border-radius: 6px;
  margin-bottom: 8px;
  flex-wrap: wrap;
  border: 1px solid var(--dov-bg-soft);
}

.detail-alarm-label {
  font-size: 12px;
  color: var(--dov-text-secondary);
  white-space: nowrap;
}

.detail-alarm-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 8px;
  height: 22px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 4px;
  cursor: pointer;
  transition: opacity 0.15s;
  line-height: 1;
  white-space: nowrap;
  border: 1px solid transparent;
}
.detail-alarm-tag:hover {
  opacity: 0.75;
}
.detail-alarm-tag.is-active {
  border-color: var(--dov-accent);
  box-shadow: 0 0 0 1px var(--dov-accent);
}

.detail-alarm-tag--total {
  background: var(--dov-status-danger-bg);
  color: var(--dov-status-danger-text);
}
.detail-alarm-tag--high {
  background: var(--dov-status-danger-bg);
  color: var(--el-color-danger);
}
.detail-alarm-tag--medium {
  background: var(--dov-status-warning-bg);
  color: var(--dov-status-warning-text);
}
.detail-alarm-tag--low {
  background: var(--dov-status-info-bg);
  color: var(--dov-status-info-text);
}
.detail-alarm-tag--pending {
  background: var(--dov-status-danger-bg);
  color: var(--dov-status-danger-text);
}
.detail-alarm-tag--done {
  background: var(--dov-status-success-bg);
  color: var(--dov-status-success-text);
}

.detail-alarm-sep {
  color: var(--dov-border);
  font-size: 12px;
}

.text-warn { color: var(--dov-status-danger-text); }
.text-ok { color: var(--dov-status-success-text); }
.text-danger { color: var(--dov-status-danger-text); }

/* ── 温度固定值显示 ── */
.hw-card--temp {
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.hw-card--temp .hw-card__header {
  width: 100%;
}

.hw-temp-value {
  font-size: 32px;
  font-weight: 700;
  line-height: 1;
}
</style>

<style>
/* 设备明细弹窗深色主题（仅深色主题生效） */
html[data-theme='dark'] .device-detail-dialog {
  background: #161b22 !important;
}
html[data-theme='dark'] .device-detail-dialog .el-dialog__header {
  background: #161b22 !important;
  border-bottom: 1px solid #21262d !important;
}
html[data-theme='dark'] .device-detail-dialog .el-dialog__title {
  color: #e6edf3 !important;
}
html[data-theme='dark'] .device-detail-dialog .el-dialog__body {
  background: #161b22 !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .device-detail-dialog .el-dialog__footer {
  background: #161b22 !important;
  border-top: 1px solid #21262d !important;
}
html[data-theme='dark'] .device-detail-dialog .el-dialog__headerbtn .el-dialog__close {
  color: #8b949e !important;
}
html[data-theme='dark'] .device-detail-dialog .el-dialog__headerbtn:hover .el-dialog__close {
  color: #e6edf3 !important;
}
/* 告警表格深色 */
html[data-theme='dark'] .device-detail-dialog .el-table {
  background: #161b22 !important;
  --el-table-bg-color: #161b22 !important;
  --el-table-tr-bg-color: #161b22 !important;
  --el-table-header-bg-color: #1c2128 !important;
  --el-table-row-hover-bg-color: #21262d !important;
  --el-table-border-color: #30363d !important;
  --el-table-text-color: #c9d1d9 !important;
  --el-table-header-text-color: #8b949e !important;
}
html[data-theme='dark'] .device-detail-dialog .el-table th {
  background: #1c2128 !important;
  color: #8b949e !important;
  border-bottom-color: #30363d !important;
}
html[data-theme='dark'] .device-detail-dialog .el-table td {
  background: #161b22 !important;
  color: #c9d1d9 !important;
  border-bottom-color: #21262d !important;
}
html[data-theme='dark'] .device-detail-dialog .el-table--striped .el-table__body tr.el-table__row--striped td {
  background: #1a1f26 !important;
}
html[data-theme='dark'] .device-detail-dialog .el-table__body tr:hover > td {
  background: #21262d !important;
}
</style>
