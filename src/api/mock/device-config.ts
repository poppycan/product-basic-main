/**
 * 设备配置页 — Mock 数据
 * 覆盖设备树（含防火墙 / 路由交换 / 负载均衡 / 其它 四类设备）、
 * 顶部配置摘要、以及按设备类型显隐的配置 Tab 示例数据。
 */
import type { DeviceGroup, FirewallDevice } from '@/types/security-policy';
import type { InterfaceRouteRow } from '@/api/mock/device-interface-route';
import type {
  DeviceConfigDevice,
  DeviceConfigSummary,
  DeviceConfigRow,
  ObjectRow,
} from '@/types/device-config';

const TS = '2026-09-08 ';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 生成相对当前时间偏移指定分钟数的 'YYYY-MM-DD HH:mm'（用于演示「分钟前/小时前/天前」的相对时间多样性） */
function minutesAgo(minutes: number): string {
  const d = new Date(Date.now() - minutes * 60000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 设备清单（按左侧树分组组织） */
export const mockDeviceConfigDevices: DeviceConfigDevice[] = [
  {
    id: 'fw-cfg-1',
    name: 'FG-101C',
    ip: '10.0.1.101',
    deviceType: 'firewall',
    brand: '华为',
    model: 'USG9580',
    groupId: 'group-east',
    groupName: '华东区',
  },
  {
    id: 'fw-cfg-2',
    name: 'FW-IMPORT-01',
    ip: '172.16.0.88',
    deviceType: 'firewall',
    brand: '深信服',
    model: 'AF-2000',
    groupId: 'group-import',
    groupName: '配置导入设备',
  },
  {
    id: 'rs-cfg-1',
    name: 'SW-201',
    ip: '172.16.0.20',
    deviceType: 'router-switch',
    brand: '华为',
    model: 'S12700',
    groupId: 'group-core',
    groupName: '核心区设备组',
  },
  {
    id: 'lb-cfg-1',
    name: 'LB-301',
    ip: '192.168.30.7',
    deviceType: 'load-balancer',
    brand: 'F5',
    model: 'BIG-IP LTM',
    groupId: '',
    groupName: '',
  },
  {
    id: 'ot-cfg-1',
    name: 'X-OTHER-1',
    ip: '10.10.10.9',
    deviceType: 'other',
    brand: '其它',
    model: '未知',
    groupId: '',
    groupName: '',
  },
];

function toTreeNode(d: DeviceConfigDevice): FirewallDevice {
  return {
    id: d.id,
    name: d.name,
    ip: d.ip,
    model: d.model,
    deviceType: d.deviceType,
    brand: d.brand,
    enabled: true,
    policyTotal: 0,
    problemCount: 0,
  };
}

/** 左侧设备树 */
export const mockDeviceConfigTree: DeviceGroup[] = [
  {
    id: 'group-east',
    name: '华东区',
    children: [toTreeNode(mockDeviceConfigDevices[0]!)],
  },
  {
    id: 'group-import',
    name: '配置导入设备',
    children: [toTreeNode(mockDeviceConfigDevices[1]!)],
  },
  {
    id: 'group-core',
    name: '核心区设备组',
    children: [toTreeNode(mockDeviceConfigDevices[2]!)],
  },
];

/** 无组设备（原「默认组」设备，删除默认组后仅挂载「设备类型 → 厂商」维度） */
export const mockDeviceConfigUngrouped: FirewallDevice[] = [
  toTreeNode(mockDeviceConfigDevices[3]!),
  toTreeNode(mockDeviceConfigDevices[4]!),
];

/** 顶部配置摘要（按设备 ID） */
export const mockDeviceConfigSummaries: Record<string, DeviceConfigSummary> = {
  'fw-cfg-1': {
    deviceId: 'fw-cfg-1',
    configSize: '22.85 KB',
    configLines: '823 行',
    parseTime: '106 ms',
    saveTime: '58 ms',
    parseSuccess: true,
    lastCollectTime: minutesAgo(12),
    lastParseTime: minutesAgo(11),
    parseItems: [
      { key: '区域', value: '3' },
      { key: '路由', value: '45' },
      { key: 'NAT', value: '8' },
      { key: 'IP对象', value: '12' },
      { key: '服务对象', value: '26' },
      { key: '时间对象', value: '4' },
      { key: '应用对象', value: '6' },
      { key: '安全策略', value: '152' },
      { key: 'ACL', value: '21' },
    ],
  },
  'fw-cfg-2': {
    deviceId: 'fw-cfg-2',
    configSize: '8.42 KB',
    configLines: '316 行',
    parseTime: '62 ms',
    saveTime: '35 ms',
    parseSuccess: true,
    lastCollectTime: minutesAgo(200),
    lastParseTime: minutesAgo(199),
    parseItems: [
      { key: '区域', value: '2' },
      { key: '路由', value: '12' },
      { key: 'NAT', value: '3' },
      { key: 'IP对象', value: '6' },
      { key: '服务对象', value: '14' },
      { key: '时间对象', value: '2' },
      { key: '应用对象', value: '3' },
      { key: '安全策略', value: '45' },
      { key: 'ACL', value: '8' },
    ],
  },
  'rs-cfg-1': {
    deviceId: 'rs-cfg-1',
    configSize: '15.30 KB',
    configLines: '540 行',
    parseTime: '88 ms',
    saveTime: '41 ms',
    parseSuccess: true,
    lastCollectTime: minutesAgo(345),
    lastParseTime: minutesAgo(344),
    parseItems: [
      { key: '路由', value: '66' },
      { key: 'NAT', value: '5' },
      { key: 'IP对象', value: '18' },
      { key: '服务对象', value: '9' },
      { key: 'ACL', value: '21' },
    ],
  },
  'lb-cfg-1': {
    deviceId: 'lb-cfg-1',
    configSize: '11.06 KB',
    configLines: '402 行',
    parseTime: '73 ms',
    saveTime: '39 ms',
    parseSuccess: true,
    lastCollectTime: minutesAgo(3180),
    lastParseTime: minutesAgo(3179),
    parseItems: [
      { key: '路由', value: '8' },
      { key: 'NAT', value: '2' },
      { key: 'IP对象', value: '10' },
      { key: '服务对象', value: '7' },
      { key: 'VS', value: '6' },
      { key: 'Pool', value: '4' },
    ],
  },
  'ot-cfg-1': {
    deviceId: 'ot-cfg-1',
    configSize: '5.12 KB',
    configLines: '188 行',
    parseTime: '',
    saveTime: '',
    parseSuccess: false,
    failReason: '配置解析失败：无法识别的设备类型，或配置文件格式不兼容，请检查解析配置。',
    lastCollectTime: minutesAgo(10380),
    lastParseTime: '—',
    parseItems: [],
  },
};

/* ==================== 区域（仅防火墙） ==================== */

export const mockZoneRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'z-1-1',
      deviceId: 'fw-cfg-1',
      name: 'trust',
      type: 'L3',
      interfaceName: 'GE0/0/1',
      desc: '内网可信区',
      policyCount: 120,
      updatedAt: TS + '09:31',
    },
    {
      id: 'z-1-2',
      deviceId: 'fw-cfg-1',
      name: 'untrust',
      type: 'L3',
      interfaceName: 'GE0/0/2',
      desc: '外网不可信区',
      policyCount: 32,
      updatedAt: TS + '09:31',
    },
    {
      id: 'z-1-3',
      deviceId: 'fw-cfg-1',
      name: 'dmz',
      type: 'L3',
      interfaceName: 'GE0/0/3',
      desc: '服务器区',
      policyCount: 18,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'z-2-1',
      deviceId: 'fw-cfg-2',
      name: 'trust',
      type: 'L2',
      interfaceName: 'eth1',
      desc: '内网可信区',
      policyCount: 35,
      updatedAt: TS + '08:10',
    },
    {
      id: 'z-2-2',
      deviceId: 'fw-cfg-2',
      name: 'untrust',
      type: 'L2',
      interfaceName: 'eth2',
      desc: '外网不可信区',
      policyCount: 10,
      updatedAt: TS + '08:10',
    },
  ],
};

