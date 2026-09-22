<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import {
  ElMessage,
  ElMessageBox,
} from 'element-plus';
import { CircleCheck, CircleClose, Close, Cpu, Delete, Download, Edit, Link, Plus, RefreshRight, Search } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import DedicatedLineTreePanel from '@/components/DedicatedLineTreePanel.vue';
import DedicatedLineManagementPrototypeDoc from '@/components/DedicatedLineManagementPrototypeDoc.vue';
import DedicatedLineFormDialog from '@/components/DedicatedLineFormDialog.vue';
import {
  CARRIER_LABELS,
  type CarrierType,
  type DedicatedLine,
  type DedicatedLineForm,
  type DeviceLineMatchRule,
  type LineAssociationAppDetail,
  type LineAssociationPolicyDetail,
  type LineAssociationRow,
  type LineGroupTreeNode,
} from '@/types/dedicated-line';

// ==================== 常量 ====================
const PAGE_SIZES = [10, 20, 50, 100] as const;
const linePageSize = ref(10);
const rulePageSize = ref(10);
const assocPageSize = ref(10);

// ==================== 空行 ====================
const EMPTY_LINE: DedicatedLine = { id: '', name: '', code: '', enabled: false, targetSegments: [], createdAt: '', updatedAt: '' } as DedicatedLine;
const EMPTY_RULE: DeviceLineMatchRule = { id: '', deviceId: '', deviceName: '', deviceIp: '', deviceEnabled: false, matchEnabled: false, createdAt: '', updatedAt: '' } as DeviceLineMatchRule;
const EMPTY_ASSOC: LineAssociationRow = { id: '', lineId: '', lineName: '', lineNo: '', policyCount: 0, appCount: 0, policies: [], apps: [], calculatedAt: '' } as LineAssociationRow;
const isEmptyRow = (id: string) => id === '';

// ==================== 表格最大高度（CSS flex 处理） ====================

// ==================== 专线组 Mock ====================
const lineGroups = computed<LineGroupTreeNode[]>(() =>
  lineGroupOptions.value.filter((g) => g.value).map((g) => ({
    id: g.value,
    label: g.label,
    isGroup: true,
    count: lineData.value.filter((l) => l.groupId === g.value).length,
  }))
);

const lineGroupOptions = ref([
  { value: '', label: '全部' },
  { value: 'g1', label: '华东专线组' },
  { value: 'g2', label: '华南专线组' },
  { value: 'g3', label: '跨境专线组' },
]);

// ==================== Mock 数据 ====================
function genMockLines(): DedicatedLine[] {
  return [
    { id: 'DL-001', code: 'SZX001', name: '深圳-香港专线', type: '跨境专线', businessDomain: '金融业务', localIp: '10.0.1.1', remoteIp: '10.0.2.1', enabled: true, principal: '张三', principalPhone: '13800138001', principalEmail: 'zhangsan@example.com', carrier: 'telecom', bandwidth: 1000, groupId: 'g1', groupName: '华东专线组', remark: '深圳机房至香港机房', targetSegments: [{ ip: '10.0.0.0', mask: 16 }, { ip: '192.168.1.0', mask: 24 }], createdAt: '2026-07-20 09:00:00', updatedAt: '2026-07-28 14:30:00', createdBy: 'admin', updatedBy: 'admin' },
    { id: 'DL-002', code: 'BJH002', name: '北京-上海专线', type: '国内专线', businessDomain: '办公业务', localIp: '172.16.1.1', remoteIp: '172.16.2.1', enabled: true, principal: '李四', principalPhone: '13800138002', principalEmail: 'lisi@example.com', carrier: 'unicom', bandwidth: 500, groupId: 'g1', groupName: '华东专线组', remark: '', targetSegments: [{ ip: '172.16.0.0', mask: 16 }], createdAt: '2026-07-15 10:00:00', updatedAt: '2026-07-27 11:00:00', createdBy: 'admin', updatedBy: 'admin' },
    { id: 'DL-003', code: 'GZH003', name: '广州-新加坡专线', type: '跨境专线', businessDomain: '电商业务', localIp: '10.10.1.1', remoteIp: '10.20.1.1', enabled: false, principal: '王五', principalPhone: '13800138003', principalEmail: 'wangwu@example.com', carrier: 'mobile', bandwidth: 2000, groupId: 'g2', groupName: '华南专线组', remark: '临时停用，待迁改', targetSegments: [{ ip: '10.10.0.0', mask: 16 }], createdAt: '2026-07-10 08:30:00', updatedAt: '2026-07-25 16:00:00', createdBy: 'admin', updatedBy: 'admin' },
    { id: 'DL-004', code: 'SHH004', name: '上海-东京专线', type: '跨境专线', businessDomain: '游戏业务', localIp: '10.30.1.1', remoteIp: '10.40.1.1', enabled: true, principal: '赵六', principalPhone: '13800138004', principalEmail: 'zhaoliu@example.com', carrier: 'telecom', bandwidth: 5000, groupId: 'g3', groupName: '跨境专线组', remark: '', targetSegments: [{ ip: '10.30.0.0', mask: 16 }, { ip: '10.40.0.0', mask: 16 }], createdAt: '2026-07-18 11:00:00', updatedAt: '2026-07-29 09:00:00', createdBy: 'admin', updatedBy: 'admin' },
    { id: 'DL-005', code: 'GZP005', name: '广州-菲律宾专线', type: '跨境专线', businessDomain: '客服业务', localIp: '10.50.1.1', remoteIp: '10.60.1.1', enabled: true, principal: '孙七', principalPhone: '13800138005', principalEmail: 'sunqi@example.com', carrier: 'mobile', bandwidth: 200, groupId: 'g2', groupName: '华南专线组', remark: '低带宽备用线路', targetSegments: [{ ip: '10.50.0.0', mask: 16 }], createdAt: '2026-07-22 08:00:00', updatedAt: '2026-07-29 08:00:00', createdBy: 'admin', updatedBy: 'admin' },
  ];
}

function genMockRules(): DeviceLineMatchRule[] {
  return [
    { id: 'DR-001', deviceId: 'FW-001', deviceName: 'FW-Core-01', deviceIp: '192.168.100.1', deviceEnabled: true, matchEnabled: true, matchZoneIds: ['zone-trust', 'zone-dmz'], remark: '核心防火墙', createdBy: 'admin', createdAt: '2026-07-20 09:00:00', updatedBy: 'admin', updatedAt: '2026-07-28 14:30:00' },
    { id: 'DR-002', deviceId: 'FW-002', deviceName: 'FW-Edge-01', deviceIp: '192.168.100.2', deviceEnabled: true, matchEnabled: true, matchZoneIds: [], remark: '', createdBy: 'admin', createdAt: '2026-07-20 09:00:00', updatedBy: 'admin', updatedAt: '2026-07-28 14:30:00' },
    { id: 'DR-003', deviceId: 'FW-003', deviceName: 'FW-DMZ-01', deviceIp: '192.168.100.3', deviceEnabled: true, matchEnabled: false, matchZoneIds: ['zone-dmz'], remark: '待维护暂停匹配', createdBy: 'admin', createdAt: '2026-07-20 09:00:00', updatedBy: 'admin', updatedAt: '2026-07-28 14:30:00' },
    { id: 'DR-004', deviceId: 'FW-004', deviceName: 'FW-Backup-01', deviceIp: '192.168.100.4', deviceEnabled: false, matchEnabled: false, matchZoneIds: [], remark: '备用设备，未启用', createdBy: 'admin', createdAt: '2026-07-20 09:00:00', updatedBy: 'admin', updatedAt: '2026-07-28 14:30:00' },
    { id: 'DR-005', deviceId: 'FW-005', deviceName: 'FW-Branch-01', deviceIp: '192.168.100.5', deviceEnabled: true, matchEnabled: true, matchZoneIds: ['zone-trust'], remark: '分支防火墙', createdBy: 'admin', createdAt: '2026-07-22 10:00:00', updatedBy: 'admin', updatedAt: '2026-07-29 10:00:00' },
  ];
}

