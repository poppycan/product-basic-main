/**
 * 网络拓扑 — 共享设备/区域目录
 *
 * 从 PolicyChangeNetworkTopology.vue 提取，作为策略变更-网络拓扑页面
 * 和调整目标设备弹窗的共同数据源，保证两边图形数据一致。
 */

// ── 类型 ──

import type { ZoneTypeId } from '@/types/policy-change-adjust-target-device'

export type DeviceKind = 'firewall' | 'router' | 'load-balancer'
export type ZoneSource = 'interface' | 'route' | 'custom'
export type AssetType = 'subnet' | 'security-zone'

export interface DeviceRoute {
  interfaceName: string
  interfaceSegment: string
  interfaceIp: string
  nextHop: string
  /** 路由目标网段（缺省时视为直连网段 interfaceSegment） */
  destCidr?: string
}

/** 设备接口条目（由路由表派生） */
export interface DeviceInterfaceEntry {
  name: string
  subnet: string
}

/** 设备关联区域条目 */
export interface DeviceZoneEntry {
  id: string
  name: string
  typeId: ZoneTypeId
  effectiveIps: string[]
}

/** NAT 规则条目 */
export interface NatRuleEntry {
  name: string
  type: 'SNAT' | 'DNAT'
  srcSubnet: string
  dstSubnet: string
  translatedIp: string
}

/** ACL 规则条目 */
export interface AclRuleEntry {
  name: string
  action: 'allow' | 'deny'
  srcSubnet: string
  dstSubnet: string
}

/** 安全策略条目 */
export interface SecurityPolicyEntry {
  name: string
  action: 'allow' | 'deny'
  srcSubnet: string
  dstSubnet: string
}

export interface CatalogDevice {
  id: string
  name: string
  kind: DeviceKind
  ip: string
  address: string
  remark: string
  routes: DeviceRoute[]
  /** 接口列表（用于双接口点亮条件） */
  interfaces?: DeviceInterfaceEntry[]
  /** 关联区域列表（用于双区域点亮条件与区域匹配） */
  zones?: DeviceZoneEntry[]
  /** NAT 规则列表 */
  natRules?: NatRuleEntry[]
  /** ACL 规则列表 */
  aclRules?: AclRuleEntry[]
  /** 安全策略列表 */
  securityPolicies?: SecurityPolicyEntry[]
  /** 是否专线设备 */
  isDedicatedLine?: boolean
  /** 是否需 NAT 检查 */
  needNatCheck?: boolean
}

export interface CatalogZone {
  id: string
  name: string
  address: string
  remark: string
  linkedDeviceIds: string[]
  boundaryDeviceIds: string[]
  source: ZoneSource
  assetType: AssetType
}

// ── 设备目录 ──

