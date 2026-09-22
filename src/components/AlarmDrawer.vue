<template>
  <el-drawer
    :model-value="visible"
    direction="rtl"
    size="440px"
    :title="'🔔 ' + (device?.deviceName ?? '') + ' 告警信息'"
    @close="emit('close')"
  >
    <div v-if="alarms.length === 0" class="alarm-empty">
      <el-empty description="暂无告警" :image-size="80" />
    </div>
    <div v-else class="alarm-drawer-body">
      <!-- 告警统计摘要 -->
      <div class="alarm-summary">
        <span>近7日：总数 <b>{{ alarmStats.total }}</b></span>
        <span class="alarm-summary__sep">|</span>
        <span>🔴 高 <b>{{ alarmStats.high }}</b></span>
        <span>🟡 中 <b>{{ alarmStats.medium }}</b></span>
        <span>🔵 低 <b>{{ alarmStats.low }}</b></span>
        <span class="alarm-summary__sep">|</span>
        <span>待处理 <b class="text-warn">{{ alarmStats.pending }}</b></span>
        <span>已处理 <b class="text-ok">{{ alarmStats.done }}</b></span>
      </div>
      <div class="alarm-list">
      <div
        v-for="alarm in sortedAlarms"
        :key="alarm.id"
        class="alarm-item"
        @click="goAlarmCenter(alarm)"
        @contextmenu.prevent="onAlarmContext($event, alarm)"
      >
        <!-- 第一行：日期时间 -->
        <div class="alarm-item__time-row">
          <span class="alarm-item__time">{{ formatTime(alarm.time) }}</span>
        </div>
        <!-- 第二行：等级 + 类型 + 内容 + 状态 -->
        <div class="alarm-item__info-row">
          <el-tag
            :type="levelTagType(alarm.level)"
            size="small"
            effect="dark"
            class="alarm-item__level"
          >
            {{ levelLabel(alarm.level) }}
          </el-tag>
          <span class="alarm-item__type">{{ alarm.alarmType }}</span>
          <el-tooltip :content="alarm.deviceName + alarm.content" placement="top" :show-after="500">
            <span class="alarm-item__content">
              {{ alarm.deviceName }}{{ alarm.content }}
            </span>
          </el-tooltip>
          <span class="alarm-item__status">
            <template v-if="alarm.status === 'pending'">
              <span class="status--pending">待处理</span>
              <el-tooltip content="去处理" placement="top">
                <el-button type="success" link size="small" @click.stop="handleAlarm(alarm)">
                  <el-icon><ArrowRight /></el-icon>
                </el-button>
              </el-tooltip>
            </template>
            <span v-else class="status--done">已处理</span>
          </span>
        </div>
        <!-- 时间 -->
      </div>
    </div>
    </div>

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
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, reactive, onMounted, onUnmounted } from 'vue';
import { ElDrawer, ElTag, ElEmpty, ElMessage, ElTooltip, ElButton, ElIcon } from 'element-plus';
import { ArrowRight } from '@element-plus/icons-vue';
import type { DeviceOverview } from '@/types/device-overview';

defineOptions({ name: 'AlarmDrawer' });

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
  visible: boolean;
  device: DeviceOverview | null;
  alarms: AlarmItem[];
}>();

const emit = defineEmits<{ close: [] }>();

const alarmStats = computed(() => {
  const list = props.alarms;
  return {
    total: list.length,
    high: list.filter(a => a.level === 'high').length,
    medium: list.filter(a => a.level === 'medium').length,
    low: list.filter(a => a.level === 'low').length,
    pending: list.filter(a => a.status === 'pending').length,
    done: list.filter(a => a.status === 'done').length,
  };
});

/** 按发生时间降序排列 */
const sortedAlarms = computed(() => {
  return [...props.alarms].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
});

const LEVEL_MAP: Record<string, string> = { high: '高', medium: '中', low: '低' };
const TAG_MAP: Record<string, 'danger' | 'warning' | 'info'> = { high: 'danger', medium: 'warning', low: 'info' };

function levelLabel(l: string) { return LEVEL_MAP[l] ?? l; }
function levelTagType(l: string) { return TAG_MAP[l] ?? 'info'; }

function formatTime(t: string) {
  try {
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return t;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

    // 用本地日期字符串比较，避免 UTC 时区偏差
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
.alarm-drawer-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.alarm-summary {
  font-size: 12px;
  color: #606266;
  line-height: 1.6;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}
.alarm-summary b { font-weight: 700; }
.alarm-summary__sep { color: #dcdfe6; }
.text-warn { color: var(--el-color-warning); }
.text-ok { color: var(--el-color-success); }

.alarm-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.alarm-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  background: #fafafa;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  transition: background 0.15s;
}
.alarm-item:hover { background: #f0f5ff; }

.alarm-item__time-row {
  display: flex;
  align-items: center;
}

.alarm-item__info-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.alarm-item__level { flex-shrink: 0; }

.alarm-item__type {
  font-size: 11px;
  color: #909399;
  flex-shrink: 0;
  padding: 1px 6px;
  background: #f5f7fa;
  border-radius: 3px;
  white-space: nowrap;
}

.alarm-item__content {
  flex: 1;
  color: #333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.alarm-item__status {
  font-weight: 600;
  font-size: 12px;
  flex-shrink: 0;
}
.status--pending { color: var(--el-color-warning); }
.status--done    { color: var(--el-color-success); }

.alarm-item__time {
  font-size: 11px;
  color: #909399;
}

.alarm-empty { padding: 40px 0; }

/* 右键菜单 */
.context-menu {
  position: fixed;
  z-index: 10000;
  min-width: 120px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  padding: 4px 0;
}
.context-menu__item {
  padding: 8px 16px;
  font-size: 13px;
  cursor: pointer;
  color: #333;
}
.context-menu__item:hover { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
</style>