function genMockAssociations(): LineAssociationRow[] {
  return [
    { id: 'AS-001', lineId: 'DL-001', lineName: '深圳-香港专线', lineNo: 'SZX001', policyCount: 2, appCount: 2, policies: [{ name: 'POL-Allow-ERP', id: 'POL-001', srcIp: '10.0.1.0/24', dstIp: '10.0.2.0/24', srcZone: 'trust', dstZone: 'dmz', port: 'TCP_443', action: '允许', deviceName: 'FW-Core-01', snat: '110.1.1.1', dnat: '-' }, { name: 'POL-Allow-DB', id: 'POL-002', srcIp: '10.0.1.0/24', dstIp: '10.0.3.0/24', srcZone: 'trust', dstZone: 'dmz', port: 'TCP_3306', action: '允许', deviceName: 'FW-Core-01', snat: '-', dnat: '172.16.0.10' }], apps: [{ name: 'ERP系统', business: '金融业务', rules: [{ ip: '10.0.2.10', port: '80', protocol: 'TCP' }, { ip: '10.0.2.10', port: '443', protocol: 'TCP' }] }, { name: '数据库同步', business: '金融业务', rules: [{ ip: '10.0.3.5', port: '3306', protocol: 'TCP' }] }], calculatedAt: '2026-07-29 14:30' },
    { id: 'AS-002', lineId: 'DL-002', lineName: '北京-上海专线', lineNo: 'BJH002', policyCount: 1, appCount: 1, policies: [{ name: 'POL-Allow-OA', id: 'POL-010', srcIp: '172.16.1.0/24', dstIp: '172.16.2.0/24', srcZone: 'trust', dstZone: 'untrust', port: 'TCP_8080', action: '允许', deviceName: 'FW-Edge-01', snat: '110.2.2.2', dnat: '-' }], apps: [{ name: 'OA系统', business: '办公业务', rules: [{ ip: '172.16.2.20', port: '8080', protocol: 'TCP' }] }], calculatedAt: '2026-07-29 14:30' },
    { id: 'AS-003', lineId: 'DL-004', lineName: '上海-东京专线', lineNo: 'SHH004', policyCount: 3, appCount: 3, policies: [{ name: 'POL-Allow-Game', id: 'POL-020', srcIp: '10.30.1.0/24', dstIp: '10.40.1.0/24', srcZone: 'trust', dstZone: 'dmz', port: 'TCP_9000', action: '允许', deviceName: 'FW-Branch-01', snat: '110.3.3.3', dnat: '-' }, { name: 'POL-Allow-CDN', id: 'POL-021', srcIp: '10.30.1.0/24', dstIp: '10.40.2.0/24', srcZone: 'trust', dstZone: 'dmz', port: 'TCP_80', action: '允许', deviceName: 'FW-Branch-01', snat: '-', dnat: '172.16.0.20' }, { name: 'POL-Allow-Log', id: 'POL-022', srcIp: '10.30.2.0/24', dstIp: '10.40.3.0/24', srcZone: 'dmz', dstZone: 'untrust', port: 'UDP_514', action: '允许', deviceName: 'FW-Core-01', snat: '-', dnat: '-' }], apps: [{ name: '游戏服务', business: '游戏业务', rules: [{ ip: '10.40.1.10', port: '9000', protocol: 'TCP' }] }, { name: 'CDN加速', business: '游戏业务', rules: [{ ip: '10.40.2.10', port: '80', protocol: 'TCP' }, { ip: '10.40.2.11', port: '443', protocol: 'TCP' }] }, { name: '日志同步', business: '游戏业务', rules: [{ ip: '10.40.3.10', port: '514', protocol: 'UDP' }] }], calculatedAt: '2026-07-29 14:30' },
    { id: 'AS-004', lineId: 'DL-005', lineName: '广州-菲律宾专线', lineNo: 'GZP005', policyCount: 1, appCount: 1, policies: [{ name: 'POL-Allow-Voice', id: 'POL-030', srcIp: '10.50.1.0/24', dstIp: '10.50.2.0/24', srcZone: 'trust', dstZone: 'dmz', port: 'UDP_5060', action: '允许', deviceName: 'FW-Edge-01', snat: '110.5.5.5', dnat: '-' }], apps: [{ name: '语音网关', business: '客服业务', rules: [{ ip: '10.50.2.10', port: '5060', protocol: 'UDP' }] }], calculatedAt: '2026-07-29 14:30' },
    { id: 'AS-005', lineId: 'DL-003', lineName: '广州-新加坡专线', lineNo: 'GZH003', policyCount: 0, appCount: 0, policies: [], apps: [], calculatedAt: '-' },
  ];
}

// ==================== 状态 ====================
const activeTab = ref<'lines' | 'relations' | 'rules'>('lines');

// --- 树选中 ---
const treeSelectedGroupId = ref<string | null>(null);

// --- Tab 1: 专线管理列表 ---
const lineData = ref<DedicatedLine[]>(genMockLines());
const lineSearchKeyword = ref('');
const linePage = ref(1);
const lineSelectedIds = ref<string[]>([]);

// --- Tab 3: 关联策略设置 ---
const ruleData = ref<DeviceLineMatchRule[]>(genMockRules());
const ruleQuery = reactive({ device: '', status: '', matchZone: '', remark: '' });
const rulePage = ref(1);
const ruleSelectedIds = ref<string[]>([]);

// --- Tab 3: 专线关联关系 ---
const associationData = ref<LineAssociationRow[]>(genMockAssociations());
const assocQuery = reactive({ keyword: '', ip: '', app: '', policy: '' });
const assocPage = ref(1);
const assocSelectedIds = ref<string[]>([]);
const calculating = ref(false);

// --- xlsx 模块 ---
let xlsxModulePromise: Promise<typeof import('xlsx')> | null = null;
function loadXlsx() {
  if (!xlsxModulePromise) { xlsxModulePromise = import('xlsx'); }
  return xlsxModulePromise;
}

// --- 关联明细弹窗 ---
const assocDetailVisible = ref(false);
const assocDetailRow = ref<LineAssociationRow | null>(null);
const assocDetailScrollTo = ref<'policies' | 'apps' | null>(null);
const assocDetailPoliciesRef = ref<HTMLElement | null>(null);
const assocDetailAppsRef = ref<HTMLElement | null>(null);

// --- 弹窗 ---
const formDialogVisible = ref(false);
const formDialogMode = ref<'add' | 'edit'>('add');
const formDialogData = ref<DedicatedLineForm | undefined>();

// --- 规则编辑弹窗 ---
const ruleEditVisible = ref(false);
const ruleEditForm = reactive<Partial<DeviceLineMatchRule> & { matchZoneText: string }>({ matchEnabled: true, matchZoneText: '', remark: '' });
const ruleEditId = ref('');

// ==================== 计算属性 ====================

// 树过滤后的专线列表
const treeFilteredLines = computed(() => {
  if (!treeSelectedGroupId.value) return lineData.value;
  return lineData.value.filter((l) => l.groupId === treeSelectedGroupId.value);
});

