/**
 * 设备配置备份 — Mock 数据
 */
import type {
  DeviceBackupRow,
  CollectLog,
  ConfigChangeItem,
  ExecutionLog,
  BackupStats,
} from '@/types/device-config-backup';

/** 统计卡片 */
export const mockBackupStats: BackupStats = {
  totalDevices: 16,
  successCount: 4,
  failedCount: 0,
  overWeekCount: 16,
};

/** 设备备份列表 */
export const mockBackupRows: DeviceBackupRow[] = [
  {
    deviceId: 'fw-1',
    deviceName: '信安',
    ip: '192.168.1.161',
    deviceType: 'firewall',
    fetchMethod: 'SSH直连',
    collectStatus: 'success',
    lastCollectTime: '07-30 14:30',
    collectCycle: '每天/次',
    recentCollected: true,
    configFileCount: 12,
    lastConfigUpdateTime: '07-30 14:30',
    hasConfigChanged: true,
    canParse: true,
    policyChanges: { new: 2, edit: 1, delete: 0 },
    objectChanges: { new: 1, edit: 0, delete: 1 },
    routeChanges: { new: 0, edit: 0, delete: 0 },
  },
  {
    deviceId: 'fw-2',
    deviceName: '华三',
    ip: '192.168.1.250',
    deviceType: 'firewall',
    fetchMethod: 'SSH直连',
    collectStatus: 'success',
    lastCollectTime: '07-29 09:20',
    collectCycle: '每周/次',
    recentCollected: true,
    configFileCount: 8,
    lastConfigUpdateTime: '07-29 09:20',
    hasConfigChanged: true,
    canParse: true,
    policyChanges: { new: 1, edit: 2, delete: 1 },
    objectChanges: { new: 0, edit: 1, delete: 0 },
    routeChanges: { new: 1, edit: 0, delete: 0 },
  },
  {
    deviceId: 'fw-3',
    deviceName: 'H3C1.153',
    ip: '192.168.1.253',
    deviceType: 'firewall',
    fetchMethod: 'SSH直连',
    collectStatus: 'failed',
    collectFailReason: 'SSH 连接超时',
    lastCollectTime: '07-20 08:00',
    collectCycle: '每天/次',
    recentCollected: false,
    configFileCount: 5,
    lastConfigUpdateTime: '07-20 08:00',
    hasConfigChanged: false,
    canParse: true,
    policyChanges: { new: 0, edit: 0, delete: 0 },
    objectChanges: { new: 0, edit: 0, delete: 0 },
    routeChanges: { new: 0, edit: 0, delete: 0 },
  },
  {
    deviceId: 'fw-4',
    deviceName: '运维-配置导入',
    ip: '192.168.1.88',
    deviceType: 'firewall',
    fetchMethod: '配置导入',
    collectStatus: 'none',
    lastCollectTime: '',
    collectCycle: '手动',
    recentCollected: false,
    configFileCount: 3,
    lastConfigUpdateTime: '07-20 10:00',
    hasConfigChanged: false,
    canParse: false,
    policyChanges: { new: 0, edit: 0, delete: 0 },
    objectChanges: { new: 0, edit: 0, delete: 0 },
    routeChanges: { new: 0, edit: 0, delete: 0 },
  },
  {
    deviceId: 'fw-5',
    deviceName: '网间-亚信',
    ip: '192.168.10.15',
    deviceType: 'firewall',
    fetchMethod: 'AIP获取',
    collectStatus: 'success',
    lastCollectTime: '07-30 08:00',
    collectCycle: '每周/次',
    recentCollected: true,
    configFileCount: 20,
    lastConfigUpdateTime: '07-30 08:00',
    hasConfigChanged: true,
    canParse: true,
    policyChanges: { new: 3, edit: 1, delete: 2 },
    objectChanges: { new: 2, edit: 0, delete: 0 },
    routeChanges: { new: 0, edit: 1, delete: 0 },
  },
];

