<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox, type UploadFile } from 'element-plus';
import { Download, Filter, Plus, QuestionFilled, Upload } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PolicyChangeHeaderBreadcrumb from '@/components/PolicyChangeHeaderBreadcrumb.vue';
import PolicyChangeHeaderActions from '@/components/PolicyChangeHeaderActions.vue';
import PolicyChangeInheritancePrototypeDoc from '@/components/PolicyChangeInheritancePrototypeDoc.vue';
import TimeFilterBar from '@/components/TimeFilterBar.vue';

type HitType = 'exact' | 'range' | 'inherit' | 'nat';
type MigrateMode = 'copy' | 'replace';
type TaskExecStatus = 'pending' | 'in-progress' | 'completed';
type TaskResultStatus = 'success' | 'failed';
type TaskStatFilter = 'all' | 'pending' | 'completed' | 'in-progress';
type HitStatFilter = 'all' | 'exact' | 'range' | 'inherit';
type ScopeType = 'selected' | 'all' | 'page';

let xlsxModulePromise: Promise<typeof import('xlsx')> | null = null;

function loadXlsx() {
  if (!xlsxModulePromise) {
    xlsxModulePromise = import('xlsx');
  }
  return xlsxModulePromise;
}

interface InheritanceRow {
  id: string;
  firewall: string;
  policyName: string;
  policyId: string;
  hitTypes: HitType[];
  hitPath: string;
  src: string;
  dst: string;
  service: string;
  action: '允许' | '拒绝';
  risk: '低' | '中' | '高';
  migratable: boolean;
  blockReason?: string;
}

interface InheritanceTask {
  id: string;
  checkObject: string;
  matchModes: string[];
  migrateMode: MigrateMode;
  migrateObject: string;
  remark: string;
  createdAt: string;
  execStartAt: string;
  execStatus: TaskExecStatus;
  resultStatus: TaskResultStatus;
  executePolicyCount: number;
  successCount: number;
  failedCount: number;
  executeErrorInfo: string;
  started: boolean;
  hitRows: InheritanceRow[];
}

const CHECK_OBJECT_TOOLTIP = '支持单IP和IP/掩码输入';
const MIGRATE_TARGET_TOOLTIP = '支持单IP和IP/掩码输入';
const MIGRATE_MODE_TOOLTIP_LINES = [
  '复制：保留原策略，同时新增继承IP的策略。',
  '替换：用继承IP替换原IP，原IP不再保留。',
];
const PAGE_SIZE = 10;
const DETAIL_DEFAULT_ROWS = 10;

type TaskTableRow = (InheritanceTask & { __empty: false }) | ({ __empty: true } & Partial<InheritanceTask>);
type DetailTableRow = (InheritanceRow & { __empty: false }) | ({ __empty: true } & Partial<InheritanceRow>);

const dateRange = ref<[Date, Date] | null>(null);
const statFilter = ref<TaskStatFilter>('all');
const taskQuery = reactive({
  checkObject: '',
  migrateObject: '',
  migrateMode: '',
  status: '',
  keyword: '',
});
const moreFilterVisible = ref(false);

const addDialogVisible = ref(false);
const addForm = reactive({
  checkObject: '',
  matchModes: ['仅策略', '含继承命中'] as string[],
  remark: '',
});
const MATCH_MODE_OPTIONS = ['仅策略', '含NAT', '含继承命中'];
const MATCH_MODE_TOOLTIP_LINES = [
  '仅策略：仅检索策略本体直接命中结果。',
  '含NAT：在策略命中基础上，追加NAT相关命中。',
  '含继承命中：纳入地址对象组、引用链等继承关系命中。',
];

const selectedTaskIds = ref<string[]>([]);
const currentPage = ref(1);

const mockHitRows: InheritanceRow[] = [
  {
    id: 'H-1001',
    firewall: 'FW-财务核心区-01',
    policyName: '财务系统-办公区数据库访问策略-生产环境',
    policyId: 'P-1001',
    hitTypes: ['exact', 'inherit'],
    hitPath: '源对象10.10.1.10 -> 地址组FinanceSrc -> 策略P-1001',
    src: '10.10.1.10',
    dst: '172.16.20.18',
    service: 'TCP_3306',
    action: '允许',
    risk: '中',
    migratable: true,
  },
  {
    id: 'H-1002',
    firewall: 'FW-中间件区-02',
    policyName: '办公区到中间件区访问策略',
    policyId: 'P-1002',
    hitTypes: ['range'],
    hitPath: '10.10.1.10 属于 10.10.1.0/24 -> 策略P-1002',
    src: '10.10.1.0/24',
    dst: '172.16.2.0/24',
    service: 'TCP_8080',
    action: '允许',
    risk: '低',
    migratable: false,
    blockReason: '目标设备域不一致',
  },
  {
    id: 'H-1003',
    firewall: 'FW-核心网段-01',
    policyName: '运维区到核心网段维护通道策略',
    policyId: 'P-1003',
    hitTypes: ['inherit', 'nat'],
    hitPath: '对象组OpsHosts -> NAT对象NAT_OPS -> 策略P-1003',
    src: '192.168.10.0/24',
    dst: '10.1.8.0/24',
    service: 'TCP_22',
    action: '允许',
    risk: '高',
    migratable: true,
  },
  {
    id: 'H-1004',
    firewall: 'FW-灰度链路-01',
    policyName: '历史灰度策略-备用链路',
    policyId: 'P-1004',
    hitTypes: ['range'],
    hitPath: '10.10.1.10 命中范围策略P-1004',
    src: '10.10.1.0/24',
    dst: '172.16.30.10',
    service: 'TCP_443',
    action: '拒绝',
    risk: '中',
    migratable: true,
  },
];