// 树过滤后的关联关系列表
const treeFilteredAssociations = computed(() => {
  if (!treeSelectedGroupId.value) return associationData.value;
  const lineMap = new Map(lineData.value.map((l) => [l.id, l]));
  return associationData.value.filter((a) => {
    const line = lineMap.get(a.lineId);
    return line && line.groupId === treeSelectedGroupId.value;
  });
});

// Tab 1 过滤（安全策略风格：单关键字模糊匹配 专线名称/专线号/目标网段IP）
const filteredLines = computed(() => {
  let list = treeFilteredLines.value;
  // 单关键字模糊匹配：专线名称、专线号、目标网段IP
  const kw = lineSearchKeyword.value.trim().toLowerCase();
  if (kw) {
    list = list.filter((l) =>
      l.name.toLowerCase().includes(kw) ||
      (l.code ?? '').toLowerCase().includes(kw) ||
      l.targetSegments.some((s) => s.ip.toLowerCase().includes(kw))
    );
  }
  return list;
});
const pagedLines = computed(() => {
  const start = (linePage.value - 1) * linePageSize.value;
  const slice = filteredLines.value.slice(start, start + linePageSize.value);
  if (slice.length >= linePageSize.value) return slice;
  return [...slice, ...Array.from({ length: linePageSize.value - slice.length }, () => ({ ...EMPTY_LINE }))];
});

// Tab 2 过滤
const filteredRules = computed(() => {
  let list = ruleData.value;
  if (ruleQuery.device.trim()) { const kw = ruleQuery.device.trim().toLowerCase(); list = list.filter((r) => r.deviceName.toLowerCase().includes(kw) || r.deviceIp.toLowerCase().includes(kw)); }
  if (ruleQuery.status === 'enabled') list = list.filter((r) => r.matchEnabled);
  if (ruleQuery.status === 'disabled') list = list.filter((r) => !r.matchEnabled);
  if (ruleQuery.matchZone.trim()) { const kw = ruleQuery.matchZone.trim().toLowerCase(); list = list.filter((r) => (r.matchZoneIds ?? []).some((z) => z.toLowerCase().includes(kw))); }
  if (ruleQuery.remark.trim()) { const kw = ruleQuery.remark.trim().toLowerCase(); list = list.filter((r) => (r.remark ?? '').toLowerCase().includes(kw)); }
  return list;
});
const pagedRules = computed(() => {
  const start = (rulePage.value - 1) * rulePageSize.value;
  const slice = filteredRules.value.slice(start, start + rulePageSize.value);
  if (slice.length >= rulePageSize.value) return slice;
  return [...slice, ...Array.from({ length: rulePageSize.value - slice.length }, () => ({ ...EMPTY_RULE }))];
});

// Tab 3 过滤
const filteredAssociations = computed(() => {
  let list = treeFilteredAssociations.value;
  if (assocQuery.keyword.trim()) { const kw = assocQuery.keyword.trim().toLowerCase(); list = list.filter((a) => a.lineName.toLowerCase().includes(kw) || a.lineNo.toLowerCase().includes(kw)); }
  if (assocQuery.ip.trim()) {
    const kw = assocQuery.ip.trim();
    list = list.filter((a) => {
      const line = lineData.value.find((l) => l.id === a.lineId);
      const targetIps = (line?.targetSegments ?? []).map((s) => s.ip);
      const appIps = a.apps.flatMap((ap) => ap.rules.map((r) => r.ip));
      return targetIps.some((tip) => tip.includes(kw) || kw.includes(tip)) || appIps.some((aip) => aip.includes(kw) || kw.includes(aip));
    });
  }
  if (assocQuery.app.trim()) { const kw = assocQuery.app.trim().toLowerCase(); list = list.filter((a) => a.apps.some((ap) => ap.name.toLowerCase().includes(kw))); }
  if (assocQuery.policy.trim()) { const kw = assocQuery.policy.trim().toLowerCase(); list = list.filter((a) => a.policies.some((p) => p.name.toLowerCase().includes(kw))); }
  return list;
});
const pagedAssociations = computed(() => {
  const start = (assocPage.value - 1) * assocPageSize.value;
  const slice = filteredAssociations.value.slice(start, start + assocPageSize.value);
  if (slice.length >= assocPageSize.value) return slice;
  return [...slice, ...Array.from({ length: assocPageSize.value - slice.length }, () => ({ ...EMPTY_ASSOC }))];
});

// ==================== Tab 切换 ====================
function handleTabChange(tab: 'lines' | 'relations' | 'rules') {
  activeTab.value = tab;
  if (tab === 'rules') treeSelectedGroupId.value = null;
}

