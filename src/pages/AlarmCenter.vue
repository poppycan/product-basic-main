<script setup lang="ts">
/**
 * 告警中心 — 主页面
 *
 * 布局：
 * ┌─ 页头：告警中心 + 页面说明 icon ──────────────────────────┐
 * ├─ 时间检索栏 ─────────── 查询耗时 16ms  告警总数 37 ────────┤
 * ├─ [选择查询表 ▼]   │ [检索模式] [输入框]  [清空] [收藏] ───┤
 * ├─────────────────────┬──────────────────────────────────────┤
 * │ 事件趋势图           │ Top20 ▼  名称/类型/等级/子类型 统计  │
 * │                     ├──────────────────────────────────────┤
 * │                     │ 事件列表（表格）                      │
 * └─────────────────────┴──────────────────────────────────────┘
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  ElButton,
  ElIcon,
  ElInput,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElSelect,
  ElOption,
  ElMessage,
  ElMessageBox,
  ElPagination,
  ElEmpty,
  ElCheckbox,
} from 'element-plus';
import {
  Search,
  Delete,
  View,
  WarningFilled,
  Star,
  Close,
  SwitchButton,
  ArrowLeftBold,
  ArrowRightBold,
  ArrowUp,
  ArrowDown,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageHeaderDocIcon from '@/components/PageHeaderDocIcon.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PageContent from '@/components/PageContent.vue';
import TimeFilterBar from '@/components/TimeFilterBar.vue';
import AlarmTableSelector from '@/components/AlarmTableSelector.vue';
import AlarmTrendChart from '@/components/AlarmTrendChart.vue';
import AlarmDetailDialog from '@/components/AlarmDetailDialog.vue';
import AlarmProcessDialog from '@/components/AlarmProcessDialog.vue';
import {
  ALARM_CATEGORIES,
  generateMockAlarmEvents,
  computeTopNStats,
  computeTrendData,
  filterMockEvents,
  querySameAlerts,
} from '@/api/mock/alarm-center';
import type {
  AlarmEvent,
  AlarmLevel,
  AlarmTableSelection,
  ProcessType,
  SearchMode,
  TopNStats,
  TopNValue,
  TrendDataPoint,
} from '@/types/alarm-center';
import { TOP_N_OPTIONS } from '@/types/alarm-center';

defineOptions({ name: 'AlarmCenter' });

const route = useRoute();

// ── 文档说明弹窗 ──
const docDialogVisible = ref(false);

// ── 时间范围 ──
const timeRange = ref<[Date, Date] | null>(null);

// ── 查询统计 ──
const queryLatency = ref(0);
const totalAlarmCount = ref(0);

// ── 告警表选择 ──
const tableSelection = ref<AlarmTableSelection>({
  categories: ALARM_CATEGORIES.map((c) => c.key),
  subCategories: [],
});

// ── 检索 ──
const searchMode = ref<SearchMode>('normal');
const normalSearchText = ref('');
const advancedSearchText = ref('');
const searchInput = ref('');

// ── Top N ──
const topN = ref<TopNValue>(20);

// ── 统计类型（名称/类型/等级/子类型） ──
type StatDimension = 'name' | 'category' | 'level' | 'subCategory';

const STAT_DIMENSION_OPTIONS: Array<{ value: StatDimension; label: string }> = [
  { value: 'name', label: '名称' },
  { value: 'category', label: '类型' },
  { value: 'level', label: '等级' },
  { value: 'subCategory', label: '子类型' },
];

const statDimension = ref<StatDimension>('level');

// ── 统计项复选框选中（勾选即过滤右侧列表，多选） ──
const selectedStatValues = ref<string[]>([]);

// ── 数据 ──
const allEvents = ref<AlarmEvent[]>([]);
const filteredEvents = ref<AlarmEvent[]>([]);
const topNStats = ref<TopNStats>({
  byName: [],
  byCategory: [],
  byLevel: { high: 0, medium: 0, low: 0 },
  bySubCategory: [],
});
const trendData = ref<TrendDataPoint[]>([]);
// 未叠加复选框过滤的事件集合（用于左侧统计栏计数）
const statBaseEvents = ref<AlarmEvent[]>([]);

// ── 左侧过滤面板收起 ──
const filterCollapsed = ref(false);
const FILTER_PANEL_WIDTH = 260;
const FILTER_STORAGE_KEY = 'alarm-center-filter-panel';

const TREND_STORAGE_KEY = 'alarm-center-trend-collapsed';

function initFilterCollapsed() {
  try {
    const saved = localStorage.getItem(FILTER_STORAGE_KEY);
    if (saved !== null) filterCollapsed.value = JSON.parse(saved);
  } catch { /* ignore */ }
}

