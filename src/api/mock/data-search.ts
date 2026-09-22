/**
 * 数据检索 Mock 数据
 */
import type {
  NicNode,
  DataTable,
  DataSearchRecord,
  TopFilterGroup,
  TopFilterDimension,
  TopFilterItem,
  TrendDataPoint,
  MetricCategory,
} from '@/types/data-search';

// ---- 网卡与链路数据 ----
export const MOCK_NICS: NicNode[] = [
  {
    id: 'nic-1',
    name: 'eth0',
    children: [
      { id: 'link-1-1', name: 'eth0-链路1', parentId: 'nic-1' },
      { id: 'link-1-2', name: 'eth0-链路2', parentId: 'nic-1' },
      { id: 'link-1-3', name: 'eth0-链路3', parentId: 'nic-1' },
    ],
  },
  {
    id: 'nic-2',
    name: 'eth1',
    children: [
      { id: 'link-2-1', name: 'eth1-链路1', parentId: 'nic-2' },
      { id: 'link-2-2', name: 'eth1-链路2', parentId: 'nic-2' },
    ],
  },
  {
    id: 'nic-3',
    name: 'bond0',
    children: [
      { id: 'link-3-1', name: 'bond0-链路1', parentId: 'nic-3' },
      { id: 'link-3-2', name: 'bond0-链路2', parentId: 'nic-3' },
      { id: 'link-3-3', name: 'bond0-链路3', parentId: 'nic-3' },
      { id: 'link-3-4', name: 'bond0-链路4', parentId: 'nic-3' },
    ],
  },
  {
    id: 'nic-4',
    name: 'eth2',
    children: [
      { id: 'link-4-1', name: 'eth2-链路1', parentId: 'nic-4' },
    ],
  },
];

// ---- 数据表定义 ----
/** 全部事件日志表 */
const ALL_EVENT_LOG_TABLES: DataTable[] = [
  { id: 'dns', label: 'DNS', category: 'event_log', isFrequent: false },
  { id: 'ftp', label: 'FTP', category: 'event_log', isFrequent: true },
  { id: 'ssl', label: 'SSL', category: 'event_log', isFrequent: false },
  { id: 'ntp', label: 'NTP日志', category: 'event_log', isFrequent: false },
  { id: 'http', label: 'HTTP', category: 'event_log', isFrequent: true },
  { id: 'tftp', label: 'TFTP', category: 'event_log', isFrequent: false },
  { id: 'ssh', label: 'SSH', category: 'event_log', isFrequent: false },
  { id: 'dhcp', label: 'DHCP日志', category: 'event_log', isFrequent: false },
  { id: 'http_stat', label: 'HTTP统计', category: 'event_log', isFrequent: false },
  { id: 'mail', label: '邮件', category: 'event_log', isFrequent: true },
  { id: 'telnet', label: 'TELNET', category: 'event_log', isFrequent: false },
  { id: 'bt', label: 'BT日志', category: 'event_log', isFrequent: false },
  { id: 'http_file', label: 'HTTP文件', category: 'event_log', isFrequent: false },
  { id: 'smb', label: 'SMB', category: 'event_log', isFrequent: true },
  { id: 'telnet_login', label: 'TELNET登录', category: 'event_log', isFrequent: false },
  { id: 'proto_raw', label: '协议原始日志', category: 'event_log', isFrequent: false },
  { id: 'http_login', label: 'HTTP登录', category: 'event_log', isFrequent: false },
  { id: 'icmp', label: 'ICMP', category: 'event_log', isFrequent: false },
  { id: 'rdp', label: 'RDP', category: 'event_log', isFrequent: true },
  { id: 'file_restore', label: '文件还原', category: 'event_log', isFrequent: false },
  { id: 'database', label: '数据库', category: 'event_log', isFrequent: true },
  { id: 'socks', label: 'SOCKS', category: 'event_log', isFrequent: false },
  { id: 'voip', label: 'VOIP日志', category: 'event_log', isFrequent: false },
  { id: 'traffic_alarm', label: '流量告警日志', category: 'event_log', isFrequent: false },
];