/** 采集日志 */
export const mockCollectLogs: CollectLog[] = [
  {
    id: 'cl-1',
    deviceId: 'fw-1',
    deviceName: '信安',
    collectTime: '2024-07-30 14:30:00',
    source: 'auto',
    status: 'success',
    fileSize: '12.5KB',
    hasChanged: true,
    rawConfig: `# 设备配置文件 - 信安
version 7.2.0
# 采集时间: 2024-07-30 14:30:00

config system interface
    edit "port1"
        set vdom "root"
        set ip 192.168.1.161 255.255.255.0
        set allowaccess ping https ssh
        set type physical
    next
    edit "port2"
        set vdom "root"
        set ip 10.0.1.1 255.255.255.0
        set allowaccess ping
        set type physical
    next
end

config firewall policy
    edit 1
        set name "allow-internal-to-dmz"
        set srcintf "port2"
        set dstintf "port3"
        set srcaddr "internal-net"
        set dstaddr "dmz-servers"
        set action accept
        set schedule "always"
        set service "HTTP" "HTTPS" "SSH"
        set logtraffic all
    next
    edit 2
        set name "block-external-scanners"
        set srcintf "port1"
        set dstintf "port2"
        set srcaddr "all"
        set dstaddr "all"
        set action deny
        set schedule "always"
        set service "ALL"
    next
end`,
  },
  {
    id: 'cl-2',
    deviceId: 'fw-1',
    deviceName: '信安',
    collectTime: '2024-07-29 14:30:00',
    source: 'auto',
    status: 'success',
    fileSize: '12.5KB',
    hasChanged: false,
  },
  {
    id: 'cl-3',
    deviceId: 'fw-1',
    deviceName: '信安',
    collectTime: '2024-07-28 14:30:00',
    source: 'auto',
    status: 'success',
    fileSize: '12.3KB',
    hasChanged: true,
  },
  {
    id: 'cl-4',
    deviceId: 'fw-1',
    deviceName: '信安',
    collectTime: '2024-07-20 10:00:00',
    source: 'manual',
    status: 'success',
    fileSize: '12.0KB',
    hasChanged: true,
  },
  {
    id: 'cl-5',
    deviceId: 'fw-1',
    deviceName: '信安',
    collectTime: '2024-07-19 14:30:00',
    source: 'auto',
    status: 'failed',
    fileSize: '-',
    hasChanged: false,
  },
];

/** 配置变更明细 */
export const mockConfigChanges: ConfigChangeItem[] = [
  {
    id: 'ch-1',
    deviceId: 'fw-1',
    objectType: 'policy',
    changeType: 'new',
    name: 'allow-HTTP',
    changeTime: '2024-07-28 10:00:00',
    afterContent: 'set srcintf "port2"\nset dstintf "port1"\nset service "HTTP"\nset action accept',
  },
  {
    id: 'ch-2',
    deviceId: 'fw-1',
    objectType: 'policy',
    changeType: 'edit',
    name: 'deny-FTP',
    changeTime: '2024-07-25 09:30:00',
    beforeContent: 'set service "FTP"\nset action accept',
    afterContent: 'set service "FTP"\nset action deny',
  },
  {
    id: 'ch-3',
    deviceId: 'fw-1',
    objectType: 'policy',
    changeType: 'new',
    name: 'allow-SSH',
    changeTime: '2024-07-22 14:00:00',
    afterContent: 'set service "SSH"\nset action accept',
  },
  {
    id: 'ch-4',
    deviceId: 'fw-1',
    objectType: 'policy-object',
    changeType: 'new',
    name: 'office-net',
    changeTime: '2024-07-28 10:00:00',
    afterContent: 'set subnet 10.0.100.0 255.255.255.0',
  },
  {
    id: 'ch-5',
    deviceId: 'fw-1',
    objectType: 'policy-object',
    changeType: 'delete',
    name: 'old-server',
    changeTime: '2024-07-20 08:00:00',
    beforeContent: 'set subnet 192.168.50.0 255.255.255.0',
  },
];

/** 执行记录 */
export const mockExecutionLogs: ExecutionLog[] = [
  { id: 'el-1', deviceId: 'fw-1', deviceName: '信安', status: 'success', time: '2024-07-30 14:30:00', hasConfigChanged: true },
  { id: 'el-2', deviceId: 'fw-2', deviceName: '华三', status: 'success', time: '2024-07-30 14:28:00', hasConfigChanged: true },
  { id: 'el-3', deviceId: 'fw-5', deviceName: '网间-亚信', status: 'failed', time: '2024-07-30 14:25:00', message: 'SSH连接超时', collectFailReason: 'SSH连接超时' },
  { id: 'el-4', deviceId: 'fw-3', deviceName: 'H3C1.153', status: 'failed', time: '2024-07-29 09:20:00', message: '认证失败', collectFailReason: '认证失败' },
  { id: 'el-5', deviceId: 'fw-1', deviceName: '信安', status: 'success', time: '2024-07-28 14:30:00', hasConfigChanged: false },
];
