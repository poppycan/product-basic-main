<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  ArrowDown,
  InfoFilled,
  Plus,
  RefreshRight,
} from '@element-plus/icons-vue';
import { useRouter } from 'vue-router';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import PolicyChangeHeaderActions from '@/components/PolicyChangeHeaderActions.vue';
import PolicyChangeHeaderBreadcrumb from '@/components/PolicyChangeHeaderBreadcrumb.vue';
import PolicyChangeNetworkTopologyPrototypeDoc from '@/components/PolicyChangeNetworkTopologyPrototypeDoc.vue';
import { useScopedContextMenu } from '@/composables/useScopedContextMenu';
import firewallIconUrl from '@/assets/icons/防火墙@2x.png';
import routerIconUrl from '@/assets/icons/路由器.png';
import loadBalancerIconUrl from '@/assets/icons/负载均衡.png';

type DeviceKind = 'firewall' | 'router' | 'load-balancer';
type AssetDialogType = DeviceKind | 'security-zone';
type UpdateFrequency = 'hourly' | 'daily' | 'none';
type LineStyle = 'straight' | 'polyline' | 'curve';
type ContextMenuKind = 'group' | 'device' | 'zone' | 'line' | null;
type DragKind = 'device' | 'zone-move' | 'security-zone-node' | null;
type DeviceAnchor = 'top' | 'right' | 'bottom' | 'left';
type ZoneSource = 'interface' | 'route' | 'custom';
type AssetType = 'subnet' | 'security-zone';

interface DeviceRoute {
  interfaceName: string;
  interfaceSegment: string;
  interfaceIp: string;
  nextHop: string;
}

interface CatalogDevice {
  id: string;
  name: string;
  kind: DeviceKind;
  ip: string;
  address: string;
  remark: string;
  routes: DeviceRoute[];
}

interface CatalogZone {
  id: string;
  name: string;
  address: string;
  remark: string;
  linkedDeviceIds: string[];
  boundaryDeviceIds: string[];
  source: ZoneSource;
  assetType: AssetType;
}

interface TopologyDevice extends CatalogDevice {
  x: number;
  y: number;
}

interface TopologyZone {
  id: string;
  name: string;
  address: string;
  remark: string;
  x: number;
  y: number;
  width: number;
  height: number;
  linkedDeviceIds: string[];
  source: 'catalog' | 'custom';
  readonly: boolean;
  zIndex: number;
}

interface ManualConnection {
  id: string;
  sourceId: string;
  targetId: string;
  style: LineStyle;
  sourceAnchor?: DeviceAnchor;
  targetAnchor?: DeviceAnchor;
}

interface AutoConnection {
  id: string;
  sourceId: string;
  targetId: string;
  direct: boolean;
  sourceInterfaceName: string;
  targetInterfaceName: string;
  subnetNodeId: string;
  subnetAddress: string;
  subnetName: string;
  subnetSource: ZoneSource;
  subnetBoundaryDeviceIds: string[];
  nodeX: number;
  nodeY: number;
}

interface TopologyGroup {
  id: string;
  name: string;
  remark: string;
  isDefault: boolean;
  devices: TopologyDevice[];
  zones: TopologyZone[];
  manualConnections: ManualConnection[];
  updateFrequency: UpdateFrequency;
  updatedAt: string;
}

const STORAGE_KEY = 'policyChangeNetworkTopology.state';

const DEVICE_CATALOG: CatalogDevice[] = [
  {
    id: 'fw-core-1',
    name: 'FW-Core-01',
    kind: 'firewall',
    ip: '192.168.15.10',
    address: '核心防火墙 A',
    remark: '负责核心业务区南北向流量',
    routes: [
      { interfaceName: 'GE0/0/1', interfaceSegment: '192.168.15.0/24', interfaceIp: '192.168.15.10', nextHop: '172.16.10.1' },
      { interfaceName: 'GE0/0/2', interfaceSegment: '172.16.10.0/24', interfaceIp: '172.16.10.254', nextHop: '192.168.20.8' },
      { interfaceName: 'GE0/0/3', interfaceSegment: '172.16.11.0/24', interfaceIp: '172.16.11.254', nextHop: '172.16.10.1' },
    ],
  },
  {
    id: 'fw-edge-1',
    name: 'FW-Edge-01',
    kind: 'firewall',
    ip: '10.10.10.2',
    address: '边界防火墙',
    remark: '连接互联网出口',
    routes: [
      { interfaceName: 'GE0/1/1', interfaceSegment: '10.10.10.0/24', interfaceIp: '10.10.10.2', nextHop: '172.16.21.1' },
      { interfaceName: 'GE0/1/2', interfaceSegment: '172.16.21.0/24', interfaceIp: '172.16.21.254', nextHop: '192.168.30.2' },
      { interfaceName: 'GE0/1/3', interfaceSegment: '10.10.11.0/24', interfaceIp: '10.10.11.254', nextHop: '192.168.30.9' },
    ],
  },
  {
    id: 'rt-core-1',
    name: 'RT-Core-01',
    kind: 'router',
    ip: '172.16.10.1',
    address: '核心路由器',
    remark: '聚合多个业务网段',
    routes: [
      { interfaceName: 'Eth1/0/1', interfaceSegment: '172.16.10.0/24', interfaceIp: '172.16.10.1', nextHop: '192.168.15.10' },
      { interfaceName: 'Eth1/0/2', interfaceSegment: '192.168.20.0/24', interfaceIp: '192.168.20.1', nextHop: '192.168.20.8' },
      { interfaceName: 'Eth1/0/3', interfaceSegment: '172.16.20.0/24', interfaceIp: '172.16.20.1', nextHop: '10.10.10.2' },
    ],
  },
  {
    id: 'rt-branch-1',
    name: 'RT-Branch-01',
    kind: 'router',
    ip: '172.16.20.2',
    address: '分支路由器',
    remark: '连接办公区',
    routes: [
      { interfaceName: 'Eth2/0/1', interfaceSegment: '172.16.21.0/24', interfaceIp: '172.16.21.2', nextHop: '10.10.10.2' },
      { interfaceName: 'Eth2/0/2', interfaceSegment: '192.168.30.0/24', interfaceIp: '192.168.30.2', nextHop: '192.168.30.9' },
      { interfaceName: 'Eth2/0/3', interfaceSegment: '172.16.22.0/24', interfaceIp: '172.16.22.2', nextHop: '10.10.10.2' },
    ],
  },
  {
    id: 'lb-app-1',
    name: 'LB-App-01',
    kind: 'load-balancer',
    ip: '192.168.20.8',
    address: '应用负载均衡',
    remark: '核心业务流量分发',
    routes: [
      { interfaceName: 'LB-VLAN10', interfaceSegment: '192.168.20.0/24', interfaceIp: '192.168.20.8', nextHop: '172.16.10.1' },
      { interfaceName: 'LB-VLAN20', interfaceSegment: '192.168.15.0/24', interfaceIp: '192.168.15.8', nextHop: '192.168.15.10' },
      { interfaceName: 'LB-VLAN30', interfaceSegment: '172.16.12.0/24', interfaceIp: '172.16.12.8', nextHop: '172.16.10.1' },
    ],
  },
  {
    id: 'lb-web-1',
    name: 'LB-Web-01',
    kind: 'load-balancer',
    ip: '192.168.30.9',
    address: '门户负载均衡',
    remark: '门户系统集群入口',
    routes: [
      { interfaceName: 'LB-DMZ-1', interfaceSegment: '192.168.30.0/24', interfaceIp: '192.168.30.9', nextHop: '172.16.21.2' },
      { interfaceName: 'LB-DMZ-2', interfaceSegment: '10.10.10.0/24', interfaceIp: '10.10.10.9', nextHop: '10.10.10.2' },
      { interfaceName: 'LB-DMZ-3', interfaceSegment: '192.168.32.0/24', interfaceIp: '192.168.32.9', nextHop: '10.10.10.2' },
    ],
  },
];

const SECURITY_ZONE_CATALOG: CatalogZone[] = [
  {
    id: 'zone-core-biz',
    name: '核心业务区',
    address: '192.168.15.0/24',
    remark: 'ERP 与数据库所在区域',
    linkedDeviceIds: ['fw-core-1', 'lb-app-1'],
    boundaryDeviceIds: ['fw-core-1'],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-core-db',
    name: '数据库域',
    address: '192.168.16.0/24',
    remark: '核心数据库访问域',
    linkedDeviceIds: ['fw-core-1'],
    boundaryDeviceIds: [],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-core-route',
    name: '路由汇聚域',
    address: '172.16.10.0/24',
    remark: '核心路由汇聚网段',
    linkedDeviceIds: ['fw-core-1', 'rt-core-1', 'lb-app-1'],
    boundaryDeviceIds: [],
    source: 'route',
    assetType: 'subnet',
  },
  {
    id: 'zone-core-access',
    name: '核心访问域',
    address: '172.16.11.0/24',
    remark: '防火墙与路由器共用访问域',
    linkedDeviceIds: ['fw-core-1', 'rt-core-1'],
    boundaryDeviceIds: [],
    source: 'custom',
    assetType: 'security-zone',
  },
  {
    id: 'zone-core-service',
    name: '服务承载子网',
    address: '192.168.20.0/24',
    remark: '核心应用服务域',
    linkedDeviceIds: ['rt-core-1', 'lb-app-1'],
    boundaryDeviceIds: [],
    source: 'route',
    assetType: 'subnet',
  },
  {
    id: 'zone-core-shared',
    name: '核心共享域',
    address: '172.16.12.0/24',
    remark: '核心三设备共享域',
    linkedDeviceIds: ['fw-core-1', 'rt-core-1', 'lb-app-1'],
    boundaryDeviceIds: [],
    source: 'custom',
    assetType: 'security-zone',
  },
  {
    id: 'zone-core-backup',
    name: '核心备份域',
    address: '192.168.18.0/24',
    remark: '核心业务备份链路',
    linkedDeviceIds: ['fw-core-1', 'lb-app-1'],
    boundaryDeviceIds: [],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-core-mgmt',
    name: '核心管理域',
    address: '172.16.13.0/24',
    remark: '核心设备管理平面',
    linkedDeviceIds: ['fw-core-1', 'rt-core-1'],
    boundaryDeviceIds: [],
    source: 'custom',
    assetType: 'security-zone',
  },
  {
    id: 'zone-core-app',
    name: '应用前置域',
    address: '192.168.21.0/24',
    remark: '负载均衡前置服务域',
    linkedDeviceIds: ['lb-app-1'],
    boundaryDeviceIds: [],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-office',
    name: '办公出口子网',
    address: '192.168.30.0/24',
    remark: '终端办公访问区域',
    linkedDeviceIds: ['rt-branch-1', 'lb-web-1'],
    boundaryDeviceIds: [],
    source: 'route',
    assetType: 'subnet',
  },
  {
    id: 'zone-office-terminal',
    name: '办公终端域',
    address: '192.168.31.0/24',
    remark: '单设备终端接入域',
    linkedDeviceIds: ['rt-branch-1'],
    boundaryDeviceIds: [],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-edge-extranet',
    name: '外联接入域',
    address: '10.10.10.0/24',
    remark: '出口外联网段',
    linkedDeviceIds: ['fw-edge-1', 'rt-branch-1'],
    boundaryDeviceIds: ['fw-edge-1'],
    source: 'route',
    assetType: 'subnet',
  },
  {
    id: 'zone-office-egress',
    name: '办公出口子网',
    address: '172.16.21.0/24',
    remark: '边界与办公路由共享域',
    linkedDeviceIds: ['fw-edge-1', 'rt-branch-1', 'lb-web-1'],
    boundaryDeviceIds: ['fw-edge-1'],
    source: 'custom',
    assetType: 'subnet',
  },
  {
    id: 'zone-office-public',
    name: '门户发布域',
    address: '192.168.32.0/24',
    remark: '边界和门户负载共用域',
    linkedDeviceIds: ['fw-edge-1', 'lb-web-1'],
    boundaryDeviceIds: ['fw-edge-1'],
    source: 'route',
    assetType: 'security-zone',
  },
  {
    id: 'zone-office-collab',
    name: '协作接入域',
    address: '192.168.33.0/24',
    remark: '办公协作访问域',
    linkedDeviceIds: ['rt-branch-1', 'lb-web-1'],
    boundaryDeviceIds: [],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-office-shared',
    name: '办公共享域',
    address: '172.16.22.0/24',
    remark: '办公出口三设备共享域',
    linkedDeviceIds: ['fw-edge-1', 'rt-branch-1', 'lb-web-1'],
    boundaryDeviceIds: [],
    source: 'custom',
    assetType: 'security-zone',
  },
  {
    id: 'zone-web-dmz',
    name: '门户DMZ域',
    address: '192.168.34.0/24',
    remark: '门户发布单设备域',
    linkedDeviceIds: ['lb-web-1'],
    boundaryDeviceIds: [],
    source: 'interface',
    assetType: 'security-zone',
  },
  {
    id: 'zone-edge-security',
    name: '边界安全域',
    address: '10.10.11.0/24',
    remark: '边界与门户联合安全域',
    linkedDeviceIds: ['fw-edge-1', 'lb-web-1'],
    boundaryDeviceIds: ['fw-edge-1'],
    source: 'custom',
    assetType: 'security-zone',
  },
];

