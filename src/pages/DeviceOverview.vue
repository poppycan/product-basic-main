<template>
  <div class="device-overview">
    <!-- PageContent -->
    <PageContent>
      <!-- 过滤条 -->
      <DeviceOverviewFilterBar
        v-model="filterState"
        :group-options="groupOptions"
        :sort-api="sortSettings"
        @refresh="refresh"
      >
        <template #extra-actions>
          <PageHeaderDocIcon @click="openPageDoc" />
        </template>
      </DeviceOverviewFilterBar>

      <!-- 左右分栏：卡片 + 告警面板 -->
      <div class="overview-layout">
        <!-- 左侧：卡片视图 -->
        <div class="overview-left">
          <!-- 加载中 -->
          <div v-if="loading" class="overview-loading">
            <el-skeleton :rows="4" animated />
          </div>

          <!-- 错误状态 -->
          <div v-else-if="error" class="overview-error">
            <el-result
              icon="error"
              title="数据加载失败"
              :sub-title="error"
            >
              <template #extra>
                <el-button type="primary" @click="refresh">重新加载</el-button>
              </template>
            </el-result>
          </div>

          <!-- 空态 -->
          <div v-else-if="sortedDevices.length === 0" class="overview-empty">
            <el-empty description="没有匹配的设备" :image-size="120">
              <el-button size="small" @click="resetFilters">重置过滤条件</el-button>
            </el-empty>
          </div>

          <!-- 卡片视图 -->
          <div class="overview-grid">
            <DeviceOverviewCard
              v-for="device in sortedDevices"
              :key="device.deviceId"
              :device="device"
              :time-range="filterState.timeRange ?? null"
              @edit="openEditDialog"
              @alarm="handleCardAlarm"
              @alarm-level="handleCardAlarmLevel"
              @detail="openDetailDialog"
              @config-fail="handleConfigFail"
              @delete="handleDeleteDevice"
            />
          </div>


        </div>

        <!-- 右侧：告警面板（固定，支持收起/展开） -->
        <div class="overview-right" :class="{ 'overview-right--collapsed': alarmPanelCollapsed }">
          <AlarmPanel
            :device="selectedAlarmDevice"
            :alarms="alarmPanelData"
            :collapsed="alarmPanelCollapsed"
            :level-filter="alarmLevelFilter ?? undefined"
            :status-filter="alarmStatusFilter ?? undefined"
            :time-range="filterState.timeRange ?? null"
            @update:status-filter="alarmStatusFilter = $event"
            @update:collapsed="alarmPanelCollapsed = $event"
          />
        </div>
      </div>
    </PageContent>

    <!-- 设备详情侧面板 -->
    <DeviceOverviewDetailPanel
      :visible="detailPanelVisible"
      :device="selectedDevice"
      @close="detailPanelVisible = false"
    />

    <!-- 设备编辑弹窗 -->
    <el-dialog
      v-model="editDialogVisible"
      :title="'编辑设备 - ' + (editingDevice?.deviceName ?? '')"
      width="480px"
      class="device-edit-dialog"
      @close="editDialogVisible = false"
    >
      <el-form v-if="editingDevice" :model="editForm" label-width="90px" size="small">
        <el-form-item label="设备名称">
          <el-input v-model="editForm.name" />
        </el-form-item>
        <el-form-item label="管理IP">
          <el-input v-model="editForm.ip" />
        </el-form-item>
        <el-form-item label="设备位置">
          <el-select v-model="editForm.location" clearable placeholder="请选择位置" style="width:100%">
            <el-option label="互联网边界" value="internet-boundary" />
            <el-option label="内网外侧" value="intranet-edge" />
            <el-option label="内网内侧" value="intranet-inner" />
          </el-select>
        </el-form-item>
        <el-form-item label="策略分析">
          <el-switch v-model="editForm.analysisEnabled" />
        </el-form-item>
        <el-form-item label="合规分析">
          <el-switch v-model="editForm.complianceEnabled" />
        </el-form-item>
        <el-form-item label="配置备份">
          <el-switch v-model="editForm.backupEnabled" />
        </el-form-item>
        <el-form-item label="路径分析">
          <el-switch v-model="editForm.pathAnalysisEnabled" />
        </el-form-item>
        <el-form-item label="命中分析">
          <el-switch v-model="editForm.hitAnalysisEnabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveDeviceEdit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 页面说明弹窗（样式结构参考安全策略页面说明） -->
    <el-dialog
      v-model="pageDocVisible"
      title="页面说明"
      width="640px"
      class="page-doc-dialog device-edit-dialog"
    >
      <div v-if="pageDocTopActions.length" class="page-doc-top-actions">
        <DialogPrototypeDoc
          v-for="entry in pageDocTopActions"
          :key="entry.key"
          :doc-url="entry.docUrl"
          :button-text="entry.label"
          :circle="false"
          :tooltip-text="entry.label"
          business-short-name="硬件监控"
          :sub-dialog-title="entry.subDialogTitle"
        />
      </div>
      <div v-loading="pageDocLoading" class="page-doc-body">
        <div v-if="pageDocVersions.length > 1" class="page-doc-version-tabs">
          <el-button
            v-for="(v, i) in pageDocVersions"
            :key="v.title"
            size="small"
            :type="activePageDocVersion === i ? 'primary' : 'default'"
            @click="activePageDocVersion = i"
          >{{ v.title }}</el-button>
        </div>
        <template v-if="pageDocSections.length">
          <section
            v-for="section in pageDocSections"
            :key="section.key"
            class="page-doc-section"
          >
            <button
              type="button"
              class="page-doc-section__header"
              @click="togglePageDocSection(section.key)"
            >
              <span class="page-doc-section__title">{{ section.title }}</span>
              <el-icon class="page-doc-section__arrow">
                <ArrowUp v-if="pageDocExpandedMap[section.key]" />
                <ArrowDown v-else />
              </el-icon>
            </button>
            <pre v-show="pageDocExpandedMap[section.key]" class="page-doc-section__content">{{ section.content }}</pre>
          </section>
        </template>
        <pre v-else class="page-doc-markdown">{{ activePageDocVersionContent }}</pre>
      </div>
    </el-dialog>

    <!-- 设备明细弹窗 -->
    <DeviceDetailDialog
      :visible="detailDialogVisible"
      :device="detailDialogDevice"
      :initial-time-range="filterState.timeRange ?? null"
      @close="detailDialogVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { ArrowDown, ArrowUp } from '@element-plus/icons-vue';
