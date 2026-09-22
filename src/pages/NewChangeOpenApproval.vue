<script setup lang="ts">
/**
 * 新变更 - 变更审批 页面
 *
 * 4 张彩色统计卡片（大类标签）：全部 | 待我审批 | 我已审批 | 我发起
 * - 全部：流程里与我有关联的审批工单（我发起 / 审批环节含我 / 我已处理）
 * - 统计标签随卡片显隐，两维过滤：
 *   时间状态（距期望下发时间：已超时/即将超时/未超时）、已退回、
 *   审批状态（审批同意/审批拒绝）、执行状态（待下发/执行中/下发成功/下发失败/已取消）
 * - 列表支持导出/删除（选中/当前页/所有）；待审批可撤回
 */
import { ref, computed, watch, onMounted, onUnmounted, type Component } from 'vue'
import {
  ElButton, ElIcon, ElInput, ElSelect, ElOption, ElTable, ElTableColumn, ElTabs, ElTabPane,
  ElTag, ElMessage, ElMessageBox, ElDialog, ElDropdown, ElDropdownMenu,
  ElDropdownItem, ElPagination, ElTooltip,
} from 'element-plus'
import {
  Search, RefreshRight, InfoFilled, Setting, Download, Delete, View, Check,
  RefreshLeft, Promotion, VideoPlay, CircleClose, Refresh, MoreFilled,
} from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import PageContent from '@/components/PageContent.vue'
import NewChangeHeaderActions from '@/components/NewChangeHeaderActions.vue'
import PageDocDialog from '@/components/PageDocDialog.vue'
import WorkbenchOrderDetailDialog from '@/components/WorkbenchOrderDetailDialog.vue'
import {
  useNewChangeOpenManageStore,
  OPEN_STATUS_LABELS,
  ALL_APPROVAL_SOURCES,
  INACTIVE_SOURCES,
  SOURCE_OBJECT_TYPE,
  CURRENT_USER,
  CURRENT_USER_ROLES,
  EXPECT_IMPENDING_MINUTES,
  CHANGE_ACTION_BIGS,
  parseDateTime,
  type OpenManageRecord,
  type ApprovalFlowConfig,
  type ApprovalSource,
  type ChangeActionBig,
  type ChangeObjectType,
} from '@/stores/newChangeOpenManage'

const store = useNewChangeOpenManageStore()

// ── 页面说明（样式结构参考安全策略页面说明） ──
const pageDocTopActions = [
  {
    key: 'workbench-approval-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/workbench-approval-prd.md',
    subDialogTitle: 'PRD查看',
  },
];
const router = useRouter()

const ME = CURRENT_USER
const MY_ROLES = CURRENT_USER_ROLES

// ── 关联判定 ──

function flowOf(row: OpenManageRecord): ApprovalFlowConfig | undefined {
  const flowId = row.flowConfigId
  if (!flowId) return undefined
  return store.flowConfigs.find(f => f.id === flowId)
}

/** 是否进入过审批流程的工单 */
function isScoped(row: OpenManageRecord): boolean {
  return Boolean(row.flowConfigId || row.approvalProgress)
}

/** 是否与我有关联：我发起 / 流程环节含我 / 我处理过 */
function isRelated(row: OpenManageRecord): boolean {
  if (row.initiator === ME) return true
  const flow = flowOf(row)
  if (flow && flow.steps.some(s => store.userInStep(s, ME, MY_ROLES))) return true
  return row.approvalProgress?.stepResults.some(sr => sr.approver === ME && sr.result !== '进行中') ?? false
}

/** 当前步骤是否流转到我 */
function currentStepOnMe(row: OpenManageRecord): boolean {
  if (row.status !== 'pending_approval' || !row.approvalProgress) return false
  const flow = flowOf(row)
  if (!flow) return false
  const step = flow.steps[row.approvalProgress.currentStepIndex]
  return Boolean(step && step.nodeType === '人工审批' && store.userInStep(step, ME, MY_ROLES))
}

function myStepApproved(row: OpenManageRecord, result: '通过' | '拒绝'): boolean {
  return row.approvalProgress?.stepResults.some(sr => sr.approver === ME && sr.result === result) ?? false
}

// ── Tab 与筛选 ──

type TabKey = 'all' | 'todo' | 'done' | 'mine'
/** 工单状态标签键：时间状态 + 审批状态 + 执行状态 */
type StatKey =
  | 'timeout' | 'impending' | 'fresh'   // 时间状态（距期望下发时间）
  | 'agree' | 'reject'                   // 审批状态
  | 'execPending' | 'execSuccess' | 'execFailed' | 'execCancelled' // 执行状态

type ChipTagType = 'danger' | 'warning' | 'success' | 'info'

const activeTab = ref<TabKey>('all')
const activeStat = ref<StatKey | ''>('')
const activeAction = ref<ChangeActionBig | ''>('')
const activeSources = ref<ApprovalSource[]>([])
const activeObjects = ref<ChangeObjectType[]>([])
const keyword = ref('')

const OBJECT_TYPES: ChangeObjectType[] = ['IP', '策略', '事件', '策略对象']