const UPDATE_FREQUENCY_OPTIONS: Array<{ label: string; value: UpdateFrequency }> = [
  { label: '每小时', value: 'hourly' },
  { label: '每天', value: 'daily' },
  { label: '不更新', value: 'none' },
];

const LINE_STYLE_OPTIONS: Array<{ label: string; value: LineStyle }> = [
  { label: '直线', value: 'straight' },
  { label: '折线', value: 'polyline' },
  { label: '曲线', value: 'curve' },
];

const DEVICE_ICON_URL: Record<DeviceKind, string> = {
  firewall: firewallIconUrl,
  router: routerIconUrl,
  'load-balancer': loadBalancerIconUrl,
};

const DEVICE_ANCHORS: Array<{ key: DeviceAnchor; className: string }> = [
  { key: 'top', className: 'is-top' },
  { key: 'right', className: 'is-right' },
  { key: 'bottom', className: 'is-bottom' },
  { key: 'left', className: 'is-left' },
];

const DEFAULT_CANVAS_WIDTH_PX = 1200;
const DEFAULT_CANVAS_HEIGHT_PX = 720;
const DEVICE_NODE_WIDTH_PX = 118;
const DEVICE_NODE_HEIGHT_PX = 126;
const ZONE_DEVICE_PADDING_PX = 30;
const ZONE_DEVICE_GAP_PX = 20;

const router = useRouter();
const pageRootRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLElement | null>(null);

function nowLabel() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function getCatalogDevice(id: string) {
  const device = DEVICE_CATALOG.find((item) => item.id === id);
  if (!device) throw new Error(`Missing catalog device: ${id}`);
  return device;
}

function getCatalogZone(id: string) {
  const zone = SECURITY_ZONE_CATALOG.find((item) => item.id === id);
  if (!zone) throw new Error(`Missing catalog zone: ${id}`);
  return zone;
}

function buildDeviceFromCatalog(item: CatalogDevice, order: number): TopologyDevice {
  const column = order % 3;
  const row = Math.floor(order / 3);
  return {
    ...item,
    x: 20 + column * 24,
    y: 24 + row * 22,
  };
}

function buildZoneFromCatalog(item: CatalogZone, order: number, linkedDeviceIds: string[] = item.linkedDeviceIds): TopologyZone {
  return {
    id: `${item.id}-${order}`,
    name: item.name,
    address: item.address,
    remark: item.remark,
    x: 10 + order * 8,
    y: 10 + order * 6,
    width: 32,
    height: 26,
    linkedDeviceIds: [...linkedDeviceIds],
    source: 'catalog',
    readonly: false,
    zIndex: 1 + order,
  };
}

function createDefaultGroups(): TopologyGroup[] {
  return [
    {
      id: 'group-core',
      name: '核心链路拓扑',
      remark: '核心业务系统当前网络拓扑',
      isDefault: true,
      devices: [
        buildDeviceFromCatalog(getCatalogDevice('fw-core-1'), 0),
        buildDeviceFromCatalog(getCatalogDevice('rt-core-1'), 1),
        buildDeviceFromCatalog(getCatalogDevice('lb-app-1'), 2),
      ],
      zones: [buildZoneFromCatalog(getCatalogZone('zone-core-biz'), 0)],
      manualConnections: [
        { id: 'manual-core-1', sourceId: 'fw-core-1', targetId: 'lb-app-1', style: 'curve' },
      ],
      updateFrequency: 'hourly',
      updatedAt: nowLabel(),
    },
    {
      id: 'group-office',
      name: '办公出口拓扑',
      remark: '办公终端与出口区链路',
      isDefault: false,
      devices: [
        buildDeviceFromCatalog(getCatalogDevice('fw-edge-1'), 0),
        buildDeviceFromCatalog(getCatalogDevice('rt-branch-1'), 1),
        buildDeviceFromCatalog(getCatalogDevice('lb-web-1'), 2),
      ],
      zones: [buildZoneFromCatalog(getCatalogZone('zone-office'), 0)],
      manualConnections: [],
      updateFrequency: 'daily',
      updatedAt: nowLabel(),
    },
  ];
}

function getCanvasMetrics() {
  const rect = canvasRef.value?.getBoundingClientRect();
  return {
    width: rect?.width || DEFAULT_CANVAS_WIDTH_PX,
    height: rect?.height || DEFAULT_CANVAS_HEIGHT_PX,
  };
}

function pxToCanvasPercentX(value: number) {
  return (value / getCanvasMetrics().width) * 100;
}

function pxToCanvasPercentY(value: number) {
  return (value / getCanvasMetrics().height) * 100;
}

function getZoneGrid(deviceCount: number) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(deviceCount)));
  return {
    columns,
    rows: Math.max(1, Math.ceil(deviceCount / columns)),
  };
}

function normalizeGroups(groups: TopologyGroup[]) {
  if (!groups.length) return groups;
  let defaultAssigned = false;
  return groups.map((group, index) => {
    const shouldBeDefault = Boolean(group.isDefault) && !defaultAssigned;
    if (shouldBeDefault) defaultAssigned = true;
    return {
      ...group,
      isDefault: shouldBeDefault || (!defaultAssigned && index === 0),
    };
  }).map((group, index, list) => {
    if (list.some((item) => item.isDefault)) return group;
    return { ...group, isDefault: index === 0 };
  });
}

function normalizeZones(groups: TopologyGroup[]) {
  return groups.map((group) => ({
    ...group,
    zones: group.zones.map((zone, index) => ({
      ...zone,
      readonly: false,
      zIndex: typeof zone.zIndex === 'number' ? zone.zIndex : index + 1,
      linkedDeviceIds: Array.isArray(zone.linkedDeviceIds) ? zone.linkedDeviceIds : [],
    })),
  }));
}

function normalizeDeviceRoutes(device: TopologyDevice) {
  const catalog = DEVICE_CATALOG.find((item) => item.id === device.id);
  if (Array.isArray(device.routes) && device.routes.every((route) => route?.interfaceName && route?.interfaceSegment && route?.interfaceIp && route?.nextHop)) {
    return device.routes;
  }
  if (catalog) return catalog.routes;
  return [] as DeviceRoute[];
}

function normalizeDevices(groups: TopologyGroup[]) {
  return groups.map((group) => ({
    ...group,
    devices: group.devices.map((device) => ({
      ...device,
      routes: normalizeDeviceRoutes(device),
    })),
  }));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        groups: createDefaultGroups(),
        selectedGroupId: 'group-core',
        saveManualLines: true,
        securityZoneNodePositions: {},
      };
    }
    const parsed = JSON.parse(raw) as {
      groups?: TopologyGroup[];
      selectedGroupId?: string;
      saveManualLines?: boolean;
      securityZoneNodePositions?: Record<string, Record<string, { x: number; y: number }>>;
    };
    const groups = normalizeDevices(normalizeZones(normalizeGroups(parsed.groups?.length ? parsed.groups : createDefaultGroups())));
    const firstGroupId = groups[0]?.id ?? 'group-core';
    const selectedGroupId = groups.some((group) => group.id === parsed.selectedGroupId)
      ? parsed.selectedGroupId ?? firstGroupId
      : firstGroupId;
    return {
      groups,
      selectedGroupId,
      saveManualLines: parsed.saveManualLines ?? true,
      securityZoneNodePositions: parsed.securityZoneNodePositions ?? {},
    };
  } catch {
    return {
      groups: createDefaultGroups(),
      selectedGroupId: 'group-core',
      saveManualLines: true,
      securityZoneNodePositions: {},
    };
  }
}

const initialState = loadState();
const topologyGroups = ref<TopologyGroup[]>(initialState.groups);
const selectedGroupId = ref(initialState.selectedGroupId);
const securityZoneNodePositions = ref<Record<string, Record<string, { x: number; y: number }>>>(
  initialState.securityZoneNodePositions,
);
const groupKeyword = ref('');
const selectedZoneId = ref<string | null>(null);
const selectedDeviceId = ref<string | null>(null);
const selectedNodeId = ref<string | null>(null);
const hoveredAutoConnectionId = ref<string | null>(null);
const assetDialogVisible = ref(false);
const assetDialogType = ref<AssetDialogType>('firewall');
const assetDialogKeyword = ref('');
const assetDialogSelectedIds = ref<string[]>([]);
const groupDialogVisible = ref(false);
const groupDialogMode = ref<'create' | 'edit'>('create');
const groupForm = reactive({ id: '', name: '', remark: '', isDefault: false });
const zoneDialogVisible = ref(false);
const zoneForm = reactive({ id: '', name: '', address: '', remark: '', linkedDeviceIds: [] as string[] });
const zoneDeviceDialogVisible = ref(false);
const zoneDeviceDraftIds = ref<string[]>([]);
const lineStyle = ref<LineStyle>('straight');
const pendingLineSourceId = ref<string | null>(null);
const pendingLineSourceAnchor = ref<DeviceAnchor>('right');
const contextMenuVisible = ref(false);
const contextMenuKind = ref<ContextMenuKind>(null);
const contextTarget = reactive({ groupId: '', deviceId: '', zoneId: '', lineId: '' });
const groupMenuRef = ref<HTMLElement | null>(null);
const deviceMenuRef = ref<HTMLElement | null>(null);
const zoneMenuRef = ref<HTMLElement | null>(null);
const lineMenuRef = ref<HTMLElement | null>(null);
const dragState = reactive({
  kind: null as DragKind,
  deviceId: '',
  zoneId: '',
  securityZoneNodeId: '',
  offsetX: 0,
  offsetY: 0,
  startX: 0,
  startY: 0,
});

const { menuPosition, openAtClientPoint } = useScopedContextMenu({
  rootRef: pageRootRef,
  getMenuEl: () => {
    if (contextMenuKind.value === 'group') return groupMenuRef.value;
    if (contextMenuKind.value === 'device') return deviceMenuRef.value;
    if (contextMenuKind.value === 'zone') return zoneMenuRef.value;
    if (contextMenuKind.value === 'line') return lineMenuRef.value;
    return null;
  },
  isOpen: () => contextMenuVisible.value,
});

const selectedGroup = computed(() => topologyGroups.value.find((group) => group.id === selectedGroupId.value) ?? null);

const displayedGroups = computed(() => {
  const keyword = groupKeyword.value.trim().toLowerCase();
  if (!keyword) return topologyGroups.value;
  return topologyGroups.value.filter((group) => {
    const haystack = `${group.name} ${group.remark}`.toLowerCase();
    return haystack.includes(keyword);
  });
});

const currentUpdateFrequency = computed({
  get: () => selectedGroup.value?.updateFrequency ?? 'hourly',
  set: (value: UpdateFrequency) => {
    if (!selectedGroup.value) return;
    selectedGroup.value.updateFrequency = value;
  },
});