/* ==================== 安全策略（仅防火墙） ==================== */

export const mockSecurityPolicyRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'sp-1-1',
      deviceId: 'fw-cfg-1',
      name: '允许办公网访问服务器',
      srcZone: 'trust',
      dstZone: 'dmz',
      srcAddr: '192.168.10.0/24',
      dstAddr: '10.0.3.0/24',
      service: 'TCP-80/443',
      action: 'allow',
      status: 'enabled',
      priority: 1,
      updatedAt: TS + '09:31',
    },
    {
      id: 'sp-1-2',
      deviceId: 'fw-cfg-1',
      name: '禁止外网访问管理口',
      srcZone: 'untrust',
      dstZone: 'trust',
      srcAddr: 'any',
      dstAddr: '10.0.1.0/24',
      service: 'TCP-22',
      action: 'deny',
      status: 'enabled',
      priority: 2,
      updatedAt: TS + '09:31',
    },
    {
      id: 'sp-1-3',
      deviceId: 'fw-cfg-1',
      name: '临时放行测试网段',
      srcZone: 'trust',
      dstZone: 'untrust',
      srcAddr: '192.168.99.0/24',
      dstAddr: 'any',
      service: 'any',
      action: 'allow',
      status: 'disabled',
      priority: 3,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'sp-2-1',
      deviceId: 'fw-cfg-2',
      name: '内网访问互联网',
      srcZone: 'trust',
      dstZone: 'untrust',
      srcAddr: '172.16.0.0/16',
      dstAddr: 'any',
      service: 'any',
      action: 'allow',
      status: 'enabled',
      priority: 1,
      updatedAt: TS + '08:10',
    },
  ],
};

/* ==================== NAT策略（全部类型） ==================== */

