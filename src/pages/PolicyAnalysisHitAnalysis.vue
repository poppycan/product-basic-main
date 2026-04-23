<script setup lang="ts">
/**
 * 策略分析 - 命中分析（Mock）
 * 时间口径：均以「当前查询日」日历日为基准；命中率 = 命中次数/理论最大。
 */
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import {
  ArrowDown,
  Download,
  Filter,
  QuestionFilled,
  RefreshRight,
  Setting,
} from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeSingle from '@/components/设备树.单选.vue';
import TimeFilterBar from '@/components/TimeFilterBar.vue';
import TableColumnSettingPopover from '@/components/TableColumnSettingPopover.vue';
import { useTableColumnSettings } from '@/composables/useTableColumnSettings';
import type { ColumnDef, ColumnFieldDef } from '@/types/table-column-setting';
import type { HitStatFilter, HitRateThresholds, PolicyHitAnalysisRow } from '@/types/policy-hit-analysis';
import {
  mockPolicyHitAnalysisRows500,
  rowMatchesHitStat,
  resolveQueryDay,
  hitRatePercent,
} from '@/api/mock/policy-hit-analysis';

const PAGE_SIZE = 10;
const SETTINGS_KEY = 'policyAnalysisHitAnalysis.hitSettingsV1';

const HIT_DEFAULT_FIELDS: Record<string, ColumnFieldDef[]> = {
  device: [
    { key: 'deviceName', label: '设备名称', visible: true },
    { key: 'deviceIp', label: '设备IP', visible: true },
  ],
  basic: [
    { key: 'policyName', label: '策略名称', visible: true },
    { key: 'policyId', label: '策略ID', visible: true },
  ],
  srcInfo: [
    { key: 'line', label: '源信息', visible: true },
    { key: 'ratio', label: '占比', visible: true },
  ],
  dstInfo: [
    { key: 'line', label: '目的信息', visible: true },
    { key: 'ratio', label: '占比', visible: true },
  ],
  service: [
    { key: 'svc', label: '服务', visible: true },
    { key: 'ratio', label: '占比', visible: true },
  ],
  hitStats: [
    { key: 'count', label: '命中次数', visible: true },
    { key: 'last', label: '最近命中', visible: true },
    { key: 'rate', label: '命中率', visible: true },
  ],
};

function cloneHitFields(key: string): ColumnFieldDef[] | undefined {
  const defs = HIT_DEFAULT_FIELDS[key];
  return defs ? defs.map((f) => ({ ...f })) : undefined;
}

const HIT_DEFAULT_COLUMN_DEFS: ColumnDef[] = [
  {
    key: 'device',
    label: '设备信息',
    visible: true,
    fixed: false,
    order: 0,
    fields: cloneHitFields('device'),
  },
  {
    key: 'basic',
    label: '基本信息',
    visible: true,
    fixed: false,
    order: 1,
    fields: cloneHitFields('basic'),
  },
  {
    key: 'srcInfo',
    label: '源信息',
    visible: true,
    fixed: false,
    order: 2,
    fields: cloneHitFields('srcInfo'),
  },
  {
    key: 'dstInfo',
    label: '目的信息',
    visible: true,
    fixed: false,
    order: 3,
    fields: cloneHitFields('dstInfo'),
  },
  {
    key: 'service',
    label: '服务信息',
    visible: true,
    fixed: false,
    order: 4,
    fields: cloneHitFields('service'),
  },
  {
    key: 'hitStats',
    label: '命中统计',
    visible: true,
    fixed: false,
    order: 5,
    fields: cloneHitFields('hitStats'),
  },
  { key: 'hitSrcIps', label: '命中源IP', visible: true, fixed: false, order: 6 },
];

const hitColumnSettings = reactive(
  useTableColumnSettings(HIT_DEFAULT_COLUMN_DEFS, {
    templatesKey: 'policyAnalysisHitAnalysis.columnTemplates',
    defaultOverrideKey: 'policyAnalysisHitAnalysis.columnDefaultOverride',
  }),
);