export const DEVICE_CATALOG: CatalogDevice[] = [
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
      { interfaceName: 'GE0/0/2', interfaceSegment: '172.16.10.0/24', interfaceIp: '172.16.10.254', nextHop: '172.16.10.1', destCidr: '192.168.20.0/24' },
      { interfaceName: 'GE0/0/2', interfaceSegment: '172.16.10.0/24', interfaceIp: '172.16.10.254', nextHop: '172.16.10.1', destCidr: '192.168.16.0/24' },
      { interfaceName: 'GE0/0/2', interfaceSegment: '172.16.10.0/24', interfaceIp: '172.16.10.254', nextHop: '172.16.10.1', destCidr: '192.168.30.0/24' },
    ],
    interfaces: [
      { name: 'GE0/0/1', subnet: '192.168.15.0/24' },
      { name: 'GE0/0/2', subnet: '172.16.10.0/24' },
      { name: 'GE0/0/3', subnet: '172.16.11.0/24' },
    ],
    zones: [
      { id: 'zone-core-biz', name: '核心业务区', typeId: 3, effectiveIps: ['192.168.15.0/24'] },
      { id: 'zone-core-db', name: '数据库域', typeId: 4, effectiveIps: ['192.168.16.0/24'] },
      { id: 'zone-core-route', name: '路由汇聚域', typeId: 5, effectiveIps: ['172.16.10.0/24'] },
      { id: 'zone-core-access', name: '核心访问域', typeId: 6, effectiveIps: ['172.16.11.0/24'] },
      { id: 'zone-core-shared', name: '核心共享域', typeId: 6, effectiveIps: ['172.16.12.0/24'] },
      { id: 'zone-core-backup', name: '核心备份域', typeId: 7, effectiveIps: ['192.168.18.0/24'] },
      { id: 'zone-core-mgmt', name: '核心管理域', typeId: 2, effectiveIps: ['172.16.13.0/24'] },
    ],
    aclRules: [
      { name: 'ACL-阻断办公直达核心', action: 'deny', srcSubnet: '192.168.30.0/24', dstSubnet: '192.168.15.0/24' },
    ],
    securityPolicies: [
      { name: '安全策略-核心业务互通', action: 'allow', srcSubnet: '192.168.15.0/24', dstSubnet: '192.168.20.0/24' },
      { name: '安全策略-核心到数据库', action: 'allow', srcSubnet: '192.168.15.0/24', dstSubnet: '192.168.16.0/24' },
      { name: '安全策略-阻断办公直达核心', action: 'deny', srcSubnet: '192.168.30.0/24', dstSubnet: '192.168.15.0/24' },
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
      { interfaceName: 'GE0/1/2', interfaceSegment: '172.16.21.0/24', interfaceIp: '172.16.21.254', nextHop: '172.16.21.2', destCidr: '192.168.30.0/24' },
      { interfaceName: 'GE0/1/3', interfaceSegment: '10.10.11.0/24', interfaceIp: '10.10.11.254', nextHop: '192.168.30.9', destCidr: '192.168.34.0/24' },
    ],
    interfaces: [
      { name: 'GE0/1/1', subnet: '10.10.10.0/24' },
      { name: 'GE0/1/2', subnet: '172.16.21.0/24' },
      { name: 'GE0/1/3', subnet: '10.10.11.0/24' },
    ],
    zones: [
      { id: 'zone-edge-extranet', name: '外联接入域', typeId: 2, effectiveIps: ['10.10.10.0/24'] },
      { id: 'zone-office-egress', name: '办公出口子网', typeId: 5, effectiveIps: ['172.16.21.0/24'] },
      { id: 'zone-office-public', name: '门户发布域', typeId: 6, effectiveIps: ['192.168.32.0/24'] },
      { id: 'zone-office-shared', name: '办公共享域', typeId: 5, effectiveIps: ['172.16.22.0/24'] },
      { id: 'zone-edge-security', name: '边界安全域', typeId: 2, effectiveIps: ['10.10.11.0/24'] },
    ],
    natRules: [
      { name: 'SNAT-办公出口', type: 'SNAT', srcSubnet: '192.168.30.0/24', dstSubnet: '0.0.0.0/0', translatedIp: '10.10.10.200' },
      { name: 'DNAT-门户发布', type: 'DNAT', srcSubnet: '0.0.0.0/0', dstSubnet: '10.10.10.50', translatedIp: '192.168.34.10' },
    ],
    aclRules: [
      { name: 'ACL-默认放行', action: 'allow', srcSubnet: '0.0.0.0/0', dstSubnet: '0.0.0.0/0' },
    ],
    securityPolicies: [
      { name: '安全策略-允许门户发布入向', action: 'allow', srcSubnet: '0.0.0.0/0', dstSubnet: '192.168.34.0/24' },
      { name: '安全策略-阻断外联直连内网', action: 'deny', srcSubnet: '10.10.10.0/24', dstSubnet: '192.168.15.0/24' },
    ],
    isDedicatedLine: true,
    needNatCheck: true,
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
      { interfaceName: 'Eth1/0/1', interfaceSegment: '172.16.10.0/24', interfaceIp: '172.16.10.1', nextHop: '192.168.15.10', destCidr: '192.168.15.0/24' },
      { interfaceName: 'Eth1/0/3', interfaceSegment: '172.16.20.0/24', interfaceIp: '172.16.20.1', nextHop: '10.10.10.2', destCidr: '192.168.30.0/24' },
      { interfaceName: 'Eth1/0/3', interfaceSegment: '172.16.20.0/24', interfaceIp: '172.16.20.1', nextHop: '10.10.10.2', destCidr: '10.10.10.0/24' },
    ],
    interfaces: [
      { name: 'Eth1/0/1', subnet: '172.16.10.0/24' },
      { name: 'Eth1/0/2', subnet: '192.168.20.0/24' },
      { name: 'Eth1/0/3', subnet: '172.16.20.0/24' },
    ],
    zones: [
      { id: 'zone-core-route', name: '路由汇聚域', typeId: 5, effectiveIps: ['172.16.10.0/24'] },
      { id: 'zone-core-access', name: '核心访问域', typeId: 6, effectiveIps: ['172.16.11.0/24'] },
      { id: 'zone-core-service', name: '服务承载子网', typeId: 7, effectiveIps: ['192.168.20.0/24'] },
      { id: 'zone-core-shared', name: '核心共享域', typeId: 6, effectiveIps: ['172.16.12.0/24'] },
      { id: 'zone-core-mgmt', name: '核心管理域', typeId: 2, effectiveIps: ['172.16.13.0/24'] },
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
      { interfaceName: 'Eth2/0/1', interfaceSegment: '172.16.21.0/24', interfaceIp: '172.16.21.2', nextHop: '10.10.10.2', destCidr: '192.168.15.0/24' },
      { interfaceName: 'Eth2/0/1', interfaceSegment: '172.16.21.0/24', interfaceIp: '172.16.21.2', nextHop: '10.10.10.2', destCidr: '192.168.20.0/24' },
    ],
    interfaces: [
      { name: 'Eth2/0/1', subnet: '172.16.21.0/24' },
      { name: 'Eth2/0/2', subnet: '192.168.30.0/24' },
      { name: 'Eth2/0/3', subnet: '172.16.22.0/24' },
    ],
    zones: [
      { id: 'zone-office', name: '办公出口子网', typeId: 3, effectiveIps: ['192.168.30.0/24'] },
      { id: 'zone-office-terminal', name: '办公终端域', typeId: 4, effectiveIps: ['192.168.31.0/24'] },
      { id: 'zone-edge-extranet', name: '外联接入域', typeId: 2, effectiveIps: ['10.10.10.0/24'] },
      { id: 'zone-office-egress', name: '办公出口子网', typeId: 5, effectiveIps: ['172.16.21.0/24'] },
      { id: 'zone-office-collab', name: '协作接入域', typeId: 7, effectiveIps: ['192.168.33.0/24'] },
      { id: 'zone-office-shared', name: '办公共享域', typeId: 5, effectiveIps: ['172.16.22.0/24'] },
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
      { interfaceName: 'LB-VLAN10', interfaceSegment: '192.168.20.0/24', interfaceIp: '192.168.20.8', nextHop: '172.16.10.1', destCidr: '172.16.10.0/24' },
    ],
    interfaces: [
      { name: 'LB-VLAN10', subnet: '192.168.20.0/24' },
      { name: 'LB-VLAN20', subnet: '192.168.15.0/24' },
      { name: 'LB-VLAN30', subnet: '172.16.12.0/24' },
    ],
    zones: [
      { id: 'zone-core-biz', name: '核心业务区', typeId: 3, effectiveIps: ['192.168.15.0/24'] },
      { id: 'zone-core-route', name: '路由汇聚域', typeId: 5, effectiveIps: ['172.16.10.0/24'] },
      { id: 'zone-core-service', name: '服务承载子网', typeId: 7, effectiveIps: ['192.168.20.0/24'] },
      { id: 'zone-core-shared', name: '核心共享域', typeId: 6, effectiveIps: ['172.16.12.0/24'] },
      { id: 'zone-core-backup', name: '核心备份域', typeId: 7, effectiveIps: ['192.168.18.0/24'] },
      { id: 'zone-core-app', name: '应用前置域', typeId: 3, effectiveIps: ['192.168.21.0/24'] },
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
      { interfaceName: 'LB-DMZ-1', interfaceSegment: '192.168.30.0/24', interfaceIp: '192.168.30.9', nextHop: '172.16.21.2', destCidr: '172.16.21.0/24' },
    ],
    interfaces: [
      { name: 'LB-DMZ-1', subnet: '192.168.30.0/24' },
      { name: 'LB-DMZ-2', subnet: '10.10.10.0/24' },
      { name: 'LB-DMZ-3', subnet: '192.168.32.0/24' },
    ],
    zones: [
      { id: 'zone-office', name: '办公出口子网', typeId: 3, effectiveIps: ['192.168.30.0/24'] },
      { id: 'zone-office-egress', name: '办公出口子网', typeId: 5, effectiveIps: ['172.16.21.0/24'] },
      { id: 'zone-office-public', name: '门户发布域', typeId: 6, effectiveIps: ['192.168.32.0/24'] },
      { id: 'zone-office-collab', name: '协作接入域', typeId: 7, effectiveIps: ['192.168.33.0/24'] },
      { id: 'zone-office-shared', name: '办公共享域', typeId: 5, effectiveIps: ['172.16.22.0/24'] },
      { id: 'zone-web-dmz', name: '门户DMZ域', typeId: 4, effectiveIps: ['192.168.34.0/24'] },
      { id: 'zone-edge-security', name: '边界安全域', typeId: 2, effectiveIps: ['10.10.11.0/24'] },
    ],
  },
]

// ── 安全域目录 ──

export const SECURITY_ZONE_CATALOG: CatalogZone[] = [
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
]

// ── 工具函数 ──

export function getCatalogDevice(id: string): CatalogDevice {
  const device = DEVICE_CATALOG.find((item) => item.id === id)
  if (!device) throw new Error(`Missing catalog device: ${id}`)
  return device
}

export function getCatalogZone(id: string): CatalogZone {
  const zone = SECURITY_ZONE_CATALOG.find((item) => item.id === id)
  if (!zone) throw new Error(`Missing catalog zone: ${id}`)
  return zone
}
