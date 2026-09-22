<script setup lang="ts">
/**
 * 设备树面板（二维）：按"设备组 / 设备类型"二维组织设备树，设备类型下含品牌子层级。
 * - 支持多选 checkbox，同设备在不同维度出现时自动去重。
 * - 设备节点：右键弹出操作菜单（更新配置、下载配置、编辑设备等）。
 * - 分组节点：右键弹出分组操作菜单（添加设备、添加组、编辑组、删除组）。
 * - 设备节点超 7 天未更新配置 → 显示「超7天」标签 + hover 提示。
 * - 保留：添加设备/组、编辑组、设备属性、配置更新等弹窗。
 */
import { computed, ref, watch } from 'vue';
import {
  ElButton,
  ElCollapse,
  ElCollapseItem,
  ElDatePicker,
  ElDialog,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElRadio,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElSwitch,
  ElTag,
  ElTooltip,
  ElTree,
  ElUpload,
} from 'element-plus';
import {
  ArrowRight,
  CirclePlus,
  UploadFilled,
  Folder,
  Monitor,
  Connection,
  Sort,
  MoreFilled,
  PriceTag,
} from '@element-plus/icons-vue';
import { mockDeviceTree } from '@/api/mock/security-policy';
import SelectDialogPicker from '@/components/选择弹窗.vue';
import { useScopedContextMenu } from '@/composables/useScopedContextMenu';
import {
  useDeviceTreeDimensions,
  getConfigAgeDays,
  TYPE_CATEGORIES,
} from '@/composables/useDeviceTreeDimensions';
import type { DimensionTreeNode } from '@/composables/useDeviceTreeDimensions';
import type { DeviceGroup, DeviceType, FirewallDevice } from '@/types/security-policy';
import {
  addDeviceToGroup,
  addGroup as addGroupOp,
  cloneGroups,
  deleteGroup,
  removeDevice,
  updateGroup,
} from '@/utils/device-tree-ops';

const props = withDefaults(
  defineProps<{
    groups?: DeviceGroup[];
    title?: string;
    mode: 'single' | 'multiple';
    /**
     * 可见的设备类型（默认全部）。
     * 安全策略/命中分析页面应为 ['firewall', 'other']，
     * 配置备份/设备管理页面不传（默认全部）。
     */
    visibleTypes?: DeviceType[];
    /** 单选模式：再次点击已选中节点是否取消选中（默认 true） */
    clearable?: boolean;
    /** 无组设备（未指定设备组的设备，仅挂载「设备类型 → 厂商」维度） */
    ungroupedDevices?: FirewallDevice[];
  }>(),
  { title: '设备', clearable: true },
);

const emit = defineEmits<{
  (e: 'add-device'): void;
  (e: 'update:groups', groups: DeviceGroup[]): void;
  (e: 'selected-devices-change', devices: FirewallDevice[]): void;
}>();

const selectedId = defineModel<string | null>('selectedId', { default: null });
const selectedIds = defineModel<string[]>('selectedIds', { default: () => [] });

const treeGroups = ref<DeviceGroup[]>(cloneGroups(props.groups ?? mockDeviceTree));

/** 无组设备：外部传入 + 组件内操作产生（添加/删除/解散），合并去重 */
const internalUngroupedDevices = ref<FirewallDevice[]>([]);
const ungroupedDevices = computed<FirewallDevice[]>(() => {
  const map = new Map<string, FirewallDevice>();
  for (const d of props.ungroupedDevices ?? []) map.set(d.id, d);
  for (const d of internalUngroupedDevices.value) map.set(d.id, d);
  return [...map.values()];
});

watch(
  () => props.groups,
  (g) => {
    if (g !== undefined) treeGroups.value = cloneGroups(g);
  },
  { deep: true },
);

function emitGroups() {
  emit('update:groups', cloneGroups(treeGroups.value));
}

/* ==================== 工具函数 ==================== */

function isConfigImport(mode: string | undefined): boolean {
  return mode === 'config-import';
}

function getFetchModeLabel(mode: string | undefined): string {
  switch (mode) {
    case 'config-import':
      return '配置导入';
    case 'ssh':
      return 'SSH直连';
    case 'api':
      return 'AIP获取';
    case 'agent':
      return 'Agent转发';
    case 'local':
      return '本地';
    case 'telnet':
      return 'Telnet';
    default:
      return mode || '直连获取';
  }
}

/* ==================== 三维设备树 ==================== */

const deviceKeyword = ref('');

const { collectLeafIds } = useDeviceTreeDimensions(treeGroups.value, props.visibleTypes);

const dimensionRoots = computed(() => {
  const { roots: r } = useDeviceTreeDimensions(
    treeGroups.value,
    props.visibleTypes,
    ungroupedDevices.value,
  );
  return r;
});

const deviceCount = computed(() => {
  const idSet = new Set<string>();
  for (const g of treeGroups.value) {
    for (const d of g.children) {
      idSet.add(d.id);
    }
  }
  for (const d of ungroupedDevices.value) {
    idSet.add(d.id);
  }
  return idSet.size;
});

/** 按关键字过滤 */
const filteredRoots = computed(() => {
  const kw = deviceKeyword.value.trim().toLowerCase();
  if (!kw) return dimensionRoots.value;

  function countLeaves(node: DimensionTreeNode): number {
    if (node.device) return 1;
    return (node.children ?? []).reduce((s, c) => s + countLeaves(c), 0);
  }

  function filterTree(nodes: DimensionTreeNode[]): DimensionTreeNode[] {
    const result: DimensionTreeNode[] = [];
    for (const node of nodes) {
      if (node.device) {
        const name = node.device.name?.toLowerCase?.() ?? '';
        const ip = node.device.ip?.toLowerCase?.() ?? '';
        if (name.includes(kw) || ip.includes(kw)) result.push(node);
        continue;
      }
      const filteredChildren = filterTree(node.children ?? []);
      const labelMatch = node.label.toLowerCase().includes(kw);
      if (filteredChildren.length > 0 || labelMatch) {
        result.push({
          ...node,
          children: filteredChildren.length > 0 ? filteredChildren : node.children,
          count:
            filteredChildren.length > 0
              ? countLeaves({ ...node, children: filteredChildren })
              : node.count,
        });
      }
    }
    return result;
  }
  return filterTree(dimensionRoots.value);
});

const defaultExpandedKeys = computed(() => {
  const keys: string[] = [];
  for (const root of filteredRoots.value) {
    keys.push(root.id);
    for (const child of root.children ?? []) {
      keys.push(child.id);
    }
  }
  return keys;
});

const defaultProps = { children: 'children', label: 'label' };
const treeRef = ref<{ setCurrentKey: (k?: string) => void } | null>(null);

/* ==================== 节点样式 ==================== */

function nodeClass(data: DimensionTreeNode) {
  return {
    'dt3d-node--dim-root': data.isDimensionRoot,
    'dt3d-node--device': !!data.device,
    'dt3d-node--group': !data.device && !data.isDimensionRoot,
  };
}

