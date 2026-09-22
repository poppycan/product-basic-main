<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useRouter } from 'vue-router';
import { CopyDocument, Download, Filter } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PolicyChangeHeaderBreadcrumb from '@/components/PolicyChangeHeaderBreadcrumb.vue';
import PolicyChangeHeaderActions from '@/components/PolicyChangeHeaderActions.vue';
import PolicyChangeOpenApprovalPrototypeDoc from '@/components/PolicyChangeOpenApprovalPrototypeDoc.vue';
import { useAppStore } from '@/stores/app';
import {
  deleteApprovalRecord,
  listApprovalRecords,
  markTimedOutApprovalRecords,
  processApprovalRecord,
  runDueScheduledIssuance,
  type ApprovalRecord,
  type IssuanceMode,
} from '@/utils/policyChangeApproval';

type StatFilter = 'all' | 'pending' | 'done' | 'approved' | 'rejected' | 'timeout';
type ApprovalTableRow = ApprovalRecord & { __empty?: boolean };
type BatchScope = 'selected' | 'all' | 'page';

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 10;

const appStore = useAppStore();
const router = useRouter();
const isAdmin = computed(() => appStore.roleId === 'ops');

const statFilter = ref<StatFilter>('all');
const query = reactive({
  firewall: '',
  policyName: '',
  analysisResult: '',
  src: '',
  keyword: '',
  status: '',
  openMethod: '',
  action: '',
});
const appliedQuery = reactive({
  firewall: '',
  policyName: '',
  analysisResult: '',
  src: '',
  keyword: '',
  status: '',
  openMethod: '',
  action: '',
});
const moreFilterVisible = ref(false);
const pageSize = ref(DEFAULT_PAGE_SIZE);
const currentPage = ref(1);
const selectedRows = ref<ApprovalRecord[]>([]);
const tableContainerRef = ref<HTMLDivElement | null>(null);
const tableMaxHeight = ref<number | string>(400);

const rows = ref<ApprovalRecord[]>(listApprovalRecords());

const processVisible = ref(false);
const processTargets = ref<ApprovalRecord[]>([]);
const processResult = ref<'同意' | '拒绝'>('同意');
const processRemark = ref('');
const timeoutResolveMode = ref<IssuanceMode>('immediate');
const timeoutResolveScheduleTime = ref('');

const APPROVED_EXEC_STATUSES = new Set(['下发成功', '下发失败', '回撤成功', '回撤失败']);

function execStatusTagType(status: string) {
  if (status === '待下发') return 'warning';
  if (status === '下发成功') return 'success';
  if (status === '下发失败' || status === '回撤失败') return 'danger';
  if (status === '回撤成功') return 'info';
  return 'info';
}

function displayExecStatusTag(row: ApprovalRecord) {
  if (row.approvalStatus !== '同意') return '待下发';
  if (APPROVED_EXEC_STATUSES.has(row.execStatusTag || '')) return row.execStatusTag || '待下发';
  return '待下发';
}

function displayExecStatusTime(row: ApprovalRecord) {
  const statusTag = displayExecStatusTag(row);
  if (statusTag === '待下发') return '';
  return row.execStatusTime || '-';
}

function refresh() {
  markTimedOutApprovalRecords();
  runDueScheduledIssuance();
  rows.value = listApprovalRecords();
}

function parseDateTime(value: string) {
  const ts = Date.parse(value.replace(/-/g, '/'));
  return Number.isNaN(ts) ? NaN : ts;
}

function applyQuery() {
  appliedQuery.firewall = query.firewall;
  appliedQuery.policyName = query.policyName.trim();
  appliedQuery.analysisResult = query.analysisResult;
  appliedQuery.src = query.src.trim();
  appliedQuery.keyword = query.keyword.trim();
  appliedQuery.status = query.status;
  appliedQuery.openMethod = query.openMethod;
  appliedQuery.action = query.action;
  currentPage.value = 1;
}

function clearQuery() {
  query.firewall = '';
  query.policyName = '';
  query.analysisResult = '';
  query.src = '';
  query.keyword = '';
  query.status = '';
  query.openMethod = '';
  query.action = '';
  applyQuery();
}

const firewallOptions = computed(() => {
  const set = new Set(
    rows.value
      .map((item) => item.firewall?.trim())
      .filter((item): item is string => Boolean(item)),
  );
  return Array.from(set);
});

function onStatFilterChange(filter: StatFilter) {
  statFilter.value = filter;
  currentPage.value = 1;
}