const tasks = ref<InheritanceTask[]>([
  {
    id: 'INH-20260429-001',
    checkObject: '192.168.10.15',
    matchModes: ['仅策略', '含继承命中'],
    migrateMode: 'copy',
    migrateObject: '192.168.20.15',
    remark: '核心资产迁移批次A',
    createdAt: '2026-04-29 09:20:11',
    execStartAt: '2026-04-29 09:33:50',
    execStatus: 'completed',
    resultStatus: 'success',
    executePolicyCount: 8,
    successCount: 8,
    failedCount: 0,
    executeErrorInfo: '',
    started: true,
    hitRows: mockHitRows,
  },
  {
    id: 'INH-20260429-002',
    checkObject: '192.168.10.0/24',
    matchModes: ['仅策略', '含NAT', '含继承命中'],
    migrateMode: 'replace',
    migrateObject: '192.168.30.0/24',
    remark: '替换模式验证',
    createdAt: '2026-04-29 10:12:39',
    execStartAt: '2026-04-29 10:18:03',
    execStatus: 'completed',
    resultStatus: 'failed',
    executePolicyCount: 10,
    successCount: 7,
    failedCount: 3,
    executeErrorInfo: '防火墙不允许策略下发',
    started: true,
    hitRows: mockHitRows,
  },
  {
    id: 'INH-20260429-003',
    checkObject: '10.1.8.15',
    matchModes: ['仅策略', '含继承命中'],
    migrateMode: 'copy',
    migrateObject: '10.1.9.15',
    remark: '草稿任务待发起',
    createdAt: '2026-04-29 11:02:00',
    execStartAt: '',
    execStatus: 'pending',
    resultStatus: 'success',
    executePolicyCount: 0,
    successCount: 0,
    failedCount: 0,
    executeErrorInfo: '',
    started: false,
    hitRows: mockHitRows,
  },
]);

const statCounts = computed(() => ({
  all: tasks.value.length,
  pending: tasks.value.filter((task) => task.execStatus === 'pending').length,
  completed: tasks.value.filter((task) => task.execStatus === 'completed').length,
  inProgress: tasks.value.filter((task) => task.execStatus === 'in-progress').length,
}));

function withinDateRange(text: string) {
  if (!dateRange.value || !text) return true;
  const ts = Date.parse(text.replace(/-/g, '/'));
  if (Number.isNaN(ts)) return true;
  const [start, end] = dateRange.value;
  return ts >= start.getTime() && ts <= end.getTime();
}

const filteredTasks = computed(() => {
  const checkObject = taskQuery.checkObject.trim();
  const migrateObject = taskQuery.migrateObject.trim();
  const keyword = taskQuery.keyword.trim();
  return tasks.value.filter((task) => {
    if (statFilter.value === 'pending' && task.execStatus !== 'pending') return false;
    if (statFilter.value === 'completed' && task.execStatus !== 'completed') return false;
    if (statFilter.value === 'in-progress' && task.execStatus !== 'in-progress') return false;
    if (taskQuery.migrateMode && task.migrateMode !== taskQuery.migrateMode) return false;
    if (taskQuery.status) {
      if (taskQuery.status === '待执行' && task.execStatus !== 'pending') return false;
      if (taskQuery.status === '进行中' && task.execStatus !== 'in-progress') return false;
      if (taskQuery.status === '已完成' && task.execStatus !== 'completed') return false;
    }
    if (!withinDateRange(task.createdAt)) return false;
    if (checkObject && !task.checkObject.includes(checkObject)) return false;
    if (migrateObject && !task.migrateObject.includes(migrateObject)) return false;
    if (keyword) {
      const blob = [task.id, task.checkObject, task.remark, task.matchModes.join(','), task.migrateObject].join(' ');
      if (!blob.includes(keyword)) return false;
    }
    return true;
  });
});

const pagedTasks = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE;
  return filteredTasks.value.slice(start, start + PAGE_SIZE);
});

const pagedTaskTableRows = computed<TaskTableRow[]>(() => {
  const out: TaskTableRow[] = pagedTasks.value.map((task) => ({ ...task, __empty: false as const }));
  while (out.length < PAGE_SIZE) out.push({ __empty: true });
  return out;
});

const exportMenuItems = [
  { label: '选中', value: 'selected' as ScopeType },
  { label: '所有', value: 'all' as ScopeType },
  { label: '当前页', value: 'page' as ScopeType },
];