const selectedDeviceId = ref<string | null>(null);
const dateRange = ref<[Date, Date] | null>(null);
const statFilter = ref<HitStatFilter>('total');

/** 当前查询日：时间范围结束日的日历日；未选则为今天 */
const queryDay = computed(() => resolveQueryDay(dateRange.value?.[1] ?? null));

const qPolicyNameId = ref('');
const qIpAny = ref('');
const qSrcIp = ref('');
const qDstIp = ref('');
const qPort = ref('');
const qUserRole = ref('');
const qDeviceName = ref('');
const qDeviceIp = ref('');
const moreFilterVisible = ref(false);

const listKeyword = ref('');

const mockAll = mockPolicyHitAnalysisRows500;

const settingsVisible = ref(false);
/** 命中率范围：双滑块 [低/中分界, 中/高分界]，单位 % */
const hitRateRange = ref<[number, number]>([30, 70]);
const statPeriodDays = ref(7);
const refreshInterval = ref('1h');

const hitThresholds = computed(
  (): HitRateThresholds => ({
    lowBelowPct: hitRateRange.value[0],
    highAbovePct: hitRateRange.value[1],
  }),
);

const rateMarks: Record<number, string> = {
  0: '0',
  25: '低',
  50: '中',
  75: '高',
  100: '100',
};

const refreshOptions = [
  { label: '1小时', value: '1h' },
  { label: '6小时', value: '6h' },
  { label: '1天', value: '1d' },
  { label: '1周', value: '1w' },
];

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const p = JSON.parse(raw) as {
      hitRateRange?: [number, number];
      statPeriodDays?: number;
      refreshInterval?: string;
    };
    if (p.hitRateRange?.length === 2) hitRateRange.value = p.hitRateRange;
    if (typeof p.statPeriodDays === 'number') statPeriodDays.value = p.statPeriodDays;
    if (p.refreshInterval) refreshInterval.value = p.refreshInterval;
  } catch {
    /* ignore */
  }
}

function saveSettings() {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      hitRateRange: hitRateRange.value,
      statPeriodDays: statPeriodDays.value,
      refreshInterval: refreshInterval.value,
    }),
  );
  ElMessage.success('设置已保存');
  settingsVisible.value = false;
}

const hitStatTooltip = computed(() => {
  const [a, b] = hitRateRange.value;
  return `低命中：命中率 < ${a}%（命中率 = 命中次数 ÷ 理论最大）。\n高命中：命中率 > ${b}%。\n中间区间为中等命中（标签不单独统计）。`;
});

function inTimeRange(row: PolicyHitAnalysisRow): boolean {
  if (!dateRange.value) return true;
  if (!row.lastHitAt) return false;
  const [start, end] = dateRange.value;
  return row.lastHitAt >= start && row.lastHitAt <= end;
}

const baseRows = computed(() => {
  let list = mockAll;
  const dev = selectedDeviceId.value;
  if (dev) {
    list = list.filter((r) => r.deviceId === dev);
  }
  return list.filter(inTimeRange);
});

const statCounts = computed(() => {
  const qd = queryDay.value;
  const th = hitThresholds.value;
  const base = baseRows.value;
  return {
    total: base.length,
    noHit7: base.filter((r) => rowMatchesHitStat(r, 'noHit7', qd, th)).length,
    noHit30: base.filter((r) => rowMatchesHitStat(r, 'noHit30', qd, th)).length,
    noHitHalfYear: base.filter((r) => rowMatchesHitStat(r, 'noHitHalfYear', qd, th)).length,
    lowHit: base.filter((r) => rowMatchesHitStat(r, 'lowHit', qd, th)).length,
    highHit: base.filter((r) => rowMatchesHitStat(r, 'highHit', qd, th)).length,
  };
});