import {
  ElButton,
  ElDialog,
  ElSkeleton,
  ElResult,
  ElEmpty,
  ElMessage,
  ElForm,
  ElFormItem,
  ElInput,
  ElSelect,
  ElOption,
  ElSwitch,
} from 'element-plus';
import PageContent from '@/components/PageContent.vue';
import PageHeaderDocIcon from '@/components/PageHeaderDocIcon.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import DeviceOverviewFilterBar from '@/components/DeviceOverviewFilterBar.vue';
import DeviceOverviewCard from '@/components/DeviceOverviewCard.vue';
import DeviceOverviewDetailPanel from '@/components/DeviceOverviewDetailPanel.vue';
import AlarmPanel from '@/components/AlarmPanel.vue';
import type { AlarmItem } from '@/components/AlarmPanel.vue';
import DeviceDetailDialog from '@/components/DeviceDetailDialog.vue';
import { useDeviceOverviewAggregation } from '@/composables/useDeviceOverviewAggregation';
import { useTableSortSettings } from '@/composables/useTableSortSettings';
import type { DeviceOverview, FilterState, DeviceLocation } from '@/types/device-overview';

defineOptions({ name: 'DeviceOverview' });

// ── 页面说明弹窗（样式结构参考安全策略页面说明：顶部按钮 + 版本Tab + 章节折叠） ──
const pageDocVisible = ref(false);
const pageDocContent = ref('');
const pageDocLoading = ref(false);
const pageDocExpandedMap = ref<Record<string, boolean>>({});