function toggleFilterCollapsed() {
  filterCollapsed.value = !filterCollapsed.value;
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filterCollapsed.value));
  } catch { /* ignore */ }
}

// ── 趋势图收起 ──
const trendCollapsed = ref(false);

function initTrendCollapsed() {
  try {
    const saved = localStorage.getItem(TREND_STORAGE_KEY);
    if (saved !== null) trendCollapsed.value = JSON.parse(saved);
  } catch { /* ignore */ }
}

function toggleTrendCollapsed() {
  trendCollapsed.value = !trendCollapsed.value;
  try {
    localStorage.setItem(TREND_STORAGE_KEY, JSON.stringify(trendCollapsed.value));
  } catch { /* ignore */ }
}

// ── 趋势图框选 ──
const brushTimeRange = ref<{ startTime: string; endTime: string } | null>(null);

// ── 分页 ──建议
const currentPage = ref(1);
const pageSize = ref(20);

const pagedEvents = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredEvents.value.slice(start, start + pageSize.value);
});

// ── 弹窗 ──
const detailDialogVisible = ref(false);
const detailRow = ref<AlarmEvent | null>(null);
const processDialogVisible = ref(false);
const processRow = ref<AlarmEvent | null>(null);

// ── 数据加载与过滤 ──
function loadMockData() {
  allEvents.value = generateMockAlarmEvents(200);
  applyFilters();
}

function applyFilters() {
  const start = performance.now();

  let events = filterMockEvents(allEvents.value, {
    timeRange: timeRange.value,
    tableSelection: tableSelection.value,
    searchMode: searchMode.value,
    searchText: searchMode.value === 'normal' ? normalSearchText.value : advancedSearchText.value,
    topN: topN.value,
  });

  // 趋势图框选附加过滤
  if (brushTimeRange.value) {
    const { startTime, endTime } = brushTimeRange.value;
    events = events.filter((e) => {
      const t = e.time;
      return t >= startTime && t <= endTime;
    });
  }

  // 先按当前筛选条件计算统计（供左侧统计栏展示），再叠加复选框选中过滤
  statBaseEvents.value = events;
  topNStats.value = computeTopNStats(statBaseEvents.value, topN.value);

  if (selectedStatValues.value.length > 0) {
    events = events.filter((e) => matchStatDimension(e, statDimension.value, selectedStatValues.value));
  }

  filteredEvents.value = events;
  totalAlarmCount.value = events.length;
  trendData.value = computeTrendData(events);

  queryLatency.value = Math.round(performance.now() - start);
  currentPage.value = 1;
}

watch(timeRange, () => applyFilters(), { deep: true });
watch(tableSelection, () => applyFilters(), { deep: true });
watch(topN, () => {
  topNStats.value = computeTopNStats(statBaseEvents.value, topN.value);
});
watch(statDimension, () => {
  selectedStatValues.value = [];
  applyFilters();
});

function handleSearch() {
  applyFilters();
}

function handleClearSearch() {
  normalSearchText.value = '';
  advancedSearchText.value = '';
  searchInput.value = '';
  applyFilters();
}

function toggleSearchMode() {
  searchMode.value = searchMode.value === 'normal' ? 'advanced' : 'normal';
  if (searchMode.value === 'normal') {
    advancedSearchText.value = '';
  } else {
    normalSearchText.value = '';
  }
  searchInput.value = '';
  applyFilters();
}

