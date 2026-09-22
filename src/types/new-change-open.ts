/**
 * 新变更 - 【开通分析】页面 类型定义
 *
 * 整合设备点亮、区域匹配、NAT匹配、路径发现、线段判定、开通管理
 * 的全链路类型体系。
 */

import type {
  LitDeviceInfo,
  NetworkPath,
  NetworkSession,
  PathNode,
  PathSegment,
  NatLabel,
  ProtocolType,
  SearchCondition,
} from './policy-change-network-path'
import type { DeviceKind } from './policy-change-adjust-target-device'

export type {
  LitDeviceInfo,
  NetworkPath,
  NetworkSession,
  PathNode,
  PathSegment,
  NatLabel,
  ProtocolType,
  SearchCondition,
  DeviceKind,
}

// ── 开通管理状态 ──

/** 开通管理 - 记录状态 */
export type OpenManageStatus =
  | 'analyzed'            // 仅分析（分析完成但未下发）
  | 'pending_approval'    // 待审批
  | 'approval_rejected'   // 审批拒绝
  | 'pending_deploy'      // 待下发
  | 'deployed'            // 下发成功
  | 'deploy_failed'       // 下发失败
  | 'cancelled'           // 已取消

export const OPEN_MANAGE_STATUS_LABELS: Record<OpenManageStatus, string> = {
  analyzed: '仅分析',
  pending_approval: '待审批',
  approval_rejected: '审批拒绝',
  pending_deploy: '待下发',
  deployed: '下发成功',
  deploy_failed: '下发失败',
  cancelled: '已取消',
}

// ── 设备点亮条件明细 ──

/** 点亮条件命中详情 */
export interface LightingConditionDetail {
  condition1_dualInterface: boolean
  condition2_dualRoute: boolean
  condition3_dualZone: boolean
  condition4_natExtended: boolean
  condition5_singleSide: boolean
}

/** 扩展设备点亮信息（含条件明细） */
export interface LitDeviceInfoExtended extends LitDeviceInfo {
  litConditionDetails: LightingConditionDetail
}

// ── 区域匹配 ──

/** 区域类型 ID（与现有保持一致） */
export type ZoneTypeId = 2 | 3 | 4 | 5 | 6 | 7

export { ZONE_TYPE_LABELS } from './policy-change-adjust-target-device'

/** 区域匹配结果 */
export interface ZoneMatchResult {
  /** 源区域 */
  srcZone: string | null
  /** 目的区域 */
  dstZone: string | null
  /** 源区域类型 ID */
  srcZoneTypeId: ZoneTypeId | null
  /** 目的区域类型 ID */
  dstZoneTypeId: ZoneTypeId | null
  /** 是否为相同区域 */
  isSameZone: boolean
  /** 是否建议"无需开通" */
  noNeedOpen: boolean
  /** 匹配说明 */
  matchDetail: string
  /** 命中的区域列表 */
  matchedZones: string[]
}

// ── NAT 匹配 ──

/** NAT 缺失类型 */
export type NatMissingType = 'SNAT缺失' | 'DNAT缺失' | null

/** NAT 匹配结果（扩展） */
export interface NatMatchResult {
  matched: boolean
  natType: 'SNAT' | 'DNAT' | null
  natRuleName: string
  beforeIp: string
  afterIp: string
  /** 转换条件描述，如 "源地址转换" */
  transformCondition: string
  /** 是否 NAT 缺失 */
  isMissing: boolean
  /** 缺失类型 */
  missingType: NatMissingType
  /** 缺失时需要开通的 NAT 策略信息（用于右侧面板回显） */
  missingPolicyInfo: string
}

// ── 线段颜色判定 ──

/** 线段颜色判定三要素 */
export interface SegmentColorResult {
  /** ACL 是否通过 */
  aclPassed: boolean
  /** 安全策略是否通过 */
  securityPolicyPassed: boolean
  /** NAT 是否通过 */
  natPassed: boolean
  /** 综合判定：三项全绿为 true */
  overallPassed: boolean
  /** 判定详情文本 */
  aclDetail: string
  policyDetail: string
  natDetail: string
}