const statCounts = computed(() => {
  const all = rows.value.length;
  const pending = rows.value.filter((r) => r.approvalStatus === '待审批').length;
  const approved = rows.value.filter((r) => r.approvalStatus === '同意').length;
  const rejected = rows.value.filter((r) => r.approvalStatus === '拒绝').length;
  const timeout = rows.value.filter((r) => r.approvalStatus === '已超时').length;
  return {
    all,
    pending,
    done: approved + rejected,
    approved,
    rejected,
    timeout,
  };
});

const filteredRows = computed(() => {
  const kw = appliedQuery.keyword;
  return rows.value.filter((row) => {
    if (appliedQuery.status && row.approvalStatus !== appliedQuery.status) return false;
    if (appliedQuery.firewall && row.firewall !== appliedQuery.firewall) return false;
    if (appliedQuery.policyName && !row.policyName.includes(appliedQuery.policyName)) return false;
    if (appliedQuery.analysisResult && row.analysisResult !== appliedQuery.analysisResult) return false;
    if (appliedQuery.src && !row.src.includes(appliedQuery.src)) return false;
    if (appliedQuery.openMethod && row.openMethod !== appliedQuery.openMethod) return false;
    if (appliedQuery.action && row.action !== appliedQuery.action) return false;
    if (statFilter.value === 'pending' && row.approvalStatus !== '待审批') return false;
    if (statFilter.value === 'done' && row.approvalStatus !== '同意' && row.approvalStatus !== '拒绝') return false;
    if (statFilter.value === 'approved' && row.approvalStatus !== '同意') return false;
    if (statFilter.value === 'rejected' && row.approvalStatus !== '拒绝') return false;
    if (statFilter.value === 'timeout' && row.approvalStatus !== '已超时') return false;
    if (!kw) return true;
    return [
      row.policyName,
      row.firewall,
      row.src,
      row.dst,
      row.service,
      row.action,
      row.validUntil,
      row.analysisResult,
      row.openMethod,
      row.abnormal,
      row.approvalStatus,
      row.approvalRemark,
      row.approvalSubmitTime,
      row.approvalTime,
      row.remark,
      row.verifyHint,
      row.errorInfo,
      row.createdAt,
      row.execStatusTag,
      row.execStatusTime,
      row.issuanceMode,
      row.scheduledIssueAt,
      row.approvalDeadlineAt,
      row.timeoutAt,
    ]
      .join(' ')
      .includes(kw);
  });
});

const pagedRows = computed<ApprovalTableRow[]>(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  const realRows = filteredRows.value.slice(start, start + pageSize.value);
  const list: ApprovalTableRow[] = [...realRows];
  while (list.length < pageSize.value) {
    list.push({
      __empty: true,
      id: `empty-${currentPage.value}-${list.length}`,
      policyId: '',
      deviceRowId: '',
      firewall: '',
      policyName: '',
      src: '',
      dst: '',
      service: '',
      action: '',
      validUntil: '',
      analysisResult: '',
      openMethod: '',
      abnormal: '',
      execStatusTag: '',
      execStatusTime: '',
      approvalStatus: '待审批',
      approvalRemark: '',
      approvalSubmitTime: '',
      approvalTime: '',
      issuanceMode: 'immediate',
      scheduledIssueAt: '',
      approvalDeadlineAt: '',
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '',
      verifyHint: '',
      errorInfo: '',
      createdAt: '',
    });
  }
  return list;
});

const currentPageRealRows = computed(() => pagedRows.value.filter((row) => !row.__empty));

function rowClassName({ row }: { row: ApprovalTableRow }) {
  return row.__empty ? 'is-empty-row' : '';
}

function handlePageSizeChange(size: number) {
  pageSize.value = size;
  currentPage.value = 1;
}

function handlePageCurrentChange(page: number) {
  currentPage.value = page;
}

let tableResizeObserver: ResizeObserver | null = null;
let timeoutRefreshTimer: number | null = null;

function observeTableContainer() {
  if (!tableContainerRef.value || typeof ResizeObserver === 'undefined') return;
  tableResizeObserver?.disconnect();
  tableResizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    const nextHeight = entry?.contentRect?.height;
    if (nextHeight && nextHeight > 0) {
      tableMaxHeight.value = Math.floor(nextHeight);
    }
  });
  tableResizeObserver.observe(tableContainerRef.value);
}

function onSelectionChange(selection: ApprovalTableRow[]) {
  selectedRows.value = selection.filter((row): row is ApprovalRecord => !row.__empty);
}

