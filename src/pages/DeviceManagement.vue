<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMessage,
  ElOption,
  ElPagination,
  ElPopover,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';
import {
  Connection,
  Download,
  Filter,
  InfoFilled,
  Monitor,
  Operation,
  Plus,
  Refresh,
  Upload,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import DeviceManagementHeaderActions from '@/components/DeviceManagementHeaderActions.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import DeviceGroupPanel, { type DeviceGroupMeta } from '@/components/DeviceGroupPanel.vue';
import TableColumnSettingPopover from '@/components/TableColumnSettingPopover.vue';
import { useTableColumnSettings } from '@/composables/useTableColumnSettings';
import SelectDialogPicker from '@/components/选择弹窗.vue';
import type { ColumnDef } from '@/types/table-column-setting';
import firewallIconUrl from '@/assets/icons/防火墙@2x.png';
import '@/styles/table-list.css';

interface DeviceRow {
  id: string;
  name: string;
  ip: string;
  enabled: boolean;
  type: 'firewall' | 'router-switch' | 'load-balance' | 'other';
  groupId: string;
  fetchMethod: 'ssh' | 'agent' | 'sftp' | 'api' | 'import' | 'local' | 'telent';
  remark: string;
  analysisFlags: string[];
  standbyDevice: string;
  account?: string;
  model?: string;
  enabledFeatures?: string[];
  deviceLocation?: 'internet-boundary' | 'intranet-edge' | 'intranet-core';
  dnatMatchMode?: 'dnat-first' | 'policy-first';
  relatedLink?: string;
  topologyGroupId?: string;
  collect?: {
    unit?: 'minute' | 'hour' | 'day';
    times?: number | null;
    connectTimeout?: number | null;
    queryTimeout?: number | null;
    port?: number | null;
    startAt?: string;
    retryCount?: number | null;
    retryInterval?: number | null;
    encoding?: string;
    pageFetchMs?: number | null;
    readWaitMs?: number | null;
    streamWaitMs?: number | null;
  };
}

const DEVICE_MGMT_DEFAULT_COLUMN_DEFS: ColumnDef[] = [
  { key: 'name', label: '设备', visible: true, fixed: false, order: 0 },
  { key: 'ip', label: 'IP', visible: true, fixed: false, order: 1 },
  { key: 'status', label: '配置采集', visible: true, fixed: false, order: 2 },
  {
    key: 'fetchInfo',
    label: '配置获取方式',
    visible: true,
    fixed: false,
    order: 3,
  },
  { key: 'analysis', label: '启用分析', visible: true, fixed: false, order: 4 },
  { key: 'standby', label: '备用设备', visible: true, fixed: false, order: 5 },
  { key: 'operation', label: '操作', visible: true, fixed: 'right', order: 6 },
];

const DEFAULT_GROUP_ID = 'group-default';

const groupMetas = ref<DeviceGroupMeta[]>([
  { id: DEFAULT_GROUP_ID, name: '默认组', isDefault: true, createdAt: 0, remark: '系统内置默认组' },
  { id: 'group-east', name: '华东区设备组', createdAt: Date.now() - 8 * 3600 * 1000 },
  { id: 'group-bj', name: '核心区设备组', createdAt: Date.now() - 4 * 3600 * 1000 },
]);

const devices = ref<DeviceRow[]>([
  {
    id: 'd-1',
    name: 'FG-101C',
    ip: '10.0.1.101',
    enabled: true,
    type: 'firewall',
    groupId: 'group-east',
    fetchMethod: 'ssh',
    remark: '互联网边界',
    analysisFlags: ['策略分析', '配置备份', '合规分析'],
    standbyDevice: 'FG-102A',
  },
  {
    id: 'd-2',
    name: 'FG-102A',
    ip: '10.0.1.102',
    enabled: false,
    type: 'firewall',
    groupId: 'group-east',
    fetchMethod: 'agent',
    remark: '核心业务区域',
    analysisFlags: ['策略分析', '路径计算'],
    standbyDevice: '-',
  },
  {
    id: 'd-3',
    name: 'SW-201',
    ip: '172.16.0.20',
    enabled: true,
    type: 'router-switch',
    groupId: 'group-bj',
    fetchMethod: 'api',
    remark: '汇聚交换',
    analysisFlags: ['策略分析'],
    standbyDevice: '-',
  },
  {
    id: 'd-3-1',
    name: 'FW-IMPORT-01',
    ip: '172.16.0.88',
    enabled: true,
    type: 'firewall',
    groupId: 'group-sh',
    fetchMethod: 'import',
    remark: '配置导入示例',
    analysisFlags: ['策略分析', '配置导入'],
    standbyDevice: '-',
  },
  {
    id: 'd-4',
    name: 'LB-301',
    ip: '192.168.30.7',
    enabled: true,
    type: 'load-balance',
    groupId: DEFAULT_GROUP_ID,
    fetchMethod: 'import',
    remark: '电商入口',
    analysisFlags: ['策略分析', 'NAT下发'],
    standbyDevice: '-',
  },
  {
    id: 'd-5',
    name: 'X-OTHER-1',
    ip: '10.10.10.9',
    enabled: true,
    type: 'other',
    groupId: DEFAULT_GROUP_ID,
    fetchMethod: 'local',
    remark: '其它设备',
    analysisFlags: ['策略下发'],
    standbyDevice: '-',
  },
]);

const selectedGroupId = ref<string | null>(null);
const selectedRows = ref<DeviceRow[]>([]);
const currentPage = ref(1);
const pageSize = ref(10);

const deviceMgmtColumnSettings = reactive(
  useTableColumnSettings(DEVICE_MGMT_DEFAULT_COLUMN_DEFS, {
    templatesKey: 'deviceManagement.columnTemplates',
    defaultOverrideKey: 'deviceManagement.columnDefaultOverride',
  }),
);

const activeTypeFilters = ref<Array<DeviceRow['type']>>([]);

const query = reactive({
  keyword: '',
  ip: '',
  status: '' as '' | 'enabled' | 'disabled',
  fetchMethod: '' as '' | DeviceRow['fetchMethod'],
  model: '',
  standby: '',
  analysisKeyword: '',
});

const moreFilterVisible = ref(false);

const typeTagMeta: Array<{ key: DeviceRow['type']; label: string; type: 'success' | 'warning' | 'info' | 'primary' }> = [
  { key: 'firewall', label: '防火墙', type: 'success' },
  { key: 'router-switch', label: '路由交换', type: 'warning' },
  { key: 'load-balance', label: '负载均衡', type: 'primary' },
  { key: 'other', label: '其它', type: 'info' },
];

function normalizeGroupMembership() {
  const groupIdSet = new Set(groupMetas.value.map((g) => g.id));
  for (const d of devices.value) {
    if (!groupIdSet.has(d.groupId)) d.groupId = DEFAULT_GROUP_ID;
  }
}

const countByGroup = computed(() => {
  const out: Record<string, number> = {};
  for (const g of groupMetas.value) out[g.id] = 0;
  for (const d of devices.value) out[d.groupId] = (out[d.groupId] ?? 0) + 1;
  return out;
});

const scopedByGroup = computed(() => {
  if (!selectedGroupId.value) return devices.value;
  return devices.value.filter((d) => d.groupId === selectedGroupId.value);
});

const typeStats = computed(() => {
  const base = {
    firewall: 0,
    'router-switch': 0,
    'load-balance': 0,
    other: 0,
  } as Record<DeviceRow['type'], number>;
  for (const d of scopedByGroup.value) base[d.type] += 1;
  return base;
});

const filteredRows = computed(() => {
  return scopedByGroup.value.filter((d) => {
    if (activeTypeFilters.value.length && !activeTypeFilters.value.includes(d.type)) return false;
    if (query.keyword.trim()) {
      const kw = query.keyword.trim().toLowerCase();
      const hit = d.name.toLowerCase().includes(kw) || d.remark.toLowerCase().includes(kw);
      if (!hit) return false;
    }
    if (query.ip.trim() && !d.ip.includes(query.ip.trim())) return false;
    if (query.status === 'enabled' && !d.enabled) return false;
    if (query.status === 'disabled' && d.enabled) return false;
    if (query.fetchMethod && d.fetchMethod !== query.fetchMethod) return false;
    if (query.model.trim() && !(d.model ?? '').toLowerCase().includes(query.model.trim().toLowerCase())) return false;
    if (query.standby.trim() && !d.standbyDevice.toLowerCase().includes(query.standby.trim().toLowerCase())) return false;
    if (query.analysisKeyword.trim()) {
      const kw = query.analysisKeyword.trim().toLowerCase();
      if (!d.analysisFlags.some((f) => f.toLowerCase().includes(kw))) return false;
    }
    return true;
  });
});

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

function toggleTypeFilter(type: DeviceRow['type']) {
  const idx = activeTypeFilters.value.indexOf(type);
  if (idx >= 0) activeTypeFilters.value.splice(idx, 1);
  else activeTypeFilters.value.push(type);
  currentPage.value = 1;
}

function resetQuery() {
  query.keyword = '';
  query.ip = '';
  query.status = '';
  query.fetchMethod = '';
  query.model = '';
  query.standby = '';
  query.analysisKeyword = '';
  currentPage.value = 1;
}

function applyQuery() {
  currentPage.value = 1;
}

function onSelectionChange(rows: DeviceRow[]) {
  selectedRows.value = rows;
}

function handleAddGroup(payload: { name: string; remark: string }) {
  const name = payload.name.trim();
  if (!name) {
    ElMessage.warning('请输入组名称');
    return;
  }
  if (groupMetas.value.some((g) => g.name === name)) {
    ElMessage.warning('组名称不能重复');
    return;
  }
  groupMetas.value.push({
    id: `group-${Date.now()}`,
    name,
    remark: payload.remark,
    createdAt: Date.now(),
  });
  ElMessage.success('新增设备组成功');
}

function handleEditGroup(payload: { id: string; name: string; remark: string }) {
  const idx = groupMetas.value.findIndex((g) => g.id === payload.id);
  if (idx < 0) return;
  if (groupMetas.value.some((g) => g.id !== payload.id && g.name === payload.name)) {
    ElMessage.warning('组名称不能重复');
    return;
  }
  const targetGroup = groupMetas.value[idx];
  if (!targetGroup) return;
  targetGroup.name = payload.name;
  targetGroup.remark = payload.remark;
  ElMessage.success('编辑设备组成功');
}

function handleDeleteGroup(groupId: string) {
  if (groupId === DEFAULT_GROUP_ID) return;
  for (const d of devices.value) {
    if (d.groupId === groupId) d.groupId = DEFAULT_GROUP_ID;
  }
  groupMetas.value = groupMetas.value.filter((g) => g.id !== groupId);
  if (selectedGroupId.value === groupId) selectedGroupId.value = null;
  ElMessage.success('删除设备组成功，设备已归入默认组');
}

function handleManageGroups() {
  ElMessage.info('设备组管理页面 URL 占位');
}

function handleRefreshGroups() {
  normalizeGroupMembership();
  ElMessage.success('设备组已刷新');
}

const addDeviceVisible = ref(false);
const addDeviceTargetGroupId = ref<string>(DEFAULT_GROUP_ID);

function openAddDeviceDialog(groupId = DEFAULT_GROUP_ID) {
  addDeviceTargetGroupId.value = groupId;
  addDeviceVisible.value = true;
}

function confirmAddDevicePlaceholder() {
  addDeviceVisible.value = false;
  ElMessage.info('添加设备弹窗占位，后续补充');
}

const exportLoading = ref(false);

function handleExport(cmd: 'selected' | 'all' | 'page') {
  exportLoading.value = true;
  setTimeout(() => {
    exportLoading.value = false;
    if (cmd === 'selected') {
      ElMessage.success(`导出选中数据 ${selectedRows.value.length} 条（占位）`);
    } else if (cmd === 'all') {
      ElMessage.success(`导出所有数据 ${filteredRows.value.length} 条（占位）`);
    } else {
      ElMessage.success(`导出当前页数据 ${pagedRows.value.length} 条（占位）`);
    }
  }, 400);
}

const importVisible = ref(false);
function openImportDialog() {
  importVisible.value = true;
}
function onDownloadTemplate() {
  ElMessage.success('导入模板下载（占位）');
}
function submitImport() {
  importVisible.value = false;
  ElMessage.success('导入成功（占位）');
}

const batchVisible = ref(false);
const batchSelectedDeviceIds = ref<string[]>([]);
type ToggleValue = '' | 'enabled' | 'disabled';
const batchForm = reactive({
  groupId: '',
  status: '' as '' | 'enabled' | 'disabled',
  fetchMethod: '' as '' | DeviceRow['fetchMethod'],
  deviceLocation: '' as '' | DeviceRow['deviceLocation'],
  complianceAnalysis: '' as ToggleValue,
  deviceBackup: '' as ToggleValue,
  policyAnalysis: '' as ToggleValue,
  pathCalculation: '' as ToggleValue,
  topologyGroupId: '',
  account: '',
  collectUnit: '' as '' | 'minute' | 'hour' | 'day',
  collectTimes: null as number | null,
  connectTimeout: null as number | null,
  queryTimeout: null as number | null,
  port: null as number | null,
  startAt: '',
  retryCount: null as number | null,
  retryInterval: null as number | null,
  encoding: '',
  pageFetchMs: null as number | null,
  readWaitMs: null as number | null,
  streamWaitMs: null as number | null,
});
const batchDevicePickerVisible = ref(false);
const batchDevicePickerKeyword = ref('');
const batchDevicePickerDraftIds = ref<string[]>([]);
const batchDeviceTableRef = ref<InstanceType<typeof ElTable> | null>(null);

const accountOptions = [
  { id: 'a-1', name: 'admin-readonly' },
  { id: 'a-2', name: 'collector-user' },
  { id: 'a-3', name: 'secops-agent' },
];

const toggleOptions = [
  { label: '启用', value: 'enabled' },
  { label: '停用', value: 'disabled' },
] as const;

const deviceLocationOptions = [
  { label: '互联网边界', value: 'internet-boundary' },
  { label: '内网外侧', value: 'intranet-edge' },
  { label: '内网核心', value: 'intranet-core' },
] as const;

const topologyGroupOptions = [
  { id: 'topology-1', name: '总部网络拓扑' },
  { id: 'topology-2', name: '华东广域网拓扑' },
  { id: 'topology-3', name: '数据中心核心拓扑' },
];

const batchSelectedDevices = computed(() => {
  const selectedIdSet = new Set(batchSelectedDeviceIds.value);
  return devices.value.filter((item) => selectedIdSet.has(item.id));
});

const batchDeviceDisplayText = computed(() => {
  const names = batchSelectedDevices.value.map((item) => item.name);
  if (!names.length) return '';
  if (names.length <= 3) return names.join('，');
  return `${names.slice(0, 3).join('，')} +${names.length - 3}`;
});

const batchDevicePickerTypeLabel: Record<DeviceRow['type'], string> = {
  firewall: '防火墙',
  'router-switch': '路由交换',
  'load-balance': '负载均衡',
  other: '其它',
};

const batchDevicePickerRows = computed(() => {
  const keyword = batchDevicePickerKeyword.value.trim().toLowerCase();
  if (!keyword) return devices.value;
  return devices.value.filter((item) => {
    return (
      item.name.toLowerCase().includes(keyword)
      || item.ip.toLowerCase().includes(keyword)
      || fetchMethodLabel[item.fetchMethod].toLowerCase().includes(keyword)
    );
  });
});

function syncBatchDeviceTableSelection() {
  const table = batchDeviceTableRef.value;
  if (!table) return;
  table.clearSelection();
  const selectedSet = new Set(batchDevicePickerDraftIds.value);
  for (const row of batchDevicePickerRows.value) {
    if (selectedSet.has(row.id)) table.toggleRowSelection(row, true);
  }
}

function openBatchDialog() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请至少选择1项设备');
    return;
  }
  Object.assign(batchForm, {
    groupId: '',
    status: '',
    fetchMethod: '',
    deviceLocation: '',
    complianceAnalysis: '',
    deviceBackup: '',
    policyAnalysis: '',
    pathCalculation: '',
    topologyGroupId: '',
    account: '',
    collectUnit: '',
    collectTimes: null,
    connectTimeout: null,
    queryTimeout: null,
    port: null,
    startAt: '',
    retryCount: null,
    retryInterval: null,
    encoding: '',
    pageFetchMs: null,
    readWaitMs: null,
    streamWaitMs: null,
  });
  batchSelectedDeviceIds.value = selectedRows.value.map((item) => item.id);
  batchDevicePickerDraftIds.value = [...batchSelectedDeviceIds.value];
  batchDevicePickerKeyword.value = '';
  batchVisible.value = true;
}