// ==================== 专线组操作 ====================
function handleAddGroup(name: string) {
  const id = `g${Date.now()}`;
  lineGroupOptions.value.push({ value: id, label: name });
  ElMessage.success(`已添加专线组「${name}」`);
}
function handleEditGroup(id: string, name: string) {
  const opt = lineGroupOptions.value.find((g) => g.value === id);
  if (opt) opt.label = name;
  ElMessage.success(`已修改为「${name}」`);
}
function handleDeleteGroup(id: string) {
  ElMessageBox.confirm('删除专线组后组下专线不受影响。确认删除该专线组？', '确认删除', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
    .then(() => {
      const idx = lineGroupOptions.value.findIndex((g) => g.value === id);
      if (idx >= 0) lineGroupOptions.value.splice(idx, 1);
      ElMessage.success('专线组已删除，组下专线不受影响');
    })
    .catch(() => {});
}

// ==================== Tab 1 操作 ====================
function searchLines() { linePage.value = 1; }
function resetLineQuery() {
  lineSearchKeyword.value = '';
  linePage.value = 1;
}
function handleLineSelectionChange(ids: string[]) { lineSelectedIds.value = ids; }
function openAddDialog() { formDialogMode.value = 'add'; formDialogVisible.value = true; }
function openEditDialog(row: DedicatedLine) {
  formDialogMode.value = 'edit';
  formDialogData.value = { id: row.id, code: row.code ?? '', name: row.name, type: row.type ?? '', businessDomain: row.businessDomain ?? '', localIp: row.localIp ?? '', remoteIp: row.remoteIp ?? '', enabled: row.enabled, principal: row.principal ?? '', principalPhone: row.principalPhone ?? '', principalEmail: row.principalEmail ?? '', carrier: (row.carrier as CarrierType) ?? '', bandwidth: row.bandwidth, groupId: row.groupId ?? '', remark: row.remark ?? '', targetSegments: [...(row.targetSegments ?? [])] };
  formDialogVisible.value = true;
}
function handleLineSave(data: DedicatedLineForm, _continueAdd: boolean) {
  if (formDialogMode.value === 'add') {
    lineData.value.unshift({ id: `DL-${String(lineData.value.length + 1).padStart(3, '0')}`, code: data.code, name: data.name, type: data.type, businessDomain: data.businessDomain, localIp: data.localIp, remoteIp: data.remoteIp, enabled: data.enabled, principal: data.principal, principalPhone: data.principalPhone, principalEmail: data.principalEmail, carrier: (data.carrier as CarrierType) || undefined, bandwidth: data.bandwidth, groupId: data.groupId, groupName: lineGroupOptions.value.find((g) => g.value === data.groupId)?.label, remark: data.remark, targetSegments: [...data.targetSegments], createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19), updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19), createdBy: 'admin', updatedBy: 'admin' });
    ElMessage.success('添加成功');
  } else {
    const idx = lineData.value.findIndex((l) => l.id === data.id);
    if (idx >= 0) { const orig = lineData.value[idx]!; lineData.value[idx] = { id: orig.id, code: data.code, name: data.name, type: data.type, businessDomain: data.businessDomain, localIp: data.localIp, remoteIp: data.remoteIp, enabled: data.enabled, principal: data.principal, principalPhone: data.principalPhone, principalEmail: data.principalEmail, carrier: (data.carrier as CarrierType) || undefined, bandwidth: data.bandwidth, groupId: data.groupId, groupName: lineGroupOptions.value.find((g) => g.value === data.groupId)?.label, remark: data.remark, targetSegments: [...data.targetSegments], createdAt: orig.createdAt, updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19), createdBy: orig.createdBy, updatedBy: 'admin' }; ElMessage.success('编辑成功'); }
  }
}
async function deleteLine(row: DedicatedLine) {
  await ElMessageBox.confirm('确定删除该专线？', '确认删除', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' });
  lineData.value = lineData.value.filter((l) => l.id !== row.id);
  ElMessage.success('已删除');
}
async function toggleLineStatus(row: DedicatedLine) {
  const target = row.enabled ? '停用' : '启用';
  await ElMessageBox.confirm(`确认${target}专线「${row.name}」？`, '提示', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' });
  row.enabled = !row.enabled; ElMessage.success(row.enabled ? '已启用' : '已停用');
}

// ==================== Tab 1: 从专线列表打开关联明细（自动计算） ====================
async function openAssocDetailFromLine(row: DedicatedLine) {
  calculating.value = true;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16);
  try {
    await new Promise((resolve) => setTimeout(resolve, 800));
    const enabled = row.enabled && row.targetSegments.length > 0;
    const existing = associationData.value.find((a) => a.lineId === row.id);
    const mockPolicyCount = enabled ? 2 + Math.floor(Math.random() * 3) : 0;
    const mockAppCount = enabled ? 1 + Math.floor(Math.random() * 2) : 0;
    const mockPolicies: LineAssociationPolicyDetail[] = enabled ? Array.from({ length: mockPolicyCount }, (_, i) => ({
      name: `POL-${row.code ?? 'XXX'}-${String(i + 1).padStart(3, '0')}`,
      id: `POL-${String(i + 1).padStart(3, '0')}`,
      srcIp: '10.0.0.0/24', dstIp: '192.168.0.0/24',
      srcZone: 'trust', dstZone: 'dmz',
      port: 'TCP_80', action: '允许', deviceName: 'FW-Core-01',
      snat: '-', dnat: '-',
    })) : [];
    const mockApps: LineAssociationAppDetail[] = enabled ? Array.from({ length: mockAppCount }, (_, i) => ({
      name: `应用${i + 1}`, business: '业务域', rules: [{ ip: '10.0.0.1', port: '80', protocol: 'TCP' }],
    })) : [];
    if (existing) {
      existing.policyCount = mockPolicyCount; existing.appCount = mockAppCount;
      existing.policies = mockPolicies; existing.apps = mockApps;
      existing.calculatedAt = enabled ? now : '-';
    } else {
      associationData.value.push({
        id: `AS-${String(associationData.value.length + 1).padStart(3, '0')}`,
        lineId: row.id, lineName: row.name, lineNo: row.code ?? '',
        policyCount: mockPolicyCount, appCount: mockAppCount,
        policies: mockPolicies, apps: mockApps,
        calculatedAt: enabled ? now : '-',
      });
    }
  } finally { calculating.value = false; }

  // 查找关联数据并打开明细弹窗
  const assoc = associationData.value.find((a) => a.lineId === row.id);
  if (!assoc || (assoc.policyCount === 0 && assoc.appCount === 0)) {
    ElMessage.warning('该专线暂无关联数据');
    return;
  }
  assocDetailRow.value = assoc;
  assocDetailScrollTo.value = null;
  assocDetailVisible.value = true;
}

// ==================== Tab 2 操作 ====================
function searchRules() { rulePage.value = 1; }
function resetRuleQuery() { ruleQuery.device = ''; ruleQuery.status = ''; ruleQuery.matchZone = ''; ruleQuery.remark = ''; rulePage.value = 1; }
function handleRuleSelectionChange(ids: string[]) { ruleSelectedIds.value = ids; }
function openRuleEdit(row: DeviceLineMatchRule) { ruleEditId.value = row.id; ruleEditForm.matchEnabled = row.matchEnabled; ruleEditForm.matchZoneText = (row.matchZoneIds ?? []).join(', '); ruleEditForm.remark = row.remark ?? ''; ruleEditVisible.value = true; }
function saveRuleEdit() {
  const idx = ruleData.value.findIndex((r) => r.id === ruleEditId.value);
  if (idx >= 0) { const orig = ruleData.value[idx]!; ruleData.value[idx] = { id: orig.id, deviceId: orig.deviceId, deviceName: orig.deviceName, deviceIp: orig.deviceIp, deviceEnabled: orig.deviceEnabled, createdAt: orig.createdAt, createdBy: orig.createdBy, matchEnabled: ruleEditForm.matchEnabled!, matchZoneIds: ruleEditForm.matchZoneText ? ruleEditForm.matchZoneText.split(',').map((s) => s.trim()).filter(Boolean) : [], remark: ruleEditForm.remark ?? '', updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19), updatedBy: 'admin' }; ElMessage.success('保存成功'); }
  ruleEditVisible.value = false;
}
async function toggleRuleStatus(row: DeviceLineMatchRule) {
  const target = row.matchEnabled ? '停用' : '启用';
  await ElMessageBox.confirm(`确认${target}该专线匹配？`, '提示', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' });
  row.matchEnabled = !row.matchEnabled; row.updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19); ElMessage.success(row.matchEnabled ? '专线匹配已启用' : '专线匹配已停用');
}

// ==================== Tab 3: 计算关联关系 ====================
function searchAssociations() { assocPage.value = 1; }
function resetAssocQuery() { assocQuery.keyword = ''; assocQuery.ip = ''; assocQuery.app = ''; assocQuery.policy = ''; assocPage.value = 1; }
function handleAssocSelectionChange(ids: string[]) { assocSelectedIds.value = ids; }

async function handleCalculate(scope: 'selected' | 'all' | 'page') {
  calculating.value = true;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16);
  try {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    let targetLines: DedicatedLine[];
    if (scope === 'selected') {
      if (assocSelectedIds.value.length === 0) { ElMessage.warning('请先选择要计算的专线'); calculating.value = false; return; }
      targetLines = lineData.value.filter((l) => assocSelectedIds.value.includes(l.id));
    } else if (scope === 'page') {
      const pageIds = pagedAssociations.value.map((a) => a.lineId);
      targetLines = lineData.value.filter((l) => pageIds.includes(l.id));
    } else { targetLines = [...lineData.value]; }
    for (const line of targetLines) {
      const enabled = line.enabled && line.targetSegments.length > 0;
      const existing = associationData.value.find((a) => a.lineId === line.id);
      const mockPolicyCount = enabled ? 2 + Math.floor(Math.random() * 3) : 0;
      const mockAppCount = enabled ? 1 + Math.floor(Math.random() * 2) : 0;
      const mockPolicies: LineAssociationPolicyDetail[] = enabled ? Array.from({ length: mockPolicyCount }, (_, i) => ({
        name: `POL-${line.code ?? 'XXX'}-${String(i + 1).padStart(3, '0')}`,
        id: `POL-${String(i + 1).padStart(3, '0')}`,
        srcIp: '10.0.0.0/24', dstIp: '192.168.0.0/24',
        srcZone: 'trust', dstZone: 'dmz',
        port: 'TCP_80', action: '允许', deviceName: 'FW-Core-01',
        snat: '-', dnat: '-',
      })) : [];
      const mockApps: LineAssociationAppDetail[] = enabled ? Array.from({ length: mockAppCount }, (_, i) => ({
        name: `应用${i + 1}`, business: '业务域', rules: [{ ip: '10.0.0.1', port: '80', protocol: 'TCP' }],
      })) : [];
      if (existing) {
        existing.policyCount = mockPolicyCount; existing.appCount = mockAppCount;
        existing.policies = mockPolicies; existing.apps = mockApps;
        existing.calculatedAt = enabled ? now : '-';
      } else {
        associationData.value.push({
          id: `AS-${String(associationData.value.length + 1).padStart(3, '0')}`,
          lineId: line.id, lineName: line.name, lineNo: line.code ?? '',
          policyCount: mockPolicyCount, appCount: mockAppCount,
          policies: mockPolicies, apps: mockApps,
          calculatedAt: enabled ? now : '-',
        });
      }
    }
    const scopeLabel = scope === 'selected' ? '选中' : scope === 'all' ? '所有' : '当前页';
    ElMessage.success(`已重新计算${scopeLabel}专线关联关系`);
  } finally { calculating.value = false; }
}