/** 对象类型卡片：多选 toggle，计数按当前 Tab */
function toggleObject(type: ChangeObjectType) {
  activeObjects.value = activeObjects.value.includes(type)
    ? activeObjects.value.filter(t => t !== type)
    : [...activeObjects.value, type]
}

/** 来源标签：多选 toggle，未接入来源不可点 */
function toggleSource(source: ApprovalSource) {
  if (INACTIVE_SOURCES.includes(source)) return
  activeSources.value = activeSources.value.includes(source)
    ? activeSources.value.filter(s => s !== source)
    : [...activeSources.value, source]
}

// ── 工单状态标签（单选 toggle，随 Tab 显隐）──
const STAT_CHIP_META: Record<StatKey, { label: string; tagType: ChipTagType }> = {
  timeout: { label: '已超时', tagType: 'danger' },
  impending: { label: '即将超时', tagType: 'warning' },
  fresh: { label: '未超时', tagType: 'success' },
  agree: { label: '审批同意', tagType: 'success' },
  reject: { label: '审批拒绝', tagType: 'danger' },
  execPending: { label: '待下发', tagType: 'warning' },
  execSuccess: { label: '下发成功', tagType: 'success' },
  execFailed: { label: '下发失败', tagType: 'danger' },
  execCancelled: { label: '已撤销', tagType: 'info' },
}

/** 各 Tab 展示的工单状态标签集合 */
const STAT_CHIPS_BY_TAB: Record<TabKey, StatKey[]> = {
  all: ['timeout', 'impending', 'fresh', 'agree', 'reject', 'execPending', 'execSuccess', 'execFailed', 'execCancelled'],
  todo: ['timeout', 'impending', 'fresh'],
  done: ['agree', 'reject', 'execPending', 'execSuccess', 'execFailed', 'execCancelled'],
  mine: ['timeout', 'impending', 'fresh', 'agree', 'reject', 'execPending', 'execSuccess', 'execFailed', 'execCancelled'],
}

const visibleStatChips = computed(() =>
  STAT_CHIPS_BY_TAB[activeTab.value].map(key => ({ key, ...STAT_CHIP_META[key] })),
)

function selectStat(key: StatKey) {
  activeStat.value = activeStat.value === key ? '' : key
}

watch(activeTab, () => {
  if (activeStat.value && !STAT_CHIPS_BY_TAB[activeTab.value].includes(activeStat.value)) {
    activeStat.value = ''
  }
})

const relatedRows = computed(() => store.openRecords.filter(r => isScoped(r) && isRelated(r)))

/** 待我审批：他人发起、流转到我、待审批 */
const todoBase = computed(() => relatedRows.value.filter(r => r.initiator !== ME && r.status === 'pending_approval' && currentStepOnMe(r)))

/** 我已审批：他人发起、我处理过 */
const doneBase = computed(() => relatedRows.value.filter(r =>
  r.initiator !== ME
  && (myStepApproved(r, '通过') || myStepApproved(r, '拒绝'))
))

/** 我发起 */
const mineBase = computed(() => relatedRows.value.filter(r => r.initiator === ME))

/** 当前 Tab 下的工单候选集（未应用任何筛选） */
function tabBaseRows(): OpenManageRecord[] {
  switch (activeTab.value) {
    case 'todo':
      return todoBase.value
    case 'done':
      return doneBase.value
    case 'mine':
      return mineBase.value
    default:
      return relatedRows.value
  }
}

// ── 期望下发时间口径（审批节点不再卡时间）──

/** 参与期望时间判定的状态：未成功完结且未取消 */
const EXPECT_STATUSES = ['pending_approval', 'approval_agreed', 'pending_deploy', 'executing', 'deploy_failed']

/** 距期望下发时间的超时档位（分钟粒度） */
function expectInfo(row: OpenManageRecord): { kind: '' | 'timeout' | 'impending' | 'fresh'; mins: number | null } {
  const empty = { kind: '', mins: null } as const
  if (!row.expectedIssueAt || !EXPECT_STATUSES.includes(row.status)) return empty
  const deadline = parseDateTime(row.expectedIssueAt)
  if (Number.isNaN(deadline)) return empty
  const diffMs = Date.now() - deadline
  if (diffMs > 0) return { kind: 'timeout', mins: Math.max(1, Math.ceil(diffMs / 60000)) }
  const leftMs = -diffMs
  if (leftMs <= EXPECT_IMPENDING_MINUTES * 60000) return { kind: 'impending', mins: Math.max(1, Math.ceil(leftMs / 60000)) }
  return { kind: 'fresh', mins: null }
}

/** 工单状态标签匹配：时间/审批/执行多维口径 */
function statMatch(row: OpenManageRecord, key: StatKey): boolean {
  if (activeTab.value === 'done') {
    if (key === 'agree') return myStepApproved(row, '通过')
    if (key === 'reject') return myStepApproved(row, '拒绝')
  }
  switch (key) {
    case 'timeout':
      return expectInfo(row).kind === 'timeout'
    case 'impending':
      return expectInfo(row).kind === 'impending'
    case 'fresh':
      return expectInfo(row).kind === 'fresh'
    case 'agree':
      return ['approval_agreed', 'pending_deploy', 'executing', 'deployed', 'deploy_failed'].includes(row.status)
    case 'reject':
      return row.status === 'approval_rejected'
    case 'execPending':
      return row.status === 'approval_agreed' || row.status === 'pending_deploy'
    case 'execSuccess':
      return row.status === 'deployed'
    case 'execFailed':
      return row.status === 'deploy_failed'
    case 'execCancelled':
      return row.status === 'cancelled' || row.status === 'withdrawn'
  }
}