const showCollectExtra = computed(() => !!batchForm.fetchMethod && batchForm.fetchMethod !== 'import');

function hasAnyBatchInput() {
  const values = [
    batchForm.groupId,
    batchForm.status,
    batchForm.fetchMethod,
    batchForm.deviceLocation,
    batchForm.complianceAnalysis,
    batchForm.deviceBackup,
    batchForm.policyAnalysis,
    batchForm.pathCalculation,
    batchForm.topologyGroupId,
    batchForm.account,
    batchForm.collectUnit,
    batchForm.collectTimes,
    batchForm.connectTimeout,
    batchForm.queryTimeout,
    batchForm.port,
    batchForm.startAt,
    batchForm.retryCount,
    batchForm.retryInterval,
    batchForm.encoding,
    batchForm.pageFetchMs,
    batchForm.readWaitMs,
    batchForm.streamWaitMs,
  ];
  return values.some((v) => v !== '' && v !== null && v !== undefined);
}

function applyAnalysisToggle(flags: string[], flagLabel: string, mode: ToggleValue) {
  if (!mode) return;
  const index = flags.indexOf(flagLabel);
  if (mode === 'enabled' && index === -1) {
    flags.push(flagLabel);
  }
  if (mode === 'disabled' && index !== -1) {
    flags.splice(index, 1);
  }
}

