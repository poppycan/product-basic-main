<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  ElButton,
  ElDialog,
  ElIcon,
  ElMessage,
  ElMessageBox,
  ElTabPane,
  ElTabs,
  ElTag,
  ElTooltip,
} from 'element-plus';
import {
  Clock,
  Connection,
  InfoFilled,
  Monitor,
  MoreFilled,
  Refresh,
  Sort,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PageDocDialog from '@/components/PageDocDialog.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import DeviceTreeSingle from '@/components/设备树.单选.vue';
import DeviceManagementHeaderActions from '@/components/DeviceManagementHeaderActions.vue';
import DeviceConfigTable from '@/components/device-config/DeviceConfigTable.vue';
import {
  mockAclRows,
  mockAddressGroupRows,
  mockAddressObjectRows,
  mockAppGroupRows,
  mockAppObjectRows,
  mockDeviceConfigDevices,
  mockDeviceConfigSummaries,
  mockDeviceConfigTree,
  mockDeviceConfigUngrouped,
  mockInterfaceRows,
  mockMemberRows,
  mockNatAddressObjectRows,
  mockNatRows,
  mockNetworkConfigRows,
  mockPolicyRouteRows,
  mockPoolRows,
  mockRouteRows,
  mockSecurityPolicyRows,
  mockServiceGroupRows,
  mockServiceObjectRows,
  mockTimeObjectRows,
  mockVlanRows,
  mockVsRows,
  mockVsysRows,
  mockZoneRows,
} from '@/api/mock/device-config';
import type { DeviceGroup, DeviceType } from '@/types/security-policy';
import type {
  DeviceConfigColumn,
  DeviceConfigDevice,
  DeviceConfigRow,
  DeviceConfigTagType,
  ObjectStatFilter,
} from '@/types/device-config';
import firewallIconUrl from '@/assets/icons/防火墙@2x.png';
import '@/styles/table-list.css';

/* ==================== 设备类型图标 / 标签 ==================== */

const deviceTypeIconMap: Record<string, unknown> = {
  firewall: Monitor,
  'router-switch': Connection,
  'load-balancer': Sort,
  other: MoreFilled,
};

const deviceTypeLabelMap: Record<string, string> = {
  firewall: '防火墙',
  'router-switch': '路由交换',
  'load-balancer': '负载均衡',
  other: '其它',
};

const deviceTypeTagMap: Record<string, DeviceConfigTagType> = {
  firewall: 'success',
  'router-switch': 'warning',
  'load-balancer': 'primary',
  other: 'info',
};

function getTypeIcon(type: string) {
  return deviceTypeIconMap[type] ?? Monitor;
}

/* ==================== 设备树与当前设备 ==================== */

const selectedDeviceId = ref<string | null>(null);
const groups = ref<DeviceGroup[]>(mockDeviceConfigTree);

const currentDevice = computed<DeviceConfigDevice | null>(
  () => mockDeviceConfigDevices.find((d) => d.id === selectedDeviceId.value) ?? null,
);

const summary = computed(() =>
  currentDevice.value ? mockDeviceConfigSummaries[currentDevice.value.id] : null,
);

const route = useRoute();
const pendingTab = ref('');

onMounted(() => {
  const queryDeviceId = typeof route.query.deviceId === 'string' ? route.query.deviceId : '';
  pendingTab.value = typeof route.query.tab === 'string' ? route.query.tab : '';
  if (queryDeviceId && mockDeviceConfigDevices.some((d) => d.id === queryDeviceId)) {
    selectedDeviceId.value = queryDeviceId;
  } else if (!selectedDeviceId.value) {
    const first = mockDeviceConfigDevices[0];
    if (first) selectedDeviceId.value = first.id;
  }
});

/* ==================== 标签语义映射 ==================== */

const ACTION_TEXT: Record<string, string> = { allow: '允许', deny: '拒绝' };
const ACTION_TAG: Record<string, DeviceConfigTagType> = { allow: 'success', deny: 'danger' };
const STATUS_TEXT: Record<string, string> = { enabled: '启用', disabled: '停用' };
const STATUS_TAG: Record<string, DeviceConfigTagType> = { enabled: 'success', disabled: 'info' };
const DIRECTION_TEXT: Record<string, string> = { in: '入', out: '出' };
const DIRECTION_TAG: Record<string, DeviceConfigTagType> = { in: 'primary', out: 'warning' };
const NAT_TYPE_TEXT: Record<string, string> = {
  'src-nat': '源NAT',
  'dst-nat': '目的NAT',
  bidirectional: '双向',
};
const NAT_TYPE_TAG: Record<string, DeviceConfigTagType> = {
  'src-nat': 'primary',
  'dst-nat': 'warning',
  bidirectional: 'success',
};
const ROUTE_PROTOCOL_TEXT: Record<string, string> = {
  static: '静态',
  ospf: 'OSPF',
  bgp: 'BGP',
  direct: '直连',
};
const ROUTE_PROTOCOL_TAG: Record<string, DeviceConfigTagType> = {
  static: 'primary',
  ospf: 'success',
  bgp: 'warning',
  direct: 'info',
};
const IF_TYPE_TEXT: Record<string, string> = { physical: '物理', logical: '逻辑' };
const IF_TYPE_TAG: Record<string, DeviceConfigTagType> = { physical: 'info', logical: 'primary' };
const OBJ_TYPE_TEXT: Record<string, string> = { net: '网段', ip: 'IP', range: '范围', group: '组' };
const OBJ_TYPE_TAG: Record<string, DeviceConfigTagType> = {
  net: 'primary',
  ip: 'success',
  range: 'warning',
  group: 'info',
};
const TIME_TYPE_TEXT: Record<string, string> = { period: '周期', absolute: '绝对', once: '一次性' };
const TIME_TYPE_TAG: Record<string, DeviceConfigTagType> = {
  period: 'primary',
  absolute: 'warning',
  once: 'info',
};

function asString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  return JSON.stringify(v) ?? '';
}

