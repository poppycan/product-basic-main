<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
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
  ElMessageBox,
  ElOption,
  ElPagination,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElTree,
  ElTreeSelect,
} from 'element-plus';
import {
  Delete,
  Download,
  Edit,
  FolderAdd,
  Plus,
  Refresh,
  Search,
  Upload,
  View,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PageDocDialog from '@/components/PageDocDialog.vue';
import AssetDetailDrawer from '@/components/AssetDetailDrawer.vue';
import { useAssetInventoryStore } from '@/stores/assetInventory';
import { mockAssets } from '@/api/mock/asset-inventory';
import { isSingleIp } from '@/utils/ip';
import type { AssetCategory, AssetRecord } from '@/types/asset-inventory';

// ═══════════════════════════════════════════════════════
// 固定枚举（按原型写死，不做灵活配置）
// ═══════════════════════════════════════════════════════

const ASSET_TYPE_OPTIONS = [
  '服务器',
  '云主机',
  '普通电脑',
  '防火墙',
  '负载均衡设备',
  '路由器',
  '流量采集设备',
  '其他',
  '弹性云',
  '裸金属',
  '虚拟机',
] as const;
type AssetTypeOption = (typeof ASSET_TYPE_OPTIONS)[number];

const OS_OPTIONS = ['深度', '鸿蒙', '麒麟'] as const;

const TAG_OPTIONS = [
  '客户端点组',
  '服务器资产',
  '互联网资产',
  '外联专线映射',
  'Agent',
  '防火墙管理',
  '路由器管理',
] as const;

/** 资产类型 → 画像类别（与 mockAssets 的 AssetCategory 对齐） */
function typeToCategory(t: AssetTypeOption): AssetCategory {
  if (t === '防火墙') return '安全设备';
  if (t === '路由器' || t === '负载均衡设备' || t === '流量采集设备') return '网络设备';
  if (
    t === '服务器'
    || t === '云主机'
    || t === '虚拟机'
    || t === '裸金属'
    || t === '弹性云'
    || t === '普通电脑'
  ) {
    return '服务器';
  }
  return '其他';
}

// ═══════════════════════════════════════════════════════
// 数据模型：资产行 / 资产组（一级组下可挂二级组，M:N）
// ═══════════════════════════════════════════════════════

interface AssetRow {
  id: string;
  name: string;
  mainIp: string;
  type: AssetTypeOption;
  os: string;
  tags: string[];
  groupIds: string[];
}

interface AssetGroup {
  id: string;
  name: string;
  parentId: string | null;
}

const groups = ref<AssetGroup[]>([]);
const rows = ref<AssetRow[]>([]);

let rowSeq = 1000;
function newRowId(): string {
  rowSeq += 1;
  return `asset-page-${rowSeq}`;
}

let groupSeq = 100;
function newGroupId(): string {
  groupSeq += 1;
  return `asset-group-${groupSeq}`;
}

/** 初始化组（含原型展示的组与 mock 资产的组） */
function seedGroupsData() {
  const mk = (name: string, parentId: string | null = null): AssetGroup => ({
    id: newGroupId(),
    name,
    parentId,
  });
  const g3 = mk('区域3');
  const gAggg = mk('阿嘎嘎嘎', g3.id);
  const g2ded = mk('2ded', g3.id);
  const gZcl = mk('zcl222', g3.id);
  const g5 = mk('区域5');
  const g6 = mk('区域6');
  const gTest = mk('test前期');
  const g81 = mk('81');
  const gInternet = mk('互联网业务组');
  const gOps = mk('运维管理组');
  const gCore = mk('核心业务组');
  const gDb = mk('数据库组');
  const gMonitor = mk('监控组');
  const gEgress = mk('出口安全组');
  const gNet = mk('网络基础设施组');
  groups.value = [
    g3, gAggg, g2ded, gZcl, g5, g6, gTest, g81,
    gInternet, gOps, gCore, gDb, gMonitor, gEgress, gNet,
  ];
  return {
    g3, gAggg, g2ded, gZcl, g5, g6, gTest, g81,
    gInternet, gOps, gCore, gDb, gMonitor, gEgress, gNet,
  };
}

/** 初始化资产行（种子示例数据 + 与策略关联的示例数据） */
function seedRowsData(
  g: ReturnType<typeof seedGroupsData>,
): AssetRow[] {
  const seed: AssetRow[] = [
    { id: 'asset-001', name: 'Pool_gzl_9080', mainIp: '10.0.0.1', type: '服务器', os: '深度', tags: ['服务器资产'], groupIds: [g.gCore.id] },
    { id: 'asset-002', name: 'FW-Core-01', mainIp: '192.168.100.1', type: '防火墙', os: '麒麟', tags: ['防火墙管理', '互联网资产'], groupIds: [g.gEgress.id] },
    { id: 'asset-003', name: 'SW-Distribution-A', mainIp: '10.0.0.8', type: '路由器', os: '深度', tags: ['路由器管理'], groupIds: [g.gNet.id, g.g3.id] },
    { id: 'asset-004', name: 'DB-MySQL-01', mainIp: '172.16.1.50', type: '服务器', os: '麒麟', tags: ['服务器资产'], groupIds: [g.gDb.id] },
    { id: 'asset-005', name: 'Probe-NetMon-01', mainIp: '10.0.0.5', type: '流量采集设备', os: '深度', tags: ['Agent'], groupIds: [g.gMonitor.id] },
    { id: 'asset-006', name: '同仁堂机房', mainIp: '1.1.1.1', type: '服务器', os: '深度', tags: ['互联网资产'], groupIds: [g.gInternet.id] },
    { id: 'asset-007', name: '运维主机', mainIp: '1.1.2.3', type: '服务器', os: '麒麟', tags: ['Agent'], groupIds: [g.gOps.id] },
    { id: 'asset-101', name: 'web-01', mainIp: '172.16.2.10', type: '云主机', os: '深度', tags: ['服务器资产'], groupIds: [g.gCore.id, g.g2ded.id] },
    { id: 'asset-102', name: 'web-02', mainIp: '172.16.2.11', type: '云主机', os: '鸿蒙', tags: ['服务器资产'], groupIds: [g.g2ded.id] },
    { id: 'asset-103', name: 'ecs-01', mainIp: '2001:db8::10', type: '弹性云', os: '深度', tags: ['互联网资产'], groupIds: [g.gAggg.id] },
    { id: 'asset-104', name: 'bm-01', mainIp: '2001:db8::20', type: '裸金属', os: '麒麟', tags: ['服务器资产'], groupIds: [g.g5.id] },
    { id: 'asset-105', name: 'vm-01', mainIp: '10.10.1.5', type: '虚拟机', os: '深度', tags: ['客户端点组'], groupIds: [g.gZcl.id] },
    { id: 'asset-106', name: 'pc-01', mainIp: '192.168.20.5', type: '普通电脑', os: '麒麟', tags: ['客户端点组'], groupIds: [g.g6.id] },
    { id: 'asset-107', name: 'lb-01', mainIp: '10.20.0.1', type: '负载均衡设备', os: '深度', tags: ['服务器资产'], groupIds: [g.gTest.id] },
    { id: 'asset-108', name: 'fw-02', mainIp: '10.30.0.1', type: '防火墙', os: '深度', tags: ['防火墙管理'], groupIds: [g.g81.id] },
    { id: 'asset-109', name: 'rt-01', mainIp: '10.40.0.1', type: '路由器', os: '麒麟', tags: ['路由器管理'], groupIds: [g.g81.id] },
    { id: 'asset-110', name: 'other-01', mainIp: '10.50.0.1', type: '其他', os: '深度', tags: ['外联专线映射'], groupIds: [g.gMonitor.id] },
    { id: 'asset-111', name: 'dc-01', mainIp: '2001:db8::30', type: '裸金属', os: '深度', tags: ['互联网资产'], groupIds: [g.gInternet.id] },
    { id: 'asset-112', name: 'app-01', mainIp: '172.20.1.8', type: '服务器', os: '深度', tags: ['外联专线映射', '服务器资产'], groupIds: [g.gCore.id, g.gAggg.id] },
    { id: 'asset-113', name: 'FW-Edge-02', mainIp: '10.0.0.2', type: '防火墙', os: '麒麟', tags: ['防火墙管理', '互联网资产'], groupIds: [g.gEgress.id] },
  ];
  return seed;
}

/** 同步页面资产 → mockAssets（保证安全策略/命中分析的 IP 画像与联想一致） */
function syncMockAssets() {
  const next: AssetRecord[] = rows.value.map((r) => ({
    id: r.id,
    name: r.name,
    mainIp: r.mainIp,
    mainIpType: r.mainIp.includes(':') ? 'IPv6' : 'IPv4',
    category: typeToCategory(r.type),
    source: 'manual',
    status: '正常',
    tags: [...r.tags],
    assetGroup: groupNamesOf(r).split('、')[0] || undefined,
  }));
  mockAssets.splice(0, mockAssets.length, ...next);
}

const assetStore = useAssetInventoryStore();

onMounted(() => {
  const g = seedGroupsData();
  rows.value = seedRowsData(g);
  syncMockAssets();
  void assetStore.loadAssetList();
});

// ═══════════════════════════════════════════════════════
// 组树：递归去重计数 / 单选过滤 / 再点取消
// ═══════════════════════════════════════════════════════

interface GroupTreeNode {
  id: string;
  name: string;
  parentId: string | null;
  count: number;
  children?: GroupTreeNode[];
}

function subtreeGroupIds(g: AssetGroup): Set<string> {
  const set = new Set<string>([g.id]);
  for (const c of groups.value) {
    if (c.parentId === g.id) {
      for (const id of subtreeGroupIds(c)) set.add(id);
    }
  }
  return set;
}

function assetCountOfGroup(g: AssetGroup): number {
  const ids = subtreeGroupIds(g);
  const assetSet = new Set<string>();
  for (const a of rows.value) {
    if (a.groupIds.some((id) => ids.has(id))) assetSet.add(a.id);
  }
  return assetSet.size;
}

const groupTree = computed<GroupTreeNode[]>(() => {
  const build = (g: AssetGroup): GroupTreeNode => {
    const children = groups.value
      .filter((c) => c.parentId === g.id)
      .map(build);
    return {
      id: g.id,
      name: g.name,
      parentId: g.parentId,
      count: assetCountOfGroup(g),
      children: children.length ? children : undefined,
    };
  };
  return groups.value.filter((g) => !g.parentId).map(build);
});

const groupKeyword = ref('');
const filteredGroupTree = computed<GroupTreeNode[]>(() => {
  const kw = groupKeyword.value.trim();
  if (!kw) return groupTree.value;
  const match = (nodes: GroupTreeNode[]): GroupTreeNode[] =>
    nodes
      .map((n) => ({
        ...n,
        children: n.children ? match(n.children) : undefined,
      }))
      .filter((n) => n.name.includes(kw) || (n.children && n.children.length > 0));
  return match(groupTree.value);
});

const groupFilterId = ref<string | null>(null);
const groupFilterLabel = computed(() => groups.value.find((g) => g.id === groupFilterId.value)?.name ?? '');

const groupFilterSubtreeIds = computed<Set<string> | null>(() => {
  const g = groups.value.find((x) => x.id === groupFilterId.value);
  if (!g) return null;
  return subtreeGroupIds(g);
});

function onGroupNodeClick(node: GroupTreeNode) {
  if (groupFilterId.value === node.id) {
    groupFilterId.value = null;
  } else {
    groupFilterId.value = node.id;
  }
  currentPage.value = 1;
}

function groupNamesOf(a: AssetRow): string {
  return a.groupIds
    .map((id) => groups.value.find((g) => g.id === id)?.name)
    .filter(Boolean)
    .join('、');
}

// ── 右键菜单：新增组 / 编辑 / 删除 / 添加资产 ──

const ctxMenu = reactive({ visible: false, x: 0, y: 0, groupId: '' });

function onNodeContextMenu(event: Event, node: GroupTreeNode) {
  event.preventDefault();
  const e = event as MouseEvent;
  ctxMenu.visible = true;
  ctxMenu.x = e.clientX;
  ctxMenu.y = e.clientY;
  ctxMenu.groupId = node.id;
}

function closeCtxMenu() {
  ctxMenu.visible = false;
}

const groupDialogVisible = ref(false);
const groupDialogMode = ref<'add' | 'edit'>('add');
const groupDialogTargetId = ref<string | null>(null);
const groupDialogName = ref('');

function openAddGroupDialog(parentId: string | null) {
  const parent = groups.value.find((g) => g.id === parentId);
  if (parent && parent.parentId) {
    ElMessage.warning('组最多支持两层，二级组下不能再新增组');
    return;
  }
  groupDialogMode.value = 'add';
  groupDialogTargetId.value = parentId;
  groupDialogName.value = '';
  groupDialogVisible.value = true;
}

function openEditGroupDialog(groupId: string) {
  const g = groups.value.find((x) => x.id === groupId);
  if (!g) return;
  groupDialogMode.value = 'edit';
  groupDialogTargetId.value = groupId;
  groupDialogName.value = g.name;
  groupDialogVisible.value = true;
}

function submitGroupDialog() {
  const name = groupDialogName.value.trim();
  if (!name) {
    ElMessage.warning('请输入组名');
    return;
  }
  if (groupDialogMode.value === 'add') {
    groups.value.push({
      id: newGroupId(),
      name,
      parentId: groupDialogTargetId.value,
    });
    ElMessage.success('新增组成功');
  } else {
    const g = groups.value.find((x) => x.id === groupDialogTargetId.value);
    if (g) {
      g.name = name;
      ElMessage.success('修改组名成功');
    }
  }
  groupDialogVisible.value = false;
}

function confirmDeleteGroup(groupId: string) {
  const g = groups.value.find((x) => x.id === groupId);
  if (!g) return;
  const count = assetCountOfGroup(g);
  ElMessageBox.confirm(
    `删除组「${g.name}」后，该组下${count > 0 ? ` ${count} 条` : ''}资产（含子组资产）将变为未分组，是否确认删除？`,
    '删除组确认',
    { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
  )
    .then(() => {
      const ids = subtreeGroupIds(g);
      rows.value = rows.value.map((a) => ({
        ...a,
        groupIds: a.groupIds.filter((id) => !ids.has(id)),
      }));
      groups.value = groups.value.filter((x) => !ids.has(x.id));
      if (groupFilterId.value && ids.has(groupFilterId.value)) groupFilterId.value = null;
      syncMockAssets();
      void assetStore.notifyAssetChanged();
      ElMessage.success('删除成功');
    })
    .catch(() => undefined);
}

/** 右键「添加资产」：弹出添加弹窗并回显资产组 */
function openAddAssetWithGroup(groupId: string) {
  openAddDialog([groupId]);
}

// ═══════════════════════════════════════════════════════
// 过滤：类型 / 资产标签 / 操作系统（组内 OR、组间 AND）+ 查询 4 字段
// ═══════════════════════════════════════════════════════

const activeTypeFilters = ref<AssetTypeOption[]>([]);
const activeTagFilters = ref<string[]>([]);
const activeOsFilters = ref<string[]>([]);

const queryForm = reactive({ name: '', ip: '', type: '', tag: '' });
const appliedQuery = reactive({ name: '', ip: '', type: '', tag: '' });

function applyQuery() {
  appliedQuery.name = queryForm.name.trim();
  appliedQuery.ip = queryForm.ip.trim();
  appliedQuery.type = queryForm.type;
  appliedQuery.tag = queryForm.tag;
  currentPage.value = 1;
}

function resetQuery() {
  queryForm.name = '';
  queryForm.ip = '';
  queryForm.type = '';
  queryForm.tag = '';
  applyQuery();
}

/** 仅受资产组过滤作用的基础列表（用于类型/标签/OS 的数量统计） */
const groupScopedRows = computed(() => {
  if (!groupFilterSubtreeIds.value) return rows.value;
  return rows.value.filter((a) => a.groupIds.some((id) => groupFilterSubtreeIds.value!.has(id)));
});

const typeFilterOptions = computed(() =>
  ASSET_TYPE_OPTIONS.map((t) => ({
    label: t,
    count: groupScopedRows.value.filter((a) => a.type === t).length,
  })).filter((o) => o.count > 0),
);

const tagFilterOptions = computed(() =>
  TAG_OPTIONS.map((t) => ({
    label: t,
    count: groupScopedRows.value.filter((a) => a.tags.includes(t)).length,
  })).filter((o) => o.count > 0),
);

const osFilterOptions = computed(() =>
  OS_OPTIONS.map((t) => ({
    label: t,
    count: groupScopedRows.value.filter((a) => a.os === t).length,
  })).filter((o) => o.count > 0),
);

function toggleTypeFilter(t: AssetTypeOption) {
  const idx = activeTypeFilters.value.indexOf(t);
  if (idx >= 0) activeTypeFilters.value.splice(idx, 1);
  else activeTypeFilters.value.push(t);
  currentPage.value = 1;
}

function toggleTagFilter(t: string) {
  const idx = activeTagFilters.value.indexOf(t);
  if (idx >= 0) activeTagFilters.value.splice(idx, 1);
  else activeTagFilters.value.push(t);
  currentPage.value = 1;
}

function toggleOsFilter(t: string) {
  const idx = activeOsFilters.value.indexOf(t);
  if (idx >= 0) activeOsFilters.value.splice(idx, 1);
  else activeOsFilters.value.push(t);
  currentPage.value = 1;
}

const filteredRows = computed(() => {
  let list = groupScopedRows.value;
  if (activeTypeFilters.value.length) {
    list = list.filter((a) => activeTypeFilters.value.includes(a.type));
  }
  if (activeTagFilters.value.length) {
    list = list.filter((a) => activeTagFilters.value.some((t) => a.tags.includes(t)));
  }
  if (activeOsFilters.value.length) {
    list = list.filter((a) => activeOsFilters.value.includes(a.os));
  }
  if (appliedQuery.name) list = list.filter((a) => a.name.includes(appliedQuery.name));
  if (appliedQuery.ip) list = list.filter((a) => a.mainIp.includes(appliedQuery.ip));
  if (appliedQuery.type) list = list.filter((a) => a.type === appliedQuery.type);
  if (appliedQuery.tag) list = list.filter((a) => a.tags.includes(appliedQuery.tag));
  return list;
});

// ═══════════════════════════════════════════════════════
// 统计卡：全部资产 / IPv4 / IPv6（占比），随所有过滤条件联动
// ═══════════════════════════════════════════════════════

const stats = computed(() => {
  const total = filteredRows.value.length;
  const v4 = filteredRows.value.filter((a) => /^\d{1,3}(\.\d{1,3}){3}$/.test(a.mainIp)).length;
  const v6 = filteredRows.value.filter((a) => a.mainIp.includes(':')).length;
  const pct = (n: number) => (total ? ((n / total) * 100).toFixed(2) : '0.00');
  return { total, v4, v6, v4Pct: pct(v4), v6Pct: pct(v6) };
});

// ═══════════════════════════════════════════════════════
// 列表：分页 / 多选 / 操作
// ═══════════════════════════════════════════════════════

const currentPage = ref(1);
const pageSize = ref(20);
const selectedRows = ref<AssetRow[]>([]);

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

function onSelectionChange(sel: AssetRow[]) {
  selectedRows.value = sel;
}

// ── 明细：复用全局 IP 画像明细弹窗 ──
function openDetail(row: AssetRow) {
  void assetStore.openDetail(row.id, { activeId: row.id, tabIps: [row.mainIp] });
}

// ── 添加 / 编辑弹窗 ──
const formVisible = ref(false);
const formEditingId = ref<string | null>(null);
const form = reactive({
  name: '',
  mainIp: '',
  type: '' as AssetTypeOption | '',
  os: '',
  tags: [] as string[],
  groupIds: [] as string[],
});
const formGroupTreeData = computed(() => {
  const build = (g: AssetGroup): { id: string; label: string; children?: unknown[] } => {
    const children = groups.value.filter((c) => c.parentId === g.id).map(build);
    return { id: g.id, label: g.name, children: children.length ? children : undefined };
  };
  return groups.value.filter((g) => !g.parentId).map(build);
});

function openAddDialog(prefillGroupIds: string[] = []) {
  formEditingId.value = null;
  form.name = '';
  form.mainIp = '';
  form.type = '';
  form.os = '';
  form.tags = [];
  form.groupIds = [...prefillGroupIds];
  formVisible.value = true;
}

function openEditDialog(row: AssetRow) {
  formEditingId.value = row.id;
  form.name = row.name;
  form.mainIp = row.mainIp;
  form.type = row.type;
  form.os = row.os;
  form.tags = [...row.tags];
  form.groupIds = [...row.groupIds];
  formVisible.value = true;
}

function submitForm() {
  const name = form.name.trim();
  const ip = form.mainIp.trim();
  if (!name) {
    ElMessage.warning('请输入资产名称');
    return;
  }
  if (!ip) {
    ElMessage.warning('请输入资产主IP');
    return;
  }
  if (!isSingleIp(ip)) {
    ElMessage.warning('主IP格式不正确（仅支持单个 IPv4/IPv6 地址）');
    return;
  }
  if (!form.type) {
    ElMessage.warning('请选择资产类型');
    return;
  }
  if (formEditingId.value) {
    const target = rows.value.find((r) => r.id === formEditingId.value);
    if (target) {
      target.name = name;
      target.mainIp = ip;
      target.type = form.type as AssetTypeOption;
      target.os = form.os;
      target.tags = [...form.tags];
      target.groupIds = [...form.groupIds];
    }
    ElMessage.success('保存成功');
  } else {
    rows.value.push({
      id: newRowId(),
      name,
      mainIp: ip,
      type: form.type as AssetTypeOption,
      os: form.os,
      tags: [...form.tags],
      groupIds: [...form.groupIds],
    });
    ElMessage.success('添加成功');
  }
  formVisible.value = false;
  syncMockAssets();
  void assetStore.notifyAssetChanged();
}

// ── 删除（批量 / 单行，阻断弹窗） ──
function confirmDeleteAssets(ids: string[]) {
  if (!ids.length) {
    ElMessage.warning('请先选择要删除的资产');
    return;
  }
  const names = rows.value
    .filter((r) => ids.includes(r.id))
    .map((r) => r.name)
    .slice(0, 3)
    .join('、');
  const more = ids.length > 3 ? ` 等 ${ids.length} 条` : '';
  ElMessageBox.confirm(
    `确认删除选中的 ${ids.length} 条资产（${names}${more}）？删除后该资产的 IP 画像与策略关联将失效，且不可恢复。`,
    '删除确认',
    { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
  )
    .then(() => {
      const idSet = new Set(ids);
      rows.value = rows.value.filter((r) => !idSet.has(r.id));
      syncMockAssets();
      void assetStore.notifyAssetChanged();
      ElMessage.success('删除成功');
    })
    .catch(() => undefined);
}

function deleteBatch() {
  confirmDeleteAssets(selectedRows.value.map((r) => r.id));
}

function deleteRow(row: AssetRow) {
  confirmDeleteAssets([row.id]);
}

// ── 批量加入组（组树多选，不改变原归属） ──
const batchJoinVisible = ref(false);
const batchJoinDraftIds = ref<string[]>([]);

function openBatchJoin() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先选择资产');
    return;
  }
  batchJoinDraftIds.value = [];
  batchJoinVisible.value = true;
}

function submitBatchJoin() {
  const targetIds = batchJoinDraftIds.value;
  if (!targetIds.length) {
    ElMessage.warning('请选择目标组');
    return;
  }
  const selIds = new Set(selectedRows.value.map((r) => r.id));
  rows.value = rows.value.map((a) => {
    if (!selIds.has(a.id)) return a;
    const next = new Set([...a.groupIds, ...targetIds]);
    return { ...a, groupIds: [...next] };
  });
  batchJoinVisible.value = false;
  syncMockAssets();
  void assetStore.notifyAssetChanged();
  ElMessage.success(`已将 ${selIds.size} 条资产加入 ${targetIds.length} 个组`);
}

// ── 导入 ──
const importVisible = ref(false);
const importText = ref('');

function downloadTemplate() {
  const content = ['资产名称,主IP,资产类型,操作系统,资产标签(顿号分隔)',
    '示例资产,192.168.1.100,服务器,深度,服务器资产、互联网资产'].join('\n');
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '资产导入模板.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function submitImport() {
  const text = importText.value.trim();
  if (!text) {
    ElMessage.warning('请粘贴导入内容（每行：名称,主IP,类型,操作系统,标签）');
    return;
  }
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  let added = 0;
  for (const line of lines) {
    const parts = line.split(/[,，\t]/).map((s) => s.trim());
    const name = parts[0] ?? '';
    const mainIp = parts[1] ?? '';
    if (!name || !isSingleIp(mainIp)) continue;
    const type = (ASSET_TYPE_OPTIONS as readonly string[]).includes(parts[2] ?? '')
      ? (parts[2] as AssetTypeOption)
      : '服务器';
    rows.value.push({
      id: newRowId(),
      name,
      mainIp,
      type,
      os: (OS_OPTIONS as readonly string[]).includes(parts[3] ?? '') ? parts[3]! : '',
      tags: (parts[4] ?? '').split('、').map((t) => t.trim()).filter(Boolean),
      groupIds: [],
    });
    added += 1;
  }
  if (added) {
    syncMockAssets();
    void assetStore.notifyAssetChanged();
  }
  importVisible.value = false;
  importText.value = '';
  ElMessage.success(`导入成功 ${added} 条`);
}

// ── 导出（选中 / 所有 / 当前页） ──
async function exportRows(scope: 'selected' | 'all' | 'page') {
  const list =
    scope === 'selected'
      ? selectedRows.value
      : scope === 'page'
        ? pagedRows.value
        : filteredRows.value;
  if (!list.length) {
    ElMessage.warning('没有可导出的数据');
    return;
  }
  const XLSX = await import('xlsx');
  const header = ['序号', '资产名称', '主IP', '所属项目', '资产标签', '资产类型', '操作系统'];
  const data = list.map((r, i) => [
    i + 1,
    r.name,
    r.mainIp,
    groupNamesOf(r),
    r.tags.join('、'),
    r.type,
    r.os,
  ]);
  const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '资产列表');
  XLSX.writeFile(wb, `资产梳理导出_${Date.now()}.xlsx`);
}