function matchQuery(row: PolicyHitAnalysisRow): boolean {
  const a = (s: string) => s.trim().toLowerCase();
  const pn = a(qPolicyNameId.value);
  if (pn && !(`${row.policyName} ${row.policyId}`.toLowerCase().includes(pn))) return false;
  const ip = a(qIpAny.value);
  if (
    ip &&
    !`${row.srcLine} ${row.dstLine} ${row.hitSrcIps}`.toLowerCase().includes(ip)
  ) {
    return false;
  }
  const si = a(qSrcIp.value);
  if (si && !row.srcLine.toLowerCase().includes(si)) return false;
  const di = a(qDstIp.value);
  if (di && !row.dstLine.toLowerCase().includes(di)) return false;
  const pt = a(qPort.value);
  if (pt && !row.service.toLowerCase().includes(pt)) return false;
  const ur = a(qUserRole.value);
  if (ur && !`${row.policyName} ${row.hitSrcIps}`.toLowerCase().includes(ur)) return false;
  const dn = a(qDeviceName.value);
  if (dn && !row.deviceName.toLowerCase().includes(dn)) return false;
  const dip = a(qDeviceIp.value);
  if (dip && !row.deviceIp.toLowerCase().includes(dip)) return false;
  return true;
}

function matchKeyword(row: PolicyHitAnalysisRow): boolean {
  const kw = listKeyword.value.trim().toLowerCase();
  if (!kw) return true;
  const blob = [
    row.deviceName,
    row.deviceIp,
    row.policyName,
    row.policyId,
    row.srcLine,
    row.dstLine,
    row.service,
    String(row.hitCount),
    String(row.theoreticalMax),
    row.hitSrcIps,
  ]
    .join(' ')
    .toLowerCase();
  return blob.includes(kw);
}

const filteredRows = computed(() => {
  const qd = queryDay.value;
  const th = hitThresholds.value;
  return baseRows.value.filter((r) => {
    if (!rowMatchesHitStat(r, statFilter.value, qd, th)) return false;
    if (!matchQuery(r)) return false;
    if (!matchKeyword(r)) return false;
    return true;
  });
});

const currentPage = ref(1);

watch([filteredRows, statFilter, dateRange, selectedDeviceId], () => {
  currentPage.value = 1;
});

type PagedRow = (PolicyHitAnalysisRow & { __empty: false }) | { __empty: true };

const pagedRows = computed((): PagedRow[] => {
  const list = filteredRows.value;
  const start = (currentPage.value - 1) * PAGE_SIZE;
  const slice = list.slice(start, start + PAGE_SIZE);
  const out: PagedRow[] = slice.map((r) => ({ ...r, __empty: false as const }));
  while (out.length < PAGE_SIZE) {
    out.push({ __empty: true });
  }
  return out;
});

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function formatDateTime(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatHitRate(row: PolicyHitAnalysisRow) {
  return `${hitRatePercent(row).toFixed(2)}%（${row.hitCount}/${row.theoreticalMax}）`;
}

function indexMethod(index: number) {
  return (currentPage.value - 1) * PAGE_SIZE + index + 1;
}

const policyTableContainerRef = ref<HTMLElement | null>(null);
const tableMaxHeight = ref<number | string>(400);
let tableResizeObserver: ResizeObserver | null = null;

onMounted(() => {
  loadSettings();
  void nextTick(() => {
    if (!policyTableContainerRef.value) return;
    tableResizeObserver = new ResizeObserver((entries) => {
      const ent = entries[0];
      if (ent?.contentRect?.height) tableMaxHeight.value = Math.floor(ent.contentRect.height);
    });
    tableResizeObserver.observe(policyTableContainerRef.value);
  });
});

onUnmounted(() => {
  tableResizeObserver?.disconnect();
  tableResizeObserver = null;
});

const selectedRows = ref<PolicyHitAnalysisRow[]>([]);

function onSelectionChange(rows: PolicyHitAnalysisRow[]) {
  selectedRows.value = rows.filter((r) => !(r as { __empty?: boolean }).__empty);
}

function rowClassName({ row }: { row: PolicyHitAnalysisRow & { __empty?: boolean } }) {
  return row && (row as { __empty?: boolean }).__empty ? 'is-empty-row' : '';
}

function selectableRow(row: PolicyHitAnalysisRow & { __empty?: boolean }) {
  return !(row as { __empty?: boolean }).__empty;
}

function clearQuery() {
  qPolicyNameId.value = '';
  qIpAny.value = '';
  qSrcIp.value = '';
  qDstIp.value = '';
  qPort.value = '';
  qUserRole.value = '';
  qDeviceName.value = '';
  qDeviceIp.value = '';
}

function applyQuery() {
  currentPage.value = 1;
}

function onRefresh() {
  listKeyword.value = '';
  currentPage.value = 1;
  ElMessage.success('已刷新（Mock）');
}

function onExport() {
  ElMessage.success('导出任务已提交（Mock）');
}

function onRecover() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先勾选策略');
    return;
  }
  ElMessage.success(`策略回收已提交（Mock），共 ${selectedRows.value.length} 条`);
}