function selectableRow(row: ApprovalTableRow) {
  return !row.__empty;
}

function resolveBatchRows(scope: BatchScope) {
  if (scope === 'selected') return [...selectedRows.value];
  if (scope === 'page') return [...currentPageRealRows.value];
  return [...filteredRows.value];
}

function openProcess(row: ApprovalRecord) {
  // 已超时 + 重新提交模式 → 不允许审批人操作
  if (row.approvalStatus === '已超时' && row.timeoutAction === 'resubmit') {
    ElMessage.warning('该记录已超时并设置为重新提交模式，请等待发起人重新提交');
    return;
  }
  processTargets.value = [row];
  processResult.value = '同意';
  processRemark.value = row.approvalRemark || '';
  timeoutResolveMode.value = 'immediate';
  timeoutResolveScheduleTime.value = '';
  processVisible.value = true;
}

function openBatchProcess(scope: BatchScope) {
  const targets = resolveBatchRows(scope);
  if (scope === 'selected' && !targets.length) {
    ElMessage.warning('请至少勾选一条数据后再去审批');
    return;
  }
  if (!targets.length) {
    ElMessage.warning('当前范围内暂无可审批数据');
    return;
  }
  // 过滤掉已超时+重新提交模式的记录
  const blockedResubmit = targets.filter((row) => row.approvalStatus === '已超时' && row.timeoutAction === 'resubmit');
  if (blockedResubmit.length > 0) {
    ElMessage.warning(`已过滤 ${blockedResubmit.length} 条已超时且设置为重新提交模式的记录，这些记录需由发起人重新提交`);
  }
  const validTargets = targets.filter((row) => !(row.approvalStatus === '已超时' && row.timeoutAction === 'resubmit'));
  if (!validTargets.length) {
    ElMessage.warning('当前选择中无可审批的有效记录');
    return;
  }
  processTargets.value = validTargets;
  processResult.value = '同意';
  processRemark.value = '';
  timeoutResolveMode.value = 'immediate';
  timeoutResolveScheduleTime.value = '';
  processVisible.value = true;
}

const processCommandText = computed(() => buildProcessCommand(processTargets.value));
const processHasTimeoutItems = computed(() => processTargets.value.some((row) => row.approvalStatus === '已超时'));
function issuanceModeLabel(mode?: IssuanceMode) {
  if (mode === 'scheduled') return '定时下发';
  return '立即下发';
}

function buildProcessCommand(targets: ApprovalRecord[]) {
  if (!targets.length) {
    return '# 当前未选择审批条目';
  }

  const blocks = targets.map((row, index) => {
    const timeoutActionLabel = row.timeoutAction === 'resubmit' ? '退回发起人重新提交' : '审批人指定下发时间';
    const lines = [
      `## 条目 ${index + 1}`,
      `记录ID: ${row.id}`,
      `目标防火墙: ${row.firewall || '-'}`,
      `策略名称: ${row.policyName || '-'}`,
      `源: ${row.src || '-'}`,
      `目的: ${row.dst || '-'}`,
      `服务: ${row.service || '-'}`,
      `动作: ${row.action || '-'}`,
      `开通方式: ${row.openMethod || '-'}`,
      `原审批状态: ${row.approvalStatus || '-'}`,
      `原下发方式: ${issuanceModeLabel(row.issuanceMode)}`,
      `原定时下发时间: ${row.scheduledIssueAt || '-'}`,
      `审批超时节点: ${row.approvalDeadlineAt || '-'}`,
      `超时处理方式: ${row.timeoutAction ? timeoutActionLabel : '-'}`,
      `执行状态: ${displayExecStatusTag(row)}`,
      '',
      'configure terminal',
      `policy-change approval-record ${row.id}`,
      ` firewall ${row.firewall || '-'}`,
      ` policy-name ${row.policyName || '-'}`,
      ` source ${row.src || '-'}`,
      ` destination ${row.dst || '-'}`,
      ` service ${row.service || '-'}`,
      ` action ${row.action || '-'}`,
      ` submit-time ${row.approvalSubmitTime || '-'}`,
      ` approval-status ${processResult.value}`,
      ` approval-remark ${processRemark.value.trim() || '无'}`,
    ];

    if (processResult.value === '同意') {
      if (row.approvalStatus === '已超时') {
        lines.push(` timeout-resolve ${timeoutResolveMode.value}`);
        if (timeoutResolveMode.value === 'scheduled') {
          lines.push(` schedule-time ${timeoutResolveScheduleTime.value.trim() || '(未选择)'}`);
        }
      } else {
        lines.push(` issuance-mode ${row.issuanceMode || 'immediate'}`);
        if (row.issuanceMode === 'scheduled') {
          lines.push(` schedule-time ${row.scheduledIssueAt || '-'}`);
        }
      }
    }

    lines.push('commit');
    return lines.join('\n');
  });

  return blocks.join('\n\n');
}