// ── 表格索引列 ──
function indexOfPage(idx: number): number {
  return (currentPage.value - 1) * pageSize.value + idx + 1;
}
</script>

<template>
  <PageHeader title="资产梳理" subtitle="资产信息管理与策略关联" variant="simple" class="asset-page-header">
    <template #actions>
      <ElButton type="primary" :icon="Plus" @click="openAddDialog()">添加</ElButton>
      <ElButton :icon="Upload" @click="importVisible = true">导入</ElButton>
      <ElDropdown @command="(cmd: string) => exportRows(cmd as 'selected' | 'all' | 'page')">
        <ElButton :icon="Download">
          导出<ElIcon class="el-icon--right"><i class="el-icon-arrow-down" /></ElIcon>
        </ElButton>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem command="selected">导出选中</ElDropdownItem>
            <ElDropdownItem command="all">导出所有</ElDropdownItem>
            <ElDropdownItem command="page">导出当前页</ElDropdownItem>
          </ElDropdownMenu>
        </template>
      </ElDropdown>
      <ElButton type="danger" plain :icon="Delete" @click="deleteBatch">删除</ElButton>
      <ElButton :icon="FolderAdd" @click="openBatchJoin">批量加入组</ElButton>
      <PageDocDialog
        doc-url="/docs/pages/asset-inventory.md"
        business-short-name="资产梳理"
        tooltip-text="页面说明"
        aria-label="页面说明"
      />
    </template>
  </PageHeader>

  <PageContent class="asset-page">
    <div class="asset-layout">
      <!-- 左侧：资产组树（最多两层） -->
      <aside class="asset-groups">
        <div class="asset-groups__head">资产分组</div>
        <div class="asset-groups__search">
          <ElInput v-model="groupKeyword" placeholder="输入关键字" clearable>
            <template #prefix><ElIcon><Search /></ElIcon></template>
          </ElInput>
        </div>
        <div v-if="groupFilterId" class="asset-groups__active">
          <ElTag closable @close="groupFilterId = null">当前：{{ groupFilterLabel }}</ElTag>
        </div>
        <ElTree
          :data="filteredGroupTree"
          node-key="id"
          :props="{ label: 'name', children: 'children' }"
          :expand-on-click-node="false"
          :highlight-current="false"
          default-expand-all
          class="asset-group-tree"
          @node-click="(node: GroupTreeNode) => onGroupNodeClick(node)"
          @node-contextmenu="(event: Event, node: GroupTreeNode) => onNodeContextMenu(event, node)"
        >
          <template #default="{ data }">
            <span class="asset-group-node" :class="{ 'is-selected': groupFilterId === data.id }">
              <span class="asset-group-node__name">{{ data.name }}</span>
              <span class="asset-group-node__count">{{ data.count }}</span>
            </span>
          </template>
        </ElTree>
      </aside>

      <!-- 右侧：统计 / 过滤 / 查询 / 列表 -->
      <div class="asset-main">
        <!-- 统计卡：全部资产 / IPv4 / IPv6 -->
        <div class="asset-stats">
          <div class="asset-stat-card asset-stat-card--total">
            <div class="asset-stat-card__num">{{ stats.total }}</div>
            <div class="asset-stat-card__label">全部资产</div>
          </div>
          <div class="asset-stat-card">
            <div class="asset-stat-card__num">{{ stats.v4 }}</div>
            <div class="asset-stat-card__label">IPv4 <span class="asset-stat-card__pct">{{ stats.v4Pct }} %</span></div>
          </div>
          <div class="asset-stat-card">
            <div class="asset-stat-card__num">{{ stats.v6 }}</div>
            <div class="asset-stat-card__label">IPv6 <span class="asset-stat-card__pct">{{ stats.v6Pct }} %</span></div>
          </div>
        </div>

        <!-- 资产类型 / 资产标签 / 操作系统 过滤（多选） -->
        <div class="asset-filter-row" v-if="typeFilterOptions.length">
          <span class="asset-filter-row__title">资产类型</span>
          <ElTag
            v-for="o in typeFilterOptions"
            :key="o.label"
            class="asset-filter-tag"
            :effect="activeTypeFilters.includes(o.label) ? 'dark' : 'plain'"
            :type="activeTypeFilters.includes(o.label) ? 'success' : 'info'"
            @click="toggleTypeFilter(o.label)"
          >
            {{ o.label }} {{ o.count }}
          </ElTag>
        </div>
        <div class="asset-filter-row" v-if="tagFilterOptions.length">
          <span class="asset-filter-row__title">资产标签</span>
          <ElTag
            v-for="o in tagFilterOptions"
            :key="o.label"
            class="asset-filter-tag"
            :effect="activeTagFilters.includes(o.label) ? 'dark' : 'plain'"
            :type="activeTagFilters.includes(o.label) ? 'success' : 'info'"
            @click="toggleTagFilter(o.label)"
          >
            {{ o.label }} {{ o.count }}
          </ElTag>
        </div>
        <div class="asset-filter-row" v-if="osFilterOptions.length">
          <span class="asset-filter-row__title">操作系统</span>
          <ElTag
            v-for="o in osFilterOptions"
            :key="o.label"
            class="asset-filter-tag"
            :effect="activeOsFilters.includes(o.label) ? 'dark' : 'plain'"
            :type="activeOsFilters.includes(o.label) ? 'success' : 'info'"
            @click="toggleOsFilter(o.label)"
          >
            {{ o.label }} {{ o.count }}
          </ElTag>
        </div>

        <!-- 查询过滤（固定 4 个） -->
        <div class="asset-query">
          <ElInput v-model="queryForm.name" placeholder="资产名称" clearable class="asset-query__item" @keyup.enter="applyQuery" />
          <ElInput v-model="queryForm.ip" placeholder="资产主IP" clearable class="asset-query__item" @keyup.enter="applyQuery" />
          <ElSelect v-model="queryForm.type" placeholder="资产类型" clearable class="asset-query__item">
            <ElOption v-for="t in ASSET_TYPE_OPTIONS" :key="t" :label="t" :value="t" />
          </ElSelect>
          <ElSelect v-model="queryForm.tag" placeholder="资产标签" clearable class="asset-query__item">
            <ElOption v-for="t in TAG_OPTIONS" :key="t" :label="t" :value="t" />
          </ElSelect>
          <ElButton :icon="Search" @click="applyQuery">查询</ElButton>
          <ElButton :icon="Refresh" @click="resetQuery">重置</ElButton>
        </div>

        <!-- 列表 -->
        <ElTable
          :data="pagedRows"
          row-key="id"
          class="asset-table"
          @selection-change="onSelectionChange"
        >
          <ElTableColumn type="selection" width="44" />
          <ElTableColumn label="序号" width="64">
            <template #default="{ $index }">{{ indexOfPage($index) }}</template>
          </ElTableColumn>
          <ElTableColumn prop="name" label="资产名称" min-width="160" show-overflow-tooltip />
          <ElTableColumn prop="mainIp" label="主IP" width="150" show-overflow-tooltip />
          <ElTableColumn label="所属项目" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ groupNamesOf(row) || '-' }}</template>
          </ElTableColumn>
          <ElTableColumn label="资产标签" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <span v-if="row.tags.length">{{ row.tags.join('、') }}</span>
              <span v-else>-</span>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="type" label="资产类型" width="120" />
          <ElTableColumn label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <ElTooltip content="明细"><ElButton link type="primary" :icon="View" @click="openDetail(row)" /></ElTooltip>
              <ElTooltip content="编辑"><ElButton link type="primary" :icon="Edit" @click="openEditDialog(row)" /></ElTooltip>
              <ElTooltip content="删除"><ElButton link type="danger" :icon="Delete" @click="deleteRow(row)" /></ElTooltip>
            </template>
          </ElTableColumn>
        </ElTable>

        <div v-if="filteredRows.length > 0" class="asset-pagination">
          <span class="asset-pagination__total">共 {{ filteredRows.length }} 条</span>
          <ElPagination
            v-model:current-page="currentPage"
            v-model:page-size="pageSize"
            :total="filteredRows.length"
            :page-sizes="[10, 20, 50, 100]"
            layout="prev, pager, next, sizes"
            background
          />
        </div>
      </div>
    </div>

    <!-- 组树右键菜单 -->
    <div
      v-if="ctxMenu.visible"
      class="asset-ctx-menu"
      :style="{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }"
      @mouseleave="closeCtxMenu"
    >
      <div class="asset-ctx-menu__item" @click="closeCtxMenu(); openAddGroupDialog(ctxMenu.groupId)">新增组</div>
      <div class="asset-ctx-menu__item" @click="closeCtxMenu(); openEditGroupDialog(ctxMenu.groupId)">编辑</div>
      <div class="asset-ctx-menu__item" @click="closeCtxMenu(); openAddAssetWithGroup(ctxMenu.groupId)">添加资产</div>
      <div class="asset-ctx-menu__item asset-ctx-menu__item--danger" @click="closeCtxMenu(); confirmDeleteGroup(ctxMenu.groupId)">删除</div>
    </div>
    <div v-if="ctxMenu.visible" class="asset-ctx-mask" @click="closeCtxMenu" @contextmenu.prevent="closeCtxMenu" />

    <!-- 新增 / 编辑组弹窗 -->
    <ElDialog
      v-model="groupDialogVisible"
      :title="groupDialogMode === 'add' ? '新增组' : '编辑组'"
      width="400px"
      append-to-body
    >
      <ElForm label-width="72px">
        <ElFormItem label="组名" required>
          <ElInput v-model="groupDialogName" maxlength="32" placeholder="请输入组名" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="groupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitGroupDialog">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 添加 / 编辑资产弹窗 -->
    <ElDialog
      v-model="formVisible"
      :title="formEditingId ? '编辑资产' : '添加资产'"
      width="560px"
      append-to-body
    >
      <ElForm label-width="88px">
        <ElFormItem label="资产名称" required>
          <ElInput v-model="form.name" maxlength="128" show-word-limit placeholder="请输入资产名称（允许重名）" />
        </ElFormItem>
        <ElFormItem label="主IP" required>
          <ElInput v-model="form.mainIp" maxlength="39" placeholder="单个 IPv4 / IPv6 地址" />
        </ElFormItem>
        <ElFormItem label="资产类型" required>
          <ElSelect v-model="form.type" placeholder="请选择" class="asset-form__full">
            <ElOption v-for="t in ASSET_TYPE_OPTIONS" :key="t" :label="t" :value="t" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="操作系统">
          <ElSelect v-model="form.os" placeholder="请选择" clearable class="asset-form__full">
            <ElOption v-for="t in OS_OPTIONS" :key="t" :label="t" :value="t" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="资产标签">
          <ElSelect v-model="form.tags" multiple placeholder="请选择" class="asset-form__full">
            <ElOption v-for="t in TAG_OPTIONS" :key="t" :label="t" :value="t" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="所属项目">
          <ElTreeSelect
            v-model="form.groupIds"
            :data="formGroupTreeData"
            multiple
            check-strictly
            show-checkbox
            :props="{ label: 'label', children: 'children' }"
            node-key="id"
            class="asset-form__full"
            placeholder="请选择所属项目（可多选）"
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="formVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitForm">{{ formEditingId ? '保存' : '添加' }}</ElButton>
      </template>
    </ElDialog>

    <!-- 批量加入组弹窗 -->
    <ElDialog v-model="batchJoinVisible" title="批量加入组" width="480px" append-to-body>
      <p class="asset-batch-tip">已选择 {{ selectedRows.length }} 条资产，选择要加入的目标组（可多选，不影响原组归属）：</p>
      <ElTreeSelect
        v-model="batchJoinDraftIds"
        :data="formGroupTreeData"
        multiple
        check-strictly
        show-checkbox
        :props="{ label: 'label', children: 'children' }"
        node-key="id"
        class="asset-form__full"
        placeholder="请选择目标组"
      />
      <template #footer>
        <ElButton @click="batchJoinVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitBatchJoin">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 导入弹窗 -->
    <ElDialog v-model="importVisible" title="导入资产" width="560px" append-to-body>
      <p class="asset-batch-tip">每行一条：资产名称,主IP,资产类型,操作系统,资产标签（顿号分隔），请先下载模板：</p>
      <ElButton link type="primary" :icon="Download" @click="downloadTemplate">下载导入模板</ElButton>
      <ElInput
        v-model="importText"
        type="textarea"
        :rows="8"
        placeholder="示例：\n示例资产,192.168.1.100,服务器,深度,服务器资产、互联网资产"
      />
      <template #footer>
        <ElButton @click="importVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitImport">导入</ElButton>
      </template>
    </ElDialog>

    <!-- 明细：复用全局 IP 画像明细弹窗 -->
    <AssetDetailDrawer />
  </PageContent>