export const mockNatRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'n-1-1',
      deviceId: 'fw-cfg-1',
      name: '服务器出口源NAT',
      type: 'src-nat',
      srcZone: 'trust',
      dstZone: 'untrust',
      srcAddr: '10.0.3.0/24',
      dstAddr: 'any',
      natAddr: '203.0.113.10',
      natPort: '—',
      updatedAt: TS + '09:31',
    },
    {
      id: 'n-1-2',
      deviceId: 'fw-cfg-1',
      name: '网站目的NAT',
      type: 'dst-nat',
      srcZone: 'untrust',
      dstZone: 'dmz',
      srcAddr: 'any',
      dstAddr: '203.0.113.20',
      natAddr: '10.0.3.5',
      natPort: '80',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'n-2-1',
      deviceId: 'fw-cfg-2',
      name: '办公网源NAT',
      type: 'src-nat',
      srcZone: 'trust',
      dstZone: 'untrust',
      srcAddr: '172.16.0.0/16',
      dstAddr: 'any',
      natAddr: '198.51.100.5',
      natPort: '—',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'n-3-1',
      deviceId: 'rs-cfg-1',
      name: 'NAT-出口转换',
      type: 'src-nat',
      srcZone: '-',
      dstZone: '-',
      srcAddr: '172.16.0.0/16',
      dstAddr: 'any',
      natAddr: '203.0.113.1',
      natPort: '—',
      updatedAt: TS + '11:06',
    },
  ],
  'lb-cfg-1': [
    {
      id: 'n-4-1',
      deviceId: 'lb-cfg-1',
      name: 'VS源地址转换',
      type: 'src-nat',
      srcZone: '-',
      dstZone: '-',
      srcAddr: 'any',
      dstAddr: '192.168.30.7',
      natAddr: '192.168.30.7',
      natPort: '—',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== ACL策略（除负载均衡外） ==================== */

export const mockAclRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'a-1-1',
      deviceId: 'fw-cfg-1',
      name: 'ACL-2000',
      direction: 'in',
      action: 'deny',
      srcAddr: '10.99.0.0/16',
      dstAddr: 'any',
      protocol: 'TCP',
      port: 'any',
      interfaceName: 'GE0/0/1',
      updatedAt: TS + '09:31',
    },
    {
      id: 'a-1-2',
      deviceId: 'fw-cfg-1',
      name: 'ACL-2001',
      direction: 'out',
      action: 'allow',
      srcAddr: '10.0.3.0/24',
      dstAddr: 'any',
      protocol: 'TCP',
      port: '443',
      interfaceName: 'GE0/0/2',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'a-2-1',
      deviceId: 'fw-cfg-2',
      name: 'ACL-3000',
      direction: 'in',
      action: 'allow',
      srcAddr: 'any',
      dstAddr: '172.16.0.88',
      protocol: 'TCP',
      port: '22',
      interfaceName: 'eth1',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'a-3-1',
      deviceId: 'rs-cfg-1',
      name: 'ACL-3001',
      direction: 'in',
      action: 'deny',
      srcAddr: '10.99.0.0/16',
      dstAddr: 'any',
      protocol: 'IP',
      port: 'any',
      interfaceName: 'Vlanif10',
      updatedAt: TS + '11:06',
    },
    {
      id: 'a-3-2',
      deviceId: 'rs-cfg-1',
      name: 'ACL-3002',
      direction: 'out',
      action: 'allow',
      srcAddr: '172.16.0.0/16',
      dstAddr: 'any',
      protocol: 'TCP',
      port: '8080',
      interfaceName: 'Vlanif20',
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== pool（仅负载均衡） ==================== */

export const mockPoolRows: Record<string, DeviceConfigRow[]> = {
  'lb-cfg-1': [
    {
      id: 'p-4-1',
      deviceId: 'lb-cfg-1',
      name: 'web_pool',
      memberIp: '10.0.3.11',
      memberPort: '80',
      weight: 5,
      healthCheck: 'HTTP GET /health',
      status: 'up',
      updatedAt: TS + '15:41',
    },
    {
      id: 'p-4-2',
      deviceId: 'lb-cfg-1',
      name: 'web_pool',
      memberIp: '10.0.3.12',
      memberPort: '80',
      weight: 3,
      healthCheck: 'HTTP GET /health',
      status: 'up',
      updatedAt: TS + '15:41',
    },
    {
      id: 'p-4-3',
      deviceId: 'lb-cfg-1',
      name: 'api_pool',
      memberIp: '10.0.3.21',
      memberPort: '8080',
      weight: 2,
      healthCheck: 'TCP',
      status: 'down',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== VS（仅负载均衡） ==================== */

export const mockVsRows: Record<string, DeviceConfigRow[]> = {
  'lb-cfg-1': [
    {
      id: 'v-4-1',
      deviceId: 'lb-cfg-1',
      name: 'vs-web-80',
      protocol: 'TCP',
      vip: '203.0.113.20:80',
      algorithm: '轮询',
      poolName: 'web_pool',
      status: 'enabled',
      updatedAt: TS + '15:41',
    },
    {
      id: 'v-4-2',
      deviceId: 'lb-cfg-1',
      name: 'vs-api-8080',
      protocol: 'TCP',
      vip: '203.0.113.21:8080',
      algorithm: '加权最少连接',
      poolName: 'api_pool',
      status: 'enabled',
      updatedAt: TS + '15:41',
    },
    {
      id: 'v-4-3',
      deviceId: 'lb-cfg-1',
      name: 'vs-udp-53',
      protocol: 'UDP',
      vip: '203.0.113.22:53',
      algorithm: '轮询',
      poolName: 'dns_pool',
      status: 'disabled',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== 路由（防火墙 + 路由交换） ==================== */

export const mockRouteRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'rt-1-1',
      deviceId: 'fw-cfg-1',
      name: '默认路由',
      dstNetwork: '0.0.0.0/0',
      nextHop: '203.0.113.1',
      outInterface: 'GE0/0/2',
      protocol: 'static',
      priority: 60,
      metric: 0,
      updatedAt: TS + '09:31',
    },
    {
      id: 'rt-1-2',
      deviceId: 'fw-cfg-1',
      name: '内网核心',
      dstNetwork: '10.2.0.0/16',
      nextHop: '10.0.1.1',
      outInterface: 'GE0/0/1',
      protocol: 'ospf',
      priority: 10,
      metric: 2,
      updatedAt: TS + '09:31',
    },
    {
      id: 'rt-1-3',
      deviceId: 'fw-cfg-1',
      name: 'DMZ直连',
      dstNetwork: '10.0.3.0/24',
      nextHop: '—',
      outInterface: 'GE0/0/3',
      protocol: 'direct',
      priority: 0,
      metric: 0,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'rt-2-1',
      deviceId: 'fw-cfg-2',
      name: '默认路由',
      dstNetwork: '0.0.0.0/0',
      nextHop: '198.51.100.1',
      outInterface: 'eth2',
      protocol: 'static',
      priority: 60,
      metric: 0,
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'rt-3-1',
      deviceId: 'rs-cfg-1',
      name: '默认路由',
      dstNetwork: '0.0.0.0/0',
      nextHop: '172.16.0.254',
      outInterface: 'Vlanif10',
      protocol: 'static',
      priority: 60,
      metric: 0,
      updatedAt: TS + '11:06',
    },
    {
      id: 'rt-3-2',
      deviceId: 'rs-cfg-1',
      name: '核心互联',
      dstNetwork: '10.10.0.0/16',
      nextHop: '172.16.20.1',
      outInterface: 'Vlanif20',
      protocol: 'bgp',
      priority: 20,
      metric: 0,
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== 虚系统（仅防火墙） ==================== */

export const mockVsysRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'vsys-1-1',
      deviceId: 'fw-cfg-1',
      name: 'root',
      vsysId: 'root',
      desc: '根系统',
      interfaceCount: 3,
      policyCount: 152,
      updatedAt: TS + '09:31',
    },
    {
      id: 'vsys-1-2',
      deviceId: 'fw-cfg-1',
      name: 'vsys-a',
      vsysId: '1',
      desc: '业务A虚系统',
      interfaceCount: 2,
      policyCount: 45,
      updatedAt: TS + '09:31',
    },
    {
      id: 'vsys-1-3',
      deviceId: 'fw-cfg-1',
      name: 'vsys-b',
      vsysId: '2',
      desc: '业务B虚系统',
      interfaceCount: 1,
      policyCount: 12,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'vsys-2-1',
      deviceId: 'fw-cfg-2',
      name: 'root',
      vsysId: 'root',
      desc: '根系统',
      interfaceCount: 2,
      policyCount: 45,
      updatedAt: TS + '08:10',
    },
  ],
};

/* ==================== 策略路由（防火墙 + 路由交换） ==================== */

export const mockPolicyRouteRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'pr-1-1',
      deviceId: 'fw-cfg-1',
      name: '视频流量优选',
      srcAddr: '192.168.10.0/24',
      dstAddr: 'any',
      nextHop: '203.0.113.2',
      outInterface: 'GE0/0/2',
      priority: 5,
      updatedAt: TS + '09:31',
    },
    {
      id: 'pr-1-2',
      deviceId: 'fw-cfg-1',
      name: '办公分流',
      srcAddr: '192.168.10.0/24',
      dstAddr: '10.2.0.0/16',
      nextHop: '10.0.1.1',
      outInterface: 'GE0/0/1',
      priority: 10,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'pr-2-1',
      deviceId: 'fw-cfg-2',
      name: '内网分流',
      srcAddr: '172.16.0.0/16',
      dstAddr: 'any',
      nextHop: '198.51.100.1',
      outInterface: 'eth2',
      priority: 5,
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'pr-3-1',
      deviceId: 'rs-cfg-1',
      name: '核心分流',
      srcAddr: '172.16.0.0/16',
      dstAddr: '10.10.0.0/16',
      nextHop: '172.16.20.1',
      outInterface: 'Vlanif20',
      priority: 5,
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== MEMBER（仅负载均衡） ==================== */

export const mockMemberRows: Record<string, DeviceConfigRow[]> = {
  'lb-cfg-1': [
    {
      id: 'mb-4-1',
      deviceId: 'lb-cfg-1',
      name: 'web-01',
      poolName: 'web_pool',
      ip: '10.0.3.11',
      port: '80',
      weight: 5,
      status: 'enabled',
      updatedAt: TS + '15:41',
    },
    {
      id: 'mb-4-2',
      deviceId: 'lb-cfg-1',
      name: 'web-02',
      poolName: 'web_pool',
      ip: '10.0.3.12',
      port: '80',
      weight: 3,
      status: 'enabled',
      updatedAt: TS + '15:41',
    },
    {
      id: 'mb-4-3',
      deviceId: 'lb-cfg-1',
      name: 'api-01',
      poolName: 'api_pool',
      ip: '10.0.3.21',
      port: '8080',
      weight: 2,
      status: 'disabled',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== 网络配置（全部类型） ==================== */

export const mockNetworkConfigRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'nc-1-1',
      deviceId: 'fw-cfg-1',
      name: '主机名',
      value: 'FG-101C',
      desc: '设备主机名',
      updatedAt: TS + '09:31',
    },
    {
      id: 'nc-1-2',
      deviceId: 'fw-cfg-1',
      name: '管理IP',
      value: '10.0.1.101',
      desc: '管理接口地址',
      updatedAt: TS + '09:31',
    },
    {
      id: 'nc-1-3',
      deviceId: 'fw-cfg-1',
      name: '默认网关',
      value: '10.0.1.1',
      desc: '管理默认网关',
      updatedAt: TS + '09:31',
    },
    {
      id: 'nc-1-4',
      deviceId: 'fw-cfg-1',
      name: 'DNS服务器',
      value: '10.0.1.2',
      desc: '域名解析',
      updatedAt: TS + '09:31',
    },
    {
      id: 'nc-1-5',
      deviceId: 'fw-cfg-1',
      name: 'NTP服务器',
      value: '10.0.1.3',
      desc: '时间同步',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'nc-2-1',
      deviceId: 'fw-cfg-2',
      name: '主机名',
      value: 'FW-IMPORT-01',
      desc: '设备主机名',
      updatedAt: TS + '08:10',
    },
    {
      id: 'nc-2-2',
      deviceId: 'fw-cfg-2',
      name: '管理IP',
      value: '172.16.0.88',
      desc: '管理接口地址',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'nc-3-1',
      deviceId: 'rs-cfg-1',
      name: '主机名',
      value: 'SW-201',
      desc: '设备主机名',
      updatedAt: TS + '11:06',
    },
    {
      id: 'nc-3-2',
      deviceId: 'rs-cfg-1',
      name: '管理IP',
      value: '172.16.0.20',
      desc: '管理接口地址',
      updatedAt: TS + '11:06',
    },
  ],
  'lb-cfg-1': [
    {
      id: 'nc-4-1',
      deviceId: 'lb-cfg-1',
      name: '主机名',
      value: 'LB-301',
      desc: '设备主机名',
      updatedAt: TS + '15:41',
    },
    {
      id: 'nc-4-2',
      deviceId: 'lb-cfg-1',
      name: '管理IP',
      value: '192.168.30.7',
      desc: '管理接口地址',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== 地址对象组（防火墙 + 路由交换） ==================== */

export const mockAddressGroupRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'ag-1-1',
      deviceId: 'fw-cfg-1',
      name: '核心业务组',
      members: '办公网段, 核心服务器组',
      memberCount: 2,
      refCount: 8,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'ag-1-2',
      deviceId: 'fw-cfg-1',
      name: '预留地址组',
      members: '（空）',
      memberCount: 0,
      refCount: 0,
      isEmpty: true,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'ag-2-1',
      deviceId: 'fw-cfg-2',
      name: '内网地址组',
      members: '内网地址段',
      memberCount: 1,
      refCount: 3,
      isEmpty: false,
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'ag-3-1',
      deviceId: 'rs-cfg-1',
      name: '管理地址组',
      members: '管理网段',
      memberCount: 1,
      refCount: 2,
      isEmpty: false,
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== NAT地址对象（防火墙 + 路由交换） ==================== */

export const mockNatAddressObjectRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'nao-1-1',
      deviceId: 'fw-cfg-1',
      name: '出口地址池',
      type: 'range',
      content: '203.0.113.10~203.0.113.20',
      refCount: 3,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'nao-1-2',
      deviceId: 'fw-cfg-1',
      name: '备用出口地址',
      type: 'ip',
      content: '203.0.113.30',
      refCount: 0,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'nao-2-1',
      deviceId: 'fw-cfg-2',
      name: '出口地址池',
      type: 'net',
      content: '198.51.100.0/30',
      refCount: 1,
      isEmpty: false,
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'nao-3-1',
      deviceId: 'rs-cfg-1',
      name: 'NAT地址池',
      type: 'range',
      content: '203.0.113.1~203.0.113.5',
      refCount: 2,
      isEmpty: false,
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== 服务对象组（防火墙 + 路由交换） ==================== */

export const mockServiceGroupRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'sg-1-1',
      deviceId: 'fw-cfg-1',
      name: '常用服务组',
      members: 'web服务, 数据库服务',
      memberCount: 2,
      refCount: 10,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'sg-2-1',
      deviceId: 'fw-cfg-2',
      name: '管理服务组',
      members: '远程管理',
      memberCount: 1,
      refCount: 2,
      isEmpty: false,
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'sg-3-1',
      deviceId: 'rs-cfg-1',
      name: '基础服务组',
      members: 'ICMP',
      memberCount: 1,
      refCount: 1,
      isEmpty: false,
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== 应用对象组（仅防火墙） ==================== */

export const mockAppGroupRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'apg-1-1',
      deviceId: 'fw-cfg-1',
      name: '协同应用组',
      members: '办公应用, 视频会议',
      memberCount: 2,
      refCount: 6,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'apg-1-2',
      deviceId: 'fw-cfg-1',
      name: '预留应用组',
      members: '（空）',
      memberCount: 0,
      refCount: 0,
      isEmpty: true,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'apg-2-1',
      deviceId: 'fw-cfg-2',
      name: '社交应用组',
      members: '即时通讯',
      memberCount: 1,
      refCount: 2,
      isEmpty: false,
      updatedAt: TS + '08:10',
    },
  ],
};

/* ==================== VLAN（防火墙 + 路由交换） ==================== */

export const mockVlanRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'vlan-1-1',
      deviceId: 'fw-cfg-1',
      name: '办公VLAN',
      vlanId: '10',
      interface: 'GE0/0/1.10',
      ipMask: '192.168.10.1/24',
      desc: '办公网段',
      updatedAt: TS + '09:31',
    },
    {
      id: 'vlan-1-2',
      deviceId: 'fw-cfg-1',
      name: '服务器VLAN',
      vlanId: '20',
      interface: 'GE0/0/3.20',
      ipMask: '10.0.3.1/24',
      desc: '服务器区',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'vlan-2-1',
      deviceId: 'fw-cfg-2',
      name: '内网VLAN',
      vlanId: '10',
      interface: 'eth1.10',
      ipMask: '172.16.0.88/24',
      desc: '内网',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'vlan-3-1',
      deviceId: 'rs-cfg-1',
      name: '核心VLAN',
      vlanId: '10',
      interface: 'Vlanif10',
      ipMask: '172.16.0.20/24',
      desc: '核心网段',
      updatedAt: TS + '11:06',
    },
    {
      id: 'vlan-3-2',
      deviceId: 'rs-cfg-1',
      name: '业务VLAN',
      vlanId: '20',
      interface: 'Vlanif20',
      ipMask: '172.16.20.1/24',
      desc: '业务网段',
      updatedAt: TS + '11:06',
    },
  ],
};

/* ==================== 接口（全部类型） ==================== */

export const mockInterfaceRows: Record<string, DeviceConfigRow[]> = {
  'fw-cfg-1': [
    {
      id: 'if-1-1',
      deviceId: 'fw-cfg-1',
      name: 'GE0/0/1',
      type: 'physical',
      ipMask: '10.0.1.101/24',
      zone: 'trust',
      status: 'up',
      speed: '1000M',
      updatedAt: TS + '09:31',
    },
    {
      id: 'if-1-2',
      deviceId: 'fw-cfg-1',
      name: 'GE0/0/2',
      type: 'physical',
      ipMask: '203.0.113.10/30',
      zone: 'untrust',
      status: 'up',
      speed: '1000M',
      updatedAt: TS + '09:31',
    },
    {
      id: 'if-1-3',
      deviceId: 'fw-cfg-1',
      name: 'GE0/0/3',
      type: 'physical',
      ipMask: '10.0.3.1/24',
      zone: 'dmz',
      status: 'down',
      speed: '1000M',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'if-2-1',
      deviceId: 'fw-cfg-2',
      name: 'eth1',
      type: 'physical',
      ipMask: '172.16.0.88/24',
      zone: 'trust',
      status: 'up',
      speed: '100M',
      updatedAt: TS + '08:10',
    },
    {
      id: 'if-2-2',
      deviceId: 'fw-cfg-2',
      name: 'eth2',
      type: 'physical',
      ipMask: '198.51.100.5/30',
      zone: 'untrust',
      status: 'up',
      speed: '100M',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'if-3-1',
      deviceId: 'rs-cfg-1',
      name: 'Vlanif10',
      type: 'logical',
      ipMask: '172.16.0.20/24',
      zone: '-',
      status: 'up',
      speed: '—',
      updatedAt: TS + '11:06',
    },
    {
      id: 'if-3-2',
      deviceId: 'rs-cfg-1',
      name: 'GigabitEthernet0/0/1',
      type: 'physical',
      ipMask: '—',
      zone: '-',
      status: 'up',
      speed: '1000M',
      updatedAt: TS + '11:06',
    },
  ],
  'lb-cfg-1': [
    {
      id: 'if-4-1',
      deviceId: 'lb-cfg-1',
      name: '1.1',
      type: 'physical',
      ipMask: '192.168.30.7/24',
      zone: '-',
      status: 'up',
      speed: '10000M',
      updatedAt: TS + '15:41',
    },
    {
      id: 'if-4-2',
      deviceId: 'lb-cfg-1',
      name: '1.2',
      type: 'physical',
      ipMask: '203.0.113.20/30',
      zone: '-',
      status: 'up',
      speed: '10000M',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== 接口路由（全部类型，复用 InterfaceRouteRow 结构） ==================== */

export const mockDeviceConfigInterfaceRoutes: InterfaceRouteRow[] = [
  {
    id: 'cr-1-1',
    deviceId: 'fw-cfg-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/1',
    targetNetwork: '10.2.1.0/24',
    nextHop: '10.0.1.1',
    outboundIp: '10.0.1.101',
    routeType: 'l3',
    zone: 'trust',
    source: 'config',
    updatedAt: TS + '09:31',
  },
  {
    id: 'cr-1-2',
    deviceId: 'fw-cfg-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/2',
    targetNetwork: '0.0.0.0/0',
    nextHop: '203.0.113.1',
    outboundIp: '203.0.113.10',
    routeType: 'l3',
    zone: 'untrust',
    source: 'config',
    updatedAt: TS + '09:31',
  },
  {
    id: 'cr-1-3',
    deviceId: 'fw-cfg-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/3',
    targetNetwork: '192.168.5.0/24',
    nextHop: '10.0.2.1',
    outboundIp: '10.0.3.1',
    routeType: 'l2',
    zone: 'dmz',
    source: 'custom',
    updatedAt: TS + '09:35',
  },
  {
    id: 'cr-2-1',
    deviceId: 'fw-cfg-2',
    deviceName: 'FW-IMPORT-01',
    interfaceName: 'eth1',
    targetNetwork: '172.16.8.0/24',
    nextHop: '172.16.0.1',
    outboundIp: '172.16.0.88',
    routeType: 'l2',
    zone: 'trust',
    source: 'config',
    updatedAt: TS + '08:10',
  },
  {
    id: 'cr-3-1',
    deviceId: 'rs-cfg-1',
    deviceName: 'SW-201',
    interfaceName: 'Vlanif10',
    targetNetwork: '0.0.0.0/0',
    nextHop: '172.16.0.254',
    outboundIp: '172.16.0.20',
    routeType: 'l3',
    zone: '-',
    source: 'config',
    updatedAt: TS + '11:06',
  },
  {
    id: 'cr-3-2',
    deviceId: 'rs-cfg-1',
    deviceName: 'SW-201',
    interfaceName: 'Vlanif20',
    targetNetwork: '10.10.0.0/16',
    nextHop: '172.16.20.1',
    outboundIp: '172.16.20.1',
    routeType: 'l3',
    zone: '-',
    source: 'config',
    updatedAt: TS + '11:06',
  },
  {
    id: 'cr-4-1',
    deviceId: 'lb-cfg-1',
    deviceName: 'LB-301',
    interfaceName: '1.1',
    targetNetwork: '0.0.0.0/0',
    nextHop: '192.168.30.1',
    outboundIp: '192.168.30.7',
    routeType: 'l3',
    zone: '-',
    source: 'config',
    updatedAt: TS + '15:41',
  },
];

/* ==================== 地址对象（全部类型） ==================== */

export const mockAddressObjectRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'ao-1-1',
      deviceId: 'fw-cfg-1',
      name: '办公网段',
      type: 'net',
      content: '192.168.10.0/24',
      refCount: 8,
      isEmpty: false,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
    {
      id: 'ao-1-2',
      deviceId: 'fw-cfg-1',
      name: '核心服务器组',
      type: 'group',
      content: '10.0.3.1~10.0.3.20',
      refCount: 15,
      isEmpty: false,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
    {
      id: 'ao-1-3',
      deviceId: 'fw-cfg-1',
      name: '预留对象组',
      type: 'group',
      content: '（空）',
      refCount: 0,
      isEmpty: true,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
    {
      id: 'ao-1-4',
      deviceId: 'fw-cfg-1',
      name: '运维主机',
      type: 'ip',
      content: '10.0.1.99',
      refCount: 0,
      isEmpty: false,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'ao-2-1',
      deviceId: 'fw-cfg-2',
      name: '内网地址段',
      type: 'range',
      content: '172.16.0.1~172.16.0.254',
      refCount: 3,
      isEmpty: false,
      createdAt: TS + '07:00',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'ao-3-1',
      deviceId: 'rs-cfg-1',
      name: '管理网段',
      type: 'net',
      content: '172.16.0.0/24',
      refCount: 2,
      isEmpty: false,
      createdAt: TS + '09:00',
      updatedAt: TS + '11:06',
    },
    {
      id: 'ao-3-2',
      deviceId: 'rs-cfg-1',
      name: '临时地址组',
      type: 'group',
      content: '（空）',
      refCount: 0,
      isEmpty: true,
      createdAt: TS + '09:00',
      updatedAt: TS + '11:06',
    },
  ],
  'lb-cfg-1': [
    {
      id: 'ao-4-1',
      deviceId: 'lb-cfg-1',
      name: '后端服务器段',
      type: 'net',
      content: '10.0.3.0/24',
      refCount: 4,
      isEmpty: false,
      createdAt: TS + '10:00',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== 服务对象（全部类型） ==================== */

export const mockServiceObjectRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'so-1-1',
      deviceId: 'fw-cfg-1',
      name: 'web服务',
      protocol: 'TCP',
      port: '80/443',
      refCount: 20,
      isEmpty: false,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
    {
      id: 'so-1-2',
      deviceId: 'fw-cfg-1',
      name: '数据库服务',
      protocol: 'TCP',
      port: '3306',
      refCount: 6,
      isEmpty: false,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
    {
      id: 'so-1-3',
      deviceId: 'fw-cfg-1',
      name: '空服务组',
      protocol: 'TCP',
      port: '（空）',
      refCount: 0,
      isEmpty: true,
      createdAt: TS + '08:00',
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'so-2-1',
      deviceId: 'fw-cfg-2',
      name: '远程管理',
      protocol: 'TCP',
      port: '22/3389',
      refCount: 2,
      isEmpty: false,
      createdAt: TS + '07:00',
      updatedAt: TS + '08:10',
    },
  ],
  'rs-cfg-1': [
    {
      id: 'so-3-1',
      deviceId: 'rs-cfg-1',
      name: 'ICMP',
      protocol: 'ICMP',
      port: '—',
      refCount: 1,
      isEmpty: false,
      createdAt: TS + '09:00',
      updatedAt: TS + '11:06',
    },
  ],
  'lb-cfg-1': [
    {
      id: 'so-4-1',
      deviceId: 'lb-cfg-1',
      name: '健康检查',
      protocol: 'TCP',
      port: '8080',
      refCount: 3,
      isEmpty: false,
      createdAt: TS + '10:00',
      updatedAt: TS + '15:41',
    },
  ],
};

/* ==================== 时间对象（仅防火墙） ==================== */

export const mockTimeObjectRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'to-1-1',
      deviceId: 'fw-cfg-1',
      name: '工作时间',
      type: 'period',
      startAt: '每天 09:00',
      endAt: '每天 18:00',
      expired: false,
      refCount: 12,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'to-1-2',
      deviceId: 'fw-cfg-1',
      name: '维护窗口',
      type: 'absolute',
      startAt: '2026-09-05 00:00',
      endAt: '2026-09-06 00:00',
      expired: true,
      refCount: 3,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'to-1-3',
      deviceId: 'fw-cfg-1',
      name: '空时间段',
      type: 'period',
      startAt: '—',
      endAt: '—',
      expired: false,
      refCount: 0,
      isEmpty: true,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'to-2-1',
      deviceId: 'fw-cfg-2',
      name: '业务高峰',
      type: 'period',
      startAt: '每天 08:00',
      endAt: '每天 22:00',
      expired: false,
      refCount: 5,
      isEmpty: false,
      updatedAt: TS + '08:10',
    },
  ],
};

/* ==================== 应用对象（仅防火墙） ==================== */

export const mockAppObjectRows: Record<string, ObjectRow[]> = {
  'fw-cfg-1': [
    {
      id: 'ap-1-1',
      deviceId: 'fw-cfg-1',
      name: '办公应用',
      category: '办公协同',
      protocol: 'TCP',
      port: '80/443',
      refCount: 18,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'ap-1-2',
      deviceId: 'fw-cfg-1',
      name: '视频会议',
      category: '音视频',
      protocol: 'UDP',
      port: '3478/8801-8899',
      refCount: 4,
      isEmpty: false,
      updatedAt: TS + '09:31',
    },
    {
      id: 'ap-1-3',
      deviceId: 'fw-cfg-1',
      name: '空应用组',
      category: '自定义',
      protocol: 'TCP',
      port: '（空）',
      refCount: 0,
      isEmpty: true,
      updatedAt: TS + '09:31',
    },
  ],
  'fw-cfg-2': [
    {
      id: 'ap-2-1',
      deviceId: 'fw-cfg-2',
      name: '即时通讯',
      category: '社交',
      protocol: 'TCP',
      port: '443',
      refCount: 2,
      isEmpty: false,
      updatedAt: TS + '08:10',
    },
  ],
};