const currentUpdatedAt = computed(() => selectedGroup.value?.updatedAt ?? '--');

function ipToNumber(ip: string) {
  const parts = ip.trim().split('.').map((item) => Number(item));
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) return null;
  return (((parts[0] ?? 0) << 24) >>> 0) + ((parts[1] ?? 0) << 16) + ((parts[2] ?? 0) << 8) + (parts[3] ?? 0);
}

function isIpInCidr(ip: string, cidr: string) {
  const [network, prefixRaw] = cidr.trim().split('/');
  const ipValue = ipToNumber(ip);
  const networkValue = ipToNumber(network ?? '');
  const prefix = Number(prefixRaw);
  if (ipValue === null || networkValue === null || Number.isNaN(prefix) || prefix < 0 || prefix > 32) return false;
  if (prefix === 0) return true;
  const mask = prefix === 32 ? 0xffffffff : ((0xffffffff << (32 - prefix)) >>> 0);
  return (ipValue & mask) === (networkValue & mask);
}

function getCatalogSubnetByAddress(address: string) {
  return SECURITY_ZONE_CATALOG.find((zone) => zone.assetType === 'subnet' && zone.address === address) ?? null;
}

interface ResolvedSubnetMatch {
  address: string;
  name: string;
  source: ZoneSource;
  boundaryDeviceIds: string[];
  activeDeviceIds: string[];
  direct: boolean;
  sourceInterfaceName: string;
  targetInterfaceName: string;
}

function resolveDirectConnectedDeviceIds(activeDeviceIds: string[], boundaryDeviceIds: string[]) {
  if (!boundaryDeviceIds.length) return activeDeviceIds;
  return activeDeviceIds.filter((deviceId) => boundaryDeviceIds.includes(deviceId));
}

function dedupeResolvedMatches(matches: ResolvedSubnetMatch[]) {
  const map = new Map<string, ResolvedSubnetMatch>();
  matches.forEach((match) => {
    const key = `${match.direct}-${match.address}-${match.sourceInterfaceName}-${match.targetInterfaceName}`;
    if (!map.has(key)) map.set(key, match);
  });
  return [...map.values()];
}

function findDirectSubnets(source: TopologyDevice, target: TopologyDevice) {
  const matches: ResolvedSubnetMatch[] = [];
  for (const route of source.routes) {
    const matched = target.routes.find((targetRoute) => route.nextHop === targetRoute.interfaceIp || isIpInCidr(route.nextHop, targetRoute.interfaceSegment));
    if (!matched) continue;
    const catalog = getCatalogSubnetByAddress(route.interfaceSegment);
    matches.push({
      address: route.interfaceSegment,
      name: catalog?.name ?? '',
      source: catalog?.source ?? 'route',
      boundaryDeviceIds: catalog?.boundaryDeviceIds ?? [],
      activeDeviceIds: [source.id, target.id],
      direct: true,
      sourceInterfaceName: route.interfaceName,
      targetInterfaceName: matched.interfaceName,
    });
  }
  return dedupeResolvedMatches(matches);
}

function findIndirectSubnets(source: TopologyDevice, target: TopologyDevice) {
  const matches: ResolvedSubnetMatch[] = [];
  for (const routeA of source.routes) {
    for (const routeB of target.routes) {
      if (!isIpInCidr(routeA.nextHop, routeB.interfaceSegment)) continue;
      if (!isIpInCidr(routeB.nextHop, routeA.interfaceSegment)) continue;
      const catalog = getCatalogSubnetByAddress(routeA.interfaceSegment);
      matches.push({
        address: routeA.interfaceSegment,
        name: catalog?.name ?? '',
        source: catalog?.source ?? 'custom',
        boundaryDeviceIds: catalog?.boundaryDeviceIds ?? [],
        activeDeviceIds: [source.id, target.id],
        direct: false,
        sourceInterfaceName: routeA.interfaceName,
        targetInterfaceName: routeB.interfaceName,
      });
    }
  }
  return dedupeResolvedMatches(matches);
}

function resolveAutoConnections(source: TopologyDevice, target: TopologyDevice) {
  const directMatches = findDirectSubnets(source, target);
  if (directMatches.length) return directMatches;

  const reverseDirectMatches = findDirectSubnets(target, source).map((match) => ({
    ...match,
    activeDeviceIds: [source.id, target.id],
    sourceInterfaceName: match.targetInterfaceName,
    targetInterfaceName: match.sourceInterfaceName,
  }));
  if (reverseDirectMatches.length) return dedupeResolvedMatches(reverseDirectMatches);

  return dedupeResolvedMatches([
    ...findIndirectSubnets(source, target),
    ...findIndirectSubnets(target, source).map((match) => ({
      ...match,
      activeDeviceIds: [source.id, target.id],
      sourceInterfaceName: match.targetInterfaceName,
      targetInterfaceName: match.sourceInterfaceName,
    })),
  ]);
}

const autoConnections = computed<AutoConnection[]>(() => {
  if (!selectedGroup.value) return [];
  const devices = selectedGroup.value.devices;
  const results: AutoConnection[] = [];
  for (let index = 0; index < devices.length; index += 1) {
    const source = devices[index];
    if (!source) continue;
    for (let inner = index + 1; inner < devices.length; inner += 1) {
      const target = devices[inner];
      if (!target) continue;
      const matches = resolveAutoConnections(source, target);
      if (!matches.length) continue;
      const sourcePoint = getDeviceIconCenterPoint(source);
      const targetPoint = getDeviceIconCenterPoint(target);
      const dx = targetPoint.x - sourcePoint.x;
      const dy = targetPoint.y - sourcePoint.y;
      const length = Math.hypot(dx, dy) || 1;
      const normalX = -dy / length;
      const normalY = dx / length;
      matches.forEach((match, matchIndex) => {
        const offset = matches.length > 1 ? (matchIndex - (matches.length - 1) / 2) * 6 : 0;
        results.push({
          id: `auto-${source.id}-${target.id}-${match.address}-${matchIndex}`,
          sourceId: source.id,
          targetId: target.id,
          direct: match.direct,
          sourceInterfaceName: match.sourceInterfaceName,
          targetInterfaceName: match.targetInterfaceName,
          subnetNodeId: `subnet-${source.id}-${target.id}-${match.address}-${matchIndex}`,
          subnetAddress: match.address,
          subnetName: match.name,
          subnetSource: match.source,
          subnetBoundaryDeviceIds: match.boundaryDeviceIds,
          nodeX: (sourcePoint.x + targetPoint.x) / 2 + normalX * offset,
          nodeY: (sourcePoint.y + targetPoint.y) / 2 + normalY * offset,
        });
      });
    }
  }
  return results;
});

const candidateAssets = computed(() => {
  if (!selectedGroup.value) return [] as Array<CatalogDevice | CatalogZone>;
  const keyword = assetDialogKeyword.value.trim().toLowerCase();
  if (assetDialogType.value === 'security-zone') {
    const existingNames = new Set(selectedGroup.value.zones.map((zone) => zone.name));
    return SECURITY_ZONE_CATALOG.filter((item) => {
      if (item.assetType !== 'security-zone') return false;
      if (existingNames.has(item.name)) return false;
      const haystack = `${item.name} ${item.address} ${item.remark}`.toLowerCase();
      return !keyword || haystack.includes(keyword);
    });
  }
  const existingIds = new Set(selectedGroup.value.devices.map((device) => device.id));
  return DEVICE_CATALOG.filter((item) => {
    if (item.kind !== assetDialogType.value) return false;
    if (existingIds.has(item.id)) return false;
    const haystack = `${item.name} ${item.ip} ${item.remark}`.toLowerCase();
    return !keyword || haystack.includes(keyword);
  });
});

watch(
  [topologyGroups, selectedGroupId, securityZoneNodePositions],
  () => {
    const payload = {
      groups: topologyGroups.value,
      selectedGroupId: selectedGroupId.value,
      saveManualLines: true,
      securityZoneNodePositions: securityZoneNodePositions.value,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  },
  { deep: true },
);

function closeContextMenu() {
  contextMenuVisible.value = false;
  contextMenuKind.value = null;
  contextTarget.groupId = '';
  contextTarget.deviceId = '';
  contextTarget.zoneId = '';
  contextTarget.lineId = '';
}

function openGroupDialog(mode: 'create' | 'edit', group?: TopologyGroup) {
  groupDialogMode.value = mode;
  groupForm.id = group?.id ?? '';
  groupForm.name = group?.name ?? '';
  groupForm.remark = group?.remark ?? '';
  groupForm.isDefault = group?.isDefault ?? false;
  groupDialogVisible.value = true;
  closeContextMenu();
}

function applyDefaultGroup(nextDefaultId: string | null) {
  let fallbackAssigned = false;
  topologyGroups.value = topologyGroups.value.map((group, index) => {
    const isDefault = nextDefaultId ? group.id === nextDefaultId : !fallbackAssigned && index === 0;
    if (isDefault) fallbackAssigned = true;
    return { ...group, isDefault };
  });
}

function submitGroupDialog() {
  const name = groupForm.name.trim();
  if (!name) {
    ElMessage.warning('请填写拓扑组名称');
    return;
  }
  if (groupDialogMode.value === 'create') {
    const nextId = `group-${Date.now()}`;
    topologyGroups.value.unshift({
      id: nextId,
      name,
      remark: groupForm.remark.trim(),
      isDefault: groupForm.isDefault,
      devices: [],
      zones: [],
      manualConnections: [],
      updateFrequency: 'hourly',
      updatedAt: nowLabel(),
    });
    if (groupForm.isDefault) applyDefaultGroup(nextId);
    else topologyGroups.value = normalizeGroups(topologyGroups.value);
    selectedGroupId.value = nextId;
    ElMessage.success('已添加拓扑组');
  } else {
    const group = topologyGroups.value.find((item) => item.id === groupForm.id);
    if (!group) return;
    group.name = name;
    group.remark = groupForm.remark.trim();
    group.isDefault = groupForm.isDefault;
    if (groupForm.isDefault) applyDefaultGroup(group.id);
    else topologyGroups.value = normalizeGroups(topologyGroups.value);
    ElMessage.success('已更新拓扑组');
  }
  groupDialogVisible.value = false;
}

function deleteGroup(groupId: string) {
  const target = topologyGroups.value.find((group) => group.id === groupId);
  if (!target) return;
  void ElMessageBox.confirm(`删除拓扑组“${target.name}”后无法恢复，确定删除吗？`, '删除拓扑组', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消',
  })
    .then(() => {
      topologyGroups.value = topologyGroups.value.filter((group) => group.id !== groupId);
      if (!topologyGroups.value.length) {
        const fallback = createDefaultGroups();
        topologyGroups.value = fallback;
        selectedGroupId.value = fallback[0]?.id ?? 'group-core';
      } else if (selectedGroupId.value === groupId) {
        selectedGroupId.value = topologyGroups.value[0]?.id ?? 'group-core';
      }
      topologyGroups.value = normalizeGroups(topologyGroups.value);
      closeContextMenu();
      ElMessage.success('拓扑组已删除');
    })
    .catch(() => {});
}

function openAssetDialog(type: AssetDialogType) {
  assetDialogType.value = type;
  assetDialogKeyword.value = '';
  assetDialogSelectedIds.value = [];
  assetDialogVisible.value = true;
}

function confirmAssetSelection() {
  if (!selectedGroup.value || !assetDialogSelectedIds.value.length) return;
  const nextGroup = selectedGroup.value;
  if (assetDialogType.value === 'security-zone') {
    const existingZoneNames = new Set(nextGroup.zones.map((zone) => zone.name));
    assetDialogSelectedIds.value.forEach((id, index) => {
      const item = SECURITY_ZONE_CATALOG.find((zone) => zone.id === id);
      if (!item || existingZoneNames.has(item.name)) return;
      const zone = buildZoneFromCatalog(item, nextGroup.zones.length + index, []);
      nextGroup.zones.push(zone);
      fitZoneToDevices(zone, []);
      existingZoneNames.add(item.name);
    });
  } else {
    const existingDeviceIds = new Set(nextGroup.devices.map((device) => device.id));
    assetDialogSelectedIds.value.forEach((id, index) => {
      const item = DEVICE_CATALOG.find((device) => device.id === id);
      if (!item || existingDeviceIds.has(item.id)) return;
      nextGroup.devices.push(buildDeviceFromCatalog(item, nextGroup.devices.length + index));
      existingDeviceIds.add(item.id);
    });
  }
  nextGroup.updatedAt = nowLabel();
  assetDialogVisible.value = false;
  ElMessage.success('已加入当前拓扑');
}