function taskExecStatusLabel(task: InheritanceTask) {
  if (task.execStatus === 'pending') return '待执行';
  if (task.execStatus === 'in-progress') return '进行中';
  return '已完成';
}

function onTaskSelectionChange(rows: TaskTableRow[]) {
  selectedTaskIds.value = rows.filter((row) => !row.__empty).map((row) => String(row.id));
}

function taskRowClassName({ row }: { row: TaskTableRow }) {
  return row.__empty ? 'is-empty-row' : '';
}

function selectableTaskRow(row: TaskTableRow) {
  return !row.__empty;
}

function resetQuery() {
  taskQuery.checkObject = '';
  taskQuery.migrateObject = '';
  taskQuery.migrateMode = '';
  taskQuery.status = '';
  taskQuery.keyword = '';
}

function isIpLike(value: string) {
  if (!value.trim()) return false;
  const text = value.trim();
  return (
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(text) ||
    /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/.test(text)
  );
}

function createNowText() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function onAddTask() {
  const checkObject = addForm.checkObject.trim();
  if (!isIpLike(checkObject)) {
    ElMessage.warning('请填写合法的检查对象（单IP或IP/掩码）');
    return;
  }
  if (!addForm.matchModes.length) {
    ElMessage.warning('请至少选择一个匹配模式');
    return;
  }
  if (addForm.remark.length > 128) {
    ElMessage.warning('备注不能超过128个字符');
    return;
  }
  const nowText = createNowText();
  const id = `INH-${Date.now()}`;
  tasks.value.unshift({
    id,
    checkObject,
    matchModes: [...addForm.matchModes],
    migrateMode: 'copy',
    migrateObject: '',
    remark: addForm.remark.trim(),
    createdAt: nowText,
    execStartAt: '',
    execStatus: 'pending',
    resultStatus: 'success',
    executePolicyCount: 0,
    successCount: 0,
    failedCount: 0,
    executeErrorInfo: '',
    started: false,
    hitRows: mockHitRows,
  });
  addDialogVisible.value = false;
  addForm.checkObject = '';
  addForm.matchModes = ['仅策略', '含继承命中'];
  addForm.remark = '';
  ElMessage.success('已创建继承任务');
}

async function downloadImportTemplate() {
  const XLSX = await loadXlsx();
  const rows = [
    ['检查对象', '备注'],
    ['192.168.10.15', '单IP检查示例'],
    ['192.168.10.0/24', '网段检查示例'],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, '策略继承导入模板');
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '策略继承导入模板.xlsx';
  link.click();
  URL.revokeObjectURL(url);
}

async function onImportChange(file: UploadFile) {
  const XLSX = await loadXlsx();
  const raw = file.raw;
  if (!raw) return;
  const data = await raw.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    ElMessage.warning('未读取到导入数据');
    return;
  }
  const sheet = workbook.Sheets[firstSheet];
  if (!sheet) {
    ElMessage.warning('导入工作表为空');
    return;
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  let created = 0;
  for (const row of rows) {
    const checkObject = String(row['检查对象'] ?? '').trim();
    const remark = String(row['备注'] ?? '').trim();
    if (!isIpLike(checkObject)) continue;
    const id = `INH-${Date.now()}-${created}`;
    tasks.value.unshift({
      id,
      checkObject,
      matchModes: ['仅策略'],
      migrateMode: 'copy',
      migrateObject: '',
      remark,
      createdAt: createNowText(),
      execStartAt: '',
      execStatus: 'pending',
      resultStatus: 'success',
      executePolicyCount: 0,
      successCount: 0,
      failedCount: 0,
      executeErrorInfo: '',
      started: false,
      hitRows: mockHitRows,
    });
    created += 1;
  }
  ElMessage.success(`导入完成，共新增 ${created} 条任务`);
}

function collectExportRows(scope: ScopeType) {
  if (scope === 'selected') {
    return tasks.value.filter((task) => selectedTaskIds.value.includes(task.id));
  }
  if (scope === 'page') {
    return pagedTasks.value;
  }
  return filteredTasks.value;
}

