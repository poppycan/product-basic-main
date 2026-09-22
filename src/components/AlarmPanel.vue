<template>
  <div class="alarm-panel" :class="{ 'alarm-panel--collapsed': collapsed }">
    <!-- 收起态：仅显示展开按钮 -->
    <template v-if="collapsed">
      <div class="alarm-panel__toggle-bar">
        <span class="alarm-panel__toggle-btn" title="展开告警面板" @click="emit('update:collapsed', false)">
          <el-icon :size="16"><DArrowLeft /></el-icon>
        </span>
        <span class="alarm-panel__bell alarm-panel__bell--collapsed" title="跳转告警中心" @click="goAlarmCenterList">
          <el-icon :size="16"><Bell /></el-icon>
        </span>
        <span class="alarm-panel__toggle-label">告警</span>
        <span v-if="device" class="alarm-panel__toggle-badge" :class="device.alarmWeeklyTotal > 0 ? 'alarm-panel__toggle-badge--warn' : ''">
          {{ device.alarmWeeklyTotal }}
        </span>
      </div>
    </template>

    <!-- 展开态：完整面板 -->
    <template v-else>
    <div class="alarm-panel__header">
      <span class="alarm-panel__title">
        <span class="alarm-panel__bell" title="跳转告警中心" @click="goAlarmCenterList">
          <el-icon :size="15"><Bell /></el-icon>
        </span>
        <span>告警信息</span>
      </span>
      <span v-if="device" class="alarm-panel__device">{{ device.deviceName }}</span>
      <span class="alarm-panel__collapse-btn" title="收起告警面板" @click="emit('update:collapsed', true)">
        <el-icon :size="16"><DArrowRight /></el-icon>
      </span>
    </div>

    <!-- 无告警数据 -->
    <div v-if="alarms.length === 0" class="alarm-panel__empty">
      <el-empty description="暂无告警" :image-size="60" />
    </div>

    <template v-else>
        <!-- 告警统计摘要 -->
        <div class="alarm-panel__summary">
          <el-tag type="info" effect="light" size="small" class="pa-tag" @click="emit('update:level-filter', null)">
            🔔 {{ alarmStats.total }}
          </el-tag>
          <el-tag type="danger" effect="light" size="small" class="pa-tag level-tag--high" :class="{ 'is-active': levelFilter === 'high' }" @click="emit('update:level-filter', levelFilter === 'high' ? null : 'high')">
            高 {{ alarmStats.high }}
          </el-tag>
          <el-tag type="warning" effect="light" size="small" class="pa-tag level-tag--medium" :class="{ 'is-active': levelFilter === 'medium' }" @click="emit('update:level-filter', levelFilter === 'medium' ? null : 'medium')">
            中 {{ alarmStats.medium }}
          </el-tag>
          <el-tag type="info" effect="light" size="small" class="pa-tag level-tag--low" :class="{ 'is-active': levelFilter === 'low' }" @click="emit('update:level-filter', levelFilter === 'low' ? null : 'low')">
            低 {{ alarmStats.low }}
          </el-tag>
          <span class="pa-sep">|</span>
          <el-tag type="warning" effect="light" size="small" class="pa-tag" :class="{ 'is-active': statusFilter === 'pending' }" @click="emit('update:status-filter', statusFilter === 'pending' ? null : 'pending')">
            待处理 {{ alarmStats.pending }}
          </el-tag>
          <el-tag type="success" effect="light" size="small" class="pa-tag" :class="{ 'is-active': statusFilter === 'done' }" @click="emit('update:status-filter', statusFilter === 'done' ? null : 'done')">
            已处理 {{ alarmStats.done }}
          </el-tag>
        </div>

        <!-- 告警列表 -->
        <div class="alarm-panel__list">
          <div
            v-for="alarm in sortedAlarms"
            :key="alarm.id"
            class="alarm-panel__item"
            @click="goAlarmCenter(alarm)"
            @contextmenu.prevent="onAlarmContext($event, alarm)"
          >
            <div class="alarm-panel__item-row">
              <el-tag :type="levelTagType(alarm.level)" effect="light" size="small" :class="'level-tag--' + alarm.level">
                {{ levelLabel(alarm.level) }}
              </el-tag>
              <span class="alarm-panel__item-type">{{ formatTime(alarm.time) }}</span>
              <el-tooltip :content="alarm.deviceName + alarm.content" placement="top" :show-after="500">
                <span class="alarm-panel__item-content">
                  {{ alarm.deviceName }}{{ alarm.content }}
                </span>
              </el-tooltip>
              <span class="alarm-panel__item-status">
                <template v-if="alarm.status === 'pending'">
                  <el-tag type="warning" effect="light" size="small">待处理</el-tag>
                  <el-tooltip content="去处理" placement="top">
                    <el-button type="success" link size="small" @click.stop="handleAlarm(alarm)">
                      <el-icon><ArrowRight /></el-icon>
                    </el-button>
                  </el-tooltip>
                </template>
                <el-tag v-else type="success" effect="light" size="small">已处理</el-tag>
              </span>
            </div>
          </div>
        </div>
      </template>

    <!-- 右键菜单 -->
    <teleport to="body">
      <div
        v-if="ctxMenu.visible"
        class="context-menu"
        :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }"
        @click.stop
      >
        <div class="context-menu__item" @click="handleAlarmCtx('detail')">明细</div>
        <div class="context-menu__item" @click="handleAlarmCtx('session')">检索会话</div>
      </div>
    </teleport>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElEmpty, ElMessage, ElTooltip, ElButton, ElIcon } from 'element-plus';