function refreshTopology() {
  if (!selectedGroup.value) return;
  selectedGroup.value.updatedAt = nowLabel();
  ElMessage.success('拓扑已按当前频率设置刷新');
}

function refreshGroups() {
  ElMessage.success('拓扑组已刷新');
}

function selectZone(zoneId: string) {
  selectedZoneId.value = zoneId;
}

function selectDevice(deviceId: string) {
  selectedNodeId.value = null;
  selectedDeviceId.value = selectedDeviceId.value === deviceId ? null : deviceId;
}

function selectTopologyNode(nodeId: string) {
  selectedDeviceId.value = null;
  selectedNodeId.value = selectedNodeId.value === nodeId ? null : nodeId;
}

function openZoneDialog(zoneId: string) {
  const zone = selectedGroup.value?.zones.find((item) => item.id === zoneId);
  if (!zone) return;
  zoneForm.id = zone.id;
  zoneForm.name = zone.name;
  zoneForm.address = zone.address;
  zoneForm.remark = zone.remark;
  zoneForm.linkedDeviceIds = [...zone.linkedDeviceIds];
  zoneDialogVisible.value = true;
  closeContextMenu();
}

function deviceModelLabel(kind: DeviceKind) {
  if (kind === 'firewall') return '防火墙';
  if (kind === 'router') return '路由交换';
  return '负载均衡';
}

