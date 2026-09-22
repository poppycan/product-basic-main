/**
 * 资产梳理 — 类型定义
 * 用于全局资产 IP 匹配、IP 富化画像、资产明细弹窗
 */

// ═══════════════════════════════════════════════════════
// 资产类别 / 状态 / 来源
// ═══════════════════════════════════════════════════════

export type AssetCategory = '服务器' | '网络设备' | '安全设备' | '存储设备' | '其他';

export type AssetStatus = '正常' | '异常' | '离线' | '未知';

export type AssetSource = 'app' | 'manual' | 'auto-discovery' | 'import';

// ═══════════════════════════════════════════════════════
// IP 富化维度
// ═══════════════════════════════════════════════════════

/** IP 地理位置（如：中国-四川-成都、局域网IP、公网IP） */
export type IpGeoLocation = string;

export type EnrichmentSource = 'asset_inventory' | 'name_table' | 'app_registry' | 'ipam';

// ═══════════════════════════════════════════════════════
// 资产记录（匹配用，轻量）
// ═══════════════════════════════════════════════════════

export interface AssetRecord {
  id: string;
  name: string;
  alias?: string;
  mainIp: string;
  mainIpType: 'IPv4' | 'IPv6';
  publicIp?: string;
  otherIps?: string[];
  category: AssetCategory;
  source: AssetSource;
  status: AssetStatus;
  networkSegment?: string;
  correlationId?: string;
  project?: string;
  /** 资产标签（业务标签，可用于检索过滤关联策略） */
  tags?: string[];
  /** 资产组（IP 画像回显） */
  assetGroup?: string;
  owner?: string;
  ownerPhone?: string;
}

// ═══════════════════════════════════════════════════════
// IP 富化画像（单 IP 的多维度信息）
// ═══════════════════════════════════════════════════════

export interface IpEnrichment {
  ip: string;

  /** 是否命中资产表 */
  assetMatched: boolean;
  assetId?: string;
  assetName?: string;
  assetCategory?: string;

  /** 资产组（如：核心业务组、网络设备组） */
  assetGroup?: string;

  /** 名字表标签（如：探针xdras） */
  nameLabel?: string;

  /** 关联应用（如：3.140-ssh22） */
  application?: string;

  /** 网段（如：美国、华东、内网） */
  networkSegment?: string;

  /** IP 地理位置（如：中国-四川-成都、局域网IP） */
  ipGeoLocation?: IpGeoLocation;

  /** 富化数据来源 */
  sources: EnrichmentSource[];

  /** 未命中资产时的画像示例数据（访问关系 / 事件 / 威胁情报） */
  accessRelations?: AccessRelation[];
  recentEvents?: RecentEvent[];
  threatIntels?: ThreatIntel[];
}

// ═══════════════════════════════════════════════════════
// 资产明细（弹窗用，全量字段）
// ═══════════════════════════════════════════════════════

export interface ServicePort {
  port: number;
  serviceName: string;
  lastNormalAccess?: string;
  basis?: string;
  status: string;
  source: string;
}

export interface RunningStatus {
  memoryUsage: number;
  cpuUsage: number;
  diskUsage: number;
  memoryTrend: number[];
  cpuTrend: number[];
  diskTrend: number[];
}

export interface AccessRelation {
  clientType: string;
  clientIp: string;
  serverIp: string;
  serverPort: number;
  app: string;
  networkProtocol: string;
  appProtocol: string;
  trafficLink: string;
  status: string;
  firstFoundTime: string;
  lastFoundTime: string;
}

export interface RecentEvent {
  time: string;
  content: string;
  srcIp: string;
  dstIp: string;
  dstPort: number;
  protocol: string;
  app: string;
  status: string;
  type: string;
  subType: string;
  name: string;
  eventType: string;
}

export interface ThreatIntel {
  ip: string;
  source: string;
  foundTime: string;
  acquireTime: string;
  expired: boolean;
}

export interface AssetDetail extends AssetRecord {
  // 基础信息
  remark?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  lastOnlineTime?: string;

  // 网络信息
  macAddress?: string;
  inbandMgmtIp?: string;
  outbandMgmtIp?: string;

  // 系统信息
  os?: string;
  cpu?: string;
  disk?: string;
  model?: string;
  kernelVersion?: string;
  memory?: string;
  brand?: string;

  // 关联信息
  tags?: string[];
  assetGroupCount?: number;
  usage?: string;

  // 各面板数据
  servicePorts?: ServicePort[];
  runningStatus?: RunningStatus;
  accessRelations?: AccessRelation[];
  recentEvents?: RecentEvent[];
  threatIntels?: ThreatIntel[];
}

// ═══════════════════════════════════════════════════════
// API 请求/响应
// ═══════════════════════════════════════════════════════

export interface IpEnrichmentQuery {
  ips: string[];
}

export interface IpEnrichmentResponse {
  enrichments: IpEnrichment[];
}