import { ArrowRight, Bell, DArrowLeft, DArrowRight } from '@element-plus/icons-vue';
import type { DeviceOverview } from '@/types/device-overview';

defineOptions({ name: 'AlarmPanel' });

export interface AlarmItem {
  id: string;
  level: 'high' | 'medium' | 'low';
  deviceName: string;
  content: string;
  status: 'pending' | 'done';
  time: string;
  alarmType: string;
}

const props = defineProps<{
  device: DeviceOverview | null;
  alarms: AlarmItem[];
  collapsed?: boolean;
  levelFilter?: string;
  statusFilter?: string;
  /** 时间范围 [开始, 结束] ISO string */
  timeRange?: [string, string] | null;
}>();

const emit = defineEmits<{
  'update:collapsed': [value: boolean];
  'update:level-filter': [value: string | null];
  'update:status-filter': [value: string | null];
}>();

/** 时间范围过滤辅助 */
function filterByTimeRange<T extends { time: string }>(list: T[]): T[] {
  const tr = props.timeRange;
  if (!tr || tr.length !== 2) return list;
  const startTs = new Date(tr[0]).getTime();
  const endTs = new Date(tr[1]).getTime();
  if (Number.isNaN(startTs) || Number.isNaN(endTs)) return list;
  return list.filter(a => {
    const t = new Date(a.time).getTime();
    return t >= startTs && t <= endTs;
  });
}

const alarmStats = computed(() => {
  const list = filterByTimeRange(props.alarms);
  return {
    total: list.length,
    high: list.filter(a => a.level === 'high').length,
    medium: list.filter(a => a.level === 'medium').length,
    low: list.filter(a => a.level === 'low').length,
    pending: list.filter(a => a.status === 'pending').length,
    done: list.filter(a => a.status === 'done').length,
  };
});

const sortedAlarms = computed(() => {
  let list = filterByTimeRange([...props.alarms]);
  if (props.levelFilter) {
    list = list.filter(a => a.level === props.levelFilter);
  }
  if (props.statusFilter) {
    list = list.filter(a => a.status === props.statusFilter);
  }
  return list.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
});

const LEVEL_MAP: Record<string, string> = { high: '高', medium: '中', low: '低' };
const LEVEL_TAG_TYPE: Record<string, 'danger' | 'warning' | 'info'> = { high: 'danger', medium: 'warning', low: 'info' };

function levelLabel(l: string) { return LEVEL_MAP[l] ?? l; }
function levelTagType(l: string) { return LEVEL_TAG_TYPE[l] ?? 'info'; }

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
  } catch {
    return t;
  }
}

function goAlarmCenter(alarm: AlarmItem) {
  ElMessage.info('跳转告警中心并回显告警：' + alarm.id + '（占位）');
}

const router = useRouter();

/** 铃铛图标：跳转告警中心并带设备过滤条件 */
function goAlarmCenterList() {
  router.push({
    name: 'alarm-center',
    query: props.device?.deviceName ? { device: props.device.deviceName } : {},
  });
}

function handleAlarm(alarm: AlarmItem) {
  ElMessage.info('打开告警处理弹窗：' + alarm.id + '（占位）');
}

// ── 右键菜单 ──
const ctxMenu = reactive({ visible: false, x: 0, y: 0 });
let ctxAlarm: AlarmItem | null = null;

function onAlarmContext(e: MouseEvent, alarm: AlarmItem) {
  ctxMenu.visible = true;
  ctxMenu.x = e.clientX;
  ctxMenu.y = e.clientY;
  ctxAlarm = alarm;
}

