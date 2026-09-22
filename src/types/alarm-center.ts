/** 告警中心类型定义 */

/** 告警等级 */
export type AlarmLevel = 'high' | 'medium' | 'low';

/** 告警状态 */
export type AlarmStatus = 'pending' | 'processed';

/** 处理方式 */
export type ProcessType = 'whitelist' | 'event_confirm';

/** 告警大类 key */
export type AlarmCategoryKey = string;

/** 告警子类 key */
export type AlarmSubCategoryKey = string;

/** 告警大类定义 */
export interface AlarmCategory {
  key: AlarmCategoryKey;
  label: string;
  children: AlarmSubCategory[];
}

/** 告警子类定义 */
export interface AlarmSubCategory {
  key: AlarmSubCategoryKey;
  label: string;
}

/** 告警事件记录 */
export interface AlarmEvent {
  /** 唯一标识 */
  id: string;
  /** 告警触发时间 */
  time: string;
  /** 告警内容信息 */
  content: string;
  /** 告警名称（为空时使用类型字段） */
  name: string;
  /** 关联应用 */
  relatedApp: string;
  /** 出现次数 */
  count: number;
  /** 状态 */
  status: AlarmStatus;
  /** 处理方式 */
  processType: ProcessType | '';
  /** 处理人 */
  processor: string;
  /** 处理时间 */
  processTime: string;
  /** 处理备注 */
  processRemark: string;
  /** 类型（大类 key） */
  categoryKey: AlarmCategoryKey;
  /** 类型（大类标签） */
  categoryLabel: string;
  /** 子类型 key */
  subCategoryKey: AlarmSubCategoryKey;
  /** 子类型标签 */
  subCategoryLabel: string;
  /** 等级 */
  level: AlarmLevel;
  /** 对象：设备类型 */
  deviceType: string;
  /** 对象：设备名称 */
  deviceName: string;
  /** 会话：源 IP */
  srcIp: string;
  /** 会话：目的 IP */
  dstIp: string;
  /** 会话：目的端口 */
  dstPort: string;
}

/** Top N 档位 */
export type TopNValue = 20 | 50 | 100 | 1000 | 2000 | 5000 | 10000 | 30000 | 50000;

export const TOP_N_OPTIONS: TopNValue[] = [20, 50, 100, 1000, 2000, 5000, 10000, 30000, 50000];

/** Top N 统计维度 */
export interface TopNStats {
  /** 告警名称 Top N */
  byName: Array<{ name: string; count: number }>;
  /** 类型 Top N */
  byCategory: Array<{ categoryLabel: string; count: number }>;
  /** 等级统计 */
  byLevel: { high: number; medium: number; low: number };
  /** 子类型 Top N */
  bySubCategory: Array<{ subCategoryLabel: string; count: number }>;
}

/** 趋势图数据点 */
export interface TrendDataPoint {
  time: string;
  count: number;
}

/** 检索模式 */
export type SearchMode = 'normal' | 'advanced';

/** 告警表选择器选中状态 */
export interface AlarmTableSelection {
  /** 选中的大类 keys */
  categories: AlarmCategoryKey[];
  /** 选中的子类 keys（独立勾选） */
  subCategories: AlarmSubCategoryKey[];
}

/** 告警处理表单 */
export interface AlarmProcessForm {
  processType: ProcessType | '';
  processSameAlert: 'yes' | 'no';
  sameAlertTimeRange: [Date, Date] | null;
  sameAlertCount: number | null;
  processInfo: string;
}
