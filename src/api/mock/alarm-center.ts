/**
 * 告警中心 Mock 数据
 */
import type {
  AlarmCategory,
  AlarmCategoryKey,
  AlarmEvent,
  AlarmLevel,
  AlarmSubCategoryKey,
  AlarmTableSelection,
  ProcessType,
  TopNStats,
  TopNValue,
  TrendDataPoint,
} from '@/types/alarm-center';

// ---- 告警大类/子类枚举 ----

export const ALARM_CATEGORIES: AlarmCategory[] = [
  {
    key: 'device_alarm',
    label: '设备告警',
    children: [
      { key: 'config_change', label: '配置变更' },
      { key: 'compliance_analysis', label: '合规分析' },
      { key: 'load_imbalance', label: '负载不均' },
      { key: 'server_tcp_zero_window', label: '服务端TCP0窗口' },
      { key: 'connection_failure', label: '建联失败' },
      { key: 'response_time_spike', label: '响应时间突增' },
    ],
  },
  {
    key: 'cert_alarm',
    label: '证书告警',
    children: [{ key: 'cert_abnormal', label: '证书异常' }],
  },
  {
    key: 'device_perf_alarm',
    label: '设备性能告警',
    children: [
      { key: 'device_reset', label: '设备重置' },
      { key: 'device_no_response', label: '设备无应答' },
      { key: 'retrans_alarm', label: '重传告警' },
      { key: 'server_reset', label: '服务端重置' },
      { key: 'server_no_response', label: '服务端无应答' },
      { key: 'segment_loss', label: '分段丢失' },
    ],
  },
  {
    key: 'system_resource_alarm',
    label: '系统资源监控告警',
    children: [
      { key: 'sys_mem_alarm', label: '系统内存告警' },
      { key: 'disk_usage_alarm', label: '磁盘占用告警' },
      { key: 'jvm_usage_alarm', label: 'JVM占用告警' },
    ],
  },
  {
    key: 'policy_quality_alarm',
    label: '策略质量告警',
    children: [
      { key: 'violation_policy', label: '违规策略' },
      { key: 'invalid_deny_policy', label: '无效拒绝策略' },
      { key: 'invalid_allow_policy', label: '无效允许策略' },
      { key: 'unreasonable_policy', label: '不合理策略' },
    ],
  },
  {
    key: 'policy_perf_alarm',
    label: '策略性能告警',
    children: [
      { key: 'zero_window', label: '0窗口' },
      { key: 'retrans', label: '重传' },
      { key: 'device_access_control_fail', label: '设备访问控制失败' },
      { key: 'conn_reset', label: '建连重置' },
      { key: 'conn_no_response', label: '建连无响应' },
      { key: 'conn_fail', label: '建连失败' },
      { key: 'segment_packet_loss', label: '分段丢包' },
    ],
  },
  {
    key: 'traffic_alarm',
    label: '流量告警',
    children: [
      { key: 'link_stat_sec', label: '链路统计秒表' },
      { key: 'link_stat_min', label: '链路统计分表' },
      { key: 'mail_log', label: '邮件日志' },
      { key: 'conn_establish', label: '连接建立' },
      { key: 'conn_ratio', label: '连接环比' },
      { key: 'network_perf', label: '网络性能' },
      { key: 'segment_stat_sec', label: '网段间统计秒表' },
      { key: 'segment_stat_min', label: '网段间统计分表' },
      { key: 'network_stat_sec', label: '网段统计秒表' },
      { key: 'network_stat_min', label: '网段统计分表' },
      { key: 'policy_stat_sec', label: '策略统计秒表' },
      { key: 'policy_stat_min', label: '策略统计分表' },
      { key: 'mac_stat_sec', label: 'MAC统计秒表' },
      { key: 'mac_stat_min', label: 'MAC统计分表' },
      { key: 'crawler_stat', label: '爬虫统计' },
    ],
  },
  {
    key: 'abnormal_policy_access',
    label: '异常策略访问',
    children: [{ key: 'abnormal_access', label: '异常策略访问' }],
  },
  {
    key: 'application',
    label: '应用',
    children: [
      { key: 'app_load', label: '应用负载' },
      { key: 'app_perf', label: '应用性能' },
    ],
  },
  {
    key: 'security_alarm',
    label: '安全告警',
    children: [
      { key: 'default_login', label: '默认用户登陆' },
      { key: 'abnormal_port', label: '非正常端口' },
      { key: 'non_standard_proto', label: '非标准协议' },
      { key: 'proto_defect', label: '通讯协议缺陷' },
      { key: 'attempt_dos', label: '试图拒绝服务' },
      { key: 'attempt_info_leak', label: '试图信息泄漏' },
      { key: 'worm_activity', label: '蠕虫病毒活动' },
      { key: 'trojan', label: '网络特洛伊木马' },
      { key: 'network_scan', label: '网络扫描' },
      { key: 'admin_priv_gain', label: '管理权限获取' },
      { key: 'admin_priv_probe', label: '管理权限探测' },
    ],
  },
  {
    key: 'threat_intel',
    label: '威胁情报',
    children: [
      { key: 'domain_threat', label: '域名威胁' },
      { key: 'ip_threat', label: 'IP威胁' },
    ],
  },
  {
    key: 'domain_event',
    label: '域名事件',
    children: [
      { key: 'blacklist_domain', label: '黑名单域名' },
      { key: 'abnormal_domain', label: '异常域名' },
      { key: 'dga_domain', label: 'DGA域名' },
    ],
  },
  {
    key: 'public_network',
    label: '公网',
    children: [{ key: 'loan_resource', label: '贷款资源' }],
  },
  {
    key: 'host',
    label: '主机',
    children: [
      { key: 'service_availability', label: '服务可用性' },
      { key: 'host_resource', label: '主机资源' },
      { key: 'host_perf', label: '主机性能' },
    ],
  },
  {
    key: 'syslog_alarm',
    label: 'Syslog告警',
    children: [{ key: 'guanqun_jinchen', label: '冠群金辰警报日志' }],
  },
];