// ==================== 关联明细弹窗 ====================
function getLineInfo(row: LineAssociationRow): DedicatedLine | undefined {
  return lineData.value.find((l) => l.id === row.lineId);
}

function openAssocDetail(row: LineAssociationRow, scrollTo: 'policies' | 'apps') {
  assocDetailRow.value = row;
  assocDetailScrollTo.value = scrollTo;
  assocDetailVisible.value = true;
}

function onAssocDetailOpened() {
  if (assocDetailScrollTo.value === 'policies') {
    assocDetailPoliciesRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (assocDetailScrollTo.value === 'apps') {
    assocDetailAppsRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function formatAppIps(rules: Array<{ ip: string; port: string; protocol: string }>): string {
  return [...new Set(rules.map((r) => r.ip))].join(', ');
}

async function exportAssocDetail(row: LineAssociationRow) {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  const policyData = row.policies.map((p) => ({ '策略名称': p.name, '策略ID': p.id, '源域': p.srcZone, '目的域': p.dstZone, '源IP': p.srcIp, '目的IP': p.dstIp, '端口': p.port, 'SNAT': p.snat, 'DNAT': p.dnat, '动作': p.action, '设备': p.deviceName }));
  const ws1 = XLSX.utils.json_to_sheet(policyData.length > 0 ? policyData : [{ '策略名称': '无关联策略' }]);
  XLSX.utils.book_append_sheet(wb, ws1, '关联策略');
  const appData = row.apps.map((a) => ({ '应用': a.name, '业务': a.business, '应用IP': formatAppIps(a.rules) }));
  const ws2 = XLSX.utils.json_to_sheet(appData.length > 0 ? appData : [{ '应用': '无关联应用' }]);
  XLSX.utils.book_append_sheet(wb, ws2, '关联应用');
  XLSX.writeFile(wb, `专线关联明细_${row.lineName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  ElMessage.success('导出成功');
}

// ==================== 批量启用/停用 ====================
function handleBatchEnable(scope: 'selected' | 'all' | 'page', tab: 'lines' | 'rules') {
  const scopeLabel = scope === 'selected' ? '选中' : scope === 'all' ? '所有' : '当前页';
  ElMessageBox.confirm(`确认启用${scopeLabel}${tab === 'lines' ? '专线' : '设备规则'}？`, '提示', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' })
    .then(() => ElMessage.success(`已启用${scopeLabel}${tab === 'lines' ? '专线' : '设备规则'}`))
    .catch(() => {});
}
function handleBatchDisable(scope: 'selected' | 'all' | 'page', tab: 'lines' | 'rules') {
  const scopeLabel = scope === 'selected' ? '选中' : scope === 'all' ? '所有' : '当前页';
  ElMessageBox.confirm(`确认停用${scopeLabel}${tab === 'lines' ? '专线' : '设备规则'}？`, '提示', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' })
    .then(() => ElMessage.success(`已停用${scopeLabel}${tab === 'lines' ? '专线' : '设备规则'}`))
    .catch(() => {});
}

// ==================== 导出 ====================
function handleExport(scope: string, type: 'lines' | 'rules' | 'assoc') {
  const dataMap = { lines: lineData.value, rules: ruleData.value, assoc: associationData.value };
  const data = dataMap[type];
  const scopeLabel = scope === 'selected' ? '选中' : scope === 'all' ? '所有' : '当前页';
  ElMessage.info(`导出${scopeLabel}数据（${data.length}条）— 待对接接口`);
}
</script>

<template>
  <section class="dedicated-line-page">
    <PageHeader title="专线管理" variant="simple">
      <template #actions>
        <DedicatedLineManagementPrototypeDoc />
      </template>
    </PageHeader>

    <PageContent class="dedicated-line-page__content">
      <div class="tab-bar">
        <ElTabs :model-value="activeTab" @update:model-value="handleTabChange($event as 'lines' | 'relations' | 'rules')">
          <ElTabPane label="专线管理列表" name="lines" />
          <!-- v1.3: 专线关联关系 Tab 暂时隐藏，关联明细入口移至 Tab1 操作列 -->
          <!-- <ElTabPane label="专线关联关系" name="relations" /> -->
          <ElTabPane label="关联策略设置" name="rules" />
        </ElTabs>
      </div>

      <!-- ========== Tab 1: 专线管理列表（带左侧树） ========== -->
      <div v-if="activeTab === 'lines'" class="tab-content tab-content--with-tree">
        <DeviceTreeLayoutShell storage-key="dedicated-line.lines" :tree-width="240" collapse-label="收起专线组" expand-label="展开专线组">
          <template #tree>
            <DedicatedLineTreePanel v-model:selected-group-id="treeSelectedGroupId" :groups="lineGroups" @add-group="handleAddGroup" @edit-group="handleEditGroup" @delete-group="handleDeleteGroup" />
          </template>
          <div class="right-panel">
            <!-- 检索栏：安全策略风格 —— 单输入框模糊匹配 + 状态下拉 -->
            <div class="search-bar search-bar--engine">
              <div class="search-row search-row--engine">
                <div class="search-input search-input--engine search-input--segmented">
                  <ElInput
                    v-model="lineSearchKeyword"
                    placeholder="输入专线名称、专线号、专线目标网段IP等检索"
                    clearable
                    class="normal-text-search"
                    @keydown.enter="searchLines"
                  />
                  <div class="search-suffix search-suffix--compact">
                    <ElTooltip content="清空条件">
                      <span class="search-reset-btn" @click="resetLineQuery">
                        <ElIcon class="search-reset-btn__icon"><Close /></ElIcon>
                      </span>
                    </ElTooltip>
                    <span class="search-suffix-end">
                      <ElTooltip content="搜索" placement="bottom">
                        <ElButton size="small" class="search-submit-btn" :icon="Search" @click="searchLines" />
                      </ElTooltip>
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div class="toolbar">
              <ElTooltip content="启用" placement="top">
              <ElDropdown trigger="click" @command="(cmd: string) => handleBatchEnable(cmd as 'selected' | 'all' | 'page', 'lines')">
                <ElButton type="primary" size="small"><ElIcon><CircleCheck /></ElIcon></ElButton>
                <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="lineSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
              </ElDropdown>
              </ElTooltip>
              <ElTooltip content="停用" placement="top">
              <ElDropdown trigger="click" @command="(cmd: string) => handleBatchDisable(cmd as 'selected' | 'all' | 'page', 'lines')">
                <ElButton type="danger" size="small"><ElIcon><CircleClose /></ElIcon></ElButton>
                <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="lineSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
              </ElDropdown>
              </ElTooltip>
              <ElTooltip content="新增" placement="top"><ElButton type="primary" size="small" @click="openAddDialog"><ElIcon><Plus /></ElIcon></ElButton></ElTooltip>
              <ElTooltip content="导出" placement="top">
              <ElDropdown trigger="click" @command="(cmd: string) => handleExport(cmd, 'lines')">
                <ElButton type="primary" size="small"><ElIcon><Download /></ElIcon></ElButton>
                  <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="lineSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
                </ElDropdown>
              </ElTooltip>
            </div>
            <div class="table-wrap">
              <ElTable :data="pagedLines" border stripe :max-height="800" @selection-change="handleLineSelectionChange">
                <ElTableColumn type="selection" width="44" fixed="left" />
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="name" label="专线名称" min-width="160" /><ElTableColumn prop="code" label="专线号" min-width="120" />
                <ElTableColumn prop="type" label="类型" min-width="100" /><ElTableColumn prop="businessDomain" label="业务域" min-width="100" />
                <ElTableColumn prop="localIp" label="本端IP" min-width="140" /><ElTableColumn prop="remoteIp" label="对端IP" min-width="140" />
                <ElTableColumn label="专线状态" min-width="100"><template #default="{ row }"><template v-if="!isEmptyRow(row.id)"><span class="toggle-switch" :class="row.enabled ? 'toggle-switch--on' : 'toggle-switch--off'" @click="toggleLineStatus(row)"><span class="toggle-switch__label">{{ row.enabled ? '启用' : '停用' }}</span><span class="toggle-switch__knob"></span></span></template></template></ElTableColumn>
                <ElTableColumn prop="principal" label="负责人" min-width="100" />
                <ElTableColumn label="运营商" min-width="80"><template #default="{ row }">{{ row.carrier ? CARRIER_LABELS[row.carrier as CarrierType] : '-' }}</template></ElTableColumn>
                <ElTableColumn label="带宽" min-width="90"><template #default="{ row }">{{ row.bandwidth != null ? `${row.bandwidth}M` : '-' }}</template></ElTableColumn>
                <ElTableColumn prop="groupName" label="专线组" min-width="120" />
                <ElTableColumn prop="remark" label="备注" min-width="150" show-overflow-tooltip />
                <ElTableColumn prop="createdBy" label="创建人" min-width="100" /><ElTableColumn prop="createdAt" label="创建时间" min-width="170" />
                <ElTableColumn prop="updatedBy" label="修改人" min-width="100" /><ElTableColumn prop="updatedAt" label="修改时间" min-width="170" />
                <ElTableColumn label="操作" width="160" fixed="right">
                  <template #default="{ row }">
                    <template v-if="!isEmptyRow(row.id)">
                      <ElTooltip content="编辑" placement="top"><ElButton type="primary" text size="small" @click="openEditDialog(row)"><ElIcon><Edit /></ElIcon></ElButton></ElTooltip>
                      <ElTooltip content="关联明细" placement="top"><ElButton type="primary" text size="small" :loading="calculating" @click="openAssocDetailFromLine(row)"><ElIcon><Link /></ElIcon></ElButton></ElTooltip>
                      <ElTooltip content="删除" placement="top"><ElButton type="danger" text size="small" @click="deleteLine(row)"><ElIcon><Delete /></ElIcon></ElButton></ElTooltip>
                    </template>
                  </template>
                </ElTableColumn>
              </ElTable>
            </div>
            <div v-if="filteredLines.length > 0" class="pagination-wrap"><ElPagination v-model:current-page="linePage" v-model:page-size="linePageSize" :total="filteredLines.length" :page-sizes="[...PAGE_SIZES]" layout="total, sizes, prev, pager, next" /></div>
          </div>
        </DeviceTreeLayoutShell>
      </div>

      <!-- ========== Tab 2: 专线关联关系（带左侧树） ========== -->
      <div v-if="activeTab === 'relations'" class="tab-content tab-content--with-tree">
        <DeviceTreeLayoutShell storage-key="dedicated-line.relations" :tree-width="240" collapse-label="收起专线组" expand-label="展开专线组">
          <template #tree>
            <DedicatedLineTreePanel v-model:selected-group-id="treeSelectedGroupId" :groups="lineGroups" @add-group="handleAddGroup" @edit-group="handleEditGroup" @delete-group="handleDeleteGroup" />
          </template>
          <div class="right-panel">
            <div class="search-bar">
              <div class="search-fields">
                <ElInput v-model="assocQuery.keyword" placeholder="专线名称/ID" clearable size="small" style="width:140px" @keyup.enter="searchAssociations" />
                <ElInput v-model="assocQuery.ip" placeholder="IP" clearable size="small" style="width:140px" @keyup.enter="searchAssociations" />
                <ElInput v-model="assocQuery.app" placeholder="应用名称" clearable size="small" style="width:140px" @keyup.enter="searchAssociations" />
                <ElInput v-model="assocQuery.policy" placeholder="策略名称" clearable size="small" style="width:140px" @keyup.enter="searchAssociations" />
                <ElTooltip content="查询" placement="top"><ElButton type="primary" size="small" @click="searchAssociations"><ElIcon><Search /></ElIcon></ElButton></ElTooltip><ElTooltip content="重置" placement="top"><ElButton size="small" @click="resetAssocQuery"><ElIcon><RefreshRight /></ElIcon></ElButton></ElTooltip>
              </div>
            </div>
            <div class="toolbar">
              <ElTooltip content="计算关联关系" placement="top">
              <ElDropdown trigger="click" @command="(cmd: string) => handleCalculate(cmd as 'selected' | 'all' | 'page')">
                <ElButton type="primary" :loading="calculating" size="small"><ElIcon><Cpu /></ElIcon></ElButton>
                  <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="assocSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
                </ElDropdown>
              </ElTooltip>
              <ElTooltip content="导出" placement="top">
              <ElDropdown trigger="click" @command="(cmd: string) => handleExport(cmd, 'assoc')">
                <ElButton type="primary" size="small"><ElIcon><Download /></ElIcon></ElButton>
                  <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="assocSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
                </ElDropdown>
              </ElTooltip>
            </div>
            <div class="table-wrap">
              <ElTable :data="pagedAssociations" border stripe :max-height="800" @selection-change="handleAssocSelectionChange">
                <ElTableColumn type="selection" width="44" fixed="left" />
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="lineName" label="专线名称" min-width="180" />
                <ElTableColumn prop="lineNo" label="专线号" min-width="130" />
                <ElTableColumn label="关联策略" min-width="100">
                  <template #default="{ row }">
                    <template v-if="!isEmptyRow(row.id)">
                      <span class="assoc-count" :class="row.policyCount > 0 ? 'assoc-count--link' : 'assoc-count--zero'" @click="row.policyCount > 0 && openAssocDetail(row, 'policies')">{{ row.policyCount }}</span>
                    </template>
                  </template>
                </ElTableColumn>
                <ElTableColumn label="关联应用" min-width="100">
                  <template #default="{ row }">
                    <template v-if="!isEmptyRow(row.id)">
                      <span class="assoc-count" :class="row.appCount > 0 ? 'assoc-count--link' : 'assoc-count--zero'" @click="row.appCount > 0 && openAssocDetail(row, 'apps')">{{ row.appCount }}</span>
                    </template>
                  </template>
                </ElTableColumn>
                <ElTableColumn prop="calculatedAt" label="计算时间" min-width="160">
                  <template #default="{ row }">{{ row.calculatedAt || '-' }}</template>
                </ElTableColumn>
              </ElTable>
            </div>
            <div v-if="filteredAssociations.length > 0" class="pagination-wrap"><ElPagination v-model:current-page="assocPage" v-model:page-size="assocPageSize" :total="filteredAssociations.length" :page-sizes="[...PAGE_SIZES]" layout="total, sizes, prev, pager, next" /></div>
          </div>
        </DeviceTreeLayoutShell>
      </div>

      <!-- ========== Tab 3: 关联策略设置（全宽，无树） ========== -->
      <div v-if="activeTab === 'rules'" class="tab-content tab-content--full">
        <div class="right-panel">
        <div class="search-bar">
          <div class="search-fields">
            <ElInput v-model="ruleQuery.device" placeholder="网络设备" clearable size="small" style="width:140px" @keyup.enter="searchRules" />
            <ElSelect v-model="ruleQuery.status" placeholder="状态" clearable size="small" style="width:140px"><ElOption label="启用" value="enabled" /><ElOption label="停用" value="disabled" /></ElSelect>
            <ElInput v-model="ruleQuery.matchZone" placeholder="匹配区域" clearable size="small" style="width:140px" @keyup.enter="searchRules" />
            <ElInput v-model="ruleQuery.remark" placeholder="备注" clearable size="small" style="width:140px" @keyup.enter="searchRules" />
            <ElTooltip content="查询" placement="top"><ElButton type="primary" size="small" @click="searchRules"><ElIcon><Search /></ElIcon></ElButton></ElTooltip><ElTooltip content="重置" placement="top"><ElButton size="small" @click="resetRuleQuery"><ElIcon><RefreshRight /></ElIcon></ElButton></ElTooltip>
          </div>
        </div>
        <div class="toolbar">
          <ElTooltip content="启用" placement="top">
          <ElDropdown trigger="click" @command="(cmd: string) => handleBatchEnable(cmd as 'selected' | 'all' | 'page', 'rules')">
            <ElButton type="primary" size="small"><ElIcon><CircleCheck /></ElIcon></ElButton>
            <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="ruleSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
          </ElDropdown>
          </ElTooltip>
          <ElTooltip content="停用" placement="top">
          <ElDropdown trigger="click" @command="(cmd: string) => handleBatchDisable(cmd as 'selected' | 'all' | 'page', 'rules')">
            <ElButton type="danger" size="small"><ElIcon><CircleClose /></ElIcon></ElButton>
            <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="ruleSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
          </ElDropdown>
          </ElTooltip>
          <ElTooltip content="导出" placement="top">
          <ElDropdown trigger="click" @command="(cmd: string) => handleExport(cmd, 'rules')">
            <ElButton type="primary" size="small"><ElIcon><Download /></ElIcon></ElButton>
              <template #dropdown><ElDropdownMenu><ElDropdownItem command="selected" :disabled="ruleSelectedIds.length === 0">选中</ElDropdownItem><ElDropdownItem command="all">所有</ElDropdownItem><ElDropdownItem command="page">当前页</ElDropdownItem></ElDropdownMenu></template>
            </ElDropdown>
          </ElTooltip>
        </div>
        <div class="table-wrap">
          <ElTable :data="pagedRules" border stripe :max-height="800" @selection-change="handleRuleSelectionChange">
            <ElTableColumn type="selection" width="44" fixed="left" />
            <ElTableColumn type="index" label="序号" width="60" />
            <ElTableColumn prop="deviceName" label="网络设备" min-width="150" /><ElTableColumn prop="deviceIp" label="防火墙IP" min-width="150" />
            <ElTableColumn label="防火墙状态" min-width="100"><template #default="{ row }"><ElTag :type="row.deviceEnabled ? 'success' : 'info'" size="small">{{ row.deviceEnabled ? '启用' : '停用' }}</ElTag></template></ElTableColumn>
            <ElTableColumn label="状态" min-width="100"><template #default="{ row }"><template v-if="!isEmptyRow(row.id)"><span class="toggle-switch" :class="row.matchEnabled ? 'toggle-switch--on' : 'toggle-switch--off'" @click="toggleRuleStatus(row)"><span class="toggle-switch__label">{{ row.matchEnabled ? '启用' : '停用' }}</span><span class="toggle-switch__knob"></span></span></template></template></ElTableColumn>
            <ElTableColumn label="匹配区域" min-width="180"><template #default="{ row }">{{ (row.matchZoneIds ?? []).length > 0 ? row.matchZoneIds!.join(', ') : '全部区域' }}</template></ElTableColumn>
            <ElTableColumn prop="remark" label="备注" min-width="180" show-overflow-tooltip />
            <ElTableColumn prop="createdBy" label="创建人" min-width="100" /><ElTableColumn prop="createdAt" label="创建时间" min-width="170" />
            <ElTableColumn prop="updatedBy" label="修改人" min-width="100" /><ElTableColumn prop="updatedAt" label="修改时间" min-width="170" />
            <ElTableColumn label="操作" width="80" fixed="right"><template #default="{ row }"><template v-if="!isEmptyRow(row.id)"><ElTooltip content="编辑" placement="top"><ElButton type="primary" text size="small" @click="openRuleEdit(row)"><ElIcon><Edit /></ElIcon></ElButton></ElTooltip></template></template></ElTableColumn>
          </ElTable>
        </div>
        <div v-if="filteredRules.length > 0" class="pagination-wrap"><ElPagination v-model:current-page="rulePage" v-model:page-size="rulePageSize" :total="filteredRules.length" :page-sizes="[...PAGE_SIZES]" layout="total, sizes, prev, pager, next" /></div>
        </div>
      </div>
    </PageContent>

    <!-- 专线表单弹窗 -->
    <DedicatedLineFormDialog v-model:visible="formDialogVisible" :mode="formDialogMode" :initial-data="formDialogData" @save="handleLineSave" />

    <!-- 规则编辑弹窗 -->
    <ElDialog v-model="ruleEditVisible" title="编辑" width="480px" :close-on-click-modal="false">
      <ElForm :model="ruleEditForm" label-width="110px">
        <ElFormItem label="专线匹配状态"><ElSwitch v-model="ruleEditForm.matchEnabled" active-text="启用" inactive-text="停用" /></ElFormItem>
        <ElFormItem label="匹配区域">
          <ElInput v-model="ruleEditForm.matchZoneText" placeholder="请输入匹配区域，多个用逗号分隔" />
        </ElFormItem>
        <ElFormItem label="备注"><ElInput v-model="ruleEditForm.remark" type="textarea" :rows="2" placeholder="请输入备注" /></ElFormItem>
      </ElForm>
      <template #footer><ElButton @click="ruleEditVisible = false">取消</ElButton><ElButton type="primary" @click="saveRuleEdit">保存</ElButton></template>
    </ElDialog>

    <!-- 关联明细弹窗 -->
    <ElDialog v-model="assocDetailVisible" title="专线关联明细" fullscreen :close-on-click-modal="false" :show-close="true" @opened="onAssocDetailOpened" destroy-on-close>
      <template v-if="assocDetailRow">
        <div class="assoc-detail-line-info">
          <span class="assoc-detail-line-info__text">
            <ElTooltip content="专线名称" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.name || '-' }}</span></ElTooltip>，
            <ElTooltip content="编号" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.code || '-' }}</span></ElTooltip>，
            <ElTooltip content="专线组" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.groupName || '-' }}</span></ElTooltip>，
            <ElTooltip content="业务域" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.businessDomain || '-' }}</span></ElTooltip>，
            <ElTooltip content="对端IP" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.remoteIp || '-' }}</span></ElTooltip>，
            <ElTooltip content="目标网段" placement="top"><span class="assoc-detail-field">{{ (getLineInfo(assocDetailRow)?.targetSegments ?? []).map(s => s.ip + '/' + s.mask).join('、') || '-' }}</span></ElTooltip>，
            <ElTooltip content="负责人" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.principal || '-' }}</span></ElTooltip>，
            <ElTooltip content="负责人电话" placement="top"><span class="assoc-detail-field">{{ getLineInfo(assocDetailRow)?.principalPhone || '-' }}</span></ElTooltip>
          </span>
          <ElTooltip content="导出明细" placement="top"><ElButton type="primary" size="small" @click="assocDetailRow && exportAssocDetail(assocDetailRow)"><ElIcon><Download /></ElIcon></ElButton></ElTooltip>
        </div>
        <div ref="assocDetailPoliciesRef" class="assoc-detail-section">
          <div class="assoc-detail-section__header">关联策略（{{ assocDetailRow.policyCount }}）</div>
          <div v-if="assocDetailRow.policies.length === 0" class="assoc-detail-section__empty">暂无关联策略</div>
          <ElTable v-else :data="assocDetailRow.policies" border stripe size="small">
            <ElTableColumn prop="name" label="策略名称" min-width="160" />
            <ElTableColumn prop="id" label="策略ID" width="100" />
            <ElTableColumn prop="srcZone" label="源域" width="90" />
            <ElTableColumn prop="dstZone" label="目的域" width="90" />
            <ElTableColumn prop="srcIp" label="源IP" min-width="140" />
            <ElTableColumn prop="dstIp" label="目的IP" min-width="140" />
            <ElTableColumn prop="port" label="端口" width="100" />
            <ElTableColumn prop="snat" label="SNAT" width="140" />
            <ElTableColumn prop="dnat" label="DNAT" width="140" />
            <ElTableColumn prop="action" label="动作" width="70" />
            <ElTableColumn prop="deviceName" label="设备" min-width="130" />
          </ElTable>
        </div>
        <div ref="assocDetailAppsRef" class="assoc-detail-section" style="margin-top:16px">
          <div class="assoc-detail-section__header">关联应用（{{ assocDetailRow.appCount }}）</div>
          <div v-if="assocDetailRow.apps.length === 0" class="assoc-detail-section__empty">暂无关联应用</div>
          <ElTable v-else :data="assocDetailRow.apps" border stripe size="small">
            <ElTableColumn prop="name" label="应用" min-width="140" />
            <ElTableColumn prop="business" label="业务" min-width="120" />
            <ElTableColumn label="应用IP" min-width="300">
              <template #default="{ row: appRow }">{{ formatAppIps(appRow.rules) }}</template>
            </ElTableColumn>
          </ElTable>
        </div>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.dedicated-line-page { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.dedicated-line-page__content { padding-top: 0; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.tab-bar { margin-bottom: 0; flex-shrink: 0; }
.tab-bar :deep(.el-tabs__header) { margin-bottom: 0; }
.tab-content { padding-top: 16px; min-height: 0; flex: 1; }
.tab-content--with-tree { padding-top: 0; flex: 1; display: flex; flex-direction: column; min-height: 0; }
.tab-content--full { display: flex; flex-direction: column; min-height: 0; }
.tab-content--with-tree :deep(.device-tree-layout-shell) { flex: 1; min-height: 0; }
.tab-content--with-tree :deep(.device-tree-layout-shell__content) { padding-top: 16px; }
.right-panel { display: flex; flex-direction: column; gap: 0; flex: 1; min-height: 0; }
.search-bar { display: flex; align-items: stretch; width: 100%; gap: 16px; padding: 12px 16px; background: var(--color-background-soft); border-radius: 8px; margin-bottom: 12px; flex-shrink: 0; box-sizing: border-box; }
/* ── 搜索引擎风格检索栏（复刻安全策略页面）── */
.search-bar--engine {
  --search-engine-h: 40px;
}
.search-bar.search-bar--engine {
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  border-radius: 8px;
  padding: 12px;
  align-items: center;
}
.search-row--engine {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}
.search-row.search-row--engine .search-input--engine {
  flex: 1;
  min-width: 0;
}
/* 分段式输入框外框 */
.search-row.search-row--engine .search-input--engine.search-input--segmented {
  display: flex;
  align-items: stretch;
  padding: 1px 4px 1px 4px;
  min-height: var(--search-engine-h);
  width: 100%;
  background: var(--el-bg-color);
  box-sizing: border-box;
  border-radius: 8px;
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  transition: box-shadow 0.2s;
}
.search-row.search-row--engine .search-input--engine.search-input--segmented:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}
/* 内部 Input 去掉边框 */
.normal-text-search {
  flex: 1;
  min-width: 0;
}
.normal-text-search :deep(.el-input__wrapper) {
  border: none !important;
  box-shadow: none !important;
  background: transparent;
  padding: 4px 8px;
}
/* 右侧操作区 */
.search-suffix--compact {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding-right: 0;
}
.search-suffix-end {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
/* 查询按钮 */
.search-row.search-row--engine .search-submit-btn.el-button--primary {
  min-width: 36px;
  height: 32px;
  padding: 0 12px;
  border-radius: 6px;
  border: none;
  margin-left: 0;
}
/* 清空按钮 */
.search-reset-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0 4px;
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: var(--el-input-icon-color, var(--el-text-color-placeholder));
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.15s;
}
.search-reset-btn:hover {
  color: var(--el-color-primary);
}
.search-reset-btn__icon {
  font-size: 16px;
}
.toolbar { display: flex; gap: 15px; align-items: center; margin-bottom: 12px; flex-shrink: 0; }
.table-wrap { flex: 1; min-height: 200px; overflow-y: auto; overflow-x: scroll; }
.table-wrap :deep(.el-table) { min-width: 100%; }
.pagination-wrap { display: flex; justify-content: flex-end; margin-top: 12px; flex-shrink: 0; }
.text-placeholder { color: var(--color-text-placeholder); }
.toggle-switch { position: relative; display: inline-flex; align-items: center; width: 52px; height: 24px; border-radius: 12px; cursor: pointer; user-select: none; transition: background .2s; }
.toggle-switch--on { background: var(--el-color-primary); justify-content: flex-start; padding-left: 6px; }
.toggle-switch--off { background: #E06262; justify-content: flex-end; padding-right: 6px; }
.toggle-switch__label { font-size: 11px; color: #fff; line-height: 1; }
.toggle-switch__knob { position: absolute; width: 18px; height: 18px; border-radius: 50%; background: #fff; top: 3px; }
.toggle-switch--on .toggle-switch__knob { right: 3px; }
.toggle-switch--off .toggle-switch__knob { left: 3px; }

/* 关联计数 */
.assoc-count { font-size: 14px; font-weight: 500; }
.assoc-count--link { color: var(--el-color-primary); cursor: pointer; }
.assoc-count--link:hover { text-decoration: underline; }
.assoc-count--zero { color: #C0C4CC; cursor: default; }

/* 关联明细弹窗 */
.assoc-detail-line-info { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: var(--color-background-soft); border-radius: 8px; margin-bottom: 16px; }
.assoc-detail-line-info__text { font-size: 13px; color: var(--color-text-primary); line-height: 1.8; flex: 1; }
.assoc-detail-field { cursor: default; }
.assoc-detail-field:hover { color: var(--el-color-primary); }
.assoc-detail-section__header { font-size: 14px; font-weight: 600; margin-bottom: 8px; color: var(--color-text-primary); }
.assoc-detail-section__empty { padding: 24px; text-align: center; color: var(--color-text-placeholder); font-size: 13px; }
</style>
