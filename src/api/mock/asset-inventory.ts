/**
 * 资产 Mock 数据
 * Phase 1~3 使用 Mock，待资产梳理页面完成后切换真实 API
 */
import type {
  AssetRecord,
  AssetDetail,
  IpEnrichment,
  IpEnrichmentResponse,
  EnrichmentSource,
  AccessRelation,
  RecentEvent,
  ThreatIntel,
} from '@/types/asset-inventory';
import { isSingleIp, isPrivateIpv4, toIpv4Base } from '@/utils/ip';

// ═══════════════════════════════════════════════════════
// Mock 资产列表
// ═══════════════════════════════════════════════════════

export const mockAssets: AssetRecord[] = [
  {
    id: 'asset-001',
    name: 'Pool_gzl_9080',
    alias: 'zcl0010',
    mainIp: '10.0.0.1',
    mainIpType: 'IPv4',
    publicIp: '203.0.113.10',
    otherIps: ['22.101.32.21', '10.0.0.5'],
    category: '服务器',
    source: 'app',
    status: '正常',
    networkSegment: '美国',
    assetGroup: '核心业务组',
    correlationId: '646c3551464bae0cc6835b3a',
    project: '核心业务',
    owner: '张工',
    ownerPhone: '13800138001',
    tags: ['办公网', '财务系统'],
  },
  {
    id: 'asset-002',
    name: 'FW-Core-01',
    alias: '核心防火墙',
    mainIp: '192.168.100.1',
    mainIpType: 'IPv4',
    category: '安全设备',
    source: 'auto-discovery',
    status: '正常',
    networkSegment: '华东',
    assetGroup: '安全设备组',
    correlationId: '646c3551464bae0cc6835b3b',
    owner: '李工',
    tags: ['办公网'],
  },
  {
    id: 'asset-003',
    name: 'SW-Distribution-A',
    alias: '汇聚交换机A',
    mainIp: '10.0.0.8',
    mainIpType: 'IPv4',
    otherIps: ['10.10.10.1'],
    category: '网络设备',
    source: 'import',
    status: '正常',
    networkSegment: '华东',
    assetGroup: '网络设备组',
    project: '网络基础设施',
    tags: ['内网管理'],
  },
  {
    id: 'asset-004',
    name: 'DB-MySQL-01',
    alias: '主数据库',
    mainIp: '172.16.1.50',
    mainIpType: 'IPv4',
    category: '服务器',
    source: 'manual',
    status: '正常',
    owner: '王工',
    tags: ['财务系统'],
    assetGroup: '数据库组',
  },
  {
    id: 'asset-005',
    name: 'Probe-NetMon-01',
    alias: '网络探针',
    mainIp: '10.0.0.5',
    mainIpType: 'IPv4',
    otherIps: ['10.0.50.100'],
    category: '服务器',
    source: 'auto-discovery',
    status: '正常',
    tags: ['办公网'],
    assetGroup: '监控组',
  },
  {
    id: 'asset-006',
    name: '同仁堂机房',
    mainIp: '1.1.1.1',
    mainIpType: 'IPv4',
    category: '服务器',
    source: 'manual',
    status: '正常',
    tags: ['互联网资产'],
    assetGroup: '互联网业务组',
  },
  {
    id: 'asset-007',
    name: '运维主机',
    mainIp: '1.1.2.3',
    mainIpType: 'IPv4',
    category: '服务器',
    source: 'app',
    status: '正常',
    tags: ['运维管理'],
    assetGroup: '运维管理组',
  },
  {
    id: 'asset-008',
    name: 'CD-Office-Web-01',
    alias: '成都办公网出口',
    mainIp: '2.2.2.2',
    mainIpType: 'IPv4',
    category: '服务器',
    source: 'app',
    status: '正常',
    networkSegment: '成都',
    assetGroup: '成都办公网',
    tags: ['办公网'],
  },
  {
    id: 'asset-009',
    name: 'CD-Office-DB-01',
    alias: '成都办公网数据库',
    mainIp: '3.3.3.3',
    mainIpType: 'IPv4',
    category: '服务器',
    source: 'app',
    status: '正常',
    networkSegment: '成都',
    assetGroup: '成都办公网',
    tags: ['办公网'],
  },
];