function submitBatchEdit() {
  if (!batchSelectedDeviceIds.value.length) {
    ElMessage.warning('请至少选择1项设备');
    return;
  }
  if (!hasAnyBatchInput()) {
    ElMessage.warning('请输入编辑内容，留空项数据保持原来，不更新');
    return;
  }
  const ids = new Set(batchSelectedDeviceIds.value);
  devices.value = devices.value.map((row) => {
    if (!ids.has(row.id)) return row;
    const next = { ...row };
    if (batchForm.groupId) next.groupId = batchForm.groupId;
    if (batchForm.status) next.enabled = batchForm.status === 'enabled';
    if (batchForm.fetchMethod) next.fetchMethod = batchForm.fetchMethod;
    if (batchForm.deviceLocation) next.deviceLocation = batchForm.deviceLocation;
    if (
      batchForm.complianceAnalysis
      || batchForm.deviceBackup
      || batchForm.policyAnalysis
      || batchForm.pathCalculation
    ) {
      const nextFlags = [...next.analysisFlags];
      applyAnalysisToggle(nextFlags, '合规分析', batchForm.complianceAnalysis);
      applyAnalysisToggle(nextFlags, '设备备份', batchForm.deviceBackup);
      applyAnalysisToggle(nextFlags, '策略分析', batchForm.policyAnalysis);
      applyAnalysisToggle(nextFlags, '路径计算', batchForm.pathCalculation);
      next.analysisFlags = nextFlags;
    }
    if (batchForm.topologyGroupId) next.topologyGroupId = batchForm.topologyGroupId;
    if (showCollectExtra.value) {
      if (batchForm.account) next.account = batchForm.account;
      next.collect = {
        ...(next.collect ?? {}),
        ...(batchForm.collectUnit ? { unit: batchForm.collectUnit } : {}),
        ...(batchForm.collectTimes !== null ? { times: batchForm.collectTimes } : {}),
        ...(batchForm.connectTimeout !== null ? { connectTimeout: batchForm.connectTimeout } : {}),
        ...(batchForm.queryTimeout !== null ? { queryTimeout: batchForm.queryTimeout } : {}),
        ...(batchForm.port !== null ? { port: batchForm.port } : {}),
        ...(batchForm.startAt ? { startAt: batchForm.startAt } : {}),
        ...(batchForm.retryCount !== null ? { retryCount: batchForm.retryCount } : {}),
        ...(batchForm.retryInterval !== null ? { retryInterval: batchForm.retryInterval } : {}),
        ...(batchForm.encoding ? { encoding: batchForm.encoding } : {}),
        ...(batchForm.pageFetchMs !== null ? { pageFetchMs: batchForm.pageFetchMs } : {}),
        ...(batchForm.readWaitMs !== null ? { readWaitMs: batchForm.readWaitMs } : {}),
        ...(batchForm.streamWaitMs !== null ? { streamWaitMs: batchForm.streamWaitMs } : {}),
      };
    }
    return next;
  });
  selectedRows.value = batchSelectedDevices.value;
  batchVisible.value = false;
  ElMessage.success('批量编辑成功');
}

