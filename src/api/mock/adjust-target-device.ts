/**
 * 调整目标设备弹窗 — Mock 数据
 *
 * 提供拓扑设备、路由表、相关策略、区域定义、网络拓扑节点/连线等测试数据。
 * 与 PolicyChangeNetworkTopology.vue 的 DEVICE_CATALOG 数据结构对齐。
 */

import type {
  ZoneDefinition,
  ZoneTypeId,
  AdjustTopologyNode,
  AdjustTopologyConnection,
} from '@/types/policy-change-adjust-target-device'
import type { SimulatedPolicy } from '@/utils/policy-route-analysis'
import type { TopologyDeviceInput } from '@/utils/device-lighting-analysis'

// ── Mock 拓扑设备（含路由 + 区域 IP） ──

export const MOCK_TOPOLOGY_DEVICES: TopologyDeviceInput[] = [
  {
    id: 'fw-core-1',
    name: 'FW-Core-01',
    kind: 'firewall',
    ip: '192.168.15.10',
    routes: [
      {
        interfaceName: 'GE0/0/1',
        interfaceIp: '192.168.15.10',
        targetSegment: '192.168.15.0/24',
        nextHop: '172.16.10.1',
        interfaceSegment: '192.168.15.0/24',
      },
      {
        interfaceName: 'GE0/0/2',
        interfaceIp: '172.16.10.254',
        targetSegment: '172.16.10.0/24',
        nextHop: '192.168.20.8',
        interfaceSegment: '172.16.10.0/24',
      },
      {
        interfaceName: 'GE0/0/3',
        interfaceIp: '172.16.11.254',
        targetSegment: '172.16.11.0/24',
        nextHop: '172.16.10.1',
        interfaceSegment: '172.16.11.0/24',
      },
    ],
    zoneIps: [
      '192.168.15.0/24',
      '172.16.10.0/24',
      '172.16.11.0/24',
      '192.168.130.0/24',
    ],
  },
  {
    id: 'fw-edge-1',
    name: 'FW-Edge-01',
    kind: 'firewall',
    ip: '10.10.10.2',
    routes: [
      {
        interfaceName: 'GE0/1/1',
        interfaceIp: '10.10.10.2',
        targetSegment: '10.10.10.0/24',
        nextHop: '172.16.21.1',
        interfaceSegment: '10.10.10.0/24',
      },
      {
        interfaceName: 'GE0/1/2',
        interfaceIp: '172.16.21.254',
        targetSegment: '172.16.21.0/24',
        nextHop: '192.168.30.2',
        interfaceSegment: '172.16.21.0/24',
      },
      {
        interfaceName: 'GE0/1/3',
        interfaceIp: '10.10.11.254',
        targetSegment: '10.10.11.0/24',
        nextHop: '192.168.30.9',
        interfaceSegment: '10.10.11.0/24',
      },
    ],
    zoneIps: [
      '10.10.10.0/24',
      '172.16.21.0/24',
      '10.10.11.0/24',
    ],
    natInfo: {
      natType: 'SNAT',
      beforeNatIp: '192.168.1.10',
      afterNatIp: '10.10.10.100',
      natDeviceId: 'fw-edge-1',
      natDeviceName: 'FW-Edge-01',
    },
  },
  {
    id: 'rt-core-1',
    name: 'RT-Core-01',
    kind: 'router',
    ip: '172.16.10.1',
    routes: [
      {
        interfaceName: 'Eth1/0/1',
        interfaceIp: '172.16.10.1',
        targetSegment: '172.16.10.0/24',
        nextHop: '192.168.15.10',
        interfaceSegment: '172.16.10.0/24',
      },
      {
        interfaceName: 'Eth1/0/2',
        interfaceIp: '192.168.20.1',
        targetSegment: '192.168.20.0/24',
        nextHop: '192.168.20.8',
        interfaceSegment: '192.168.20.0/24',
      },
      {
        interfaceName: 'Eth1/0/3',
        interfaceIp: '172.16.20.1',
        targetSegment: '172.16.20.0/24',
        nextHop: '10.10.10.2',
        interfaceSegment: '172.16.20.0/24',
      },
    ],
    zoneIps: [
      '172.16.10.0/24',
      '192.168.20.0/24',
      '172.16.20.0/24',
      '192.168.110.0/24',
    ],
  },
  {
    id: 'rt-branch-1',
    name: 'RT-Branch-01',
    kind: 'router',
    ip: '172.16.20.2',
    routes: [
      {
        interfaceName: 'Eth2/0/1',
        interfaceIp: '172.16.21.2',
        targetSegment: '172.16.21.0/24',
        nextHop: '10.10.10.2',
        interfaceSegment: '172.16.21.0/24',
      },
      {
        interfaceName: 'Eth2/0/2',
        interfaceIp: '192.168.30.2',
        targetSegment: '192.168.30.0/24',
        nextHop: '192.168.30.9',
        interfaceSegment: '192.168.30.0/24',
      },
      {
        interfaceName: 'Eth2/0/3',
        interfaceIp: '172.16.22.2',
        targetSegment: '172.16.22.0/24',
        nextHop: '10.10.10.2',
        interfaceSegment: '172.16.22.0/24',
      },
    ],
    zoneIps: [
      '172.16.21.0/24',
      '192.168.30.0/24',
      '172.16.22.0/24',
    ],
  },
  {
    id: 'lb-app-1',
    name: 'LB-App-01',
    kind: 'load-balancer',
    ip: '192.168.20.8',
    routes: [
      {
        interfaceName: 'LB-VLAN10',
        interfaceIp: '192.168.20.8',
        targetSegment: '192.168.20.0/24',
        nextHop: '172.16.10.1',
        interfaceSegment: '192.168.20.0/24',
      },
      {
        interfaceName: 'LB-VLAN20',
        interfaceIp: '192.168.15.8',
        targetSegment: '192.168.15.0/24',
        nextHop: '192.168.15.10',
        interfaceSegment: '192.168.15.0/24',
      },
      {
        interfaceName: 'LB-VLAN30',
        interfaceIp: '172.16.12.8',
        targetSegment: '172.16.12.0/24',
        nextHop: '172.16.10.1',
        interfaceSegment: '172.16.12.0/24',
      },
    ],
    zoneIps: [
      '192.168.20.0/24',
      '192.168.15.0/24',
      '172.16.12.0/24',
    ],
  },
  {
    id: 'lb-web-1',
    name: 'LB-Web-01',
    kind: 'load-balancer',
    ip: '192.168.30.9',
    routes: [
      {
        interfaceName: 'LB-DMZ-1',
        interfaceIp: '192.168.30.9',
        targetSegment: '192.168.30.0/24',
        nextHop: '172.16.21.2',
        interfaceSegment: '192.168.30.0/24',
      },
      {
        interfaceName: 'LB-DMZ-2',
        interfaceIp: '10.10.10.9',
        targetSegment: '10.10.10.0/24',
        nextHop: '10.10.10.2',
        interfaceSegment: '10.10.10.0/24',
      },
      {
        interfaceName: 'LB-DMZ-3',
        interfaceIp: '192.168.32.9',
        targetSegment: '192.168.32.0/24',
        nextHop: '10.10.10.2',
        interfaceSegment: '192.168.32.0/24',
      },
    ],
    zoneIps: [
      '192.168.30.0/24',
      '10.10.10.0/24',
      '192.168.32.0/24',
    ],
  },
]

