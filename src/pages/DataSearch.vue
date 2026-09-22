<script setup lang="ts">
/**
 * 数据检索 — 主页面
 *
 * 布局：
 * ┌─ 页头：数据检索 + 页面说明 icon ───────────────────────────┐
 * ├─ 时间检索栏 ─────────── 查询耗时 16ms  数据总数 37 ────────┤
 * ├─ [链路选择 ▼] [数据表选择 ▼]  │ [输入框]  [清空] [收藏] ───┤
 * ├──────────────────────┬─────────────────────────────────────┤
 * │ Top 数据过滤区域      │ 趋势图                             │
 * │  链路/目的端口/       ├─────────────────────────────────────┤
 * │  目的IP/源IP/服务     │ 数据列表（表格）                    │
 * │                      │ 顶部操作：下载/解码/时序分析/      │
 * │                      │ 文件查看/导出                      │
 * └──────────────────────┴─────────────────────────────────────┘
 */
import { computed, onMounted, ref, watch } from 'vue';
import {
  ElButton,
  ElIcon,
  ElInput,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElPagination,
  ElEmpty,
  ElScrollbar,
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem,
  ElSelect,
  ElOption,
  ElDialog,
} from 'element-plus';
import {
  Search,
  View,
  Star,
  Close,
  ArrowLeftBold,
  ArrowRightBold,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Download,
  MoreFilled,
  DocumentCopy,
  TrendCharts,
  Timer,
  DataBoard,
  Upload,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageHeaderDocIcon from '@/components/PageHeaderDocIcon.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PageContent from '@/components/PageContent.vue';
import TimeFilterBar from '@/components/TimeFilterBar.vue';
import DataSearchLinkSelector from '@/components/DataSearchLinkSelector.vue';
import DataSearchTableSelector from '@/components/DataSearchTableSelector.vue';
import DataSearchMetricSelector from '@/components/DataSearchMetricSelector.vue';
import {
  generateMockRecords,
  generateTopFilterGroups,
  generateTrendData,
} from '@/api/mock/data-search';
import type {
  DataSearchRecord,
  DataTableSelection,
  LinkSelection,
  TopFilterDimension,
  TopFilterGroup,
  TrendDataPoint,
  MetricSelection,
  TopNValue,
} from '@/types/data-search';
import type { ColumnDef } from '@/types/table-column-setting';
import { TOP_N_OPTIONS } from '@/types/data-search';
import SingleRowTableColumnSetting from '@/components/SingleRowTableColumnSetting.vue';

defineOptions({ name: 'DataSearch' });

// ── 文档说明弹窗 ──
const docDialogVisible = ref(false);

// ── 时间范围 ──
const timeRange = ref<[Date, Date] | null>(null);

// ── 查询统计 ──
const queryLatency = ref(0);
const totalRecordCount = ref(0);

// ── 链路选择 ──
const linkSelection = ref<LinkSelection>({
  nicIds: [],
  linkIds: [],
});

// ── 数据表选择 ──
const tableSelection = ref<DataTableSelection>({
  tableId: 'network_perf',
  tableLabel: '网络性能',
});

// ── 检索 ──
const searchText = ref('');

// ── 数据 ──
const allRecords = ref<DataSearchRecord[]>([]);
const filteredRecords = ref<DataSearchRecord[]>([]);
const topFilterGroups = ref<TopFilterGroup[]>([]);
const trendData = ref<TrendDataPoint[]>([]);

// ── 活动过滤条件 ──
const activeFilters = ref<Array<{ dimension: TopFilterDimension; value: string; label: string }>>([]);

// ── 左侧过滤面板收起 ──
const filterCollapsed = ref(false);
const FILTER_PANEL_WIDTH = 280;
const FILTER_STORAGE_KEY = 'data-search-filter-panel';

// ── 趋势图收起 ──
const trendCollapsed = ref(false);
const TREND_STORAGE_KEY = 'data-search-trend-collapsed';

// ── 收藏条件 ──
const FAVORITES_KEY = 'data-search-favorites';
const favorites = ref<Array<{ id: string; label: string; searchText: string; timeRange: [Date, Date] | null }>>([]);

function loadFavorites() {
  try {
    const saved = localStorage.getItem(FAVORITES_KEY);
    if (saved) favorites.value = JSON.parse(saved);
  } catch { /* ignore */ }
}

function saveFavorites() {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites.value));
  } catch { /* ignore */ }
}