function onConverge() {
  ElMessage.info('策略收敛（Mock）');
}

function onMorePlaceholder(cmd: string) {
  ElMessage.info(`${cmd}（Mock）`);
}
</script>

<template>
  <PageContent class="policy-open__content policy-hit-analysis__page-content">
    <DeviceTreeLayoutShell
      class="policy-hit-analysis__layout-root"
      storage-key="policy-hit-analysis.device-tree-shell"
      :tree-width="260"
    >
      <template #tree>
        <DeviceTreeSingle v-model:selected-id="selectedDeviceId" title="防火墙设备" />
      </template>
      <div class="policy-open__scroll-body policy-hit-analysis__main">
        <div class="policy-open__top-bar">
          <div class="policy-open__stat-tags-wrap">
            <span class="policy-open__stat-tags-label">命中统计</span>
            <ElTooltip placement="top" :show-after="200">
              <template #content>
                <div class="policy-hit-analysis__tooltip-pre">{{ hitStatTooltip }}</div>
              </template>
              <span class="policy-hit-analysis__inline-icon" role="button" tabindex="0">
                <ElIcon :size="16"><QuestionFilled /></ElIcon>
              </span>
            </ElTooltip>
            <span
              class="policy-hit-analysis__inline-icon policy-hit-analysis__inline-icon--btn"
              role="button"
              tabindex="0"
              title="设置"
              @click="settingsVisible = true"
            >
              <ElIcon :size="16"><Setting /></ElIcon>
            </span>
            <div class="policy-open__stat-tags">
              <ElTag
                class="policy-open__stat-tag"
                :effect="statFilter === 'total' ? 'dark' : 'plain'"
                type="success"
                @click="statFilter = 'total'"
              >
                策略总数 {{ statCounts.total }}
              </ElTag>
              <ElTag
                class="policy-open__stat-tag"
                :effect="statFilter === 'noHit7' ? 'dark' : 'plain'"
                type="warning"
                @click="statFilter = 'noHit7'"
              >
                超7天无命中 {{ statCounts.noHit7 }}
              </ElTag>
              <ElTag
                class="policy-open__stat-tag"
                :effect="statFilter === 'noHit30' ? 'dark' : 'plain'"
                type="warning"
                @click="statFilter = 'noHit30'"
              >
                超30天无命中 {{ statCounts.noHit30 }}
              </ElTag>
              <ElTag
                class="policy-open__stat-tag"
                :effect="statFilter === 'noHitHalfYear' ? 'dark' : 'plain'"
                type="info"
                @click="statFilter = 'noHitHalfYear'"
              >
                超半年未命中 {{ statCounts.noHitHalfYear }}
              </ElTag>
              <ElTag
                class="policy-open__stat-tag"
                :effect="statFilter === 'lowHit' ? 'dark' : 'plain'"
                type="info"
                @click="statFilter = 'lowHit'"
              >
                低命中 {{ statCounts.lowHit }}
              </ElTag>
              <ElTag
                class="policy-open__stat-tag"
                :effect="statFilter === 'highHit' ? 'dark' : 'plain'"
                type="success"
                @click="statFilter = 'highHit'"
              >
                高命中 {{ statCounts.highHit }}
              </ElTag>
            </div>
          </div>
          <div class="policy-open__top-bar-time">
            <TimeFilterBar v-model="dateRange" :show-icon="false" :picker-width="267" />
          </div>
        </div>

        <div class="policy-open__filters" @submit.prevent="applyQuery">
          <ElInput
            v-model="qPolicyNameId"
            clearable
            class="policy-open__filter-input"
            placeholder="名称/ID"
          />
          <ElInput v-model="qIpAny" clearable class="policy-open__filter-input" placeholder="IP" />
          <ElInput v-model="qSrcIp" clearable class="policy-open__filter-input" placeholder="源IP" />
          <ElInput v-model="qDstIp" clearable class="policy-open__filter-input" placeholder="目的IP" />
          <ElPopover
            v-model:visible="moreFilterVisible"
            placement="bottom-start"
            :width="360"
            trigger="click"
          >
            <template #reference>
              <ElButton class="policy-open__filter-icon" :icon="Filter" circle title="更多查询条件" />
            </template>
            <div class="policy-open__more-pop policy-hit-analysis__more-pop">
              <div class="policy-open__more-row">
                <span class="policy-open__more-label">端口</span>
                <ElInput v-model="qPort" clearable placeholder="端口" />
              </div>
              <div class="policy-open__more-row">
                <span class="policy-open__more-label">用户/角色</span>
                <ElInput v-model="qUserRole" clearable placeholder="用户/角色" />
              </div>
              <div class="policy-open__more-row">
                <span class="policy-open__more-label">设备名称</span>
                <ElInput v-model="qDeviceName" clearable placeholder="设备名称" />
              </div>
              <div class="policy-open__more-row">
                <span class="policy-open__more-label">设备 IP</span>
                <ElInput v-model="qDeviceIp" clearable placeholder="设备 IP" />
              </div>
            </div>
          </ElPopover>
          <ElButton type="primary" class="policy-open__btn-primary" @click="applyQuery">查询</ElButton>
          <ElButton class="policy-open__btn-reset" @click="clearQuery">重置</ElButton>
        </div>

        <div class="table-toolbar policy-open__table-toolbar policy-hit-analysis__toolbar">
          <div class="policy-open__toolbar-btns">
            <ElButton type="primary" class="policy-open__btn-primary" :icon="Download" @click="onExport">
              导出
            </ElButton>
            <ElButton type="primary" class="policy-open__btn-primary" @click="onRecover">
              策略回收
            </ElButton>
            <ElButton type="primary" class="policy-open__btn-primary" @click="onConverge">
              策略收敛
            </ElButton>
            <ElDropdown trigger="click" @command="onMorePlaceholder">
              <ElButton type="primary" class="policy-open__btn-primary">
                更多
                <ElIcon class="policy-hit-analysis__drop-icon"><ArrowDown /></ElIcon>
              </ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="批量标签">批量标签</ElDropdownItem>
                  <ElDropdownItem command="加入白名单">加入白名单</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </div>
          <div class="policy-hit-analysis__toolbar-mid">
            <span class="policy-hit-analysis__total-text">共 {{ filteredRows.length }} 条策略</span>
            <ElInput
              v-model="listKeyword"
              clearable
              class="policy-hit-analysis__keyword"
              placeholder="关键字"
            />
          </div>
          <div class="table-toolbar__right policy-hit-analysis__toolbar-right">
            <ElButton :icon="RefreshRight" circle title="刷新" @click="onRefresh" />
            <TableColumnSettingPopover :api="hitColumnSettings" />
          </div>
        </div>

        <div ref="policyTableContainerRef" class="policy-table-container">
          <ElTable
            :data="pagedRows"
            :max-height="tableMaxHeight"
            border
            stripe
            class="policy-hit-analysis__table"
            :row-class-name="rowClassName"
            @selection-change="onSelectionChange"
          >
            <ElTableColumn type="selection" width="44" fixed="left" align="center" :selectable="selectableRow" />
            <ElTableColumn label="序号" type="index" width="56" fixed="left" :index="indexMethod" />
            <template v-for="col in hitColumnSettings.sortedColumnDefsForRender" :key="col.key">
              <ElTableColumn
                v-if="col.key === 'device'"
                :label="col.label"
                min-width="130"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <template v-if="!(row as { __empty?: boolean }).__empty">
                    <div class="policy-hit-analysis__cell policy-hit-analysis__cell--12">
                      <div
                        v-if="hitColumnSettings.isFieldVisible('device', 'deviceName')"
                        class="cell-line cell-ellipsis"
                      >
                        {{ (row as PolicyHitAnalysisRow).deviceName }}
                      </div>
                      <div
                        v-if="hitColumnSettings.isFieldVisible('device', 'deviceIp')"
                        class="cell-line cell-ellipsis"
                      >
                        {{ (row as PolicyHitAnalysisRow).deviceIp }}
                      </div>
                    </div>
                  </template>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-else-if="col.key === 'basic'"
                :label="col.label"
                min-width="140"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <template v-if="!(row as { __empty?: boolean }).__empty">
                    <div class="policy-hit-analysis__cell policy-hit-analysis__cell--12">
                      <div
                        v-if="hitColumnSettings.isFieldVisible('basic', 'policyName')"
                        class="cell-line cell-ellipsis"
                      >
                        {{ (row as PolicyHitAnalysisRow).policyName }}
                      </div>
                      <div
                        v-if="hitColumnSettings.isFieldVisible('basic', 'policyId')"
                        class="cell-line cell-ellipsis"
                      >
                        ID：{{ (row as PolicyHitAnalysisRow).policyId }}
                      </div>
                    </div>
                  </template>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-else-if="col.key === 'srcInfo'"
                :label="col.label"
                min-width="168"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <template v-if="!(row as { __empty?: boolean }).__empty">
                    <div class="policy-hit-analysis__cell policy-hit-analysis__cell--12">
                      <div
                        v-if="hitColumnSettings.isFieldVisible('srcInfo', 'line')"
                        class="cell-line cell-ellipsis"
                      >
                        {{ (row as PolicyHitAnalysisRow).srcLine }}
                      </div>
                      <div
                        v-if="hitColumnSettings.isFieldVisible('srcInfo', 'ratio')"
                        class="cell-line policy-hit-analysis__muted"
                      >
                        {{ (row as PolicyHitAnalysisRow).srcRatio.toFixed(2) }}%（{{
                          (row as PolicyHitAnalysisRow).srcRatioDetail
                        }}）
                      </div>
                    </div>
                  </template>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-else-if="col.key === 'dstInfo'"
                :label="col.label"
                min-width="168"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <template v-if="!(row as { __empty?: boolean }).__empty">
                    <div class="policy-hit-analysis__cell policy-hit-analysis__cell--12">
                      <div
                        v-if="hitColumnSettings.isFieldVisible('dstInfo', 'line')"
                        class="cell-line cell-ellipsis"
                      >
                        {{ (row as PolicyHitAnalysisRow).dstLine }}
                      </div>
                      <div
                        v-if="hitColumnSettings.isFieldVisible('dstInfo', 'ratio')"
                        class="cell-line policy-hit-analysis__muted"
                      >
                        {{ (row as PolicyHitAnalysisRow).dstRatio.toFixed(2) }}%（{{
                          (row as PolicyHitAnalysisRow).dstRatioDetail
                        }}）
                      </div>
                    </div>
                  </template>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-else-if="col.key === 'service'"
                :label="col.label"
                min-width="120"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <template v-if="!(row as { __empty?: boolean }).__empty">
                    <div class="policy-hit-analysis__cell policy-hit-analysis__cell--12">
                      <div
                        v-if="hitColumnSettings.isFieldVisible('service', 'svc')"
                        class="cell-line cell-ellipsis"
                      >
                        {{ (row as PolicyHitAnalysisRow).service }}
                      </div>
                      <div
                        v-if="hitColumnSettings.isFieldVisible('service', 'ratio')"
                        class="cell-line policy-hit-analysis__muted"
                      >
                        {{ (row as PolicyHitAnalysisRow).serviceRatio.toFixed(2) }}%
                      </div>
                    </div>
                  </template>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-else-if="col.key === 'hitStats'"
                :label="col.label"
                min-width="200"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <template v-if="!(row as { __empty?: boolean }).__empty">
                    <div class="policy-hit-analysis__cell policy-hit-analysis__cell--12">
                      <div v-if="hitColumnSettings.isFieldVisible('hitStats', 'count')" class="cell-line cell-ellipsis">
                        命中：{{ (row as PolicyHitAnalysisRow).hitCount }}
                      </div>
                      <div v-if="hitColumnSettings.isFieldVisible('hitStats', 'last')" class="cell-line cell-ellipsis">
                        {{
                          (row as PolicyHitAnalysisRow).lastHitAt
                            ? formatDateTime((row as PolicyHitAnalysisRow).lastHitAt!)
                            : '无命中记录'
                        }}
                      </div>
                      <div v-if="hitColumnSettings.isFieldVisible('hitStats', 'rate')" class="cell-line cell-ellipsis">
                        {{ formatHitRate(row as PolicyHitAnalysisRow) }}
                      </div>
                    </div>
                  </template>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-else-if="col.key === 'hitSrcIps'"
                :label="col.label"
                min-width="160"
                :fixed="hitColumnSettings.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div
                    v-if="!(row as { __empty?: boolean }).__empty"
                    class="policy-hit-analysis__cell policy-hit-analysis__cell--12 cell-line cell-ellipsis"
                  >
                    {{ (row as PolicyHitAnalysisRow).hitSrcIps || '' }}
                  </div>
                </template>
              </ElTableColumn>
            </template>
          </ElTable>
        </div>

        <div class="table-pagination">
          <ElPagination
            v-model:current-page="currentPage"
            background
            layout="total, prev, pager, next"
            :total="filteredRows.length"
            :page-size="PAGE_SIZE"
          />
        </div>
      </div>
    </DeviceTreeLayoutShell>

    <ElDialog v-model="settingsVisible" title="命中分析设置" width="520px" destroy-on-close>
      <ElForm label-width="132px" size="small" class="policy-hit-analysis__settings-form">
        <ElFormItem required>
          <template #label>
            <span>命中率范围</span>
          </template>
          <div class="policy-hit-analysis__slider-wrap">
            <ElSlider
              v-model="hitRateRange"
              range
              :min="0"
              :max="100"
              :step="1"
              :marks="rateMarks"
              :format-tooltip="(v: number) => `${v}%`"
            />
            <p class="policy-hit-analysis__settings-hint">
              拖动两个断点划分低 / 中 / 高命中区间；低命中 &lt; 左断点，高命中 &gt; 右断点。
            </p>
          </div>
        </ElFormItem>
        <ElFormItem required>
          <template #label>
            <span class="policy-hit-analysis__label-with-tip">
              命中统计周期
              <ElTooltip
                content="以当前查询日为截止，向前累计的自然日天数，用于展示与说明（列表过滤仍以时间范围为准）。"
                placement="top"
                :show-after="200"
              >
                <ElIcon class="policy-hit-analysis__tip-ico"><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElInputNumber v-model="statPeriodDays" :min="1" :max="365" controls-position="right" />
          <span class="policy-hit-analysis__unit-suffix">天</span>
        </ElFormItem>
        <ElFormItem label="命中率更新频率" required>
          <ElSelect v-model="refreshInterval" style="width: 100%">
            <ElOption v-for="o in refreshOptions" :key="o.value" :label="o.label" :value="o.value" />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="settingsVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveSettings">保存</ElButton>
      </template>
    </ElDialog>
  </PageContent>