const pageDocTopActions = [
  {
    key: 'device-overview-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/device-overview-prd.md',
    subDialogTitle: 'PRD查看',
  },
  {
    key: 'device-overview-dev-tasks',
    label: '研发任务清单',
    docUrl: '/docs/pages/device-overview-dev-tasks.md',
    subDialogTitle: '研发任务清单',
  },
];

interface PageDocSection {
  key: string;
  title: string;
  content: string;
}

function parsePageDocSections(markdown: string): PageDocSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: PageDocSection[] = [];
  let currentTitle = '';
  let currentContent: string[] = [];

  const pushSection = () => {
    if (!currentTitle) return;
    sections.push({
      key: currentTitle,
      title: currentTitle,
      content: currentContent.join('\n').trim(),
    });
  };

  for (const line of lines) {
    if (line.startsWith('## ')) {
      pushSection();
      currentTitle = line.replace(/^##\s+/, '').trim();
      currentContent = [];
      continue;
    }
    if (!currentTitle && line.startsWith('# ')) continue;
    if (currentTitle) currentContent.push(line);
  }

  pushSection();
  return sections;
}

/** 页面说明版本 Tab：按一级标题拆分（Tab1 完整功能说明 / Tab2+ 迭代说明） */
interface PageDocVersion {
  title: string;
  content: string;
}

function parsePageDocVersions(markdown: string): PageDocVersion[] {
  const lines = markdown.split(/\r?\n/);
  const versions: PageDocVersion[] = [];
  let currentTitle = '';
  let currentContent: string[] = [];
  for (const line of lines) {
    if (line.startsWith('# ') && !line.startsWith('## ')) {
      if (currentTitle) {
        versions.push({ title: currentTitle, content: currentContent.join('\n').trim() });
      }
      currentTitle = line.replace(/^#\s+/, '').trim();
      currentContent = [];
    } else if (currentTitle) {
      currentContent.push(line);
    }
  }
  if (currentTitle) {
    versions.push({ title: currentTitle, content: currentContent.join('\n').trim() });
  }
  return versions;
}

const pageDocVersions = computed(() => parsePageDocVersions(pageDocContent.value));
const activePageDocVersion = ref(0);
const activePageDocVersionContent = computed(() =>
  pageDocVersions.value.length
    ? pageDocVersions.value[activePageDocVersion.value]?.content ?? ''
    : pageDocContent.value,
);
const pageDocSections = computed(() => parsePageDocSections(activePageDocVersionContent.value));

watch(pageDocVersions, (versions) => {
  if (versions.length && activePageDocVersion.value >= versions.length) {
    activePageDocVersion.value = 0;
  }
});

watch(pageDocSections, (sections) => {
  if (!sections.length) return;
  const nextMap: Record<string, boolean> = {};
  for (const section of sections) {
    nextMap[section.key] = pageDocExpandedMap.value[section.key] ?? true;
  }
  pageDocExpandedMap.value = nextMap;
});

function togglePageDocSection(key: string) {
  pageDocExpandedMap.value = {
    ...pageDocExpandedMap.value,
    [key]: !pageDocExpandedMap.value[key],
  };
}

async function loadPageDoc() {
  pageDocContent.value = '';
  pageDocLoading.value = true;
  try {
    const res = await fetch('/docs/pages/device-overview.md');
    pageDocContent.value = res.ok ? await res.text() : '# 暂无说明\n当前页面暂无说明文档。';
  } catch {
    pageDocContent.value = '# 暂无说明\n当前页面暂无说明文档。';
  } finally {
    pageDocLoading.value = false;
  }
}

function openPageDoc() {
  pageDocExpandedMap.value = {};
  activePageDocVersion.value = 0;
  pageDocVisible.value = true;
}

watch(pageDocVisible, (visible) => {
  if (visible) loadPageDoc();
});

// ── 过滤状态 ──
/** 默认时间范围：最近1小时（当前时间往前推1小时 ~ 当前时间） */
function getDefaultTimeRange(): [string, string] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const start = new Date(now.getTime() - 60 * 60 * 1000);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return [fmt(start), fmt(now)];
}