const tagText = (map: Record<string, string>, key: string) => (row: DeviceConfigRow) =>
  (map[asString(row[key])] ?? asString(row[key])) || '—';
const tagType = (map: Record<string, DeviceConfigTagType>, key: string) => (row: DeviceConfigRow) =>
  map[asString(row[key])] ?? 'info';

/* ==================== 对象类统计过滤标签 ==================== */

const EXPIRY_FILTERS: ObjectStatFilter[] = [
  { key: 'expired', label: '过期对象', type: 'warning' },
  { key: 'unexpired', label: '未过期对象', type: 'success' },
];

const REF_FILTERS: ObjectStatFilter[] = [
  { key: 'empty', label: '空对象', type: 'info' },
  { key: 'unreferenced', label: '未引用对象', type: 'info' },
  { key: 'referenced', label: '已引用对象', type: 'primary' },
];

/* ==================== Tab 定义 ==================== */

interface TabDef {
  key: string;
  label: string;
  visible: DeviceType[];
  columns?: DeviceConfigColumn[];
  objectStatFilters?: ObjectStatFilter[];
  rowsOf?: (deviceId: string) => DeviceConfigRow[];
  deleteCmd?: (row: DeviceConfigRow) => string;
  viewCmd?: (row: DeviceConfigRow) => string;
}