function openBatchDevicePicker() {
  batchDevicePickerKeyword.value = '';
  batchDevicePickerDraftIds.value = [...batchSelectedDeviceIds.value];
  batchDevicePickerVisible.value = true;
  void nextTick(() => {
    syncBatchDeviceTableSelection();
  });
}

function onBatchDeviceSelectionChange(rows: DeviceRow[]) {
  batchDevicePickerDraftIds.value = rows.map((item) => item.id);
}

function confirmBatchDevicePicker() {
  batchSelectedDeviceIds.value = [...batchDevicePickerDraftIds.value];
  batchDevicePickerVisible.value = false;
}

watch(batchDevicePickerRows, () => {
  if (!batchDevicePickerVisible.value) return;
  void nextTick(() => {
    syncBatchDeviceTableSelection();
  });
});

const fetchMethodLabel: Record<DeviceRow['fetchMethod'], string> = {
  ssh: 'SSH直连',
  agent: 'Agent转发',
  sftp: 'SFTP',
  api: 'API获取',
  telent: 'telent获取',
  import: '配置导入',
  local: '本地',
};

const deviceTypeIconMap = {
  'router-switch': Connection,
  'load-balance': Operation,
  other: Monitor,
} as const;

function getFetchMethodText(row: DeviceRow) {
  return fetchMethodLabel[row.fetchMethod];
}

function getBatchDeviceTypeText(row: DeviceRow) {
  return batchDevicePickerTypeLabel[row.type];
}

function getDeviceTypeIcon(row: DeviceRow) {
  return deviceTypeIconMap[row.type as keyof typeof deviceTypeIconMap] ?? Monitor;
}

const fetchUpdateVisible = ref(false);
const fetchUpdateRow = ref<DeviceRow | null>(null);
const fetchUpdateMode = ref<'direct' | 'upload'>('direct');
const fetchUpdateRemark = ref('');

function openFetchUpdate(row: DeviceRow) {
  fetchUpdateRow.value = row;
  fetchUpdateMode.value = 'direct';
  fetchUpdateRemark.value = row.remark;
  fetchUpdateVisible.value = true;
}

function submitFetchUpdate() {
  if (fetchUpdateRow.value) {
    const index = devices.value.findIndex((item) => item.id === fetchUpdateRow.value?.id);
    if (index >= 0) {
      const targetDevice = devices.value[index];
      if (targetDevice) targetDevice.remark = fetchUpdateRemark.value.trim();
    }
  }
  fetchUpdateVisible.value = false;
  ElMessage.success('配置更新已提交（占位）');
}

const rowActionVisible = ref(false);
const rowActionTitle = ref('');
const rowActionDialogTitle = computed(() => `${rowActionTitle.value}设备`);
const pageDocVisible = ref(false);
const pageDocContent = ref('');
const pageDocLoading = ref(false);
const pageDocUrl = '/docs/pages/device-management.md';
const componentDocVisible = ref(false);
const componentDocContent = ref('');
const componentDocLoading = ref(false);
const componentDocTitle = ref('公共组件说明');

const componentDocEntries = [
  {
    key: 'device-group-panel',
    label: '设备组面板（公共组件）',
    docUrl: '/docs/components/device-group-panel.md',
  },
];