function handleSaveFavorite() {
  const label = searchText.value.trim() || `收藏 ${favorites.value.length + 1}`;
  const exists = favorites.value.some((f) => f.label === label && f.searchText === searchText.value);
  if (exists) return;
  favorites.value.push({
    id: `fav-${Date.now()}`,
    label,
    searchText: searchText.value,
    timeRange: timeRange.value ? [new Date(timeRange.value[0]), new Date(timeRange.value[1])] : null,
  });
  saveFavorites();
}

function handleApplyFavorite(fav: { id: string; label: string; searchText: string; timeRange: [Date, Date] | null }) {
  searchText.value = fav.searchText;
  if (fav.timeRange) {
    timeRange.value = [new Date(fav.timeRange[0]), new Date(fav.timeRange[1])];
  }
  handleSearch();
}

function handleRemoveFavorite(id: string) {
  favorites.value = favorites.value.filter((f) => f.id !== id);
  saveFavorites();
}

// ── 列设置（完整功能：关键字过滤、上移下移、置顶置底、左/中/右固定） ──
const defaultColumnDefs: ColumnDef[] = [
  { key: 'link', label: '链路', visible: true, fixed: false, order: 1 },
  { key: 'srcIp', label: '源IP', visible: true, fixed: false, order: 2 },
  { key: 'srcIpInfo', label: '源IP信息', visible: true, fixed: false, order: 3 },
  { key: 'dstIp', label: '目的IP', visible: true, fixed: false, order: 4 },
  { key: 'dstIpInfo', label: '目的IP信息', visible: true, fixed: false, order: 5 },
  { key: 'dstPort', label: '目的端口', visible: true, fixed: false, order: 6 },
  { key: 'flowStartTime', label: '流开始时间', visible: true, fixed: false, order: 7 },
  { key: 'flowEndTime', label: '流结束时间', visible: true, fixed: false, order: 8 },
  { key: 'duration', label: '持续时间', visible: true, fixed: false, order: 9 },
  { key: 'totalBytes', label: '总字节数', visible: true, fixed: false, order: 10 },
  { key: 'bitRate', label: '比特率', visible: true, fixed: false, order: 11 },
];

// 列设置组件 ref，通过 columnSettingRef.columnSettings 访问列设置 API
const columnSettingRef = ref<InstanceType<typeof SingleRowTableColumnSetting> | null>(null);

const columnSettings = computed(() => columnSettingRef.value?.columnSettings ?? null);

const visibleColumns = computed(() => {
  const cs = columnSettings.value;
  if (!cs) return [];
  return cs.columnDefs.filter((c: ColumnDef) => c.visible);
});

const hiddenColumns = computed(() => {
  const cs = columnSettings.value;
  if (!cs) return [];
  return cs.columnDefs.filter((c: ColumnDef) => !c.visible);
});

// ── 明细弹窗 ──
const detailDialogVisible = ref(false);
const detailRecord = ref<DataSearchRecord | null>(null);

function openDetail(row: DataSearchRecord) {
  detailRecord.value = row;
  detailDialogVisible.value = true;
}

function getFieldValue(record: DataSearchRecord, key: string): string {
  const val = (record as any)[key];
  if (val === undefined || val === null) return '-';
  if (key === 'totalBytes') return formatBytes(val);
  return String(val);
}

// ── 选中行 ──
const selectedRows = ref<DataSearchRecord[]>([]);

function handleSelectionChange(rows: DataSearchRecord[]) {
  selectedRows.value = rows;
}

// ── 分页 ──
const currentPage = ref(1);
const pageSize = ref(20);

const pagedRecords = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRecords.value.slice(start, start + pageSize.value);
});

// ── 初始化过滤面板状态 ──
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

// ── Top N ──
const topN = ref<TopNValue>(20);

// ── 统计维度指标 ──
const metricSelection = ref<MetricSelection>({
  categoryId: 'packet_stat',
  itemId: 'total_bytes',
  itemLabel: '总字节数',
});

// ── 左侧过滤维度展开/收起 ──
const collapsedDimensions = ref<Record<string, boolean>>({
  link: false,
  dstPort: false,
  dstIp: false,
  srcIp: false,
  service: false,
});

function toggleDimension(key: string) {
  collapsedDimensions.value[key] = !collapsedDimensions.value[key];
}

// ── 数据加载与过滤 ──
function loadMockData() {
  allRecords.value = generateMockRecords(200);
  applyFilters();
}