/** 全部流量统计表 */
const ALL_TRAFFIC_STAT_TABLES: DataTable[] = [
  { id: 'network_perf', label: '网络性能', category: 'traffic_stat', isFrequent: true },
  { id: 'link_stat_min', label: '链路统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: true },
  { id: 'app_segment_stat_min', label: '应用网段统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: false },
  { id: 'app_segment_stat_sec', label: '应用网段统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'app_ip_stat_min', label: '应用IP统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: false },
  { id: 'segment_stat_min', label: '网段统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: true },
  { id: 'segment_stat_sec', label: '网段统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'cross_segment_stat_min', label: '网段间统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: false },
  { id: 'cross_segment_stat_sec', label: '网段间统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'conn_establish', label: '连接建立', category: 'traffic_stat', isFrequent: true },
  { id: 'data_transfer', label: '数据传输', category: 'traffic_stat', isFrequent: false },
  { id: 'conn_close', label: '连接关闭', category: 'traffic_stat', isFrequent: false },
  { id: 'event_stat', label: '事件统计', category: 'traffic_stat', isFrequent: true },
  { id: 'link_stat_sec', label: '链路统计统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'link_stat_min2', label: '链路统计统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: false },
  { id: 'app_stat_min', label: '应用统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: true },
  { id: 'app_stat_sec', label: '应用统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'ip_stat_min', label: 'IP统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: true },
  { id: 'ip_stat_sec', label: 'IP统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'app_ip_stat_sec', label: '应用IP统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'app_ip_stat_min2', label: '应用IP统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: false },
  { id: 'mac_stat_min', label: 'MAC统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: false },
  { id: 'mac_stat_sec', label: 'MAC统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'abnormal_traffic', label: '异常流量统计', category: 'traffic_stat', isFrequent: false },
  { id: 'policy_stat_min', label: '策略统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: true },
  { id: 'policy_stat_sec', label: '策略统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'host_port_stat_min', label: '主机端口统计分表', category: 'traffic_stat', bucketType: 'min', isFrequent: true },
  { id: 'host_port_stat_sec', label: '主机端口统计秒表', category: 'traffic_stat', bucketType: 'sec', isFrequent: false },
  { id: 'crawler_stat', label: '爬虫统计分表', category: 'traffic_stat', isFrequent: false },
];

export const ALL_DATA_TABLES: DataTable[] = [...ALL_EVENT_LOG_TABLES, ...ALL_TRAFFIC_STAT_TABLES];

/** 常用事件日志表 */
const FREQUENT_EVENT_LOG_TABLES: DataTable[] = ALL_EVENT_LOG_TABLES.filter((t) => t.isFrequent);

/** 常用流量统计表 */
const FREQUENT_TRAFFIC_STAT_TABLES: DataTable[] = ALL_TRAFFIC_STAT_TABLES.filter((t) => t.isFrequent);

export function getTablesByMode(mode: 'all' | 'frequent'): {
  eventLog: DataTable[];
  trafficStat: DataTable[];
} {
  if (mode === 'frequent') {
    return {
      eventLog: FREQUENT_EVENT_LOG_TABLES,
      trafficStat: FREQUENT_TRAFFIC_STAT_TABLES,
    };
  }
  return {
    eventLog: ALL_EVENT_LOG_TABLES,
    trafficStat: ALL_TRAFFIC_STAT_TABLES,
  };
}

// ---- Mock 数据检索记录 ----
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomIp(): string {
  return `${randomInt(10, 192)}.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function randomTime(base: Date, offsetMinutes: number): string {
  const d = new Date(base.getTime() - offsetMinutes * 60 * 1000);
  const y = d.getFullYear();
  const mo = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const h = pad(d.getHours());
  const mi = pad(d.getMinutes());
  const s = pad(d.getSeconds());
  return `${y}-${mo}-${day} ${h}:${mi}:${s}`;
}

const LINK_NAMES = ['eth0-链路1', 'eth0-链路2', 'eth1-链路1', 'bond0-链路1', 'bond0-链路2', 'eth2-链路1'];

export function generateMockRecords(count: number): DataSearchRecord[] {
  const now = new Date();
  const records: DataSearchRecord[] = [];

  for (let i = 0; i < count; i++) {
    const startTime = new Date(now.getTime() - randomInt(0, 60 * 24) * 60 * 1000);
    const endTime = new Date(startTime.getTime() + randomInt(1, 60) * 60 * 1000);
    const bytes = randomInt(1024, 10 * 1024 * 1024);
    const durationSec = (endTime.getTime() - startTime.getTime()) / 1000;
    const bitRate = durationSec > 0 ? ((bytes * 8) / durationSec).toFixed(2) : '0';

    records.push({
      id: `ds-${i + 1}`,
      link: LINK_NAMES[randomInt(0, LINK_NAMES.length - 1)] ?? '',
      srcIp: randomIp(),
      srcIpInfo: `中国 北京 电信`,
      dstIp: randomIp(),
      dstIpInfo: `中国 上海 联通`,
      dstPort: String(randomInt(80, 65535)),
      flowStartTime: randomTime(now, randomInt(0, 60 * 24)),
      flowEndTime: randomTime(now, randomInt(0, 60 * 12)),
      duration: `${randomInt(1, 3600)}s`,
      totalBytes: bytes,
      bitRate: `${bitRate} bps`,
    });
  }

  return records;
}

// ---- 统计指标维度 ----
export const METRIC_CATEGORIES: MetricCategory[] = [
  {
    id: 'packet_stat',
    label: '数据包统计',
    children: [
      { id: 'total_packets', label: '总数据包数', parentId: 'packet_stat' },
      { id: 'total_bytes', label: '总字节数', parentId: 'packet_stat' },
      { id: 'avg_packet_size', label: '平均包大小', parentId: 'packet_stat' },
      { id: 'packet_rate', label: '包速率', parentId: 'packet_stat' },
    ],
  },
  {
    id: 'traffic_stat',
    label: '流量统计',
    children: [
      { id: 'bit_rate', label: '比特率', parentId: 'traffic_stat' },
      { id: 'byte_rate', label: '字节速率', parentId: 'traffic_stat' },
      { id: 'flow_count', label: '流数量', parentId: 'traffic_stat' },
      { id: 'utilization', label: '带宽利用率', parentId: 'traffic_stat' },
    ],
  },
  {
    id: 'transmit_efficiency',
    label: '传输效率',
    children: [
      { id: 'throughput', label: '吞吐量', parentId: 'transmit_efficiency' },
      { id: 'goodput', label: '有效吞吐量', parentId: 'transmit_efficiency' },
      { id: 'efficiency', label: '传输效率', parentId: 'transmit_efficiency' },
    ],
  },
  {
    id: 'tcp_disorder',
    label: 'TCP乱序/重传/丢包',
    children: [
      { id: 'tcp_retrans', label: 'TCP重传数', parentId: 'tcp_disorder' },
      { id: 'tcp_lost', label: 'TCP丢包数', parentId: 'tcp_disorder' },
      { id: 'tcp_out_of_order', label: 'TCP乱序数', parentId: 'tcp_disorder' },
      { id: 'retrans_rate', label: '重传率', parentId: 'tcp_disorder' },
      { id: 'loss_rate', label: '丢包率', parentId: 'tcp_disorder' },
    ],
  },
  {
    id: 'tcp_trans_perf',
    label: 'TCP交易性能',
    children: [
      { id: 'trans_perf', label: '交易性能', parentId: 'tcp_trans_perf' },
      { id: 'trans_count', label: '交易次数', parentId: 'tcp_trans_perf' },
      { id: 'trans_time', label: '交易耗时', parentId: 'tcp_trans_perf' },
    ],
  },
  {
    id: 'tcp_window',
    label: 'TCP窗口大小',
    children: [
      { id: 'avg_window', label: '平均窗口大小', parentId: 'tcp_window' },
      { id: 'max_window', label: '最大窗口大小', parentId: 'tcp_window' },
      { id: 'min_window', label: '最小窗口大小', parentId: 'tcp_window' },
      { id: 'zero_window_count', label: '零窗口次数', parentId: 'tcp_window' },
    ],
  },
  {
    id: 'ack_delay',
    label: 'ACK时延统计',
    children: [
      { id: 'avg_ack_delay', label: '平均ACK时延', parentId: 'ack_delay' },
      { id: 'max_ack_delay', label: '最大ACK时延', parentId: 'ack_delay' },
      { id: 'min_ack_delay', label: '最小ACK时延', parentId: 'ack_delay' },
    ],
  },
  {
    id: 'session_stat',
    label: '会话统计',
    children: [
      { id: 'session_count', label: '会话数', parentId: 'session_stat' },
      { id: 'active_session', label: '活跃会话数', parentId: 'session_stat' },
      { id: 'session_duration', label: '会话持续时间', parentId: 'session_stat' },
    ],
  },
  {
    id: 'session_conn',
    label: '会话连接统计',
    children: [
      { id: 'conn_count', label: '连接数', parentId: 'session_conn' },
      { id: 'conn_success', label: '成功连接数', parentId: 'session_conn' },
      { id: 'conn_fail', label: '失败连接数', parentId: 'session_conn' },
      { id: 'concurrent_conn', label: '并发连接数', parentId: 'session_conn' },
    ],
  },
  {
    id: 'tcp_handshake',
    label: 'TCP三次握手时延',
    children: [
      { id: 'avg_handshake', label: '平均握手时延', parentId: 'tcp_handshake' },
      { id: 'max_handshake', label: '最大握手时延', parentId: 'tcp_handshake' },
      { id: 'min_handshake', label: '最小握手时延', parentId: 'tcp_handshake' },
    ],
  },
  {
    id: 'data_transfer',
    label: '数据传输',
    children: [
      { id: 'upload_traffic', label: '上行流量', parentId: 'data_transfer' },
      { id: 'download_traffic', label: '下行流量', parentId: 'data_transfer' },
      { id: 'total_traffic', label: '总流量', parentId: 'data_transfer' },
    ],
  },
];

// ---- Mock Top 过滤数据 ----
const DIMENSION_LABELS: Record<TopFilterDimension, string> = {
  link: '链路',
  dstPort: '目的端口',
  dstIp: '目的IP',
  srcIp: '源IP',
  service: '服务',
};

export function generateTopFilterGroups(records: DataSearchRecord[]): TopFilterGroup[] {
  const dimensions: TopFilterDimension[] = ['link', 'dstPort', 'dstIp', 'srcIp', 'service'];

  return dimensions.map((dim) => {
    const map = new Map<string, { count: number; bytes: number }>();

    for (const r of records) {
      let key: string;
      switch (dim) {
        case 'link':
          key = r.link;
          break;
        case 'dstPort':
          key = r.dstPort;
          break;
        case 'dstIp':
          key = r.dstIp;
          break;
        case 'srcIp':
          key = r.srcIp;
          break;
        case 'service':
          key = `${r.dstIp}:${r.dstPort}`;
          break;
        default:
          key = '';
      }
      if (!key) continue;
      const entry = map.get(key) || { count: 0, bytes: 0 };
      entry.count++;
      entry.bytes += r.totalBytes;
      map.set(key, entry);
    }

    const sorted = [...map.entries()]
      .sort((a, b) => b[1].bytes - a[1].bytes)
      .slice(0, 20);

    const items: TopFilterItem[] = sorted.map(([key, val]) => ({
      label: dim === 'service' ? (key.split(':')[0] ?? key) : key,
      value: key,
      statValue: formatBytes(val.bytes),
      statUnit: '',
      dimension: dim,
    }));

    return {
      dimension: dim,
      dimensionLabel: DIMENSION_LABELS[dim],
      items,
    };
  });
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)}Gb`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)}Mb`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(2)}Kb`;
  return `${bytes}b`;
}

// ---- Mock 趋势数据 ----
export function generateTrendData(): TrendDataPoint[] {
  const points: TrendDataPoint[] = [];
  const now = new Date();
  for (let i = 60; i >= 0; i--) {
    const t = new Date(now.getTime() - i * 60000);
    const h = pad(t.getHours());
    const m = pad(t.getMinutes());
    points.push({
      time: `${h}:${m}`,
      count: randomInt(10, 500),
    });
  }
  return points;
}