const TAB_DEFS: TabDef[] = [
  {
    key: 'zone',
    label: '区域',
    visible: ['firewall'],
    rowsOf: (id) => mockZoneRows[id] ?? [],
    deleteCmd: (row) => `undo zone "${row.name}"`,
    viewCmd: (row) => `display zone "${row.name}"`,
    columns: [
      { key: 'name', label: '区域名称', minWidth: 140 },
      { key: 'type', label: '类型', width: 90, kind: 'tag', tagTextFn: (r) => String(r.type) },
      { key: 'interfaceName', label: '所属接口', minWidth: 120 },
      { key: 'desc', label: '描述', minWidth: 160 },
      { key: 'policyCount', label: '引用策略数', width: 110 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'interface',
    label: '接口',
    visible: ['firewall', 'router-switch', 'load-balancer'],
    rowsOf: (id) => mockInterfaceRows[id] ?? [],
    deleteCmd: (row) => `undo interface "${row.name}"`,
    viewCmd: (row) => `display interface "${row.name}"`,
    columns: [
      { key: 'name', label: '接口名称', minWidth: 140 },
      {
        key: 'type',
        label: '类型',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(IF_TYPE_TAG, 'type'),
        tagTextFn: tagText(IF_TYPE_TEXT, 'type'),
      },
      { key: 'ipMask', label: 'IP/掩码', minWidth: 140 },
      { key: 'zone', label: '所属区域', minWidth: 100 },
      {
        key: 'status',
        label: '状态',
        width: 90,
        kind: 'status',
        statusColorFn: (r) =>
          r.status === 'up' ? 'var(--el-color-success)' : 'var(--el-color-info)',
      },
      { key: 'speed', label: '速率', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'route',
    label: '路由',
    visible: ['firewall', 'router-switch'],
    rowsOf: (id) => mockRouteRows[id] ?? [],
    deleteCmd: (row) => `undo ip route ${asString(row.dstNetwork)}`,
    viewCmd: (row) => `display ip routing-table ${asString(row.dstNetwork)}`,
    columns: [
      { key: 'name', label: '名称', minWidth: 140 },
      { key: 'dstNetwork', label: '目的网络', minWidth: 160 },
      { key: 'nextHop', label: '下一跳', minWidth: 140 },
      { key: 'outInterface', label: '出接口', minWidth: 120 },
      {
        key: 'protocol',
        label: '协议',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(ROUTE_PROTOCOL_TAG, 'protocol'),
        tagTextFn: tagText(ROUTE_PROTOCOL_TEXT, 'protocol'),
      },
      { key: 'priority', label: '优先级', width: 90 },
      { key: 'metric', label: '度量值', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'vsys',
    label: '虚系统',
    visible: ['firewall'],
    rowsOf: (id) => mockVsysRows[id] ?? [],
    deleteCmd: (row) => `undo vsys "${row.name}"`,
    viewCmd: (row) => `display vsys "${row.name}"`,
    columns: [
      { key: 'name', label: '虚系统名称', minWidth: 140 },
      { key: 'vsysId', label: 'ID', width: 90 },
      { key: 'desc', label: '描述', minWidth: 180 },
      { key: 'interfaceCount', label: '接口数', width: 90 },
      { key: 'policyCount', label: '策略数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'security-policy',
    label: '安全策略',
    visible: ['firewall'],
    rowsOf: (id) => mockSecurityPolicyRows[id] ?? [],
    deleteCmd: (row) => `undo security-policy rule name "${row.name}"`,
    viewCmd: (row) => `display security-policy rule name "${row.name}"`,
    columns: [
      { key: 'name', label: '策略名', minWidth: 200 },
      { key: 'srcZone', label: '源区域', minWidth: 110 },
      { key: 'dstZone', label: '目的区域', minWidth: 110 },
      { key: 'srcAddr', label: '源地址', minWidth: 140 },
      { key: 'dstAddr', label: '目的地址', minWidth: 140 },
      { key: 'service', label: '服务', minWidth: 120 },
      {
        key: 'action',
        label: '动作',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(ACTION_TAG, 'action'),
        tagTextFn: tagText(ACTION_TEXT, 'action'),
      },
      {
        key: 'status',
        label: '状态',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(STATUS_TAG, 'status'),
        tagTextFn: tagText(STATUS_TEXT, 'status'),
      },
      { key: 'priority', label: '优先级', width: 80 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'acl',
    label: 'ACL',
    visible: ['firewall', 'router-switch'],
    rowsOf: (id) => mockAclRows[id] ?? [],
    deleteCmd: (row) => `undo acl "${row.name}"`,
    viewCmd: (row) => `display acl "${row.name}"`,
    columns: [
      { key: 'name', label: '编号/名称', minWidth: 120 },
      {
        key: 'direction',
        label: '方向',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(DIRECTION_TAG, 'direction'),
        tagTextFn: tagText(DIRECTION_TEXT, 'direction'),
      },
      {
        key: 'action',
        label: '动作',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(ACTION_TAG, 'action'),
        tagTextFn: tagText(ACTION_TEXT, 'action'),
      },
      { key: 'srcAddr', label: '源地址', minWidth: 130 },
      { key: 'dstAddr', label: '目的地址', minWidth: 130 },
      { key: 'protocol', label: '协议', width: 90 },
      { key: 'port', label: '端口', width: 90 },
      { key: 'interfaceName', label: '引用接口', minWidth: 120 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'nat',
    label: 'NAT',
    visible: ['firewall', 'router-switch', 'load-balancer'],
    rowsOf: (id) => mockNatRows[id] ?? [],
    deleteCmd: (row) => `undo nat policy "${row.name}"`,
    viewCmd: (row) => `display nat policy "${row.name}"`,
    columns: [
      { key: 'name', label: '名称', minWidth: 160 },
      {
        key: 'type',
        label: '类型',
        width: 110,
        kind: 'tag',
        tagTypeFn: tagType(NAT_TYPE_TAG, 'type'),
        tagTextFn: tagText(NAT_TYPE_TEXT, 'type'),
      },
      { key: 'srcZone', label: '源区域', minWidth: 100 },
      { key: 'dstZone', label: '目的区域', minWidth: 100 },
      { key: 'srcAddr', label: '源地址', minWidth: 130 },
      { key: 'dstAddr', label: '目的地址', minWidth: 130 },
      { key: 'natAddr', label: '转换后地址', minWidth: 130 },
      { key: 'natPort', label: '转换后端口', width: 100 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'policy-route',
    label: '策略路由',
    visible: ['firewall', 'router-switch'],
    rowsOf: (id) => mockPolicyRouteRows[id] ?? [],
    deleteCmd: (row) => `undo policy-based-route "${row.name}"`,
    viewCmd: (row) => `display policy-based-route "${row.name}"`,
    columns: [
      { key: 'name', label: '名称', minWidth: 160 },
      { key: 'srcAddr', label: '源地址', minWidth: 140 },
      { key: 'dstAddr', label: '目的地址', minWidth: 140 },
      { key: 'nextHop', label: '下一跳', minWidth: 130 },
      { key: 'outInterface', label: '出接口', minWidth: 120 },
      { key: 'priority', label: '优先级', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'vs',
    label: 'VS',
    visible: ['load-balancer'],
    rowsOf: (id) => mockVsRows[id] ?? [],
    deleteCmd: (row) => `undo vs "${row.name}"`,
    viewCmd: (row) => `display vs "${row.name}"`,
    columns: [
      { key: 'name', label: 'VS名称', minWidth: 120 },
      { key: 'protocol', label: '协议', width: 90 },
      { key: 'vip', label: '虚拟IP:端口', minWidth: 150 },
      { key: 'algorithm', label: '负载算法', minWidth: 130 },
      { key: 'poolName', label: '关联pool', minWidth: 120 },
      {
        key: 'status',
        label: '状态',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(STATUS_TAG, 'status'),
        tagTextFn: tagText(STATUS_TEXT, 'status'),
      },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'pool',
    label: 'POOL',
    visible: ['load-balancer'],
    rowsOf: (id) => mockPoolRows[id] ?? [],
    deleteCmd: (row) =>
      `undo pool "${row.name}" member ${asString(row.memberIp)}:${asString(row.memberPort)}`,
    viewCmd: (row) => `display pool "${row.name}"`,
    columns: [
      { key: 'name', label: 'pool名称', minWidth: 120 },
      { key: 'memberIp', label: '成员IP', minWidth: 120 },
      { key: 'memberPort', label: '成员端口', width: 100 },
      { key: 'weight', label: '权重', width: 80 },
      { key: 'healthCheck', label: '健康检查', minWidth: 160 },
      {
        key: 'status',
        label: '状态',
        width: 90,
        kind: 'status',
        statusColorFn: (r) =>
          r.status === 'up' ? 'var(--el-color-success)' : 'var(--el-color-info)',
      },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'member',
    label: 'MEMBER',
    visible: ['load-balancer'],
    rowsOf: (id) => mockMemberRows[id] ?? [],
    deleteCmd: (row) =>
      `undo pool "${asString(row.poolName)}" member ${asString(row.ip)}:${asString(row.port)}`,
    viewCmd: (row) => `display pool "${asString(row.poolName)}" member`,
    columns: [
      { key: 'name', label: '成员名称', minWidth: 140 },
      { key: 'poolName', label: '所属POOL', minWidth: 120 },
      { key: 'ip', label: '成员IP', minWidth: 120 },
      { key: 'port', label: '成员端口', width: 100 },
      { key: 'weight', label: '权重', width: 80 },
      {
        key: 'status',
        label: '状态',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(STATUS_TAG, 'status'),
        tagTextFn: tagText(STATUS_TEXT, 'status'),
      },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'network-config',
    label: '网络配置',
    visible: ['firewall', 'router-switch', 'load-balancer'],
    rowsOf: (id) => mockNetworkConfigRows[id] ?? [],
    deleteCmd: (row) => `undo network-config "${row.name}"`,
    viewCmd: (row) => `display current-configuration | include ${asString(row.name)}`,
    columns: [
      { key: 'name', label: '配置项', minWidth: 140 },
      { key: 'value', label: '配置值', minWidth: 180 },
      { key: 'desc', label: '描述', minWidth: 160 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'address-object',
    label: '地址对象',
    visible: ['firewall', 'router-switch', 'load-balancer'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockAddressObjectRows[id] ?? [],
    deleteCmd: (row) => `undo ip address-set "${row.name}"`,
    viewCmd: (row) => `display ip address-set "${row.name}"`,
    columns: [
      { key: 'name', label: '对象名称', minWidth: 140 },
      {
        key: 'type',
        label: '类型',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(OBJ_TYPE_TAG, 'type'),
        tagTextFn: tagText(OBJ_TYPE_TEXT, 'type'),
      },
      { key: 'content', label: '地址内容', minWidth: 180 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'createdAt', label: '创建时间', minWidth: 160 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'address-group',
    label: '地址对象组',
    visible: ['firewall', 'router-switch'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockAddressGroupRows[id] ?? [],
    deleteCmd: (row) => `undo ip address-set group "${row.name}"`,
    viewCmd: (row) => `display ip address-set group "${row.name}"`,
    columns: [
      { key: 'name', label: '组名称', minWidth: 140 },
      { key: 'members', label: '包含成员', minWidth: 200 },
      { key: 'memberCount', label: '成员数', width: 90 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'nat-address-object',
    label: 'NAT地址对象',
    visible: ['firewall', 'router-switch'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockNatAddressObjectRows[id] ?? [],
    deleteCmd: (row) => `undo nat address "${row.name}"`,
    viewCmd: (row) => `display nat address "${row.name}"`,
    columns: [
      { key: 'name', label: '对象名称', minWidth: 140 },
      {
        key: 'type',
        label: '类型',
        width: 90,
        kind: 'tag',
        tagTypeFn: tagType(OBJ_TYPE_TAG, 'type'),
        tagTextFn: tagText(OBJ_TYPE_TEXT, 'type'),
      },
      { key: 'content', label: '地址内容', minWidth: 180 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'service-object',
    label: '服务对象',
    visible: ['firewall', 'router-switch', 'load-balancer'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockServiceObjectRows[id] ?? [],
    deleteCmd: (row) => `undo ip service-set "${row.name}"`,
    viewCmd: (row) => `display ip service-set "${row.name}"`,
    columns: [
      { key: 'name', label: '对象名称', minWidth: 140 },
      { key: 'protocol', label: '协议', width: 90 },
      { key: 'port', label: '端口', minWidth: 120 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'createdAt', label: '创建时间', minWidth: 160 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'service-group',
    label: '服务对象组',
    visible: ['firewall', 'router-switch'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockServiceGroupRows[id] ?? [],
    deleteCmd: (row) => `undo ip service-set group "${row.name}"`,
    viewCmd: (row) => `display ip service-set group "${row.name}"`,
    columns: [
      { key: 'name', label: '组名称', minWidth: 140 },
      { key: 'members', label: '包含成员', minWidth: 200 },
      { key: 'memberCount', label: '成员数', width: 90 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'app-object',
    label: '应用对象',
    visible: ['firewall'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockAppObjectRows[id] ?? [],
    deleteCmd: (row) => `undo application-set "${row.name}"`,
    viewCmd: (row) => `display application-set "${row.name}"`,
    columns: [
      { key: 'name', label: '对象名称', minWidth: 140 },
      { key: 'category', label: '应用类别', minWidth: 120 },
      { key: 'protocol', label: '协议', width: 90 },
      { key: 'port', label: '端口', minWidth: 120 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'app-group',
    label: '应用对象组',
    visible: ['firewall'],
    objectStatFilters: REF_FILTERS,
    rowsOf: (id) => mockAppGroupRows[id] ?? [],
    deleteCmd: (row) => `undo application-set group "${row.name}"`,
    viewCmd: (row) => `display application-set group "${row.name}"`,
    columns: [
      { key: 'name', label: '组名称', minWidth: 140 },
      { key: 'members', label: '包含成员', minWidth: 200 },
      { key: 'memberCount', label: '成员数', width: 90 },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'time-object',
    label: '时间对象',
    visible: ['firewall'],
    objectStatFilters: [...EXPIRY_FILTERS, ...REF_FILTERS],
    rowsOf: (id) => mockTimeObjectRows[id] ?? [],
    deleteCmd: (row) => `undo time-range "${row.name}"`,
    viewCmd: (row) => `display time-range "${row.name}"`,
    columns: [
      { key: 'name', label: '对象名称', minWidth: 140 },
      {
        key: 'type',
        label: '类型',
        width: 100,
        kind: 'tag',
        tagTypeFn: tagType(TIME_TYPE_TAG, 'type'),
        tagTextFn: tagText(TIME_TYPE_TEXT, 'type'),
      },
      { key: 'startAt', label: '开始时间', minWidth: 130 },
      { key: 'endAt', label: '结束时间', minWidth: 130 },
      {
        key: 'expired',
        label: '状态',
        width: 100,
        kind: 'tag',
        tagTypeFn: (r) => (r.expired === true ? 'warning' : 'success'),
        tagTextFn: (r) => (r.expired === true ? '已过期' : '未过期'),
      },
      { key: 'refCount', label: '引用次数', width: 90 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
  {
    key: 'vlan',
    label: 'VLAN',
    visible: ['firewall', 'router-switch'],
    rowsOf: (id) => mockVlanRows[id] ?? [],
    deleteCmd: (row) => `undo vlan ${asString(row.vlanId)}`,
    viewCmd: (row) => `display vlan ${asString(row.vlanId)}`,
    columns: [
      { key: 'vlanId', label: 'VLAN ID', width: 90 },
      { key: 'name', label: '名称', minWidth: 120 },
      { key: 'interface', label: '接口', minWidth: 140 },
      { key: 'ipMask', label: 'IP/掩码', minWidth: 140 },
      { key: 'desc', label: '描述', minWidth: 160 },
      { key: 'updatedAt', label: '更新时间', minWidth: 160 },
    ],
  },
];

const visibleTabs = computed<TabDef[]>(() => {
  const type = currentDevice.value?.deviceType;
  if (!type) return [];
  return TAB_DEFS.filter((tab) => tab.visible.includes(type));
});

const activeTab = ref('');

watch(
  () => currentDevice.value?.id,
  () => {
    const target =
      pendingTab.value && visibleTabs.value.some((t) => t.key === pendingTab.value)
        ? pendingTab.value
        : (visibleTabs.value[0]?.key ?? '');
    pendingTab.value = '';
    activeTab.value = target;
  },
);

watch(visibleTabs, (tabs) => {
  if (!tabs.some((t) => t.key === activeTab.value)) {
    activeTab.value = tabs[0]?.key ?? '';
  }
});

const activeTabDef = computed(() => visibleTabs.value.find((t) => t.key === activeTab.value));

/* ==================== 摘要卡展示 ==================== */

const visibleParseItems = computed(() =>
  (summary.value?.parseItems ?? []).filter((i) => Number(i.value) > 0),
);

const parseItemsText = computed(() =>
  visibleParseItems.value.map((i) => `${i.key}${i.value}`).join('｜'),
);

const parseItemsFullText = computed(() =>
  visibleParseItems.value.map((i) => `${i.key}${i.value}`).join('\n'),
);

const parseTimeTooltip = computed(() =>
  summary.value ? `解析：${summary.value.parseTime}\n保存：${summary.value.saveTime}` : '',
);

/* ==================== 导出 / 删除 / 查看命令 ==================== */

function onExport(cmd: 'selected' | 'all' | 'page') {
  if (cmd === 'selected') {
    ElMessage.success('已提交选中导出');
  } else if (cmd === 'page') {
    ElMessage.success('已提交当前页导出');
  } else {
    ElMessage.success('已提交全部导出');
  }
}

const deleteDialogVisible = ref(false);
const deleteCommandText = ref('');
const deleteTargetRows = ref<DeviceConfigRow[]>([]);

function onDeleteRows(rows: DeviceConfigRow[]) {
  if (!rows.length) {
    ElMessage.warning('请先勾选要删除的记录');
    return;
  }
  const def = activeTabDef.value;
  if (!def?.deleteCmd) return;
  deleteTargetRows.value = rows;
  deleteCommandText.value = rows.map((r) => def.deleteCmd!(r)).join('\n');
  deleteDialogVisible.value = true;
}

function submitDirectIssue() {
  deleteDialogVisible.value = false;
  ElMessageBox.confirm(
    `确认向设备「${currentDevice.value?.name ?? ''}」直接下发删除命令？`,
    '直接下发',
    { confirmButtonText: '直接下发', cancelButtonText: '取消', type: 'warning' },
  )
    .then(() => {
      ElMessage.success('删除命令已下发');
    })
    .catch(() => {});
}

const viewDialogVisible = ref(false);
const viewCommandText = ref('');

function onViewCommand(row: DeviceConfigRow) {
  const def = activeTabDef.value;
  if (!def?.viewCmd) return;
  viewCommandText.value = def.viewCmd(row);
  viewDialogVisible.value = true;
}

async function copyViewCommand() {
  try {
    await navigator.clipboard.writeText(viewCommandText.value);
    ElMessage.success('命令已复制');
  } catch {
    ElMessage.warning('复制失败，请手动复制');
  }
}

/* ==================== 页面说明 / 刷新 ==================== */

const pageDocTopActions = [
  {
    key: 'device-config-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/device-config-prd.md',
    subDialogTitle: 'PRD查看',
  },
  {
    key: 'device-config-dev-tasks',
    label: '研发任务清单',
    docUrl: '/docs/pages/device-config-dev-tasks.md',
    subDialogTitle: '研发任务清单',
  },
];

function handleRefresh() {
  ElMessage.success('刷新成功');
}
</script>

<template>
  <section class="device-config-page">
    <PageHeader title="设备配置" subtitle="设备配置查看与解析结果管理" variant="simple">
      <template #actions>
        <div class="device-config-page__header-actions">
          <DeviceManagementHeaderActions />
          <ElButton size="small" :icon="Refresh" @click="handleRefresh">刷新</ElButton>
          <PageDocDialog
            doc-url="/docs/pages/device-config.md"
            business-short-name="设备配置"
            tooltip-text="页面说明"
            aria-label="页面说明"
            :trigger-icon="InfoFilled"
            :top-actions="pageDocTopActions"
          />
        </div>
      </template>
    </PageHeader>

    <PageContent class="device-config-page__content">
      <DeviceTreeLayoutShell
        class="device-config-page__layout-root"
        storage-key="device-config.tree-shell"
        :tree-width="260"
      >
        <template #tree>
          <DeviceTreeSingle
            v-model:selected-id="selectedDeviceId"
            :groups="groups"
            :ungrouped-devices="mockDeviceConfigUngrouped"
            title="设备"
            :clearable="false"
          />
        </template>

        <div class="device-config-page__main">
          <template v-if="currentDevice">
            <!-- 顶部设备配置摘要 -->
            <div class="dc-summary">
              <div class="dc-summary__head">
                <img
                  v-if="currentDevice.deviceType === 'firewall'"
                  :src="firewallIconUrl"
                  alt="防火墙"
                  class="dc-summary__logo"
                />
                <ElIcon v-else class="dc-summary__logo-icon" :size="28">
                  <component :is="getTypeIcon(currentDevice.deviceType)" />
                </ElIcon>
                <div class="dc-summary__title-group">
                  <div class="dc-summary__name-row">
                    <span class="dc-summary__name">{{ currentDevice.name }}</span>
                    <ElTag size="small" effect="light" type="info">{{ currentDevice.ip }}</ElTag>
                    <ElTag
                      size="small"
                      effect="light"
                      :type="deviceTypeTagMap[currentDevice.deviceType]"
                    >
                      {{ deviceTypeLabelMap[currentDevice.deviceType] }}
                    </ElTag>
                  </div>
                  <div class="dc-summary__meta">
                    <span>设备组：{{ currentDevice.groupName }}</span>
                    <span>最近采集时间：{{ summary?.lastCollectTime || '—' }}</span>
                    <span>最近解析时间：{{ summary?.lastParseTime || '—' }}</span>
                  </div>
                </div>
              </div>

              <div class="dc-summary__divider" />

              <div v-if="summary" class="dc-summary__parse">
                <template v-if="summary.parseSuccess">
                  <div class="dc-summary__parse-title">
                    <ElTooltip :content="parseTimeTooltip" placement="top">
                      <span class="dc-summary__parse-title-label">
                        <ElIcon class="dc-summary__parse-clock"><Clock /></ElIcon>
                        <span>最后解析结果</span>
                      </span>
                    </ElTooltip>
                    <ElTag size="small" effect="light" type="info">{{ summary.configSize }}</ElTag>
                    <ElTag size="small" effect="light" type="info">{{ summary.configLines }}</ElTag>
                  </div>
                  <div class="dc-summary__parse-row">
                    <ElTooltip :content="parseItemsFullText" placement="top">
                      <span class="dc-summary__parse-items">{{ parseItemsText }}</span>
                    </ElTooltip>
                  </div>
                </template>
                <div v-else class="dc-summary__parse-fail">解析失败：{{ summary.failReason }}</div>
              </div>
            </div>

            <!-- 配置 Tab 区 -->
            <ElTabs v-if="visibleTabs.length" v-model="activeTab" class="dc-tabs">
              <ElTabPane
                v-for="tab in visibleTabs"
                :key="tab.key"
                :name="tab.key"
                :label="tab.label"
              >
                <DeviceConfigTable
                  :columns="tab.columns!"
                  :rows="tab.rowsOf!(currentDevice.id)"
                  :object-stat-filters="tab.objectStatFilters"
                  @export="onExport"
                  @delete="onDeleteRows"
                  @view-command="onViewCommand"
                />
              </ElTabPane>
            </ElTabs>
            <div v-else class="dc-empty">该设备类型暂不支持配置 Tab</div>
          </template>

          <div v-else class="dc-empty">请选择左侧设备查看配置</div>
        </div>
      </DeviceTreeLayoutShell>
    </PageContent>

    <!-- 删除命令下发 -->
    <ElDialog v-model="deleteDialogVisible" title="删除命令" width="640px">
      <div class="dc-command">
        <div class="dc-command__tip">已为所选记录生成删除命令，请确认后下发。</div>
        <pre class="dc-command__pre">{{ deleteCommandText }}</pre>
      </div>
      <template #footer>
        <ElButton @click="deleteDialogVisible = false">取消</ElButton>
        <ElTooltip content="工单下发暂不支持" placement="top">
          <span>
            <ElButton type="primary" plain disabled>工单下发</ElButton>
          </span>
        </ElTooltip>
        <ElButton type="danger" @click="submitDirectIssue">直接下发</ElButton>
      </template>
    </ElDialog>

    <!-- 查看命令 -->
    <ElDialog v-model="viewDialogVisible" title="查看命令" width="640px">
      <div class="dc-command">
        <pre class="dc-command__pre">{{ viewCommandText }}</pre>
      </div>
      <template #footer>
        <ElButton @click="viewDialogVisible = false">关闭</ElButton>
        <ElButton type="primary" @click="copyViewCommand">复制命令</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.device-config-page {
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.device-config-page__content {
  flex: 1;
  min-height: 0;
}

.device-config-page__layout-root {
  height: 100%;
  min-height: 0;
}

.device-config-page__main {
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 14px;
  background: var(--color-surface);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.device-config-page__header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

/* ===== 摘要卡 ===== */
.dc-summary {
  flex-shrink: 0;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  margin-bottom: 12px;
}

.dc-summary__head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.dc-summary__logo {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
}

.dc-summary__logo-icon {
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.dc-summary__title-group {
  min-width: 0;
  flex: 1;
}

.dc-summary__name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dc-summary__name {
  font-size: 16px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.dc-summary__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dc-summary__divider {
  height: 1px;
  background: var(--el-border-color-lighter);
  margin: 12px 0;
}

.dc-summary__parse {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dc-summary__parse-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.dc-summary__parse-clock {
  color: var(--el-text-color-secondary);
}

.dc-summary__parse-title-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dc-summary__parse-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.dc-summary__parse-items {
  display: inline-block;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dc-summary__parse-fail {
  font-size: 13px;
  color: var(--el-color-danger);
}

/* ===== Tab 区 ===== */
.dc-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.dc-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
  flex-shrink: 0;
}

.dc-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.dc-tabs :deep(.el-tab-pane) {
  height: 100%;
}

.dc-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-placeholder);
  font-size: 14px;
}

/* ===== 命令弹窗 ===== */
.dc-command {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dc-command__tip {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.dc-command__pre {
  margin: 0;
  padding: 12px 14px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--el-text-color-primary);
  max-height: 320px;
  overflow: auto;
}
</style>