// ── 趋势图框选 ──
function handleBrushSelect(range: { startTime: string; endTime: string } | null) {
  brushTimeRange.value = range;
  applyFilters();
}

// ── 明细弹窗 ──
function openDetail(row: AlarmEvent) {
  detailRow.value = row;
  detailDialogVisible.value = true;
}

// ── 处理弹窗 ──
function openProcess(row: AlarmEvent) {
  processRow.value = row;
  processDialogVisible.value = true;
}

function handleProcessSubmit(payload: {
  row: AlarmEvent;
  processType: ProcessType;
  processSameAlert: 'yes' | 'no';
  sameAlertTimeRange: [Date, Date] | null;
  processInfo: string;
}) {
  const now = new Date();
  const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  const updateEvent = (e: AlarmEvent) => {
    e.status = 'processed';
    e.processType = payload.processType;
    e.processor = '当前用户';
    e.processTime = timeStr;
    e.processRemark = payload.processInfo;
  };

  if (payload.processSameAlert === 'yes' && payload.sameAlertTimeRange) {
    const [start, end] = payload.sameAlertTimeRange;
    const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')} ${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}:${String(start.getSeconds()).padStart(2, '0')}`;
    const endStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')} ${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}:${String(end.getSeconds()).padStart(2, '0')}`;

    const sameEvents = querySameAlerts(allEvents.value, payload.row, startStr, endStr);
    sameEvents.forEach(updateEvent);
    ElMessage.success(`已处理 ${sameEvents.length} 条告警`);
  } else {
    updateEvent(payload.row);
    ElMessage.success('已处理 1 条告警');
  }

  applyFilters();
}

// ── 取消加白 ──
function handleCancelWhitelist(row: AlarmEvent) {
  row.status = 'pending';
  row.processType = '';
  row.processor = '';
  row.processTime = '';
  row.processRemark = '';
  ElMessage.success('已取消加白');
  applyFilters();
}

// ── 删除 ──
function handleDelete(row: AlarmEvent) {
  ElMessageBox.confirm('确定删除该告警记录？', '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => {
      allEvents.value = allEvents.value.filter((e) => e.id !== row.id);
      applyFilters();
      ElMessage.success('已删除');
    })
    .catch(() => {});
}

// ── 检索会话（占位） ──
function handleSessionSearch(row: AlarmEvent) {
  if (!row.srcIp) return;
  ElMessage.info('检索会话功能开发中，URL 占位');
}

// ── 等级颜色与 icon（与安全策略评分等级高中低保持一致） ──
function levelColor(level: AlarmLevel): string {
  return level === 'high' ? '#BC0004' : level === 'medium' ? '#FA3F3F' : '#FF8B37';
}

const LEVEL_ORDER: Array<{ key: AlarmLevel; label: string }> = [
  { key: 'high', label: '高' },
  { key: 'medium', label: '中' },
  { key: 'low', label: '低' },
];

const LEVEL_TAG_META: Record<AlarmLevel, { color: string; background: string; border: string }> = {
  high: { color: '#BC0004', background: 'rgba(188, 0, 4, 0.1)', border: 'rgba(188, 0, 4, 0.28)' },
  medium: { color: '#FA3F3F', background: 'rgba(250, 63, 63, 0.1)', border: 'rgba(250, 63, 63, 0.28)' },
  low: { color: '#FF8B37', background: 'rgba(255, 139, 55, 0.12)', border: 'rgba(255, 139, 55, 0.3)' },
};

function levelTagStyle(level: AlarmLevel) {
  const meta = LEVEL_TAG_META[level];
  return { backgroundColor: meta.background, borderColor: meta.border, color: meta.color };
}

/** 按当前统计类型判断事件是否命中选中的复选框值 */
function matchStatDimension(e: AlarmEvent, dim: StatDimension, values: string[]): boolean {
  switch (dim) {
    case 'level':
      return values.includes(e.level);
    case 'name':
      return values.includes(e.name || e.categoryLabel);
    case 'category':
      return values.includes(e.categoryLabel);
    case 'subCategory':
      return values.includes(e.subCategoryLabel);
    default:
      return true;
  }
}

