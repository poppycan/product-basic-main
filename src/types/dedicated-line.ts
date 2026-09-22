/** 专线管理 - 类型定义 */

/** IP 网段 */
export interface IpMask {
  ip: string; // e.g. "10.0.0.0"
  mask: number; // e.g. 24
}

/** 运营商枚举 */
export type CarrierType = 'telecom' | 'mobile' | 'unicom';

export const CARRIER_LABELS: Record<CarrierType, string> = {
  telecom: '电信',
  mobile: '移动',
  unicom: '联通',
};

export const CARRIER_OPTIONS = [
  { value: 'telecom', label: '电信' },
  { value: 'mobile', label: '移动' },
  { value: 'unicom', label: '联通' },
] as const;

/** 专线信息 */
export interface DedicatedLine {
  id: string;
  code?: string; // 编号
  name: string; // 名称
  type?: string; // 类型
  businessDomain?: string; // 业务域
  localIp?: string; // 本端IP
  remoteIp?: string; // 对端IP
  enabled: boolean; // 专线状态（启用/停用）
  principal?: string; // 负责人
  principalPhone?: string; // 负责人电话
  principalEmail?: string; // 负责人邮箱
  carrier?: CarrierType; // 运营商
  bandwidth?: number; // 带宽（Mbps）
  groupId?: string; // 专线组ID
  groupName?: string; // 专线组名称
  remark?: string; // 备注
  targetSegments: IpMask[]; // 目标网段子表
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

/** 设备专线匹配规则 */
export interface DeviceLineMatchRule {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  deviceEnabled: boolean; // 防火墙自身启用状态
  matchEnabled: boolean; // 专线匹配状态（启用/停用）
  matchZoneIds?: string[]; // 匹配区域
  remark?: string;
  createdBy?: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt: string;
}

/** 专线关联计算结果 */
export interface LineAssociation {
  lineId: string;
  lineName: string;
  lineNo: string; // 专线号
  associatedPolicies: string[]; // 关联策略ID列表
  associatedApps: string[]; // 关联应用名称列表
  calculatedAt: string; // 计算时间
}

/** 专线表单数据（用于弹窗） */
export interface DedicatedLineForm {
  id?: string;
  code: string;
  name: string;
  type: string;
  businessDomain: string;
  localIp: string;
  remoteIp: string;
  enabled: boolean;
  principal: string;
  principalPhone: string;
  principalEmail: string;
  carrier: CarrierType | '';
  bandwidth: number | undefined;
  groupId: string;
  remark: string;
  targetSegments: IpMask[];
}

/** 专线组 */
export interface LineGroup {
  id: string;
  name: string;
  remark?: string;
}

/** 专线关联关系行（Tab 2 列表） */
export interface LineAssociationRow {
  id: string;
  lineId: string;
  lineName: string;
  lineNo: string;
  policyCount: number;
  appCount: number;
  policies: LineAssociationPolicyDetail[];
  apps: LineAssociationAppDetail[];
  calculatedAt: string; // 计算时间 yyyy-MM-dd HH:mm
}

/** 关联策略明细 */
export interface LineAssociationPolicyDetail {
  name: string;
  id: string;
  srcIp: string;
  dstIp: string;
  srcZone: string;
  dstZone: string;
  port: string;
  action: string;
  deviceName: string;
  snat: string;
  dnat: string;
}

/** 应用规则项 */
export interface AppRule {
  ip: string;
  port: string;
  protocol: string;
}

/** 关联应用明细 */
export interface LineAssociationAppDetail {
  name: string;
  business: string;
  rules: AppRule[];
}

/** 专线组树节点 */
export interface LineGroupTreeNode {
  id: string;
  label: string;
  isGroup: boolean;
  groupId?: string;
  count?: number;
  children?: LineGroupTreeNode[];
}