async function loadPageDoc() {
  pageDocContent.value = '';
  pageDocLoading.value = true;
  try {
    const sep = pageDocUrl.includes('?') ? '&' : '?';
    const latestUrl = `${pageDocUrl}${sep}ts=${Date.now()}`;
    const res = await fetch(latestUrl, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
    pageDocContent.value = res.ok ? await res.text() : '# 文档建设中\n当前页面暂无说明文档。';
  } catch {
    pageDocContent.value = '# 文档建设中\n当前页面暂无说明文档。';
  } finally {
    pageDocLoading.value = false;
  }
}

function openPageDoc() {
  pageDocVisible.value = true;
}

async function openComponentDoc(entry: { label: string; docUrl: string }) {
  componentDocTitle.value = entry.label;
  componentDocContent.value = '';
  componentDocLoading.value = true;
  componentDocVisible.value = true;
  try {
    const sep = entry.docUrl.includes('?') ? '&' : '?';
    const latestUrl = `${entry.docUrl}${sep}ts=${Date.now()}`;
    const res = await fetch(latestUrl, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
    componentDocContent.value = res.ok ? await res.text() : '# 文档建设中\n当前公共组件暂无说明文档。';
  } catch {
    componentDocContent.value = '# 文档建设中\n当前公共组件暂无说明文档。';
  } finally {
    componentDocLoading.value = false;
  }
}

watch(pageDocVisible, (visible) => {
  if (visible) void loadPageDoc();
});

function openRowAction(title: string) {
  rowActionTitle.value = title;
  rowActionVisible.value = true;
}
</script>

<template>
  <section class="device-management-page">
    <PageHeader title="设备管理" subtitle="设备资产与采集配置管理" variant="simple">
      <template #actions>
        <div class="device-management-page__header-actions">
          <DeviceManagementHeaderActions />
          <ElButton size="small" :icon="InfoFilled" @click="openPageDoc">页面说明</ElButton>
        </div>
      </template>
    </PageHeader>

    <ElDialog v-model="pageDocVisible" title="页面说明" width="640px" class="page-doc-dialog">
      <div v-if="componentDocEntries.length" class="page-doc-component-bar">
        <div class="page-doc-component-title">公共组件说明</div>
        <div class="page-doc-component-list">
          <ElButton
            v-for="entry in componentDocEntries"
            :key="entry.key"
            class="page-doc-component-button"
            size="small"
            @click="openComponentDoc(entry)"
          >
            {{ entry.label }}
          </ElButton>
        </div>
      </div>
      <div v-loading="pageDocLoading" class="page-doc-body">
        <pre class="page-doc-markdown">{{ pageDocContent }}</pre>
      </div>
    </ElDialog>

    <ElDialog v-model="componentDocVisible" :title="componentDocTitle" width="640px" class="page-doc-dialog">
      <div v-loading="componentDocLoading" class="page-doc-body">
        <pre class="page-doc-markdown">{{ componentDocContent }}</pre>
      </div>
    </ElDialog>

    <PageContent class="device-management-page__content">
      <DeviceTreeLayoutShell
        class="device-management-page__layout-root"
        storage-key="device-management.group-shell"
        :tree-width="260"
      >
        <template #tree>
          <DeviceGroupPanel
            v-model="selectedGroupId"
            :groups="groupMetas"
            :count-by-group="countByGroup"
            title="设备组"
            @add-group="handleAddGroup"
            @edit-group="handleEditGroup"
            @delete-group="handleDeleteGroup"
            @add-device="openAddDeviceDialog"
            @manage-groups="handleManageGroups"
            @refresh="handleRefreshGroups"
          />
        </template>
        <div class="device-management-page__main">
          <div class="policy-open__stat-tags-wrap">
            <span class="policy-open__stat-tags-label">类型统计</span>
            <div class="policy-open__stat-tags">
              <ElTag
                v-for="tag in typeTagMeta"
                :key="tag.key"
                class="policy-open__stat-tag"
                :effect="activeTypeFilters.includes(tag.key) ? 'dark' : 'plain'"
                :type="tag.type"
                @click="toggleTypeFilter(tag.key)"
              >
                {{ tag.label }} {{ typeStats[tag.key] }}
              </ElTag>
            </div>
          </div>

          <div class="policy-open__section-divider" />

          <div class="policy-open__filters">
            <ElInput v-model="query.keyword" placeholder="设备名称/备注" clearable class="policy-open__filter-input" />
            <ElSelect v-model="query.status" placeholder="设备状态" clearable class="policy-open__filter-select">
              <ElOption label="启用" value="enabled" />
              <ElOption label="停用" value="disabled" />
            </ElSelect>
            <ElInput v-model="query.ip" placeholder="IP" clearable class="policy-open__filter-input" />
            <ElSelect v-model="query.fetchMethod" placeholder="获取方式" clearable class="policy-open__filter-select">
              <ElOption label="SSH直连" value="ssh" />
              <ElOption label="Agent转发" value="agent" />
              <ElOption label="SFTP" value="sftp" />
              <ElOption label="API获取" value="api" />
              <ElOption label="telent获取" value="telent" />
              <ElOption label="配置导入" value="import" />
              <ElOption label="本地" value="local" />
            </ElSelect>
            <ElPopover
              v-model:visible="moreFilterVisible"
              placement="bottom-start"
              :width="360"
              trigger="click"
            >
              <template #reference>
                <ElButton class="policy-open__filter-icon" :icon="Filter" circle title="更多条件" />
              </template>
              <div class="policy-open__more-pop">
                <div class="policy-open__more-row">
                  <span class="policy-open__more-label">型号</span>
                  <ElInput v-model="query.model" clearable placeholder="设备型号关键字" />
                </div>
                <div class="policy-open__more-row">
                  <span class="policy-open__more-label">备用设备</span>
                  <ElInput v-model="query.standby" clearable placeholder="备用设备名称" />
                </div>
                <div class="policy-open__more-row">
                  <span class="policy-open__more-label">启用分析</span>
                  <ElInput v-model="query.analysisKeyword" clearable placeholder="策略分析/配置备份等" />
                </div>
              </div>
            </ElPopover>
            <ElButton type="primary" class="policy-open__btn-primary" @click="applyQuery">查询</ElButton>
            <ElButton class="policy-open__btn-reset" @click="resetQuery">重置</ElButton>
          </div>

          <div class="table-toolbar policy-open__table-toolbar">
            <div class="policy-open__toolbar-btns">
              <ElButton type="primary" class="policy-open__btn-primary" :icon="Plus" @click="openAddDeviceDialog()"
                >添加</ElButton
              >
              <ElButton type="primary" class="policy-open__btn-primary" @click="openBatchDialog">批量编辑</ElButton>
              <ElButton type="primary" class="policy-open__btn-primary" :icon="Upload" @click="openImportDialog">导入</ElButton>
              <ElDropdown @command="handleExport">
                <ElButton type="primary" class="policy-open__btn-primary" :icon="Download" :loading="exportLoading">
                  导出
                </ElButton>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem command="selected">选中</ElDropdownItem>
                    <ElDropdownItem command="all">所有</ElDropdownItem>
                    <ElDropdownItem command="page">当前页</ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
            </div>
            <div class="table-toolbar__right">
              <TableColumnSettingPopover :api="deviceMgmtColumnSettings" />
            </div>
          </div>

          <div class="policy-table-container">
            <ElTable :data="pagedRows" border height="100%" @selection-change="onSelectionChange">
              <ElTableColumn type="selection" width="44" />
              <template v-for="col in deviceMgmtColumnSettings.sortedColumnDefsForRender" :key="col.key">
                <ElTableColumn
                  v-if="col.key === 'name'"
                  :label="col.label"
                  min-width="140"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="device-name-cell cell-line cell-ellipsis">
                      <img v-if="row.type === 'firewall'" :src="firewallIconUrl" alt="防火墙" class="device-type-image" />
                      <ElIcon v-else class="device-type-icon" :class="`device-type-icon--${row.type}`">
                        <component :is="getDeviceTypeIcon(row)" />
                      </ElIcon>
                      <span>{{ row.name }}</span>
                    </span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'ip'"
                  :label="col.label"
                  min-width="140"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.ip }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'status'"
                  :label="col.label"
                  width="90"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <ElTag :type="row.enabled ? 'success' : 'info'" effect="plain">{{ row.enabled ? '启用' : '停用' }}</ElTag>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'fetchInfo'"
                  :label="col.label"
                  min-width="200"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="fetch-tag" @click="openFetchUpdate(row)">
                      <ElTag type="primary" effect="plain">
                        <span class="fetch-tag__inner">
                          <span>{{ getFetchMethodText(row) }}</span>
                          <ElIcon v-if="row.fetchMethod === 'import'" class="fetch-tag__icon"><Upload /></ElIcon>
                          <ElIcon v-else class="fetch-tag__icon"><Refresh /></ElIcon>
                        </span>
                      </ElTag>
                    </span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'analysis'"
                  :label="col.label"
                  min-width="220"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <div class="analysis-flags">{{ row.analysisFlags.join('、') }}</div>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'standby'"
                  :label="col.label"
                  min-width="120"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.standbyDevice }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'operation'"
                  :label="col.label"
                  width="180"
                  class-name="op-column"
                  :fixed="deviceMgmtColumnSettings.columnFixedProp(col)"
                >
                  <template #default>
                    <div class="op-cell">
                      <ElButton link type="primary" @click="openRowAction('编辑')">编辑</ElButton>
                      <ElButton link type="primary" @click="openRowAction('明细')">明细</ElButton>
                      <ElButton link type="danger" @click="openRowAction('删除')">删除</ElButton>
                    </div>
                  </template>
                </ElTableColumn>
              </template>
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
      </DeviceTreeLayoutShell>
    </PageContent>

    <ElDialog v-model="addDeviceVisible" width="520px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">添加设备</span>
          <DialogPrototypeDoc doc-key="device-management-add-device" business-short-name="设备管理" />
        </div>
      </template>
      <div class="placeholder-content">添加设备弹窗占位（目标组：{{ addDeviceTargetGroupId }}）</div>
      <template #footer>
        <ElButton @click="addDeviceVisible = false">关闭</ElButton>
        <ElButton type="primary" @click="confirmAddDevicePlaceholder">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="batchVisible" width="960px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">批量编辑</span>
          <DialogPrototypeDoc doc-key="device-management-batch-edit" business-short-name="设备管理" />
        </div>
      </template>
      <div class="batch-tip">请输入编辑内容，留空项数据保持原来，不更新</div>
      <ElForm class="batch-form" label-width="120px" @submit.prevent>
        <ElFormItem label="设备">
          <div class="batch-device-picker" @click="openBatchDevicePicker">
            <ElInput
              :model-value="batchDeviceDisplayText"
              readonly
              placeholder="点击选择设备"
            />
          </div>
        </ElFormItem>
        <ElFormItem label="移动至组">
          <SelectDialogPicker
            v-model="batchForm.groupId"
            title="选择设备组"
            placeholder="点击选择设备组"
            search-placeholder="输入设备组名称搜索"
            :items="groupMetas"
            row-key="id"
            name-key="name"
          />
        </ElFormItem>
        <ElFormItem label="配置采集">
          <ElSelect v-model="batchForm.status" clearable placeholder="选择配置采集" style="width: 100%">
            <ElOption label="启用" value="enabled" />
            <ElOption label="停用" value="disabled" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="设备位置">
          <ElSelect v-model="batchForm.deviceLocation" clearable placeholder="选择设备位置" style="width: 100%">
            <ElOption v-for="item in deviceLocationOptions" :key="item.value" :label="item.label" :value="item.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="合规分析">
          <ElSelect v-model="batchForm.complianceAnalysis" clearable placeholder="选择合规分析" style="width: 100%">
            <ElOption v-for="item in toggleOptions" :key="`compliance-${item.value}`" :label="item.label" :value="item.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="设备备份">
          <ElSelect v-model="batchForm.deviceBackup" clearable placeholder="选择设备备份" style="width: 100%">
            <ElOption v-for="item in toggleOptions" :key="`backup-${item.value}`" :label="item.label" :value="item.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="策略分析">
          <ElSelect v-model="batchForm.policyAnalysis" clearable placeholder="选择策略分析" style="width: 100%">
            <ElOption v-for="item in toggleOptions" :key="`policy-${item.value}`" :label="item.label" :value="item.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="路径计算">
          <ElSelect v-model="batchForm.pathCalculation" clearable placeholder="选择路径计算" style="width: 100%">
            <ElOption v-for="item in toggleOptions" :key="`path-${item.value}`" :label="item.label" :value="item.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="网络拓扑组">
          <SelectDialogPicker
            v-model="batchForm.topologyGroupId"
            title="选择网络拓扑组"
            placeholder="点击选择网络拓扑组"
            search-placeholder="输入网络拓扑组名称搜索"
            :items="topologyGroupOptions"
            row-key="id"
            name-key="name"
          />
        </ElFormItem>
        <ElFormItem label="配置获取方式">
          <ElSelect v-model="batchForm.fetchMethod" clearable placeholder="选择配置获取方式" style="width: 100%">
            <ElOption label="SSH直连" value="ssh" />
            <ElOption label="Agent转发" value="agent" />
            <ElOption label="SFTP" value="sftp" />
            <ElOption label="API获取" value="api" />
            <ElOption label="telent获取" value="telent" />
            <ElOption label="配置导入" value="import" />
            <ElOption label="本地" value="local" />
          </ElSelect>
        </ElFormItem>

        <template v-if="showCollectExtra">
          <ElFormItem label="设备账号">
            <SelectDialogPicker
              v-model="batchForm.account"
              title="选择设备账号"
              placeholder="点击选择设备账号"
              :items="accountOptions"
              row-key="id"
              name-key="name"
            />
          </ElFormItem>
          <ElFormItem label="采集周期" class="batch-form__item--full">
            <div class="collect-row">
              <span>每</span>
              <ElSelect v-model="batchForm.collectUnit" clearable placeholder="固定枚举" style="width: 120px">
                <ElOption label="分钟" value="minute" />
                <ElOption label="小时" value="hour" />
                <ElOption label="天" value="day" />
              </ElSelect>
              <span>采集</span>
              <ElInput v-model.number="batchForm.collectTimes" type="number" style="width: 120px" />
              <span>次</span>
            </div>
          </ElFormItem>
          <ElFormItem label="链接超时(ms)">
            <ElInput v-model.number="batchForm.connectTimeout" type="number" />
          </ElFormItem>
          <ElFormItem label="超时查询(ms)">
            <ElInput v-model.number="batchForm.queryTimeout" type="number" />
          </ElFormItem>
          <ElFormItem label="端口">
            <ElInput v-model.number="batchForm.port" type="number" />
          </ElFormItem>
          <ElFormItem label="采集启动时间">
            <ElInput v-model="batchForm.startAt" placeholder="YYYY-MM-DD HH:mm:ss" />
          </ElFormItem>
          <ElFormItem label="重试次数">
            <ElInput v-model.number="batchForm.retryCount" type="number" />
          </ElFormItem>
          <ElFormItem label="重试间隔">
            <ElInput v-model.number="batchForm.retryInterval" type="number" />
          </ElFormItem>
          <ElFormItem label="内容编码">
            <ElInput v-model="batchForm.encoding" />
          </ElFormItem>
          <ElFormItem label="分页获取(ms)">
            <div class="collect-input-with-tip">
              <ElInput v-model.number="batchForm.pageFetchMs" type="number" />
              <ElTooltip content="数值为空无需分页获取，有数值按照数值分页获取" placement="top">
                <ElIcon><InfoFilled /></ElIcon>
              </ElTooltip>
            </div>
          </ElFormItem>
          <ElFormItem label="读取等待(ms)">
            <div class="collect-input-with-tip">
              <ElInput v-model.number="batchForm.readWaitMs" type="number" />
              <ElTooltip content="单条命令返回内容的最大等待时间" placement="top">
                <ElIcon><InfoFilled /></ElIcon>
              </ElTooltip>
            </div>
          </ElFormItem>
          <ElFormItem label="流处理等待(ms)">
            <ElInput v-model.number="batchForm.streamWaitMs" type="number" />
          </ElFormItem>
        </template>
      </ElForm>
      <template #footer>
        <ElButton @click="batchVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitBatchEdit">保存</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="batchDevicePickerVisible" width="760px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">选择设备</span>
          <DialogPrototypeDoc doc-key="device-management-batch-edit" business-short-name="设备管理" />
        </div>
      </template>
      <div class="batch-device-picker-dialog__search">
        <ElInput v-model="batchDevicePickerKeyword" clearable placeholder="输入设备名称/IP/配置获取方式搜索" />
      </div>
      <ElTable
        ref="batchDeviceTableRef"
        :data="batchDevicePickerRows"
        border
        height="420px"
        row-key="id"
        @selection-change="onBatchDeviceSelectionChange"
      >
        <ElTableColumn type="selection" width="44" reserve-selection />
        <ElTableColumn label="设备" min-width="180">
          <template #default="{ row }">
            <span class="device-name-cell cell-line cell-ellipsis">
              <img v-if="row.type === 'firewall'" :src="firewallIconUrl" alt="防火墙" class="device-type-image" />
              <ElIcon v-else class="device-type-icon" :class="`device-type-icon--${row.type}`">
                <component :is="getDeviceTypeIcon(row)" />
              </ElIcon>
              <span>{{ row.name }}</span>
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="ip" label="IP" min-width="140" show-overflow-tooltip />
        <ElTableColumn label="类型" min-width="120">
          <template #default="{ row }">{{ getBatchDeviceTypeText(row) }}</template>
        </ElTableColumn>
        <ElTableColumn label="配置获取方式" min-width="140">
          <template #default="{ row }">{{ getFetchMethodText(row) }}</template>
        </ElTableColumn>
      </ElTable>
      <template #footer>
        <ElButton @click="batchDevicePickerVisible = false">取消</ElButton>
        <ElButton type="primary" :disabled="!batchDevicePickerDraftIds.length" @click="confirmBatchDevicePicker">保存</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="importVisible" width="560px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">导入设备</span>
          <DialogPrototypeDoc doc-key="device-management-import" business-short-name="设备管理" />
        </div>
      </template>
      <ElUpload drag action="#" :auto-upload="false">
        <ElIcon class="el-icon--upload"><Upload /></ElIcon>
        <div class="el-upload__text">将文件拖拽到此处，或 <em>点击上传</em></div>
        <template #tip>
          <div class="el-upload__tip">支持导入 Excel 文件</div>
        </template>
      </ElUpload>
      <div class="import-actions">
        <ElButton link type="primary" @click="onDownloadTemplate">下载导入模板</ElButton>
      </div>
      <template #footer>
        <ElButton @click="importVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitImport">确认导入</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="fetchUpdateVisible" width="560px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">配置更新</span>
          <DialogPrototypeDoc doc-key="device-management-fetch-update" business-short-name="设备管理" />
        </div>
      </template>
      <template v-if="fetchUpdateRow?.fetchMethod === 'import'">
        <ElForm label-width="92px">
          <ElFormItem label="策略文件">
            <ElUpload action="#" :auto-upload="false">
              <ElButton>选择文件</ElButton>
            </ElUpload>
          </ElFormItem>
          <ElFormItem label="备注">
            <ElInput v-model="fetchUpdateRemark" type="textarea" :rows="3" />
          </ElFormItem>
        </ElForm>
      </template>
      <template v-else>
        <ElForm label-width="92px">
          <ElFormItem label="更新方式">
            <ElRadioGroup v-model="fetchUpdateMode">
              <ElRadio value="direct">直接获取</ElRadio>
              <ElRadio value="upload">配置上传</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem v-if="fetchUpdateMode === 'upload'" label="策略文件">
            <ElUpload action="#" :auto-upload="false">
              <ElButton>选择文件</ElButton>
            </ElUpload>
          </ElFormItem>
          <ElFormItem label="备注">
            <ElInput v-model="fetchUpdateRemark" type="textarea" :rows="3" />
          </ElFormItem>
        </ElForm>
      </template>
      <template #footer>
        <ElButton @click="fetchUpdateVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitFetchUpdate">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="rowActionVisible" width="520px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">{{ rowActionDialogTitle }}</span>
          <DialogPrototypeDoc doc-key="device-management-row-action" business-short-name="设备管理" />
        </div>
      </template>
      <div class="placeholder-content">{{ rowActionTitle }}弹窗占位，内容后续补充。</div>
      <template #footer>
        <ElButton @click="rowActionVisible = false">关闭</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.device-management-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.device-management-page__content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.device-management-page__layout-root {
  flex: 1;
  min-height: 0;
}