function getConfigAgeTag(
  device: FirewallDevice | undefined,
): { label: string; type: 'success' | 'warning'; tooltip: string } | null {
  if (!device?.lastConfigUpdatedAt) return null;
  const days = getConfigAgeDays(device);
  const label = days <= 0 ? '今日' : `${days}天前`;
  const type = days >= 7 ? 'warning' : 'success';
  return { label, type, tooltip: `${label}更新` };
}

function isExpandable(data: DimensionTreeNode) {
  return (data.children?.length ?? 0) > 0;
}

function toggleExpand(node: { expanded: boolean; expand: () => void; collapse: () => void }) {
  if (node.expanded) node.collapse();
  else node.expand();
}

/* ==================== 多选处理（去重） ==================== */

const handleTreeCheck = (_data: unknown, checkedInfo: { checkedNodes?: unknown[] }) => {
  if (props.mode !== 'multiple') return;
  const nodes = (checkedInfo?.checkedNodes ?? []) as DimensionTreeNode[];
  const deviceMap = new Map<string, FirewallDevice>();
  for (const node of nodes) {
    const idSet = new Set<string>();
    collectLeafIds(node, idSet);
    for (const g of treeGroups.value) {
      for (const d of g.children) {
        if (idSet.has(d.id) && !deviceMap.has(d.id)) {
          deviceMap.set(d.id, d);
        }
      }
    }
    for (const d of ungroupedDevices.value) {
      if (idSet.has(d.id) && !deviceMap.has(d.id)) {
        deviceMap.set(d.id, d);
      }
    }
  }
  selectedIds.value = [...deviceMap.keys()];
  emit('selected-devices-change', [...deviceMap.values()]);
};

/* ==================== 单选点击 ==================== */

function onNodeClick(data: DimensionTreeNode) {
  if (props.mode !== 'single') return;
  if (!data.device) return;
  const id = data.device.id;
  if (selectedId.value === id) {
    if (props.clearable) {
      selectedId.value = null;
      treeRef.value?.setCurrentKey(undefined);
    }
    return;
  }
  selectedId.value = id;
  treeRef.value?.setCurrentKey(data.id);
}

function clearHighlight() {
  treeRef.value?.setCurrentKey(undefined);
}

watch(
  selectedId,
  (id) => {
    if (props.mode !== 'single') return;
    if (id) {
      treeRef.value?.setCurrentKey('leaf-' + id);
    } else {
      clearHighlight();
    }
  },
  { flush: 'post' },
);

/* ==================== 右键菜单 ==================== */

const contextMenuVisible = ref(false);
const contextMenuMode = ref<'group' | 'device'>('group');
const contextMenuGroupId = ref<string | null>(null);
const contextMenuGroupDefault = ref(false);
const contextMenuIsSystemGroup = ref(false);
const contextDevice = ref<FirewallDevice | null>(null);
const panelRootRef = ref<HTMLElement | null>(null);
const contextMenuRef = ref<HTMLElement | null>(null);
const { menuPosition: contextMenuPosition, openAtClientPoint } = useScopedContextMenu({
  rootRef: panelRootRef,
  getMenuEl: () => contextMenuRef.value,
  isOpen: () => contextMenuVisible.value,
});

function onTreeContextMenu(evt: Event, data: DimensionTreeNode) {
  evt.preventDefault();
  const e = evt as MouseEvent;

  if (data.device) {
    contextMenuMode.value = 'device';
    contextDevice.value = data.device;
    contextMenuVisible.value = true;
    openAtClientPoint(e.clientX, e.clientY);
  } else if (!data.isDimensionRoot) {
    contextMenuMode.value = 'group';
    contextMenuGroupId.value = data.groupId ?? data.id;
    contextMenuGroupDefault.value = false;
    contextMenuIsSystemGroup.value = data.dimension === 'type' || data.dimension === 'brand';
    contextMenuVisible.value = true;
    openAtClientPoint(e.clientX, e.clientY);
  }
}

function closeContextMenu() {
  contextMenuVisible.value = false;
  contextMenuGroupId.value = null;
  contextMenuGroupDefault.value = false;
  contextMenuIsSystemGroup.value = false;
  contextDevice.value = null;
}

/* ==================== 设备操作（右键触发） ==================== */