async function onExport(scope: ScopeType) {
  const list = collectExportRows(scope);
  if (!list.length) {
    ElMessage.warning('当前无可导出的任务');
    return;
  }
  const XLSX = await loadXlsx();
  const rows = list.map((task) => ({
    检查对象: task.checkObject,
    匹配方式: task.matchModes.join('，'),
    迁移模式: task.migrateMode === 'copy' ? '复制' : '替换',
    迁移对象: task.migrateObject,
    创建时间: task.createdAt,
    执行发起时间: task.execStartAt,
    执行状态: taskExecStatusLabel(task),
    执行策略数: task.executePolicyCount,
    成功数: task.successCount,
    失败数: task.failedCount,
  }));
  const sheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, '策略继承任务');
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `策略继承任务-${scope}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

function onExportCommand(command: unknown) {
  void onExport(command as ScopeType);
}

async function onDeleteTask(task: InheritanceTask) {
  try {
    await ElMessageBox.confirm(`确认删除任务 ${task.id} 吗？删除后不可恢复。`, '删除确认', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning',
    });
    tasks.value = tasks.value.filter((row) => row.id !== task.id);
    ElMessage.success('任务已删除');
  } catch {
    // User cancelled the confirmation dialog.
  }
}

const detailVisible = ref(false);
const detailTask = ref<InheritanceTask | null>(null);
const detailQuery = reactive({ keyword: '', policyId: '', src: '', dst: '' });
const detailHitFilter = ref<HitStatFilter>('all');
const detailSelectedIds = ref<string[]>([]);

function openTaskDetail(task: InheritanceTask) {
  detailTask.value = JSON.parse(JSON.stringify(task)) as InheritanceTask;
  detailVisible.value = true;
  detailHitFilter.value = 'all';
  detailQuery.keyword = '';
  detailQuery.policyId = '';
  detailQuery.src = '';
  detailQuery.dst = '';
  detailSelectedIds.value = [];
}

function onEditTask(task: InheritanceTask) {
  if (task.started) {
    ElMessage.warning('已发起任务不可编辑');
    return;
  }
  openTaskDetail(task);
}

const detailReadonly = computed(() => Boolean(detailTask.value?.started));

const detailStats = computed(() => {
  const rows = detailTask.value?.hitRows ?? [];
  return {
    total: rows.length,
    exact: rows.filter((row) => row.hitTypes.includes('exact')).length,
    range: rows.filter((row) => row.hitTypes.includes('range')).length,
    inherit: rows.filter((row) => row.hitTypes.includes('inherit')).length,
  };
});

const detailFilteredRows = computed(() => {
  const rows = detailTask.value?.hitRows ?? [];
  return rows.filter((row) => {
    if (detailHitFilter.value === 'exact' && !row.hitTypes.includes('exact')) return false;
    if (detailHitFilter.value === 'range' && !row.hitTypes.includes('range')) return false;
    if (detailHitFilter.value === 'inherit' && !row.hitTypes.includes('inherit')) return false;
    if (detailQuery.policyId.trim() && !row.policyId.includes(detailQuery.policyId.trim())) return false;
    if (detailQuery.src.trim() && !row.src.includes(detailQuery.src.trim())) return false;
    if (detailQuery.dst.trim() && !row.dst.includes(detailQuery.dst.trim())) return false;
    if (detailQuery.keyword.trim()) {
      const blob = [row.policyName, row.policyId, row.hitPath, row.service].join(' ');
      if (!blob.includes(detailQuery.keyword.trim())) return false;
    }
    return true;
  });
});

const detailTableRows = computed<DetailTableRow[]>(() => {
  const out: DetailTableRow[] = detailFilteredRows.value.map((row) => ({ ...row, __empty: false as const }));
  while (out.length < DETAIL_DEFAULT_ROWS) out.push({ __empty: true });
  return out;
});

function onDetailSelectionChange(rows: DetailTableRow[]) {
  detailSelectedIds.value = rows.filter((row) => !row.__empty).map((row) => String(row.id));
}

function detailRowClassName({ row }: { row: DetailTableRow }) {
  return row.__empty ? 'is-empty-row' : '';
}

function selectableDetailRow(row: DetailTableRow) {
  return !row.__empty;
}

function hitTypeTagType(type: HitType) {
  if (type === 'exact') return 'success';
  if (type === 'range') return 'warning';
  if (type === 'inherit') return 'info';
  return 'danger';
}

function resolveHitTypeLabel(type: HitType) {
  if (type === 'exact') return '精确命中';
  if (type === 'range') return '范围命中';
  if (type === 'inherit') return '继承命中';
  return 'NAT命中';
}

function riskTagType(risk: InheritanceRow['risk']) {
  if (risk === '高') return 'danger';
  if (risk === '中') return 'warning';
  return 'success';
}

const scoreReportVisible = ref(false);
const scoreReportRow = ref<InheritanceRow | null>(null);

function openScoreReport(row: InheritanceRow) {
  scoreReportRow.value = row;
  scoreReportVisible.value = true;
}

const migrateSettingVisible = ref(false);
const migrateScope = ref<ScopeType>('selected');
const migrateForm = reactive({
  mode: 'copy' as MigrateMode,
  targetObject: '',
  autoCreateObject: true,
});

function collectDetailScopeRows(scope: ScopeType) {
  if (scope === 'selected') {
    return detailFilteredRows.value.filter((row) => detailSelectedIds.value.includes(row.id));
  }
  if (scope === 'page') {
    return detailFilteredRows.value;
  }
  return detailTask.value?.hitRows ?? [];
}

function openMigrateDialog(scope: ScopeType) {
  if (detailReadonly.value) {
    ElMessage.warning('任务已发起，明细仅读');
    return;
  }
  migrateScope.value = scope;
  migrateSettingVisible.value = true;
}

function onOpenMigrateDialogCommand(command: unknown) {
  openMigrateDialog(command as ScopeType);
}

async function onDetailExportCommand(command: unknown) {
  const scope = command as ScopeType;
  const list = collectDetailScopeRows(scope);
  if (!list.length) {
    ElMessage.warning('当前范围无可导出策略');
    return;
  }
  const XLSX = await loadXlsx();
  const rows = list.map((row) => ({
    防火墙: row.firewall,
    策略名称: row.policyName,
    策略ID: row.policyId,
    源IP: row.src,
    目的IP: row.dst,
    服务: row.service,
    动作: row.action,
    命中路径: row.hitPath,
    风险: row.risk,
    命中类型: row.hitTypes.map((type) => resolveHitTypeLabel(type)).join('，'),
  }));
  const sheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, '关联策略');
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `继承任务明细-${scope}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