/** 勾选/取消统计项复选框 */
function toggleStatValue(key: string) {
  const idx = selectedStatValues.value.indexOf(key);
  if (idx >= 0) {
    selectedStatValues.value = selectedStatValues.value.filter((v) => v !== key);
  } else {
    selectedStatValues.value = [...selectedStatValues.value, key];
  }
  applyFilters();
}

const searchModeTooltip = computed(() =>
  searchMode.value === 'normal'
    ? '当前为普通检索（关键字模糊匹配）\n点击切换高级检索'
    : '当前为高级检索（字段精确匹配）\n点击切换普通检索',
);

// ── 初始化 ──
onMounted(() => {
  initFilterCollapsed();
  initTrendCollapsed();
  // 从设备概览等页面跳转时携带的过滤条件（device=设备名）
  const deviceQuery = typeof route.query.device === 'string' ? route.query.device.trim() : '';
  if (deviceQuery) {
    normalSearchText.value = deviceQuery;
    searchInput.value = deviceQuery;
  }
  loadMockData();
});
</script>

<template>
  <div class="alarm-center">
    <!-- 页头 -->
    <PageHeader title="" variant="simple">
      <template #actions>
        <ElButton type="primary" size="small">告警中心</ElButton>
        <PageHeaderDocIcon @click="docDialogVisible = true" />
      </template>
    </PageHeader>

    <PageContent>
      <div class="alarm-center__body">
        <!-- 第一行：时间检索 + 查询统计 -->
        <div class="alarm-center__row alarm-center__row--top">
          <TimeFilterBar
            v-model="timeRange"
            aria-label="时间过滤"
            :picker-width="380"
          />
          <div class="alarm-center__query-stats">
            <span class="alarm-center__stat">查询耗时：<strong>{{ queryLatency }}ms</strong></span>
            <span class="alarm-center__stat-sep">|</span>
            <span class="alarm-center__stat">告警总数：<strong>{{ totalAlarmCount }}</strong></span>
          </div>
        </div>

        <!-- 第二行：告警表选择器 + 检索 -->
        <div class="alarm-center__row alarm-center__row--search">
          <AlarmTableSelector
            :model-value="tableSelection"
            @update:model-value="tableSelection = $event"
          />

          <div class="alarm-center__search-area">
            <!-- 检索栏：整体外框风格 -->
            <div class="alarm-center__search-bar">
              <!-- 模式切换 -->
              <ElTooltip
                :content="searchModeTooltip"
                placement="bottom"
                raw-content
              >
                <ElButton
                  size="small"
                  :type="searchMode === 'advanced' ? 'primary' : ''"
                  :icon="SwitchButton"
                  circle
                  class="alarm-center__search-mode-btn"
                  @click="toggleSearchMode"
                />
              </ElTooltip>

              <!-- 普通检索 -->
              <template v-if="searchMode === 'normal'">
                <ElInput
                  v-model="normalSearchText"
                  placeholder="关键字模糊匹配（空格或逗号分隔）"
                  clearable
                  class="alarm-center__search-input"
                  @keyup.enter="handleSearch"
                  @clear="handleSearch"
                >
                  <template #prefix>
                    <ElIcon><Search /></ElIcon>
                  </template>
                </ElInput>
              </template>

              <!-- 高级检索（占位：展示输入框模拟高级模式） -->
              <template v-else>
                <ElInput
                  v-model="advancedSearchText"
                  placeholder="字段:值（如：类型=设备告警 and 等级=高）"
                  clearable
                  class="alarm-center__search-input"
                  @keyup.enter="handleSearch"
                />
              </template>

              <!-- 后缀操作 -->
              <div class="alarm-center__search-suffix">
                <ElTooltip content="清空检索条件" placement="bottom">
                  <span class="alarm-center__search-reset" role="button" tabindex="0" @click="handleClearSearch">
                    <ElIcon><Close /></ElIcon>
                  </span>
                </ElTooltip>
                <ElTooltip content="收藏当前条件" placement="bottom">
                  <ElIcon class="alarm-center__search-star" @click="handleSearch"><Star /></ElIcon>
                </ElTooltip>
                <ElTooltip content="搜索" placement="bottom">
                  <ElButton
                    type="primary"
                    size="small"
                    class="alarm-center__search-submit"
                    :icon="Search"
                    @click="handleSearch"
                  />
                </ElTooltip>
              </div>
            </div>
          </div>
        </div>

        <!-- 第三行：主区域（左过滤 + 右趋势图+列表） -->
        <div class="alarm-center__row alarm-center__row--main">
          <!-- 左侧：TopN 过滤面板（可向左收起） -->
          <div
            class="alarm-center__filter-panel"
            :class="{ 'is-collapsed': filterCollapsed }"
            :style="{ '--filter-panel-width': FILTER_PANEL_WIDTH + 'px' }"
          >
            <aside class="alarm-center__filter-aside" :aria-hidden="filterCollapsed">
              <div class="alarm-center__filter-content">
                <!-- TopN 选择器 + 统计类型选择器（同一行） -->
                <div class="alarm-center__filter-topn-select">
                  <ElSelect v-model="topN" size="small" style="flex: 1; min-width: 0">
                    <ElOption
                      v-for="opt in TOP_N_OPTIONS"
                      :key="opt"
                      :label="'Top' + opt"
                      :value="opt"
                    />
                  </ElSelect>
                  <ElSelect v-model="statDimension" size="small" style="flex: 1; min-width: 0">
                    <ElOption
                      v-for="opt in STAT_DIMENSION_OPTIONS"
                      :key="opt.value"
                      :label="opt.label"
                      :value="opt.value"
                    />
                  </ElSelect>
                </div>

                <!-- 统计列表（每行一项：复选框 + 标签 + 数量） -->
                <div class="alarm-center__stat-list">
                  <template v-if="statDimension === 'level'">
                    <div v-for="item in LEVEL_ORDER" :key="item.key" class="alarm-center__stat-row">
                      <ElCheckbox
                        :model-value="selectedStatValues.includes(item.key)"
                        @change="toggleStatValue(item.key)"
                      />
                      <ElTag
                        size="small"
                        effect="light"
                        class="alarm-center__stat-tag"
                        :style="levelTagStyle(item.key)"
                      >
                        {{ item.label }}
                      </ElTag>
                      <span class="alarm-center__stat-count">{{ topNStats.byLevel[item.key] }}</span>
                    </div>
                  </template>

                  <template v-else-if="statDimension === 'name'">
                    <div v-for="item in topNStats.byName" :key="item.name" class="alarm-center__stat-row">
                      <ElCheckbox
                        :model-value="selectedStatValues.includes(item.name)"
                        @change="toggleStatValue(item.name)"
                      />
                      <span class="alarm-center__stat-label">{{ item.name }}</span>
                      <span class="alarm-center__stat-count">{{ item.count }}</span>
                    </div>
                  </template>

                  <template v-else-if="statDimension === 'category'">
                    <div v-for="item in topNStats.byCategory" :key="item.categoryLabel" class="alarm-center__stat-row">
                      <ElCheckbox
                        :model-value="selectedStatValues.includes(item.categoryLabel)"
                        @change="toggleStatValue(item.categoryLabel)"
                      />
                      <span class="alarm-center__stat-label">{{ item.categoryLabel }}</span>
                      <span class="alarm-center__stat-count">{{ item.count }}</span>
                    </div>
                  </template>

                  <template v-else>
                    <div v-for="item in topNStats.bySubCategory" :key="item.subCategoryLabel" class="alarm-center__stat-row">
                      <ElCheckbox
                        :model-value="selectedStatValues.includes(item.subCategoryLabel)"
                        @change="toggleStatValue(item.subCategoryLabel)"
                      />
                      <span class="alarm-center__stat-label">{{ item.subCategoryLabel }}</span>
                      <span class="alarm-center__stat-count">{{ item.count }}</span>
                    </div>
                  </template>
                </div>
              </div>

              <!-- 收起按钮 -->
              <button
                v-if="!filterCollapsed"
                type="button"
                class="alarm-center__filter-handle alarm-center__filter-handle--collapse"
                :aria-label="'收起过滤面板'"
                @click="toggleFilterCollapsed"
              >
                <ElIcon><ArrowLeftBold /></ElIcon>
              </button>
            </aside>

            <!-- 展开按钮（收起时显示） -->
            <button
              v-if="filterCollapsed"
              type="button"
              class="alarm-center__filter-handle alarm-center__filter-handle--expand"
              :aria-label="'展开过滤面板'"
              @click="toggleFilterCollapsed"
            >
              <ElIcon><ArrowRightBold /></ElIcon>
            </button>
          </div>

          <!-- 右侧：趋势图 + 列表 -->
          <div class="alarm-center__right-content">
            <!-- 趋势图（窄高，可向上收起） -->
            <div class="alarm-center__trend-section" :class="{ 'is-collapsed': trendCollapsed }">
              <div class="alarm-center__trend-header">
                <span class="alarm-center__trend-title">事件趋势</span>
                <ElTooltip :content="trendCollapsed ? '展开趋势图' : '收起趋势图'" placement="bottom">
                  <ElButton
                    size="small"
                    :icon="trendCollapsed ? ArrowDown : ArrowUp"
                    circle
                    @click="toggleTrendCollapsed"
                  />
                </ElTooltip>
              </div>
              <div v-show="!trendCollapsed" class="alarm-center__trend-body">
                <AlarmTrendChart
                  :data="trendData"
                  compact
                  @brush-select="handleBrushSelect"
                />
              </div>
            </div>

            <!-- 事件列表 -->
            <div class="alarm-center__table-wrap">
              <ElTable
                :data="pagedEvents"
                stripe
                border
                size="small"
                height="100%"
                style="width: 100%"
                row-key="id"
              >
                <ElTableColumn type="index" label="序号" width="55" align="center" />

                <ElTableColumn prop="time" label="时间" width="170" sortable>
                  <template #default="{ row }">
                    <span class="alarm-center__cell-time">{{ row.time }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn label="内容" min-width="220" show-overflow-tooltip>
                  <template #default="{ row }">
                    <div class="alarm-center__cell-content">
                      <ElIcon :size="14" :style="{ color: levelColor(row.level) }">
                        <WarningFilled />
                      </ElIcon>
                      <span>{{ row.content }}</span>
                    </div>
                  </template>
                </ElTableColumn>

                <ElTableColumn prop="name" label="名称" width="130" show-overflow-tooltip />

                <ElTableColumn prop="relatedApp" label="关联应用" width="100" show-overflow-tooltip />

                <ElTableColumn prop="count" label="次数" width="65" align="center" sortable />

                <ElTableColumn label="状态" width="85" align="center">
                  <template #default="{ row }">
                    <ElTag
                      :type="row.status === 'pending' ? 'warning' : 'success'"
                      size="small"
                    >
                      {{ row.status === 'pending' ? '待处理' : '已处理' }}
                    </ElTag>
                  </template>
                </ElTableColumn>

                <ElTableColumn label="处理方式" width="90" align="center">
                  <template #default="{ row }">
                    <span v-if="row.processType === 'whitelist'">加白</span>
                    <span v-else-if="row.processType === 'event_confirm'">事件确认</span>
                    <span v-else>-</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn prop="processor" label="处理人" width="80" align="center">
                  <template #default="{ row }">
                    {{ row.processor || '-' }}
                  </template>
                </ElTableColumn>

                <ElTableColumn prop="processTime" label="处理时间" width="170">
                  <template #default="{ row }">
                    {{ row.processTime || '-' }}
                  </template>
                </ElTableColumn>

                <ElTableColumn label="处理备注" width="130" show-overflow-tooltip>
                  <template #default="{ row }">
                    {{ row.processRemark || '-' }}
                  </template>
                </ElTableColumn>

                <ElTableColumn prop="categoryLabel" label="类型" width="100" show-overflow-tooltip />

                <ElTableColumn prop="subCategoryLabel" label="子类型" width="110" show-overflow-tooltip />

                <ElTableColumn label="对象" width="140" show-overflow-tooltip>
                  <template #default="{ row }">
                    {{ row.deviceType }} / {{ row.deviceName }}
                  </template>
                </ElTableColumn>

                <ElTableColumn label="会话" width="170" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span v-if="row.srcIp">{{ row.srcIp }}→{{ row.dstIp }}:{{ row.dstPort }}</span>
                    <span v-else>-</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn label="操作" min-width="100" class-name="op-column" fixed="right">
                  <template #default="{ row }">
                    <div class="op-cell">
                      <ElTooltip content="检索会话" placement="top">
                        <ElButton
                          link
                          type="primary"
                          size="small"
                          :disabled="!row.srcIp"
                          @click="handleSessionSearch(row)"
                        >
                          <ElIcon><Search /></ElIcon>
                        </ElButton>
                      </ElTooltip>
                      <ElTooltip content="明细" placement="top">
                        <ElButton link type="primary" size="small" @click="openDetail(row)">
                          <ElIcon><View /></ElIcon>
                        </ElButton>
                      </ElTooltip>
                      <ElTooltip content="删除" placement="top">
                        <ElButton link type="danger" size="small" @click="handleDelete(row)">
                          <ElIcon><Delete /></ElIcon>
                        </ElButton>
                      </ElTooltip>
                    </div>
                  </template>
                </ElTableColumn>

                <template #empty>
                  <ElEmpty description="暂无告警数据" :image-size="60" />
                </template>
              </ElTable>
            </div>

            <!-- 分页 -->
            <div v-if="totalAlarmCount > 0" class="alarm-center__pagination">
              <ElPagination
                v-model:current-page="currentPage"
                v-model:page-size="pageSize"
                :page-sizes="[20, 50, 100]"
                :total="totalAlarmCount"
                layout="total, sizes, prev, pager, next, jumper"
                small
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 空行补齐（表格底部留白） -->
      <div class="alarm-center__pad-rows" />
    </PageContent>

    <!-- 告警明细弹窗 -->
    <AlarmDetailDialog
      v-model="detailDialogVisible"
      :row="detailRow"
      @process="openProcess"
      @cancel-whitelist="handleCancelWhitelist"
      @reprocess="openProcess"
    />

    <!-- 告警处理弹窗 -->
    <AlarmProcessDialog
      v-model="processDialogVisible"
      :row="processRow"
      @submit="handleProcessSubmit"
    />

    <!-- 页面说明弹窗 -->
    <DialogPrototypeDoc
      v-model="docDialogVisible"
      :doc-url="'/docs/pages/alert-center.md'"
      business-short-name="告警中心"
      sub-dialog-title="说明 — 告警中心"
    />
  </div>
</template>

<style scoped>
.alarm-center {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.alarm-center__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

/* ── 第一行：时间 + 统计 ── */
.alarm-center__row--top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.alarm-center__query-stats {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.alarm-center__stat strong {
  color: var(--el-text-color-primary);
}

.alarm-center__stat-sep {
  color: var(--el-border-color);
}

/* ── 第二行：表选择器 + 检索 ── */
.alarm-center__row--search {
  display: flex;
  align-items: center;
  gap: 0;
  flex-shrink: 0;
}

.alarm-center__row--search > :first-child {
  border-radius: 6px 0 0 6px;
}

.alarm-center__row--search > :last-child {
  border-radius: 0 6px 6px 0;
}

.alarm-center__search-area {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

/* 检索栏 — 搜索引擎风格，整体外框 */
.alarm-center__search-bar {
  display: flex;
  align-items: stretch;
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 2px 4px;
  background: #fff;
  border-radius: 0 8px 8px 0;
  box-shadow: 0 0 0 1px #e2e8f0 inset;
  transition: box-shadow 0.2s;
}

.alarm-center__search-bar:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

.alarm-center__search-mode-btn {
  flex-shrink: 0;
  align-self: center;
  margin-right: 2px;
}

.alarm-center__search-input {
  flex: 1;
  min-width: 0;
}

.alarm-center__search-input :deep(.el-input__wrapper) {
  border: none !important;
  box-shadow: none !important;
  background: transparent;
  padding: 4px 8px;
}

.alarm-center__search-input :deep(.el-input__inner) {
  border: none;
  background: transparent;
}

.alarm-center__search-suffix {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  margin-left: 4px;
}

.alarm-center__search-reset {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  border-radius: 4px;
  transition: color 0.2s, background-color 0.2s;
}

.alarm-center__search-reset:hover {
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}

.alarm-center__search-star {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  border-radius: 4px;
  transition: color 0.2s, background-color 0.2s;
}

.alarm-center__search-star:hover {
  color: var(--el-color-warning);
  background-color: var(--el-color-warning-light-9);
}

.alarm-center__search-submit.el-button--primary {
  min-width: 32px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  border: none;
  margin-left: 2px;
}

/* ── 第三行：主区域 ── */
.alarm-center__row--main {
  display: flex;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* ═══════════════ 左侧过滤面板（可收起） ═══════════════ */
.alarm-center__filter-panel {
  --filter-panel-width: 260px;
  --filter-panel-motion: 180ms;
  position: relative;
  display: flex;
  flex-shrink: 0;
  min-height: 0;
}

.alarm-center__filter-aside {
  width: var(--filter-panel-width);
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
  transition: width var(--filter-panel-motion) ease;
  overflow: hidden;
}

.alarm-center__filter-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  overflow-y: auto;
  flex: 1;
}

.alarm-center__filter-topn-select {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 统计列表 — 每行一项：复选框 + 标签/文字 + 数量 */
.alarm-center__stat-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.alarm-center__stat-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 24px;
  line-height: 1.4;
}

.alarm-center__stat-row :deep(.el-checkbox) {
  margin-right: 0;
}

.alarm-center__stat-label {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.alarm-center__stat-tag {
  flex-shrink: 0;
  margin: 0;
}

.alarm-center__stat-count {
  flex-shrink: 0;
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 收起状态 */
.alarm-center__filter-panel.is-collapsed .alarm-center__filter-aside {
  width: 0;
  padding: 0;
  border: none;
  overflow: hidden;
}

/* 收起/展开按钮 */
.alarm-center__filter-handle {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color-overlay);
  color: var(--el-text-color-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  width: 20px;
  height: 36px;
  border-radius: 0 4px 4px 0;
  padding: 0;
  transition: color 0.2s, border-color 0.2s, background-color 0.2s;
  z-index: 2;
}

.alarm-center__filter-handle:hover {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.alarm-center__filter-handle--collapse {
  right: -20px;
}

.alarm-center__filter-handle--expand {
  left: 0;
  border-radius: 4px;
}

/* ═══════════════ 右侧主内容区 ═══════════════ */
.alarm-center__right-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/* ── 趋势图区域（窄高，可收起） ── */
.alarm-center__trend-section {
  flex-shrink: 0;
  background: var(--color-surface, #fff);
  border: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  border-radius: 6px;
  overflow: hidden;
  transition: margin-bottom 0.2s ease;
}

.alarm-center__trend-section.is-collapsed {
  border-color: transparent;
  background: transparent;
}

.alarm-center__trend-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  flex-shrink: 0;
}

.alarm-center__trend-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.alarm-center__trend-body {
  height: 84px;
  min-height: 0;
}

.alarm-center__trend-body :deep(.alarm-trend-chart) {
  height: 100%;
  min-height: 0;
  border: none;
  border-radius: 0;
}

/* 表格区域 */
.alarm-center__table-wrap {
  flex: 1;
  min-height: 0;
  margin-top: 8px;
}

.alarm-center__table-wrap :deep(.el-table__body-wrapper) {
  overflow-y: auto;
}

.alarm-center__cell-time {
  font-size: 12px;
  font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
}

.alarm-center__cell-content {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.alarm-center__cell-content .el-icon {
  margin-top: 2px;
  flex-shrink: 0;
}

/* 分页 */
.alarm-center__pagination {
  display: flex;
  justify-content: flex-end;
  padding: 8px 0 0;
  flex-shrink: 0;
}

.alarm-center__pad-rows {
  flex-shrink: 0;
  height: 4px;
}
</style>