// ── Mock 区域定义 ──

export const MOCK_ZONES: ZoneDefinition[] = [
  {
    id: 'zone-trust',
    name: 'trust',
    typeId: 3 as ZoneTypeId,
    effectiveIps: ['192.168.15.0/24', '172.16.10.0/24', '192.168.130.0/24'],
    linkedDeviceIds: ['fw-core-1', 'rt-core-1'],
  },
  {
    id: 'zone-untrust',
    name: 'untrust',
    typeId: 3 as ZoneTypeId,
    effectiveIps: ['10.10.10.0/24', '10.10.11.0/24'],
    linkedDeviceIds: ['fw-edge-1'],
  },
  {
    id: 'zone-dmz',
    name: 'dmz',
    typeId: 3 as ZoneTypeId,
    effectiveIps: ['192.168.30.0/24', '172.16.21.0/24'],
    linkedDeviceIds: ['rt-branch-1', 'lb-web-1'],
  },
  {
    id: 'zone-core-biz',
    name: '核心业务区',
    typeId: 3 as ZoneTypeId,
    effectiveIps: ['192.168.20.0/24', '172.16.11.0/24', '192.168.110.0/24'],
    linkedDeviceIds: ['fw-core-1', 'rt-core-1', 'lb-app-1'],
  },
  {
    id: 'zone-mpls',
    name: 'MPLS',
    typeId: 5 as ZoneTypeId, // Virtual Wire
    effectiveIps: ['172.16.20.0/24', '172.16.22.0/24'],
    linkedDeviceIds: ['rt-core-1', 'rt-branch-1'],
  },
  {
    id: 'zone-mgmt',
    name: '管理区',
    typeId: 7 as ZoneTypeId,
    effectiveIps: ['172.16.12.0/24', '192.168.32.0/24'],
    linkedDeviceIds: ['lb-app-1', 'lb-web-1'],
  },
]

// ── Mock 相关策略 ──

