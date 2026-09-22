<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox, ElTable } from 'element-plus';
import { InfoFilled, Download, Upload, Plus, Monitor, QuestionFilled, Edit, Delete, ArrowDown, ArrowLeft, Search, RefreshRight, Filter } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PageDocDialog from '@/components/PageDocDialog.vue';
import SelectDialogPicker from '@/components/选择弹窗.vue';
import {
  mockCommonServices,
  mockComplianceZones,
  mockFirewallImportOptions,
  mockMatrixFirewalls,
  mockMatrixRules,
  mockPredefinedAddresses,
  mockZoneImportOptions,
} from '@/api/mock/compliance-analysis';
import type { CommonService, ComplianceZone, MatrixAction, MatrixFirewall, MatrixProtocol, MatrixRule, MatrixScope, PredefinedAddress, ZoneImportOption } from '@/types/compliance-analysis';

const STORAGE_KEY = 'compliance-analysis-matrix';

interface MatrixPersistedState {
  zones: ComplianceZone[];
  rules: MatrixRule[];
  defaultAction: MatrixAction;
  addresses: PredefinedAddress[];
  services: CommonService[];
}

function loadMatrixState(): MatrixPersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MatrixPersistedState;
  } catch {
    return null;
  }
}

const savedState = loadMatrixState();

const zones = ref<ComplianceZone[]>(savedState?.zones ?? (JSON.parse(JSON.stringify(mockComplianceZones)) as ComplianceZone[]));
const rules = ref<MatrixRule[]>(savedState?.rules ?? (JSON.parse(JSON.stringify(mockMatrixRules)) as MatrixRule[]));
const defaultAction = ref<MatrixAction>(savedState?.defaultAction ?? 'allow');
const keyword = ref('');

const ACTION_META: Record<MatrixAction, { label: string; type: 'success' | 'danger' | 'info' }> = {
  allow: { label: '允许', type: 'success' },
  deny: { label: '拒绝', type: 'danger' },
  'no-check': { label: '无需验证', type: 'info' },
};

const DEFAULT_ACTION_OPTIONS: { value: MatrixAction; label: string }[] = [
  { value: 'allow', label: '允许' },
  { value: 'deny', label: '拒绝' },
  { value: 'no-check', label: '无需验证' },
];

const filteredZones = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return zones.value;
  return zones.value.filter((z) => z.name.toLowerCase().includes(kw) || z.cidrs.join(' ').toLowerCase().includes(kw));
});

function cellRules(srcId: string, dstId: string): MatrixRule[] {
  return rules.value
    .filter((r) => r.srcZoneId === srcId && r.dstZoneId === dstId)
    .reverse();
}

function cellMixed(srcId: string, dstId: string): boolean {
  const rs = cellRules(srcId, dstId);
  return rs.length > 1 && new Set(rs.map((r) => r.action)).size > 1;
}

function cellAction(srcId: string, dstId: string): MatrixAction {
  const rs = cellRules(srcId, dstId);
  if (!rs.length) return defaultAction.value;
  const first = rs[0]!.action;
  return rs.every((r) => r.action === first) ? first : 'no-check';
}

function cellLabel(srcId: string, dstId: string): string {
  const rs = cellRules(srcId, dstId);
  if (rs.length > 1) return `${rs.length} 条规则`;
  if (rs.length === 1) {
    const r = rs[0]!;
    const label = ACTION_META[r.action].label;
    return r.action === 'no-check' ? label : r.scope === 'partial' ? `${label}（部分）` : label;
  }
  return ACTION_META[defaultAction.value].label;
}

/* ── IP 工具 ── */
function ipToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((n) => Number(n));
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null;
  return ((nums[0]! << 24) | (nums[1]! << 16) | (nums[2]! << 8) | nums[3]!) >>> 0;
}

/* ── 工具栏操作 ── */
const importVisible = ref(false);
function importByList() {
  importVisible.value = true;
}
function exportMatrix() {
  ElMessage.info('导出矩阵（占位）');
}

/* ── 从防火墙导入区域 ── */
const firewallImportVisible = ref(false);
const regionPickerVisible = ref(false);
const importFirewallId = ref('');
const importZoneIds = ref<string[]>([]);
const regionTableRef = ref<InstanceType<typeof ElTable> | null>(null);

const firewallColumns = [
  { prop: 'name', label: '防火墙', minWidth: 160 },
  { prop: 'ipList', label: 'IP列表', minWidth: 200 },
];

const selectedZoneText = computed(() => {
  if (!importZoneIds.value.length) return '';
  return mockZoneImportOptions
    .filter((z) => importZoneIds.value.includes(z.id))
    .map((z) => `${z.name}（${z.interfaces.map((i) => i.ip).join(', ')}）`)
    .join('；');
});

function onRegionSelectionChange(rows: ZoneImportOption[]) {
  importZoneIds.value = rows.map((r) => r.id);
}

function interfaceText(interfaces: { name: string; ip: string }[]): string {
  return interfaces.map((i) => `${i.name} ${i.ip}`).join('；');
}

watch(regionPickerVisible, async (v) => {
  if (v) {
    await nextTick();
    const table = regionTableRef.value;
    if (!table) return;
    table.clearSelection();
    mockZoneImportOptions.forEach((z) => {
      if (importZoneIds.value.includes(z.id)) table.toggleRowSelection(z, true);
    });
  }
});

function importFromFirewall() {
  importFirewallId.value = '';
  importZoneIds.value = [];
  firewallImportVisible.value = true;
}