</template>

<style scoped>
.policy-page {
  display: flex;
  flex-direction: column;
  gap: 0;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.policy-hit-analysis__page-content :deep(.page-content) {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden !important;
}

.policy-hit-analysis__layout-root {
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 12px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  height: 100%;
}

.policy-hit-analysis__tree-wrap {
  flex-shrink: 0;
  align-self: stretch;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.policy-hit-analysis__tree-wrap :deep(.security-policy-device-tree) {
  flex: 1;
  min-height: 0;
  height: 100%;
}

.policy-hit-analysis__main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.policy-open__scroll-body {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: hidden;
}

.policy-open__top-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
}

.policy-open__top-bar-time {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  margin-left: auto;
}

.policy-open__top-bar-time :deep(.time-filter-bar) {
  padding-bottom: 0;
  border-bottom: none;
}

.policy-open__stat-tags-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  flex: 1 1 240px;
  min-width: 0;
}

.policy-open__stat-tags-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.policy-hit-analysis__inline-icon {
  display: inline-flex;
  align-items: center;
  color: var(--el-text-color-secondary);
  cursor: help;
}

.policy-hit-analysis__inline-icon--btn {
  cursor: pointer;
}

.policy-hit-analysis__inline-icon--btn:hover {
  color: var(--el-color-primary);
}