// ---- Mock 告警事件 ----

const ALARM_NAMES = ['配置变更', '合规分析告警', '防火墙告警', '证书过期', '设备重置', '磁盘占用告警', '违规策略告警'];
const DEVICE_TYPES = ['防火墙', '交换机', '路由器', 'WAF'];
const DEVICE_NAMES = ['FW-Beijing-01', 'FW-Shanghai-02', 'SW-Core-01', 'WAF-DMZ-01'];
const APPS = ['OA系统', 'ERP系统', 'CRM系统', '邮件系统', '数据库'];
const CATEGORIES_POOL = ALARM_CATEGORIES;

function randomFrom<T>(arr: readonly T[]): T {
  const idx = Math.floor(Math.random() * arr.length);
  return arr[idx]!;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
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

function randomIp(): string {
  return `${randomInt(10, 192)}.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
}

export function generateMockAlarmEvents(count: number): AlarmEvent[] {
  const now = new Date();
  const events: AlarmEvent[] = [];

  for (let i = 0; i < count; i++) {
    const cat = randomFrom(CATEGORIES_POOL);
    const sub = randomFrom(cat.children);
    const level = randomFrom<AlarmLevel>(['high', 'medium', 'low']);
    const hasSession = Math.random() > 0.3;
    const srcIp = hasSession ? randomIp() : '';
    const dstIp = hasSession ? randomIp() : '';
    const dstPort = hasSession ? String(randomInt(80, 65535)) : '';
    const isProcessed = Math.random() > 0.7;
    const processType: ProcessType | '' = isProcessed ? randomFrom<ProcessType>(['whitelist', 'event_confirm']) : '';
    const name = randomFrom(ALARM_NAMES);

    events.push({
      id: `alarm-${i + 1}-${Date.now()}`,
      time: randomTime(now, randomInt(0, 60 * 24)),
      content: `分析策略数${randomInt(100, 1000)}, 合规数${randomInt(5, 50)}, 违规数${randomInt(100, 600)}, 未找到矩阵规则${randomInt(50, 500)}`,
      name,
      relatedApp: randomFrom(APPS),
      count: randomInt(1, 100),
      status: isProcessed ? 'processed' : 'pending',
      processType,
      processor: isProcessed ? randomFrom(['张三', '李四', '王五']) : '',
      processTime: isProcessed ? randomTime(now, randomInt(60, 60 * 48)) : '',
      processRemark: isProcessed ? randomFrom(['已确认为正常业务流量', '已加入白名单', '误报已确认']) : '',
      categoryKey: cat.key,
      categoryLabel: cat.label,
      subCategoryKey: sub.key,
      subCategoryLabel: sub.label,
      level,
      deviceType: randomFrom(DEVICE_TYPES),
      deviceName: randomFrom(DEVICE_NAMES),
      srcIp,
      dstIp,
      dstPort,
    });
  }

  return events.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
}

// ---- Mock 统计 ----

export function computeTopNStats(events: AlarmEvent[], topN: TopNValue): TopNStats {
  // 按名称统计
  const nameMap = new Map<string, number>();
  for (const e of events) {
    const n = e.name || e.categoryLabel;
    nameMap.set(n, (nameMap.get(n) || 0) + 1);
  }
  const byName = [...nameMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([name, count]) => ({ name, count }));

  // 按类型统计
  const catMap = new Map<string, number>();
  for (const e of events) {
    catMap.set(e.categoryLabel, (catMap.get(e.categoryLabel) || 0) + 1);
  }
  const byCategory = [...catMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([categoryLabel, count]) => ({ categoryLabel, count }));

  // 按等级统计
  const byLevel = { high: 0, medium: 0, low: 0 };
  for (const e of events) {
    if (e.level === 'high') byLevel.high++;
    else if (e.level === 'medium') byLevel.medium++;
    else byLevel.low++;
  }

  // 按子类型统计
  const subMap = new Map<string, number>();
  for (const e of events) {
    subMap.set(e.subCategoryLabel, (subMap.get(e.subCategoryLabel) || 0) + 1);
  }
  const bySubCategory = [...subMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([subCategoryLabel, count]) => ({ subCategoryLabel, count }));

  return { byName, byCategory, byLevel, bySubCategory };
}

export function computeTrendData(events: AlarmEvent[], intervalMinutes: number = 5): TrendDataPoint[] {
  if (events.length === 0) return [];

  const times = events.map((e) => new Date(e.time).getTime());
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const intervalMs = intervalMinutes * 60 * 1000;

  const points: TrendDataPoint[] = [];
  for (let t = minTime; t <= maxTime; t += intervalMs) {
    const end = t + intervalMs;
    const count = events.filter((e) => {
      const et = new Date(e.time).getTime();
      return et >= t && et < end;
    }).length;
    const d = new Date(t);
    const h = pad(d.getHours());
    const m = pad(d.getMinutes());
    points.push({ time: `${h}:${m}`, count });
  }

  return points;
}

// ---- Mock 相同告警查询 ----

export function querySameAlerts(
  events: AlarmEvent[],
  baseEvent: AlarmEvent,
  startTime: string,
  endTime: string,
): AlarmEvent[] {
  const start = new Date(startTime).getTime();
  const end = new Date(endTime).getTime();
  return events.filter((e) => {
    const t = new Date(e.time).getTime();
    return (
      t >= start &&
      t <= end &&
      e.name === baseEvent.name &&
      e.categoryKey === baseEvent.categoryKey &&
      e.subCategoryKey === baseEvent.subCategoryKey &&
      e.level === baseEvent.level &&
      e.deviceType === baseEvent.deviceType &&
      e.deviceName === baseEvent.deviceName
    );
  });
}

// ---- Mock 过滤 ----

export function filterMockEvents(
  events: AlarmEvent[],
  opts: {
    timeRange?: [Date, Date] | null;
    tableSelection?: AlarmTableSelection;
    searchMode?: 'normal' | 'advanced';
    searchText?: string;
    topN?: TopNValue;
  },
): AlarmEvent[] {
  let filtered = [...events];

  // 时间范围过滤
  if (opts.timeRange && opts.timeRange[0] && opts.timeRange[1]) {
    const start = opts.timeRange[0].getTime();
    const end = opts.timeRange[1].getTime();
    filtered = filtered.filter((e) => {
      const t = new Date(e.time).getTime();
      return t >= start && t <= end;
    });
  }

  // 告警表选择过滤
  if (opts.tableSelection) {
    const { categories, subCategories } = opts.tableSelection;
    const hasCategoryFilter = categories.length > 0 && categories.length < ALARM_CATEGORIES.length;
    const hasSubFilter = subCategories.length > 0;

    if (hasCategoryFilter || hasSubFilter) {
      filtered = filtered.filter((e) => {
        if (hasSubFilter && subCategories.includes(e.subCategoryKey as AlarmSubCategoryKey)) return true;
        if (hasCategoryFilter && categories.includes(e.categoryKey as AlarmCategoryKey)) return true;
        if (!hasCategoryFilter && !hasSubFilter) return true;
        return false;
      });
    }
  }

  // 关键字过滤（普通检索）
  if (opts.searchMode === 'normal' && opts.searchText) {
    const kw = opts.searchText.toLowerCase();
    filtered = filtered.filter((e) => e.content.toLowerCase().includes(kw));
  }

  return filtered;
}