function applyFilters() {
  const start = performance.now();

  let records = [...allRecords.value];

  // 时间范围过滤
  if (timeRange.value && timeRange.value[0] && timeRange.value[1]) {
    const timeStart = timeRange.value[0].getTime();
    const timeEnd = timeRange.value[1].getTime();
    records = records.filter((r) => {
      const t = new Date(r.flowStartTime).getTime();
      return t >= timeStart && t <= timeEnd;
    });
  }

  // 链路过滤
  if (linkSelection.value) {
    const { nicIds, linkIds } = linkSelection.value;
    const hasNicFilter = nicIds.length > 0 && nicIds.length < MOCK_NICS.length;
    const hasLinkFilter = linkIds.length > 0;
    if (hasNicFilter || hasLinkFilter) {
      records = records.filter((r) => {
        if (hasLinkFilter && linkIds.includes(r.link)) return true;
        if (hasNicFilter) {
          const nic = MOCK_NICS.find((n) => n.id === nicIds[0]);
          if (nic && nic.children.some((l) => l.name === r.link)) return true;
        }
        return false;
      });
    }
  }

  // 检索文本过滤
  if (searchText.value.trim()) {
    const kw = searchText.value.trim().toLowerCase();
    records = records.filter(
      (r) =>
        r.srcIp.toLowerCase().includes(kw) ||
        r.dstIp.toLowerCase().includes(kw) ||
        r.dstPort.includes(kw) ||
        r.link.toLowerCase().includes(kw),
    );
  }

  // 活动过滤条件
  if (activeFilters.value.length > 0) {
    records = records.filter((r) => {
      return activeFilters.value.every((f) => {
        switch (f.dimension) {
          case 'link':
            return r.link === f.value;
          case 'dstPort':
            return r.dstPort === f.value;
          case 'dstIp':
            return r.dstIp === f.value;
          case 'srcIp':
            return r.srcIp === f.value;
          case 'service':
            return `${r.dstIp}:${r.dstPort}` === f.value;
          default:
            return true;
        }
      });
    });
  }

  // 趋势图框选附加过滤
  if (brushTimeRange.value) {
    const { startTime, endTime } = brushTimeRange.value;
    records = records.filter((r) => {
      const t = r.flowStartTime;
      return t >= startTime && t <= endTime;
    });
  }

  filteredRecords.value = records;
  totalRecordCount.value = records.length;
  topFilterGroups.value = generateTopFilterGroups(records);
  trendData.value = generateTrendData();

  queryLatency.value = Math.round(performance.now() - start);
  currentPage.value = 1;
}

watch(timeRange, () => applyFilters(), { deep: true });
watch(tableSelection, () => applyFilters());
watch(linkSelection, () => applyFilters(), { deep: true });

function handleSearch() {
  applyFilters();
}

function handleClearSearch() {
  searchText.value = '';
  activeFilters.value = [];
  brushTimeRange.value = null;
  applyFilters();
}

// ── Top 过滤点击 ──
function handleTopFilterClick(dimension: TopFilterDimension, value: string, label: string) {
  // 切换：如果已选中则移除，否则添加
  const idx = activeFilters.value.findIndex((f) => f.dimension === dimension && f.value === value);
  if (idx >= 0) {
    activeFilters.value.splice(idx, 1);
  } else {
    // 同一维度只能有一个过滤
    const existingIdx = activeFilters.value.findIndex((f) => f.dimension === dimension);
    if (existingIdx >= 0) {
      activeFilters.value.splice(existingIdx, 1);
    }
    activeFilters.value.push({ dimension, value, label });
  }
  applyFilters();
}

function removeFilter(index: number) {
  activeFilters.value.splice(index, 1);
  applyFilters();
}

function isFilterActive(dimension: TopFilterDimension, value: string): boolean {
  return activeFilters.value.some((f) => f.dimension === dimension && f.value === value);
}