const tabCounts = computed(() => ({
  all: relatedRows.value.length,
  todo: todoBase.value.length,
  done: doneBase.value.length,
  mine: mineBase.value.length,
}))

/** 当前 Tab 下各工单状态标签的数字（未应用筛选的候选集计数） */
const statCounts = computed<Record<StatKey, number>>(() => {
  const rows = tabBaseRows()
  const count = (key: StatKey) => rows.filter(r => statMatch(r, key)).length
  return {
    timeout: count('timeout'),
    impending: count('impending'),
    fresh: count('fresh'),
    agree: count('agree'),
    reject: count('reject'),
    execPending: count('execPending'),
    execSuccess: count('execSuccess'),
    execFailed: count('execFailed'),
    execCancelled: count('execCancelled'),
  }
})

/** 当前 Tab 下各对象类型的计数 */
const objectCounts = computed<Record<ChangeObjectType, number>>(() => {
  const rows = tabBaseRows()
  return {
    IP: rows.filter(r => rowObjectType(r) === 'IP').length,
    '策略': rows.filter(r => rowObjectType(r) === '策略').length,
    '事件': rows.filter(r => rowObjectType(r) === '事件').length,
    '策略对象': rows.filter(r => rowObjectType(r) === '策略对象').length,
  }
})

/** 行对象类型：记录字段优先，回退来源映射 */
function rowObjectType(row: OpenManageRecord): ChangeObjectType {
  return row.objectType ?? (row.source ? SOURCE_OBJECT_TYPE[row.source] : '策略')
}

function rowSource(row: OpenManageRecord): string {
  return row.source ?? flowOf(row)?.source ?? '—'
}