// ── 路由判定 ──

/** 路由状态 */
export interface RouteStatus {
  /** 去向路由是否通 */
  forwardOk: boolean
  /** 回向路由是否通 */
  returnOk: boolean
  /** 综合：全通则 true */
  overallOk: boolean
  /** 去向路由详情 */
  forwardDetail: string
  /** 回向路由详情 */
  returnDetail: string
}

// ── 开通目标设备 ──

/** 设备来源 */
export type DeviceSource = '路径计算' | '手动添加'

/** 开通目标设备行 */
export interface OpenTargetDevice {
  id: string
  /** 设备来源 */
  source: DeviceSource
  /** 设备名称 */
  deviceName: string
  /** 设备 IP */
  deviceIp: string
  /** 设备类型 */
  kind: DeviceKind
  /** 是否需要开通 */
  needOpen: boolean
  /** 策略名称（自动生成格式） */
  policyName: string
  /** 源 IP */
  srcIp: string
  /** 目的 IP */
  dstIp: string
  /** 协议+端口 */
  service: string
  /** 动作 */
  action: '允许' | '拒绝'
  /** 有效期 */
  validUntil: string
  /** 开通方式 */
  openMethod: string
  /** 异常信息 */
  abnormal: string
  /** 执行状态 */
  execStatusTag: string
  /** 执行时间 */
  execStatusTime: string
  /** 是否需手动校验 */
  verifyNeedManual: boolean
  /** 手动校验是否通过 */
  verifyManualOk: boolean
  /** 是否屏蔽下发 */
  verifyBlockIssuance: boolean
  /** 校验提示 */
  verifyHint: string
  /** 错误信息 */
  errorInfo: string
  /** 所属路径 ID 列表 */
  pathIds: string[]
  /** NAT 缺失信息 */
  natMissing?: NatMissingType
  /** NAT 缺失策略信息 */
  natMissingPolicyInfo?: string
  /** 备注 */
  remark?: string
  /** 审批状态 */
  approvalStatus?: '未提交' | '待审批' | '同意' | '拒绝' | '已超时'
  /** 审批备注 */
  approvalRemark?: string
  /** 审批提交时间 */
  approvalSubmitTime?: string
  /** 审批时间 */
  approvalTime?: string
  /** 创建时间 */
  createdAt?: string
}

// ── 分析摘要 ──

/** 分析摘要 */
export interface AnalysisSummary {
  /** 检索条件快照 */
  searchCondition: SearchCondition
  /** 会话 */
  session: NetworkSession
  /** 分析时间 */
  analyzedAt: string
  /** 点亮设备总数 */
  litDeviceCount: number
  /** 发现路径总数 */
  totalPathCount: number
  /** 全通路径数 */
  fullyOpenPathCount: number
  /** 部分通路径数 */
  partiallyOpenPathCount: number
  /** 完全不通路径数 */
  fullyBlockedPathCount: number
  /** 是否存在 NAT 缺失 */
  hasNatMissing: boolean
  /** NAT 缺失的设备列表 */
  natMissingDevices: Array<{ deviceName: string; missingType: NatMissingType }>
  /** 是否存在路由不通 */
  hasRouteIssue: boolean
  /** 是否存在相同区域（无需开通） */
  hasSameZone: boolean
  /** 错误信息 */
  errorMessage: string | null
  /** 手动连线数量 */
  manualConnectionCount: number
}

// ── 全量分析结果（新变更专用） ──

/** 更多信息弹窗保存载荷 */
export interface NewChangeMoreInfoPayload {
  /** 组装后的检索条件文本 */
  inputText: string
  /** 策略名称 */
  policyName: string
  /** 域名 */
  domain: string
  /** 开启日志 */
  logEnabled: boolean
  /** 策略备注 */
  remark: string
  /** 源 IP 负责人 */
  srcOwner: string
  /** 目的 IP 负责人 */
  dstOwner: string
}