export const MOCK_ALL_POLICIES: SimulatedPolicy[] = [
  {
    id: 'pol-001',
    name: 'allow-trust-to-untrust-web',
    priority: 10,
    action: 'allow',
    srcZone: 'trust',
    dstZone: 'untrust',
    srcIp: '192.168.15.0/24',
    dstIp: '10.10.10.0/24',
    service: 'TCP_80',
  },
  {
    id: 'pol-002',
    name: 'deny-trust-to-untrust-ssh',
    priority: 5,
    action: 'deny',
    srcZone: 'trust',
    dstZone: 'untrust',
    srcIp: '192.168.15.0/24',
    dstIp: '10.10.10.100',
    service: 'TCP_22',
  },
  {
    id: 'pol-003',
    name: 'allow-core-to-dmz-all',
    priority: 20,
    action: 'allow',
    srcZone: '核心业务区',
    dstZone: 'dmz',
    srcIp: 'any',
    dstIp: 'any',
    service: 'any',
  },
  {
    id: 'pol-004',
    name: 'allow-mpls-to-trust',
    priority: 8,
    action: 'allow',
    srcZone: 'MPLS',
    dstZone: 'trust',
    srcIp: '172.16.20.0/24',
    dstIp: '192.168.15.0/24',
    service: 'TCP_443',
  },
  {
    id: 'pol-005',
    name: 'deny-mgmt-outbound',
    priority: 1,
    action: 'deny',
    srcZone: '管理区',
    dstZone: 'untrust',
    srcIp: 'any',
    dstIp: 'any',
    service: 'any',
  },
]

// ── Mock 拓扑节点（迷你图用） ──

export const MOCK_TOPOLOGY_NODES: AdjustTopologyNode[] = [
  {
    id: 'fw-core-1',
    name: 'FW-Core-01',
    kind: 'firewall',
    ip: '192.168.15.10',
    x: 50, y: 35,
    lit: false,
    linkedNodeIds: ['subnet-15', 'subnet-10', 'subnet-130'],
  },
  {
    id: 'fw-edge-1',
    name: 'FW-Edge-01',
    kind: 'firewall',
    ip: '10.10.10.2',
    x: 20, y: 70,
    lit: false,
    linkedNodeIds: ['subnet-1010', 'subnet-21', 'subnet-118'],
  },
  {
    id: 'rt-core-1',
    name: 'RT-Core-01',
    kind: 'router',
    ip: '172.16.10.1',
    x: 65, y: 65,
    lit: false,
    linkedNodeIds: ['subnet-10', 'subnet-20', 'subnet-110'],
  },
  {
    id: 'rt-branch-1',
    name: 'RT-Branch-01',
    kind: 'router',
    ip: '172.16.20.2',
    x: 30, y: 35,
    lit: false,
    linkedNodeIds: ['subnet-21', 'subnet-30', 'subnet-22'],
  },
  {
    id: 'lb-app-1',
    name: 'LB-App-01',
    kind: 'load-balancer',
    ip: '192.168.20.8',
    x: 82, y: 40,
    lit: false,
    linkedNodeIds: ['subnet-20', 'subnet-15', 'subnet-12'],
  },
  {
    id: 'lb-web-1',
    name: 'LB-Web-01',
    kind: 'load-balancer',
    ip: '192.168.30.9',
    x: 8, y: 35,
    lit: false,
    linkedNodeIds: ['subnet-30', 'subnet-1010', 'subnet-32'],
  },
  // 子网节点
  {
    id: 'subnet-15',
    name: '192.168.15.0/24',
    kind: 'subnet',
    ip: '',
    x: 51, y: 42,
    lit: false,
    linkedNodeIds: ['fw-core-1', 'lb-app-1'],
  },
  {
    id: 'subnet-130',
    name: '192.168.130.0/24',
    kind: 'subnet',
    ip: '',
    x: 56, y: 28,
    lit: false,
    linkedNodeIds: ['fw-core-1'],
  },
  {
    id: 'subnet-110',
    name: '192.168.110.0/24',
    kind: 'subnet',
    ip: '',
    x: 73, y: 70,
    lit: false,
    linkedNodeIds: ['rt-core-1'],
  },
  {
    id: 'subnet-10',
    name: '172.16.10.0/24',
    kind: 'subnet',
    ip: '',
    x: 59, y: 50,
    lit: false,
    linkedNodeIds: ['fw-core-1', 'rt-core-1'],
  },
  {
    id: 'subnet-20',
    name: '192.168.20.0/24',
    kind: 'subnet',
    ip: '',
    x: 75, y: 53,
    lit: false,
    linkedNodeIds: ['rt-core-1', 'lb-app-1'],
  },
  {
    id: 'subnet-12',
    name: '172.16.12.0/24',
    kind: 'subnet',
    ip: '',
    x: 88, y: 50,
    lit: false,
    linkedNodeIds: ['lb-app-1'],
  },
  {
    id: 'subnet-1010',
    name: '10.10.10.0/24',
    kind: 'subnet',
    ip: '',
    x: 15, y: 53,
    lit: false,
    linkedNodeIds: ['fw-edge-1', 'lb-web-1'],
  },
  {
    id: 'subnet-118',
    name: '30.16.118.0/24',
    kind: 'subnet',
    ip: '',
    x: 18, y: 83,
    lit: false,
    linkedNodeIds: ['fw-edge-1'],
  },
  {
    id: 'subnet-21',
    name: '172.16.21.0/24',
    kind: 'subnet',
    ip: '',
    x: 25, y: 55,
    lit: false,
    linkedNodeIds: ['fw-edge-1', 'rt-branch-1'],
  },
  {
    id: 'subnet-30',
    name: '192.168.30.0/24',
    kind: 'subnet',
    ip: '',
    x: 19, y: 25,
    lit: false,
    linkedNodeIds: ['rt-branch-1', 'lb-web-1'],
  },
  {
    id: 'subnet-22',
    name: '172.16.22.0/24',
    kind: 'subnet',
    ip: '',
    x: 33, y: 25,
    lit: false,
    linkedNodeIds: ['rt-branch-1'],
  },
  {
    id: 'subnet-32',
    name: '192.168.32.0/24',
    kind: 'subnet',
    ip: '',
    x: 4, y: 25,
    lit: false,
    linkedNodeIds: ['lb-web-1'],
  },
]