const filterState = ref<FilterState>({
  groupId: null,
  deviceTypes: [],
  status: '',
  location: [],
  collectionStatus: '',
  scoreLevel: [],
  alarmStatus: '',
  onlineStatus: '',
  hardwareAbnormal: '',
  keyword: '',
  deviceIp: '',
  alarmTypes: [],
  updateTime: '',
  viewMode: 'card' as const,
  timeRange: getDefaultTimeRange(),
  timePreset: '1h',
});

const groupOptions = computed(() => {
  const groups = new Map<string, string>();
  for (const d of allDevices.value) {
    if (!groups.has(d.groupId)) {
      groups.set(d.groupId, d.groupName);
    }
  }
  return Array.from(groups.entries()).map(([id, name]) => ({ id, name }));
});

// ── 数据聚合 ──
const {
  loading,
  error,
  allDevices,
  filteredDevices,
  refresh,
} = useDeviceOverviewAggregation(
  computed(() => ({ ...filterState.value })),
);

// ── 排序设置 ──
const sortSettings = reactive(
  useTableSortSettings({
    storageKey: 'deviceOverview.sortSettings',
    columnDefs: () => [],
    extraSortFields: [
      { key: 'alarmWeeklyTotal', label: '告警数', type: 'number' },
      { key: 'backupCount', label: '备份数', type: 'number' },
      { key: 'policyTotal', label: '策略数', type: 'number' },
      { key: 'policyProblemCount', label: '待优化策略数', type: 'number' },
      { key: 'objectTotal', label: '对象数', type: 'number' },
      { key: 'objectProblemCount', label: '待优化对象数', type: 'number' },
      { key: 'lastConfigUpdatedAt', label: '更新配置时间', type: 'time' },
      { key: 'onlineStatus', label: '电源状态', type: 'text' },
      { key: 'cpuUsage', label: 'CPU使用率', type: 'number' },
      { key: 'memoryUsage', label: '内存使用率', type: 'number' },
      { key: 'diskUsage', label: '磁盘使用率', type: 'number' },
    ],
  }),
);

/** 排序取值 */
function getDeviceSortValue(device: DeviceOverview, key: string): any {
  if (key === 'onlineStatus') {
    return device.onlineStatus === 'online' ? '在线' : '离线';
  }
  return (device as any)[key];
}

/** 过滤后排序的设备列表 */
const sortedDevices = computed(() => {
  return sortSettings.sortData(filteredDevices.value, getDeviceSortValue);
});


// ── 告警面板（固定右侧） ──
const selectedAlarmDevice = ref<DeviceOverview | null>(null);
const alarmPanelCollapsed = ref(false);
const alarmLevelFilter = ref<string | null>(null);
const alarmStatusFilter = ref<string | null>(null);

/** 生成单个设备的 Mock 告警数据 */
function generateDeviceAlarms(device: DeviceOverview, maxCount?: number): AlarmItem[] {
  const sampleContents = [
    'CPU使用率超阈值',
    '内存使用率过高',
    '磁盘空间不足',
    '风扇转速异常',
    '合规分析失败',
    '发现含any策略',
    '备份失败',
    '超7天未备份',
  ];
  const levels: Array<'high' | 'medium' | 'low'> = ['high', 'medium', 'medium', 'high', 'low', 'medium', 'medium', 'low'];
  const statuses: Array<'pending' | 'done'> = ['pending', 'done', 'done', 'pending', 'pending', 'done', 'pending', 'done'];
  const alarmTypes = ['硬件告警', '硬件告警', '硬件告警', '硬件告警', '系统告警', '系统告警', '系统告警', '系统告警'];
  const count = Math.min(device.alarmWeeklyTotal, maxCount ?? 3);
  return Array.from({ length: count }, (_, i) => ({
    id: `${device.deviceId}-alarm-${i}`,
    level: levels[i] as AlarmItem['level'],
    deviceName: device.deviceName,
    content: sampleContents[i] ?? '',
    status: statuses[i] as AlarmItem['status'],
    alarmType: alarmTypes[i] as string,
    time: new Date(Date.now() - i * 3600000 - Math.random() * 86400000).toISOString(),
  }));
}