function deviceMenuUpdateConfig() {
  if (!contextDevice.value) return;
  openConfigUpdateDialog(contextDevice.value);
  closeContextMenu();
}
function deviceMenuDownloadConfig() {
  if (!contextDevice.value) return;
  ElMessage.success('配置下载（占位）');
  closeContextMenu();
}
function deviceMenuEditDevice() {
  if (!contextDevice.value) return;
  openEditDeviceDialog(contextDevice.value);
  closeContextMenu();
}
function deviceMenuDeviceDetail() {
  ElMessage.info('设备详情弹窗（占位）');
  closeContextMenu();
}
function deviceMenuWebLogin() {
  if (!contextDevice.value) return;
  const ip = contextDevice.value.ip?.trim();
  const url = ip ? 'https://' + ip + '/' : 'about:blank';
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    /* ignore */
  }
  ElMessage.info('已尝试打开 Web 管理（占位）');
  closeContextMenu();
}
function deviceMenuDeviceManage() {
  ElMessage.info('设备管理（占位）');
  closeContextMenu();
}
function deviceMenuDeleteDevice() {
  if (!contextDevice.value) return;
  const device = contextDevice.value;
  closeContextMenu();
  ElMessageBox.confirm(
    '删除后，该设备在平台中心的信息将全部清除，历史记录不予保留，且不可恢复。确定删除吗？',
    '删除设备',
    { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
  )
    .then(() => {
      treeGroups.value = removeDevice(treeGroups.value, device.id);
      internalUngroupedDevices.value = internalUngroupedDevices.value.filter((d) => d.id !== device.id);
      emitGroups();
      afterRemoveDevice(device.id);
      ElMessage.success('已删除（本地占位，可对接接口）');
    })
    .catch(() => {});
}
function deviceMenuProperties() {
  if (!contextDevice.value) return;
  const device = contextDevice.value;
  const gl = treeGroups.value.find((g) => g.children.some((d) => d.id === device.id))?.name;
  openDeviceProps(device, gl);
  closeContextMenu();
}
function deviceMenuDownloadAbnormal() {
  if (!contextDevice.value) return;
  const device = contextDevice.value;
  const csvContent =
    '策略ID,策略名称,设备名称,问题描述\n' +
    device.id +
    ',' +
    device.name +
    ',' +
    device.name +
    ',IP或端口格式错误';
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = device.name + '-异常策略.csv';
  link.click();
  URL.revokeObjectURL(url);
  ElMessage.success('已下载 ' + device.name + ' 的异常策略文件');
  closeContextMenu();
}

/* ==================== 分组操作（右键触发） ==================== */

function groupMenuAddDevice() {
  openAddDeviceDialog(contextMenuGroupId.value ?? undefined);
  closeContextMenu();
}
function groupMenuAddGroup() {
  openAddGroupDialog();
}
function groupMenuEditGroup() {
  if (contextMenuGroupDefault.value) return;
  openEditGroupDialog();
}
function groupMenuDeleteGroup() {
  const gid = contextMenuGroupId.value;
  if (!gid || contextMenuGroupDefault.value) {
    closeContextMenu();
    return;
  }
  const g = treeGroups.value.find((x) => x.id === gid);
  const n = g?.children?.length ?? 0;
  closeContextMenu();
  ElMessageBox.confirm(
    '删除后，该组内 ' + n + ' 台设备将不再属于任何组，且不可恢复。确定删除吗？',
    '删除设备组',
    { confirmButtonText: '确定删除', cancelButtonText: '取消', type: 'warning' },
  )
    .then(() => {
      const victim = treeGroups.value.find((x) => x.id === gid);
      if (victim?.children.length) {
        internalUngroupedDevices.value = [...internalUngroupedDevices.value, ...victim.children];
      }
      treeGroups.value = deleteGroup(treeGroups.value, gid);
      emitGroups();
      if (props.mode === 'single' && selectedId.value) {
        const still =
          treeGroups.value.some((gr) =>
            gr.children.some((d) => d.id === selectedId.value),
          ) || ungroupedDevices.value.some((d) => d.id === selectedId.value);
        if (!still) {
          selectedId.value = null;
          clearHighlight();
        }
      }
      if (props.mode === 'multiple') {
        const idSet = new Set([
          ...treeGroups.value.flatMap((gr) => gr.children.map((d) => d.id)),
          ...ungroupedDevices.value.map((d) => d.id),
        ]);
        selectedIds.value = selectedIds.value.filter((id) => idSet.has(id));
      }
      ElMessage.success('已删除组（本地占位）');
    })
    .catch(() => {});
}

/* ==================== 配置更新弹窗 ==================== */

const configUpdateDialogVisible = ref(false);
const configUpdateDevice = ref<FirewallDevice | null>(null);
const configUpdateMode = ref<'direct' | 'import'>('direct');
const configUpdateLoading = ref(false);
const configUpdateFileName = ref('');

function openConfigUpdateDialog(device: FirewallDevice | null) {
  if (!device) return;
  configUpdateDevice.value = device;
  configUpdateFileName.value = '';
  configUpdateLoading.value = false;
  if (isConfigImport(device.fetchMode)) {
    configUpdateMode.value = 'import';
  } else {
    configUpdateMode.value = 'direct';
  }
  configUpdateDialogVisible.value = true;
}

function submitConfigUpdate() {
  if (configUpdateMode.value === 'direct') {
    configUpdateLoading.value = true;
    setTimeout(() => {
      configUpdateLoading.value = false;
      configUpdateDialogVisible.value = false;
      ElMessage.success('配置获取成功（占位，可对接真实接口）');
    }, 1500);
  } else {
    if (!configUpdateFileName.value) {
      ElMessage.warning('请选择配置文件');
      return;
    }
    configUpdateLoading.value = true;
    setTimeout(() => {
      configUpdateLoading.value = false;
      configUpdateDialogVisible.value = false;
      ElMessage.success('配置导入成功（占位，可对接真实接口）');
    }, 2000);
  }
}

function onConfigUpdateFileChange(file: { name: string }) {
  configUpdateFileName.value = file.name;
}

/* ==================== 设备属性弹窗 ==================== */

const devicePropsVisible = ref(false);
const devicePropsDevice = ref<FirewallDevice | null>(null);
const devicePropsGroupLabel = ref('-');

function openDeviceProps(device: FirewallDevice, groupLabel?: string) {
  devicePropsDevice.value = device;
  devicePropsGroupLabel.value = groupLabel ?? '-';
  devicePropsVisible.value = true;
}

function afterRemoveDevice(deviceId: string) {
  if (props.mode === 'single' && selectedId.value === deviceId) {
    selectedId.value = null;
    clearHighlight();
  }
  if (props.mode === 'multiple') {
    selectedIds.value = selectedIds.value.filter((id) => id !== deviceId);
  }
}

/* ==================== 添加/编辑设备弹窗 ==================== */

const deviceFormVisible = ref(false);
const deviceFormMode = ref<'add' | 'edit'>('add');
const editingDeviceId = ref('');
const testLoading = ref(false);
const deviceCollapseActive = ref(['basic', 'fetch']);

const deviceLocationOptions = [
  { label: '互联网边界', value: '互联网边界' },
  { label: '内网边界', value: '内网边界' },
  { label: '数据中心', value: '数据中心' },
  { label: '分支边界', value: '分支边界' },
];
const dnatMatchModeOptions = [
  { label: '先dnat后匹配策略', value: '先dnat后匹配策略' },
  { label: '先策略后dnat', value: '先策略后dnat' },
];
const deployConfigOptions = [
  { label: '允许', value: '允许' },
  { label: '禁止', value: '禁止' },
];
const fetchModeOptions = [
  { label: 'SSH直连', value: 'ssh' },
  { label: 'Agent转发', value: 'agent' },
  { label: 'API获取', value: 'api' },
  { label: 'Telnet', value: 'telnet' },
  { label: '本地', value: 'local' },
  { label: '配置导入', value: 'config-import' },
];
const loginUserOptions = [
  { label: '设备账号', value: '设备账号' },
  { label: '管理员账号', value: '管理员账号' },
];
const collectTypeOptions = [
  { label: '全量采集', value: '全量采集' },
  { label: '增量采集', value: '增量采集' },
];
const topologyGroupOptions = [{ label: '默认组', value: '默认组' }];
const deviceAccountOptions = [
  { id: 'acc-root', name: 'root' },
  { id: 'acc-admin', name: 'admin' },
  { id: 'acc-device', name: '设备账号' },
];
const linkOptions = [
  { id: 'link-internet', name: '互联网链路' },
  { id: 'link-intranet', name: '内网链路' },
];
const credentialOptions = [{ id: 'cred-default', name: '默认硬件监控凭证' }];

function createDefaultDeviceForm(groupId?: string) {
  return {
    name: '',
    model: '',
    topologyGroupId: '默认组',
    hitAnalysisEnabled: true,
    complianceEnabled: true,
    location: '互联网边界',
    accessDataLink: '',
    backupDeviceId: '',
    remark: '',
    ip: '',
    deviceGroupId: groupId ?? '',
    enabled: true,
    backupEnabled: true,
    deployConfig: '允许',
    dnatMatchMode: '先dnat后匹配策略',
    hardwareVersion: '',
    webManage: '',
    hardwareMonitorCredential: '',
    fetchMode: 'ssh',
    loginUser: '设备账号',
    connectTimeout: 60000 as number | undefined,
    devicePort: undefined as number | undefined,
    collectStartTime: '',
    retryCount: 1 as number | undefined,
    contentEncoding: '',
    streamWaitMs: undefined as number | undefined,
    configFile: '',
    deviceAccount: '',
    queryTimeout: 120000 as number | undefined,
    collectType: '',
    collectCycle: '',
    retryInterval: 10 as number | undefined,
    readWaitMs: undefined as number | undefined,
  };
}

const deviceForm = ref(createDefaultDeviceForm());

const usedAsBackupIds = computed(() => {
  const set = new Set<string>();
  for (const g of treeGroups.value) {
    for (const d of g.children ?? []) {
      if (d.backupDeviceId) set.add(d.backupDeviceId);
    }
  }
  for (const d of ungroupedDevices.value) {
    if (d.backupDeviceId) set.add(d.backupDeviceId);
  }
  return set;
});

const backupDeviceCandidates = computed(() => {
  const used = usedAsBackupIds.value;
  const out: FirewallDevice[] = [];
  for (const g of treeGroups.value) {
    for (const d of g.children ?? []) {
      if (used.has(d.id)) continue;
      if (d.backupDeviceId) continue;
      out.push(d);
    }
  }
  for (const d of ungroupedDevices.value) {
    if (used.has(d.id)) continue;
    if (d.backupDeviceId) continue;
    out.push(d);
  }
  return out;
});

const groupPickerItems = computed(() =>
  treeGroups.value.map((g) => ({ id: g.id, name: g.name })),
);

function clearBackupDevice() {
  deviceForm.value.backupDeviceId = '';
}

function resetDeviceForm(groupId?: string) {
  deviceForm.value = createDefaultDeviceForm(groupId ?? '');
}

function openAddDeviceDialog(groupId?: string) {
  deviceFormMode.value = 'add';
  editingDeviceId.value = '';
  resetDeviceForm(groupId ?? '');
  deviceFormVisible.value = true;
}

function openEditDeviceDialog(device: FirewallDevice) {
  deviceFormMode.value = 'edit';
  editingDeviceId.value = device.id;
  resetDeviceForm();
  const f = deviceForm.value;
  f.name = device.name ?? '';
  f.model = device.model ?? '';
  f.ip = device.ip ?? '';
  f.location = device.location ?? '互联网边界';
  f.accessDataLink = device.accessDataLink ?? '';
  f.backupDeviceId = device.backupDeviceId ?? '';
  f.remark = device.remark ?? '';
  f.enabled = device.enabled ?? true;
  f.backupEnabled = device.backupEnabled ?? true;
  f.complianceEnabled = device.complianceEnabled ?? true;
  f.dnatMatchMode = device.dnatMatchMode ?? '先dnat后匹配策略';
  f.hardwareVersion = device.hardwareVersion ?? '';
  f.webManage = (device.webManage ?? '').split(',')[0] ?? '';
  const gid = treeGroups.value.find((g) => g.children.some((d) => d.id === device.id))?.id;
  f.deviceGroupId = gid ?? '';
  const knownModes = new Set(['ssh', 'api', 'agent', 'local', 'telnet', 'config-import']);
  f.fetchMode = knownModes.has(device.fetchMode ?? '') ? (device.fetchMode as string) : 'ssh';
  deviceFormVisible.value = true;
}

function validateDeviceForm(): boolean {
  const name = deviceForm.value.name.trim();
  if (!name) {
    ElMessage.warning('请输入设备名称');
    return false;
  }
  if (name.length > 32) {
    ElMessage.warning('设备名称不超过 32 字');
    return false;
  }
  if (deviceForm.value.fetchMode !== 'config-import' && !deviceForm.value.deviceAccount) {
    ElMessage.warning('请选择设备账号');
    return false;
  }
  return true;
}

function buildDevicePatch(): Partial<FirewallDevice> {
  const f = deviceForm.value;
  return {
    name: f.name.trim(),
    ip: f.ip.trim() || undefined,
    enabled: f.enabled,
    model: f.model.trim() || undefined,
    fetchMode: f.fetchMode || undefined,
    location: f.location || undefined,
    dnatMatchMode: f.dnatMatchMode || undefined,
    webManage: f.webManage || undefined,
    complianceEnabled: f.complianceEnabled,
    backupEnabled: f.backupEnabled,
    hardwareVersion: f.hardwareVersion.trim() || undefined,
    remark: f.remark.trim() || undefined,
    accessDataLink: f.accessDataLink || undefined,
    backupDeviceId: f.backupDeviceId || undefined,
  };
}

function persistDevice(): boolean {
  const patch = buildDevicePatch();
  if (deviceFormMode.value === 'edit' && editingDeviceId.value) {
    treeGroups.value = treeGroups.value.map((g) => ({
      ...g,
      children: g.children.map((d) => (d.id === editingDeviceId.value ? { ...d, ...patch } : d)),
    }));
    emitGroups();
    return true;
  }
  const gid = deviceForm.value.deviceGroupId;
  const device: FirewallDevice = {
    id: 'fw-' + Date.now(),
    policyTotal: 0,
    problemCount: 0,
    name: patch.name ?? '',
    enabled: patch.enabled ?? true,
    ...patch,
  };
  if (gid) {
    if (!treeGroups.value.some((g) => g.id === gid)) {
      ElMessage.error('目标设备组不存在');
      return false;
    }
    treeGroups.value = addDeviceToGroup(treeGroups.value, gid, device);
  } else {
    // 未指定组：设备无组，仅挂载「设备类型 → 厂商」维度
    internalUngroupedDevices.value = [...internalUngroupedDevices.value, device];
  }
  emitGroups();
  emit('add-device');
  return true;
}

function submitDeviceSave() {
  if (!validateDeviceForm()) return;
  if (!persistDevice()) return;
  deviceFormVisible.value = false;
  ElMessage.success(deviceFormMode.value === 'edit' ? '已保存（本地占位）' : '已添加设备（本地占位）');
}

function submitDeviceSaveAndContinue() {
  if (!validateDeviceForm()) return;
  if (!persistDevice()) return;
  ElMessage.success('已保存，可继续添加（本地占位）');
  deviceFormMode.value = 'add';
  editingDeviceId.value = '';
  resetDeviceForm(deviceForm.value.deviceGroupId);
}

function submitDeviceTest() {
  testLoading.value = true;
  setTimeout(() => {
    testLoading.value = false;
    ElMessage.success('连接测试成功（占位）');
  }, 1000);
}

const configFileInputRef = ref<HTMLInputElement | null>(null);

function openConfigFilePicker() {
  configFileInputRef.value?.click();
}

function onConfigFileInputChange(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  deviceForm.value.configFile = file?.name ?? '';
  input.value = '';
}

/* ==================== 添加/编辑组弹窗 ==================== */

const addGroupDialogVisible = ref(false);
const addGroupForm = ref({ name: '', remark: '' });

function openAddGroupDialog() {
  addGroupForm.value = { name: '', remark: '' };
  addGroupDialogVisible.value = true;
}

function submitAddGroup() {
  const name = addGroupForm.value.name.trim();
  if (!name) {
    ElMessage.warning('请输入组名称');
    return;
  }
  if (name.length > 32) {
    ElMessage.warning('组名称不超过 32 字');
    return;
  }
  treeGroups.value = addGroupOp(treeGroups.value, name, addGroupForm.value.remark?.trim());
  emitGroups();
  addGroupDialogVisible.value = false;
  ElMessage.success('已添加组（本地占位）');
}

const editGroupDialogVisible = ref(false);
const editGroupForm = ref({ id: '', name: '', remark: '' });

function openEditGroupDialog() {
  if (contextMenuGroupDefault.value) return;
  const gid = contextMenuGroupId.value;
  if (!gid) return;
  const g = treeGroups.value.find((x) => x.id === gid);
  if (!g) return;
  editGroupForm.value = { id: gid, name: g.name, remark: g.remark ?? '' };
  editGroupDialogVisible.value = true;
}

function submitEditGroup() {
  const name = editGroupForm.value.name.trim();
  if (!name) {
    ElMessage.warning('请输入组名称');
    return;
  }
  if (name.length > 32) {
    ElMessage.warning('组名称不超过 32 字');
    return;
  }
  treeGroups.value = updateGroup(
    treeGroups.value,
    editGroupForm.value.id,
    name,
    editGroupForm.value.remark?.trim(),
  );
  emitGroups();
  editGroupDialogVisible.value = false;
  ElMessage.success('已保存（本地占位）');
}

/* ==================== 工具栏 ==================== */

function onToolbarAddDevice() {
  emit('add-device');
  openAddDeviceDialog();
}
</script>

<template>
  <div
    ref="panelRootRef"
    class="device-tree-3d"
    :class="{ 'device-tree-3d--single': mode === 'single' }"
  >
    <!-- 标题栏 -->
    <div class="dt3d-title-row">
      <span class="dt3d-title">{{ title }}（{{ deviceCount }}）</span>
      <ElTooltip content="添加设备">
        <span class="dt3d-add-icon" @click="onToolbarAddDevice">
          <ElIcon :size="20"><CirclePlus /></ElIcon>
        </span>
      </ElTooltip>
    </div>

    <!-- 搜索栏 -->
    <div class="dt3d-search-row">
      <ElInput
        v-model="deviceKeyword"
        size="small"
        class="dt3d-search"
        placeholder="请输入关键字，回车搜索"
        clearable
      />
      <slot name="device-filter" />
    </div>

    <!-- 三维树 -->
    <div class="dt3d-tree-wrap">
      <!-- 单选模式 -->
      <ElTree
        v-if="mode === 'single'"
        ref="treeRef"
        :data="filteredRoots"
        :props="defaultProps"
        node-key="id"
        highlight-current
        :default-expanded-keys="defaultExpandedKeys"
        :indent="12"
        @node-click="onNodeClick"
        @node-contextmenu="onTreeContextMenu"
      >
        <template #default="{ node, data }">
          <span class="dt3d-node" :class="nodeClass(data)">
            <span class="dt3d-node-icon">
              <ElIcon :size="16">
                <Folder v-if="data.icon === 'icon-device-group'" />
                <Monitor v-else-if="data.icon === 'icon-firewall'" />
                <Connection v-else-if="data.icon === 'icon-router-switch'" />
                <Sort v-else-if="data.icon === 'icon-load-balancer'" />
                <MoreFilled v-else-if="data.icon === 'icon-other-device'" />
                <PriceTag v-else-if="data.icon && data.icon.startsWith('icon-brand')" />
                <Monitor v-else />
              </ElIcon>
            </span>
            <span class="dt3d-node-label">{{ data.label }}</span>
            <span v-if="!data.device && data.count > 0" class="dt3d-node-count"
              >({{ data.count }})</span
            >
            <span
              v-if="data.device && usedAsBackupIds.has(data.device.id)"
              class="dt3d-node-badge dt3d-node-badge--backup"
              title="备用设备"
              >备用</span
            >
            <ElTooltip
              v-if="getConfigAgeTag(data.device)"
              :content="getConfigAgeTag(data.device)?.tooltip"
              placement="top"
            >
              <ElTag
                :type="getConfigAgeTag(data.device)?.type"
                size="small"
                class="dt3d-node-tag"
              >
                {{ getConfigAgeTag(data.device)?.label }}
              </ElTag>
            </ElTooltip>
            <span
              v-if="isExpandable(data)"
              class="dt3d-node-arrow"
              :class="{ 'is-expanded': node.expanded }"
              @click.stop="toggleExpand(node)"
            >
              <ElIcon :size="12"><ArrowRight /></ElIcon>
            </span>
          </span>
        </template>
      </ElTree>

      <!-- 多选模式 -->
      <ElTree
        v-else
        :data="filteredRoots"
        :props="defaultProps"
        show-checkbox
        node-key="id"
        :default-expanded-keys="defaultExpandedKeys"
        :indent="12"
        @check="handleTreeCheck"
        @node-contextmenu="onTreeContextMenu"
      >
        <template #default="{ node, data }">
          <span class="dt3d-node" :class="nodeClass(data)">
            <span class="dt3d-node-icon">
              <ElIcon :size="16">
                <Folder v-if="data.icon === 'icon-device-group'" />
                <Monitor v-else-if="data.icon === 'icon-firewall'" />
                <Connection v-else-if="data.icon === 'icon-router-switch'" />
                <Sort v-else-if="data.icon === 'icon-load-balancer'" />
                <MoreFilled v-else-if="data.icon === 'icon-other-device'" />
                <PriceTag v-else-if="data.icon && data.icon.startsWith('icon-brand')" />
                <Monitor v-else />
              </ElIcon>
            </span>
            <span class="dt3d-node-label">{{ data.label }}</span>
            <span v-if="!data.device && data.count > 0" class="dt3d-node-count"
              >({{ data.count }})</span
            >
            <span
              v-if="data.device && usedAsBackupIds.has(data.device.id)"
              class="dt3d-node-badge dt3d-node-badge--backup"
              title="备用设备"
              >备用</span
            >
            <ElTooltip
              v-if="getConfigAgeTag(data.device)"
              :content="getConfigAgeTag(data.device)?.tooltip"
              placement="top"
            >
              <ElTag
                :type="getConfigAgeTag(data.device)?.type"
                size="small"
                class="dt3d-node-tag"
              >
                {{ getConfigAgeTag(data.device)?.label }}
              </ElTag>
            </ElTooltip>
            <span
              v-if="isExpandable(data)"
              class="dt3d-node-arrow"
              :class="{ 'is-expanded': node.expanded }"
              @click.stop="toggleExpand(node)"
            >
              <ElIcon :size="12"><ArrowRight /></ElIcon>
            </span>
          </span>
        </template>
      </ElTree>
    </div>

    <!-- ========== 右键菜单 ========== -->
    <div
      v-show="contextMenuVisible"
      ref="contextMenuRef"
      class="dt3d-context-menu"
      :style="{ left: contextMenuPosition.x + 'px', top: contextMenuPosition.y + 'px' }"
      @click.stop
    >
      <!-- 分组右键 -->
      <template v-if="contextMenuMode === 'group'">
        <div class="dt3d-context-item" @click="groupMenuAddDevice">添加设备</div>
        <template v-if="!contextMenuIsSystemGroup">
          <div class="dt3d-context-item" @click="groupMenuAddGroup">添加组</div>
          <div
            class="dt3d-context-item"
            :class="{ 'is-disabled': contextMenuGroupDefault }"
            @click="groupMenuEditGroup"
          >
            编辑组
          </div>
          <div
            class="dt3d-context-item is-danger"
            :class="{ 'is-disabled': contextMenuGroupDefault }"
            @click="groupMenuDeleteGroup"
          >
            删除组
          </div>
        </template>
      </template>

      <!-- 设备右键 -->
      <template v-if="contextMenuMode === 'device'">
        <div class="dt3d-context-item" @click="deviceMenuUpdateConfig">更新配置</div>
        <div class="dt3d-context-item" @click="deviceMenuDownloadConfig">下载配置</div>
        <div class="dt3d-context-item" @click="deviceMenuEditDevice">编辑设备</div>
        <div class="dt3d-context-item" @click="deviceMenuDeviceDetail">设备详情</div>
        <div class="dt3d-context-item" @click="deviceMenuWebLogin">Web 登录</div>
        <div class="dt3d-context-item" @click="deviceMenuDeviceManage">设备管理</div>
        <div class="dt3d-context-separator" />
        <div class="dt3d-context-item is-danger" @click="deviceMenuDeleteDevice">删除设备</div>
        <div class="dt3d-context-item" @click="deviceMenuProperties">属性</div>
        <div
          v-if="contextDevice?.abnormalCount && contextDevice.abnormalCount > 0"
          class="dt3d-context-item"
          @click="deviceMenuDownloadAbnormal"
        >
          下载异常策略
        </div>
      </template>
    </div>

    <div v-show="contextMenuVisible" class="dt3d-context-mask" @click="closeContextMenu" />

    <!-- ========== 设备属性弹窗 ========== -->
    <ElDialog v-model="devicePropsVisible" title="属性" width="640px" append-to-body>
      <div class="dt3d-device-props">
        <div class="dt3d-device-props__row">
          <span class="k">名称</span><span class="v">{{ devicePropsDevice?.name || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">IP</span><span class="v">{{ devicePropsDevice?.ip || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">型号</span><span class="v">{{ devicePropsDevice?.model || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">品牌</span><span class="v">{{ devicePropsDevice?.brand || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">设备类型</span
          ><span class="v">{{
            TYPE_CATEGORIES.find((t) => t.key === devicePropsDevice?.deviceType)?.label || '-'
          }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">状态</span
          ><span class="v">{{ devicePropsDevice?.enabled ? '启用' : '停用' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">获取方式</span
          ><span class="v">{{ devicePropsDevice?.fetchMode || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">采集周期</span
          ><span class="v">{{ devicePropsDevice?.collectCycle || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">位置</span><span class="v">{{ devicePropsDevice?.location || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">设备组</span><span class="v">{{ devicePropsGroupLabel }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">DNAT匹配方式</span
          ><span class="v">{{ devicePropsDevice?.dnatMatchMode || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">web管理访问</span
          ><span class="v">{{ devicePropsDevice?.webManage || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">合规分析</span
          ><span class="v">{{ devicePropsDevice?.complianceEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">配置备份</span
          ><span class="v">{{ devicePropsDevice?.backupEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">策略分析</span
          ><span class="v">{{ devicePropsDevice?.policyAnalysisEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">设备性能分析</span
          ><span class="v">{{ devicePropsDevice?.performanceEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">硬件版本</span
          ><span class="v">{{ devicePropsDevice?.hardwareVersion || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">备注</span><span class="v">{{ devicePropsDevice?.remark || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">最近更新时间</span
          ><span class="v">{{ devicePropsDevice?.updatedAt || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">创建时间</span
          ><span class="v">{{ devicePropsDevice?.createdAt || '-' }}</span>
        </div>
        <div class="dt3d-device-props__row">
          <span class="k">创建人</span
          ><span class="v">{{ devicePropsDevice?.createdBy || '-' }}</span>
        </div>
      </div>
    </ElDialog>

    <!-- ========== 添加/编辑设备弹窗 ========== -->
    <ElDialog
      v-model="deviceFormVisible"
      :title="deviceFormMode === 'edit' ? '编辑设备' : '添加设备'"
      width="760px"
      top="5vh"
      class="device-form-dialog"
      append-to-body
    >
      <div class="device-form">
        <ElCollapse v-model="deviceCollapseActive">
          <ElCollapseItem title="基础信息" name="basic">
          <ElForm label-width="100px" @submit.prevent>
            <div class="device-form__grid">
              <ElFormItem label="名称" required>
                <ElInput
                  v-model="deviceForm.name"
                  maxlength="32"
                  show-word-limit
                  placeholder="请输入设备名称"
                />
              </ElFormItem>
              <ElFormItem label="设备IP地址">
                <ElInput v-model="deviceForm.ip" placeholder="请输入设备IP地址" />
              </ElFormItem>
              <ElFormItem label="设备型号">
                <ElInput v-model="deviceForm.model" placeholder="请输入设备型号" />
              </ElFormItem>
              <ElFormItem label="设备组">
                <SelectDialogPicker
                  v-model="deviceForm.deviceGroupId"
                  title="选择设备组"
                  placeholder="点击选择设备组"
                  :items="groupPickerItems"
                  row-key="id"
                  name-key="name"
                />
              </ElFormItem>
              <ElFormItem label="网络拓扑组">
                <ElSelect v-model="deviceForm.topologyGroupId" style="width: 100%">
                  <ElOption
                    v-for="o in topologyGroupOptions"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="状态">
                <ElSwitch
                  v-model="deviceForm.enabled"
                  inline-prompt
                  active-text="启用"
                  inactive-text="停用"
                />
              </ElFormItem>
              <ElFormItem label="命中分析">
                <ElSwitch
                  v-model="deviceForm.hitAnalysisEnabled"
                  inline-prompt
                  active-text="启用"
                  inactive-text="停用"
                />
              </ElFormItem>
              <ElFormItem label="配置备份" required>
                <ElSwitch
                  v-model="deviceForm.backupEnabled"
                  inline-prompt
                  active-text="启用"
                  inactive-text="停用"
                />
              </ElFormItem>
              <ElFormItem label="合规分析" required>
                <ElSwitch
                  v-model="deviceForm.complianceEnabled"
                  inline-prompt
                  active-text="启用"
                  inactive-text="停用"
                />
              </ElFormItem>
              <ElFormItem label="下发配置">
                <ElSelect v-model="deviceForm.deployConfig" style="width: 100%">
                  <ElOption
                    v-for="o in deployConfigOptions"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="设备位置">
                <ElSelect v-model="deviceForm.location" style="width: 100%">
                  <ElOption
                    v-for="o in deviceLocationOptions"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="DNAT匹配方式">
                <ElSelect v-model="deviceForm.dnatMatchMode" style="width: 100%">
                  <ElOption
                    v-for="o in dnatMatchModeOptions"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="关联链路">
                <SelectDialogPicker
                  v-model="deviceForm.accessDataLink"
                  title="选择关联链路"
                  placeholder="点击选择关联链路"
                  :items="linkOptions"
                  row-key="id"
                  name-key="name"
                  clearable
                />
              </ElFormItem>
              <ElFormItem label="硬件版本">
                <ElInput
                  v-model="deviceForm.hardwareVersion"
                  maxlength="16"
                  show-word-limit
                  placeholder="请输入硬件版本"
                />
              </ElFormItem>
              <ElFormItem label="备用设备">
                <SelectDialogPicker
                  v-model="deviceForm.backupDeviceId"
                  title="选择备用设备"
                  placeholder="点击选择备用设备"
                  :items="backupDeviceCandidates"
                  row-key="id"
                  name-key="name"
                  clearable
                  @clear="clearBackupDevice"
                />
              </ElFormItem>
              <ElFormItem label="WEB管理访问">
                <ElRadioGroup v-model="deviceForm.webManage">
                  <ElRadioButton value="HTTP">HTTP</ElRadioButton>
                  <ElRadioButton value="HTTPS">HTTPS</ElRadioButton>
                </ElRadioGroup>
              </ElFormItem>
              <ElFormItem label="硬件监控凭证">
                <SelectDialogPicker
                  v-model="deviceForm.hardwareMonitorCredential"
                  title="选择硬件监控凭证"
                  placeholder="点击选择硬件监控凭证"
                  :items="credentialOptions"
                  row-key="id"
                  name-key="name"
                  clearable
                />
              </ElFormItem>
              <ElFormItem label="备注">
                <ElInput
                  v-model="deviceForm.remark"
                  maxlength="128"
                  show-word-limit
                  placeholder="请输入备注"
                />
              </ElFormItem>
            </div>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem title="配置获取" name="fetch">
          <ElForm label-width="100px" @submit.prevent>
            <div class="device-form__grid">
              <ElFormItem label="获取方式">
                <ElSelect
                  v-model="deviceForm.fetchMode"
                  clearable
                  placeholder="请选择获取方式"
                  style="width: 100%"
                >
                  <ElOption
                    v-for="o in fetchModeOptions"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </ElSelect>
              </ElFormItem>

              <ElFormItem label="配置文件">
                <div class="config-file-picker" @click="openConfigFilePicker">
                  <ElInput
                    :model-value="deviceForm.configFile"
                    readonly
                    placeholder="点击选择本地配置文件"
                  />
                  <input
                    ref="configFileInputRef"
                    type="file"
                    accept=".cfg,.conf,.txt,.zip"
                    style="display: none"
                    @change="onConfigFileInputChange"
                  />
                </div>
              </ElFormItem>

              <template v-if="deviceForm.fetchMode !== 'config-import'">
                <ElFormItem label="登录用户">
                  <ElSelect v-model="deviceForm.loginUser" style="width: 100%">
                    <ElOption
                      v-for="o in loginUserOptions"
                      :key="o.value"
                      :label="o.label"
                      :value="o.value"
                    />
                  </ElSelect>
                </ElFormItem>
                <ElFormItem label="设备账号" required>
                  <SelectDialogPicker
                    v-model="deviceForm.deviceAccount"
                    title="选择设备账号"
                    placeholder="点击选择设备账号"
                    :items="deviceAccountOptions"
                    row-key="id"
                    name-key="name"
                    clearable
                  />
                </ElFormItem>
                <ElFormItem label="连接超时">
                  <ElInput v-model.number="deviceForm.connectTimeout" type="number">
                    <template #suffix>ms</template>
                  </ElInput>
                </ElFormItem>
                <ElFormItem label="查询超时">
                  <ElInput v-model.number="deviceForm.queryTimeout" type="number">
                    <template #suffix>ms</template>
                  </ElInput>
                </ElFormItem>
                <ElFormItem label="设备端口">
                  <ElInput
                    v-model.number="deviceForm.devicePort"
                    type="number"
                    placeholder="请输入设备端口"
                  />
                </ElFormItem>
                <ElFormItem label="采集类型">
                  <ElSelect
                    v-model="deviceForm.collectType"
                    placeholder="请选择"
                    clearable
                    style="width: 100%"
                  >
                    <ElOption
                      v-for="o in collectTypeOptions"
                      :key="o.value"
                      :label="o.label"
                      :value="o.value"
                    />
                  </ElSelect>
                </ElFormItem>
                <ElFormItem label="采集启动时间">
                  <ElDatePicker
                    v-model="deviceForm.collectStartTime"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    placeholder="选择采集启动时间"
                    style="width: 100%"
                  />
                </ElFormItem>
                <ElFormItem label="采集周期">
                  <ElInput v-model="deviceForm.collectCycle" placeholder="请输入采集周期" />
                </ElFormItem>
                <ElFormItem label="重试次数">
                  <ElInput v-model.number="deviceForm.retryCount" type="number" />
                </ElFormItem>
                <ElFormItem label="重试间隔">
                  <ElInput v-model.number="deviceForm.retryInterval" type="number">
                    <template #suffix>s</template>
                  </ElInput>
                </ElFormItem>
                <ElFormItem label="内容编码">
                  <ElInput
                    v-model="deviceForm.contentEncoding"
                    maxlength="16"
                    show-word-limit
                  />
                </ElFormItem>
                <ElFormItem label="读取等待">
                  <ElInput v-model.number="deviceForm.readWaitMs" type="number">
                    <template #suffix>ms</template>
                  </ElInput>
                </ElFormItem>
                <ElFormItem label="流处理等待">
                  <ElInput v-model.number="deviceForm.streamWaitMs" type="number">
                    <template #suffix>ms</template>
                  </ElInput>
                </ElFormItem>
              </template>
            </div>
          </ElForm>
        </ElCollapseItem>
        </ElCollapse>
      </div>
      <template #footer>
        <ElButton :loading="testLoading" @click="submitDeviceTest">测试</ElButton>
        <ElButton v-if="deviceFormMode === 'add'" @click="submitDeviceSaveAndContinue"
          >保存并继续</ElButton
        >
        <ElButton type="primary" @click="submitDeviceSave">保存</ElButton>
      </template>
    </ElDialog>

    <!-- ========== 添加组弹窗 ========== -->
    <ElDialog v-model="addGroupDialogVisible" title="添加设备组" width="480px" append-to-body>
      <ElForm label-width="88px" @submit.prevent>
        <ElFormItem label="组名称" required>
          <ElInput
            v-model="addGroupForm.name"
            placeholder="必填，不超过 32 字"
            maxlength="32"
            show-word-limit
          />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="addGroupForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="addGroupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitAddGroup">确定</ElButton>
      </template>
    </ElDialog>

    <!-- ========== 编辑组弹窗 ========== -->
    <ElDialog v-model="editGroupDialogVisible" title="编辑设备组" width="480px" append-to-body>
      <ElForm label-width="88px" @submit.prevent>
        <ElFormItem label="组名称" required>
          <ElInput
            v-model="editGroupForm.name"
            placeholder="必填，不超过 32 字"
            maxlength="32"
            show-word-limit
          />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="editGroupForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="editGroupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitEditGroup">保存</ElButton>
      </template>
    </ElDialog>

    <!-- ========== 配置更新弹窗 ========== -->
    <ElDialog
      v-model="configUpdateDialogVisible"
      title="更新配置"
      width="520px"
      :close-on-click-modal="false"
      append-to-body
    >
      <div
        v-loading="configUpdateLoading"
        element-loading-text="配置解析中..."
        class="dt3d-config-body"
      >
        <div v-if="configUpdateDevice" class="dt3d-config-info">
          <div class="dt3d-config-info__row">
            <span class="k">设备名称</span><span class="v">{{ configUpdateDevice.name }}</span>
          </div>
          <div class="dt3d-config-info__row">
            <span class="k">设备 IP</span><span class="v">{{ configUpdateDevice.ip || '-' }}</span>
          </div>
          <div class="dt3d-config-info__row">
            <span class="k">当前获取方式</span
            ><span class="v">{{ getFetchModeLabel(configUpdateDevice.fetchMode) }}</span>
          </div>
        </div>
        <ElForm label-width="100px" class="dt3d-config-form">
          <ElFormItem label="更新方式">
            <ElRadioGroup
              v-model="configUpdateMode"
              :disabled="isConfigImport(configUpdateDevice?.fetchMode)"
            >
              <ElRadio value="direct">直接获取</ElRadio>
              <ElRadio value="import">配置导入</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
        </ElForm>
        <div v-if="configUpdateMode === 'import'" class="dt3d-config-upload">
          <ElUpload
            drag
            action=""
            :auto-upload="false"
            :show-file-list="false"
            :on-change="onConfigUpdateFileChange"
            accept=".cfg,.conf,.txt,.zip"
          >
            <ElIcon class="el-icon--upload" :size="48"><UploadFilled /></ElIcon>
            <div class="el-upload__text">将配置文件拖拽到此处，或<em>点击选择文件</em></div>
            <template #tip
              ><div class="el-upload__tip">支持 .cfg / .conf / .txt / .zip 格式</div></template
            >
          </ElUpload>
          <div v-if="configUpdateFileName" class="dt3d-config-file-name">
            已选择：{{ configUpdateFileName }}
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton :disabled="configUpdateLoading" @click="configUpdateDialogVisible = false"
          >取消</ElButton
        >
        <ElButton type="primary" :loading="configUpdateLoading" @click="submitConfigUpdate"
          >确定</ElButton
        >
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.device-tree-3d {
  width: 260px;
  flex-shrink: 0;
  position: relative;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-self: stretch;
  height: 100%;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  padding: 8px;
  overflow: hidden;
  background: var(--el-bg-color-overlay);
}

.dt3d-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  flex-shrink: 0;
}

.dt3d-title {
  font-weight: 500;
  font-size: 13px;
  flex-shrink: 0;
}

.dt3d-add-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(
    135deg,
    var(--el-color-primary) 0%,
    var(--el-color-primary-light-3) 100%
  );
  color: #fff;
  cursor: pointer;
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}

.dt3d-add-icon:hover {
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(var(--el-color-primary-rgb), 0.4);
}

.dt3d-search-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  flex-shrink: 0;
}

.dt3d-search {
  flex: 1;
  min-width: 0;
}

.dt3d-tree-wrap {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 4px;
}

/* 隐藏 el-tree 默认左侧展开箭头，改由行右侧自定义箭头控制 */
.dt3d-tree-wrap :deep(.el-tree-node__expand-icon) {
  display: none;
}

/* 节点样式 */
.dt3d-node {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}

.dt3d-node-icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  color: var(--el-text-color-secondary);
}

.dt3d-node--dim-root > .dt3d-node-icon {
  color: var(--el-color-primary);
}

.dt3d-node--dim-root {
  font-weight: 600;
}

.dt3d-node-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dt3d-node-count {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.dt3d-node-arrow {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  color: var(--el-text-color-placeholder);
  transition: transform 0.2s;
}

.dt3d-node-arrow.is-expanded {
  transform: rotate(90deg);
}

.dt3d-node-badge {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}

.dt3d-node-badge--backup {
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning);
  border: 1px solid var(--el-color-warning-light-5);
}

.dt3d-node-tag {
  flex-shrink: 0;
}

/* 右键菜单 */
.dt3d-context-menu {
  position: absolute;
  z-index: 9999;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  box-shadow: var(--el-box-shadow-light);
  padding: 4px 0;
  min-width: 140px;
}

.dt3d-context-item {
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
  transition: background 0.15s;
}

.dt3d-context-item:hover:not(.is-disabled) {
  background: var(--el-fill-color);
}

.dt3d-context-item.is-disabled {
  cursor: not-allowed;
  opacity: 0.45;
  pointer-events: none;
}

.dt3d-context-item.is-danger {
  color: var(--el-color-danger);
}

.dt3d-context-item.is-danger:hover:not(.is-disabled) {
  background: var(--el-color-danger-light-9);
}

.dt3d-context-separator {
  height: 1px;
  margin: 4px 8px;
  background: var(--el-border-color-lighter);
}

.dt3d-context-mask {
  position: fixed;
  inset: 0;
  z-index: 9998;
}

/* 设备属性 */
.dt3d-device-props__row {
  display: flex;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}

.dt3d-device-props__row .k {
  width: 120px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.dt3d-device-props__row .v {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}

/* 配置更新 */
.dt3d-config-body {
  min-height: 200px;
}

.dt3d-config-info {
  margin-bottom: 12px;
  padding: 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.dt3d-config-info__row {
  display: flex;
  gap: 12px;
  padding: 4px 0;
}

.dt3d-config-info__row .k {
  width: 80px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
  font-size: 13px;
}

.dt3d-config-info__row .v {
  flex: 1;
  min-width: 0;
  word-break: break-word;
  font-size: 13px;
}

.dt3d-config-form {
  margin-bottom: 4px;
}

.dt3d-config-upload {
  padding: 0 0 8px;
}

.dt3d-config-file-name {
  margin-top: 8px;
  padding: 8px 12px;
  background: var(--el-color-success-light-9);
  border-radius: 4px;
  font-size: 13px;
  color: var(--el-color-success);
}

/* 添加/编辑设备弹窗 */
.device-form {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 4px;
}

.device-form__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 24px;
}

.config-file-picker {
  width: 100%;
  cursor: pointer;
}

.config-file-picker :deep(.el-input__inner) {
  cursor: pointer;
}
</style>