// ═══════════════════════════════════════════════════════
// Mock IP 富化数据
// ═══════════════════════════════════════════════════════

export const enrichmentDb: Record<string, Partial<IpEnrichment>> = {
  '10.0.0.1': {
    assetMatched: true,
    assetId: 'asset-001',
    assetName: 'Pool_gzl_9080',
    assetCategory: '服务器',
    assetGroup: '核心业务组',
    nameLabel: '探针xdras',
    application: '3.140-ssh22',
    networkSegment: '美国',
    ipGeoLocation: '中国-四川-成都',
  },
  '10.0.0.5': {
    assetMatched: true,
    assetId: 'asset-005',
    assetName: 'Probe-NetMon-01',
    assetCategory: '服务器',
    assetGroup: '监控组',
    nameLabel: '网络探针',
    application: '网络监控',
    networkSegment: '监控网',
    ipGeoLocation: '局域网IP',
  },
  '10.0.0.8': {
    assetMatched: true,
    assetId: 'asset-003',
    assetName: 'SW-Distribution-A',
    assetCategory: '网络设备',
    assetGroup: '网络设备组',
    nameLabel: '核心汇聚',
    networkSegment: '华东',
    ipGeoLocation: '局域网IP',
  },
  '22.101.32.21': {
    assetMatched: true,
    assetId: 'asset-001',
    assetName: 'Pool_gzl_9080',
    assetCategory: '服务器',
    assetGroup: '核心业务组',
    nameLabel: '探针xdras',
    application: '3.140-ssh22',
    networkSegment: '美国',
    ipGeoLocation: '中国-四川-成都',
  },
  '192.168.100.1': {
    assetMatched: true,
    assetId: 'asset-002',
    assetName: 'FW-Core-01',
    assetCategory: '安全设备',
    assetGroup: '安全设备组',
    nameLabel: '核心防火墙',
    application: '防火墙管理',
    networkSegment: '华东',
    ipGeoLocation: '局域网IP',
  },
  '10.10.10.1': {
    assetMatched: true,
    assetId: 'asset-003',
    assetName: 'SW-Distribution-A',
    assetCategory: '网络设备',
    assetGroup: '网络设备组',
    nameLabel: '汇聚交换机A',
    networkSegment: '华东',
    ipGeoLocation: '局域网IP',
  },
  '172.16.1.50': {
    assetMatched: true,
    assetId: 'asset-004',
    assetName: 'DB-MySQL-01',
    assetCategory: '服务器',
    assetGroup: '数据库组',
    nameLabel: '主数据库',
    application: 'MySQL-3306',
    networkSegment: '内网',
    ipGeoLocation: '局域网IP',
  },
  '10.0.50.100': {
    assetMatched: true,
    assetId: 'asset-005',
    assetName: 'Probe-NetMon-01',
    assetCategory: '服务器',
    assetGroup: '监控组',
    nameLabel: '网络探针',
    application: '网络监控',
    networkSegment: '监控网',
    ipGeoLocation: '局域网IP',
  },
  '1.1.1.1': {
    assetMatched: true,
    assetId: 'asset-006',
    assetName: '同仁堂机房',
    assetCategory: '服务器',
    assetGroup: '互联网业务组',
    networkSegment: '互联网',
    ipGeoLocation: '公网IP',
  },
  '1.1.2.3': {
    assetMatched: true,
    assetId: 'asset-007',
    assetName: '运维主机',
    assetCategory: '服务器',
    assetGroup: '运维管理组',
    networkSegment: '互联网',
    ipGeoLocation: '公网IP',
  },
  '2.2.2.2': {
    assetMatched: true,
    assetId: 'asset-008',
    assetName: 'CD-Office-Web-01',
    assetCategory: '服务器',
    assetGroup: '成都办公网',
    networkSegment: '成都',
    ipGeoLocation: '局域网IP',
  },
  '3.3.3.3': {
    assetMatched: true,
    assetId: 'asset-009',
    assetName: 'CD-Office-DB-01',
    assetCategory: '服务器',
    assetGroup: '成都办公网',
    networkSegment: '成都',
    ipGeoLocation: '局域网IP',
  },

  // ── 仅富化信息（未命中资产）示例数据：名字表/网段/应用写死，缺失不显示 ──
  '203.0.113.20': {
    assetMatched: false,
    nameLabel: '出口公网地址',
    networkSegment: '互联网出口',
  },
  '192.168.20.10': {
    assetMatched: false,
    application: 'app-8443',
  },
  '192.168.1.3': {
    assetMatched: false,
    nameLabel: '临时测试机',
    application: 'test-web',
    networkSegment: '测试网',
  },
  '172.30.1.5': {
    assetMatched: false,
    nameLabel: '监控主机',
    networkSegment: '监控网',
  },
  // IP 画像多 IP 示例：仅应用 / 仅网段（10.20.30.60/61/62 无数据，不写入）
  '10.20.30.40': {
    assetMatched: false,
    application: 'app-8080',
  },
  '10.20.30.50': {
    assetMatched: false,
    networkSegment: '测试网',
  },
};