function closeCtx() { ctxMenu.visible = false; }
onMounted(() => document.addEventListener('click', closeCtx));
onUnmounted(() => document.removeEventListener('click', closeCtx));

function handleAlarmCtx(action: string) {
  if (!ctxAlarm) return;
  closeCtx();
  if (action === 'detail') ElMessage.info('查看告警明细：' + ctxAlarm.id + '（占位）');
  if (action === 'session') ElMessage.info('检索会话：' + ctxAlarm.id + '（占位）');
}
</script>

<style scoped>
.alarm-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--dov-bg-deep);
  border-left: 1px solid var(--dov-border);
  overflow: hidden;
  transition: width 0.2s ease;
}

/* 收起态 */
.alarm-panel--collapsed {
  width: 36px;
}

.alarm-panel__toggle-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 6px;
  height: 100%;
}

.alarm-panel__toggle-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  color: var(--dov-text-secondary);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.alarm-panel__toggle-btn:hover {
  background: var(--dov-bg-soft);
  color: var(--dov-accent);
}

.alarm-panel__toggle-label {
  writing-mode: vertical-rl;
  font-size: 12px;
  color: var(--dov-text-secondary);
  font-weight: 500;
  letter-spacing: 2px;
}

.alarm-panel__toggle-badge {
  font-size: 11px;
  font-weight: 600;
  color: var(--dov-text-secondary);
  background: var(--dov-bg-soft);
  padding: 2px 6px;
  border-radius: 10px;
  min-width: 20px;
  text-align: center;
}
.alarm-panel__toggle-badge--warn {
  background: var(--dov-status-danger-bg);
  color: var(--dov-status-danger-text);
}

.alarm-panel__collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  color: var(--dov-text-secondary);
  cursor: pointer;
  margin-left: auto;
  transition: background 0.15s, color 0.15s;
}
.alarm-panel__collapse-btn:hover {
  background: var(--dov-bg-soft);
  color: var(--dov-accent);
}

.alarm-panel__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--dov-bg-soft);
  flex-shrink: 0;
}

.alarm-panel__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--dov-text-strong);
}

/* 铃铛图标：跳转告警中心入口（展开/收起态均保留） */
.alarm-panel__bell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--dov-accent);
  transition: color 0.15s, opacity 0.15s;
}
.alarm-panel__bell:hover {
  opacity: 0.75;
}
.alarm-panel__bell--collapsed {
  color: var(--dov-text-strong);
}

.alarm-panel__device {
  font-size: 12px;
  color: var(--dov-accent);
  background: rgba(88, 166, 255, 0.1);
  padding: 1px 8px;
  border-radius: 3px;
}

.alarm-panel__placeholder {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.alarm-panel__placeholder-text {
  font-size: 13px;
  color: var(--dov-text-secondary);
}

.alarm-panel__empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.alarm-panel__summary {
  font-size: 11px;
  color: var(--dov-text-secondary);
  line-height: 1.6;
  padding: 8px 12px;
  background: var(--dov-bg-panel);
  border-bottom: 1px solid var(--dov-bg-soft);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

/* 告警过滤标签（ElTag） */
.pa-tag {
  cursor: pointer;
}
.pa-tag:hover {
  opacity: 0.8;
}
.pa-tag.is-active {
  box-shadow: 0 0 0 1px var(--dov-accent);
}

.pa-sep {
  color: var(--dov-border);
  font-size: 11px;
}

.alarm-panel__list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
}

.alarm-panel__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  background: var(--dov-bg-panel);
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  transition: background 0.15s;
}
.alarm-panel__item:hover { background: var(--dov-bg-soft); }

.alarm-panel__item-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.alarm-panel__item-type {
  font-size: 10px;
  color: var(--dov-text-secondary);
  flex-shrink: 0;
  padding: 0 5px;
  background: var(--dov-bg-deep);
  border-radius: 3px;
  white-space: nowrap;
}

.alarm-panel__item-content {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dov-text);
  min-width: 0;
}

.alarm-panel__item-status {
  flex-shrink: 0;
  width: 76px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 2px;
}
</style>

<style>
/* 右键菜单 — body 层（仅深色主题生效） */
html[data-theme='dark'] .context-menu {
  position: fixed;
  z-index: 9999;
  background: #1c2128;
  border: 1px solid #30363d;
  border-radius: 6px;
  padding: 4px;
  min-width: 120px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6);
}
html[data-theme='dark'] .context-menu__item {
  padding: 6px 12px;
  font-size: 13px;
  color: #c9d1d9;
  cursor: pointer;
  border-radius: 4px;
}
html[data-theme='dark'] .context-menu__item:hover { background: #21262d; }
</style>