/** 全部设备的告警数据 */
const allAlarmsData = computed<AlarmItem[]>(() => {
  const alarms: AlarmItem[] = [];
  for (const device of sortedDevices.value) {
    if (device.alarmWeeklyTotal > 0) {
      alarms.push(...generateDeviceAlarms(device));
    }
  }
  // 按时间降序
  return alarms.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
});

/** 当前显示的告警：选中设备则过滤，否则显示全部 */
const alarmPanelData = computed<AlarmItem[]>(() => {
  let alarms: AlarmItem[];
  if (!selectedAlarmDevice.value) {
    alarms = allAlarmsData.value;
  } else {
    alarms = allAlarmsData.value.filter(
      a => a.deviceName === selectedAlarmDevice.value!.deviceName,
    );
  }
  // 时间范围过滤
  const tr = filterState.value.timeRange;
  if (tr && tr.length === 2) {
    const startTs = new Date(tr[0]).getTime();
    const endTs = new Date(tr[1]).getTime();
    if (!Number.isNaN(startTs) && !Number.isNaN(endTs)) {
      alarms = alarms.filter(a => {
        const t = new Date(a.time).getTime();
        return t >= startTs && t <= endTs;
      });
    }
  }
  return alarms;
});

function selectAlarmDevice(device: DeviceOverview) {
  selectedAlarmDevice.value = device;
  alarmLevelFilter.value = null;
  // 如果面板收起中则自动展开
  if (alarmPanelCollapsed.value) {
    alarmPanelCollapsed.value = false;
  }
}

function handleCardAlarm(device: DeviceOverview) {
  alarmLevelFilter.value = null;
  alarmStatusFilter.value = null;
  selectAlarmDevice(device);
}

function handleCardAlarmLevel(device: DeviceOverview, level: string) {
  alarmStatusFilter.value = null;
  selectAlarmDevice(device);
  alarmLevelFilter.value = level;
}

function handleConfigFail(_device: DeviceOverview) {
  ElMessage.info('SNMP配置页面跳转（占位）');
}

// ── 设备明细弹窗 ──
const detailDialogVisible = ref(false);
const detailDialogDevice = ref<DeviceOverview | null>(null);

function openDetailDialog(device: DeviceOverview) {
  detailDialogDevice.value = device;
  detailDialogVisible.value = true;
}
function handleDeleteDevice(device: DeviceOverview) {
  const idx = allDevices.value.findIndex(d => d.deviceId === device.deviceId)
  if (idx !== -1) {
    allDevices.value.splice(idx, 1)
  }
}

// ── 过滤处理 ──

function resetFilters() {
  filterState.value = {
    groupId: null,
    deviceTypes: [],
    status: '',
    location: [],
    collectionStatus: '',
    scoreLevel: [],
    alarmStatus: '',
    onlineStatus: '',
    hardwareAbnormal: '',
    keyword: '',
    deviceIp: '',
    alarmTypes: [],
    updateTime: '',
    viewMode: 'card' as const,
    timeRange: getDefaultTimeRange(),
    timePreset: '1h',
  };
}

// ── 详情侧面板 ──
const detailPanelVisible = ref(false);
const selectedDevice = ref<DeviceOverview | null>(null);

// _openDetail reserved for side panel usage

// ── 设备编辑弹窗 ──
const editDialogVisible = ref(false);
const editingDevice = ref<DeviceOverview | null>(null);
const editForm = reactive({
  name: '',
  ip: '',
  location: '' as DeviceLocation | '',
  analysisEnabled: false,
  complianceEnabled: false,
  backupEnabled: false,
  pathAnalysisEnabled: false,
  hitAnalysisEnabled: false,
});

function openEditDialog(device: DeviceOverview) {
  editingDevice.value = device
  editForm.name = device.deviceName
  editForm.ip = device.deviceIp
  editForm.location = device.location ?? ''
  editForm.analysisEnabled = device.analysisEnabled
  editForm.complianceEnabled = device.complianceEnabled
  editForm.backupEnabled = device.backupEnabled
  editForm.pathAnalysisEnabled = device.pathAnalysisEnabled
  editForm.hitAnalysisEnabled = device.hitAnalysisEnabled
  editDialogVisible.value = true
}

