export type RouteType = 'l2' | 'l3';
export type RouteSource = 'config' | 'custom';

export interface InterfaceRouteRow {
  id: string;
  deviceId: string;
  deviceName: string;
  interfaceName: string;
  targetNetwork: string;
  nextHop: string;
  outboundIp: string;
  routeType: RouteType;
  zone: string;
  source: RouteSource;
  updatedAt: string;
}

export const mockInterfaceRoutes: InterfaceRouteRow[] = [
  {
    id: 'r-1',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/1',
    targetNetwork: '10.2.1.0/24',
    nextHop: '10.0.1.1',
    outboundIp: '10.0.1.101',
    routeType: 'l3',
    zone: 'dmz',
    source: 'config',
    updatedAt: '2026-04-21 10:00',
  },
  {
    id: 'r-2',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/2',
    targetNetwork: '192.168.5.0/24',
    nextHop: '10.0.2.1',
    outboundIp: '10.0.2.101',
    routeType: 'l3',
    zone: 'trust',
    source: 'custom',
    updatedAt: '2026-04-21 10:15',
  },
  {
    id: 'r-3',
    deviceId: 'fw-2',
    deviceName: 'FG-102A',
    interfaceName: 'Vlanif10',
    targetNetwork: '172.16.8.0/24',
    nextHop: '172.16.0.1',
    outboundIp: '172.16.0.88',
    routeType: 'l2',
    zone: '办公区',
    source: 'config',
    updatedAt: '2026-04-21 09:30',
  },
  {
    id: 'r-4',
    deviceId: 'fw-3',
    deviceName: '网间-亚信',
    interfaceName: 'Eth-Trunk1',
    targetNetwork: '110.1.1.0/24',
    nextHop: '192.168.10.1',
    outboundIp: '192.168.10.15',
    routeType: 'l3',
    zone: 'untrust',
    source: 'config',
    updatedAt: '2026-04-21 11:20',
  },
  {
    id: 'r-5',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/3',
    targetNetwork: '192.168.0.0/16',
    nextHop: '10.0.3.1',
    outboundIp: '10.0.3.101',
    routeType: 'l3',
    zone: 'server',
    source: 'config',
    updatedAt: '2026-04-21 11:45',
  },
  {
    id: 'r-6',
    deviceId: 'fw-1',
    deviceName: 'FG-101C',
    interfaceName: 'GE0/0/4',
    targetNetwork: '10.0.0.0/8',
    nextHop: '10.0.4.1',
    outboundIp: '10.0.4.101',
    routeType: 'l3',
    zone: 'trust',
    source: 'config',
    updatedAt: '2026-04-21 11:50',
  },
];