function confirmFirewallImport() {
  if (!importFirewallId.value) {
    ElMessage.warning('请选择防火墙');
    return;
  }
  if (!importZoneIds.value.length) {
    ElMessage.warning('请选择区域');
    return;
  }
  const fwName = mockFirewallImportOptions.find((f) => f.id === importFirewallId.value)?.name ?? '';
  for (const zid of importZoneIds.value) {
    const opt = mockZoneImportOptions.find((z) => z.id === zid);
    if (!opt) continue;
    const cidrs = opt.interfaces.map((i) => i.ip);
    const existing = zones.value.find((z) => z.name === opt.name);
    if (existing) {
      existing.cidrs = cidrs;
      existing.description = existing.description || `从防火墙「${fwName}」导入`;
    } else {
      zones.value.push({
        id: `zone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: opt.name,
        cidrs,
        description: `从防火墙「${fwName}」导入`,
        createdAt: '2026-09-07 10:00:00',
        createdBy: 'admin',
        updatedAt: '2026-09-07 10:00:00',
        updatedBy: 'admin',
      });
    }
  }
  firewallImportVisible.value = false;
  ElMessage.success('已导入区域并生成矩阵坐标');
}

/* ── 添加/编辑区域 ── */
const zoneVisible = ref(false);
const zoneMode = ref<'add' | 'edit'>('add');
const zoneForm = reactive({
  id: '',
  name: '',
  cidrs: '',
  excludeIps: '',
  description: '',
  canAccess: [] as string[],
  cannotAccess: [] as string[],
});

function openAddZone() {
  zoneMode.value = 'add';
  zoneForm.id = '';
  zoneForm.name = '';
  zoneForm.cidrs = '';
  zoneForm.excludeIps = '';
  zoneForm.description = '';
  zoneForm.canAccess = [];
  zoneForm.cannotAccess = [];
  zoneVisible.value = true;
}

function openEditZone(zone: ComplianceZone) {
  zoneMode.value = 'edit';
  zoneForm.id = zone.id;
  zoneForm.name = zone.name;
  zoneForm.cidrs = zone.cidrs.join(', ');
  zoneForm.excludeIps = zone.excludeIps?.join(', ') ?? '';
  zoneForm.description = zone.description ?? '';
  zoneForm.canAccess = rules.value
    .filter((r) => r.source === 'zone' && r.srcZoneId === zone.id && r.action === 'allow' && r.scope === 'all')
    .map((r) => r.dstZoneId);
  zoneForm.cannotAccess = rules.value
    .filter((r) => r.source === 'zone' && r.srcZoneId === zone.id && r.action === 'deny' && r.scope === 'all')
    .map((r) => r.dstZoneId);
  zoneVisible.value = true;
}

function ipWithinCidrs(ip: string, cidrs: string[]): boolean {
  const r1 = toIpRange(ip);
  if (!r1) return false;
  return cidrs.some((cidr) => {
    const r2 = toIpRange(cidr);
    if (!r2) return false;
    return r1[0] >= r2[0] && r1[1] <= r2[1];
  });
}

function applyZoneAccess(srcZoneId: string) {
  for (const dstId of zoneForm.canAccess) {
    rules.value.push({
      id: `mr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      srcZoneId,
      dstZoneId: dstId,
      action: 'allow',
      scope: 'all',
      source: 'zone',
      srcIps: [],
      dstIps: [],
      ports: [],
      protocol: 'TCP/UDP',
    });
  }
  for (const dstId of zoneForm.cannotAccess) {
    rules.value.push({
      id: `mr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      srcZoneId,
      dstZoneId: dstId,
      action: 'deny',
      scope: 'all',
      source: 'zone',
      srcIps: [],
      dstIps: [],
      ports: [],
      protocol: 'TCP/UDP',
    });
  }
}

function saveZone() {
  if (!zoneForm.name.trim()) {
    ElMessage.warning('请填写区域名称');
    return;
  }
  const cidrs = zoneForm.cidrs.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  if (!cidrs.length) {
    ElMessage.warning('请填写区域地址');
    return;
  }
  const excludeIps = zoneForm.excludeIps.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  const invalidIps = excludeIps.filter((ip) => !ipWithinCidrs(ip, cidrs));
  if (invalidIps.length) {
    ElMessage.warning(`排除 IP ${invalidIps.join(', ')} 不在区域地址范围内`);
    return;
  }
  const accessConflict = zoneForm.canAccess.filter((id) => zoneForm.cannotAccess.includes(id));
  if (accessConflict.length) {
    ElMessage.warning('同一目的区域不能同时配置为「可访问」和「不可访问」');
    return;
  }

  if (zoneMode.value === 'add') {
    const newZoneId = `zone-${Date.now()}`;
    zones.value.push({
      id: newZoneId,
      name: zoneForm.name.trim(),
      cidrs,
      excludeIps,
      description: zoneForm.description.trim(),
    });
    applyZoneAccess(newZoneId);
  } else {
    const zone = zones.value.find((z) => z.id === zoneForm.id);
    if (zone) {
      zone.name = zoneForm.name.trim();
      zone.cidrs = cidrs;
      zone.excludeIps = excludeIps;
      zone.description = zoneForm.description.trim();
    }
    rules.value = rules.value.filter((r) => !(r.source === 'zone' && r.scope === 'all' && r.srcZoneId === zoneForm.id));
    applyZoneAccess(zoneForm.id);
  }
  zoneVisible.value = false;
  ElMessage.success('已保存区域');
}

/* ── hover 文案 ── */
function hoverText(srcId: string, dstId: string): string | null {
  const rs = cellRules(srcId, dstId);
  if (!rs.length) return null;
  const srcZone = zones.value.find((z) => z.id === srcId);
  const dstZone = zones.value.find((z) => z.id === dstId);
  if (!srcZone || !dstZone) return null;
  const srcAddr = srcZone.cidrs.join(',');
  const dstAddr = dstZone.cidrs.join(',');
  return rs.map((rule) => {
    if (rule.action === 'no-check') return `无需验证 ${srcAddr}>${dstAddr}`;
    if (rule.scope === 'all') return `${ACTION_META[rule.action].label} ${srcAddr}>${dstAddr}:any`;
    const srcIps = ruleSrcIps(rule);
    const dstIps = ruleDstIps(rule);
    const ports = rulePorts(rule);
    const src = srcIps.length ? srcIps.join(',') : srcAddr;
    const dst = dstIps.length ? dstIps.join(',') : dstAddr;
    const portPart = ports.length ? `${rule.protocol}_${ports.join(',')}` : 'any';
    return `${ACTION_META[rule.action].label} ${src}>${dst}:${portPart}`;
  }).join('\n');
}

/* ── 过墙校验 ── */
function toIpRange(str: string): [number, number] | null {
  const s = str.trim();
  if (s.includes('-')) {
    const [a, b] = s.split('-');
    const ai = ipToInt(a ?? '');
    const bi = ipToInt(b ?? '');
    if (ai === null || bi === null) return null;
    return [Math.min(ai, bi), Math.max(ai, bi)];
  }
  if (s.includes('/')) {
    const [net, prefix] = s.split('/');
    const n = ipToInt(net ?? '');
    const p = Number(prefix);
    if (n === null || Number.isNaN(p) || p < 0 || p > 32) return null;
    const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
    const start = (n & mask) >>> 0;
    const end = (start | (~mask >>> 0)) >>> 0;
    return [start, end];
  }
  const ip = ipToInt(s);
  if (ip === null) return null;
  return [ip, ip];
}

function intToIp(n: number): string {
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

function rangeToIpStr(r: [number, number]): string {
  return r[0] === r[1] ? intToIp(r[0]) : `${intToIp(r[0])}-${intToIp(r[1])}`;
}

function rangeSubtract(r: [number, number], c: [number, number]): [number, number][] {
  if (c[1] < r[0] || c[0] > r[1]) return [r];
  const parts: [number, number][] = [];
  if (r[0] < c[0]) parts.push([r[0], c[0] - 1]);
  if (c[1] < r[1]) parts.push([c[1] + 1, r[1]]);
  return parts;
}

function subtractRanges(base: [number, number][], covered: [number, number][]): [number, number][] {
  let result = base;
  for (const c of covered) {
    result = result.flatMap((r) => rangeSubtract(r, c));
  }
  return result;
}

function ipOverlap(a: string, b: string): boolean {
  const ra = toIpRange(a);
  const rb = toIpRange(b);
  return !!ra && !!rb && ra[0] <= rb[1] && rb[0] <= ra[1];
}

interface RulePart {
  action: MatrixAction;
  srcIps: string[];
  dstIps: string[];
  ports: string[];
}

/** 按添加时间降序（后添加优先）计算最终生效的规则片段，重叠部分被更高优先级规则覆盖 */
function effectiveRuleParts(srcId: string, dstId: string): RulePart[] {
  const rs = cellRules(srcId, dstId);
  const parts: RulePart[] = [];
  const covered = new Map<string, [number, number][]>();

  for (const r of rs) {
    if (r.action === 'no-check') continue;
    const srcIps = r.scope === 'all' ? [] : ruleSrcIps(r);
    const dstIps = r.scope === 'all' ? [] : ruleDstIps(r);
    const ports = r.scope === 'all' ? [] : rulePorts(r);

    if (r.scope === 'all' || !dstIps.length) {
      parts.push({ action: r.action, srcIps, dstIps: [], ports });
      continue;
    }

    const ranges = dstIps.map((ip) => toIpRange(ip)).filter((x): x is [number, number] => x !== null);
    const key = `${srcIps.join(',') || 'any'}|${ports.join(',') || 'any'}`;
    const cov = covered.get(key) ?? [];
    const effective = subtractRanges(ranges, cov);
    if (effective.length) {
      parts.push({ action: r.action, srcIps, dstIps: effective.map(rangeToIpStr), ports });
    }
    covered.set(key, [...cov, ...ranges]);
  }

  return parts;
}

function firewallMatch(srcId: string, dstId: string): MatrixFirewall[] {
  if (cellAction(srcId, dstId) === 'no-check') return [];
  const srcZone = zones.value.find((z) => z.id === srcId);
  const dstZone = zones.value.find((z) => z.id === dstId);
  if (!srcZone || !dstZone) return [];
  const parts = effectiveRuleParts(srcId, dstId);
  const matched = new Set<string>();
  for (const part of parts) {
    const srcTargets = part.srcIps.length ? part.srcIps : srcZone.cidrs;
    const dstTargets = part.dstIps.length ? part.dstIps : dstZone.cidrs;
    for (const fw of mockMatrixFirewalls) {
      if (fw.policies.some((p) =>
        srcTargets.some((s) => ipOverlap(s, p.srcIp))
        && dstTargets.some((d) => ipOverlap(d, p.dstIp)),
      )) {
        matched.add(fw.id);
      }
    }
  }
  return mockMatrixFirewalls.filter((fw) => matched.has(fw.id));
}

/* ── 列宽：行表头固定，其余列等分自适应 ── */
const ROW_HEADER_WIDTH = 140;
const MIN_COL_WIDTH = 120;
const tableMinWidth = computed(() => ROW_HEADER_WIDTH + filteredZones.value.length * MIN_COL_WIDTH);

/* ── 区域删除 ── */
async function removeZone(zone: ComplianceZone) {
  try {
    await ElMessageBox.confirm(`确定删除区域「${zone.name}」？删除后相关访问规则将一并移除。`, '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  zones.value = zones.value.filter((z) => z.id !== zone.id);
  rules.value = rules.value.filter((r) => r.srcZoneId !== zone.id && r.dstZoneId !== zone.id);
  ElMessage.success('已删除区域');
}

/* ── 视图切换 ── */
const currentView = ref<'matrix' | 'zones' | 'rules' | 'addresses' | 'services'>('matrix');
function switchView(view: string) {
  if (view === 'zones' || view === 'rules' || view === 'addresses' || view === 'services') {
    currentView.value = view;
  }
}
function backToMatrix() {
  currentView.value = 'matrix';
}

/* ── 页面说明 ── */
const pageDocTopActions = [
  {
    key: 'compliance-analysis-matrix-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/compliance-analysis/matrix-prd.md',
    subDialogTitle: 'PRD查看',
  },
  {
    key: 'compliance-analysis-matrix-dev-tasks',
    label: '研发任务清单',
    docUrl: '/docs/pages/compliance-analysis/matrix-dev-tasks.md',
    subDialogTitle: '研发任务清单',
  },
];

/* ── 预定义地址 / 常用服务 ── */
const addressList = ref<PredefinedAddress[]>(savedState?.addresses ?? (JSON.parse(JSON.stringify(mockPredefinedAddresses)) as PredefinedAddress[]));
const serviceList = ref<CommonService[]>(savedState?.services ?? (JSON.parse(JSON.stringify(mockCommonServices)) as CommonService[]));

function saveMatrixState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      zones: zones.value,
      rules: rules.value,
      defaultAction: defaultAction.value,
      addresses: addressList.value,
      services: serviceList.value,
    }));
  } catch {
    // 忽略存储失败
  }
}

watch([zones, rules, defaultAction, addressList, serviceList], saveMatrixState, { deep: true });

function zoneName(id: string): string {
  return zones.value.find((z) => z.id === id)?.name ?? id;
}

/** 合并展示：预定义地址 IP + 自定义 IP */
function ruleSrcIps(rule: MatrixRule): string[] {
  return [
    ...(rule.srcPredefinedIds ?? []).flatMap((id) => addressList.value.find((a) => a.id === id)?.ips ?? []),
    ...rule.srcIps,
  ];
}
function ruleDstIps(rule: MatrixRule): string[] {
  return [
    ...(rule.dstPredefinedIds ?? []).flatMap((id) => addressList.value.find((a) => a.id === id)?.ips ?? []),
    ...rule.dstIps,
  ];
}
/** 合并展示：常用服务端口 + 自定义端口 */
function rulePorts(rule: MatrixRule): string[] {
  return [
    ...(rule.serviceIds ?? []).flatMap((id) => serviceList.value.find((s) => s.id === id)?.ports ?? []),
    ...rule.ports,
  ];
}

/* ── 列表选择与查询 ── */
const selectedZoneIds = ref<string[]>([]);
const selectedRuleIds = ref<string[]>([]);
const selectedAddressIds = ref<string[]>([]);
const selectedServiceIds = ref<string[]>([]);

const zoneMoreVisible = ref(false);
const ruleMoreVisible = ref(false);
const addressMoreVisible = ref(false);
const serviceMoreVisible = ref(false);

const zoneQuery = reactive({ name: '', addr: '', excludeIp: '', desc: '', creator: '' });
const ruleQuery = reactive({ src: '', dst: '', action: '', scope: '', creator: '' });
const addressQuery = reactive({ name: '', ip: '', remark: '', createdAt: '', creator: '' });
const serviceQuery = reactive({ name: '', port: '', protocol: '', remark: '', creator: '' });

const filteredZoneList = computed(() => zones.value.filter((z) =>
  (!zoneQuery.name || z.name.includes(zoneQuery.name))
  && (!zoneQuery.addr || z.cidrs.join(',').includes(zoneQuery.addr))
  && (!zoneQuery.excludeIp || (z.excludeIps ?? []).join(',').includes(zoneQuery.excludeIp))
  && (!zoneQuery.desc || (z.description ?? '').includes(zoneQuery.desc))
  && (!zoneQuery.creator || (z.createdBy ?? '').includes(zoneQuery.creator)),
));

const filteredRuleList = computed(() => rules.value.filter((r) =>
  (!ruleQuery.src || zoneName(r.srcZoneId).includes(ruleQuery.src))
  && (!ruleQuery.dst || zoneName(r.dstZoneId).includes(ruleQuery.dst))
  && (!ruleQuery.action || r.action === ruleQuery.action)
  && (!ruleQuery.scope || r.scope === ruleQuery.scope)
  && (!ruleQuery.creator || (r.createdBy ?? '').includes(ruleQuery.creator)),
));

const filteredAddressList = computed(() => addressList.value.filter((a) =>
  (!addressQuery.name || a.name.includes(addressQuery.name))
  && (!addressQuery.ip || a.ips.join(',').includes(addressQuery.ip))
  && (!addressQuery.remark || (a.remark ?? '').includes(addressQuery.remark))
  && (!addressQuery.createdAt || (a.createdAt ?? '').includes(addressQuery.createdAt))
  && (!addressQuery.creator || (a.createdBy ?? '').includes(addressQuery.creator)),
));

const filteredServiceList = computed(() => serviceList.value.filter((s) =>
  (!serviceQuery.name || s.name.includes(serviceQuery.name))
  && (!serviceQuery.port || s.ports.join(',').includes(serviceQuery.port))
  && (!serviceQuery.protocol || s.protocol.includes(serviceQuery.protocol))
  && (!serviceQuery.remark || (s.remark ?? '').includes(serviceQuery.remark))
  && (!serviceQuery.creator || (s.createdBy ?? '').includes(serviceQuery.creator)),
));

function importList(msg: string) { ElMessage.info(msg); }
function exportList(msg: string) { ElMessage.info(msg); }

async function batchDeleteZones() {
  if (!selectedZoneIds.value.length) { ElMessage.warning('请选择要删除的区域'); return; }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedZoneIds.value.length} 个区域？`, '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  zones.value = zones.value.filter((z) => !selectedZoneIds.value.includes(z.id));
  rules.value = rules.value.filter((r) => !selectedZoneIds.value.includes(r.srcZoneId) && !selectedZoneIds.value.includes(r.dstZoneId));
  selectedZoneIds.value = [];
  ElMessage.success('已删除');
}
async function batchDeleteRules() {
  if (!selectedRuleIds.value.length) { ElMessage.warning('请选择要删除的规则'); return; }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedRuleIds.value.length} 条规则？`, '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  rules.value = rules.value.filter((r) => !selectedRuleIds.value.includes(r.id));
  selectedRuleIds.value = [];
  ElMessage.success('已删除');
}
async function batchDeleteAddresses() {
  if (!selectedAddressIds.value.length) { ElMessage.warning('请选择要删除的地址'); return; }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedAddressIds.value.length} 条地址？`, '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  addressList.value = addressList.value.filter((a) => !selectedAddressIds.value.includes(a.id));
  selectedAddressIds.value = [];
  ElMessage.success('已删除');
}
async function batchDeleteServices() {
  if (!selectedServiceIds.value.length) { ElMessage.warning('请选择要删除的服务'); return; }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedServiceIds.value.length} 条服务？`, '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  serviceList.value = serviceList.value.filter((s) => !selectedServiceIds.value.includes(s.id));
  selectedServiceIds.value = [];
  ElMessage.success('已删除');
}

async function removeAddressById(id: string) {
  const addr = addressList.value.find((a) => a.id === id);
  try {
    await ElMessageBox.confirm(`确定删除地址「${addr?.name ?? ''}」？`, '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  addressList.value = addressList.value.filter((a) => a.id !== id);
  ElMessage.success('已删除');
}
async function removeServiceById(id: string) {
  const svc = serviceList.value.find((s) => s.id === id);
  try {
    await ElMessageBox.confirm(`确定删除服务「${svc?.name ?? ''}」？`, '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  serviceList.value = serviceList.value.filter((s) => s.id !== id);
  ElMessage.success('已删除');
}
async function removeRuleById(id: string) {
  try {
    await ElMessageBox.confirm('确定删除该访问规则？', '提示', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' });
  } catch { return; }
  rules.value = rules.value.filter((r) => r.id !== id);
  ElMessage.success('已删除');
}
function zoneAccessLabel(zone: ComplianceZone): string {
  return rules.value
    .filter((r) => r.srcZoneId === zone.id && r.action === 'allow' && r.scope === 'all')
    .map((r) => zoneName(r.dstZoneId))
    .join('、');
}
function zoneDenyLabel(zone: ComplianceZone): string {
  return rules.value
    .filter((r) => r.srcZoneId === zone.id && r.action === 'deny' && r.scope === 'all')
    .map((r) => zoneName(r.dstZoneId))
    .join('、');
}
function resetZoneQuery() { Object.assign(zoneQuery, { name: '', addr: '', excludeIp: '', desc: '', creator: '' }); }
function resetRuleQuery() { Object.assign(ruleQuery, { src: '', dst: '', action: '', scope: '', creator: '' }); }
function resetAddressQuery() { Object.assign(addressQuery, { name: '', ip: '', remark: '', createdAt: '', creator: '' }); }
function resetServiceQuery() { Object.assign(serviceQuery, { name: '', port: '', protocol: '', remark: '', creator: '' }); }

function onZoneSelectionChange(rows: ComplianceZone[]) {
  selectedZoneIds.value = rows.map((r) => r.id);
}
function onRuleSelectionChange(rows: MatrixRule[]) {
  selectedRuleIds.value = rows.map((r) => r.id);
}
function onAddressSelectionChange(rows: PredefinedAddress[]) {
  selectedAddressIds.value = rows.map((r) => r.id);
}
function onServiceSelectionChange(rows: CommonService[]) {
  selectedServiceIds.value = rows.map((r) => r.id);
}

/* ── 添加/编辑访问规则弹窗（源/目的/服务分区） ── */
const ruleDialogVisible = ref(false);
const srcPredefinedError = ref('');
const srcCustomError = ref('');
const dstPredefinedError = ref('');
const dstCustomError = ref('');
const ruleDialogForm = reactive<{
  id?: string;
  srcZoneId: string;
  dstZoneId: string;
  action: MatrixAction;
  scope: MatrixScope;
  srcPredefined: string[];
  srcCustom: string;
  dstPredefined: string[];
  dstCustom: string;
  serviceIds: string[];
  ports: string;
  protocol: MatrixProtocol;
}>({
  srcZoneId: '',
  dstZoneId: '',
  action: 'allow',
  scope: 'all',
  srcPredefined: [],
  srcCustom: '',
  dstPredefined: [],
  dstCustom: '',
  serviceIds: [],
  ports: '',
  protocol: 'TCP/UDP',
});

const accessVerb = computed(() => (ruleDialogForm.action === 'deny' ? '不能' : '能'));

function openRuleDialog(rule?: MatrixRule, defaultSrcId?: string, defaultDstId?: string) {
  ruleDialogForm.id = rule?.id;
  ruleDialogForm.srcZoneId = rule?.srcZoneId ?? defaultSrcId ?? '';
  ruleDialogForm.dstZoneId = rule?.dstZoneId ?? defaultDstId ?? '';
  ruleDialogForm.action = rule?.action ?? 'allow';
  ruleDialogForm.scope = rule?.scope ?? 'all';
  ruleDialogForm.srcPredefined = [...(rule?.srcPredefinedIds ?? [])];
  ruleDialogForm.srcCustom = rule?.srcIps?.join(', ') ?? '';
  ruleDialogForm.dstPredefined = [...(rule?.dstPredefinedIds ?? [])];
  ruleDialogForm.dstCustom = rule?.dstIps?.join(', ') ?? '';
  ruleDialogForm.serviceIds = [...(rule?.serviceIds ?? [])];
  ruleDialogForm.ports = rule?.ports?.join(', ') ?? '';
  ruleDialogForm.protocol = rule?.protocol ?? 'TCP/UDP';
  srcPredefinedError.value = '';
  srcCustomError.value = '';
  dstPredefinedError.value = '';
  dstCustomError.value = '';
  ruleDialogVisible.value = true;
}

/* ── 区域对规则列表弹窗 ── */
const ruleListVisible = ref(false);
const ruleListSrcId = ref('');
const ruleListDstId = ref('');

const ruleListRows = computed(() => cellRules(ruleListSrcId.value, ruleListDstId.value));

const ruleListHeaderText = computed(() => {
  const src = zones.value.find((z) => z.id === ruleListSrcId.value);
  const dst = zones.value.find((z) => z.id === ruleListDstId.value);
  const srcText = src ? `${src.name}(${src.cidrs.join(',')})` : ruleListSrcId.value;
  const dstText = dst ? `${dst.name}(${dst.cidrs.join(',')})` : ruleListDstId.value;
  return `${srcText} -> ${dstText}`;
});

function openMatrixCellRule(srcId: string, dstId: string) {
  ruleListSrcId.value = srcId;
  ruleListDstId.value = dstId;
  ruleListVisible.value = true;
}

/** 校验源/目的 IP 归属，不在对应区域内的 IP 在对应输入框下提示 */
function validateRuleIps(): boolean {
  srcPredefinedError.value = '';
  srcCustomError.value = '';
  dstPredefinedError.value = '';
  dstCustomError.value = '';
  const srcZone = zones.value.find((z) => z.id === ruleDialogForm.srcZoneId);
  const dstZone = zones.value.find((z) => z.id === ruleDialogForm.dstZoneId);

  if (srcZone) {
    const preIps = ruleDialogForm.srcPredefined.flatMap((id) => addressList.value.find((a) => a.id === id)?.ips ?? []);
    const customIps = ruleDialogForm.srcCustom.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
    const badPre = preIps.filter((ip) => !ipWithinCidrs(ip, srcZone.cidrs));
    const badCustom = customIps.filter((ip) => !ipWithinCidrs(ip, srcZone.cidrs));
    if (badPre.length) srcPredefinedError.value = `以下 IP 不在源区域「${srcZone.name}」内：${badPre.join(', ')}`;
    if (badCustom.length) srcCustomError.value = `以下 IP 不在源区域「${srcZone.name}」内：${badCustom.join(', ')}`;
  }
  if (dstZone) {
    const preIps = ruleDialogForm.dstPredefined.flatMap((id) => addressList.value.find((a) => a.id === id)?.ips ?? []);
    const customIps = ruleDialogForm.dstCustom.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
    const badPre = preIps.filter((ip) => !ipWithinCidrs(ip, dstZone.cidrs));
    const badCustom = customIps.filter((ip) => !ipWithinCidrs(ip, dstZone.cidrs));
    if (badPre.length) dstPredefinedError.value = `以下 IP 不在目的区域「${dstZone.name}」内：${badPre.join(', ')}`;
    if (badCustom.length) dstCustomError.value = `以下 IP 不在目的区域「${dstZone.name}」内：${badCustom.join(', ')}`;
  }
  return !srcPredefinedError.value && !srcCustomError.value && !dstPredefinedError.value && !dstCustomError.value;
}

function setsEqual(a: string[], b: string[]): boolean {
  return [...a].sort().join(',') === [...b].sort().join(',');
}

function ipsOverlap(a: string[], b: string[]): boolean {
  if (!a.length || !b.length) return true;
  for (const x of a) {
    const rx = toIpRange(x);
    if (!rx) continue;
    for (const y of b) {
      const ry = toIpRange(y);
      if (ry && rx[0] <= ry[1] && ry[0] <= rx[1]) return true;
    }
  }
  return false;
}

function portToRange(port: string): [number, number] | null {
  const s = port.trim();
  if (s.includes('-')) {
    const [a, b] = s.split('-');
    const ai = Number(a);
    const bi = Number(b);
    if (Number.isNaN(ai) || Number.isNaN(bi)) return null;
    return [Math.min(ai, bi), Math.max(ai, bi)];
  }
  const n = Number(s);
  if (Number.isNaN(n)) return null;
  return [n, n];
}

function portsOverlap(a: string[], b: string[]): boolean {
  if (!a.length || !b.length) return true;
  for (const x of a) {
    const rx = portToRange(x);
    if (!rx) continue;
    for (const y of b) {
      const ry = portToRange(y);
      if (ry && rx[0] <= ry[1] && ry[0] <= rx[1]) return true;
    }
  }
  return false;
}

type RuleOverlap = 'none' | 'exact' | 'overlap';

function ruleOverlap(a: MatrixRule, b: MatrixRule): RuleOverlap {
  const srcA = a.scope === 'all' ? [] : ruleSrcIps(a);
  const dstA = a.scope === 'all' ? [] : ruleDstIps(a);
  const portA = a.scope === 'all' ? [] : rulePorts(a);
  const srcB = b.scope === 'all' ? [] : ruleSrcIps(b);
  const dstB = b.scope === 'all' ? [] : ruleDstIps(b);
  const portB = b.scope === 'all' ? [] : rulePorts(b);

  if (setsEqual(srcA, srcB) && setsEqual(dstA, dstB) && setsEqual(portA, portB)) return 'exact';
  if (ipsOverlap(srcA, srcB) && ipsOverlap(dstA, dstB) && portsOverlap(portA, portB)) return 'overlap';
  return 'none';
}

function sameRuleKey(a: MatrixRule, b: MatrixRule): boolean {
  return a.srcZoneId === b.srcZoneId
    && a.dstZoneId === b.dstZoneId
    && a.action === b.action
    && a.scope === b.scope
    && (a.srcIps ?? []).join(',') === (b.srcIps ?? []).join(',')
    && (a.dstIps ?? []).join(',') === (b.dstIps ?? []).join(',')
    && (a.ports ?? []).join(',') === (b.ports ?? []).join(',')
    && (a.srcPredefinedIds ?? []).join(',') === (b.srcPredefinedIds ?? []).join(',')
    && (a.dstPredefinedIds ?? []).join(',') === (b.dstPredefinedIds ?? []).join(',')
    && (a.serviceIds ?? []).join(',') === (b.serviceIds ?? []).join(',')
    && a.protocol === b.protocol;
}

async function saveRuleDialog() {
  if (!ruleDialogForm.srcZoneId || !ruleDialogForm.dstZoneId) {
    ElMessage.warning('请选择源区域和目的区域');
    return;
  }
  if (ruleDialogForm.scope === 'partial') {
    const hasSrc = ruleDialogForm.srcPredefined.length || ruleDialogForm.srcCustom.trim();
    const hasDst = ruleDialogForm.dstPredefined.length || ruleDialogForm.dstCustom.trim();
    const hasService = ruleDialogForm.serviceIds.length || ruleDialogForm.ports.trim();
    if (!hasSrc && !hasDst && !hasService) {
      ElMessage.warning('范围选择部分时，源、目的、服务至少一项有值');
      return;
    }
    if (!validateRuleIps()) {
      return;
    }
  }
  const srcCustomIps = ruleDialogForm.srcCustom.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  const dstCustomIps = ruleDialogForm.dstCustom.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  const customPorts = ruleDialogForm.ports.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  const effectiveScope: MatrixScope = ruleDialogForm.action === 'no-check' ? 'all' : ruleDialogForm.scope;
  const newRule: MatrixRule = {
    id: ruleDialogForm.id ?? `mr-${Date.now()}`,
    srcZoneId: ruleDialogForm.srcZoneId,
    dstZoneId: ruleDialogForm.dstZoneId,
    action: ruleDialogForm.action,
    scope: effectiveScope,
    srcIps: effectiveScope === 'partial' ? srcCustomIps : [],
    dstIps: effectiveScope === 'partial' ? dstCustomIps : [],
    ports: effectiveScope === 'partial' ? customPorts : [],
    srcPredefinedIds: effectiveScope === 'partial' ? [...ruleDialogForm.srcPredefined] : [],
    dstPredefinedIds: effectiveScope === 'partial' ? [...ruleDialogForm.dstPredefined] : [],
    serviceIds: effectiveScope === 'partial' ? [...ruleDialogForm.serviceIds] : [],
    protocol: ruleDialogForm.protocol,
    updatedAt: '2026-09-07 10:00:00',
    updatedBy: 'admin',
  };
  const samePair = rules.value.filter(
    (r) => r.srcZoneId === newRule.srcZoneId && r.dstZoneId === newRule.dstZoneId && r.id !== ruleDialogForm.id,
  );
  const actionConflicts = samePair.filter((r) => r.action !== newRule.action);
  for (const r of actionConflicts) {
    if (ruleOverlap(r, newRule) === 'exact') {
      ElMessage.warning(`与已有「${ACTION_META[r.action].label}」规则条件完全相同，动作冲突，无法保存`);
      return;
    }
  }
  const softConflicts = actionConflicts.filter((r) => ruleOverlap(r, newRule) === 'overlap');
  if (softConflicts.length) {
    try {
      await ElMessageBox.confirm(
        `与已有规则存在条件重叠但动作不同，保存后按添加时间降序（后添加优先）生效，确定保存？`,
        '提示',
        { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' },
      );
    } catch {
      return;
    }
  }

  if (ruleDialogForm.id) {
    rules.value = rules.value.filter((r) => r.id !== ruleDialogForm.id);
  }
  const dupIdx = rules.value.findIndex((r) => sameRuleKey(r, newRule));
  if (dupIdx >= 0) {
    if (ruleDialogForm.id) {
      ElMessage.info('该规则与已有规则完全相同，已合并');
    }
    rules.value[dupIdx] = newRule;
  } else {
    rules.value.push(newRule);
  }
  const redundant = samePair.filter((r) => r.action === newRule.action && ruleOverlap(r, newRule) === 'overlap');
  if (redundant.length) {
    ElMessage.info('提示：与已有规则存在条件重叠（冗余），请确认');
  }
  ruleDialogVisible.value = false;
  ElMessage.success('已保存访问规则');
}

/* ── 预定义地址弹窗 ── */
const addressDialogVisible = ref(false);
const addressDialogMode = ref<'add' | 'edit'>('add');
const addressDialogForm = reactive({ id: '', name: '', ips: '', remark: '' });
function openAddressDialog(addr?: PredefinedAddress) {
  addressDialogMode.value = addr ? 'edit' : 'add';
  addressDialogForm.id = addr?.id ?? '';
  addressDialogForm.name = addr?.name ?? '';
  addressDialogForm.ips = addr?.ips?.join(', ') ?? '';
  addressDialogForm.remark = addr?.remark ?? '';
  addressDialogVisible.value = true;
}
function saveAddressDialog() {
  if (!addressDialogForm.name.trim()) { ElMessage.warning('请填写名称'); return; }
  if (!addressDialogForm.ips.trim()) { ElMessage.warning('请填写 IP'); return; }
  const ips = addressDialogForm.ips.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  if (addressDialogMode.value === 'add') {
    addressList.value.push({
      id: `pa-${Date.now()}`,
      name: addressDialogForm.name.trim(),
      ips,
      remark: addressDialogForm.remark.trim(),
      createdAt: '2026-09-07 10:00:00',
      createdBy: 'admin',
      updatedAt: '2026-09-07 10:00:00',
      updatedBy: 'admin',
    });
  } else {
    const addr = addressList.value.find((a) => a.id === addressDialogForm.id);
    if (addr) {
      addr.name = addressDialogForm.name.trim();
      addr.ips = ips;
      addr.remark = addressDialogForm.remark.trim();
      addr.updatedAt = '2026-09-07 10:00:00';
      addr.updatedBy = 'admin';
    }
  }
  addressDialogVisible.value = false;
  ElMessage.success('已保存地址');
}

/* ── 常用服务弹窗 ── */
const serviceDialogVisible = ref(false);
const serviceDialogMode = ref<'add' | 'edit'>('add');
const serviceDialogForm = reactive({ id: '', name: '', ports: '', protocol: 'TCP', remark: '' });
function openServiceDialog(svc?: CommonService) {
  serviceDialogMode.value = svc ? 'edit' : 'add';
  serviceDialogForm.id = svc?.id ?? '';
  serviceDialogForm.name = svc?.name ?? '';
  serviceDialogForm.ports = svc?.ports?.join(', ') ?? '';
  serviceDialogForm.protocol = svc?.protocol ?? 'TCP';
  serviceDialogForm.remark = svc?.remark ?? '';
  serviceDialogVisible.value = true;
}
function saveServiceDialog() {
  if (!serviceDialogForm.name.trim()) { ElMessage.warning('请填写名称'); return; }
  if (!serviceDialogForm.ports.trim()) { ElMessage.warning('请填写端口'); return; }
  const ports = serviceDialogForm.ports.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  if (serviceDialogMode.value === 'add') {
    serviceList.value.push({
      id: `cs-${Date.now()}`,
      name: serviceDialogForm.name.trim(),
      ports,
      protocol: serviceDialogForm.protocol,
      remark: serviceDialogForm.remark.trim(),
      createdAt: '2026-09-07 10:00:00',
      createdBy: 'admin',
      updatedAt: '2026-09-07 10:00:00',
      updatedBy: 'admin',
    });
  } else {
    const svc = serviceList.value.find((s) => s.id === serviceDialogForm.id);
    if (svc) {
      svc.name = serviceDialogForm.name.trim();
      svc.ports = ports;
      svc.protocol = serviceDialogForm.protocol;
      svc.remark = serviceDialogForm.remark.trim();
      svc.updatedAt = '2026-09-07 10:00:00';
      svc.updatedBy = 'admin';
    }
  }
  serviceDialogVisible.value = false;
  ElMessage.success('已保存服务');
}
</script>

<template>
  <section class="compliance-matrix-page">
    <PageHeader title="合规矩阵" subtitle="区域间访问规则配置与自检" variant="simple">
      <template #actions>
        <ElDropdown @command="switchView">
          <ElButton size="small">
            页面管理
            <ElIcon class="el-icon--right"><ArrowDown /></ElIcon>
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="zones">合规区域</ElDropdownItem>
              <ElDropdownItem command="rules">矩阵规则</ElDropdownItem>
              <ElDropdownItem command="addresses">预定义地址</ElDropdownItem>
              <ElDropdownItem command="services">常用服务</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <PageDocDialog
          doc-url="/docs/pages/compliance-analysis/matrix.md"
          business-short-name="合规矩阵"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
          :top-actions="pageDocTopActions"
        />
      </template>
    </PageHeader>

    <PageContent class="cm-page-content">
      <template v-if="currentView === 'matrix'">
      <!-- 工具栏 -->
      <div class="cm-toolbar">
        <ElTooltip content="添加区域" placement="top">
          <ElButton type="primary" size="small" :icon="Plus" @click="openAddZone" />
        </ElTooltip>
        <ElTooltip content="导出矩阵" placement="top">
          <ElButton type="primary" size="small" :icon="Download" @click="exportMatrix" />
        </ElTooltip>
        <ElTooltip content="导入矩阵" placement="top">
          <ElButton type="primary" size="small" :icon="Upload" @click="importByList" />
        </ElTooltip>
        <ElTooltip content="从防火墙导入区域" placement="top">
          <ElButton type="primary" size="small" :icon="Monitor" @click="importFromFirewall" />
        </ElTooltip>
      </div>

      <!-- 默认动作（图例样式，可勾选） -->
      <div class="cm-legend">
        <span class="cm-default-label">
          默认动作
          <ElTooltip content="未配置域间访问关系时取默认动作为区域间访问动作" placement="top">
            <ElIcon :size="14" class="cm-default-hint"><QuestionFilled /></ElIcon>
          </ElTooltip>
          ：
        </span>
        <div class="cm-default-actions">
          <button
            v-for="opt in DEFAULT_ACTION_OPTIONS"
            :key="opt.value"
            type="button"
            class="cm-default-item"
            :class="[`cm-default-item--${opt.value}`, { 'cm-default-item--active': defaultAction === opt.value }]"
            @click="defaultAction = opt.value"
          >
            <span class="cm-default-check">
              <svg v-if="defaultAction === opt.value" viewBox="0 0 1024 1024" class="cm-default-check__tick" aria-hidden="true">
                <path d="M778 288 L438 628 L272 462 L214 520 L438 744 L836 346 Z" fill="#fff" />
              </svg>
            </span>
            <span class="cm-default-item__label">{{ opt.label }}</span>
          </button>
        </div>
        <div class="cm-legend__spacer" />
        <ElInput v-model="keyword" placeholder="关键字查询" clearable style="width: 180px" />
      </div>

      <!-- 矩阵 -->
      <div class="cm-matrix-wrap">
        <table class="cm-matrix" :style="{ minWidth: tableMinWidth + 'px' }">
          <thead>
            <tr>
              <th class="cm-matrix__corner" :style="{ width: ROW_HEADER_WIDTH + 'px' }">
                源区域 ↓ \ 目的区域 →
              </th>
              <th
                v-for="z in filteredZones"
                :key="z.id"
                class="cm-matrix__head"
              >
                <span class="cm-zone-name">{{ z.name }}</span>
                <ElTooltip :content="z.cidrs.join(', ')" placement="top">
                  <span class="cm-zone-addr">{{ z.cidrs.join(', ') }}</span>
                </ElTooltip>
                <div class="cm-zone-actions">
                  <ElIcon :size="13" class="cm-zone-action" @click.stop="openEditZone(z)"><Edit /></ElIcon>
                  <ElIcon :size="13" class="cm-zone-action cm-zone-action--danger" @click.stop="removeZone(z)"><Delete /></ElIcon>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sz in filteredZones" :key="sz.id">
              <th class="cm-matrix__row-head" :style="{ width: ROW_HEADER_WIDTH + 'px' }">
                <span class="cm-zone-name">{{ sz.name }}</span>
                <ElTooltip :content="sz.cidrs.join(', ')" placement="top">
                  <span class="cm-zone-addr">{{ sz.cidrs.join(', ') }}</span>
                </ElTooltip>
                <div class="cm-zone-actions">
                  <ElIcon :size="13" class="cm-zone-action" @click.stop="openEditZone(sz)"><Edit /></ElIcon>
                  <ElIcon :size="13" class="cm-zone-action cm-zone-action--danger" @click.stop="removeZone(sz)"><Delete /></ElIcon>
                </div>
              </th>
              <td v-for="dz in filteredZones" :key="dz.id" class="cm-matrix__cell">
                <template v-if="sz.id !== dz.id">
                  <button
                    type="button"
                    class="cm-cell"
                    :class="cellMixed(sz.id, dz.id) ? 'cm-cell--mixed' : `cm-cell--${cellAction(sz.id, dz.id)}`"
                    @click="openMatrixCellRule(sz.id, dz.id)"
                  >
                    <ElTooltip v-if="hoverText(sz.id, dz.id)" :content="hoverText(sz.id, dz.id)!" placement="top">
                      <span class="cm-cell__label">{{ cellLabel(sz.id, dz.id) }}</span>
                    </ElTooltip>
                    <span v-else class="cm-cell__label">{{ cellLabel(sz.id, dz.id) }}</span>
                    <ElTooltip v-if="cellAction(sz.id, dz.id) !== 'no-check'" placement="top">
                      <template #content>
                        <template v-if="firewallMatch(sz.id, dz.id).length">
                          <div>防火墙：{{ firewallMatch(sz.id, dz.id).length }}</div>
                          <div v-for="fw in firewallMatch(sz.id, dz.id)" :key="fw.id">·{{ fw.name }}</div>
                        </template>
                        <span v-else>该访问规则无匹配防火墙，请核对规则是否准确</span>
                      </template>
                      <span
                        class="cm-cell__fw"
                        :class="firewallMatch(sz.id, dz.id).length ? 'cm-cell__fw--ok' : 'cm-cell__fw--warn'"
                      >
                        <svg class="cm-cell__fw-icon" viewBox="0 0 1024 1024" fill="none" aria-hidden="true">
                          <path d="M512 160 C468 246 424 300 424 378 C424 456 464 512 512 512 C560 512 600 456 600 378 C600 300 556 246 512 160 Z" fill="currentColor" />
                          <rect x="248" y="552" width="528" height="296" rx="16" stroke="currentColor" stroke-width="52" stroke-linejoin="round" />
                          <path d="M248 650 H776" stroke="currentColor" stroke-width="40" />
                          <path d="M248 748 H776" stroke="currentColor" stroke-width="40" />
                          <path d="M424 552 V650" stroke="currentColor" stroke-width="40" />
                          <path d="M600 552 V650" stroke="currentColor" stroke-width="40" />
                          <path d="M336 650 V748" stroke="currentColor" stroke-width="40" />
                          <path d="M512 650 V748" stroke="currentColor" stroke-width="40" />
                          <path d="M688 650 V748" stroke="currentColor" stroke-width="40" />
                          <path d="M424 748 V848" stroke="currentColor" stroke-width="40" />
                          <path d="M600 748 V848" stroke="currentColor" stroke-width="40" />
                        </svg>
                      </span>
                    </ElTooltip>
                  </button>
                </template>
                <span v-else class="cm-cell__diag">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      </template>

      <!-- 合规区域列表视图 -->
      <template v-else-if="currentView === 'zones'">
        <div class="cm-list">
          <div class="cm-list__head">
            <span class="cm-list__title">合规区域</span>
            <ElButton size="small" :icon="ArrowLeft" @click="backToMatrix">返回矩阵</ElButton>
          </div>
          <div class="query-filters">
            <ElInput v-model="zoneQuery.name" class="query-filters__input" placeholder="区域名称" clearable />
            <ElInput v-model="zoneQuery.addr" class="query-filters__input" placeholder="区域地址" clearable />
            <ElInput v-model="zoneQuery.excludeIp" class="query-filters__input" placeholder="排除IP" clearable />
            <ElInput v-model="zoneQuery.desc" class="query-filters__input" placeholder="描述" clearable />
            <ElPopover v-model:visible="zoneMoreVisible" placement="bottom-start" :width="320" trigger="click">
              <template #reference>
                <ElButton class="query-filters__more" :icon="Filter" circle title="更多条件" />
              </template>
              <div class="query-more-pop">
                <div class="query-more-pop__row">
                  <span class="query-more-pop__label">创建人</span>
                  <ElInput v-model="zoneQuery.creator" clearable placeholder="创建人" />
                </div>
              </div>
            </ElPopover>
            <ElTooltip content="查询" placement="top">
              <ElButton type="primary" size="small" :icon="Search" aria-label="查询" />
            </ElTooltip>
            <ElTooltip content="重置" placement="top">
              <ElButton size="small" :icon="RefreshRight" aria-label="重置" @click="resetZoneQuery" />
            </ElTooltip>
          </div>
          <div class="table-toolbar">
            <ElTooltip content="添加" placement="top">
              <ElButton type="primary" size="small" @click="openAddZone"><ElIcon><Plus /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导入" placement="top">
              <ElButton type="primary" size="small" @click="importList('导入区域')"><ElIcon><Upload /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导出" placement="top">
              <ElButton type="primary" size="small" @click="exportList('导出区域')"><ElIcon><Download /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="删除" placement="top">
              <ElButton type="danger" size="small" :disabled="!selectedZoneIds.length" @click="batchDeleteZones"><ElIcon><Delete /></ElIcon></ElButton>
            </ElTooltip>
          </div>
          <div class="policy-table-container">
            <ElTable :data="filteredZoneList" border @selection-change="onZoneSelectionChange">
              <ElTableColumn type="selection" width="46" />
              <ElTableColumn prop="name" label="区域名称" min-width="120" show-overflow-tooltip />
              <ElTableColumn label="区域地址" min-width="180" show-overflow-tooltip>
                <template #default="{ row }">{{ row.cidrs.join(', ') }}</template>
              </ElTableColumn>
              <ElTableColumn label="排除IP" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ (row.excludeIps ?? []).join(', ') || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn label="描述" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ row.description || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn label="本区域可访问" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ zoneAccessLabel(row) || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn label="本区域不可访问" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ zoneDenyLabel(row) || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn prop="createdAt" label="创建时间" min-width="150" />
              <ElTableColumn prop="createdBy" label="创建人" width="90" />
              <ElTableColumn prop="updatedAt" label="修改时间" min-width="150" />
              <ElTableColumn prop="updatedBy" label="修改人" width="90" />
              <ElTableColumn label="操作" min-width="100" fixed="right">
                <template #default="{ row }">
                  <div class="op-cell">
                    <ElTooltip content="编辑" placement="top">
                      <ElButton link type="primary" size="small" @click="openEditZone(row)"><ElIcon><Edit /></ElIcon></ElButton>
                    </ElTooltip>
                    <ElTooltip content="删除" placement="top">
                      <ElButton link type="danger" size="small" @click="removeZone(row)"><ElIcon><Delete /></ElIcon></ElButton>
                    </ElTooltip>
                  </div>
                </template>
              </ElTableColumn>
              <template #empty>暂无数据</template>
            </ElTable>
          </div>
        </div>
      </template>

      <!-- 矩阵规则列表视图 -->
      <template v-else-if="currentView === 'rules'">
        <div class="cm-list">
          <div class="cm-list__head">
            <span class="cm-list__title">矩阵规则</span>
            <ElButton size="small" :icon="ArrowLeft" @click="backToMatrix">返回矩阵</ElButton>
          </div>
          <div class="query-filters">
            <ElInput v-model="ruleQuery.src" class="query-filters__input" placeholder="源区域" clearable />
            <ElInput v-model="ruleQuery.dst" class="query-filters__input" placeholder="目的区域" clearable />
            <ElSelect v-model="ruleQuery.action" class="query-filters__select" placeholder="动作" clearable>
              <ElOption value="allow" label="允许" />
              <ElOption value="deny" label="拒绝" />
              <ElOption value="no-check" label="无需验证" />
            </ElSelect>
            <ElSelect v-model="ruleQuery.scope" class="query-filters__select" placeholder="范围" clearable>
              <ElOption value="all" label="全部" />
              <ElOption value="partial" label="部分" />
            </ElSelect>
            <ElPopover v-model:visible="ruleMoreVisible" placement="bottom-start" :width="320" trigger="click">
              <template #reference>
                <ElButton class="query-filters__more" :icon="Filter" circle title="更多条件" />
              </template>
              <div class="query-more-pop">
                <div class="query-more-pop__row">
                  <span class="query-more-pop__label">创建人</span>
                  <ElInput v-model="ruleQuery.creator" clearable placeholder="创建人" />
                </div>
              </div>
            </ElPopover>
            <ElTooltip content="查询" placement="top">
              <ElButton type="primary" size="small" :icon="Search" aria-label="查询" />
            </ElTooltip>
            <ElTooltip content="重置" placement="top">
              <ElButton size="small" :icon="RefreshRight" aria-label="重置" @click="resetRuleQuery" />
            </ElTooltip>
          </div>
          <div class="table-toolbar">
            <ElTooltip content="添加" placement="top">
              <ElButton type="primary" size="small" @click="openRuleDialog()"><ElIcon><Plus /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导入" placement="top">
              <ElButton type="primary" size="small" @click="importList('导入规则')"><ElIcon><Upload /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导出" placement="top">
              <ElButton type="primary" size="small" @click="exportList('导出规则')"><ElIcon><Download /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="删除" placement="top">
              <ElButton type="danger" size="small" :disabled="!selectedRuleIds.length" @click="batchDeleteRules"><ElIcon><Delete /></ElIcon></ElButton>
            </ElTooltip>
          </div>
          <div class="policy-table-container">
            <ElTable :data="filteredRuleList" border @selection-change="onRuleSelectionChange">
              <ElTableColumn type="selection" width="46" />
              <ElTableColumn label="源区域" min-width="120" show-overflow-tooltip>
                <template #default="{ row }">{{ zoneName(row.srcZoneId) }}</template>
              </ElTableColumn>
              <ElTableColumn label="目的区域" min-width="120" show-overflow-tooltip>
                <template #default="{ row }">{{ zoneName(row.dstZoneId) }}</template>
              </ElTableColumn>
              <ElTableColumn label="动作" width="100">
                <template #default="{ row }">
                  <ElTag :type="row.action === 'allow' ? 'success' : row.action === 'deny' ? 'danger' : 'info'" size="small" effect="light">
                    {{ row.action === 'allow' ? '允许' : row.action === 'deny' ? '拒绝' : '无需验证' }}
                  </ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn label="范围" width="90">
                <template #default="{ row }">{{ row.scope === 'all' ? '全部' : '部分' }}</template>
              </ElTableColumn>
              <ElTableColumn label="源IP" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ ruleSrcIps(row).join(', ') || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn label="目的IP" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ ruleDstIps(row).join(', ') || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn label="端口" min-width="120" show-overflow-tooltip>
                <template #default="{ row }">{{ rulePorts(row).join(', ') || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn prop="protocol" label="协议" width="100" />
              <ElTableColumn prop="createdAt" label="创建时间" min-width="150" />
              <ElTableColumn prop="createdBy" label="创建人" width="90" />
              <ElTableColumn prop="updatedAt" label="修改时间" min-width="150" />
              <ElTableColumn prop="updatedBy" label="修改人" width="90" />
              <ElTableColumn label="操作" min-width="100" fixed="right">
                <template #default="{ row }">
                  <div class="op-cell">
                    <ElTooltip content="编辑" placement="top">
                      <ElButton link type="primary" size="small" @click="openRuleDialog(row)"><ElIcon><Edit /></ElIcon></ElButton>
                    </ElTooltip>
                    <ElTooltip content="删除" placement="top">
                      <ElButton link type="danger" size="small" @click="removeRuleById(row.id)"><ElIcon><Delete /></ElIcon></ElButton>
                    </ElTooltip>
                  </div>
                </template>
              </ElTableColumn>
              <template #empty>暂无数据</template>
            </ElTable>
          </div>
        </div>
      </template>

      <!-- 预定义地址列表视图 -->
      <template v-else-if="currentView === 'addresses'">
        <div class="cm-list">
          <div class="cm-list__head">
            <span class="cm-list__title">预定义地址</span>
            <ElButton size="small" :icon="ArrowLeft" @click="backToMatrix">返回矩阵</ElButton>
          </div>
          <div class="query-filters">
            <ElInput v-model="addressQuery.name" class="query-filters__input" placeholder="名称" clearable />
            <ElInput v-model="addressQuery.ip" class="query-filters__input" placeholder="IP" clearable />
            <ElInput v-model="addressQuery.remark" class="query-filters__input" placeholder="备注" clearable />
            <ElInput v-model="addressQuery.createdAt" class="query-filters__input" placeholder="创建时间" clearable />
            <ElPopover v-model:visible="addressMoreVisible" placement="bottom-start" :width="320" trigger="click">
              <template #reference>
                <ElButton class="query-filters__more" :icon="Filter" circle title="更多条件" />
              </template>
              <div class="query-more-pop">
                <div class="query-more-pop__row">
                  <span class="query-more-pop__label">创建人</span>
                  <ElInput v-model="addressQuery.creator" clearable placeholder="创建人" />
                </div>
              </div>
            </ElPopover>
            <ElTooltip content="查询" placement="top">
              <ElButton type="primary" size="small" :icon="Search" aria-label="查询" />
            </ElTooltip>
            <ElTooltip content="重置" placement="top">
              <ElButton size="small" :icon="RefreshRight" aria-label="重置" @click="resetAddressQuery" />
            </ElTooltip>
          </div>
          <div class="table-toolbar">
            <ElTooltip content="添加" placement="top">
              <ElButton type="primary" size="small" @click="openAddressDialog()"><ElIcon><Plus /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导入" placement="top">
              <ElButton type="primary" size="small" @click="importList('导入地址')"><ElIcon><Upload /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导出" placement="top">
              <ElButton type="primary" size="small" @click="exportList('导出地址')"><ElIcon><Download /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="删除" placement="top">
              <ElButton type="danger" size="small" :disabled="!selectedAddressIds.length" @click="batchDeleteAddresses"><ElIcon><Delete /></ElIcon></ElButton>
            </ElTooltip>
          </div>
          <div class="policy-table-container">
            <ElTable :data="filteredAddressList" border @selection-change="onAddressSelectionChange">
              <ElTableColumn type="selection" width="46" />
              <ElTableColumn prop="name" label="名称" min-width="120" show-overflow-tooltip />
              <ElTableColumn label="IP" min-width="180" show-overflow-tooltip>
                <template #default="{ row }">{{ row.ips.join(', ') }}</template>
              </ElTableColumn>
              <ElTableColumn label="备注" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ row.remark || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn prop="createdAt" label="创建时间" min-width="150" />
              <ElTableColumn prop="createdBy" label="创建人" width="90" />
              <ElTableColumn prop="updatedAt" label="修改时间" min-width="150" />
              <ElTableColumn prop="updatedBy" label="修改人" width="90" />
              <ElTableColumn label="操作" min-width="100" fixed="right">
                <template #default="{ row }">
                  <div class="op-cell">
                    <ElTooltip content="编辑" placement="top">
                      <ElButton link type="primary" size="small" @click="openAddressDialog(row)"><ElIcon><Edit /></ElIcon></ElButton>
                    </ElTooltip>
                    <ElTooltip content="删除" placement="top">
                      <ElButton link type="danger" size="small" @click="removeAddressById(row.id)"><ElIcon><Delete /></ElIcon></ElButton>
                    </ElTooltip>
                  </div>
                </template>
              </ElTableColumn>
              <template #empty>暂无数据</template>
            </ElTable>
          </div>
        </div>
      </template>

      <!-- 常用服务列表视图 -->
      <template v-else>
        <div class="cm-list">
          <div class="cm-list__head">
            <span class="cm-list__title">常用服务</span>
            <ElButton size="small" :icon="ArrowLeft" @click="backToMatrix">返回矩阵</ElButton>
          </div>
          <div class="query-filters">
            <ElInput v-model="serviceQuery.name" class="query-filters__input" placeholder="名称" clearable />
            <ElInput v-model="serviceQuery.port" class="query-filters__input" placeholder="端口" clearable />
            <ElSelect v-model="serviceQuery.protocol" class="query-filters__select" placeholder="协议" clearable>
              <ElOption value="TCP" label="TCP" />
              <ElOption value="UDP" label="UDP" />
              <ElOption value="TCP/UDP" label="TCP/UDP" />
            </ElSelect>
            <ElInput v-model="serviceQuery.remark" class="query-filters__input" placeholder="备注" clearable />
            <ElPopover v-model:visible="serviceMoreVisible" placement="bottom-start" :width="320" trigger="click">
              <template #reference>
                <ElButton class="query-filters__more" :icon="Filter" circle title="更多条件" />
              </template>
              <div class="query-more-pop">
                <div class="query-more-pop__row">
                  <span class="query-more-pop__label">创建人</span>
                  <ElInput v-model="serviceQuery.creator" clearable placeholder="创建人" />
                </div>
              </div>
            </ElPopover>
            <ElTooltip content="查询" placement="top">
              <ElButton type="primary" size="small" :icon="Search" aria-label="查询" />
            </ElTooltip>
            <ElTooltip content="重置" placement="top">
              <ElButton size="small" :icon="RefreshRight" aria-label="重置" @click="resetServiceQuery" />
            </ElTooltip>
          </div>
          <div class="table-toolbar">
            <ElTooltip content="添加" placement="top">
              <ElButton type="primary" size="small" @click="openServiceDialog()"><ElIcon><Plus /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导入" placement="top">
              <ElButton type="primary" size="small" @click="importList('导入服务')"><ElIcon><Upload /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="导出" placement="top">
              <ElButton type="primary" size="small" @click="exportList('导出服务')"><ElIcon><Download /></ElIcon></ElButton>
            </ElTooltip>
            <ElTooltip content="删除" placement="top">
              <ElButton type="danger" size="small" :disabled="!selectedServiceIds.length" @click="batchDeleteServices"><ElIcon><Delete /></ElIcon></ElButton>
            </ElTooltip>
          </div>
          <div class="policy-table-container">
            <ElTable :data="filteredServiceList" border @selection-change="onServiceSelectionChange">
              <ElTableColumn type="selection" width="46" />
              <ElTableColumn prop="name" label="名称" min-width="120" show-overflow-tooltip />
              <ElTableColumn label="端口" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ row.ports.join(', ') }}</template>
              </ElTableColumn>
              <ElTableColumn prop="protocol" label="协议" width="100" />
              <ElTableColumn label="备注" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">{{ row.remark || '—' }}</template>
              </ElTableColumn>
              <ElTableColumn prop="createdAt" label="创建时间" min-width="150" />
              <ElTableColumn prop="createdBy" label="创建人" width="90" />
              <ElTableColumn prop="updatedAt" label="修改时间" min-width="150" />
              <ElTableColumn prop="updatedBy" label="修改人" width="90" />
              <ElTableColumn label="操作" min-width="100" fixed="right">
                <template #default="{ row }">
                  <div class="op-cell">
                    <ElTooltip content="编辑" placement="top">
                      <ElButton link type="primary" size="small" @click="openServiceDialog(row)"><ElIcon><Edit /></ElIcon></ElButton>
                    </ElTooltip>
                    <ElTooltip content="删除" placement="top">
                      <ElButton link type="danger" size="small" @click="removeServiceById(row.id)"><ElIcon><Delete /></ElIcon></ElButton>
                    </ElTooltip>
                  </div>
                </template>
              </ElTableColumn>
              <template #empty>暂无数据</template>
            </ElTable>
          </div>
        </div>
      </template>
    </PageContent>

    <!-- 添加/编辑区域弹窗 -->
    <ElDialog v-model="zoneVisible" :title="zoneMode === 'add' ? '添加区域' : '编辑区域'" width="560px" :close-on-click-modal="false">
      <div class="cm-add-zone">
        <div class="cm-add-zone__field">
          <span class="cm-add-zone__label">区域名称</span>
          <ElInput v-model="zoneForm.name" placeholder="请输入区域名称" />
        </div>
        <div class="cm-add-zone__field">
          <span class="cm-add-zone__label">区域地址</span>
          <ElInput v-model="zoneForm.cidrs" type="textarea" :rows="2" placeholder="支持 CIDR 或 IP 段，多个用逗号分隔" />
        </div>
        <div class="cm-add-zone__field">
          <span class="cm-add-zone__label">排除 IP</span>
          <ElInput v-model="zoneForm.excludeIps" placeholder="支持 CIDR 或 IP 段，多个用逗号分隔" />
        </div>
        <div class="cm-add-zone__field">
          <span class="cm-add-zone__label">描述</span>
          <ElInput v-model="zoneForm.description" type="textarea" :rows="2" maxlength="128" show-word-limit placeholder="选填，最多 128 字符" />
        </div>
        <div class="cm-add-zone__field">
          <span class="cm-add-zone__label">
            本区域可访问
            <ElTooltip content="配置本区域可以访问哪些目的区域，未配置区域间访问为默认动作" placement="top">
              <ElIcon :size="14" class="cm-add-zone__hint"><QuestionFilled /></ElIcon>
            </ElTooltip>
          </span>
          <ElSelect v-model="zoneForm.canAccess" multiple filterable collapse-tags style="flex: 1" placeholder="选择目的区域">
            <ElOption v-for="z in zones" :key="z.id" :label="z.name" :value="z.id" />
          </ElSelect>
        </div>
        <div class="cm-add-zone__field">
          <span class="cm-add-zone__label">
            本区域不可访问
            <ElTooltip content="配置本区域不可以访问哪些目的区域，未配置区域间访问为默认动作" placement="top">
              <ElIcon :size="14" class="cm-add-zone__hint"><QuestionFilled /></ElIcon>
            </ElTooltip>
          </span>
          <ElSelect v-model="zoneForm.cannotAccess" multiple filterable collapse-tags style="flex: 1" placeholder="选择目的区域">
            <ElOption v-for="z in zones" :key="z.id" :label="z.name" :value="z.id" />
          </ElSelect>
        </div>
      </div>
      <template #footer>
        <ElButton @click="zoneVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveZone">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 导入矩阵弹窗（占位） -->
    <ElDialog v-model="importVisible" title="导入矩阵" width="520px">
      <div class="cm-import">
        <ElUpload drag action="#" :auto-upload="false" :show-file-list="false" accept=".csv,.xlsx,.xls">
          <ElIcon :size="48"><Upload /></ElIcon>
          <div class="el-upload__text">将文件拖到此处，或点击上传（列：源区域、目的区域、动作、源IP、目的IP、端口、协议）</div>
        </ElUpload>
      </div>
      <template #footer>
        <ElButton @click="importVisible = false">取消</ElButton>
        <ElButton type="primary" @click="importVisible = false">导入</ElButton>
      </template>
    </ElDialog>

    <!-- 从防火墙导入区域弹窗 -->
    <ElDialog v-model="firewallImportVisible" title="从防火墙导入区域" width="560px" :close-on-click-modal="false">
      <div class="cm-form">
        <div class="cm-form__field">
          <span class="cm-form__label">防火墙</span>
          <SelectDialogPicker
            v-model="importFirewallId"
            title="选择防火墙"
            placeholder="点击选择防火墙"
            search-placeholder="输入防火墙名称搜索"
            :items="mockFirewallImportOptions"
            row-key="id"
            name-key="name"
            :columns="firewallColumns"
            class="cm-form__picker"
          />
        </div>
        <div class="cm-form__field">
          <span class="cm-form__label">区域</span>
          <ElInput
            :model-value="selectedZoneText"
            class="cm-form__picker"
            placeholder="点击选择区域"
            readonly
            @click="regionPickerVisible = true"
          />
        </div>
      </div>
      <template #footer>
        <ElButton @click="firewallImportVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmFirewallImport">导入</ElButton>
      </template>
    </ElDialog>

    <!-- 区域多选弹窗 -->
    <ElDialog v-model="regionPickerVisible" title="选择区域" width="640px" :close-on-click-modal="false">
      <ElTable ref="regionTableRef" :data="mockZoneImportOptions" style="width: 100%" @selection-change="onRegionSelectionChange">
        <ElTableColumn type="selection" width="46" />
        <ElTableColumn prop="name" label="区域" min-width="120" />
        <ElTableColumn label="接口" min-width="220">
          <template #default="{ row }">{{ interfaceText(row.interfaces) }}</template>
        </ElTableColumn>
      </ElTable>
      <template #footer>
        <ElButton @click="regionPickerVisible = false">取消</ElButton>
        <ElButton type="primary" @click="regionPickerVisible = false">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 添加/编辑访问规则弹窗（源/目的/服务分区） -->
    <ElDialog v-model="ruleDialogVisible" class="cm-rule-dialog" append-to-body :title="ruleDialogForm.id ? '编辑访问规则' : '添加访问规则'" width="720px" :close-on-click-modal="false">
      <div class="cm-rule">
        <div class="cm-rule__pair">
          <span class="cm-rule__label">源区域</span>
          <ElSelect v-model="ruleDialogForm.srcZoneId" placeholder="选择源区域" style="flex: 1">
            <ElOption v-for="z in zones" :key="z.id" :label="z.name" :value="z.id" />
          </ElSelect>
          <span class="cm-rule__arrow">→</span>
          <span class="cm-rule__label">目的区域</span>
          <ElSelect v-model="ruleDialogForm.dstZoneId" placeholder="选择目的区域" style="flex: 1">
            <ElOption v-for="z in zones" :key="z.id" :label="z.name" :value="z.id" />
          </ElSelect>
        </div>
        <div class="cm-rule__pair">
          <span class="cm-rule__label">动作</span>
          <ElRadioGroup v-model="ruleDialogForm.action" class="cm-rule__radio-group">
            <ElRadio value="allow">允许</ElRadio>
            <ElRadio value="deny">拒绝</ElRadio>
            <ElRadio value="no-check">无需验证</ElRadio>
          </ElRadioGroup>
          <template v-if="ruleDialogForm.action !== 'no-check'">
            <span class="cm-rule__arrow-spacer" aria-hidden="true" />
            <span class="cm-rule__label">范围</span>
            <ElRadioGroup v-model="ruleDialogForm.scope" class="cm-rule__radio-group">
              <ElRadio value="all">全部</ElRadio>
              <ElRadio value="partial">部分</ElRadio>
            </ElRadioGroup>
          </template>
        </div>

        <template v-if="ruleDialogForm.action !== 'no-check' && ruleDialogForm.scope === 'partial'">
        <div class="cm-rule__sec">源<span class="cm-rule__sec-desc">（配置{{ accessVerb }}访问目的的源地址）</span></div>
        <div class="cm-rule__field">
          <span class="cm-rule__label">预定义 IP</span>
          <div class="cm-rule__control">
            <ElSelect v-model="ruleDialogForm.srcPredefined" multiple filterable collapse-tags style="width: 100%" placeholder="选择预定义地址">
              <ElOption v-for="a in addressList" :key="a.id" :label="a.name" :value="a.id" />
            </ElSelect>
            <div v-if="srcPredefinedError" class="cm-rule__error">{{ srcPredefinedError }}</div>
          </div>
        </div>
        <div class="cm-rule__field">
          <span class="cm-rule__label">自定义 IP</span>
          <div class="cm-rule__control">
            <ElInput v-model="ruleDialogForm.srcCustom" type="textarea" :rows="2" placeholder="多个 IP/网段用逗号分隔" />
            <div v-if="srcCustomError" class="cm-rule__error">{{ srcCustomError }}</div>
          </div>
        </div>

        <div class="cm-rule__sec">目的<span class="cm-rule__sec-desc">（配置源{{ accessVerb }}访问的目的地址）</span></div>
        <div class="cm-rule__field">
          <span class="cm-rule__label">预定义 IP</span>
          <div class="cm-rule__control">
            <ElSelect v-model="ruleDialogForm.dstPredefined" multiple filterable collapse-tags style="width: 100%" placeholder="选择预定义地址">
              <ElOption v-for="a in addressList" :key="a.id" :label="a.name" :value="a.id" />
            </ElSelect>
            <div v-if="dstPredefinedError" class="cm-rule__error">{{ dstPredefinedError }}</div>
          </div>
        </div>
        <div class="cm-rule__field">
          <span class="cm-rule__label">自定义 IP</span>
          <div class="cm-rule__control">
            <ElInput v-model="ruleDialogForm.dstCustom" type="textarea" :rows="2" placeholder="多个 IP/网段用逗号分隔" />
            <div v-if="dstCustomError" class="cm-rule__error">{{ dstCustomError }}</div>
          </div>
        </div>

        <div class="cm-rule__sec">服务<span class="cm-rule__sec-desc">（配置源{{ accessVerb }}访问的目的服务信息）</span></div>
        <div class="cm-rule__pair">
          <span class="cm-rule__label">常用服务</span>
          <ElSelect v-model="ruleDialogForm.serviceIds" multiple filterable collapse-tags style="flex: 1" placeholder="选择常用服务">
            <ElOption v-for="s in serviceList" :key="s.id" :label="s.name" :value="s.id" />
          </ElSelect>
        </div>
        <div class="cm-rule__pair">
          <span class="cm-rule__label">端口</span>
          <ElInput v-model="ruleDialogForm.ports" placeholder="多个端口或端口段用逗号分隔，如 80,443,8000-8010" style="flex: 1" />
        </div>
        <div class="cm-rule__pair">
          <span class="cm-rule__label">协议</span>
          <ElSelect v-model="ruleDialogForm.protocol" style="width: 180px">
            <ElOption value="TCP/UDP" label="TCP/UDP" />
            <ElOption value="TCP" label="TCP" />
            <ElOption value="UDP" label="UDP" />
          </ElSelect>
        </div>
        </template>
      </div>
      <template #footer>
        <ElButton @click="ruleDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveRuleDialog">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 区域对规则列表弹窗 -->
    <ElDialog v-model="ruleListVisible" append-to-body title="访问规则" width="760px" :close-on-click-modal="false">
      <div class="cm-rule-list-head">
        <span class="cm-rule-list-head__text">{{ ruleListHeaderText }}</span>
        <ElTooltip content="按添加时间降序生效（后添加的规则优先）" placement="top">
          <ElIcon :size="14" class="cm-rule-list-head__hint"><QuestionFilled /></ElIcon>
        </ElTooltip>
      </div>
      <div class="table-toolbar">
        <ElTooltip content="添加规则" placement="top">
          <ElButton type="primary" size="small" @click="openRuleDialog(undefined, ruleListSrcId, ruleListDstId)"><ElIcon><Plus /></ElIcon></ElButton>
        </ElTooltip>
        <ElTooltip content="导入" placement="top">
          <ElButton type="primary" size="small" @click="importList('导入访问规则')"><ElIcon><Upload /></ElIcon></ElButton>
        </ElTooltip>
        <ElTooltip content="导出" placement="top">
          <ElButton type="primary" size="small" @click="exportList('导出访问规则')"><ElIcon><Download /></ElIcon></ElButton>
        </ElTooltip>
      </div>
      <div class="policy-table-container">
        <ElTable :data="ruleListRows" border>
          <ElTableColumn label="动作" width="100">
            <template #default="{ row }">
              <ElTag :type="row.action === 'allow' ? 'success' : row.action === 'deny' ? 'danger' : 'info'" size="small" effect="light">
                {{ row.action === 'allow' ? '允许' : row.action === 'deny' ? '拒绝' : '无需验证' }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="范围" width="90">
            <template #default="{ row }">{{ row.scope === 'all' ? '全部' : '部分' }}</template>
          </ElTableColumn>
          <ElTableColumn label="源IP" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ ruleSrcIps(row).join(', ') || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="目的IP" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ ruleDstIps(row).join(', ') || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="端口" min-width="120" show-overflow-tooltip>
            <template #default="{ row }">{{ rulePorts(row).join(', ') || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn prop="protocol" label="协议" width="100" />
          <ElTableColumn label="操作" min-width="100" class-name="op-column" fixed="right">
            <template #default="{ row }">
              <div class="op-cell">
                <ElTooltip content="编辑" placement="top">
                  <ElButton link type="primary" size="small" @click="openRuleDialog(row)"><ElIcon><Edit /></ElIcon></ElButton>
                </ElTooltip>
                <ElTooltip content="删除" placement="top">
                  <ElButton link type="danger" size="small" @click="removeRuleById(row.id)"><ElIcon><Delete /></ElIcon></ElButton>
                </ElTooltip>
              </div>
            </template>
          </ElTableColumn>
          <template #empty>暂无规则，点击「添加规则」配置</template>
        </ElTable>
      </div>
      <template #footer>
        <ElButton @click="ruleListVisible = false">关闭</ElButton>
      </template>
    </ElDialog>

    <!-- 预定义地址弹窗 -->
    <ElDialog v-model="addressDialogVisible" :title="addressDialogMode === 'add' ? '添加预定义地址' : '编辑预定义地址'" width="520px" :close-on-click-modal="false">
      <div class="cm-form">
        <div class="cm-form__field">
          <span class="cm-form__label">名称</span>
          <ElInput v-model="addressDialogForm.name" placeholder="请输入名称" style="flex: 1" />
        </div>
        <div class="cm-form__field">
          <span class="cm-form__label">IP</span>
          <ElInput v-model="addressDialogForm.ips" type="textarea" :rows="2" placeholder="多个 IP/网段用逗号分隔" style="flex: 1" />
        </div>
        <div class="cm-form__field">
          <span class="cm-form__label">备注</span>
          <ElInput v-model="addressDialogForm.remark" placeholder="请输入备注" style="flex: 1" />
        </div>
      </div>
      <template #footer>
        <ElButton @click="addressDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveAddressDialog">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 常用服务弹窗 -->
    <ElDialog v-model="serviceDialogVisible" :title="serviceDialogMode === 'add' ? '添加常用服务' : '编辑常用服务'" width="520px" :close-on-click-modal="false">
      <div class="cm-form">
        <div class="cm-form__field">
          <span class="cm-form__label">名称</span>
          <ElInput v-model="serviceDialogForm.name" placeholder="请输入名称" style="flex: 1" />
        </div>
        <div class="cm-form__field">
          <span class="cm-form__label">端口</span>
          <ElInput v-model="serviceDialogForm.ports" placeholder="多个端口或端口段用逗号分隔，如 80,443,8000-8010" style="flex: 1" />
        </div>
        <div class="cm-form__field">
          <span class="cm-form__label">协议</span>
          <ElSelect v-model="serviceDialogForm.protocol" style="width: 180px">
            <ElOption value="TCP" label="TCP" />
            <ElOption value="UDP" label="UDP" />
            <ElOption value="TCP/UDP" label="TCP/UDP" />
          </ElSelect>
        </div>
        <div class="cm-form__field">
          <span class="cm-form__label">备注</span>
          <ElInput v-model="serviceDialogForm.remark" placeholder="请输入备注" style="flex: 1" />
        </div>
      </div>
      <template #footer>
        <ElButton @click="serviceDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveServiceDialog">保存</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.compliance-matrix-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.cm-page-content {
  padding: 16px;
}

.cm-toolbar {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--color-background-soft, #f4f6f8);
  border: 1px solid var(--el-border-color-lighter);
}

.cm-default-label {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.cm-default-hint {
  color: var(--el-text-color-placeholder);
  cursor: help;
}

.cm-legend {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.cm-legend__spacer {
  flex: 1;
}

/* 关键字查询框、按钮、默认动作选项统一 30px 高 */
.cm-toolbar :deep(.el-button) {
  height: 30px;
}

.cm-legend :deep(.el-input__wrapper) {
  height: 30px;
  min-height: 30px;
}

.cm-legend :deep(.el-input__inner) {
  height: 30px;
  line-height: 30px;
}

.cm-legend :deep(.el-radio-button__inner) {
  height: 30px;
  line-height: 30px;
  display: inline-flex;
  align-items: center;
}

.cm-legend__item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.cm-legend__dot {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: inline-block;
}

.cm-legend__dot--allow { background: var(--el-color-success); }
.cm-legend__dot--deny { background: var(--el-color-danger); }
.cm-legend__dot--no { background: var(--el-text-color-placeholder); }
.cm-legend__dot--empty { border: 1px dashed var(--el-border-color); background: transparent; }

.cm-matrix-wrap {
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.cm-matrix {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
}

.cm-matrix__corner,
.cm-matrix__head,
.cm-matrix__row-head {
  position: relative;
  overflow: hidden;
  padding: 6px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-regular);
  background: var(--color-background-soft, #f4f6f8);
  border: 1px solid var(--el-border-color-lighter);
  white-space: nowrap;
  text-align: left;
  vertical-align: middle;
}

.cm-zone-name,
.cm-zone-addr {
  display: block;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cm-zone-addr {
  font-weight: 400;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.cm-default-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cm-default-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}

.cm-default-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  box-sizing: border-box;
}

.cm-default-item--allow .cm-default-check { background: var(--el-color-success); }
.cm-default-item--deny .cm-default-check { background: var(--el-color-danger); }
.cm-default-item--no-check .cm-default-check { background: var(--el-text-color-secondary); }

.cm-default-item--active .cm-default-item__label {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.cm-default-check__tick {
  width: 10px;
  height: 10px;
  display: block;
}

.cm-zone-actions {
  position: absolute;
  top: 2px;
  right: 8px;
  display: none;
  align-items: center;
  gap: 2px;
}

.cm-matrix__head:hover .cm-zone-actions,
.cm-matrix__row-head:hover .cm-zone-actions {
  display: inline-flex;
}

.cm-zone-action {
  cursor: pointer;
  color: var(--el-text-color-secondary);
  padding: 2px;
  border-radius: 2px;
  background: var(--el-bg-color-overlay);
}

.cm-zone-action:hover {
  color: var(--el-color-primary);
}

.cm-zone-action--danger:hover {
  color: var(--el-color-danger);
}

.cm-matrix__cell {
  position: relative;
  padding: 4px;
  border: 1px solid var(--el-border-color-lighter);
  text-align: center;
}

.cm-cell {
  position: relative;
  width: 100%;
  min-height: 36px;
  padding: 6px 8px;
  border-radius: 4px;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: 13px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.cm-cell--allow { background: var(--el-color-success-light-9); color: var(--el-color-success); }
.cm-cell--deny { background: var(--el-color-danger-light-9); color: var(--el-color-danger); }
.cm-cell--no-check { background: var(--el-fill-color-light); color: var(--el-text-color-secondary); }
.cm-cell--mixed { background: var(--el-color-warning-light-9); color: var(--el-color-warning); }
.cm-cell--empty { border: 1px dashed var(--el-border-color); color: var(--el-text-color-placeholder); background: transparent; }

.cm-cell__part {
  font-size: 11px;
}

.cm-cell__diag {
  color: var(--el-text-color-placeholder);
}

.cm-cell__fw {
  position: absolute;
  top: 2px;
  right: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.cm-cell__fw-icon {
  width: 12px;
  height: 12px;
  display: block;
}

.cm-cell__fw--ok { color: var(--el-color-success); }
.cm-cell__fw--warn { color: var(--el-color-danger); }

.cm-import {
  min-height: 140px;
}

.cm-add-zone {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cm-add-zone__field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.cm-add-zone__label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 96px;
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 400;
  color: var(--el-text-color-primary);
  line-height: 32px;
}

.cm-add-zone__hint {
  color: var(--el-text-color-placeholder);
  cursor: help;
}

/* ── 列表视图 ── */
.cm-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cm-list__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cm-list__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 查询区（对齐策略开通基准） */
.query-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: var(--color-background-soft, #f4f6f8);
  border-radius: 8px;
  flex-shrink: 0;
}

.query-filters__input {
  width: 160px;
}

.query-filters__select {
  width: 140px;
}

.query-filters__more {
  flex-shrink: 0;
}

.query-more-pop {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.query-more-pop__row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.query-more-pop__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* ── 访问规则弹窗分区 ── */
.cm-rule {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 14px;
}

.cm-rule :deep(.el-radio) {
  font-size: inherit;
}

.cm-rule__pair {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cm-rule__label {
  min-width: 64px;
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 400;
  color: var(--el-text-color-primary);
  line-height: 32px;
}

.cm-rule__arrow-spacer {
  flex-shrink: 0;
  width: 14px;
}

.cm-rule__radio-group {
  flex: 1;
}

.cm-rule__arrow {
  flex-shrink: 0;
  width: 14px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-weight: 600;
}

.cm-rule__sec {
  padding: 6px 12px;
  font-size: 14px;
  font-weight: 400;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-light);
  border-left: 3px solid var(--el-color-primary);
  border-radius: 4px;
}

.cm-rule__sec-desc {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.cm-rule__field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.cm-rule__control {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cm-rule__error {
  font-size: 12px;
  color: var(--el-color-error);
  line-height: 1.4;
}

.cm-rule-list-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  margin-bottom: 12px;
  border-radius: 8px;
  background: var(--color-background-soft, #f4f6f8);
  border: 1px solid var(--el-border-color-lighter);
}

.cm-rule-list-head__text {
  flex: 1;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.cm-rule-list-head__hint {
  color: var(--el-text-color-placeholder);
  cursor: help;
}

/* 弹窗内部滚动，超出可视区域在弹窗内滚动 */
.cm-rule-dialog {
  display: flex;
  flex-direction: column;
  max-height: 85vh;
}

.cm-rule-dialog :deep(.el-dialog__body) {
  flex: 1;
  overflow-y: auto;
}

/* ── 预定义地址 / 常用服务弹窗 ── */
.cm-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cm-form__field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.cm-form__label {
  min-width: 64px;
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 400;
  color: var(--el-text-color-primary);
  line-height: 32px;
}

.cm-form__picker {
  flex: 1;
}
</style>