</template>

<style scoped>
.asset-page {
  display: flex;
  flex-direction: column;
}

.asset-layout {
  display: flex;
  gap: 16px;
  min-height: 560px;
}

/* ── 左侧组树 ── */
.asset-groups {
  width: 240px;
  flex-shrink: 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 12px;
  background: var(--el-bg-color);
}

.asset-groups__head {
  font-weight: 600;
  margin-bottom: 10px;
}

.asset-groups__search {
  margin-bottom: 8px;
}

.asset-groups__active {
  margin-bottom: 8px;
}

.asset-group-node {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
  border-radius: 4px;
}

.asset-group-node.is-selected {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
}

.asset-group-node__name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-group-node__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* ── 右侧主区 ── */
.asset-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.asset-stats {
  display: flex;
  gap: 12px;
}

.asset-stat-card {
  flex: 1;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 14px 16px;
  background: var(--el-bg-color);
}

.asset-stat-card--total {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-7);
}

.asset-stat-card__num {
  font-size: 26px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.asset-stat-card__label {
  margin-top: 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.asset-stat-card__pct {
  color: var(--el-color-success);
}

/* ── 过滤行 ── */
.asset-filter-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.asset-filter-row__title {
  font-size: 13px;
  color: var(--el-text-color-regular);
  flex-shrink: 0;
}

.asset-filter-tag {
  cursor: pointer;
}

/* ── 查询区 ── */
.asset-query {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.asset-query__item {
  width: 180px;
}

/* ── 表格与分页 ── */
.asset-table {
  width: 100%;
}

.asset-pagination {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  padding-top: 4px;
}

.asset-pagination__total {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

/* ── 右键菜单 ── */
.asset-ctx-menu {
  position: fixed;
  z-index: 3000;
  min-width: 120px;
  padding: 6px 0;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  box-shadow: var(--el-box-shadow-light);
}

.asset-ctx-menu__item {
  padding: 7px 16px;
  font-size: 13px;
  cursor: pointer;
}

.asset-ctx-menu__item:hover {
  background: var(--el-fill-color-light);
}

.asset-ctx-menu__item--danger {
  color: var(--el-color-danger);
}

.asset-ctx-mask {
  position: fixed;
  inset: 0;
  z-index: 2999;
}

.asset-form__full {
  width: 100%;
}

.asset-batch-tip {
  font-size: 13px;
  color: var(--el-text-color-regular);
  margin-bottom: 10px;
}
</style>