// ── Mock 拓扑连线 ──

export const MOCK_TOPOLOGY_CONNECTIONS: AdjustTopologyConnection[] = [
  // FW-Core-01 -> 子网
  { id: 'conn-1a', sourceId: 'fw-core-1', targetId: 'subnet-15', style: 'straight', subnetNodeId: 'subnet-15' },
  { id: 'conn-1b', sourceId: 'fw-core-1', targetId: 'subnet-10', style: 'straight', subnetNodeId: 'subnet-10' },
  { id: 'conn-1c', sourceId: 'fw-core-1', targetId: 'subnet-130', style: 'straight', subnetNodeId: 'subnet-130' },
  // RT-Core-01 -> 子网
  { id: 'conn-2a', sourceId: 'rt-core-1', targetId: 'subnet-10', style: 'straight', subnetNodeId: 'subnet-10' },
  { id: 'conn-2b', sourceId: 'rt-core-1', targetId: 'subnet-20', style: 'straight', subnetNodeId: 'subnet-20' },
  { id: 'conn-2c', sourceId: 'rt-core-1', targetId: 'subnet-110', style: 'straight', subnetNodeId: 'subnet-110' },
  // LB-App-01 -> 子网
  { id: 'conn-3a', sourceId: 'lb-app-1', targetId: 'subnet-20', style: 'straight', subnetNodeId: 'subnet-20' },
  { id: 'conn-3b', sourceId: 'lb-app-1', targetId: 'subnet-15', style: 'straight', subnetNodeId: 'subnet-15' },
  { id: 'conn-3c', sourceId: 'lb-app-1', targetId: 'subnet-12', style: 'straight', subnetNodeId: 'subnet-12' },
  // FW-Edge-01 -> 子网
  { id: 'conn-4a', sourceId: 'fw-edge-1', targetId: 'subnet-1010', style: 'straight', subnetNodeId: 'subnet-1010' },
  { id: 'conn-4b', sourceId: 'fw-edge-1', targetId: 'subnet-21', style: 'straight', subnetNodeId: 'subnet-21' },
  { id: 'conn-4c', sourceId: 'fw-edge-1', targetId: 'subnet-118', style: 'straight', subnetNodeId: 'subnet-118' },
  // RT-Branch-01 -> 子网
  { id: 'conn-5a', sourceId: 'rt-branch-1', targetId: 'subnet-21', style: 'straight', subnetNodeId: 'subnet-21' },
  { id: 'conn-5b', sourceId: 'rt-branch-1', targetId: 'subnet-30', style: 'straight', subnetNodeId: 'subnet-30' },
  { id: 'conn-5c', sourceId: 'rt-branch-1', targetId: 'subnet-22', style: 'straight', subnetNodeId: 'subnet-22' },
  // LB-Web-01 -> 子网
  { id: 'conn-6a', sourceId: 'lb-web-1', targetId: 'subnet-30', style: 'straight', subnetNodeId: 'subnet-30' },
  { id: 'conn-6b', sourceId: 'lb-web-1', targetId: 'subnet-1010', style: 'straight', subnetNodeId: 'subnet-1010' },
  { id: 'conn-6c', sourceId: 'lb-web-1', targetId: 'subnet-32', style: 'straight', subnetNodeId: 'subnet-32' },
]

// ── Mock 拓扑组列表 ──

export const MOCK_TOPOLOGY_GROUPS: Array<{ id: string; name: string }> = [
  { id: 'default', name: '默认拓扑组' },
  { id: 'group-2', name: '灾备拓扑组' },
]