function saveDeviceEdit() {
  if (!editingDevice.value) return
  const device = editingDevice.value
  device.deviceName = editForm.name
  device.deviceIp = editForm.ip
  device.location = editForm.location || undefined
  device.analysisEnabled = editForm.analysisEnabled
  device.complianceEnabled = editForm.complianceEnabled
  device.backupEnabled = editForm.backupEnabled
  device.pathAnalysisEnabled = editForm.pathAnalysisEnabled
  device.hitAnalysisEnabled = editForm.hitAnalysisEnabled
  ElMessage.success('设备信息已更新')
  editDialogVisible.value = false
}

onMounted(() => {
  document.body.classList.add('device-overview')
})

onUnmounted(() => {
  document.body.classList.remove('device-overview')
})
</script>

<style scoped>
.device-overview {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: var(--dov-bg-page);
  color: var(--dov-text);
  --el-fill-color-blank: var(--dov-bg-panel);
  --el-border-color: var(--dov-border);
  --el-border-color-hover: var(--dov-accent);
  overflow-x: hidden;
}

/* 加载 / 错误 / 空态 */
.overview-loading,
.overview-error,
.overview-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 300px;
}

/* 左右分栏 */
.overview-layout {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.overview-left {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.overview-right {
  width: 380px;
  flex-shrink: 0;
  overflow: hidden;
  transition: width 0.2s ease;
}

.overview-right--collapsed {
  width: 36px;
}

/* 卡片网格 — 自适应列数：≥1800px 三列，太窄自动一列 */
.overview-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

@media (min-width: 1800px) {
  .overview-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

/* 左侧区域过窄（卡片被挤压时）自动切换单列 */
@media (max-width: 980px) {
  .overview-grid {
    grid-template-columns: 1fr;
  }
}

/* 评分设置 */
.score-settings {
  padding: 8px 0;
}

.score-settings__hint {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 16px;
}

.score-settings__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 16px;
  margin-bottom: 4px;
}

.score-settings__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.score-settings__unit {
  font-size: 12px;
  color: var(--dov-text-secondary);
  flex-shrink: 0;
}

.score-settings__tip {
  font-size: 14px;
  color: var(--dov-text-secondary);
  cursor: help;
  margin-left: 2px;
  vertical-align: middle;
}
.score-settings__tip:hover { color: var(--el-color-primary); }

.score-settings__unit {
  font-size: 12px;
  color: var(--dov-text-secondary);
}

/* 等级区间 */
.score-settings__levels {
  margin-top: 4px;
}
.score-settings__levels-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 10px;
}
.score-settings__level-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.score-settings__level-tag {
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
  white-space: nowrap;
}
.tag--poor       { background: var(--el-color-danger-light-9); color: var(--el-color-danger); }
.tag--fair       { background: var(--el-color-warning-light-9); color: var(--el-color-warning); }
.tag--good       { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
.tag--excellent  { background: var(--el-color-success-light-9); color: var(--el-color-success); }
.score-settings__level-op {
  font-size: 13px;
  color: var(--dov-text-secondary);
  font-weight: 600;
}

/* 旧样式清理 */

.score-settings__label {
  width: 80px;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--color-text-primary);
  text-align: right;
  white-space: nowrap;
}

.score-settings__pct {
  width: 36px;
  text-align: right;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.score-settings__thresholds {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.score-settings__threshold-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 评分明细 */
.score-detail__chart {
  width: 100%;
  height: 260px;
}

.score-detail__table {
  width: 100%;
  font-size: 12px;
  border-collapse: collapse;
}

.score-detail__table th,
.score-detail__table td {
  padding: 6px 8px;
  text-align: center;
  border-bottom: 1px solid var(--color-border, rgba(148, 163, 184, 0.15));
}

.score-detail__table th {
  background: var(--color-fill, rgba(0, 0, 0, 0.02));
  font-weight: 600;
  color: var(--color-text-secondary);
}
</style>

<style>
/* 设备概览 — Element Plus 全局深色覆盖（portal 元素需要；仅深色主题生效） */
html[data-theme='dark'] body.device-overview .el-select__wrapper {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] body.device-overview .el-select-dropdown {
  background: #1c2128 !important;
  border-color: #30363d !important;
}
html[data-theme='dark'] body.device-overview .el-select-dropdown__item {
  color: #c9d1d9 !important;
}
html[data-theme='dark'] body.device-overview .el-select-dropdown__item:hover,
html[data-theme='dark'] body.device-overview .el-select-dropdown__item.is-hovering {
  background: #21262d !important;
}
html[data-theme='dark'] body.device-overview .el-select-dropdown__item.selected {
  color: #58a6ff !important;
  font-weight: 600 !important;
}
html[data-theme='dark'] body.device-overview .el-popper.is-light {
  background: #1c2128 !important;
  border-color: #30363d !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] body.device-overview .el-popper.is-light .el-popper__arrow::before {
  background: #1c2128 !important;
  border-color: #30363d !important;
}
/* 页面说明弹窗（结构样式对齐安全策略页；深色主题下保持现状深色） */
html[data-theme='dark'] .page-doc-dialog .page-doc-body {
  min-height: 120px;
  max-height: 70vh;
  overflow: auto;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid #21262d;
  border-radius: 8px;
  background: #1c2128;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-version-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-section {
  border: 1px solid #30363d;
  border-radius: 8px;
  overflow: hidden;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-section + .page-doc-section {
  margin-top: 10px;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-section__header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 0;
  background: #1c2128;
  color: #e6edf3;
  cursor: pointer;
  text-align: left;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-section__title {
  font-size: 14px;
  font-weight: 600;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-section__arrow {
  flex-shrink: 0;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-section__content {
  margin: 0;
  padding: 12px 14px;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.7;
  color: #c9d1d9;
}
html[data-theme='dark'] .page-doc-dialog .page-doc-markdown {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.6;
  color: #c9d1d9;
}
/* 编辑设备/页面说明弹窗（深色主题下保持现状深色） */
html[data-theme='dark'] .device-edit-dialog {
  background: #161b22 !important;
}
html[data-theme='dark'] .device-edit-dialog .el-dialog__header {
  background: #161b22 !important;
  border-bottom: 1px solid #21262d !important;
}
html[data-theme='dark'] .device-edit-dialog .el-dialog__title {
  color: #e6edf3 !important;
}
html[data-theme='dark'] .device-edit-dialog .el-dialog__body {
  background: #161b22 !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .device-edit-dialog .el-dialog__footer {
  background: #161b22 !important;
  border-top: 1px solid #21262d !important;
}
html[data-theme='dark'] .device-edit-dialog .el-dialog__headerbtn .el-dialog__close {
  color: #8b949e !important;
}
html[data-theme='dark'] .device-edit-dialog .el-form-item__label {
  color: #8b949e !important;
}
html[data-theme='dark'] .device-edit-dialog .el-input__wrapper {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] .device-edit-dialog .el-input__inner {
  color: #c9d1d9 !important;
}
/* 配置更新弹窗（深色主题下保持现状深色） */
html[data-theme='dark'] .device-config-dialog {
  background: #161b22 !important;
}
html[data-theme='dark'] .device-config-dialog .el-dialog__header {
  background: #161b22 !important;
  border-bottom: 1px solid #21262d !important;
}
html[data-theme='dark'] .device-config-dialog .el-dialog__title {
  color: #e6edf3 !important;
}
html[data-theme='dark'] .device-config-dialog .el-dialog__body {
  background: #161b22 !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .device-config-dialog .el-dialog__footer {
  background: #161b22 !important;
  border-top: 1px solid #21262d !important;
}
html[data-theme='dark'] .device-config-dialog .el-dialog__headerbtn .el-dialog__close {
  color: #8b949e !important;
}
html[data-theme='dark'] .device-config-dialog .el-radio__label {
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .device-config-dialog .el-upload-dragger {
  background: #1c2128 !important;
  border-color: #30363d !important;
}
</style>
