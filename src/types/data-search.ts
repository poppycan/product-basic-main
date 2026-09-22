/** 数据检索类型定义 */

/** 链路节点 — 网卡 */
export interface NicNode {
  id: string;
  name: string;
  children: LinkNode[];
}

/** 链路节点 — 链路 */
export interface LinkNode {
  id: string;
  name: string;
  parentId: string;
}

/** 链路选择选中项 */
export interface LinkSelection {
  nicIds: string[];
  linkIds: string[];
}

/** 数据表分类 */
export type TableCategory = 'event_log' | 'traffic_stat';

/** 数据表展示模式 */
export type TableDisplayMode = 'all' | 'frequent';

/** 数据表定义 */
export interface DataTable {
  id: string;
  label: string;
  category: TableCategory;
  bucketType?: 'min' | 'sec';
  isFrequent: boolean;
}

/** 数据表选择 */
export interface DataTableSelection {
  tableId: string;
  tableLabel: string;
}

/** 数据检索行记录（网络性能表字段） */
export interface DataSearchRecord {
  id: string;
  link: string;
  srcIp: string;
  srcIpInfo: string;
  dstIp: string;
  dstIpInfo: string;
  dstPort: string;
  flowStartTime: string;
  flowEndTime: string;
  duration: string;
  totalBytes: number;
  bitRate: string;
}

/** Top 过滤维度 */
export type TopFilterDimension = 'link' | 'dstPort' | 'dstIp' | 'srcIp' | 'service';

/** Top 过滤项 */
export interface TopFilterItem {
  label: string;
  value: string;
  statValue: string;
  statUnit: string;
  dimension: TopFilterDimension;
}

/** Top 过滤分组数据 */
export interface TopFilterGroup {
  dimension: TopFilterDimension;
  dimensionLabel: string;
  items: TopFilterItem[];
}

/** 趋势图数据点 */
export interface TrendDataPoint {
  time: string;
  count: number;
}

/** 分页信息 */
export interface Pagination {
  currentPage: number;
  pageSize: number;
  total: number;
}

/** Top N 档位 */
export type TopNValue = 20 | 50 | 100 | 1000 | 2000 | 5000 | 10000 | 30000 | 50000;

export const TOP_N_OPTIONS: TopNValue[] = [20, 50, 100, 1000, 2000, 5000, 10000, 30000, 50000];

/** 统计指标大类 */
export interface MetricCategory {
  id: string;
  label: string;
  children: MetricItem[];
}

/** 统计指标子项 */
export interface MetricItem {
  id: string;
  label: string;
  parentId: string;
}

/** 指标选择 */
export interface MetricSelection {
  categoryId: string;
  itemId: string;
  itemLabel: string;
}