.device-management-page__layout-root :deep(.device-tree-layout-shell__aside) {
  overflow: visible;
}

.device-management-page__layout-root :deep(.device-tree-layout-shell__handle) {
  z-index: 20;
}

.device-management-page__layout-root :deep(.device-tree-layout-shell__main) {
  position: relative;
  z-index: 1;
}

.device-management-page__main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.device-management-page__header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.policy-open__stat-tags-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.policy-open__section-divider {
  height: 1px;
  background: var(--el-border-color-lighter);
  margin-bottom: 10px;
}

.policy-open__stat-tags-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.policy-open__stat-tags {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.policy-open__stat-tag {
  cursor: pointer;
}

.policy-open__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  margin: 0 0 8px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  flex-shrink: 0;
}

.policy-open__filter-input {
  width: 160px;
}

.policy-open__filter-select {
  width: 140px;
}

.policy-open__filter-icon {
  flex-shrink: 0;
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
  margin-bottom: 8px;
}

.policy-open__toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  flex-shrink: 0;
}

.device-name-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.device-type-icon {
  width: 1em;
  height: 1em;
  font-size: inherit;
  line-height: 1;
  flex-shrink: 0;
}

.device-type-image {
  width: 1em;
  height: 1em;
  object-fit: contain;
  flex-shrink: 0;
}