/** 当前 Tab + 全部筛选（工单状态单选 ∩ 动作单选 ∩ 来源多选 ∩ 对象类型多选 ∩ 关键字模糊）后的数据 */
const filteredRows = computed(() => {
  return tabBaseRows().filter(row => {
    if (activeStat.value && !statMatch(row, activeStat.value)) return false
    if (activeAction.value && row.actionBig !== activeAction.value) return false
    if (activeSources.value.length > 0 && !activeSources.value.includes(rowSource(row) as ApprovalSource)) return false
    if (activeObjects.value.length > 0 && !activeObjects.value.includes(rowObjectType(row))) return false
    if (keyword.value.trim()) {
      const kw = keyword.value.trim().toLowerCase()
      const hay = [
        row.orderNumber ?? '',
        row.inputText,
        row.objectName ?? '',
        row.initiator ?? '',
        row.flowConfigName ?? '',
      ].join(' ').toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

/** 全局重置筛选：清空全部标签与关键字 */
function resetAllFilters() {
  activeStat.value = ''
  activeAction.value = ''
  activeSources.value = []
  activeObjects.value = []
  keyword.value = ''
}

// ── 分页与多选 ──
const page = ref(1)
const pageSize = ref(10)
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]
const paginatedRows = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredRows.value.slice(start, start + pageSize.value)
})
const selectedRows = ref<OpenManageRecord[]>([])

watch([activeTab, activeStat, activeAction, activeSources, activeObjects, keyword, pageSize], () => {
  page.value = 1
  selectedRows.value = []
})

// ── 期望下发时间标签（审批节点不再卡时间）──
function expectTagInfo(row: OpenManageRecord): { type: 'danger' | 'warning' | 'success'; text: string } | null {
  const info = expectInfo(row)
  if (info.kind === 'timeout') return { type: 'danger', text: `已超时（${info.mins}分钟）` }
  if (info.kind === 'impending') return { type: 'warning', text: `即将超时（${info.mins}分钟）` }
  if (info.kind === 'fresh') return { type: 'success', text: '未超时' }
  return null
}

/**
 * 当前步骤展示：无审批进度 → 空；最后一步且已完成 → 绿色标签；非最后一步或最后一步未完成 → 橙色标签
 */
function stepCellInfo(row: OpenManageRecord): { text: string; tag: 'success' | 'warning' } {
  const flow = flowOf(row)
  if (!flow || !row.approvalProgress) return { text: '', tag: 'warning' }
  const total = flow.steps.length
  const idx = row.approvalProgress.currentStepIndex
  const allDone = idx >= total
  if (allDone) return { text: `已完成（${total} 步）`, tag: 'success' }
  const step = flow.steps[idx]
  const text = step ? `步骤 ${idx + 1}/${total}：${step.name}` : `已完成（${total} 步）`
  return { text, tag: 'warning' }
}

function currentStepText(row: OpenManageRecord): string {
  return stepCellInfo(row).text
}

// ── 审批操作 ──
const processVisible = ref(false)
const processTarget = ref<OpenManageRecord | null>(null)
const processResult = ref<'通过' | '拒绝'>('通过')
const processRemark = ref('')
const processSubmitting = ref(false)

function openProcess(row: OpenManageRecord) {
  if (row.status !== 'pending_approval') {
    ElMessage.warning('该工单不在待审批状态')
    return
  }
  if (row.initiator === ME) {
    ElMessage.warning('发起人不能审批自己的工单')
    return
  }
  if (!currentStepOnMe(row)) {
    ElMessage.warning('当前步骤的审批人不包含你')
    return
  }
  processTarget.value = row
  processResult.value = '通过'
  processRemark.value = ''
  processVisible.value = true
}

function confirmProcess() {
  if (!processTarget.value || processSubmitting.value) return
  processSubmitting.value = true
  try {
    const result = store.processCurrentStep(processTarget.value.id, processResult.value, ME, processRemark.value)
    if (result.ok) {
      ElMessage.success(processResult.value === '通过' ? '已通过，工单流转至下一步' : '已拒绝')
    } else {
      ElMessage.warning(result.reason)
    }
    processVisible.value = false
    processTarget.value = null
  } finally {
    processSubmitting.value = false
  }
}

function resubmit(row: OpenManageRecord) {
  const result = store.resubmitForApproval(row.id)
  if (result.ok) ElMessage.success('已重新提交审批')
  else ElMessage.warning(result.reason)
}

function withdrawRow(row: OpenManageRecord) {
  void ElMessageBox.confirm('撤销后审批人的待办中将不再显示该工单，可重新提交。确认撤销审批？', '撤销审批', {
    type: 'warning',
    confirmButtonText: '确认撤销',
    cancelButtonText: '再想想',
  }).then(() => {
    const result = store.withdrawApproval(row.id)
    if (result.ok) ElMessage.success('已撤销，工单状态变为已撤销')
    else ElMessage.warning(result.reason)
  }).catch(() => {})
}

function cancelExecution(row: OpenManageRecord) {
  void ElMessageBox.confirm('取消执行后该工单将回到"仅分析"状态，已产生的变更历史记录将被清理。确认取消执行？', '取消执行', {
    type: 'warning',
    confirmButtonText: '确认取消',
    cancelButtonText: '再想想',
  }).then(() => {
    const result = store.cancelExecution(row.id)
    if (result.ok) ElMessage.success('已取消执行，变更历史记录已清理')
    else ElMessage.warning(result.reason)
  }).catch(() => {})
}

/** 执行下发（待下发-时间已过时弹风险提示；重试下发无提示） */
function executeDeploy(row: OpenManageRecord, success: boolean) {
  const run = () => {
    const result = store.executeDeploy(row.id, success, success ? '' : '模拟下发失败：设备连接超时')
    if (result.ok) ElMessage.success(success ? '下发成功' : '下发失败（可重试）')
    else ElMessage.warning(result.reason)
  }
  if (success && row.status === 'approval_agreed' && expectInfo(row).kind === 'timeout') {
    void ElMessageBox.confirm(
      '已超期望下发时间，请确定当前操作是否无风险，确定继续下发吗？',
      '超时下发确认',
      { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' },
    ).then(run).catch(() => {})
    return
  }
  run()
}

/** 发起人是否可撤销（待审批状态即可撤销，撤回/取消统一为撤销） */
function canWithdraw(row: OpenManageRecord): boolean {
  return row.initiator === ME && row.status === 'pending_approval'
}

/** 发起人是否可重新提交（审批拒绝 / 已撤销 / 已退回） */
function canResubmit(row: OpenManageRecord): boolean {
  return row.status === 'approval_rejected' || row.status === 'withdrawn' || row.status === 'timeout_returned'
}

/** 行是否可删除（发起人 + 终结状态 / 未处理的待审批 / 待下发与定时下发中） */
function canDelete(row: OpenManageRecord): boolean {
  if (row.initiator !== ME) return false
  const untouchedPending = row.status === 'pending_approval'
    && !(row.approvalProgress?.stepResults.some(s => s.result !== '进行中') ?? false)
  return row.status === 'approval_rejected'
    || row.status === 'deploy_failed'
    || row.status === 'cancelled'
    || row.status === 'withdrawn'
    || row.status === 'timeout_returned'
    || row.status === 'approval_agreed'
    || row.status === 'pending_deploy'
    || untouchedPending
}

/** 行操作按钮(详情外):前 2 个平铺,其余收进「更多」下拉(设计稿表格规则 8) */
interface RowAction {
  key: string
  label: string
  icon: Component
  type: 'primary' | 'success' | 'warning' | 'danger'
  color: string
  handler: () => void
}

function rowActions(row: OpenManageRecord): RowAction[] {
  const acts: RowAction[] = []
  // 待我审批 / 全部中流转到我的:审批(发起人不能审批自己工单)
  if (row.status === 'pending_approval' && currentStepOnMe(row) && row.initiator !== ME) {
    acts.push({ key: 'approve', label: '审批', icon: Check, type: 'primary', color: 'var(--el-color-primary)', handler: () => openProcess(row) })
  }
  if (canWithdraw(row)) {
    acts.push({ key: 'withdraw', label: '撤销审批', icon: RefreshLeft, type: 'warning', color: 'var(--el-color-warning)', handler: () => withdrawRow(row) })
  }
  if (row.initiator === ME && canResubmit(row)) {
    acts.push({ key: 'resubmit', label: '重新提交', icon: Promotion, type: 'primary', color: 'var(--el-color-primary)', handler: () => resubmit(row) })
  }
  if (row.initiator === ME && row.status === 'approval_agreed') {
    acts.push({ key: 'deploy', label: '执行下发', icon: VideoPlay, type: 'success', color: 'var(--el-color-success)', handler: () => executeDeploy(row, true) })
  }
  if (row.initiator === ME && row.status === 'pending_deploy') {
    acts.push({ key: 'cancel-exec', label: '取消执行', icon: CircleClose, type: 'warning', color: 'var(--el-color-warning)', handler: () => cancelExecution(row) })
  }
  if (row.initiator === ME && row.status === 'deploy_failed') {
    acts.push({ key: 'retry', label: '重试下发', icon: Refresh, type: 'success', color: 'var(--el-color-success)', handler: () => executeDeploy(row, true) })
  }
  if (canDelete(row)) {
    acts.push({ key: 'delete', label: '删除', icon: Delete, type: 'danger', color: 'var(--el-color-danger)', handler: () => deleteRow(row) })
  }
  return acts
}

function deleteRow(row: OpenManageRecord) {
  const isPendingDeploy = row.status === 'approval_agreed' || row.status === 'pending_deploy'
  const message = isPendingDeploy
    ? `还未进行下发操作，确定删除工单「${row.orderNumber ?? row.inputText}」？删除后如需重新开通需重新提交审批。`
    : `确认删除工单「${row.orderNumber ?? row.inputText}」？`
  void ElMessageBox.confirm(message, '删除工单', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  }).then(() => {
    const result = store.deleteApprovalRecord(row.id)
    if (result.ok) ElMessage.success('已删除')
    else ElMessage.warning(result.reason)
  }).catch(() => {})
}

// ── 批量导出 / 删除 ──
type BatchScope = 'selected' | 'page' | 'all'

function batchRows(scope: BatchScope): OpenManageRecord[] {
  if (scope === 'selected') return selectedRows.value
  if (scope === 'page') return paginatedRows.value
  return filteredRows.value
}

async function exportRows(scope: BatchScope) {
  const rows = batchRows(scope)
  if (rows.length === 0) {
    ElMessage.warning('没有可导出的数据')
    return
  }
  const { default: XLSX } = await import('xlsx')
  const data = rows.map(r => ({
    '编号': r.orderNumber ?? '—',
    '工单名称': r.inputText,
    '对象类型': rowObjectType(r),
    '变更动作': r.actionBig ?? '—',
    '对象名称': r.objectName ?? '',
    '来源': rowSource(r),
    '审批流程': r.flowConfigName ?? '—',
    '发起人': r.initiator ?? '—',
    '提交时间': r.submittedAt ?? r.analyzedAt,
    '当前步骤': currentStepText(r),
    '工单状态': rowStatusText(r),
    '期望下发时间': r.expectedIssueAt ?? '—',
  }))
  const ws = XLSX.utils.json_to_sheet(data)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '变更审批')
  XLSX.writeFile(wb, `变更审批-${new Date().toISOString().slice(0, 10)}.xlsx`)
  ElMessage.success(`已导出 ${rows.length} 条工单`)
}

function deleteRows(scope: BatchScope) {
  const rows = batchRows(scope)
  if (rows.length === 0) {
    ElMessage.warning('没有可删除的数据')
    return
  }
  void ElMessageBox.confirm(
    `将删除 ${rows.length} 条工单，不可删除的工单将自动跳过。是否继续？`,
    '批量删除',
    { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
  ).then(() => {
    let ok = 0
    let skipped = 0
    for (const row of rows) {
      const result = store.deleteApprovalRecord(row.id)
      if (result.ok) ok += 1
      else skipped += 1
    }
    selectedRows.value = []
    ElMessage.success(`删除完成：成功 ${ok} 条，跳过 ${skipped} 条`)
  }).catch(() => {})
}

// ── 状态展示 ──
function statusLabel(status: string): string {
  return (OPEN_STATUS_LABELS as Record<string, string>)[status] ?? status
}

function statusTagType(status: string): 'warning' | 'success' | 'danger' | 'info' {
  const map: Record<string, 'warning' | 'success' | 'danger' | 'info'> = {
    pending_approval: 'warning',
    approval_agreed: 'success',
    approval_rejected: 'danger',
    pending_deploy: 'info',
    executing: 'warning',
    deployed: 'success',
    deploy_failed: 'danger',
    cancelled: 'info',
    withdrawn: 'info',
    timeout_returned: 'info',
  }
  return map[status] ?? 'info'
}

/** 工单状态展示文本（退回即审批拒绝，不再区分） */
function rowStatusText(row: OpenManageRecord): string {
  return statusLabel(row.status)
}

function rowStatusType(row: OpenManageRecord): 'warning' | 'success' | 'danger' | 'info' {
  return statusTagType(row.status)
}

/** 审批备注：只回显最新一条（新的覆盖旧的），无备注返回 null */
function latestRemark(row: OpenManageRecord): { approver: string; remark: string } | null {
  const list = (row.approvalProgress?.stepResults ?? [])
    .filter(s => s.nodeType === '人工审批' && s.approver && s.remark?.trim())
  const last = list[list.length - 1]
  if (!last) return null
  return { approver: last.approver, remark: last.remark!.trim() }
}

// ── 配置管理 ──
function goApprovalConfig() {
  void router.push('/new-change/approval-config')
}

// ── 工单详情弹窗 ──
const detailVisible = ref(false)
const detailRow = ref<OpenManageRecord | null>(null)

function openDetail(row: OpenManageRecord) {
  detailRow.value = row
  detailVisible.value = true
}

/** 详情弹窗底部回显的操作（与操作列一致，点击后关闭弹窗执行） */
const detailActions = computed<Array<{ label: string; type: 'primary' | 'warning' | 'danger' | 'success'; run: () => void }>>(() => {
  const row = detailRow.value
  if (!row) return []
  const acts: Array<{ label: string; type: 'primary' | 'warning' | 'danger' | 'success'; run: () => void }> = []
  if (row.status === 'pending_approval' && currentStepOnMe(row) && row.initiator !== ME) {
    acts.push({ label: '审批', type: 'primary', run: () => { detailVisible.value = false; openProcess(row) } })
  }
  if (canWithdraw(row)) {
    acts.push({ label: '撤销审批', type: 'warning', run: () => { detailVisible.value = false; withdrawRow(row) } })
  }
  if (row.initiator === ME && canResubmit(row)) {
    acts.push({ label: '重新提交', type: 'primary', run: () => { detailVisible.value = false; resubmit(row) } })
  }
  if (row.initiator === ME && row.status === 'approval_agreed') {
    acts.push({ label: '执行下发', type: 'success', run: () => { detailVisible.value = false; executeDeploy(row, true) } })
  }
  if (row.initiator === ME && row.status === 'pending_deploy') {
    acts.push({ label: '取消执行', type: 'warning', run: () => { detailVisible.value = false; cancelExecution(row) } })
  }
  if (row.initiator === ME && row.status === 'deploy_failed') {
    acts.push({ label: '重试下发', type: 'success', run: () => { detailVisible.value = false; executeDeploy(row, true) } })
  }
  if (canDelete(row)) {
    acts.push({ label: '删除', type: 'danger', run: () => { detailVisible.value = false; deleteRow(row) } })
  }
  return acts
})

// ── 生命周期：表格高度自适应 + 定时下发到期巡检 ──
const policyTableContainerRef = ref<HTMLElement | null>(null)
const tableMaxHeight = ref<number | string>(400)
let tableResizeObserver: ResizeObserver | null = null
let scheduledTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  store.checkScheduledDeploys()
  store.checkTimeouts()
  scheduledTimer = setInterval(() => {
    store.checkScheduledDeploys()
    store.checkTimeouts()
  }, 60 * 1000)
  if (policyTableContainerRef.value) {
    tableResizeObserver = new ResizeObserver((entries) => {
      const ent = entries[0]
      if (ent?.contentRect?.height) tableMaxHeight.value = Math.floor(ent.contentRect.height)
    })
    tableResizeObserver.observe(policyTableContainerRef.value)
  }
})
onUnmounted(() => {
  if (scheduledTimer) clearInterval(scheduledTimer)
  if (tableResizeObserver) tableResizeObserver.disconnect()
})
</script>