function buildSources(data: Partial<IpEnrichment>): EnrichmentSource[] {
  const sources: EnrichmentSource[] = [];
  if (data.assetId) sources.push('asset_inventory');
  if (data.nameLabel) sources.push('name_table');
  if (data.application) sources.push('app_registry');
  if (data.ipGeoLocation) sources.push('ipam');
  return sources;
}

/** 公网 IP 地理字符串示例（IPAM 未接入，先写死） */
const publicGeoDb: Record<string, string> = {
  '1.1.1.1': '美国',
  '1.1.2.3': '中国-北京',
  '2.2.2.2': '中国-四川-成都',
  '3.3.3.3': '中国-四川-成都',
  '203.0.113.10': '中国-四川-成都',
  '203.0.113.20': '中国-四川-成都',
  '203.0.113.30': '中国-四川-成都',
  '110.1.1.1': '中国-北京',
};

/** IP 地理位置：内网（含内网网段）一律「局域网IP」，公网取已有地理字符串，无则回退「公网IP」 */
function resolveIpGeo(ip: string, existing?: string): string {
  const base = toIpv4Base(ip);
  if (base && isPrivateIpv4(base)) return '局域网IP';
  return existing ?? publicGeoDb[ip] ?? '公网IP';
}

/** 未命中资产的 IP 画像示例数据（访问关系 / 事件 / 威胁情报） */
function buildUnmatchedProfileData(ip: string): {
  accessRelations: AccessRelation[];
  recentEvents: RecentEvent[];
  threatIntels: ThreatIntel[];
} {
  return {
    accessRelations: [
      {
        clientType: '终端',
        clientIp: '10.10.1.23',
        serverIp: ip,
        serverPort: 8080,
        app: 'app-8080',
        networkProtocol: 'TCP',
        appProtocol: 'HTTP',
        trafficLink: '入向',
        status: '正常',
        firstFoundTime: '2026-09-14 08:00:00',
        lastFoundTime: '2026-09-15 08:00:00',
      },
      {
        clientType: '服务器',
        clientIp: '172.16.1.50',
        serverIp: ip,
        serverPort: 3306,
        app: 'MySQL-3306',
        networkProtocol: 'TCP',
        appProtocol: 'MySQL',
        trafficLink: '入向',
        status: '正常',
        firstFoundTime: '2026-09-13 20:12:00',
        lastFoundTime: '2026-09-15 07:58:00',
      },
    ],
    recentEvents: [
      {
        time: '2026-09-15 07:32:11',
        content: '端口扫描探测',
        srcIp: '203.0.113.99',
        dstIp: ip,
        dstPort: 8080,
        protocol: 'TCP',
        app: '未知',
        status: '已阻断',
        type: '扫描',
        subType: '端口扫描',
        name: '扫描告警',
        eventType: '告警',
      },
    ],
    threatIntels: [
      {
        ip,
        source: '微步在线',
        foundTime: '2026-09-14 12:00:00',
        acquireTime: '2026-09-15 09:00:00',
        expired: false,
      },
    ],
  };
}