.policy-open__stat-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.policy-open__stat-tag {
  cursor: pointer;
  user-select: none;
}

.policy-open__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 12px 14px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border-radius: 8px;
  flex-shrink: 0;
}

.policy-open__filter-input {
  width: 160px;
}

.policy-open__more-pop {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.policy-open__more-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.policy-open__more-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.policy-hit-analysis__more-pop {
  max-height: 360px;
  overflow-y: auto;
}

.policy-open__btn-primary {
  --el-button-bg-color: var(--el-color-primary);
  --el-button-border-color: var(--el-color-primary);
}

.policy-open__btn-reset {
  background: var(--el-bg-color);
  border-color: var(--el-border-color);
  color: var(--el-text-color-primary);
}

.policy-open__table-toolbar {
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.policy-open__toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  flex-shrink: 0;
}

.policy-hit-analysis__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.policy-hit-analysis__toolbar-mid {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  flex: 1 1 200px;
  min-width: 0;
  justify-content: center;
}

.policy-hit-analysis__total-text {
  font-size: 13px;
  color: var(--el-text-color-regular);
  white-space: nowrap;
}

.policy-hit-analysis__keyword {
  width: 200px;
  max-width: 100%;
}

.policy-hit-analysis__toolbar-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.policy-hit-analysis__drop-icon {
  margin-left: 4px;
}

.policy-hit-analysis__table :deep(.el-table__cell) {
  font-size: 12px;
}

.policy-hit-analysis__cell--12 {
  font-size: 12px;
}

.policy-hit-analysis__muted {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.policy-hit-analysis__page-content :deep(.policy-table-container .is-empty-row td) {
  border-color: var(--el-border-color-lighter);
}

.cell-line {
  line-height: 1.35;
}

.cell-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.policy-hit-analysis__settings-form {
  padding-right: 8px;
}

.policy-hit-analysis__slider-wrap {
  width: 100%;
  padding: 8px 0 4px;
}

.policy-hit-analysis__settings-hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.45;
}

.policy-hit-analysis__label-with-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.policy-hit-analysis__tip-ico {
  cursor: help;
  color: var(--el-text-color-secondary);
}

.policy-hit-analysis__unit-suffix {
  margin-left: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.policy-hit-analysis__tooltip-pre {
  white-space: pre-line;
  max-width: 280px;
  line-height: 1.45;
  font-size: 12px;
}
</style>