<template>
  <section class="new-change-page">
    <PageHeader title="变更审批" subtitle="策略开通下发审批管理" variant="simple">
      <template #actions>
        <NewChangeHeaderActions />
        <ElDropdown trigger="click" @command="goApprovalConfig">
          <ElButton size="small" :icon="Setting">配置管理</ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="/new-change/approval-config">审批流程配置</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <PageDocDialog
          doc-url="/docs/pages/dialogs/new-change-open-approval.md"
          business-short-name="新变更"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
          :top-actions="pageDocTopActions"
        />
      </template>
    </PageHeader>

    <PageContent>
      <!-- 4 Tab（标签显示数量） -->
      <ElTabs v-model="activeTab" class="approval-tabs">
        <ElTabPane name="all">
          <template #label>全部({{ tabCounts.all }})</template>
        </ElTabPane>
        <ElTabPane name="todo">
          <template #label>待我审批({{ tabCounts.todo }})</template>
        </ElTabPane>
        <ElTabPane name="done">
          <template #label>我已审批({{ tabCounts.done }})</template>
        </ElTabPane>
        <ElTabPane name="mine">
          <template #label>我发起({{ tabCounts.mine }})</template>
        </ElTabPane>
      </ElTabs>

      <!-- 筛选标签：对象类型（多选）/ 工单状态（单选）/ 变更动作（单选）/ 来源（多选，未接入置灰） -->
      <div class="tag-panel">
        <div class="tag-row">
          <span class="tag-row__prefix">对象类型</span>
          <ElTag
            v-for="type in OBJECT_TYPES"
            :key="type"
            class="stat-chip"
            :class="{ 'stat-chip--active': activeObjects.includes(type) }"
            :type="activeObjects.includes(type) ? 'primary' : 'info'"
            :effect="activeObjects.includes(type) ? 'dark' : 'plain'"
            @click="toggleObject(type)"
          >{{ type }}({{ objectCounts[type] }})</ElTag>
        </div>
        <div class="tag-row">
          <span class="tag-row__prefix">工单状态</span>
          <ElTag
            v-for="chip in visibleStatChips"
            :key="chip.key"
            class="stat-chip"
            :class="{ 'stat-chip--active': activeStat === chip.key }"
            :type="activeStat === chip.key ? chip.tagType : 'info'"
            :effect="activeStat === chip.key ? 'dark' : 'plain'"
            @click="selectStat(chip.key)"
          >{{ chip.label }}({{ statCounts[chip.key] }})</ElTag>
        </div>
        <div class="tag-row">
          <span class="tag-row__prefix">变更动作</span>
          <ElTag
            v-for="a in CHANGE_ACTION_BIGS"
            :key="a"
            class="stat-chip"
            :class="{ 'stat-chip--active': activeAction === a }"
            :type="activeAction === a ? 'primary' : 'info'"
            :effect="activeAction === a ? 'dark' : 'plain'"
            @click="activeAction = activeAction === a ? '' : a"
          >{{ a }}</ElTag>
        </div>
        <div class="tag-row">
          <span class="tag-row__prefix">来源</span>
          <ElTag
            v-for="s in ALL_APPROVAL_SOURCES"
            :key="s"
            class="stat-chip"
            :class="{ 'stat-chip--active': activeSources.includes(s), 'stat-chip--disabled': INACTIVE_SOURCES.includes(s) }"
            :type="activeSources.includes(s) ? 'success' : 'info'"
            :effect="activeSources.includes(s) ? 'dark' : 'plain'"
            @click="toggleSource(s)"
          >{{ s }}</ElTag>
        </div>
      </div>

      <!-- 列表操作区：导出/删除 + 右上角关键字模糊搜索 + 全局重置 -->
      <div class="table-toolbar">
        <div class="policy-open__toolbar-btns">
          <ElTooltip content="导出" placement="top">
            <ElDropdown trigger="click" @command="(scope: BatchScope) => void exportRows(scope)">
              <ElButton type="primary" size="small"><ElIcon><Download /></ElIcon></ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="selected" :disabled="selectedRows.length === 0">选中</ElDropdownItem>
                  <ElDropdownItem command="page">当前页</ElDropdownItem>
                  <ElDropdownItem command="all">所有</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </ElTooltip>
          <ElTooltip content="删除" placement="top">
            <ElDropdown trigger="click" @command="(scope: BatchScope) => deleteRows(scope)">
              <ElButton type="danger" size="small"><ElIcon><Delete /></ElIcon></ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="selected" :disabled="selectedRows.length === 0">选中</ElDropdownItem>
                  <ElDropdownItem command="page">当前页</ElDropdownItem>
                  <ElDropdownItem command="all">所有</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </ElTooltip>
        </div>
        <div class="table-toolbar__right">
          <ElInput
            v-model="keyword"
            placeholder="编号/工单名称/对象名称/发起人/审批流程名"
            clearable
            size="small"
            style="width: 260px"
            :prefix-icon="Search"
          />
          <ElTooltip content="重置筛选" placement="top">
            <ElButton size="small" @click="resetAllFilters"><ElIcon><RefreshRight /></ElIcon></ElButton>
          </ElTooltip>
        </div>
      </div>

      <!-- 审批列表（列表样式对齐安全策略页） -->
      <div ref="policyTableContainerRef" class="policy-table-container">
        <ElTable
          :data="paginatedRows"
          :max-height="tableMaxHeight"
          border
          stripe
          size="small"
          @selection-change="rows => { selectedRows = rows }"
        >
          <ElTableColumn type="selection" width="44" fixed="left" align="center" />
        <ElTableColumn prop="orderNumber" label="编号" width="150">
          <template #default="{ row }">{{ row.orderNumber ?? '—' }}</template>
        </ElTableColumn>
        <ElTableColumn prop="inputText" label="工单名称" min-width="150" show-overflow-tooltip />
        <ElTableColumn label="对象类型" width="90">
          <template #default="{ row }">{{ rowObjectType(row) }}</template>
        </ElTableColumn>
        <ElTableColumn label="变更动作" width="80">
          <template #default="{ row }">{{ row.actionBig ?? '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="对象名称" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ row.objectName ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="来源" width="140">
          <template #default="{ row }">{{ rowSource(row) }}</template>
        </ElTableColumn>
        <ElTableColumn label="审批流程" width="150">
          <template #default="{ row }">{{ row.flowConfigName ?? '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="发起人" width="140">
          <template #default="{ row }">
            <div class="initiator-cell">
              <span class="initiator-cell__name">{{ row.initiator ?? '—' }}</span>
              <span class="initiator-cell__time">{{ row.submittedAt ?? row.analyzedAt }}</span>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="当前步骤" width="150">
          <template #default="{ row }">
            <ElTag v-if="stepCellInfo(row).text" :type="stepCellInfo(row).tag" size="small">{{ stepCellInfo(row).text }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="工单状态" width="120">
          <template #default="{ row }">
            <ElTag :type="rowStatusType(row)" size="small">{{ rowStatusText(row) }}</ElTag>
            <p v-if="latestRemark(row)" class="approval-remarks__line">{{ latestRemark(row)!.approver }}：{{ latestRemark(row)!.remark }}</p>
          </template>
        </ElTableColumn>
        <ElTableColumn label="期望下发时间" width="150">
          <template #default="{ row }">
            <div class="expect-cell">
              <ElTag v-if="expectTagInfo(row)" :type="expectTagInfo(row)!.type" size="small">{{ expectTagInfo(row)!.text }}</ElTag>
              <span class="expect-cell__time">{{ row.expectedIssueAt ?? '—' }}</span>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <div class="op-cell">
              <ElTooltip content="详情" placement="top"><ElButton type="primary" text size="small" @click="openDetail(row)"><ElIcon><View /></ElIcon></ElButton></ElTooltip>
              <template v-for="act in rowActions(row).slice(0, 2)" :key="act.key">
                <ElTooltip :content="act.label" placement="top">
                  <ElButton :type="act.type" text size="small" @click="act.handler()"><ElIcon><component :is="act.icon" /></ElIcon></ElButton>
                </ElTooltip>
              </template>
              <!-- 操作大于 3 个:收进「更多」下拉(设计稿表格规则 8) -->
              <ElDropdown v-if="rowActions(row).length > 2" trigger="click" @click.stop>
                <ElTooltip content="更多" placement="top"><ElButton type="primary" text size="small"><ElIcon><MoreFilled /></ElIcon></ElButton></ElTooltip>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem v-for="act in rowActions(row).slice(2)" :key="act.key" @click="act.handler()">
                      <span :style="{ color: act.color }">{{ act.label }}</span>
                    </ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      </div>

      <div v-if="filteredRows.length === 0" class="empty-state">
        <p>暂无审批工单</p>
      </div>

      <div v-if="filteredRows.length > 0" class="table-pagination">
        <ElPagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="PAGE_SIZE_OPTIONS"
          :total="filteredRows.length"
          layout="total, sizes, prev, pager, next"
          background
          size="small"
        />
      </div>
    </PageContent>

    <!-- 审批弹窗 -->
    <ElDialog v-model="processVisible" title="审批处理" width="480px">
      <div class="process-form">
        <div class="process-row">
          <label>审批结果：</label>
          <ElSelect v-model="processResult" style="width:140px">
            <ElOption label="通过" value="通过" />
            <ElOption label="拒绝" value="拒绝" />
          </ElSelect>
        </div>
        <div class="process-row">
          <label>审批备注：</label>
          <ElInput v-model="processRemark" type="textarea" :rows="3" placeholder="请输入审批备注" />
        </div>
      </div>
      <template #footer>
        <ElButton size="small" @click="processVisible = false">取消</ElButton>
        <ElButton size="small" type="primary" :loading="processSubmitting" @click="confirmProcess">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 工单详情弹窗 -->
    <WorkbenchOrderDetailDialog v-model="detailVisible" :record="detailRow" :actions="detailActions" />
  </section>
</template>

<style scoped>
.new-change-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* 页面内容区受限高：列表区域铺满，表格内部滚动，翻页器固定在底部（对齐 NAT 下发页） */
.new-change-page :deep(.page-content) {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden !important;
}

/* ── 4 Tab ── */
.approval-tabs {
  flex-shrink: 0;
  margin-bottom: 4px;
}

/* ── 对象类型卡片（计数按当前 Tab，多选 toggle）── */

/* ── 三组筛选标签（对象类型 / 工单状态 / 变更动作 / 来源）── */
.tag-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  margin-bottom: 12px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border: 1px solid var(--el-border-color-lighter, #dcdfe6);
  border-radius: 8px;
  flex-shrink: 0;
}

.tag-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tag-row__prefix {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
  min-width: 64px;
}

.stat-chip {
  cursor: pointer;
}

.stat-chip--disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

/* 查询过滤区（分区样式对齐 NAT 下发页） */
.query-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0 0 12px;
  padding: 12px 14px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border-radius: 8px;
  flex-shrink: 0;
}

/* 列表操作按钮组（对齐安全策略页工具栏） */
.policy-open__toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  flex-shrink: 0;
}

.table-toolbar__right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.step-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.initiator-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.4;
}

.initiator-cell__name {
  font-weight: 500;
}

.initiator-cell__time {
  font-size: 12px;
  color: var(--color-text-soft);
}

.approval-remarks {
  margin-top: 4px;
}

.approval-remarks__line {
  font-size: 12px;
  color: var(--color-text-soft);
  line-height: 1.5;
  margin: 0;
}

.expect-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.expect-cell__time {
  font-size: 12px;
  color: var(--color-text-soft);
}

.empty-state {
  text-align: center;
  padding: 32px;
  color: var(--color-text-soft);
  font-size: 13px;
  flex-shrink: 0;
}

.text-soft {
  color: var(--color-text-soft);
}

.process-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.process-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.process-row label {
  font-size: 13px;
  font-weight: 500;
  flex-shrink: 0;
  width: 80px;
}
</style>