function commitMigration(rows: InheritanceRow[]) {
  if (!detailTask.value) return;
  if (!isIpLike(migrateForm.targetObject.trim())) {
    ElMessage.warning('请输入合法目标对象（单IP或IP/掩码）');
    return;
  }
  const readyRows = rows.filter((row) => row.migratable);
  const blockedRows = rows.filter((row) => !row.migratable);

  detailTask.value.migrateMode = migrateForm.mode;
  detailTask.value.migrateObject = migrateForm.targetObject.trim();
  detailTask.value.execStartAt = createNowText();
  detailTask.value.executePolicyCount = rows.length;
  detailTask.value.successCount = readyRows.length;
  detailTask.value.failedCount = blockedRows.length;
  detailTask.value.executeErrorInfo = blockedRows.length ? '防火墙不允许策略下发' : '';
  detailTask.value.execStatus = 'in-progress';
  detailTask.value.resultStatus = blockedRows.length > 0 ? 'failed' : 'success';
  detailTask.value.started = true;

  const idx = tasks.value.findIndex((task) => task.id === detailTask.value?.id);
  if (idx >= 0) {
    tasks.value[idx] = JSON.parse(JSON.stringify(detailTask.value)) as InheritanceTask;
  }
  detailVisible.value = false;
  migrateSettingVisible.value = false;
  ElMessage.success('迁移任务已发起');
}

function onMigrateSettingSubmit() {
  const rows = collectDetailScopeRows(migrateScope.value);
  if (!rows.length) {
    ElMessage.warning('当前范围无策略数据');
    return;
  }
  commitMigration(rows);
}

function onTaskPageChange(page: number) {
  currentPage.value = page;
}
</script>

