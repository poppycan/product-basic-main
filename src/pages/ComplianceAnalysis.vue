<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ElButton,
  ElDatePicker,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElIcon,
  ElInput,
  ElMessage,
  ElPagination,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElOption,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElUpload,
} from 'element-plus';
import {
  InfoFilled,
  View,
  VideoPlay,
  Download,
  Refresh,
  Search,
  DArrowLeft,
  DArrowRight,
  WarningFilled,
  Edit,
  Document,
  UploadFilled,
  Folder,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import SecurityPolicyDeviceTree from '@/components/SecurityPolicyDeviceTree.vue';
import PageDocDialog from '@/components/PageDocDialog.vue';
import ComplianceReportDialog from '@/components/ComplianceReportDialog.vue';
import { mockDeviceTree } from '@/api/mock/security-policy';
import {
  computeComplianceStats,
  mockComplianceAnalysisLogs,
  mockComplianceDevices,
  mockComplianceRiskChecks,
  mockConfigUpdateTimes,
  mockDeviceGroups,
  mockHighRiskPorts,
  mockIgnoreRules,
  mockMatrixRules,
} from '@/api/mock/compliance-analysis';
import type {
  ComplianceAnalysisLog,
  ComplianceDeviceRow,
  ComplianceStatus,
} from '@/types/compliance-analysis';

const router = useRouter();

/* 设备树多选 */
const selectedDeviceIds = ref<string[]>([]);

/* 查询条件 */
const query = ref({
  ip: '',
  collectTimeRange: null as [Date, Date] | null,
  analyzeTimeRange: null as [Date, Date] | null,
  fetchMode: '',
});

/* 统计标签状态过滤（独立于查询栏） */
const statusFilter = ref<'' | ComplianceStatus>('');

const FETCH_MODE_OPTIONS = [
  { value: 'config-import', label: '配置导入' },
  { value: 'ssh', label: 'SSH 直连' },
  { value: 'api', label: 'API 获取' },
  { value: 'agent', label: 'Agent 转发' },
  { value: 'local', label: '本地' },
  { value: 'telnet', label: 'Telnet' },
];

/* 获取方式标签短文案（标签内展示，与相对时间长度一致） */
const FETCH_TAG_LABEL: Record<string, string> = {
  'config-import': '配置导入',
  ssh: 'SSH',
  api: 'API',
  agent: 'Agent',
  local: '本地',
  telnet: 'Telnet',
};

function fetchTagLabel(row: ComplianceDeviceRow): string {
  return FETCH_TAG_LABEL[row.fetchMode ?? ''] ?? row.fetchModeLabel ?? '-';
}

const STATUS_META: Record<
  ComplianceStatus,
  { label: string; type: 'success' | 'danger' | 'info' | 'warning' }
> = {
  compliant: { label: '合规', type: 'success' },
  violation: { label: '违规', type: 'danger' },
  unanalyzed: { label: '未分析', type: 'info' },
  abnormal: { label: '分析异常', type: 'warning' },
};

function statusMeta(status: ComplianceStatus) {
  return STATUS_META[status] ?? { label: '-', type: 'info' as const };
}

/* 过滤后的设备行 */
const filteredRows = computed<ComplianceDeviceRow[]>(() => {
  let rows = mockComplianceDevices;
  if (selectedDeviceIds.value.length > 0) {
    rows = rows.filter((r) => selectedDeviceIds.value.includes(r.deviceId));
  }
  if (query.value.ip.trim()) {
    rows = rows.filter((r) => r.ip.includes(query.value.ip.trim()));
  }
  if (query.value.fetchMode) {
    rows = rows.filter((r) => r.fetchMode === query.value.fetchMode);
  }
  if (statusFilter.value) {
    rows = rows.filter((r) => r.status === statusFilter.value);
  }
  return rows;
});

const stats = computed(() => computeComplianceStats(filteredRows.value));

/* 检查配置入口（含数量与更新时间） */
const quickConfigs = computed(() => [
  {
    key: 'matrix',
    label: '矩阵配置',
    count: mockMatrixRules.length,
    route: '/compliance-analysis/matrix',
  },
  {
    key: 'intranet',
    label: '内网高危端口',
    count: mockHighRiskPorts.filter((p) => p.location === 'intranet' && p.enabled).length,
    route: '/compliance-analysis/high-risk-port?tab=intranet',
  },
  {
    key: 'internet',
    label: '互联网高危端口',
    count: mockHighRiskPorts.filter((p) => p.location === 'internet' && p.enabled).length,
    route: '/compliance-analysis/high-risk-port?tab=internet',
  },
  {
    key: 'risk',
    label: '风险策略检查',
    count: mockComplianceRiskChecks.filter((r) => r.enabled).length,
    route: '/compliance-analysis/risk-check',
  },
  {
    key: 'ignore',
    label: '违规忽略管理',
    count: mockIgnoreRules.length,
    route: '/compliance-analysis/ignore',
  },
]);

/* 最近配置更新时间：5 项里离当前时间最近的 */
const latestConfigUpdateTime = computed(() => {
  const times = Object.values(mockConfigUpdateTimes);
  if (!times.length) return '';
  return [...times].sort().reverse()[0] ?? '';
});

/* 分页 */
const currentPage = ref(1);
const pageSize = ref(10);
const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

function applyQuery() {
  currentPage.value = 1;
}
function resetQuery() {
  query.value = { ip: '', collectTimeRange: null, analyzeTimeRange: null, fetchMode: '' };
  currentPage.value = 1;
}
function goQuickConfig(route: string) {
  void router.push(route);
}

/* 相对时间 */
function relativeTime(dateStr?: string): string {
  if (!dateStr) return '-';
  const t = new Date(dateStr.replace(' ', 'T')).getTime();
  if (Number.isNaN(t)) return '-';
  const diff = Date.now() - t;
  if (diff < 0) return '刚刚';
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return '刚刚';
  if (hours < 1) return `${minutes} 分钟前`;
  if (days < 1) return `${hours} 小时 ${minutes % 60} 分钟前`;
  return `${days} 天 ${hours % 24} 小时前`;
}

/* 分析日志时间：当天显示时分秒，跨天显示月日时分 */
function logTimeText(time: string): string {
  const date = new Date(time.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return time;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  if (sameDay) return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/* 日志勾/叉：存在违规类数量则叉，否则勾 */
function logFailed(log: ComplianceAnalysisLog): boolean {
  const c = log.counts;
  if (!c) return log.status === 'failed';
  return c.violation > 0 || c.highRiskPort > 0 || c.risk > 0;
}

function logState(log: ComplianceAnalysisLog): 'compliant' | 'violation' | 'failed' {
  if (log.status === 'failed') return 'failed';
  return logFailed(log) ? 'violation' : 'compliant';
}

const LOG_STATE_TEXT: Record<'compliant' | 'violation' | 'failed', string> = {
  compliant: '合规',
  violation: '违规',
  failed: '失败',
};

const COUNT_LABELS: {
  key: keyof NonNullable<ComplianceAnalysisLog['counts']>;
  label: string;
  color: string;
}[] = [
  { key: 'compliant', label: '合规', color: 'var(--el-color-success)' },
  { key: 'violation', label: '违规', color: '#FA3F3F' },
  { key: 'highRiskPort', label: '高危端口', color: '#FA3F3F' },
  { key: 'noMatrix', label: '未配置矩阵', color: '#FF8B37' },
  { key: 'ignored', label: '忽略', color: 'var(--el-text-color-secondary)' },
  { key: 'risk', label: '风险', color: '#FA3F3F' },
];

/* 违规对比 */
function violationTrend(row: ComplianceDeviceRow): number {
  return row.violationCount - row.prevViolationCount;
}
function trendText(trend: number): string {
  if (trend > 0) return `+${trend}`;
  if (trend < 0) return `-${Math.abs(trend)}`;
  return '0';
}
function trendClass(trend: number): string {
  if (trend > 0) return 'ca-trend--up';
  if (trend < 0) return 'ca-trend--down';
  return '';
}

/* 右侧分析日志面板 */
const logPanelCollapsed = ref(false);
const filteredLogs = computed<ComplianceAnalysisLog[]>(() => {
  if (selectedDeviceIds.value.length === 0) return mockComplianceAnalysisLogs;
  return mockComplianceAnalysisLogs.filter((l) => selectedDeviceIds.value.includes(l.deviceId));
});

function viewLogReport(log: ComplianceAnalysisLog) {
  const device = mockComplianceDevices.find((d) => d.deviceId === log.deviceId);
  openReport({
    deviceId: log.deviceId,
    deviceName: log.deviceName,
    deviceIp: device?.ip,
    model: device?.model,
  });
}
function downloadLogReport(log: ComplianceAnalysisLog) {
  ElMessage.info(`下载报告 - ${log.deviceName}（占位）`);
}
function goAllLogs() {
  void router.push('/compliance-analysis/logs');
}

/* 报告弹窗 */
const reportVisible = ref(false);
const reportDevice = ref<{
  deviceId?: string;
  deviceName: string;
  deviceIp?: string;
  model?: string;
}>({ deviceName: '' });

function openReport(device: {
  deviceId?: string;
  deviceName: string;
  deviceIp?: string;
  model?: string;
}) {
  reportDevice.value = device;
  reportVisible.value = true;
}
function viewDeviceReport(row: ComplianceDeviceRow) {
  openReport({
    deviceId: row.deviceId,
    deviceName: row.deviceName,
    deviceIp: row.ip,
    model: row.model,
  });
}

/* 导出 */
function exportSelected() {
  ElMessage.info('导出选中（占位）');
}
function exportAll() {
  ElMessage.info('导出所有（占位）');
}
function exportCurrentPage() {
  ElMessage.info('导出当前页（占位）');
}

/* 移动至组 */
const moveVisible = ref(false);
const moveGroupId = ref('');
function openMove() {
  if (!selectedDeviceIds.value.length) {
    ElMessage.warning('请选择需要移动的目标设备！');
    return;
  }
  moveGroupId.value = '';
  moveVisible.value = true;
}
function confirmMove() {
  if (!moveGroupId.value) {
    ElMessage.warning('请选择目标设备组');
    return;
  }
  const group = mockDeviceGroups.find((g) => g.id === moveGroupId.value);
  mockComplianceDevices.forEach((d) => {
    if (selectedDeviceIds.value.includes(d.deviceId)) d.groupName = group?.name ?? d.groupName;
  });
  moveVisible.value = false;
  ElMessage.success('移动成功');
}

/* 更新配置弹窗（同安全策略设备树） */
const updateConfigVisible = ref(false);
const updateConfigDevice = ref<ComplianceDeviceRow | null>(null);
const updateConfigMode = ref<'direct' | 'import'>('direct');
function openUpdateConfig(row: ComplianceDeviceRow) {
  updateConfigDevice.value = row;
  updateConfigMode.value = row.fetchMode === 'config-import' ? 'import' : 'direct';
  updateConfigVisible.value = true;
}
function submitUpdateConfig() {
  updateConfigVisible.value = false;
  ElMessage.success('配置更新已提交（占位）');
}

/* 设备编辑弹窗 */
const editDeviceVisible = ref(false);
const editDeviceRow = ref<ComplianceDeviceRow | null>(null);
function openEditDevice(row: ComplianceDeviceRow) {
  editDeviceRow.value = row;
  editDeviceVisible.value = true;
}

/* 分析弹窗 */
const analyzeVisible = ref(false);
const analyzeLoading = ref(false);
const analyzeForm = reactive<{
  deviceIds: string[];
  config: 'current' | 'refetch' | 'upload';
  remark: string;
  checks: { matrix: boolean; port: boolean; risk: boolean; ignore: boolean };
}>({
  deviceIds: [],
  config: 'current',
  remark: '',
  checks: { matrix: true, port: true, risk: true, ignore: true },
});

const deviceOptions = computed(() =>
  mockComplianceDevices.map((d) => ({ value: d.deviceId, label: `${d.deviceName}（${d.ip}）` })),
);

function openAnalyze() {
  openAnalyzeForDevices(selectedDeviceIds.value);
}

function openAnalyzeForDevices(deviceIds: string[]) {
  analyzeForm.deviceIds = [...deviceIds];
  analyzeForm.config = 'current';
  analyzeForm.remark = '';
  analyzeForm.checks = { matrix: true, port: true, risk: true, ignore: true };
  analyzeVisible.value = true;
}

function submitAnalyze() {
  if (!analyzeForm.deviceIds.length) {
    ElMessage.warning('请选择需要分析的设备');
    return;
  }
  if (analyzeForm.config === 'refetch') {
    const hasConfigImport = analyzeForm.deviceIds.some(
      (id) => mockComplianceDevices.find((d) => d.deviceId === id)?.fetchMode === 'config-import',
    );
    if (hasConfigImport) {
      ElMessage.warning('设备为配置上传模式无法直接获取新配置，请切换分析配置！');
      return;
    }
    analyzeLoading.value = true;
    setTimeout(() => {
      analyzeLoading.value = false;
      analyzeVisible.value = false;
      ElMessage.success('更新配置并进行合规分析完成');
    }, 1200);
    return;
  }
  analyzeVisible.value = false;
  ElMessage.success('已发起合规分析');
}

const CHECK_ITEMS = [
  { key: 'matrix' as const, label: '合规矩阵' },
  { key: 'port' as const, label: '高危端口' },
  { key: 'risk' as const, label: '风险策略' },
  { key: 'ignore' as const, label: '违规忽略' },
];

/* 页面说明：顶部文档导航按钮（PRD 查看 / 研发任务清单） */
const pageDocTopActions = [
  {
    key: 'compliance-analysis-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/compliance-analysis-prd.md',
    subDialogTitle: 'PRD查看',
  },
  {
    key: 'compliance-analysis-dev-tasks',
    label: '研发任务清单',
    docUrl: '/docs/pages/compliance-analysis-dev-tasks.md',
    subDialogTitle: '研发任务清单',
  },
];
</script>

<template>
  <section class="compliance-analysis-page">
    <PageHeader title="合规分析" subtitle="基于防火墙配置的合规检查结果" variant="simple">
      <template #actions>
        <PageDocDialog
          doc-url="/docs/pages/compliance-analysis.md"
          business-short-name="合规分析"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
          :top-actions="pageDocTopActions"
        />
      </template>
    </PageHeader>

    <PageContent class="ca-page-content">
      <DeviceTreeLayoutShell
        class="ca-layout-root"
        storage-key="compliance-analysis.tree-shell"
        :tree-width="260"
      >
        <template #tree>
          <SecurityPolicyDeviceTree
            v-model:selected-ids="selectedDeviceIds"
            :groups="mockDeviceTree"
            :visible-types="['firewall']"
            title="设备"
          />
        </template>

        <div class="ca-body">
          <!-- 检查配置 -->
          <div class="ca-config-panel">
            <ElTooltip :content="`${latestConfigUpdateTime} 更新`" placement="top">
              <span class="ca-config-panel__title">检查配置</span>
            </ElTooltip>
            <div class="ca-config-panel__items">
              <button
                v-for="item in quickConfigs"
                :key="item.key"
                type="button"
                class="ca-config-item"
                :class="{ 'ca-config-item--warn': item.key === 'matrix' && item.count === 0 }"
                @click="goQuickConfig(item.route)"
              >
                <ElTooltip
                  v-if="item.key === 'matrix' && item.count === 0"
                  content="合规矩阵缺失，请点击前往配置矩阵访问规则"
                  placement="top"
                >
                  <ElIcon :size="13" class="ca-config-item__warn-icon"><WarningFilled /></ElIcon>
                </ElTooltip>
                <span>{{ item.label }}</span>
                <span class="ca-config-item__count">({{ item.count }})</span>
              </button>
            </div>
          </div>

          <div class="ca-body__main">
            <div class="ca-left">
              <!-- 统计标签 -->
              <div class="ca-stats">
                <button
                  type="button"
                  class="ca-stat"
                  :class="{ 'ca-stat--active': statusFilter === 'compliant' }"
                  @click="statusFilter = statusFilter === 'compliant' ? '' : 'compliant'"
                >
                  <span class="ca-stat__value ca-stat__value--success">{{ stats.compliant }}</span>
                  <span class="ca-stat__label">合规</span>
                </button>
                <button
                  type="button"
                  class="ca-stat"
                  :class="{ 'ca-stat--active': statusFilter === 'violation' }"
                  @click="statusFilter = statusFilter === 'violation' ? '' : 'violation'"
                >
                  <span class="ca-stat__value ca-stat__value--danger">{{ stats.violation }}</span>
                  <span class="ca-stat__label">违规</span>
                </button>
                <button
                  type="button"
                  class="ca-stat"
                  :class="{ 'ca-stat--active': statusFilter === 'unanalyzed' }"
                  @click="statusFilter = statusFilter === 'unanalyzed' ? '' : 'unanalyzed'"
                >
                  <span class="ca-stat__value ca-stat__value--info">{{ stats.unanalyzed }}</span>
                  <span class="ca-stat__label">未分析</span>
                </button>
                <button
                  type="button"
                  class="ca-stat"
                  :class="{ 'ca-stat--active': statusFilter === 'abnormal' }"
                  @click="statusFilter = statusFilter === 'abnormal' ? '' : 'abnormal'"
                >
                  <span class="ca-stat__value ca-stat__value--warning">{{ stats.abnormal }}</span>
                  <span class="ca-stat__label">分析异常</span>
                </button>
              </div>

              <!-- 查询栏 -->
              <div class="ca-query-panel">
                <ElInput v-model="query.ip" placeholder="设备IP" clearable style="width: 160px" />
                <ElDatePicker
                  v-model="query.collectTimeRange"
                  type="daterange"
                  range-separator="~"
                  start-placeholder="最后采集时间"
                  end-placeholder=""
                  style="width: 230px"
                  value-format="YYYY-MM-DD"
                />
                <ElDatePicker
                  v-model="query.analyzeTimeRange"
                  type="daterange"
                  range-separator="~"
                  start-placeholder="最近分析时间"
                  end-placeholder=""
                  style="width: 230px"
                  value-format="YYYY-MM-DD"
                />
                <ElSelect
                  v-model="query.fetchMode"
                  placeholder="获取方式"
                  clearable
                  style="width: 140px"
                >
                  <ElOption
                    v-for="m in FETCH_MODE_OPTIONS"
                    :key="m.value"
                    :label="m.label"
                    :value="m.value"
                  />
                </ElSelect>
                <ElTooltip content="查询" placement="top">
                  <ElButton type="primary" :icon="Search" @click="applyQuery" />
                </ElTooltip>
                <ElTooltip content="重置" placement="top">
                  <ElButton :icon="Refresh" @click="resetQuery" />
                </ElTooltip>
              </div>

              <!-- 工具栏 -->
              <div class="ca-toolbar">
                <ElTooltip content="导出" placement="top">
                  <ElDropdown trigger="click">
                    <ElButton type="primary" :icon="Download" />
                    <template #dropdown>
                      <ElDropdownMenu>
                        <ElDropdownItem @click="exportSelected">选中</ElDropdownItem>
                        <ElDropdownItem @click="exportAll">所有</ElDropdownItem>
                        <ElDropdownItem @click="exportCurrentPage">当前页</ElDropdownItem>
                      </ElDropdownMenu>
                    </template>
                  </ElDropdown>
                </ElTooltip>
                <ElTooltip content="移动至组" placement="top">
                  <ElButton type="primary" :icon="Folder" @click="openMove" />
                </ElTooltip>
                <ElTooltip content="分析" placement="top">
                  <ElButton type="primary" :icon="VideoPlay" @click="openAnalyze" />
                </ElTooltip>
              </div>

              <!-- 表格 -->
              <div class="ca-table-area">
                <div class="policy-table-container">
                  <ElTable :data="pagedRows" border height="100%">
                    <ElTableColumn label="设备信息" min-width="180">
                      <template #default="{ row }">
                        <div class="ca-device-cell">
                          <div class="ca-device-row1">
                            <ElTooltip content="编辑设备" placement="top">
                              <ElButton
                                link
                                type="primary"
                                size="small"
                                @click="openEditDevice(row)"
                              >
                                <ElIcon :size="13"><Edit /></ElIcon>
                              </ElButton>
                            </ElTooltip>
                            <span class="ca-device-name">{{ row.deviceName }}</span>
                          </div>
                          <div class="ca-device-row2">
                            <span class="ca-device-ip">{{ row.ip }}</span>
                          </div>
                        </div>
                      </template>
                    </ElTableColumn>
                    <ElTableColumn label="配置变更信息" width="180">
                      <template #default="{ row }">
                        <div class="ca-fetch-cell">
                          <ElTag
                            size="small"
                            class="ca-fetch-tag"
                            :class="
                              row.fetchMode === 'config-import'
                                ? 'ca-fetch-tag--import'
                                : 'ca-fetch-tag--other'
                            "
                            @click="openUpdateConfig(row)"
                          >
                            <span>{{ fetchTagLabel(row) }}</span>
                            <ElIcon :size="12" class="ca-fetch-refresh"><Refresh /></ElIcon>
                          </ElTag>
                          <div class="ca-fetch-time">
                            {{ (row.lastCollectTime || '-').slice(0, 16) }}
                          </div>
                        </div>
                      </template>
                    </ElTableColumn>
                    <ElTableColumn label="最后分析时间" width="190">
                      <template #default="{ row }">
                        <div class="ca-time-cell">
                          <div class="ca-time-row1">
                            {{ (row.analyzeTime || '-').slice(0, 16) }}
                          </div>
                          <div class="ca-time-row2">
                            <ElTooltip content="分析" placement="top">
                              <ElButton
                                link
                                type="primary"
                                size="small"
                                @click="openAnalyzeForDevices([row.deviceId])"
                              >
                                <ElIcon :size="13"><Refresh /></ElIcon>
                              </ElButton>
                            </ElTooltip>
                            <span class="ca-time-relative">{{
                              relativeTime(row.analyzeTime)
                            }}</span>
                          </div>
                        </div>
                      </template>
                    </ElTableColumn>
                    <ElTableColumn label="最后分析结果" width="220">
                      <template #default="{ row }">
                        <div v-if="row.status === 'unanalyzed'" class="ca-result-empty">-</div>
                        <div v-else class="ca-result-cell">
                          <div class="ca-result-row1">
                            <ElTag
                              :type="statusMeta(row.status).type"
                              size="small"
                              effect="light"
                              >{{ statusMeta(row.status).label }}</ElTag
                            >
                            <span class="ca-result-nums">
                              <span class="ca-result-violation">{{ row.violationCount }}</span>
                              <span class="ca-result-total">/ {{ row.policyTotal }}</span>
                            </span>
                            <ElTooltip content="查看报告" placement="top">
                              <ElButton
                                link
                                type="primary"
                                size="small"
                                @click="viewDeviceReport(row)"
                              >
                                <ElIcon :size="13"><View /></ElIcon>
                              </ElButton>
                            </ElTooltip>
                          </div>
                          <div class="ca-result-row2">
                            <span class="ca-level"
                              >高
                              <span class="ca-level--high">{{ row.resultCounts.high }}</span></span
                            >
                            <span class="ca-level"
                              >中
                              <span class="ca-level--medium">{{
                                row.resultCounts.medium
                              }}</span></span
                            >
                            <span class="ca-level"
                              >低
                              <span class="ca-level--low">{{ row.resultCounts.low }}</span></span
                            >
                          </div>
                        </div>
                      </template>
                    </ElTableColumn>
                    <ElTableColumn label="违规策略对比" width="160">
                      <template #default="{ row }">
                        <div class="ca-trend-cell">
                          <div class="ca-trend-row1">
                            最新
                            <span :class="trendClass(violationTrend(row))">{{
                              trendText(violationTrend(row))
                            }}</span>
                          </div>
                          <div class="ca-trend-row2">上期 {{ row.prevViolationCount }}</div>
                        </div>
                      </template>
                    </ElTableColumn>
                  </ElTable>
                </div>

                <div class="table-pagination">
                  <ElPagination
                    v-model:current-page="currentPage"
                    v-model:page-size="pageSize"
                    background
                    layout="total, prev, pager, next, sizes"
                    :page-sizes="[10, 20, 50]"
                    :total="filteredRows.length"
                  />
                </div>
              </div>
            </div>

            <!-- 右侧分析日志（可收起/展开） -->
            <div class="ca-log-panel" :class="{ 'ca-log-panel--collapsed': logPanelCollapsed }">
              <template v-if="logPanelCollapsed">
                <div class="ca-log-toggle" @click="logPanelCollapsed = false">
                  <span class="ca-log-toggle__btn" title="展开分析日志">
                    <ElIcon :size="16"><DArrowLeft /></ElIcon>
                  </span>
                  <ElTooltip content="全部分析日志" placement="top">
                    <ElButton link type="primary" size="small" @click.stop="goAllLogs">
                      <ElIcon :size="14"><Document /></ElIcon>
                    </ElButton>
                  </ElTooltip>
                  <span class="ca-log-toggle__label">日志</span>
                </div>
              </template>
              <template v-else>
                <div class="ca-log-header">
                  <div class="ca-log-header__left">
                    <ElTooltip content="全部分析日志" placement="top">
                      <ElButton link type="primary" size="small" @click="goAllLogs">
                        <ElIcon :size="14"><Document /></ElIcon>
                      </ElButton>
                    </ElTooltip>
                    <span class="ca-log-title">分析日志</span>
                  </div>
                  <span class="ca-log-collapse" title="收起" @click="logPanelCollapsed = true">
                    <ElIcon :size="16"><DArrowRight /></ElIcon>
                  </span>
                </div>
                <div class="ca-log-list">
                  <div
                    v-for="log in filteredLogs"
                    :key="log.id"
                    class="ca-log-item"
                    :class="`ca-log-item--${log.status === 'failed' ? 'failed' : 'success'}`"
                  >
                    <div class="ca-log-item__rail" aria-hidden="true">
                      <span class="ca-log-item__dot"></span>
                    </div>
                    <div class="ca-log-item__body">
                      <div class="ca-log-item__time">
                        <span class="ca-log-time">{{ logTimeText(log.time) }}</span>
                        <span class="ca-log-item__actions">
                          <template v-if="log.status === 'success'">
                            <ElTooltip content="查看报告" placement="top">
                              <ElButton
                                link
                                type="primary"
                                size="small"
                                @click="viewLogReport(log)"
                              >
                                <ElIcon :size="13"><View /></ElIcon>
                              </ElButton>
                            </ElTooltip>
                            <ElTooltip content="下载报告" placement="top">
                              <ElButton
                                link
                                type="primary"
                                size="small"
                                @click="downloadLogReport(log)"
                              >
                                <ElIcon :size="13"><Download /></ElIcon>
                              </ElButton>
                            </ElTooltip>
                          </template>
                          <template v-else>
                            <ElTooltip content="分析" placement="top">
                              <ElButton
                                link
                                type="primary"
                                size="small"
                                @click="openAnalyzeForDevices([log.deviceId])"
                              >
                                <ElIcon :size="13"><Refresh /></ElIcon>
                              </ElButton>
                            </ElTooltip>
                          </template>
                        </span>
                      </div>

                      <div class="ca-log-item__status">
                        <ElIcon
                          v-if="logState(log) === 'failed'"
                          :size="14"
                          style="color: var(--el-color-danger)"
                        >
                          <WarningFilled />
                        </ElIcon>
                        <ElTag
                          v-else
                          :type="logState(log) === 'compliant' ? 'success' : 'danger'"
                          size="small"
                          effect="light"
                        >
                          {{ LOG_STATE_TEXT[logState(log)] }}
                        </ElTag>
                        <span class="ca-log-device">{{ log.deviceName }}</span>
                      </div>

                      <div v-if="log.status === 'failed'" class="ca-log-fail">
                        失败原因：{{ log.failReason || '未知原因' }}
                      </div>
                      <div v-else class="ca-log-counts">
                        <div v-for="c in COUNT_LABELS" :key="c.key" class="ca-log-count">
                          <span class="ca-log-count__label">{{ c.label }}</span>
                          <span class="ca-log-count__value" :style="{ color: c.color }">{{
                            log.counts?.[c.key] ?? 0
                          }}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div v-if="!filteredLogs.length" class="ca-log-empty">暂无分析日志</div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </DeviceTreeLayoutShell>
    </PageContent>

    <!-- 移动至组弹窗 -->
    <ElDialog v-model="moveVisible" title="移动至组" width="480px" :close-on-click-modal="false">
      <div class="ca-move-list">
        <ElRadioGroup v-model="moveGroupId">
          <div v-for="g in mockDeviceGroups" :key="g.id" class="ca-move-item">
            <ElRadio :value="g.id">{{ g.name }}</ElRadio>
          </div>
        </ElRadioGroup>
      </div>
      <template #footer>
        <ElButton @click="moveVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmMove">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 分析弹窗 -->
    <ElDialog v-model="analyzeVisible" title="合规分析" width="560px" :close-on-click-modal="false">
      <div
        v-loading="analyzeLoading"
        element-loading-text="更新配置并进行合规分析中..."
        class="ca-analyze"
      >
        <div class="ca-analyze__field">
          <span class="ca-analyze__label">设备</span>
          <ElSelect v-model="analyzeForm.deviceIds" multiple filterable style="flex: 1">
            <ElOption v-for="d in deviceOptions" :key="d.value" :label="d.label" :value="d.value" />
          </ElSelect>
        </div>
        <div class="ca-analyze__field">
          <span class="ca-analyze__label">分析配置</span>
          <ElRadioGroup v-model="analyzeForm.config">
            <ElRadio value="current">当前配置</ElRadio>
            <ElRadio value="refetch">重新获取</ElRadio>
            <ElRadio value="upload">上传配置</ElRadio>
          </ElRadioGroup>
        </div>
        <div v-if="analyzeForm.config === 'upload'" class="ca-analyze__field">
          <span class="ca-analyze__label">配置文件</span>
          <ElUpload
            drag
            action=""
            :auto-upload="false"
            :show-file-list="false"
            accept=".cfg,.conf,.txt,.zip"
          >
            <ElIcon :size="32"><UploadFilled /></ElIcon>
            <div class="el-upload__text">将配置文件拖拽到此处，或点击选择文件</div>
          </ElUpload>
        </div>
        <div class="ca-analyze__field">
          <span class="ca-analyze__label">备注</span>
          <ElInput
            v-model="analyzeForm.remark"
            type="textarea"
            :rows="2"
            maxlength="128"
            show-word-limit
            placeholder="非必选，最多 128 个字符"
          />
        </div>
        <div class="ca-analyze__field">
          <span class="ca-analyze__label">检查项</span>
          <div class="ca-analyze__checks">
            <div v-for="c in CHECK_ITEMS" :key="c.key" class="ca-analyze__check">
              <span>{{ c.label }}</span>
              <ElSwitch v-model="analyzeForm.checks[c.key]" />
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton @click="analyzeVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="analyzeLoading" @click="submitAnalyze">分析</ElButton>
      </template>
    </ElDialog>

    <!-- 更新配置弹窗 -->
    <ElDialog
      v-model="updateConfigVisible"
      title="更新配置"
      width="520px"
      :close-on-click-modal="false"
    >
      <div class="ca-update">
        <div v-if="updateConfigDevice" class="ca-update__info">
          <div class="ca-update__row">
            <span class="k">设备名称</span
            ><span class="v">{{ updateConfigDevice.deviceName }}</span>
          </div>
          <div class="ca-update__row">
            <span class="k">设备 IP</span><span class="v">{{ updateConfigDevice.ip }}</span>
          </div>
          <div class="ca-update__row">
            <span class="k">当前获取方式</span
            ><span class="v">{{ updateConfigDevice.fetchModeLabel }}</span>
          </div>
        </div>
        <div class="ca-update__field">
          <span class="ca-update__label">更新方式</span>
          <ElRadioGroup
            v-model="updateConfigMode"
            :disabled="updateConfigDevice?.fetchMode === 'config-import'"
          >
            <ElRadio value="direct">直接获取</ElRadio>
            <ElRadio value="import">配置导入</ElRadio>
          </ElRadioGroup>
        </div>
        <div v-if="updateConfigMode === 'import'" class="ca-update__upload">
          <ElUpload
            drag
            action=""
            :auto-upload="false"
            :show-file-list="false"
            accept=".cfg,.conf,.txt,.zip"
          >
            <ElIcon :size="48"><UploadFilled /></ElIcon>
            <div class="el-upload__text">将配置文件拖拽到此处，或点击选择文件</div>
          </ElUpload>
        </div>
      </div>
      <template #footer>
        <ElButton @click="updateConfigVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitUpdateConfig">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 设备编辑弹窗 -->
    <ElDialog
      v-model="editDeviceVisible"
      title="编辑设备"
      width="480px"
      :close-on-click-modal="false"
    >
      <div v-if="editDeviceRow" class="ca-edit-device">
        <div class="ca-edit-device__row">
          <span class="k">设备名称</span><span class="v">{{ editDeviceRow.deviceName }}</span>
        </div>
        <div class="ca-edit-device__row">
          <span class="k">设备 IP</span><span class="v">{{ editDeviceRow.ip }}</span>
        </div>
        <div class="ca-edit-device__row">
          <span class="k">所属组</span><span class="v">{{ editDeviceRow.groupName }}</span>
        </div>
      </div>
      <template #footer>
        <ElButton @click="editDeviceVisible = false">取消</ElButton>
        <ElButton type="primary" @click="editDeviceVisible = false">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 合规报告弹窗 -->
    <ComplianceReportDialog v-model="reportVisible" :device="reportDevice" />
  </section>
</template>

<style scoped>
.compliance-analysis-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.ca-page-content {
  padding: 16px;
}

.ca-layout-root {
  height: 100%;
}

.ca-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.ca-body__main {
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 12px;
}

.ca-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* 检查配置 */
.ca-config-panel {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--color-background-soft, #f4f6f8);
  border: 1px solid var(--el-border-color-lighter);
  margin-bottom: 12px;
  flex-shrink: 0;
}

.ca-config-panel__title {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  cursor: help;
  white-space: nowrap;
  flex-shrink: 0;
}

.ca-config-panel__items {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  align-items: center;
}

.ca-config-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-bg-color-overlay);
  color: var(--el-text-color-primary);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.2s;
}

.ca-config-item:hover {
  border-color: var(--el-color-primary);
}

.ca-config-item__count {
  color: var(--el-text-color-secondary);
}

.ca-config-item--warn {
  color: var(--el-color-warning);
  border-color: var(--el-color-warning);
}

.ca-config-item--warn .ca-config-item__count {
  color: var(--el-color-warning);
}

.ca-config-item__warn-icon {
  color: var(--el-color-warning);
}

/* 统计标签 */
.ca-stats {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.ca-stat {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 14px 8px;
  border-radius: 8px;
  background: var(--color-surface-secondary, #f8fafc);
  border: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  cursor: pointer;
  transition:
    box-shadow 0.2s,
    border-color 0.2s;
}

.ca-stat:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.ca-stat--active {
  border-color: var(--el-color-primary);
}

.ca-stat__value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
}

.ca-stat__value--success {
  color: var(--el-color-success);
}
.ca-stat__value--danger {
  color: var(--el-color-danger);
}
.ca-stat__value--info {
  color: var(--el-text-color-secondary);
}
.ca-stat__value--warning {
  color: var(--el-color-warning);
}

.ca-stat__label {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

/* 查询栏 */
.ca-query-panel {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  flex-shrink: 0;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--color-background-soft, #f4f6f8);
  border: 1px solid var(--el-border-color-lighter);
}

/* 工具栏 */
.ca-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

/* 表格区域 */
.ca-table-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.ca-device-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ca-device-row1 {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ca-device-name {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.ca-device-row2 {
  display: flex;
  align-items: center;
  gap: 2px;
}

.ca-device-ip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ca-fetch-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.ca-fetch-tag {
  cursor: pointer;
  white-space: nowrap;
}

.ca-fetch-tag--import {
  --el-tag-bg-color: rgba(147, 141, 183, 0.14);
  --el-tag-border-color: rgba(147, 141, 183, 0.35);
  --el-tag-text-color: #938db7;
}

.ca-fetch-tag--other {
  --el-tag-bg-color: rgba(97, 188, 254, 0.14);
  --el-tag-border-color: rgba(97, 188, 254, 0.35);
  --el-tag-text-color: #61bcfe;
}

.ca-fetch-tag :deep(.el-tag__content) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
}

.ca-fetch-refresh {
  cursor: pointer;
}

.ca-fetch-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ca-time-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ca-time-row1 {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.ca-time-row2 {
  display: flex;
  align-items: center;
  gap: 2px;
}

.ca-time-relative {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ca-result-empty {
  color: var(--el-text-color-placeholder);
}

.ca-result-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ca-result-row1 {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ca-result-nums {
  font-size: 13px;
}

.ca-result-violation {
  color: var(--el-color-danger);
  font-weight: 600;
}

.ca-result-total {
  color: var(--el-text-color-regular);
}

.ca-result-row2 {
  display: flex;
  gap: 8px;
  font-size: 12px;
}

.ca-level {
  color: var(--el-text-color-regular);
}

.ca-level--high {
  color: #bc0004;
}
.ca-level--medium {
  color: #fa3f3f;
}
.ca-level--low {
  color: #ff8b37;
}

.ca-trend-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ca-trend-row1 {
  font-size: 13px;
}

.ca-trend--up {
  color: var(--el-color-danger);
}
.ca-trend--down {
  color: var(--el-color-success);
}

.ca-trend-row2 {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 右侧日志面板 */
.ca-log-panel {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  background: var(--color-surface-secondary, #f8fafc);
  overflow: hidden;
  transition: width 0.2s ease;
}

.ca-log-panel--collapsed {
  width: 36px;
}

.ca-log-toggle {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 0;
  gap: 4px;
  cursor: pointer;
  height: 100%;
}

.ca-log-toggle__btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  color: var(--color-text-secondary, #64748b);
}

.ca-log-toggle__btn:hover {
  background: rgba(0, 0, 0, 0.06);
}

.ca-log-toggle__label {
  writing-mode: vertical-rl;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
  letter-spacing: 2px;
}

.ca-log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  flex-shrink: 0;
}

.ca-log-header__left {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ca-log-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #1e293b);
}

.ca-log-collapse {
  cursor: pointer;
  color: var(--color-text-secondary, #64748b);
  display: flex;
  align-items: center;
}

.ca-log-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ca-log-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.ca-log-item__rail {
  position: relative;
  flex-shrink: 0;
  width: 12px;
  align-self: stretch;
}

.ca-log-item__rail::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: -10px;
  left: 50%;
  transform: translateX(-50%);
  width: 2px;
  background: var(--el-border-color-lighter);
}

.ca-log-item:last-child .ca-log-item__rail::before {
  bottom: 0;
}

.ca-log-item__dot {
  position: relative;
  z-index: 1;
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin: 6px auto 0;
  background: var(--el-color-info);
}

.ca-log-item--success .ca-log-item__dot {
  background: var(--el-color-success);
}

.ca-log-item--failed .ca-log-item__dot {
  background: var(--el-color-danger);
}

.ca-log-item__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ca-log-item__time {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ca-log-time {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.ca-log-item__status {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ca-log-device {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.ca-log-item__actions {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
}

.ca-log-fail {
  font-size: 12px;
  color: var(--el-color-danger);
}

.ca-log-counts {
  display: grid;
  grid-template-columns: repeat(2, auto);
  gap: 2px 16px;
  justify-content: start;
  font-size: 12px;
}

.ca-log-count {
  display: flex;
  align-items: center;
}

.ca-log-count__label {
  min-width: 64px;
  text-align: right;
  color: var(--el-text-color-secondary);
}

.ca-log-count__value {
  min-width: 28px;
  margin-left: 6px;
  text-align: left;
}

.ca-log-empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  text-align: center;
  padding: 12px 0;
}

/* 弹窗 */
.ca-move-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ca-move-item {
  padding: 6px 0;
}

.ca-analyze {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ca-analyze__field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.ca-analyze__label {
  width: 72px;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 32px;
}

.ca-analyze__checks {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.ca-analyze__check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.ca-update {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ca-update__info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ca-update__row {
  display: flex;
  font-size: 13px;
}

.ca-update__row .k {
  width: 100px;
  color: var(--el-text-color-secondary);
}

.ca-update__row .v {
  color: var(--el-text-color-primary);
}

.ca-update__field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ca-update__label {
  width: 72px;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.ca-update__upload {
  min-height: 100px;
}

.ca-edit-device {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ca-edit-device__row {
  display: flex;
  font-size: 13px;
}

.ca-edit-device__row .k {
  width: 80px;
  color: var(--el-text-color-secondary);
}

.ca-edit-device__row .v {
  color: var(--el-text-color-primary);
}

.ca-report {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ca-report__row {
  display: flex;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}

.ca-report__label {
  color: var(--el-text-color-secondary);
}

.ca-report__value {
  font-weight: 600;
}
</style>