async function copyProcessCommand() {
  try {
    await navigator.clipboard.writeText(processCommandText.value);
    ElMessage.success('命令已复制');
  } catch {
    ElMessage.error('命令复制失败');
  }
}

function downloadProcessCommand() {
  const blob = new Blob([processCommandText.value], {
    type: 'text/plain;charset=utf-8',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `approval-process-${processTargets.value.length || 0}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function refreshProcessTargetsByLatestState() {
  const latestMap = new Map(listApprovalRecords().map((item) => [item.id, item]));
  const latestTargets = processTargets.value
    .map((row) => latestMap.get(row.id))
    .filter((row): row is ApprovalRecord => Boolean(row));
  processTargets.value = latestTargets;
  return latestTargets;
}

function confirmProcess() {
  if (!processTargets.value.length) return;
  markTimedOutApprovalRecords();
  const latestTargets = refreshProcessTargetsByLatestState();
  if (!latestTargets.length) {
    processVisible.value = false;
    ElMessage.warning('目标记录状态已变化，请重新选择后再处理');
    return;
  }

  // 再次检查是否包含 resubmit 超时记录（防止状态在操作期间变化）
  const blockedResubmit = latestTargets.filter((row) => row.approvalStatus === '已超时' && row.timeoutAction === 'resubmit');
  if (blockedResubmit.length > 0) {
    ElMessage.warning('部分记录已变更为重新提交模式，请刷新后重试');
    return;
  }

  const hasTimedOutOnSubmit = latestTargets.some((row) => row.approvalStatus === '已超时');

  if (processRemark.value.length > 128) {
    ElMessage.warning('审批备注最多128个字符');
    return;
  }
  if (processResult.value === '同意' && hasTimedOutOnSubmit) {
    if (timeoutResolveMode.value === 'scheduled') {
      if (!timeoutResolveScheduleTime.value.trim()) {
        ElMessage.warning('请选择重新下发时间');
        return;
      }
      const ts = parseDateTime(timeoutResolveScheduleTime.value.trim());
      if (!Number.isNaN(ts) && ts <= Date.now()) {
        ElMessage.warning('重新下发时间需晚于当前时间');
        return;
      }
    }
  }
  const processedCount = latestTargets.length;
  latestTargets.forEach((row) => {
    const useTimeoutAction = processResult.value === '同意' && row.approvalStatus === '已超时';
    processApprovalRecord(
      row.id,
      processResult.value,
      processRemark.value,
      useTimeoutAction
        ? {
            issuanceMode: timeoutResolveMode.value,
            scheduledIssueAt: timeoutResolveMode.value === 'scheduled' ? timeoutResolveScheduleTime.value.trim() : '',
          }
        : undefined,
    );
  });
  processVisible.value = false;
  processTargets.value = [];
  refresh();
  ElMessage.success(`已完成${processResult.value}，共处理 ${processedCount} 条数据`);
}

function removeRow(row: ApprovalRecord) {
  ElMessageBox.confirm('删除后不可恢复。确认删除该记录？', '确认删除', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
    .then(() => {
      const ok = deleteApprovalRecord(row.id);
      if (!ok) {
        ElMessage.warning('该记录不支持删除（已超时且设置为审批人指定下发时间时不可删除）');
        return;
      }
      refresh();
      ElMessage.success('删除成功');
    })
    .catch(() => {});
}

async function onBatchDelete(scope: BatchScope) {
  const targets = resolveBatchRows(scope);
  if (scope === 'selected' && !targets.length) {
    ElMessage.warning('请至少勾选一条数据后再删除');
    return;
  }
  if (!targets.length) {
    ElMessage.warning('当前范围内暂无可删除数据');
    return;
  }

  const pendingRows = targets.filter((row) => row.approvalStatus === '待审批' || row.approvalStatus === '已超时');
  const deletableRows = targets.filter((row) => row.approvalStatus === '同意' || row.approvalStatus === '拒绝');

  if (pendingRows.length) {
    await ElMessageBox.alert(
      '仅支持已审批条目删除，若包含待审批/已超时条目会自动略过',
      '警示',
      {
        confirmButtonText: '知道了',
        type: 'warning',
      }
    );
  }

  if (!deletableRows.length) {
    ElMessage.warning('当前选择中无可删除的已审批条目');
    return;
  }

  await ElMessageBox.confirm(`确认删除选中的 ${deletableRows.length} 条已审批数据？`, '确认删除', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' });

  deletableRows.forEach((row) => {
    deleteApprovalRecord(row.id);
  });
  refresh();
  selectedRows.value = [];
  ElMessage.success(`已删除 ${deletableRows.length} 条已审批数据`);
}

function goOpenPage() {
  void router.push({ name: 'policy-change-open' });
}

applyQuery();

onMounted(() => {
  refresh();
  observeTableContainer();
  timeoutRefreshTimer = window.setInterval(() => {
    refresh();
  }, 60 * 1000);
});

onUnmounted(() => {
  tableResizeObserver?.disconnect();
  tableResizeObserver = null;
  if (timeoutRefreshTimer !== null) {
    window.clearInterval(timeoutRefreshTimer);
    timeoutRefreshTimer = null;
  }
});
</script>

<template>
  <section class="policy-page">
    <PageHeader variant="simple">
      <template #breadcrumb>
        <PolicyChangeHeaderBreadcrumb />
      </template>
      <template #actions>
        <PolicyChangeHeaderActions />
        <PolicyChangeOpenApprovalPrototypeDoc />
      </template>
    </PageHeader>

    <PageContent>
      <section v-if="!isAdmin" class="policy-page__placeholder">
        <ElResult title="无权限" sub-title="仅管理员可访问下发审批页面">
          <template #extra>
            <ElButton type="primary" @click="goOpenPage">返回策略开通</ElButton>
          </template>
        </ElResult>
      </section>

      <section v-else class="approval-page">
        <div class="approval-page__top-bar">
          <div class="approval-page__stat-tags-wrap">
            <span class="approval-page__stat-tags-label">状态统计</span>
            <div class="approval-page__stat-tags">
              <ElTag
                class="approval-page__stat-tag"
                :effect="statFilter === 'all' ? 'dark' : 'plain'"
                type="success"
                @click="onStatFilterChange('all')"
              >
                全部({{ statCounts.all }})
              </ElTag>
              <ElTag
                class="approval-page__stat-tag"
                :effect="statFilter === 'pending' ? 'dark' : 'plain'"
                type="warning"
                @click="onStatFilterChange('pending')"
              >
                待审({{ statCounts.pending }})
              </ElTag>
              <ElTag
                class="approval-page__stat-tag"
                :effect="statFilter === 'done' ? 'dark' : 'plain'"
                type="info"
                @click="onStatFilterChange('done')"
              >
                已审批({{ statCounts.done }})
              </ElTag>
              <ElTag
                class="approval-page__stat-tag"
                :effect="statFilter === 'approved' ? 'dark' : 'plain'"
                type="success"
                @click="onStatFilterChange('approved')"
              >
                审批同意({{ statCounts.approved }})
              </ElTag>
              <ElTag
                class="approval-page__stat-tag"
                :effect="statFilter === 'rejected' ? 'dark' : 'plain'"
                type="danger"
                @click="onStatFilterChange('rejected')"
              >
                审批拒绝({{ statCounts.rejected }})
              </ElTag>
              <ElTag
                class="approval-page__stat-tag"
                :effect="statFilter === 'timeout' ? 'dark' : 'plain'"
                type="warning"
                @click="onStatFilterChange('timeout')"
              >
                已超时({{ statCounts.timeout }})
              </ElTag>
            </div>
          </div>
        </div>

        <div class="approval-page__filters">
          <ElSelect v-model="query.firewall" filterable clearable class="approval-page__filter-input" placeholder="目标防火墙">
            <ElOption v-for="fw in firewallOptions" :key="fw" :label="fw" :value="fw" />
          </ElSelect>
          <ElInput v-model="query.policyName" clearable class="approval-page__filter-input" placeholder="策略名称" />
          <ElSelect v-model="query.analysisResult" clearable class="approval-page__filter-select" placeholder="开通建议">
            <ElOption label="需要开通" value="需要开通" />
            <ElOption label="无需开通" value="无需开通" />
          </ElSelect>
          <ElInput v-model="query.src" clearable class="approval-page__filter-input" placeholder="源IP" />
          <ElPopover v-model:visible="moreFilterVisible" placement="bottom-start" :width="300" trigger="click">
            <template #reference>
              <ElButton class="approval-page__filter-icon" :icon="Filter" circle title="更多条件" />
            </template>
            <div class="approval-page__more-pop">
              <div class="approval-page__more-row">
                <span class="approval-page__more-label">关键字</span>
                <ElInput v-model="query.keyword" clearable placeholder="关键字" />
              </div>
              <div class="approval-page__more-row">
                <span class="approval-page__more-label">审批状态</span>
                <ElSelect v-model="query.status" clearable placeholder="审批状态" style="width: 100%">
                  <ElOption label="待审批" value="待审批" />
                  <ElOption label="同意" value="同意" />
                  <ElOption label="拒绝" value="拒绝" />
                  <ElOption label="已超时" value="已超时" />
                </ElSelect>
              </div>
              <div class="approval-page__more-row">
                <span class="approval-page__more-label">开通方式</span>
                <ElSelect v-model="query.openMethod" clearable placeholder="开通方式" style="width: 100%">
                  <ElOption label="开通" value="开通" />
                  <ElOption label="无需开通" value="无需开通" />
                </ElSelect>
              </div>
              <div class="approval-page__more-row">
                <span class="approval-page__more-label">动作</span>
                <ElSelect v-model="query.action" clearable placeholder="动作" style="width: 100%">
                  <ElOption label="允许" value="允许" />
                  <ElOption label="拒绝" value="拒绝" />
                </ElSelect>
              </div>
            </div>
          </ElPopover>
          <ElButton class="approval-page__btn-primary" @click="applyQuery">查询</ElButton>
          <ElButton class="approval-page__btn-reset" @click="clearQuery">重置</ElButton>
        </div>

        <div class="table-toolbar approval-page__table-toolbar">
          <div class="approval-page__toolbar-btns">
            <ElButton type="primary" class="approval-page__btn-primary" @click="openBatchProcess('selected')">
              去审批
            </ElButton>
            <ElDropdown split-button type="danger" @click="onBatchDelete('selected')" @command="(command: string | number | object) => onBatchDelete(command as BatchScope)">
              删除
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="selected">选中</ElDropdownItem>
                  <ElDropdownItem command="all">全部</ElDropdownItem>
                  <ElDropdownItem command="page">当前页</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </div>
        </div>

        <div ref="tableContainerRef" class="policy-table-container approval-page__table-container">
          <ElTable
            :data="pagedRows"
            :max-height="tableMaxHeight"
            :fit="false"
            scrollbar-always-on
            table-layout="auto"
            border
            stripe
            :row-class-name="rowClassName"
            @selection-change="onSelectionChange"
          >
          <ElTableColumn type="selection" width="44" align="center" :selectable="selectableRow" />
          <ElTableColumn type="index" label="序号" width="60" :index="(idx: number) => (currentPage - 1) * pageSize + idx + 1" />
          <ElTableColumn prop="firewall" label="目标防火墙" min-width="120" show-overflow-tooltip />
          <ElTableColumn prop="policyName" label="策略名称" min-width="110" show-overflow-tooltip />
          <ElTableColumn prop="src" label="源" min-width="100" show-overflow-tooltip />
          <ElTableColumn prop="dst" label="目的" min-width="100" show-overflow-tooltip />
          <ElTableColumn prop="service" label="服务" min-width="88" show-overflow-tooltip />
          <ElTableColumn prop="action" label="动作" width="72" align="center" />
          <ElTableColumn prop="validUntil" label="有效期" min-width="96" show-overflow-tooltip />
          <ElTableColumn label="分析结果" width="108" align="center">
            <template #default="{ row }">
              <ElTag
                v-if="!row.__empty"
                :type="row.analysisResult === '无需开通' ? 'info' : 'danger'"
                effect="light"
                size="small"
              >
                {{ row.analysisResult || '-' }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="openMethod" label="开通方式" min-width="96" show-overflow-tooltip />
          <ElTableColumn prop="abnormal" label="分析异常项" min-width="100" show-overflow-tooltip />
          <ElTableColumn label="执行状态" width="168" align="left">
            <template #default="{ row }">
              <template v-if="!row.__empty">
                <div class="approval-page__exec-cell">
                  <div>
                    <ElTag size="small" effect="plain" :type="execStatusTagType(displayExecStatusTag(row))">
                      {{ displayExecStatusTag(row) }}
                    </ElTag>
                  </div>
                  <div v-if="displayExecStatusTime(row)" class="approval-page__exec-time">{{ displayExecStatusTime(row) }}</div>
                </div>
              </template>
            </template>
          </ElTableColumn>
          <ElTableColumn label="审批状态" width="98" align="center">
            <template #default="{ row }">
              <template v-if="!row.__empty">
                <ElTag size="small" :type="row.approvalStatus === '待审批' ? 'warning' : row.approvalStatus === '同意' ? 'success' : row.approvalStatus === '拒绝' ? 'danger' : row.approvalStatus === '已超时' ? 'warning' : 'info'">
                  {{ row.approvalStatus }}
                </ElTag>
              </template>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="approvalRemark" label="审批备注" min-width="120" show-overflow-tooltip />
          <ElTableColumn prop="approvalSubmitTime" label="审批提交时间" min-width="150" show-overflow-tooltip />
          <ElTableColumn prop="approvalTime" label="审批时间" min-width="150" show-overflow-tooltip />
          <ElTableColumn prop="remark" label="备注" min-width="72" show-overflow-tooltip />
          <ElTableColumn prop="verifyHint" label="验证提示" min-width="160" show-overflow-tooltip />
          <ElTableColumn prop="errorInfo" label="错误信息" min-width="140" show-overflow-tooltip />
          <ElTableColumn prop="createdAt" label="创建时间" min-width="156" show-overflow-tooltip />
          <ElTableColumn label="操作" width="140" fixed="right">
            <template #default="{ row }">
              <template v-if="!row.__empty">
              <ElButton
                type="primary"
                link
                size="small"
                :disabled="row.approvalStatus === '已超时' && row.timeoutAction === 'resubmit'"
                @click="openProcess(row)"
              >去审批</ElButton>
              <ElButton
                type="danger"
                link
                size="small"
                :disabled="row.approvalStatus === '已超时' && row.timeoutAction === 'approverSpecify'"
                @click="removeRow(row)"
              >
                删除
              </ElButton>
              </template>
            </template>
          </ElTableColumn>
        </ElTable>
        </div>

        <div class="approval-page__pagination">
          <ElPagination
            :current-page="currentPage"
            :page-size="pageSize"
            :page-sizes="PAGE_SIZE_OPTIONS"
            layout="total, sizes, prev, pager, next, jumper"
            :total="filteredRows.length"
            @size-change="handlePageSizeChange"
            @current-change="handlePageCurrentChange"
          />
        </div>
      </section>
    </PageContent>

    <ElDialog v-model="processVisible" width="min(1180px, 96vw)" destroy-on-close class="approval-page__process-dialog">
      <template #header="{ titleId, titleClass }">
        <div class="approval-page__process-dialog-header">
          <span :id="titleId" :class="titleClass">审批处理</span>
          <DialogPrototypeDoc
            doc-key="policy-change-open-approval-process"
            business-short-name="下发审批"
            sub-dialog-title="说明 — 审批处理"
          />
        </div>
      </template>
      <div class="approval-page__process-layout">
        <div class="approval-page__process-form panel">
          <div class="approval-page__process-panel-head approval-page__process-panel-head--sticky">
            <span class="approval-page__process-panel-title">处理操作</span>
          </div>
          <div class="approval-page__process-form-body">
            <ElForm label-width="88px">
              <ElFormItem label="处理条数">
                <span>{{ processTargets.length }} 条</span>
              </ElFormItem>
              <ElFormItem label="审批结果">
                <ElRadioGroup v-model="processResult">
                  <ElRadio label="同意">同意</ElRadio>
                  <ElRadio label="拒绝">拒绝</ElRadio>
                </ElRadioGroup>
              </ElFormItem>
              <ElFormItem v-if="processResult === '同意' && processHasTimeoutItems" label="超时同意动作" required>
                <div class="approval-page__timeout-action-wrap">
                  <ElRadioGroup v-model="timeoutResolveMode">
                    <ElRadio label="immediate">立即下发</ElRadio>
                    <ElRadio label="scheduled">重新选择时间后下发</ElRadio>
                  </ElRadioGroup>
                  <div class="approval-page__timeout-action-tip">
                    仅对已超时的记录生效，未超时记录仍按原下发方式（期望下发时间）执行。
                  </div>
                </div>
              </ElFormItem>
              <ElFormItem v-if="processResult === '同意' && processHasTimeoutItems && timeoutResolveMode === 'scheduled'" label="重新下发时间" required>
                <ElDatePicker
                  v-model="timeoutResolveScheduleTime"
                  type="datetime"
                  placeholder="选择重新下发时间"
                  format="YYYY-MM-DD HH:mm:ss"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  style="width: 100%"
                />
              </ElFormItem>
              <ElFormItem label="审批备注">
                <ElInput
                  v-model="processRemark"
                  type="textarea"
                  :rows="8"
                  maxlength="128"
                  show-word-limit
                  placeholder="请输入审批备注"
                />
              </ElFormItem>
            </ElForm>
          </div>
        </div>

        <div class="approval-page__process-cmd panel">
          <div class="approval-page__process-panel-head approval-page__process-panel-head--sticky">
            <span class="approval-page__process-panel-title">配置命令</span>
            <div class="approval-page__process-cmd-actions">
              <ElButton size="small" :icon="CopyDocument" @click="copyProcessCommand">复制</ElButton>
              <ElButton size="small" :icon="Download" @click="downloadProcessCommand">下载</ElButton>
            </div>
          </div>
          <div class="approval-page__process-cmd-body">
            <ElInput
              :model-value="processCommandText"
              type="textarea"
              readonly
              :autosize="{ minRows: 18, maxRows: 28 }"
              class="approval-page__process-cmd-text approval-page__process-cmd-text--fill"
            />
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton @click="processVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmProcess">确定</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.policy-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.policy-page :deep(.page-content) {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden !important;
}

.policy-page__placeholder {
  min-height: 360px;
  border: 1px dashed var(--el-border-color);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.approval-page {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow: hidden;
}

.approval-page__process-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.approval-page__process-layout {
  display: flex;
  gap: 16px;
  min-height: min(60vh, 720px);
}

.approval-page__process-form,
.approval-page__process-cmd {
  min-width: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  overflow: hidden;
}

.approval-page__process-form {
  flex: 0 0 360px;
}

.approval-page__process-cmd {
  flex: 1 1 auto;
}

.approval-page__process-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);
}

.approval-page__process-panel-head--sticky {
  position: sticky;
  top: 0;
  z-index: 1;
}

.approval-page__process-panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.approval-page__process-form-body,
.approval-page__process-cmd-body {
  padding: 14px;
}

.approval-page__process-form-body {
  height: 100%;
  overflow: auto;
}

.approval-page__process-cmd-body {
  height: 100%;
}

.approval-page__process-cmd-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.approval-page__process-cmd-text--fill :deep(textarea) {
  font-family: var(--el-font-family-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace);
}

.approval-page__process-cmd-text :deep(.el-textarea__inner) {
  min-height: min(52vh, 620px) !important;
}

.approval-page__timeout-action-wrap {
  width: 100%;
}

.approval-page__timeout-action-tip {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.approval-page__top-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.approval-page__stat-tags-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  flex: 1 1 240px;
  min-width: 0;
}

.approval-page__stat-tags-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.approval-page__stat-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.approval-page__stat-tag {
  cursor: pointer;
  user-select: none;
}

.approval-page__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 12px 14px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border-radius: 8px;
}

.approval-page__filter-input {
  width: 160px;
}

.approval-page__filter-select {
  width: 140px;
}

.approval-page__filter-icon {
  flex-shrink: 0;
}

.approval-page__more-pop {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.approval-page__more-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.approval-page__more-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.approval-page__btn-primary {
  --el-button-bg-color: var(--el-color-primary);
  --el-button-border-color: var(--el-color-primary);
}

.approval-page__btn-reset {
  background: var(--el-bg-color);
  border-color: var(--el-border-color);
  color: var(--el-text-color-primary);
}

.approval-page__table-toolbar {
  padding-bottom: 0;
  flex-shrink: 0;
}

.approval-page__toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.approval-page__toolbar-btns :deep(.el-dropdown) {
  display: inline-flex;
}

.approval-page__toolbar-btns :deep(.el-dropdown .el-button) {
  min-height: 32px;
}

.approval-page__pagination {
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
}

.approval-page__table-container {
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}

.approval-page__exec-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.approval-page__exec-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.3;
}

.approval-page :deep(.is-empty-row td) {
  color: transparent;
}

@media (max-width: 900px) {
  .approval-page__filter-input,
  .approval-page__filter-select {
    width: 100%;
  }

  .approval-page__process-layout {
    flex-direction: column;
    min-height: auto;
  }

  .approval-page__process-form {
    flex-basis: auto;
  }
}
</style>