<template>
  <section class="policy-page policy-inheritance">
    <PageHeader variant="simple">
      <template #breadcrumb>
        <PolicyChangeHeaderBreadcrumb />
      </template>
      <template #actions>
        <div class="policy-inheritance__header-actions">
          <PolicyChangeHeaderActions />
          <PolicyChangeInheritancePrototypeDoc />
        </div>
      </template>
    </PageHeader>

    <PageContent class="policy-inheritance__content">
      <div class="policy-inheritance__top-bar">
        <div class="policy-inheritance__stat-tags-wrap">
          <span class="policy-inheritance__stat-tags-label">状态统计</span>
          <div class="policy-inheritance__stat-tags">
            <ElTag class="policy-inheritance__stat-tag" :effect="statFilter === 'all' ? 'dark' : 'plain'" type="info" @click="statFilter = 'all'">
              全部 {{ statCounts.all }}
            </ElTag>
            <ElTag class="policy-inheritance__stat-tag" :effect="statFilter === 'pending' ? 'dark' : 'plain'" type="info" @click="statFilter = 'pending'">
              待执行 {{ statCounts.pending }}
            </ElTag>
            <ElTag class="policy-inheritance__stat-tag" :effect="statFilter === 'completed' ? 'dark' : 'plain'" type="success" @click="statFilter = 'completed'">
              已完成 {{ statCounts.completed }}
            </ElTag>
            <ElTag class="policy-inheritance__stat-tag" :effect="statFilter === 'in-progress' ? 'dark' : 'plain'" type="warning" @click="statFilter = 'in-progress'">
              进行中 {{ statCounts.inProgress }}
            </ElTag>
          </div>
        </div>
        <div class="policy-inheritance__top-time">
          <TimeFilterBar v-model="dateRange" />
        </div>
      </div>

      <div class="policy-inheritance__filters">
        <ElInput v-model="taskQuery.checkObject" clearable class="policy-inheritance__filter-input" placeholder="检查对象" />
        <ElInput v-model="taskQuery.migrateObject" clearable class="policy-inheritance__filter-input" placeholder="目标对象" />
        <ElSelect v-model="taskQuery.migrateMode" clearable class="policy-inheritance__filter-select" placeholder="迁移模式">
          <ElOption label="复制" value="copy" />
          <ElOption label="替换" value="replace" />
        </ElSelect>
        <ElSelect v-model="taskQuery.status" clearable class="policy-inheritance__filter-select" placeholder="执行状态">
          <ElOption label="待执行" value="待执行" />
          <ElOption label="进行中" value="进行中" />
          <ElOption label="已完成" value="已完成" />
        </ElSelect>
        <ElPopover v-model:visible="moreFilterVisible" placement="bottom-start" :width="300" trigger="click">
          <template #reference>
            <ElButton class="policy-inheritance__filter-icon" :icon="Filter" circle title="更多条件" />
          </template>
          <div class="policy-inheritance__more-pop">
            <div class="policy-inheritance__more-row">
              <span class="policy-inheritance__more-label">关键字</span>
              <ElInput v-model="taskQuery.keyword" clearable placeholder="任务ID/备注/匹配方式" />
            </div>
          </div>
        </ElPopover>
        <ElButton type="primary" class="policy-inheritance__btn-primary">查询</ElButton>
        <ElButton class="policy-inheritance__btn-reset" @click="resetQuery">重置</ElButton>
      </div>

      <ElCard shadow="never" class="policy-inheritance__task-card">
        <div class="table-toolbar policy-inheritance__toolbar">
          <ElButton type="primary" :icon="Plus" @click="addDialogVisible = true">添加</ElButton>
          <ElUpload action="#" :show-file-list="false" :auto-upload="false" accept=".xlsx,.xls" :on-change="onImportChange">
            <ElButton :icon="Upload">导入</ElButton>
          </ElUpload>
          <ElButton link type="primary" @click="downloadImportTemplate">下载导入模板</ElButton>
          <ElDropdown @command="onExportCommand">
            <ElButton :icon="Download">导出</ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem v-for="item in exportMenuItems" :key="item.value" :command="item.value">{{ item.label }}</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>

        <div class="policy-table-container">
          <ElTable
            :data="pagedTaskTableRows"
            :fit="false"
            scrollbar-always-on
            table-layout="auto"
            border
            stripe
            class="policy-inheritance__task-table"
            :row-class-name="taskRowClassName"
            @selection-change="onTaskSelectionChange"
          >
          <ElTableColumn type="selection" width="44" align="center" :selectable="selectableTaskRow" />
          <ElTableColumn prop="checkObject" label="检查对象" min-width="150" show-overflow-tooltip />
          <ElTableColumn label="匹配方式" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">{{ row.__empty ? '' : row.matchModes.join('，') }}</template>
          </ElTableColumn>
          <ElTableColumn label="迁移模式" width="96">
            <template #default="{ row }">{{ row.__empty ? '' : row.migrateMode === 'copy' ? '复制' : '替换' }}</template>
          </ElTableColumn>
          <ElTableColumn prop="migrateObject" label="目标对象" min-width="150" show-overflow-tooltip />
          <ElTableColumn prop="createdAt" label="创建时间" min-width="156" show-overflow-tooltip />
          <ElTableColumn prop="execStartAt" label="执行发起时间" min-width="156" show-overflow-tooltip />
          <ElTableColumn label="执行状态" width="96" align="center">
            <template #default="{ row }">
              <ElTag
                v-if="!row.__empty"
                size="small"
                :type="row.execStatus === 'pending' ? 'info' : row.execStatus === 'in-progress' ? 'warning' : 'success'"
              >
                {{ taskExecStatusLabel(row) }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="executePolicyCount" label="执行策略数" width="104" />
          <ElTableColumn prop="successCount" label="成功数" width="88" />
          <ElTableColumn prop="failedCount" label="失败数" width="88" />
          <ElTableColumn prop="executeErrorInfo" label="执行错误信息" min-width="220" show-overflow-tooltip />
          <ElTableColumn label="操作" width="160" fixed="right" class-name="op-column">
            <template #default="{ row }">
              <span v-if="!row.__empty" class="op-cell">
                <ElButton link type="primary" size="small" @click="openTaskDetail(row)">明细</ElButton>
                <ElButton link type="danger" size="small" @click="onDeleteTask(row)">删除</ElButton>
                <ElButton link type="primary" size="small" @click="onEditTask(row)">编辑</ElButton>
              </span>
            </template>
          </ElTableColumn>
        </ElTable>
        </div>

        <div class="table-pagination policy-inheritance__pagination">
          <ElPagination
            :current-page="currentPage"
            :page-size="PAGE_SIZE"
            layout="total, prev, pager, next"
            :total="filteredTasks.length"
            @current-change="onTaskPageChange"
          />
        </div>
      </ElCard>
    </PageContent>

    <ElDialog v-model="addDialogVisible" title="添加继承任务" width="500px" destroy-on-close>
      <ElForm label-width="96px">
        <ElFormItem>
          <template #label>
            <span class="policy-inheritance__label-with-help">
              检查对象
              <ElTooltip :content="CHECK_OBJECT_TOOLTIP" placement="top">
                <ElIcon><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElInput v-model="addForm.checkObject" placeholder="支持单IP和IP/掩码" />
        </ElFormItem>
        <ElFormItem>
          <template #label>
            <span class="policy-inheritance__label-with-help">
              匹配模式
              <ElTooltip placement="top-start">
                <template #content>
                  <div class="policy-inheritance__tip-multiline">
                    <div v-for="line in MATCH_MODE_TOOLTIP_LINES" :key="line">{{ line }}</div>
                  </div>
                </template>
                <ElIcon><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElCheckboxGroup v-model="addForm.matchModes">
            <ElCheckbox v-for="mode in MATCH_MODE_OPTIONS" :key="mode" :label="mode">{{ mode }}</ElCheckbox>
          </ElCheckboxGroup>
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="addForm.remark" type="textarea" :rows="4" maxlength="128" show-word-limit placeholder="请输入备注（0/128字符）" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="addDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="onAddTask">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="detailVisible" title="继承任务明细" width="1240px" top="4vh" destroy-on-close>
      <template #default>
        <div class="policy-inheritance-detail">
          <div class="policy-inheritance-detail__top">
            <ElTag :effect="detailHitFilter === 'all' ? 'dark' : 'plain'" @click="detailHitFilter = 'all'">总命中 {{ detailStats.total }}</ElTag>
            <ElTag type="success" :effect="detailHitFilter === 'exact' ? 'dark' : 'plain'" @click="detailHitFilter = 'exact'">精确命中 {{ detailStats.exact }}</ElTag>
            <ElTag type="warning" :effect="detailHitFilter === 'range' ? 'dark' : 'plain'" @click="detailHitFilter = 'range'">范围命中 {{ detailStats.range }}</ElTag>
            <ElTag type="info" :effect="detailHitFilter === 'inherit' ? 'dark' : 'plain'" @click="detailHitFilter = 'inherit'">继承命中 {{ detailStats.inherit }}</ElTag>
          </div>

          <div class="policy-inheritance-detail__filters">
            <ElInput v-model="detailQuery.keyword" clearable placeholder="策略名称/命中路径" class="policy-inheritance-detail__filter-input" />
            <ElInput v-model="detailQuery.policyId" clearable placeholder="策略ID" class="policy-inheritance-detail__filter-input" />
            <ElInput v-model="detailQuery.src" clearable placeholder="源IP" class="policy-inheritance-detail__filter-input" />
            <ElInput v-model="detailQuery.dst" clearable placeholder="目的IP" class="policy-inheritance-detail__filter-input" />
          </div>

          <div class="table-toolbar policy-inheritance-detail__toolbar">
            <ElDropdown @command="onDetailExportCommand">
              <ElButton>导出</ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="selected">选中</ElDropdownItem>
                  <ElDropdownItem command="all">所有</ElDropdownItem>
                  <ElDropdownItem command="page">当前页</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
            <ElDropdown @command="onOpenMigrateDialogCommand">
              <ElButton type="primary" :disabled="detailReadonly">迁移</ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="selected">选中</ElDropdownItem>
                  <ElDropdownItem command="all">所有</ElDropdownItem>
                  <ElDropdownItem command="page">当前页</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </div>

          <div class="policy-table-container policy-inheritance-detail__table-wrap">
            <ElTable
              :data="detailTableRows"
              :fit="false"
              scrollbar-always-on
              table-layout="auto"
              border
              stripe
              height="420"
              class="policy-inheritance-detail__table"
              :row-class-name="detailRowClassName"
              @selection-change="onDetailSelectionChange"
            >
            <ElTableColumn type="selection" width="44" align="center" :selectable="selectableDetailRow" />
            <ElTableColumn prop="firewall" label="防火墙" min-width="170" show-overflow-tooltip />
            <ElTableColumn prop="policyName" label="策略名称" min-width="210" show-overflow-tooltip />
            <ElTableColumn prop="policyId" label="策略ID" width="108" />
            <ElTableColumn prop="src" label="源IP" min-width="120" show-overflow-tooltip />
            <ElTableColumn prop="dst" label="目的IP" min-width="120" show-overflow-tooltip />
            <ElTableColumn prop="service" label="服务" min-width="110" show-overflow-tooltip />
            <ElTableColumn prop="action" label="动作" width="72" />
            <ElTableColumn prop="hitPath" label="命中路径" min-width="280" show-overflow-tooltip />
            <ElTableColumn label="策略评分" width="108" align="center">
              <template #default="{ row }">
                <ElTag
                  v-if="!row.__empty"
                  size="small"
                  :type="riskTagType(row.risk)"
                  class="policy-inheritance-detail__score-tag"
                  @click="openScoreReport(row)"
                >
                  {{ row.risk }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="命中类型" min-width="180">
              <template #default="{ row }">
                <ElTag v-for="type in row.__empty ? [] : row.hitTypes" :key="`${row.id}-${type}`" size="small" :type="hitTypeTagType(type)" class="policy-inheritance-detail__hit-tag">
                  {{ resolveHitTypeLabel(type) }}
                </ElTag>
              </template>
            </ElTableColumn>
          </ElTable>
          </div>
        </div>
      </template>
      <template #footer>
        <ElButton @click="detailVisible = false">关闭</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="migrateSettingVisible" title="迁移设置" width="560px" destroy-on-close>
      <ElForm label-width="92px">
        <ElFormItem>
          <template #label>
            <span class="policy-inheritance__label-with-help">
              迁移模式
              <ElTooltip placement="top-start">
                <template #content>
                  <div class="policy-inheritance__tip-multiline">
                    <div v-for="line in MIGRATE_MODE_TOOLTIP_LINES" :key="line">{{ line }}</div>
                  </div>
                </template>
                <ElIcon><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElRadioGroup v-model="migrateForm.mode">
            <ElRadio label="copy">复制（推荐）</ElRadio>
            <ElRadio label="replace">替换（高风险）</ElRadio>
          </ElRadioGroup>
        </ElFormItem>
        <ElFormItem>
          <template #label>
            <span class="policy-inheritance__label-with-help">
              目标对象
              <ElTooltip :content="MIGRATE_TARGET_TOOLTIP" placement="top">
                <ElIcon><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElInput v-model="migrateForm.targetObject" placeholder="支持单IP和IP/掩码" />
        </ElFormItem>
        <ElFormItem label="对象创建">
          <ElSwitch v-model="migrateForm.autoCreateObject" inline-prompt active-text="开" inactive-text="关" />
          <span class="policy-inheritance__switch-tip">开启则目标IP自动以输入内容创建对象，关闭则以IP形式下发</span>
        </ElFormItem>
      </ElForm>

      <div class="policy-inheritance__dialog-actions">
        <ElButton type="primary" @click="onMigrateSettingSubmit">迁移</ElButton>
      </div>
    </ElDialog>

    <ElDialog v-model="scoreReportVisible" title="策略评分报告" width="620px" destroy-on-close>
      <div class="policy-inheritance__score-report" v-if="scoreReportRow">
        <div>策略名称：{{ scoreReportRow.policyName }}</div>
        <div>策略ID：{{ scoreReportRow.policyId }}</div>
        <div>
          评分等级：
          <ElTag size="small" :type="riskTagType(scoreReportRow.risk)">{{ scoreReportRow.risk }}</ElTag>
        </div>
        <div class="policy-inheritance__score-report-title">评分项</div>
        <ul class="policy-inheritance__score-report-list">
          <li>对象复杂度：{{ scoreReportRow.risk === '高' ? '复杂' : scoreReportRow.risk === '中' ? '中等' : '简单' }}</li>
          <li>命中稳定性：{{ scoreReportRow.risk === '高' ? '不稳定' : '稳定' }}</li>
          <li>冲突风险：{{ scoreReportRow.risk === '高' ? '高' : scoreReportRow.risk === '中' ? '中' : '低' }}</li>
        </ul>
      </div>
      <template #footer>
        <ElButton type="primary" @click="scoreReportVisible = false">关闭</ElButton>
      </template>
    </ElDialog>

  </section>
</template>

<style scoped>
.policy-inheritance__header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.policy-inheritance__content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.policy-inheritance__top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.policy-inheritance__stat-tags-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.policy-inheritance__stat-tags-label {
  font-size: 13px;
  font-weight: 500;
}

.policy-inheritance__stat-tags {
  display: flex;
  gap: 8px;
}

.policy-inheritance__stat-tag {
  cursor: pointer;
}

.policy-inheritance__top-time {
  min-width: 240px;
}

.policy-inheritance__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
}

.policy-inheritance__filter-input {
  width: 180px;
}

.policy-inheritance__filter-select {
  width: 140px;
}

.policy-inheritance__btn-primary {
  --el-button-bg-color: var(--el-color-primary);
  --el-button-border-color: var(--el-color-primary);
}

.policy-inheritance__task-card {
  border-radius: 10px;
}

.policy-inheritance__task-title {
  font-weight: 600;
}

.policy-inheritance__toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.policy-inheritance__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.policy-inheritance__label-with-help {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.policy-inheritance-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.policy-inheritance-detail__top {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.policy-inheritance-detail__top :deep(.el-tag) {
  cursor: pointer;
}

.policy-inheritance-detail__filters {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
}

.policy-inheritance-detail__filter-input {
  width: 200px;
}

.policy-inheritance-detail__toolbar {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;
}

.policy-inheritance-detail__hit-tag {
  margin-right: 6px;
  margin-bottom: 4px;
}

.policy-inheritance-detail__score-tag {
  cursor: pointer;
}

.policy-inheritance__score-report {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.policy-inheritance__score-report-title {
  margin-top: 4px;
  font-weight: 600;
}

.policy-inheritance__score-report-list {
  margin: 0;
  padding-left: 18px;
  line-height: 1.8;
}

.policy-inheritance__switch-tip {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.policy-inheritance__dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.policy-inheritance__precheck-box {
  margin-top: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  padding: 10px 12px;
  line-height: 1.8;
}

.policy-inheritance__precheck-title {
  font-weight: 600;
  margin-bottom: 4px;
}

.is-danger {
  color: var(--el-color-danger);
}

@media (max-width: 1200px) {
  .policy-inheritance__top-bar {
    flex-direction: column;
    align-items: flex-start;
  }

  .policy-inheritance__top-time {
    width: 100%;
  }
}
</style>