.device-type-icon--firewall {
  color: var(--el-color-danger);
}

.device-type-icon--router-switch {
  color: var(--el-color-warning);
}

.device-type-icon--load-balance {
  color: var(--el-color-primary);
}

.device-type-icon--other {
  color: var(--el-color-info);
}

.fetch-tag {
  cursor: pointer;
}

.fetch-tag__inner {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.fetch-tag__icon {
  font-size: 12px;
}

.analysis-flags {
  font-size: 12px;
  color: var(--el-text-color-regular);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.placeholder-content {
  min-height: 100px;
  color: var(--el-text-color-secondary);
}

.batch-tip {
  margin-bottom: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning-dark-2);
  font-size: 12px;
}

.batch-device-picker {
  width: 100%;
  cursor: pointer;
}

.batch-device-picker :deep(.el-input__wrapper),
.batch-device-picker :deep(.el-input__inner) {
  cursor: pointer;
}

.batch-device-picker-dialog__search {
  margin-bottom: 10px;
}

.dialog-title-with-doc {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.batch-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.batch-form :deep(.el-form-item) {
  margin-bottom: 16px;
}

.batch-form__item--full {
  grid-column: 1 / -1;
}

.collect-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.collect-input-with-tip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.import-actions {
  margin-top: 8px;
}

@media (max-width: 1200px) {
  .policy-open__filter-input,
  .policy-open__filter-select {
    width: auto;
    min-width: 140px;
  }
}

@media (max-width: 768px) {
  .batch-form {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .device-management-page :deep(.device-tree-layout-shell) {
    --device-tree-shell-effective-width: min(var(--device-tree-shell-width), 220px);
  }
}
</style>

<style>
.page-doc-dialog .page-doc-body {
  min-height: 120px;
  max-height: 70vh;
  overflow: auto;
}

.page-doc-dialog .page-doc-component-bar {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-extra-light);
}

.page-doc-dialog .page-doc-component-title {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.page-doc-dialog .page-doc-component-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.page-doc-dialog .page-doc-component-button {
  margin: 0;
  border-color: var(--el-border-color);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
}

.page-doc-dialog .page-doc-component-button:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.page-doc-dialog .page-doc-markdown {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
}
</style>