/** 新变更分析完整结果 */
export interface NewChangeAnalysisResult {
  /** 检索条件快照 */
  searchCondition: SearchCondition
  /** 当前会话 */
  session: NetworkSession
  /** 所有点亮设备（含条件明细） */
  litDevices: LitDeviceInfoExtended[]
  /** 所有发现的路径 */
  paths: NetworkPath[]
  /** 每台点亮设备的区域匹配结果 */
  zoneMatches: Record<string, ZoneMatchResult>
  /** 每台点亮设备的 NAT 匹配结果 */
  natMatches: Record<string, NatMatchResult>
  /** 每台点亮设备的路由状态 */
  routeStatuses: Record<string, RouteStatus>
  /** 每条路径的线段颜色判定 */
  segmentColors: Record<string, SegmentColorResult[]>
  /** 开通目标设备列表（路径计算） */
  pathComputedDevices: OpenTargetDevice[]
  /** 分析摘要 */
  summary: AnalysisSummary
  /** 选中的路径 ID */
  selectedPathId: string | null
  /** 错误信息 */
  errorMessage: string | null
  /** 是否分析完成 */
  analyzed: boolean
}

// ── 开通管理记录 ──

/** 开通管理记录 */
export interface OpenManageRecord {
  /** 唯一 ID */
  id: string
  /** 输入条件原始文本 */
  inputText: string
  /** 检索条件 */
  searchCondition: SearchCondition
  /** 会话 */
  session: NetworkSession
  /** 分析时间 */
  analyzedAt: string
  /** 分析摘要（序列化快照） */
  summary: AnalysisSummary
  /** 点亮设备数 */
  litDeviceCount: number
  /** 路径数 */
  pathCount: number
  /** 开通目标设备快照 */
  targetDevices: OpenTargetDevice[]
  /** 记录状态 */
  status: OpenManageStatus
  /** 关联的审批/下发工单 ID */
  relatedWorkOrderId?: string
  /** 策略名称 */
  policyName?: string
  /** 下发时间 */
  deployedAt?: string
  /** 下发失败原因 */
  deployFailReason?: string
}

// ── 检索历史（输入框旁历史检索 icon 使用） ──

/** 检索历史条目 */
export interface SearchHistoryItem {
  id: string
  /** 检索内容（输入格式回显） */
  searchText: string
  /** 检索时间 */
  searchedAt: string
  /** 关联的开通管理记录 ID */
  recordId: string
}

// ── 开通列表弹窗 ──

/** 开通列表策略条目 */
export interface PolicyListItem {
  id: string
  /** 源 IP */
  srcIp: string
  /** 目的 IP */
  dstIp: string
  /** 协议 */
  protocol: string
  /** 目的端口 */
  dstPort: string
  /** 操作 */
  editable: boolean
}

// ── 输入解析 ──

/** 简单输入解析结果 */
export interface ParsedSimpleInput {
  /** 源 IP 列表 */
  srcIps: string[]
  /** 目的 IP 列表 */
  dstIps: string[]
  /** 端口列表 */
  ports: string[]
  /** 协议 */
  protocol: ProtocolType
  /** 是否有效 */
  valid: boolean
  /** 错误信息 */
  errorMessage?: string
}

// ── 下发条件检查 ──

/** 下发条件检查结果 */
export interface DeployConditionCheck {
  /** 策略名称是否符合厂商格式 */
  policyNameFormatOk: boolean
  /** 防火墙设备获取方式不是"配置导入" */
  deviceAccessOk: boolean
  /** 防火墙已开启"允许策略下发" */
  deployAllowedOk: boolean
  /** 综合：全部通过才可下发 */
  canDeploy: boolean
  /** 阻断原因列表 */
  blockReasons: string[]
}