// ── 格式化字节数 ──
function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${bytes} B`;
}

// ── 操作处理 ──
function handleDownload() {
  // 占位
}

function handleDecode() {
  // 占位
}

function handleTimeSeriesAnalysis() {
  // 占位
}

function handleFileContent() {
  // 占位
}

function handleExport() {
  // 占位
}

function handleReplay() {
  // 占位
}

function handleTimeTrack() {
  // 占位
}

function handleFavorite() {
  // 占位
}

function handleMetricTrend() {
  // 占位
}

// ── 网卡数量（用于过滤逻辑） ──
import { MOCK_NICS } from '@/api/mock/data-search';

// ── 初始化 ──
onMounted(() => {
  initFilterCollapsed();
  initTrendCollapsed();
  loadFavorites();
  // 默认选中全部链路
  linkSelection.value = {
    nicIds: MOCK_NICS.map((n) => n.id),
    linkIds: [],
  };
  loadMockData();
});
</script>

<template>
  <div class="data-search">
    <!-- 页头 -->
    <PageHeader title="" variant="simple">
      <template #actions>
        <ElButton type="primary" size="small">数据检索</ElButton>
        <PageHeaderDocIcon @click="docDialogVisible = true" />
      </template>
    </PageHeader>

    <PageContent>
      <div class="data-search__body">
        <!-- 第一行：时间检索 + 查询统计 -->
        <div class="data-search__row data-search__row--top">
          <TimeFilterBar
            v-model="timeRange"
            aria-label="时间过滤"
            :picker-width="380"
          />
          <div class="data-search__query-stats">
            <span class="data-search__stat">查询耗时：<strong>{{ queryLatency }}ms</strong></span>
            <span class="data-search__stat-sep">|</span>
            <span class="data-search__stat">数据总数：<strong>{{ totalRecordCount }}</strong></span>
          </div>
        </div>

        <!-- 第二行：链路选择 + 数据表选择 + 检索 -->
        <div class="data-search__row data-search__row--search">
          <div class="data-search__selector-group">
            <DataSearchLinkSelector v-model="linkSelection" />
            <DataSearchTableSelector v-model="tableSelection" />
          </div>

          <div class="data-search__search-area">
            <div class="data-search__search-bar">
              <ElInput
                v-model="searchText"
                placeholder="关键字模糊匹配（IP、端口、链路名称）"
                clearable
                class="data-search__search-input"
                @keyup.enter="handleSearch"
                @clear="handleSearch"
              >
                <template #prefix>
                  <ElIcon><Search /></ElIcon>
                </template>
              </ElInput>

              <div class="data-search__search-suffix">
                <ElTooltip content="清空检索条件" placement="bottom">
                  <span class="data-search__search-reset" role="button" tabindex="0" @click="handleClearSearch">
                    <ElIcon><Close /></ElIcon>
                  </span>
                </ElTooltip>
                <ElTooltip content="收藏当前条件" placement="bottom">
                  <ElIcon class="data-search__search-star" @click="handleSaveFavorite"><Star /></ElIcon>
                </ElTooltip>
                <ElTooltip content="搜索" placement="bottom">
                  <ElButton
                    type="primary"
                    size="small"
                    class="data-search__search-submit"
                    :icon="Search"
                    @click="handleSearch"
                  />
                </ElTooltip>
              </div>
            </div>
          </div>
        </div>

        <!-- 活动过滤条件标签 -->
        <div v-if="activeFilters.length > 0" class="data-search__active-filters">
          <span class="data-search__active-filters-label">当前过滤：</span>
          <ElTag
            v-for="(f, idx) in activeFilters"
            :key="`${f.dimension}-${f.value}`"
            closable
            size="small"
            type="primary"
            @close="removeFilter(idx)"
          >
            {{ f.label }}: {{ f.value }}
          </ElTag>
        </div>

        <!-- 收藏条件标签 -->
        <div v-if="favorites.length > 0" class="data-search__favorites">
          <span class="data-search__favorites-label">收藏条件：</span>
          <ElTag
            v-for="fav in favorites"
            :key="fav.id"
            closable
            size="small"
            type="warning"
            style="cursor: pointer"
            @click="handleApplyFavorite(fav)"
            @close="handleRemoveFavorite(fav.id)"
          >
            {{ fav.label }}
          </ElTag>
        </div>

        <!-- 第三行：主区域（左过滤 + 右趋势图+列表） -->
        <div class="data-search__row data-search__row--main">
          <!-- 左侧：Top 数据过滤面板 -->
          <div
            class="data-search__filter-panel"
            :class="{ 'is-collapsed': filterCollapsed }"
            :style="{ '--filter-panel-width': FILTER_PANEL_WIDTH + 'px' }"
          >
            <aside class="data-search__filter-aside" :aria-hidden="filterCollapsed">
              <ElScrollbar class="data-search__filter-scrollbar">
                <div class="data-search__filter-content">
                  <!-- 顶部：Top N 选择 + 指标选择 -->
                  <div class="data-search__filter-top-bar">
                    <ElSelect v-model="topN" size="small" style="width: 90px">
                      <ElOption
                        v-for="opt in TOP_N_OPTIONS"
                        :key="opt"
                        :label="'Top' + opt"
                        :value="opt"
                      />
                    </ElSelect>
                    <DataSearchMetricSelector v-model="metricSelection" />
                  </div>

                  <!-- 分割线 -->
                  <div class="data-search__filter-divider" />

                  <!-- 每个过滤维度 -->
                  <div
                    v-for="group in topFilterGroups"
                    :key="group.dimension"
                    class="data-search__filter-group"
                  >
                    <div class="data-search__filter-group-header" @click="toggleDimension(group.dimension)">
                      <ElIcon :size="12" class="data-search__filter-group-arrow" :class="{ 'is-open': !collapsedDimensions[group.dimension] }">
                        <ArrowRight />
                      </ElIcon>
                      <span class="data-search__filter-group-label">{{ group.dimensionLabel }}</span>
                    </div>
                    <div v-show="!collapsedDimensions[group.dimension]" class="data-search__filter-group-items">
                      <div
                        v-for="item in group.items.slice(0, 20)"
                        :key="item.value"
                        class="data-search__filter-item"
                        :class="{ 'is-active': isFilterActive(group.dimension, item.value) }"
                        @click="handleTopFilterClick(group.dimension, item.value, item.label)"
                      >
                        <span class="data-search__filter-item-label">{{ item.label }}</span>
                        <span class="data-search__filter-item-stat">{{ item.statValue }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </ElScrollbar>

              <!-- 收起按钮 -->
              <button
                v-if="!filterCollapsed"
                type="button"
                class="data-search__filter-handle data-search__filter-handle--collapse"
                :aria-label="'收起过滤面板'"
                @click="toggleFilterCollapsed"
              >
                <ElIcon><ArrowLeftBold /></ElIcon>
              </button>
            </aside>

            <!-- 展开按钮 -->
            <button
              v-if="filterCollapsed"
              type="button"
              class="data-search__filter-handle data-search__filter-handle--expand"
              :aria-label="'展开过滤面板'"
              @click="toggleFilterCollapsed"
            >
              <ElIcon><ArrowRightBold /></ElIcon>
            </button>
          </div>

          <!-- 右侧：趋势图 + 列表 -->
          <div class="data-search__right-content">
            <!-- 趋势图 -->
            <div class="data-search__trend-section" :class="{ 'is-collapsed': trendCollapsed }">
              <div class="data-search__trend-header">
                <span></span>
                <ElTooltip :content="trendCollapsed ? '展开趋势图' : '收起趋势图'" placement="bottom">
                  <ElButton
                    size="small"
                    :icon="trendCollapsed ? ArrowDown : ArrowUp"
                    text
                    @click="toggleTrendCollapsed"
                  />
                </ElTooltip>
              </div>
              <div v-show="!trendCollapsed" class="data-search__trend-body">
                <!-- 简易趋势图占位 -->
                <div class="data-search__trend-chart-placeholder">
                  <div class="data-search__trend-bars">
                    <div
                      v-for="(point, idx) in trendData.slice(0, 60)"
                      :key="idx"
                      class="data-search__trend-bar"
                      :style="{ height: Math.max(3, (point.count / 500) * 100) + '%' }"
                      :title="`${point.time}: ${point.count}`"
                    />
                  </div>
                  <div class="data-search__trend-labels">
                    <span v-for="(point, idx) in trendData.filter((_, i) => i % 10 === 0)" :key="idx" class="data-search__trend-label">
                      {{ point.time }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 列表顶部操作栏 -->
            <div class="table-toolbar">
              <ElTooltip content="下载" placement="top">
                <ElButton type="primary" size="small" @click="handleDownload"><ElIcon><Download /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="解码" placement="top">
                <ElButton type="primary" size="small" @click="handleDecode"><ElIcon><DocumentCopy /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="事件时序分析" placement="top">
                <ElButton type="primary" size="small" @click="handleTimeSeriesAnalysis"><ElIcon><TrendCharts /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="文件内容查看" placement="top">
                <ElButton type="primary" size="small" @click="handleFileContent"><ElIcon><View /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="导出" placement="top">
                <ElButton type="primary" size="small" @click="handleExport"><ElIcon><Upload /></ElIcon></ElButton>
              </ElTooltip>
              <div class="table-toolbar__right">
                <span class="data-search__table-info">共 {{ totalRecordCount }} 条</span>
                <SingleRowTableColumnSetting
                  ref="columnSettingRef"
                  :column-defs="defaultColumnDefs"
                  storage-key="data-search"
                />
              </div>
            </div>

            <!-- 数据列表 -->
            <div class="data-search__table-wrap">
              <ElTable
                :data="pagedRecords"
                stripe
                border
                size="small"
                height="100%"
                style="width: 100%"
                row-key="id"
                @selection-change="handleSelectionChange"
              >
                <ElTableColumn type="selection" width="40" align="center" />
                <ElTableColumn type="index" label="序号" width="55" align="center" />

                <template v-if="columnSettings" v-for="col in columnSettings.sortedColumnDefsForRender" :key="col.key">
                  <ElTableColumn
                    v-if="col.key === 'link'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="link"
                    label="链路"
                    width="130"
                    show-overflow-tooltip
                  />
                  <ElTableColumn
                    v-else-if="col.key === 'srcIp'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="srcIp"
                    label="源IP"
                    width="140"
                    show-overflow-tooltip
                  >
                    <template #default="{ row }">
                      <span class="data-search__cell-ip">{{ row.srcIp }}</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn
                    v-else-if="col.key === 'srcIpInfo'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="srcIpInfo"
                    label="源IP信息"
                    width="140"
                    show-overflow-tooltip
                  />
                  <ElTableColumn
                    v-else-if="col.key === 'dstIp'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="dstIp"
                    label="目的IP"
                    width="140"
                    show-overflow-tooltip
                  >
                    <template #default="{ row }">
                      <span class="data-search__cell-ip">{{ row.dstIp }}</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn
                    v-else-if="col.key === 'dstIpInfo'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="dstIpInfo"
                    label="目的IP信息"
                    width="140"
                    show-overflow-tooltip
                  />
                  <ElTableColumn
                    v-else-if="col.key === 'dstPort'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="dstPort"
                    label="目的端口"
                    width="90"
                    align="center"
                  />
                  <ElTableColumn
                    v-else-if="col.key === 'flowStartTime'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="flowStartTime"
                    label="流开始时间"
                    width="170"
                    sortable
                  >
                    <template #default="{ row }">
                      <span class="data-search__cell-time">{{ row.flowStartTime }}</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn
                    v-else-if="col.key === 'flowEndTime'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="flowEndTime"
                    label="流结束时间"
                    width="170"
                    sortable
                  >
                    <template #default="{ row }">
                      <span class="data-search__cell-time">{{ row.flowEndTime }}</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn
                    v-else-if="col.key === 'duration'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="duration"
                    label="持续时间"
                    width="90"
                    align="center"
                  />
                  <ElTableColumn
                    v-else-if="col.key === 'totalBytes'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="totalBytes"
                    label="总字节数"
                    width="110"
                    align="right"
                    sortable
                  >
                    <template #default="{ row }">
                      <span class="data-search__cell-bytes">{{ formatBytes(row.totalBytes) }}</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn
                    v-else-if="col.key === 'bitRate'"
                    :fixed="columnSettings.columnFixedProp(col)"
                    prop="bitRate"
                    label="比特率"
                    width="110"
                    align="right"
                    show-overflow-tooltip
                  />
                </template>

                <ElTableColumn label="操作" width="100" align="center" fixed="right">
                  <template #default="{ row }">
                    <div class="data-search__actions">
                      <ElTooltip content="下载" placement="top">
                        <ElButton text size="small" @click="handleDownload"><ElIcon><Download /></ElIcon></ElButton>
                      </ElTooltip>
                      <ElTooltip content="解码" placement="top">
                        <ElButton text size="small" @click="handleDecode"><ElIcon><DocumentCopy /></ElIcon></ElButton>
                      </ElTooltip>
                      <ElDropdown trigger="click" placement="bottom-end">
                        <ElButton text size="small"><ElIcon><MoreFilled /></ElIcon></ElButton>
                        <template #dropdown>
                          <ElDropdownMenu>
                            <ElDropdownItem :icon="View" @click="openDetail(row)">明细</ElDropdownItem>
                            <ElDropdownItem :icon="TrendCharts" @click="handleReplay">重放</ElDropdownItem>
                            <ElDropdownItem :icon="TrendCharts" @click="handleTimeSeriesAnalysis">事件时序分析</ElDropdownItem>
                            <ElDropdownItem :icon="Timer" @click="handleTimeTrack">时间追踪</ElDropdownItem>
                            <ElDropdownItem :icon="Star" @click="handleFavorite">收藏</ElDropdownItem>
                            <ElDropdownItem :icon="DataBoard" @click="handleMetricTrend">指标趋势</ElDropdownItem>
                          </ElDropdownMenu>
                        </template>
                      </ElDropdown>
                    </div>
                  </template>
                </ElTableColumn>

                <template #empty>
                  <ElEmpty description="暂无数据" :image-size="60" />
                </template>
              </ElTable>
            </div>

            <!-- 分页 -->
            <div class="data-search__pagination">
              <ElPagination
                v-model:current-page="currentPage"
                v-model:page-size="pageSize"
                :page-sizes="[20, 50, 100]"
                :total="totalRecordCount"
                layout="total, sizes, prev, pager, next, jumper"
                small
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 空行补齐 -->
      <div class="data-search__pad-rows" />
    </PageContent>

    <!-- 页面说明弹窗（隐藏自带触发按钮，由页头 icon 控制） -->
    <DialogPrototypeDoc
      v-model="docDialogVisible"
      :doc-url="'/docs/pages/data-search.md'"
      business-short-name="数据检索"
      sub-dialog-title="说明 — 数据检索"
      hide-trigger
    />

    <!-- 明细弹窗 -->
    <ElDialog
      v-model="detailDialogVisible"
      title="数据明细"
      width="800px"
      class="data-search-detail-dialog"
    >
      <div v-if="detailRecord" class="data-search-detail">
        <div class="data-search-detail__columns">
          <div class="data-search-detail__section">
            <div class="data-search-detail__section-title">已开启字段</div>
            <div class="data-search-detail__grid">
              <div
                v-for="col in visibleColumns"
                :key="col.key"
                class="data-search-detail__item"
              >
                <span class="data-search-detail__label">{{ col.label }}</span>
                <span class="data-search-detail__value">{{ getFieldValue(detailRecord, col.key) }}</span>
              </div>
            </div>
          </div>
          <div v-if="hiddenColumns.length > 0" class="data-search-detail__section">
            <div class="data-search-detail__section-title data-search-detail__section-title--hidden">已隐藏字段</div>
            <div class="data-search-detail__grid">
              <div
                v-for="col in hiddenColumns"
                :key="col.key"
                class="data-search-detail__item"
              >
                <span class="data-search-detail__label">{{ col.label }}</span>
                <span class="data-search-detail__value">{{ getFieldValue(detailRecord, col.key) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton @click="detailDialogVisible = false">关闭</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.data-search {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  max-width: 100%;
}

.data-search__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

/* ── 第一行：时间 + 统计 ── */
.data-search__row--top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.data-search__query-stats {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.data-search__stat strong {
  color: var(--el-text-color-primary);
}

.data-search__stat-sep {
  color: var(--el-border-color);
}

/* ── 第二行：选择器 + 检索 ── */
.data-search__row--search {
  display: flex;
  align-items: center;
  gap: 0;
  flex-shrink: 0;
}

.data-search__selector-group {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.data-search__search-area {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.data-search__search-bar {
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

.data-search__search-bar:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

.data-search__search-input {
  flex: 1;
  min-width: 0;
}

.data-search__search-input :deep(.el-input__wrapper) {
  border: none !important;
  box-shadow: none !important;
  background: transparent;
  padding: 4px 8px;
}

.data-search__search-input :deep(.el-input__inner) {
  border: none;
  background: transparent;
}

.data-search__search-suffix {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  margin-left: 4px;
}

.data-search__search-reset {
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

.data-search__search-reset:hover {
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}

.data-search__search-star {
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

.data-search__search-star:hover {
  color: var(--el-color-warning);
  background-color: var(--el-color-warning-light-9);
}

.data-search__search-submit.el-button--primary {
  min-width: 32px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  border: none;
  margin-left: 2px;
}

/* ── 活动过滤条件 ── */
.data-search__active-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  padding: 4px 0;
  flex-wrap: wrap;
}

.data-search__active-filters-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

/* ── 收藏条件 ── */
.data-search__favorites {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  padding: 2px 0;
  flex-wrap: wrap;
}

.data-search__favorites-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

/* ── 第三行：主区域 ── */
.data-search :deep(.page-content) {
  overflow: hidden;
}

.data-search__row--main {
  display: flex;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* ═══════════════ 左侧过滤面板 ═══════════════ */
.data-search__filter-panel {
  --filter-panel-width: 280px;
  --filter-panel-motion: 180ms;
  position: relative;
  display: flex;
  flex-shrink: 0;
  min-height: 0;
}

.data-search__filter-aside {
  width: var(--filter-panel-width);
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
  transition: width var(--filter-panel-motion) ease;
  overflow: hidden;
}

.data-search__filter-scrollbar {
  flex: 1;
}

.data-search__filter-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
}

.data-search__filter-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.data-search__filter-top-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.data-search__filter-top-bar :deep(.el-select) {
  flex-shrink: 0;
}

.data-search__filter-top-bar :deep(.el-select .el-input__wrapper) {
  border-radius: 4px;
}

.data-search__filter-top-bar :deep(.data-search-metric-selector) {
  flex: 1;
  min-width: 0;
}

.data-search__filter-top-bar :deep(.data-search-metric-selector__trigger) {
  width: 100%;
}

.data-search__filter-top-bar :deep(.el-popover__reference-wrapper) {
  display: flex;
  flex: 1;
}

.data-search__filter-divider {
  height: 1px;
  background: var(--el-border-color-light);
  margin: 2px 0;
  flex-shrink: 0;
}

.data-search__filter-group-header {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 0;
  cursor: pointer;
  user-select: none;
  border-radius: 4px;
  transition: background-color 0.15s;
}

.data-search__filter-group-header:hover {
  background-color: var(--el-fill-color);
}

.data-search__filter-group-arrow {
  flex-shrink: 0;
  transition: transform 0.2s ease;
  color: var(--el-text-color-secondary);
}

.data-search__filter-group-arrow.is-open {
  transform: rotate(90deg);
}

.data-search__filter-group-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.data-search__filter-group-items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.data-search__filter-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.15s;
  font-size: 12px;
}

.data-search__filter-item:hover {
  background-color: var(--el-color-primary-light-9);
}

.data-search__filter-item.is-active {
  background-color: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
}

.data-search__filter-item-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
  color: var(--el-text-color-primary);
}

.data-search__filter-item-stat {
  flex-shrink: 0;
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
  font-size: 11px;
  text-align: right;
  min-width: 60px;
}

/* 收起状态 */
.data-search__filter-panel.is-collapsed .data-search__filter-aside {
  width: 0;
  padding: 0;
  border: none;
  overflow: hidden;
}

/* 收起/展开按钮 */
.data-search__filter-handle {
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

.data-search__filter-handle:hover {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.data-search__filter-handle--collapse {
  right: -20px;
}

.data-search__filter-handle--expand {
  left: 0;
  border-radius: 4px;
}

/* ═══════════════ 右侧主内容区 ═══════════════ */
.data-search__right-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/* ── 趋势图区域 ── */
.data-search__trend-section {
  flex-shrink: 0;
  background: var(--color-surface, #fff);
  border: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  border-radius: 6px;
  overflow: hidden;
  transition: margin-bottom 0.2s ease;
  margin-bottom: 8px;
}

.data-search__trend-section.is-collapsed {
  border-color: transparent;
  background: transparent;
}

.data-search__trend-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  flex-shrink: 0;
}



.data-search__trend-body {
  height: 84px;
  min-height: 0;
  padding: 4px 10px 0;
}

.data-search__trend-chart-placeholder {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.data-search__trend-bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  flex: 1;
}

.data-search__trend-bar {
  flex: 1;
  background: var(--el-color-primary-light-5);
  border-radius: 2px 2px 0 0;
  min-width: 3px;
  transition: height 0.3s;
  cursor: pointer;
}

.data-search__trend-bar:hover {
  background: var(--el-color-primary);
}

.data-search__trend-labels {
  display: flex;
  justify-content: space-between;
  padding-top: 4px;
}

.data-search__trend-label {
  font-size: 10px;
  color: var(--el-text-color-secondary);
}

/* ── 表格工具栏（安全策略风格） ── */
.table-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 0 8px;
  flex-shrink: 0;
}

.table-toolbar > * {
  flex-shrink: 0;
}

.table-toolbar > :not(.table-toolbar__right) {
  margin: 0 !important;
}

.table-toolbar__right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 表格区域 */
.data-search__table-wrap {
  flex: 1;
  min-height: 0;
}

.data-search__table-wrap :deep(.el-table__body-wrapper) {
  overflow-y: auto;
}

.data-search__cell-ip {
  font-size: 12px;
  font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
}

.data-search__cell-time {
  font-size: 12px;
  font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
}

.data-search__cell-bytes {
  font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
  font-size: 12px;
}

.data-search__actions {
  display: flex;
  gap: 0;
  justify-content: center;
  align-items: center;
}

.data-search__actions :deep(.el-button) {
  margin: 0 !important;
  padding: 4px 3px;
}

/* 分页 */
.data-search__pagination {
  display: flex;
  justify-content: flex-end;
  padding: 8px 0 0;
  flex-shrink: 0;
}

.data-search__pad-rows {
  flex-shrink: 0;
  height: 4px;
}

/* ── 明细弹窗 ── */
.data-search-detail {
  max-height: 60vh;
  overflow-y: auto;
}

.data-search-detail__columns {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.data-search-detail__section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-color-primary);
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-light);
  margin-bottom: 8px;
}

.data-search-detail__section-title--hidden {
  color: var(--el-text-color-secondary);
}

.data-search-detail__grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

.data-search-detail__item {
  display: flex;
  gap: 8px;
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  font-size: 13px;
}

.data-search-detail__label {
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
  min-width: 70px;
}

.data-search-detail__value {
  color: var(--el-text-color-primary);
  word-break: break-all;
}
</style>