// ═══════════════════════════════════════════════════════
// Mock API 函数
// ═══════════════════════════════════════════════════════

function delay(ms = 200): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchAssetList(): Promise<AssetRecord[]> {
  await delay(150);
  return [...mockAssets];
}

export async function fetchIpEnrichments(ips: string[]): Promise<IpEnrichmentResponse> {
  await delay(100);

  const enrichments: IpEnrichment[] = ips
    .filter((ip) => isSingleIp(ip))
    .map((ip) => {
      const cached = enrichmentDb[ip];
      const base: IpEnrichment = cached
        ? {
            ip,
            assetMatched: cached.assetMatched ?? false,
            assetId: cached.assetId,
            assetName: cached.assetName,
            assetCategory: cached.assetCategory,
            assetGroup: cached.assetGroup,
            nameLabel: cached.nameLabel,
            application: cached.application,
            networkSegment: cached.networkSegment,
            ipGeoLocation: resolveIpGeo(ip, cached.ipGeoLocation),
            sources: buildSources(cached),
          }
        : {
            ip,
            assetMatched: false,
            nameLabel: undefined,
            application: undefined,
            networkSegment: undefined,
            ipGeoLocation: resolveIpGeo(ip),
            sources: [],
          };

      // 未命中资产的 IP 补充画像示例数据（访问关系 / 事件 / 威胁情报）
      if (!base.assetMatched) {
        const demo = buildUnmatchedProfileData(ip);
        base.accessRelations = demo.accessRelations;
        base.recentEvents = demo.recentEvents;
        base.threatIntels = demo.threatIntels;
      }
      return base;
    });

  return { enrichments };
}

export async function fetchAssetDetail(assetId: string): Promise<AssetDetail | null> {
  await delay(200);
  const record = mockAssets.find((a) => a.id === assetId);
  if (!record) return null;

  return {
    ...record,
    remark: '核心业务资产',
    createdAt: '2023-05-23 11:38:57',
    createdBy: '系统管理员',
    updatedAt: '2026-02-05 14:41:59',
    updatedBy: '系统管理员',
    lastOnlineTime: '2026-08-12 09:30:00',
    macAddress: '00:1A:2B:3C:4D:5E',
    inbandMgmtIp: record.mainIp,
    os: 'Linux CentOS 7.9',
    cpu: 'Intel Xeon E5-2680 v4 × 2',
    disk: 'SSD 480GB × 4 (RAID 10)',
    model: 'Dell PowerEdge R740',
    kernelVersion: '3.10.0-1160.el7.x86_64',
    memory: '128 GB DDR4',
    brand: 'Dell',
    tags: ['服务器资产', '核心业务'],
    assetGroupCount: 7,
    usage: '生产环境-核心应用',
    servicePorts: [
      { port: 22, serviceName: 'SSH', status: '正常', source: '自动发现', lastNormalAccess: '2026-08-12 08:30:00', basis: '协议识别' },
      { port: 443, serviceName: 'HTTPS', status: '正常', source: '自动发现', lastNormalAccess: '2026-08-12 09:00:00', basis: '协议识别' },
      { port: 3306, serviceName: 'MySQL', status: '正常', source: '手动录入', lastNormalAccess: '2026-08-12 08:45:00', basis: '业务配置' },
    ],
    runningStatus: {
      memoryUsage: 45,
      cpuUsage: 12,
      diskUsage: 38,
      memoryTrend: [42, 44, 43, 45, 46, 45, 44, 45, 43, 45, 46, 44],
      cpuTrend: [10, 12, 11, 13, 12, 11, 14, 12, 10, 11, 13, 12],
      diskTrend: [36, 37, 37, 38, 38, 37, 38, 38, 37, 38, 38, 38],
    },
    accessRelations: [],
    recentEvents: [],
    threatIntels: [],
  };
}