const zoneLinkedDeviceSummary = computed(() => {
  if (!zoneForm.linkedDeviceIds.length) return '未选择关联设备';
  const names = zoneForm.linkedDeviceIds
    .map((id) => DEVICE_CATALOG.find((item) => item.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  return names.slice(0, 2).join('、') + (names.length > 2 ? ` 等${names.length}台` : '');
});

const zoneDeviceRows = computed(() =>
  DEVICE_CATALOG.map((device) => ({
    id: device.id,
    model: deviceModelLabel(device.kind),
    name: device.name,
    ip: device.ip,
  })),
);

const zoneDeviceDisabledIds = computed(() => {
  if (!selectedGroup.value) return new Set<string>();
  const currentZoneId = zoneForm.id;
  return new Set(
    selectedGroup.value.zones
      .filter((zone) => zone.id !== currentZoneId)
      .flatMap((zone) => zone.linkedDeviceIds),
  );
});

function openZoneDeviceDialog() {
  zoneDeviceDraftIds.value = [...zoneForm.linkedDeviceIds];
  zoneDeviceDialogVisible.value = true;
}

function isZoneDeviceSelectable(row: { id: string }) {
  return !zoneDeviceDisabledIds.value.has(row.id);
}

function toggleZoneDeviceSelection(deviceId: string) {
  if (zoneDeviceDisabledIds.value.has(deviceId)) return;
  if (zoneDeviceDraftIds.value.includes(deviceId)) {
    zoneDeviceDraftIds.value = zoneDeviceDraftIds.value.filter((id) => id !== deviceId);
  } else {
    zoneDeviceDraftIds.value = [...zoneDeviceDraftIds.value, deviceId];
  }
}

function confirmZoneDeviceDialog() {
  zoneForm.linkedDeviceIds = [...zoneDeviceDraftIds.value];
  zoneDeviceDialogVisible.value = false;
}

function getZoneByDeviceId(deviceId: string) {
  return selectedGroup.value?.zones.find((zone) => zone.linkedDeviceIds.includes(deviceId)) ?? null;
}

function getDeviceDragBounds(zone: TopologyZone) {
  const halfWidth = pxToCanvasPercentX(DEVICE_NODE_WIDTH_PX / 2 + ZONE_DEVICE_PADDING_PX);
  const halfHeight = pxToCanvasPercentY(DEVICE_NODE_HEIGHT_PX / 2 + ZONE_DEVICE_PADDING_PX);
  return {
    minX: zone.x + halfWidth,
    maxX: zone.x + zone.width - halfWidth,
    minY: zone.y + halfHeight,
    maxY: zone.y + zone.height - halfHeight,
  };
}

function fitZoneToDevices(zone: TopologyZone, deviceIds: string[]) {
  const count = Math.max(1, deviceIds.length);
  const { columns, rows } = getZoneGrid(count);
  const widthPx = columns * DEVICE_NODE_WIDTH_PX + Math.max(0, columns - 1) * ZONE_DEVICE_GAP_PX + ZONE_DEVICE_PADDING_PX * 2;
  const heightPx = rows * DEVICE_NODE_HEIGHT_PX + Math.max(0, rows - 1) * ZONE_DEVICE_GAP_PX + ZONE_DEVICE_PADDING_PX * 2;
  zone.width = clampPercent(pxToCanvasPercentX(widthPx), 18, 92);
  zone.height = clampPercent(pxToCanvasPercentY(heightPx), 18, 92);
  zone.x = clampPercent(zone.x, 2, 100 - zone.width - 2);
  zone.y = clampPercent(zone.y, 2, 100 - zone.height - 2);
}

function ensureZoneDevicesPresent(zone: TopologyZone, deviceIds: string[]) {
  if (!selectedGroup.value || !deviceIds.length) return;
  const catalogMap = new Map(DEVICE_CATALOG.map((device) => [device.id, device]));
  const existingIds = new Set(selectedGroup.value.devices.map((device) => device.id));
  deviceIds.forEach((deviceId) => {
    if (existingIds.has(deviceId)) return;
    const catalog = catalogMap.get(deviceId);
    if (!catalog) return;
    selectedGroup.value?.devices.push({
      ...catalog,
      x: zone.x + zone.width / 2,
      y: zone.y + zone.height / 2,
    });
    existingIds.add(deviceId);
  });
}

function layoutDevicesInsideZone(zone: TopologyZone, deviceIds: string[]) {
  if (!selectedGroup.value) return;
  fitZoneToDevices(zone, deviceIds);

  if (!deviceIds.length) return;

  const linkedDevices = deviceIds
    .map((deviceId) => selectedGroup.value?.devices.find((device) => device.id === deviceId))
    .filter((device): device is TopologyDevice => Boolean(device));
  const { columns } = getZoneGrid(linkedDevices.length);
  const stepX = pxToCanvasPercentX(DEVICE_NODE_WIDTH_PX + ZONE_DEVICE_GAP_PX);
  const stepY = pxToCanvasPercentY(DEVICE_NODE_HEIGHT_PX + ZONE_DEVICE_GAP_PX);
  const startX = zone.x + pxToCanvasPercentX(ZONE_DEVICE_PADDING_PX + DEVICE_NODE_WIDTH_PX / 2);
  const startY = zone.y + pxToCanvasPercentY(ZONE_DEVICE_PADDING_PX + DEVICE_NODE_HEIGHT_PX / 2);
  linkedDevices.forEach((device, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    device.x = startX + stepX * column;
    device.y = startY + stepY * row;
  });
}

function submitZoneDialog() {
  const zone = selectedGroup.value?.zones.find((item) => item.id === zoneForm.id);
  if (!zone) return;
  const name = zoneForm.name.trim();
  if (!name) {
    ElMessage.warning('请填写安全域名称');
    return;
  }
  zone.name = name;
  zone.linkedDeviceIds = [...zoneForm.linkedDeviceIds];
  ensureZoneDevicesPresent(zone, zone.linkedDeviceIds);
  layoutDevicesInsideZone(zone, zone.linkedDeviceIds);
  zoneDialogVisible.value = false;
  ElMessage.success('安全域已更新');
}

function deleteZone(zoneId: string) {
  const zone = selectedGroup.value?.zones.find((item) => item.id === zoneId);
  if (!zone) return;
  void ElMessageBox.confirm(`确定删除安全域“${zone.name}”吗？`, '删除安全域', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消',
  })
    .then(() => {
      if (!selectedGroup.value) return;
      selectedGroup.value.zones = selectedGroup.value.zones.filter((item) => item.id !== zoneId);
      if (selectedZoneId.value === zoneId) selectedZoneId.value = null;
      closeContextMenu();
      ElMessage.success('安全域已删除');
    })
    .catch(() => {});
}

function getDeviceById(deviceId: string) {
  return selectedGroup.value?.devices.find((device) => device.id === deviceId) ?? null;
}

function getDeviceAnchorPoint(device: TopologyDevice, anchor: DeviceAnchor) {
  if (anchor === 'top') return { x: device.x, y: device.y - 6 };
  if (anchor === 'right') return { x: device.x + 6, y: device.y };
  if (anchor === 'bottom') return { x: device.x, y: device.y + 6 };
  return { x: device.x - 6, y: device.y };
}

function getDeviceIconCenterPoint(device: TopologyDevice) {
  return {
    x: device.x,
    y: device.y - pxToCanvasPercentY(20),
  };
}

function getLinePath(x1: number, y1: number, x2: number, y2: number, style: LineStyle) {
  if (style === 'polyline') {
    const middleX = (x1 + x2) / 2;
    return `M ${x1} ${y1} L ${middleX} ${y1} L ${middleX} ${y2} L ${x2} ${y2}`;
  }
  if (style === 'curve') {
    const middleX = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${middleX} ${y1}, ${middleX} ${y2}, ${x2} ${y2}`;
  }
  return `M ${x1} ${y1} L ${x2} ${y2}`;
}

function connectDeviceAnchor(deviceId: string, anchor: DeviceAnchor) {
  if (!selectedGroup.value) return;
  if (!pendingLineSourceId.value) {
    pendingLineSourceId.value = deviceId;
    pendingLineSourceAnchor.value = anchor;
    return;
  }
  if (pendingLineSourceId.value === deviceId) {
    pendingLineSourceId.value = null;
    return;
  }
  const exists = selectedGroup.value.manualConnections.some(
    (line) =>
      (line.sourceId === pendingLineSourceId.value && line.targetId === deviceId) ||
      (line.sourceId === deviceId && line.targetId === pendingLineSourceId.value),
  );
  if (exists) {
    ElMessage.warning('两台设备之间已经存在手动线段');
    pendingLineSourceId.value = null;
    return;
  }
  selectedGroup.value.manualConnections.push({
    id: `manual-${Date.now()}`,
    sourceId: pendingLineSourceId.value,
    targetId: deviceId,
    style: lineStyle.value,
    sourceAnchor: pendingLineSourceAnchor.value,
    targetAnchor: anchor,
  });
  selectedGroup.value.updatedAt = nowLabel();
  pendingLineSourceId.value = null;
  ElMessage.success('已添加手动连线');
}

function removeManualLine(lineId: string) {
  const line = selectedGroup.value?.manualConnections.find((item) => item.id === lineId);
  if (!line || !selectedGroup.value) return;
  void ElMessageBox.confirm('确定删除该手动线段吗？', '删除连线', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消',
  })
    .then(() => {
      if (!selectedGroup.value) return;
      selectedGroup.value.manualConnections = selectedGroup.value.manualConnections.filter((item) => item.id !== lineId);
      closeContextMenu();
      ElMessage.success('线段已删除');
    })
    .catch(() => {});
}

function removeDevice(deviceId: string) {
  if (!selectedGroup.value) return;
  const device = getDeviceById(deviceId);
  if (!device) return;
  selectedGroup.value.devices = selectedGroup.value.devices.filter((item) => item.id !== deviceId);
  selectedGroup.value.manualConnections = selectedGroup.value.manualConnections.filter(
    (line) => line.sourceId !== deviceId && line.targetId !== deviceId,
  );
  selectedGroup.value.zones = selectedGroup.value.zones.map((zone) => ({
    ...zone,
    linkedDeviceIds: zone.linkedDeviceIds.filter((id) => id !== deviceId),
  }));
  selectedGroup.value.zones.forEach((zone) => {
    if (zone.linkedDeviceIds.length) layoutDevicesInsideZone(zone, zone.linkedDeviceIds);
    else fitZoneToDevices(zone, []);
  });
  selectedGroup.value.updatedAt = nowLabel();
  closeContextMenu();
  ElMessage.success(`已从拓扑中移除设备 ${device.name}`);
}

function handlePageManageCommand(command: string) {
  if (command === 'security-zone-management') {
    void router.push('/policy-change/security-zone-management');
  }
}

function goPolicyManagement() {
  closeContextMenu();
  void router.push('/policy-analysis/security-policy');
}

function goZoneManagement() {
  closeContextMenu();
  void router.push('/policy-analysis/firewall-device-management');
}

function openContextMenu(event: MouseEvent, kind: Exclude<ContextMenuKind, null>, payload: Record<string, string>) {
  event.preventDefault();
  event.stopPropagation();
  if (kind === 'zone' && payload.zoneId) {
    selectZone(payload.zoneId);
  }
  contextMenuKind.value = kind;
  contextMenuVisible.value = true;
  contextTarget.groupId = payload.groupId ?? '';
  contextTarget.deviceId = payload.deviceId ?? '';
  contextTarget.zoneId = payload.zoneId ?? '';
  contextTarget.lineId = payload.lineId ?? '';
  openAtClientPoint(event.clientX, event.clientY);
}

function clampPercent(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function updatePercentPosition(clientX: number, clientY: number) {
  const canvas = canvasRef.value;
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 100,
    y: ((clientY - rect.top) / rect.height) * 100,
  };
}

function startDeviceDrag(event: MouseEvent, deviceId: string) {
  const device = getDeviceById(deviceId);
  if (!device) return;
  const point = updatePercentPosition(event.clientX, event.clientY);
  dragState.kind = 'device';
  dragState.deviceId = deviceId;
  dragState.offsetX = point.x - device.x;
  dragState.offsetY = point.y - device.y;
}

function startZoneMove(event: MouseEvent, zoneId: string) {
  const zone = selectedGroup.value?.zones.find((item) => item.id === zoneId);
  if (!zone) return;
  selectZone(zoneId);
  const point = updatePercentPosition(event.clientX, event.clientY);
  dragState.kind = 'zone-move';
  dragState.zoneId = zoneId;
  dragState.offsetX = point.x - zone.x;
  dragState.offsetY = point.y - zone.y;
}

function startSecurityZoneNodeDrag(event: MouseEvent, zoneNodeId: string) {
  const node = securityZoneNodeView.value.find((item) => item.id === zoneNodeId);
  if (!node) return;
  selectTopologyNode(zoneNodeId);
  if (!node.draggable) return;
  const point = updatePercentPosition(event.clientX, event.clientY);
  dragState.kind = 'security-zone-node';
  dragState.securityZoneNodeId = zoneNodeId;
  dragState.offsetX = point.x - node.x;
  dragState.offsetY = point.y - node.y;
}

function handlePointerMove(event: MouseEvent) {
  if (!selectedGroup.value || !dragState.kind) return;
  const point = updatePercentPosition(event.clientX, event.clientY);
  if (dragState.kind === 'device') {
    const device = getDeviceById(dragState.deviceId);
    if (!device) return;
    const zone = getZoneByDeviceId(device.id);
    if (zone) {
      const bounds = getDeviceDragBounds(zone);
      device.x = clampPercent(point.x - dragState.offsetX, bounds.minX, bounds.maxX);
      device.y = clampPercent(point.y - dragState.offsetY, bounds.minY, bounds.maxY);
      return;
    }
    device.x = clampPercent(point.x - dragState.offsetX, 6, 94);
    device.y = clampPercent(point.y - dragState.offsetY, 10, 92);
    return;
  }
  if (dragState.kind === 'security-zone-node') {
    if (!dragState.securityZoneNodeId) return;
    const obstacleRects = getSecurityZoneObstacleRects();
    const currentNode = securityZoneNodeView.value.find((item) => item.id === dragState.securityZoneNodeId);
    if (!currentNode) return;
    const resolvedPosition = resolveSecurityZoneNodePosition(
      clampPercent(point.x - dragState.offsetX, 4, 96),
      clampPercent(point.y - dragState.offsetY, 4, 96),
      securityZoneNodeView.value,
      [...obstacleRects, ...getSecurityZoneForbiddenRects(currentNode.hostingZoneId)],
      getSecurityZoneAllowedRect(currentNode.hostingZoneId),
      dragState.securityZoneNodeId,
    );
    setSecurityZoneNodePosition(
      selectedGroup.value.id,
      dragState.securityZoneNodeId,
      resolvedPosition.x,
      resolvedPosition.y,
    );
    return;
  }
  const zone = selectedGroup.value.zones.find((item) => item.id === dragState.zoneId);
  if (!zone) return;
  if (dragState.kind === 'zone-move') {
    zone.x = clampPercent(point.x - dragState.offsetX, 2, 100 - zone.width - 2);
    zone.y = clampPercent(point.y - dragState.offsetY, 2, 100 - zone.height - 2);
    layoutDevicesInsideZone(zone, zone.linkedDeviceIds);
    return;
  }
}

function resetDragState() {
  dragState.kind = null;
  dragState.deviceId = '';
  dragState.zoneId = '';
  dragState.securityZoneNodeId = '';
}

function labelForDeviceKind(kind: DeviceKind) {
  if (kind === 'firewall') return '防火墙';
  if (kind === 'router') return '路由器';
  return '负载均衡';
}

function deviceTone(kind: DeviceKind) {
  if (kind === 'firewall') return 'is-firewall';
  if (kind === 'router') return 'is-router';
  return 'is-load-balancer';
}

function deviceIconUrl(kind: DeviceKind) {
  return DEVICE_ICON_URL[kind];
}

function cancelZoneDialog() {
  zoneDialogVisible.value = false;
}

function clearZoneSelection() {
  selectedZoneId.value = null;
  selectedDeviceId.value = null;
  selectedNodeId.value = null;
}

onMounted(() => {
  window.addEventListener('mousemove', handlePointerMove);
  window.addEventListener('mouseup', resetDragState);
  void nextTick(() => {
    selectedGroup.value?.zones.forEach((zone) => {
      layoutDevicesInsideZone(zone, zone.linkedDeviceIds);
    });
  });
});

onUnmounted(() => {
  window.removeEventListener('mousemove', handlePointerMove);
  window.removeEventListener('mouseup', resetDragState);
});

watch(selectedGroupId, () => {
  selectedDeviceId.value = null;
  selectedNodeId.value = null;
  selectedZoneId.value = null;
  void nextTick(() => {
    selectedGroup.value?.zones.forEach((zone) => {
      layoutDevicesInsideZone(zone, zone.linkedDeviceIds);
    });
  });
});

const manualConnectionView = computed(() => {
  if (!selectedGroup.value) return [] as Array<ManualConnection & { path: string }>;
  return selectedGroup.value.manualConnections
    .map((line) => {
      const source = getDeviceById(line.sourceId);
      const target = getDeviceById(line.targetId);
      if (!source || !target) return null;
      const sourcePoint = getDeviceAnchorPoint(source, line.sourceAnchor ?? 'right');
      const targetPoint = getDeviceAnchorPoint(target, line.targetAnchor ?? 'left');
      return {
        ...line,
        path: getLinePath(sourcePoint.x, sourcePoint.y, targetPoint.x, targetPoint.y, line.style),
      };
    })
    .filter((item): item is ManualConnection & { path: string } => item !== null);
});

const autoConnectionView = computed(() =>
  autoConnections.value
    .map((line) => {
      const source = getDeviceById(line.sourceId);
      const target = getDeviceById(line.targetId);
      if (!source || !target) return null;
      const renderedNode = securityZoneNodeView.value.find((item) => item.id === line.subnetNodeId);
      const nodeX = renderedNode?.x ?? line.nodeX;
      const nodeY = renderedNode?.y ?? line.nodeY;
      const sourcePoint = getDeviceIconCenterPoint(source);
      const targetPoint = getDeviceIconCenterPoint(target);
      const relatedDeviceIds = resolveDirectConnectedDeviceIds([line.sourceId, line.targetId], line.subnetBoundaryDeviceIds);
      const highlighted = selectedNodeId.value === line.subnetNodeId
        || (selectedDeviceId.value ? relatedDeviceIds.includes(selectedDeviceId.value) : false);
      return {
        ...line,
        nodeX,
        nodeY,
        path: `M ${sourcePoint.x} ${sourcePoint.y} L ${nodeX} ${nodeY} L ${targetPoint.x} ${targetPoint.y}`,
        highlighted,
        sourcePoint,
        targetPoint,
      };
    })
    .filter((item): item is AutoConnection & { path: string; highlighted: boolean; sourcePoint: { x: number; y: number }; targetPoint: { x: number; y: number } } => item !== null),
);

const hoveredAutoConnectionLabels = computed(() => {
  const line = autoConnectionView.value.find((item) => item.id === hoveredAutoConnectionId.value);
  if (!line) return [] as Array<{ id: string; text: string; x: number; y: number }>;
  return [
    {
      id: `${line.id}-source`,
      text: line.sourceInterfaceName,
      x: line.sourcePoint.x + (line.nodeX - line.sourcePoint.x) * 0.36,
      y: line.sourcePoint.y + (line.nodeY - line.sourcePoint.y) * 0.36 - 2.6,
    },
    {
      id: `${line.id}-target`,
      text: line.targetInterfaceName,
      x: line.targetPoint.x + (line.nodeX - line.targetPoint.x) * 0.36,
      y: line.targetPoint.y + (line.nodeY - line.targetPoint.y) * 0.36 - 2.6,
    },
  ];
});

function setHoveredAutoConnection(lineId: string | null) {
  hoveredAutoConnectionId.value = lineId;
}

interface SecurityZoneNodeView {
  id: string;
  name: string;
  address: string;
  source: ZoneSource;
  assetType: AssetType;
  activeDeviceIds: string[];
  directDeviceIds: string[];
  hostingZoneId: string | null;
  x: number;
  y: number;
  draggable: boolean;
  connectionId: string | null;
}

const highlightedSecurityZoneNodeIds = computed(() => {
  if (selectedNodeId.value) return new Set<string>([selectedNodeId.value]);
  if (!selectedDeviceId.value) return new Set<string>();
  return new Set(
    securityZoneNodeView.value
      .filter((node) => node.directDeviceIds.includes(selectedDeviceId.value as string))
      .map((node) => node.id),
  );
});

const highlightedDeviceIds = computed(() => {
  if (!selectedNodeId.value) return new Set<string>();
  const node = securityZoneNodeView.value.find((item) => item.id === selectedNodeId.value);
  return new Set(node?.directDeviceIds ?? []);
});

interface CanvasRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const SECURITY_ZONE_NODE_WIDTH_PX = 112;
const SECURITY_ZONE_NODE_HEIGHT_PX = 52;
const SECURITY_ZONE_NODE_GAP_PX = 10;

function setSecurityZoneNodePosition(groupId: string, zoneId: string, x: number, y: number) {
  securityZoneNodePositions.value = {
    ...securityZoneNodePositions.value,
    [groupId]: {
      ...(securityZoneNodePositions.value[groupId] ?? {}),
      [zoneId]: { x, y },
    },
  };
}

function buildCenterRect(x: number, y: number, width: number, height: number): CanvasRect {
  return {
    left: x - width / 2,
    right: x + width / 2,
    top: y - height / 2,
    bottom: y + height / 2,
  };
}

function intersectsRect(a: CanvasRect, b: CanvasRect) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function getSecurityZoneObstacleRects() {
  if (!selectedGroup.value) return [] as CanvasRect[];

  const nodeWidth = pxToCanvasPercentX(SECURITY_ZONE_NODE_WIDTH_PX + SECURITY_ZONE_NODE_GAP_PX);
  const nodeHeight = pxToCanvasPercentY(SECURITY_ZONE_NODE_HEIGHT_PX + SECURITY_ZONE_NODE_GAP_PX);
  const deviceWidth = pxToCanvasPercentX(DEVICE_NODE_WIDTH_PX + 20);
  const deviceHeight = pxToCanvasPercentY(DEVICE_NODE_HEIGHT_PX + 16);
  const zoneBorderThicknessX = pxToCanvasPercentX(18);
  const zoneBorderThicknessY = pxToCanvasPercentY(18);
  const zoneHeaderHeight = pxToCanvasPercentY(34);

  const deviceRects = selectedGroup.value.devices.map((device) =>
    buildCenterRect(device.x, device.y, deviceWidth + nodeWidth * 0.15, deviceHeight + nodeHeight * 0.15),
  );

  const zoneRects = selectedGroup.value.zones.flatMap((zone) => {
    const zoneLeft = zone.x;
    const zoneRight = zone.x + zone.width;
    const zoneTop = zone.y;
    const zoneBottom = zone.y + zone.height;
    return [
      { left: zoneLeft, right: zoneRight, top: zoneTop, bottom: Math.min(zoneBottom, zoneTop + zoneHeaderHeight) },
      { left: zoneLeft, right: Math.min(zoneRight, zoneLeft + zoneBorderThicknessX), top: zoneTop, bottom: zoneBottom },
      { left: Math.max(zoneLeft, zoneRight - zoneBorderThicknessX), right: zoneRight, top: zoneTop, bottom: zoneBottom },
      { left: zoneLeft, right: zoneRight, top: zoneTop, bottom: Math.min(zoneBottom, zoneTop + zoneBorderThicknessY) },
      { left: zoneLeft, right: zoneRight, top: Math.max(zoneTop, zoneBottom - zoneBorderThicknessY), bottom: zoneBottom },
    ];
  });

  return [...deviceRects, ...zoneRects];
}

function getSecurityZoneAllowedRect(hostingZoneId: string | null) {
  if (!selectedGroup.value || !hostingZoneId) return null;
  const zone = selectedGroup.value.zones.find((item) => item.id === hostingZoneId);
  if (!zone) return null;
  const horizontalPadding = pxToCanvasPercentX(24);
  const topPadding = pxToCanvasPercentY(42);
  const bottomPadding = pxToCanvasPercentY(22);
  return {
    left: zone.x + horizontalPadding,
    right: zone.x + zone.width - horizontalPadding,
    top: zone.y + topPadding,
    bottom: zone.y + zone.height - bottomPadding,
  } satisfies CanvasRect;
}

function getSecurityZoneForbiddenRects(hostingZoneId: string | null) {
  if (!selectedGroup.value) return [] as CanvasRect[];
  const paddingX = pxToCanvasPercentX(14);
  const paddingY = pxToCanvasPercentY(14);
  return selectedGroup.value.zones
    .filter((zone) => (hostingZoneId ? zone.id !== hostingZoneId : true))
    .map((zone) => ({
      left: zone.x + paddingX,
      right: zone.x + zone.width - paddingX,
      top: zone.y + paddingY,
      bottom: zone.y + zone.height - paddingY,
    }))
    .filter((rect) => rect.left < rect.right && rect.top < rect.bottom);
}

function resolveSecurityZoneNodePosition(
  x: number,
  y: number,
  occupiedNodes: Array<Pick<SecurityZoneNodeView, 'id' | 'x' | 'y'>>,
  obstacleRects: CanvasRect[],
  allowedRect: CanvasRect | null,
  currentNodeId?: string,
) {
  const minGapX = pxToCanvasPercentX(SECURITY_ZONE_NODE_WIDTH_PX + SECURITY_ZONE_NODE_GAP_PX);
  const minGapY = pxToCanvasPercentY(SECURITY_ZONE_NODE_HEIGHT_PX + SECURITY_ZONE_NODE_GAP_PX);
  const stepX = pxToCanvasPercentX(SECURITY_ZONE_NODE_WIDTH_PX * 0.72);
  const stepY = pxToCanvasPercentY(SECURITY_ZONE_NODE_HEIGHT_PX * 0.9);
  const minX = allowedRect ? Math.max(4, allowedRect.left + minGapX / 2) : 4;
  const maxX = allowedRect ? Math.min(96, allowedRect.right - minGapX / 2) : 96;
  const minY = allowedRect ? Math.max(4, allowedRect.top + minGapY / 2) : 4;
  const maxY = allowedRect ? Math.min(96, allowedRect.bottom - minGapY / 2) : 96;
  let nextX = clampPercent(x, minX, Math.max(minX, maxX));
  let nextY = clampPercent(y, minY, Math.max(minY, maxY));

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const nextRect = buildCenterRect(nextX, nextY, minGapX, minGapY);
    const collision = occupiedNodes.find((node) => {
      if (node.id === currentNodeId) return false;
      return intersectsRect(nextRect, buildCenterRect(node.x, node.y, minGapX, minGapY));
    });

    const blockedByObstacle = obstacleRects.some((rect) => intersectsRect(nextRect, rect));

    if (!collision && !blockedByObstacle) return { x: nextX, y: nextY };

    nextY += stepY;
    if (nextY > maxY) {
      nextY = minY + (attempt % 3) * pxToCanvasPercentY(SECURITY_ZONE_NODE_HEIGHT_PX * 0.45);
      nextX += stepX;
    }
    if (nextX > maxX) {
      nextX = minX + (attempt % 4) * pxToCanvasPercentX(SECURITY_ZONE_NODE_WIDTH_PX * 0.3);
    }
    nextX = clampPercent(nextX, minX, Math.max(minX, maxX));
    nextY = clampPercent(nextY, minY, Math.max(minY, maxY));
  }

  return { x: nextX, y: nextY };
}

const securityZoneNodeView = computed<SecurityZoneNodeView[]>(() => {
  if (!selectedGroup.value) return [];
  const groupDeviceIds = new Set(selectedGroup.value.devices.map((device) => device.id));
  const storedPositions = securityZoneNodePositions.value[selectedGroup.value.id] ?? {};
  const obstacleRects = getSecurityZoneObstacleRects();
  const floatingNodes = SECURITY_ZONE_CATALOG
    .filter((zone) => zone.assetType === 'security-zone')
    .filter((zone) => zone.linkedDeviceIds.some((id) => groupDeviceIds.has(id)))
    .map((zone, index) => {
      const activeDeviceIds = zone.linkedDeviceIds.filter((id) => groupDeviceIds.has(id));
      const directDeviceIds = resolveDirectConnectedDeviceIds(activeDeviceIds, zone.boundaryDeviceIds);
      const hostingZone = selectedGroup.value!.zones.find((z) =>
        activeDeviceIds.length > 0 && activeDeviceIds.every((id) => z.linkedDeviceIds.includes(id)),
      );
      let x: number;
      let y: number;
      if (hostingZone) {
        x = hostingZone.x + hostingZone.width - 10;
        y = hostingZone.y + 6 + index * 12;
      } else {
        const relatedDevices = activeDeviceIds
          .map((id) => selectedGroup.value!.devices.find((device) => device.id === id))
          .filter((device): device is TopologyDevice => Boolean(device));
        if (relatedDevices.length) {
          const avgX = relatedDevices.reduce((sum, device) => sum + device.x, 0) / relatedDevices.length;
          const avgY = relatedDevices.reduce((sum, device) => sum + device.y, 0) / relatedDevices.length;
          x = Math.min(92, Math.max(8, avgX));
          y = Math.max(6, avgY - 18 - index * 12);
        } else {
          x = 10 + index * 18;
          y = 8 + index * 10;
        }
      }
      const storedPosition = storedPositions[zone.id];
      if (storedPosition) {
        x = storedPosition.x;
        y = storedPosition.y;
      }
      return {
        id: zone.id,
        name: zone.name,
        address: zone.address,
        source: zone.source,
        assetType: zone.assetType,
        activeDeviceIds,
        directDeviceIds,
        hostingZoneId: hostingZone?.id ?? null,
        x,
        y,
        draggable: true,
        connectionId: null,
      };
    });

  const subnetNodes = autoConnections.value.map<SecurityZoneNodeView>((line) => ({
    id: line.subnetNodeId,
    name: line.subnetName,
    address: line.subnetAddress,
    source: line.subnetSource,
    assetType: 'subnet',
    activeDeviceIds: [line.sourceId, line.targetId],
    directDeviceIds: resolveDirectConnectedDeviceIds([line.sourceId, line.targetId], line.subnetBoundaryDeviceIds),
    hostingZoneId: null,
    x: storedPositions[line.subnetNodeId]?.x ?? line.nodeX,
    y: storedPositions[line.subnetNodeId]?.y ?? line.nodeY,
    draggable: true,
    connectionId: line.id,
  }));

  return [...floatingNodes, ...subnetNodes].reduce<SecurityZoneNodeView[]>((nodes, node) => {
    const resolvedPosition = resolveSecurityZoneNodePosition(
      node.x,
      node.y,
      nodes,
      [...obstacleRects, ...getSecurityZoneForbiddenRects(node.hostingZoneId)],
      getSecurityZoneAllowedRect(node.hostingZoneId),
      node.id,
    );
    nodes.push({
      ...node,
      x: resolvedPosition.x,
      y: resolvedPosition.y,
    });
    return nodes;
  }, []);
});

const zoneNodeConnectionView = computed(() => {
  const results: Array<{ id: string; path: string; highlighted: boolean }> = [];
  for (const zoneNode of securityZoneNodeView.value.filter((item) => item.assetType === 'security-zone')) {
    for (const deviceId of zoneNode.directDeviceIds) {
      const device = getDeviceById(deviceId);
      if (!device) continue;
      const devicePoint = getDeviceIconCenterPoint(device);
      results.push({
        id: `zone-conn-${zoneNode.id}-${deviceId}`,
        path: `M ${zoneNode.x} ${zoneNode.y} L ${devicePoint.x} ${devicePoint.y}`,
        highlighted: selectedNodeId.value === zoneNode.id || selectedDeviceId.value === deviceId,
      });
    }
  }
  return results;
});

</script>

<template>
  <section ref="pageRootRef" class="policy-change-network-topology-page" @click="closeContextMenu">
    <PageHeader title="网络拓扑" variant="simple">
      <template #breadcrumb>
        <PolicyChangeHeaderBreadcrumb />
      </template>
      <template #actions>
        <PolicyChangeHeaderActions />
        <ElDropdown trigger="click" @command="handlePageManageCommand">
          <ElButton>页面管理<ElIcon class="el-icon--right"><ArrowDown /></ElIcon></ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="security-zone-management">安全域</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <PolicyChangeNetworkTopologyPrototypeDoc />
      </template>
    </PageHeader>

    <PageContent class="policy-change-network-topology-page__content">
      <DeviceTreeLayoutShell
        class="network-topology-layout-shell"
        storage-key="policy-change-network-topology.group-shell"
        :tree-width="280"
        collapse-label="收起拓扑组"
        expand-label="展开拓扑组"
      >
        <template #tree>
          <aside class="network-topology-group-panel">
            <div class="network-topology-group-panel__title-row">
              <span class="network-topology-group-panel__title">拓扑组</span>
              <div class="network-topology-group-panel__icons">
                <ElTooltip content="新增拓扑组" placement="top">
                  <span class="network-topology-group-panel__icon" @click="openGroupDialog('create')">
                    <ElIcon><Plus /></ElIcon>
                  </span>
                </ElTooltip>
                <ElTooltip content="刷新拓扑组" placement="top">
                  <span class="network-topology-group-panel__icon" @click="refreshGroups">
                    <ElIcon><RefreshRight /></ElIcon>
                  </span>
                </ElTooltip>
              </div>
            </div>

            <ElInput
              v-model="groupKeyword"
              size="small"
              clearable
              class="network-topology-group-panel__search"
              placeholder="输入拓扑组名称"
            />

            <div class="network-topology-group-panel__list">
              <button
                v-for="group in displayedGroups"
                :key="group.id"
                type="button"
                class="network-topology-group-panel__item"
                :class="{ 'is-active': selectedGroupId === group.id }"
                @click="selectedGroupId = group.id"
                @contextmenu="openContextMenu($event, 'group', { groupId: group.id })"
              >
                <span class="network-topology-group-panel__item-main">
                  <strong>
                    {{ group.name }}
                    <span v-if="group.isDefault" class="network-topology-group-panel__default-mark" aria-label="默认组">*</span>
                  </strong>
                </span>
                <span class="network-topology-group-panel__item-count">{{ group.devices.length }}</span>
              </button>
              <div v-if="displayedGroups.length === 0" class="network-topology-group-panel__empty">暂无拓扑组</div>
            </div>
          </aside>
        </template>

        <div class="network-topology-workspace">
          <section class="network-topology-toolbar">
            <div class="network-topology-toolbar__editor">
              <div class="network-topology-toolbar__row">
                <ElDropdown @command="openAssetDialog">
                  <ElButton type="primary">
                    <ElIcon><Plus /></ElIcon>
                    添加
                  </ElButton>
                  <template #dropdown>
                    <ElDropdownMenu>
                      <ElDropdownItem command="firewall">防火墙</ElDropdownItem>
                      <ElDropdownItem command="router">路由器</ElDropdownItem>
                      <ElDropdownItem command="load-balancer">负载均衡</ElDropdownItem>
                      <ElDropdownItem command="security-zone">自定义区域</ElDropdownItem>
                    </ElDropdownMenu>
                  </template>
                </ElDropdown>

                <ElRadioGroup v-model="lineStyle" class="network-topology-toolbar__line-style">
                  <ElRadioButton v-for="item in LINE_STYLE_OPTIONS" :key="item.value" :value="item.value">
                    {{ item.label }}
                  </ElRadioButton>
                </ElRadioGroup>

                <div class="network-topology-toolbar__select">
                  <span>更新频率</span>
                  <ElSelect v-model="currentUpdateFrequency" style="width: 116px">
                    <ElOption
                      v-for="item in UPDATE_FREQUENCY_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </ElSelect>
                </div>
              </div>
            </div>
          </section>

          <section ref="canvasRef" class="network-topology-canvas">
            <div class="network-topology-canvas__meta">
              <div class="network-topology-canvas__legend">
                <span class="legend-item">
                  <i class="legend-line legend-line--solid" />
                  实线(直连)
                </span>
                <span class="legend-item">
                  <i class="legend-line legend-line--dashed" />
                  虚线(间接相连)
                </span>
                <span class="legend-item">
                  <i class="legend-node legend-node--security-zone" />
                  安全域节点
                </span>
                <span class="legend-item">
                  <i class="legend-node legend-node--subnet" />
                  子网节点
                </span>
                <ElTooltip
                  placement="bottom"
                  content="实线(直连)：A设备的下一跳地址与B设备某个出接口所在网段命中，则A设备该路由的接口目标网段作为中间子网。虚线(间接相连)：A设备路由a的下一跳落在B设备路由b的目标网段，且b路由下一跳又落在a路由目标网段，则a路由的接口目标网段作为中间子网。"
                >
                  <ElIcon class="network-topology-canvas__info"><InfoFilled /></ElIcon>
                </ElTooltip>
              </div>
              <div class="network-topology-canvas__actions">
                <span>最新更新时间：{{ currentUpdatedAt }}</span>
                <ElButton text type="primary" @click="refreshTopology">
                  <ElIcon><RefreshRight /></ElIcon>
                  刷新拓扑
                </ElButton>
              </div>
            </div>

            <div class="network-topology-canvas__surface" @mousedown.self="clearZoneSelection">
              <svg class="network-topology-canvas__lines" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path
                  v-for="line in autoConnectionView"
                  :key="line.id"
                  :d="line.path"
                  class="network-topology-canvas__auto-line"
                  :class="{ 'is-dashed': !line.direct, 'is-highlighted': line.highlighted }"
                  @mouseenter="setHoveredAutoConnection(line.id)"
                  @mouseleave="setHoveredAutoConnection(null)"
                />
                <path
                  v-for="line in manualConnectionView"
                  :key="line.id"
                  :d="line.path"
                  class="network-topology-canvas__manual-line"
                  @contextmenu="openContextMenu($event, 'line', { lineId: line.id })"
                />
                <path
                  v-for="conn in zoneNodeConnectionView"
                  :key="conn.id"
                  :d="conn.path"
                  class="network-topology-canvas__zone-conn-line"
                  :class="{ 'is-highlighted': conn.highlighted }"
                />
              </svg>

              <div
                v-for="label in hoveredAutoConnectionLabels"
                :key="label.id"
                class="network-topology-canvas__line-label"
                :style="{ left: `${label.x}%`, top: `${label.y}%` }"
              >
                {{ label.text }}
              </div>

              <div
                v-for="zone in selectedGroup?.zones ?? []"
                :key="zone.id"
                class="network-topology-zone"
                :class="{ 'is-readonly': zone.readonly, 'is-selected': selectedZoneId === zone.id }"
                :style="{
                  left: `${zone.x}%`,
                  top: `${zone.y}%`,
                  width: `${zone.width}%`,
                  height: `${zone.height}%`,
                  zIndex: 1,
                }"
                @click.stop="selectZone(zone.id)"
                @mousedown.stop="startZoneMove($event, zone.id)"
                @contextmenu="openContextMenu($event, 'zone', { zoneId: zone.id })"
              >
                <div class="network-topology-zone__header">
                  <strong>{{ zone.name }}</strong>
                </div>
              </div>

              <button
                v-for="device in selectedGroup?.devices ?? []"
                :key="device.id"
                class="network-topology-device"
                :class="[
                  deviceTone(device.kind),
                  {
                    'is-pending-line': pendingLineSourceId === device.id,
                    'is-selected': selectedDeviceId === device.id,
                    'is-related': highlightedDeviceIds.has(device.id),
                  },
                ]"
                :style="{ left: `${device.x}%`, top: `${device.y}%` }"
                type="button"
                @click.stop="selectDevice(device.id)"
                @mousedown.stop="startDeviceDrag($event, device.id)"
                @contextmenu="openContextMenu($event, 'device', { deviceId: device.id })"
              >
                <span class="network-topology-device__connection-shell">
                  <span
                    v-for="anchor in DEVICE_ANCHORS"
                    :key="anchor.key"
                    class="network-topology-device__anchor"
                    :class="anchor.className"
                    @mousedown.stop.prevent
                    @click.stop.prevent="connectDeviceAnchor(device.id, anchor.key)"
                  />
                  <span class="network-topology-device__icon-wrap">
                    <img class="network-topology-device__icon" :src="deviceIconUrl(device.kind)" :alt="labelForDeviceKind(device.kind)" />
                  </span>
                </span>
                <strong>{{ device.name }}</strong>
                <small>{{ device.ip }}</small>
              </button>

              <div
                v-for="szNode in securityZoneNodeView"
                :key="szNode.id"
                class="network-topology-security-zone-node"
                :class="{
                  'is-highlighted': highlightedSecurityZoneNodeIds.has(szNode.id),
                  'is-subnet': szNode.assetType === 'subnet',
                }"
                :style="{ left: `${szNode.x}%`, top: `${szNode.y}%` }"
                @mousedown.stop="startSecurityZoneNodeDrag($event, szNode.id)"
              >
                <span class="network-topology-security-zone-node__icon">◎</span>
                <span class="network-topology-security-zone-node__meta">
                  <span v-if="szNode.name" class="network-topology-security-zone-node__name">{{ szNode.name }}</span>
                  <span class="network-topology-security-zone-node__addr">{{ szNode.address }}</span>
                </span>
              </div>

              <div v-if="!(selectedGroup?.devices.length ?? 0)" class="network-topology-canvas__empty">
                当前拓扑组还没有设备，先从编辑区添加防火墙、路由器、负载均衡或自定义区域。
              </div>
            </div>
          </section>
        </div>
      </DeviceTreeLayoutShell>

      <div
        v-if="contextMenuVisible && contextMenuKind === 'group'"
        ref="groupMenuRef"
        class="network-topology-context-menu"
        :style="{ left: `${menuPosition.x}px`, top: `${menuPosition.y}px` }"
        @click.stop
      >
        <button type="button" @click="openGroupDialog('edit', topologyGroups.find((item) => item.id === contextTarget.groupId))">
          编辑
        </button>
        <button type="button" @click="deleteGroup(contextTarget.groupId)">删除</button>
      </div>

      <div
        v-if="contextMenuVisible && contextMenuKind === 'device'"
        ref="deviceMenuRef"
        class="network-topology-context-menu"
        :style="{ left: `${menuPosition.x}px`, top: `${menuPosition.y}px` }"
        @click.stop
      >
        <button type="button" @click="goPolicyManagement">策略管理</button>
        <button type="button" @click="goZoneManagement">区域管理</button>
        <button type="button" @click="removeDevice(contextTarget.deviceId)">移除设备</button>
      </div>

      <div
        v-if="contextMenuVisible && contextMenuKind === 'zone'"
        ref="zoneMenuRef"
        class="network-topology-context-menu"
        :style="{ left: `${menuPosition.x}px`, top: `${menuPosition.y}px` }"
        @click.stop
      >
        <button type="button" @click="openZoneDialog(contextTarget.zoneId)">编辑</button>
        <button type="button" @click="deleteZone(contextTarget.zoneId)">删除</button>
      </div>

      <div
        v-if="contextMenuVisible && contextMenuKind === 'line'"
        ref="lineMenuRef"
        class="network-topology-context-menu"
        :style="{ left: `${menuPosition.x}px`, top: `${menuPosition.y}px` }"
        @click.stop
      >
        <button type="button" @click="removeManualLine(contextTarget.lineId)">删除</button>
      </div>
    </PageContent>

    <ElDialog v-model="assetDialogVisible" width="720px" :title="assetDialogType === 'security-zone' ? '选择安全域' : `选择${labelForDeviceKind(assetDialogType as DeviceKind)}`">
      <div class="network-topology-dialog__toolbar">
        <ElInput v-model="assetDialogKeyword" placeholder="输入名称/IP/备注搜索" clearable />
      </div>
      <ElCheckboxGroup v-model="assetDialogSelectedIds" class="network-topology-dialog__asset-list">
        <label
          v-for="item in candidateAssets"
          :key="item.id"
          class="network-topology-dialog__asset-item"
        >
          <ElCheckbox :value="item.id">
            <span class="network-topology-dialog__asset-name">{{ item.name }}</span>
            <span v-if="'ip' in item">{{ item.ip }}</span>
            <span v-else>{{ item.address }}</span>
          </ElCheckbox>
          <small>{{ item.remark }}</small>
        </label>
      </ElCheckboxGroup>
      <template #footer>
        <ElButton @click="assetDialogVisible = false">取消</ElButton>
        <ElButton type="primary" :disabled="!assetDialogSelectedIds.length" @click="confirmAssetSelection">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="groupDialogVisible" width="480px" :title="groupDialogMode === 'create' ? '新增拓扑组' : '编辑拓扑组'">
      <ElForm label-width="80px">
        <ElFormItem label="名称">
          <ElInput v-model="groupForm.name" maxlength="32" show-word-limit />
        </ElFormItem>
        <ElFormItem label="默认组">
          <ElRadioGroup v-model="groupForm.isDefault">
            <ElRadio :value="true">是</ElRadio>
            <ElRadio :value="false">否</ElRadio>
          </ElRadioGroup>
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="groupForm.remark" type="textarea" :rows="3" maxlength="100" show-word-limit />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="groupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitGroupDialog">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="zoneDialogVisible" width="520px" title="编辑安全域" @close="cancelZoneDialog">
      <ElForm label-width="80px">
        <ElFormItem label="名称">
          <ElInput v-model="zoneForm.name" maxlength="32" show-word-limit />
        </ElFormItem>
        <ElFormItem label="关联设备">
          <ElInput
            :model-value="zoneLinkedDeviceSummary"
            readonly
            placeholder="请选择关联设备"
            class="network-topology-zone-dialog__linked-input"
            @click="openZoneDeviceDialog"
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="cancelZoneDialog">取消</ElButton>
        <ElButton type="primary" @click="submitZoneDialog">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="zoneDeviceDialogVisible" width="720px" title="选择关联设备">
      <ElTable :data="zoneDeviceRows" style="width: 100%" max-height="420">
        <ElTableColumn label="选择" width="76">
          <template #default="{ row }">
            <ElCheckbox
              :model-value="zoneDeviceDraftIds.includes(row.id)"
              :disabled="!isZoneDeviceSelectable(row)"
              @change="toggleZoneDeviceSelection(row.id)"
            />
          </template>
        </ElTableColumn>
        <ElTableColumn prop="model" label="型号" min-width="140" />
        <ElTableColumn prop="name" label="名称" min-width="180" />
        <ElTableColumn prop="ip" label="IP" min-width="160" />
      </ElTable>
      <template #footer>
        <ElButton @click="zoneDeviceDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmZoneDeviceDialog">确定</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.policy-change-network-topology-page {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
}

.policy-change-network-topology-page__content {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.network-topology-layout-shell {
  flex: 1;
  min-height: 720px;
}

.network-topology-workspace {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
}

.network-topology-toolbar,
.network-topology-canvas,
.network-topology-group-panel {
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.94));
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.04);
}

.network-topology-group-panel {
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 8px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
}

.network-topology-group-panel__title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.network-topology-group-panel__title {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
}

.network-topology-group-panel__icons {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.network-topology-group-panel__icon {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--el-text-color-secondary);
}

.network-topology-group-panel__icon:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.network-topology-group-panel__search {
  margin-bottom: 8px;
}

.network-topology-group-panel__list {
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.network-topology-group-panel__item {
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular);
  padding: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}

.network-topology-group-panel__item:hover {
  background: var(--el-fill-color-light);
}

.network-topology-group-panel__item.is-active {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary-dark-2);
}

.network-topology-group-panel__item-main {
  display: grid;
  min-width: 0;
  text-align: left;
}

.network-topology-group-panel__item-main strong {
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.network-topology-group-panel__default-mark {
  color: #d97706;
  font-size: 14px;
  line-height: 1;
}

.network-topology-group-panel__item-count {
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
}

.network-topology-group-panel__empty {
  padding: 12px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.network-topology-toolbar {
  padding: 14px 16px;
}

.network-topology-toolbar__editor {
  display: grid;
  gap: 10px;
}

.network-topology-toolbar__row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.network-topology-toolbar__select {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  height: 32px;
  border-radius: 8px;
  background: rgba(241, 245, 249, 0.9);
  color: #475569;
  font-size: 13px;
}

.network-topology-toolbar__line-style {
  display: inline-flex;
  align-items: center;
}

.network-topology-canvas {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 14px 14px 12px;
}

.network-topology-canvas__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.network-topology-canvas__legend,
.network-topology-canvas__actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  color: #475569;
  font-size: 13px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend-line {
  width: 28px;
  border-top: 2px solid #2563eb;
}

.legend-line--dashed {
  border-top-style: dashed;
}

.legend-node {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  border: 2px solid #64748b;
  background: rgba(255, 255, 255, 0.92);
  box-sizing: border-box;
}

.legend-node--security-zone {
  border-color: #64748b;
}

.legend-node--subnet {
  border-color: #1d4ed8;
}

.network-topology-canvas__info {
  color: #94a3b8;
}

.network-topology-canvas__surface {
  position: relative;
  flex: 1;
  min-height: 560px;
  overflow: hidden;
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background:
    radial-gradient(circle at top left, rgba(14, 165, 233, 0.14), transparent 28%),
    radial-gradient(circle at right 20%, rgba(37, 99, 235, 0.08), transparent 20%),
    linear-gradient(180deg, rgba(248, 250, 252, 0.92), rgba(241, 245, 249, 0.98));
}

.network-topology-canvas__lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.network-topology-canvas__auto-line,
.network-topology-canvas__manual-line {
  fill: none;
  stroke-width: 0.48;
  vector-effect: non-scaling-stroke;
}

.network-topology-canvas__auto-line {
  stroke: #334155;
  pointer-events: stroke;
}

.network-topology-canvas__auto-line.is-highlighted {
  stroke: #f59e0b;
  stroke-width: 0.56;
}

.network-topology-canvas__auto-line.is-dashed {
  stroke-dasharray: 1.4 0.9;
}

.network-topology-canvas__line-label {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.82);
  color: #f8fafc;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
  z-index: 4;
}

.network-topology-canvas__manual-line {
  stroke: #0d6657;
  pointer-events: stroke;
  cursor: context-menu;
}

.network-topology-canvas__zone-conn-line {
  fill: none;
  stroke: #334155;
  stroke-width: 0.4;
  stroke-dasharray: 1.2 0.8;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}

.network-topology-canvas__zone-conn-line.is-highlighted {
  stroke: #f59e0b;
  stroke-width: 0.54;
  stroke-dasharray: none;
}

.network-topology-security-zone-node {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  background: transparent;
  box-shadow: none;
  pointer-events: auto;
  z-index: 5;
  text-align: center;
  cursor: move;
}

.network-topology-security-zone-node__meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
}

.network-topology-security-zone-node.is-highlighted {
  z-index: 6;
}

.network-topology-security-zone-node__icon {
  font-size: 16px;
  line-height: 1;
  color: #64748b;
  position: relative;
  z-index: 1;
}

.network-topology-security-zone-node.is-subnet .network-topology-security-zone-node__icon {
  color: #1d4ed8;
}

.network-topology-security-zone-node.is-highlighted .network-topology-security-zone-node__icon {
  color: #f59e0b;
  text-shadow: 0 0 8px rgba(245, 158, 11, 0.35);
}

.network-topology-security-zone-node__name {
  font-size: 12px;
  font-weight: 600;
  color: #374151;
  white-space: nowrap;
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.network-topology-security-zone-node__addr {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
}

.network-topology-security-zone-node.is-highlighted .network-topology-security-zone-node__name,
.network-topology-security-zone-node.is-highlighted .network-topology-security-zone-node__addr {
  color: #b45309;
}

.network-topology-zone {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 16px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: rgba(186, 230, 253, 0.3);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.36);
  cursor: move;
}

.network-topology-zone.is-selected {
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.36),
    0 0 0 2px rgba(2, 132, 199, 0.28);
}

.network-topology-zone.is-readonly {
  border-style: dashed;
  background: rgba(186, 230, 253, 0.2);
}

.network-topology-zone__header {
  display: flex;
  align-items: center;
  font-size: 12px;
  color: #0f172a;
}

.network-topology-zone__header strong {
  font-size: 13px;
}

.network-topology-context-menu button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.network-topology-device {
  position: absolute;
  z-index: 2;
  transform: translate(-50%, -50%);
  display: grid;
  justify-items: center;
  gap: 6px;
  width: 118px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: move;
}

.network-topology-device__connection-shell {
  position: relative;
  width: 86px;
  height: 86px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.network-topology-device__anchor {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.96);
  border: 2px solid rgba(255, 255, 255, 0.96);
  box-shadow: 0 0 0 1px rgba(15, 118, 110, 0.16);
  cursor: crosshair;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.network-topology-device__anchor.is-top {
  top: 6px;
  left: 50%;
  transform: translate(-50%, -50%);
}

.network-topology-device__anchor.is-right {
  top: 50%;
  right: 6px;
  transform: translate(50%, -50%);
}

.network-topology-device__anchor.is-bottom {
  bottom: 6px;
  left: 50%;
  transform: translate(-50%, 50%);
}

.network-topology-device__anchor.is-left {
  top: 50%;
  left: 6px;
  transform: translate(-50%, -50%);
}

.network-topology-device:hover .network-topology-device__anchor,
.network-topology-device.is-pending-line .network-topology-device__anchor {
  opacity: 1;
  pointer-events: auto;
}

.network-topology-device strong {
  font-size: 14px;
  line-height: 1.2;
  color: #0f172a;
  text-align: center;
}

.network-topology-device span,
.network-topology-device small {
  color: #475569;
  text-align: center;
}

.network-topology-device__icon-wrap {
  width: 74px;
  height: 74px;
  padding: 10px;
  border-radius: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(148, 163, 184, 0.22);
  box-shadow: 0 14px 26px rgba(15, 23, 42, 0.08);
}

.network-topology-device__icon {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.network-topology-device small {
  font-size: 12px;
  line-height: 1.2;
}

.network-topology-device.is-firewall .network-topology-device__icon-wrap {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(254, 242, 242, 0.96));
  border-color: rgba(239, 68, 68, 0.22);
}

.network-topology-device.is-router .network-topology-device__icon-wrap {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(239, 246, 255, 0.96));
  border-color: rgba(59, 130, 246, 0.22);
}

.network-topology-device.is-load-balancer .network-topology-device__icon-wrap {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(236, 254, 255, 0.96));
  border-color: rgba(14, 165, 233, 0.24);
}

.network-topology-device.is-pending-line {
  z-index: 6;
}

.network-topology-device.is-selected {
  z-index: 7;
}

.network-topology-device.is-related {
  z-index: 7;
}

.network-topology-device.is-pending-line .network-topology-device__icon-wrap {
  box-shadow:
    0 0 0 3px rgba(15, 118, 110, 0.22),
    0 14px 26px rgba(15, 23, 42, 0.08);
}

.network-topology-device.is-selected .network-topology-device__icon-wrap {
  box-shadow:
    0 0 0 4px rgba(245, 158, 11, 0.24),
    0 14px 26px rgba(15, 23, 42, 0.08);
  border-color: rgba(245, 158, 11, 0.72);
}

.network-topology-device.is-related .network-topology-device__icon-wrap {
  box-shadow:
    0 0 0 3px rgba(245, 158, 11, 0.18),
    0 14px 26px rgba(15, 23, 42, 0.08);
  border-color: rgba(245, 158, 11, 0.52);
}

.network-topology-device.is-selected strong,
.network-topology-device.is-selected small {
  color: #92400e;
}

.network-topology-device.is-related strong,
.network-topology-device.is-related small {
  color: #b45309;
}

.network-topology-canvas__empty {
  position: absolute;
  inset: 50% auto auto 50%;
  transform: translate(-50%, -50%);
  padding: 16px 20px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.92);
  color: #64748b;
  box-shadow: 0 12px 24px rgba(15, 23, 42, 0.06);
}

.network-topology-context-menu {
  position: absolute;
  z-index: 12;
  display: grid;
  min-width: 148px;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
}

.network-topology-context-menu button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 9px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #0f172a;
  text-align: left;
}

.network-topology-context-menu button:hover {
  background: rgba(241, 245, 249, 0.9);
}

.network-topology-dialog__toolbar {
  margin-bottom: 12px;
}

.network-topology-dialog__asset-list {
  display: grid;
  gap: 10px;
  max-height: 420px;
  overflow: auto;
}

.network-topology-dialog__asset-item {
  display: grid;
  gap: 6px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(248, 250, 252, 0.82);
}

.network-topology-dialog__asset-name {
  margin-right: 8px;
  font-weight: 600;
  color: #0f172a;
}

.network-topology-dialog__asset-item small {
  color: #64748b;
}

.network-topology-zone-dialog__linked-input {
  cursor: pointer;
}

.network-topology-zone-dialog__linked-input :deep(.el-input__wrapper) {
  cursor: pointer;
}

.network-topology-zone-dialog__linked-input :deep(.el-input__inner) {
  cursor: pointer;
}

@media (max-width: 900px) {
  .network-topology-canvas__meta {
    flex-direction: column;
    align-items: flex-start;
  }

  .network-topology-device {
    width: 96px;
  }

  .network-topology-device__icon-wrap {
    width: 64px;
    height: 64px;
  }
}
</style>