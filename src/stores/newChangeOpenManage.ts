/**
 * 新变更 - 开通管理 + 变更历史 + 审批流程配置 Pinia Store
 *
 * 数据层定稿规则：
 * - 开通管理：每次点击"分析"自动生成记录（同条件覆盖"仅分析"记录）
 * - 变更历史：审批同意时写入（执行状态=执行中），执行后更新；无需审批直接下发同样写入（审批结果=无需审批）；NAT 不写入；只读
 * - 审批流程配置：7 来源（5 项暂未启用）、同来源唯一默认、多步骤（人工/自动/通知）
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'

// ═══════════════ 类型 ═══════════════

export type ApprovalSource =
  | '策略开通（新）'
  | '策略开通（旧）'
  | '策略收敛'
  | '策略优化'
  | 'IP回收'
  | 'IP封禁'
  | '策略继承'
  | '事件处理'

/** 变更对象类型 */
export type ChangeObjectType = 'IP' | '策略' | '事件' | '策略对象'

/** 策略对象工单明细条目（一个对象一行） */
export interface ObjectMember {
  /** 对象名称 */
  name: string
  /** 成员：地址对象显示 IP 地址，服务对象显示 协议_端口 */
  member: string
}

export type OpenManageStatus =
  | 'analyzed'          // 仅分析
  | 'pending_approval'  // 待审批
  | 'approval_rejected' // 审批拒绝
  | 'approval_agreed'   // 审批同意（待下发）
  | 'pending_deploy'    // 待下发
  | 'executing'         // 执行中
  | 'deployed'          // 下发成功
  | 'deploy_failed'     // 下发失败
  | 'cancelled'         // 已取消
  | 'withdrawn'         // 已撤销（发起人撤回）
  | 'timeout_returned'  // 已退回（审批超时，系统自动退回发起人）

export type ExecStatus = 'executing' | 'exec_success' | 'exec_failed'

export type NodeType = '人工审批' | '自动审批' | '通知'
export type ApproveMode = 'or' | 'and' // 或签 / 会签

export interface ApprovalStep {
  id: string
  name: string
  nodeType: NodeType
  users: string[]
  roles: string[]
  order: number
  /** 审批方式：或签/会签（仅人工审批有效） */
  approveMode: ApproveMode
}

export interface ApprovalFlowConfig {
  id: string
  name: string
  source: ApprovalSource
  status: '启用' | '停用'
  remark: string
  steps: ApprovalStep[]
  isDefault: boolean
  /** 使用次数（提交过审批的工单数） */
  usedCount: number
  createdAt: string
  createdBy: string
  updatedAt: string
  updatedBy: string
}

export interface OpenTargetDevice {
  id: string
  source: '路径计算' | '手动添加'
  deviceName: string
  deviceIp: string
  kind: 'firewall' | 'router' | 'load-balancer'
  needOpen: boolean
  policyName: string
  /** 策略 ID（工单详情展示） */
  policyId?: string
  srcIp: string
  /** 源对象 */
  srcObject?: string
  dstIp: string
  /** 目的对象 */
  dstObject?: string
  /** 服务对象 */
  serviceObject?: string
  service: string
  action: '允许' | '拒绝'
  validUntil: string
  openMethod: string
  abnormal: string
  execStatusTag: string
  execStatusTime: string
  verifyNeedManual: boolean
  verifyManualOk: boolean
  verifyBlockIssuance: boolean
  verifyHint: string
  errorInfo: string
  pathIds: string[]
  natMissing?: string | null
  natMissingPolicyInfo?: string
  /** 策略明细备注 */
  remark?: string
}

/** 工单流事件类型（决定时间线节点颜色） */
export type WorkflowEventType =
  | 'submit'      // 提交审批
  | 'approve'     // 审批通过
  | 'reject'      // 审批拒绝
  | 'return'      // 退回
  | 'withdraw'    // 发起人撤销审批
  | 'resubmit'    // 重新提交
  | 'deploy'      // 下发/执行
  | 'fail'        // 下发失败
  | 'cancel-exec' // 取消执行
  | 'system'      // 系统流转

/** 工单流事件（生命周期时间线） */
export interface WorkflowEvent {
  time: string
  actor: string
  action: string
  remark?: string
  type: WorkflowEventType
}

export interface ApprovalProgress {
  /** 当前进行到第几步（0-based） */
  currentStepIndex: number
  /** 当前步骤开始时间（用于超时计算） */
  stepStartedAt?: string
  /** 步骤结果记录 */
  stepResults: Array<{
    stepName: string
    nodeType: NodeType
    result: '通过' | '拒绝' | '跳过' | '退回' | '进行中'
    approver: string
    time: string
    /** 审批备注（人工审批填写，可为空） */
    remark?: string
  }>
}

export interface OpenManageRecord {
  id: string
  inputText: string
  analyzedAt: string
  status: OpenManageStatus
  session: { sourceIp: string; destIp: string; port: string; protocol: string }
  targetDevices: OpenTargetDevice[]
  /** 审批流程配置 ID（提交审批时绑定） */
  flowConfigId?: string
  flowConfigName?: string
  approvalProgress?: ApprovalProgress
  /** 期望下发时间 */
  expectedIssueAt?: string
  deployFailReason?: string
  deployedAt?: string
  /** 关联变更历史 ID */
  historyId?: string
  /** 发起人 */
  initiator?: string
  /** 工单来源 */
  source?: ApprovalSource
  /** 工单编号 */
  orderNumber?: string
  /** 动作大类（与变更历史一致：新增/编辑/删除） */
  actionBig?: ChangeActionBig
  /** 动作小类（与变更历史一致） */
  actionSmall?: ChangeActionSmall
  /** 变更对象类型 */
  objectType?: ChangeObjectType
  /** 对象名称（IP 类型为空） */
  objectName?: string
  /** 工单备注 */
  remark?: string
  /** 同批标识（如：策略删除 + 删除引用对象两单同批） */
  batchId?: string
  /** 回撤目标记录 ID（策略开通-回撤工单） */
  rollbackTargetRecordId?: string
  /** 策略对象工单明细（对象成员列表） */
  objectMembers?: ObjectMember[]
  /** 提交审批时间 */
  submittedAt?: string
  /** 最新一次审批时间（重新提交后清空） */
  lastApprovedAt?: string
  /** 回撤时间（回撤工单执行成功时写入原记录） */
  rollbackAt?: string
  /** 更多信息表单：域名 */
  domain?: string
  /** 更多信息表单：开启日志 */
  logEnabled?: boolean
  /** 更多信息表单：源 IP 负责人 */
  srcOwner?: string
  /** 更多信息表单：目的 IP 负责人 */
  dstOwner?: string
  /** 审批环节中被退回发起人（重新提交时据此恢复） */
  approvalReturned?: boolean
  /** 工单流事件（生命周期时间线） */
  events?: WorkflowEvent[]
}

export type ChangeActionBig = '新增' | '编辑' | '删除'
export type ChangeActionSmall =
  | '策略下发（开通）'
  | '策略下发（封禁）'
  | '收敛策略新增'
  | '收敛策略修改'
  | '内容编辑'
  | '停用'
  | '启用'
  | '移动'
  | '合并'
  | '收敛'
  | '启用日志'
  | '备注'
  | '策略回收'
  | '策略删除'
  | '策略开通回撤'
  | '删除策略对象'

/** 动作大类选项 */
export const CHANGE_ACTION_BIGS: ChangeActionBig[] = ['新增', '编辑', '删除']

/** 动作小类选项（大类→小类二级联动） */
export const CHANGE_ACTION_SMALLS: Record<ChangeActionBig, ChangeActionSmall[]> = {
  新增: ['策略下发（开通）', '策略下发（封禁）', '收敛策略新增'],
  编辑: ['内容编辑', '停用', '启用', '移动', '合并', '收敛', '启用日志', '备注', '收敛策略修改', '策略回收'],
  删除: ['策略删除', '策略开通回撤', '删除策略对象'],
}

/** 来源 → 默认对象类型 */
export const SOURCE_OBJECT_TYPE: Record<ApprovalSource, ChangeObjectType> = {
  '策略开通（新）': '策略',
  '策略开通（旧）': '策略',
  '策略收敛': '策略',
  '策略优化': '策略',
  'IP回收': 'IP',
  'IP封禁': 'IP',
  '策略继承': '策略对象',
  '事件处理': '事件',
}

export interface ChangeHistoryRecord {
  id: string
  number: string
  workOrderName: string
  policyName: string
  source: ApprovalSource
  actionBig: ChangeActionBig
  actionSmall: string
  workOrderRemark: string
  /** 审批同意（走审批）或 无需审批（直接下发） */
  approvalResult: '审批同意' | '无需审批'
  approvalRemark: string
  flowConfigName: string
  /** 审批链路（提交人-审批员1-审批员2） */
  approvalChain: string
  submitTime: string
  approvalTime: string
  execStatus: ExecStatus
  deviceList: Array<{ name: string; source: '路径计算' | '手动添加' }>
}

// ═══════════════ 常量 ═══════════════

export const ALL_APPROVAL_SOURCES: ApprovalSource[] = [
  '策略开通（新）',
  '策略开通（旧）',
  '策略收敛',
  '策略优化',
  'IP回收',
  'IP封禁',
  '策略继承',
  '事件处理',
]

/** 暂未启用的来源（筛选标签/配置页/历史页均置灰不可点） */
export const INACTIVE_SOURCES: ApprovalSource[] = [
  'IP回收',
  'IP封禁',
  '策略继承',
  '事件处理',
]

export const OPEN_STATUS_LABELS: Record<OpenManageStatus, string> = {
  analyzed: '仅分析',
  pending_approval: '待审批',
  approval_rejected: '审批拒绝',
  approval_agreed: '待下发',
  pending_deploy: '定时下发中',
  executing: '执行中',
  deployed: '下发成功',
  deploy_failed: '下发失败',
  cancelled: '已撤销',
  withdrawn: '已撤销',
  timeout_returned: '已退回',
}

export const EXEC_STATUS_LABELS: Record<ExecStatus, string> = {
  executing: '执行中',
  exec_success: '执行成功',
  exec_failed: '执行失败',
}

export const MOCK_USERS = ['张三', '李四', '王五', '赵六', '钱七']
export const MOCK_ROLES = ['系统管理员', '安全管理员', '审计员', '运维工程师', '网络管理员']

/** 当前登录用户（原型模拟） */
export const CURRENT_USER = '张三'
/** 当前用户角色 */
export const CURRENT_USER_ROLES = ['安全管理员']
/** 距期望下发时间 ≤ 该分钟数视为“即将超时” */
export const EXPECT_IMPENDING_MINUTES = 60
/** 期望下发时间必须晚于当前时间的最小提前量（分钟） */
export const EXPECT_MIN_LEAD_MINUTES = 30
/** 审批步骤超时时长（小时）：当前步骤超时后由系统自动退回发起人 */
const APPROVAL_TIMEOUT_HOURS = 24

// ═══════════════ 工具 ═══════════════

function nowText(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function genNumber(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `CHG${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

/** 审批工单编号 */
function genOrderNumber(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `AP${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

/** 工单流事件落日志 */
function pushEvent(record: OpenManageRecord, type: WorkflowEventType, action: string, remark = '', actor = '系统') {
  record.events = record.events ?? []
  record.events.push({ time: nowText(), actor, action, remark, type })
}

/** 相对当前时间 N 分钟前/后的时间文本（用于种子数据演示超时档位） */
function relText(minutesOffset: number): string {
  const d = new Date(Date.now() + minutesOffset * 60000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** 解析 "YYYY-MM-DD HH:mm:ss"（秒可选，兼容 datetime-local 输入）为时间戳（避免 Safari 对非 ISO 格式解析失败） */
export function parseDateTime(text: string | undefined): number {
  if (!text) return NaN
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (!m) return NaN
  const sec = m[6] ?? '00'
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(sec)).getTime()
}

/** 来源枚举改名迁移：旧版命名 → 新版命名（兼容 localStorage 存量数据） */
const SOURCE_NAME_MIGRATION: Record<string, string> = {
  '策略开通（新变更）': '策略开通（新）',
  '策略开通（旧版）': '策略开通（旧）',
  '命中分析': '策略收敛',
  '安全策略': '策略优化',
}

function migrateSourceName(source: string | undefined): string | undefined {
  if (!source) return source
  return SOURCE_NAME_MIGRATION[source] ?? source
}

// ═══════════════ Store ═══════════════

const FLOW_STORAGE_KEY = 'newChangeOpen.approvalFlows'
const RECORDS_STORAGE_KEY = 'newChangeOpen.openManageRecords'
const HISTORY_STORAGE_KEY = 'newChangeOpen.changeHistory'

export const useNewChangeOpenManageStore = defineStore('newChangeOpenManage', () => {
  // ── 审批流程配置 ──
  const flowConfigs = ref<ApprovalFlowConfig[]>(loadFlows())

  // ── 开通管理记录 ──
  const openRecords = ref<OpenManageRecord[]>(loadRecords())

  // ── 变更历史 ──
  const historyRecords = ref<ChangeHistoryRecord[]>(loadHistory())

  // ═════════ 审批流程配置方法 ═════════

  function createFlow(partial: Partial<ApprovalFlowConfig>): ApprovalFlowConfig {
    const now = nowText()
    return {
      id: genId('flow'),
      name: partial.name ?? '',
      source: partial.source ?? '策略开通（新）',
      status: partial.status ?? '启用',
      remark: partial.remark ?? '',
      steps: partial.steps ?? [],
      isDefault: partial.isDefault ?? false,
      usedCount: 0,
      createdAt: now,
      createdBy: '当前用户',
      updatedAt: now,
      updatedBy: '当前用户',
    }
  }

  function addFlow(partial: Partial<ApprovalFlowConfig>) {
    const flow = createFlow(partial)
    if (flow.isDefault) {
      flowConfigs.value.forEach(f => {
        if (f.source === flow.source) f.isDefault = false
      })
    }
    // 同来源首个启用流程自动设默认
    if (!flow.isDefault && !flowConfigs.value.some(f => f.source === flow.source && f.isDefault) && flow.status === '启用') {
      flow.isDefault = true
    }
    flowConfigs.value.unshift(flow)
    saveFlows()
    return flow
  }

  function updateFlow(id: string, patch: Partial<ApprovalFlowConfig>) {
    const flow = flowConfigs.value.find(f => f.id === id)
    if (!flow) return
    if (patch.isDefault && flow.isDefault === false) {
      flowConfigs.value.forEach(f => {
        if (f.source === flow.source) f.isDefault = false
      })
    }
    Object.assign(flow, patch, { updatedAt: nowText(), updatedBy: '当前用户' })
    saveFlows()
  }

  function removeFlow(id: string): { ok: boolean; reason: string } {
    const flow = flowConfigs.value.find(f => f.id === id)
    if (!flow) return { ok: false, reason: '配置不存在' }
    const inUseCount = openRecords.value.filter(r => r.flowConfigId === id && (r.status === 'pending_approval' || r.status === 'approval_agreed' || r.status === 'pending_deploy')).length
    if (inUseCount > 0) {
      return { ok: false, reason: `当前有 ${inUseCount} 条工单正在使用，请等待工单完结后再删除` }
    }
    if (flow.usedCount > 0) {
      return { ok: false, reason: '该配置已被使用过，仅允许删除从未被使用的配置' }
    }
    flowConfigs.value = flowConfigs.value.filter(f => f.id !== id)
    saveFlows()
    return { ok: true, reason: '' }
  }

  function toggleFlowStatus(id: string, next: '启用' | '停用'): { ok: boolean; reason: string } {
    const flow = flowConfigs.value.find(f => f.id === id)
    if (!flow) return { ok: false, reason: '配置不存在' }
    if (next === '停用') {
      const inUseCount = openRecords.value.filter(r => r.flowConfigId === id && (r.status === 'pending_approval' || r.status === 'approval_agreed' || r.status === 'pending_deploy')).length
      if (inUseCount > 0) {
        return { ok: false, reason: `当前有 ${inUseCount} 条工单正在使用，请等待工单完结后再停用` }
      }
    }
    flow.status = next
    flow.updatedAt = nowText()
    flow.updatedBy = '当前用户'
    saveFlows()
    return { ok: true, reason: '' }
  }

  function getDefaultFlow(source: ApprovalSource): ApprovalFlowConfig | null {
    return flowConfigs.value.find(f => f.source === source && f.isDefault && f.status === '启用') ?? null
  }

  function getEnabledFlows(source: ApprovalSource): ApprovalFlowConfig[] {
    return flowConfigs.value.filter(f => f.source === source && f.status === '启用')
  }

  // ═════════ 开通管理记录方法 ═════════

  function addOrUpdateAnalysisRecord(
    inputText: string,
    session: OpenManageRecord['session'],
    targetDevices: OpenTargetDevice[],
    extras?: { domain?: string; logEnabled?: boolean; srcOwner?: string; dstOwner?: string },
  ): OpenManageRecord {
    const base = {
      domain: extras?.domain ?? '',
      logEnabled: extras?.logEnabled ?? false,
      srcOwner: extras?.srcOwner ?? '',
      dstOwner: extras?.dstOwner ?? '',
    }
    // 同条件覆盖"仅分析"记录
    const existing = openRecords.value.find(r => r.inputText === inputText && r.status === 'analyzed')
    if (existing) {
      existing.analyzedAt = nowText()
      existing.session = { ...session }
      existing.targetDevices = targetDevices.map(d => ({ ...d }))
      existing.source = '策略开通（新）'
      Object.assign(existing, base)
      saveRecords()
      return existing
    }
    const record: OpenManageRecord = {
      id: genId('rec'),
      inputText,
      analyzedAt: nowText(),
      status: 'analyzed',
      session: { ...session },
      targetDevices: targetDevices.map(d => ({ ...d })),
      source: '策略开通（新）',
      ...base,
    }
    openRecords.value.unshift(record)
    saveRecords()
    return record
  }

  /**
   * 查看弹窗内的调整保存：仅"仅分析""下发失败"状态可调整；
   * 同步更新会话、更多信息字段与目标设备行（源/目的/服务/动作/有效期/策略名称）。
   */
  function updateAnalyzedRecord(
    recordId: string,
    payload: {
      policyName: string
      srcIp: string
      dstIp: string
      protocol: string
      port: string
      action: '允许' | '拒绝'
      validUntil: string
      domain: string
      logEnabled: boolean
      remark: string
      srcOwner: string
      dstOwner: string
    },
  ): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.status !== 'analyzed' && record.status !== 'deploy_failed') {
      return { ok: false, reason: '当前状态不支持调整' }
    }
    const serviceBase = payload.protocol === 'TCP/UDP' ? 'TCP_UDP' : payload.protocol
    const service = payload.port ? `${serviceBase}_${payload.port}` : serviceBase
    record.session = {
      sourceIp: payload.srcIp || 'any',
      destIp: payload.dstIp || 'any',
      port: payload.port,
      protocol: payload.protocol,
    }
    record.domain = payload.domain
    record.logEnabled = payload.logEnabled
    record.remark = payload.remark
    record.srcOwner = payload.srcOwner
    record.dstOwner = payload.dstOwner
    for (const d of record.targetDevices) {
      d.policyName = payload.policyName || d.policyName
      d.srcIp = payload.srcIp || 'any'
      d.dstIp = payload.dstIp || 'any'
      d.service = service
      d.action = payload.action
      d.validUntil = payload.validUntil || '永久有效'
      d.execStatusTag = '待下发'
      d.execStatusTime = ''
    }
    saveRecords()
    return { ok: true, reason: '' }
  }

  function updateRecordStatus(id: string, status: OpenManageStatus, extra?: Partial<OpenManageRecord>) {
    const record = openRecords.value.find(r => r.id === id)
    if (!record) return
    Object.assign(record, extra ?? {})
    record.status = status
    saveRecords()
  }

  function removeAnalyzedRecord(id: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === id)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.status !== 'analyzed' && record.status !== 'cancelled' && record.status !== 'withdrawn' && record.status !== 'timeout_returned') {
      return { ok: false, reason: '仅允许删除"仅分析""已取消""已撤销"或"已退回"状态的记录' }
    }
    openRecords.value = openRecords.value.filter(r => r.id !== id)
    saveRecords()
    return { ok: true, reason: '' }
  }

  // ═════════ 审批提交与流转 ═════════

  /**
   * 提交审批：期望下发时间为空 → 审批同意后落“待下发”；填写未来时间（≥当前+30分钟）→ 落“定时下发中”
   */
  function submitForApproval(recordId: string, flowConfigId: string, expectedIssueAt: string): { ok: boolean; reason: string } {
    const flow = flowConfigs.value.find(f => f.id === flowConfigId)
    if (!flow) return { ok: false, reason: '审批流程不存在' }
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (expectedIssueAt) {
      const at = parseDateTime(expectedIssueAt)
      if (Number.isNaN(at)) return { ok: false, reason: '期望下发时间格式错误' }
      if (at <= Date.now() + EXPECT_MIN_LEAD_MINUTES * 60000) {
        return { ok: false, reason: `期望下发时间必须晚于当前时间 ${EXPECT_MIN_LEAD_MINUTES} 分钟` }
      }
    }
    flow.usedCount += 1
    record.flowConfigId = flow.id
    record.flowConfigName = flow.name
    record.expectedIssueAt = expectedIssueAt || ''
    record.status = 'pending_approval'
    record.initiator = CURRENT_USER
    record.source = flow.source
    record.orderNumber = genOrderNumber()
    record.submittedAt = nowText()
    record.actionBig = '新增'
    record.actionSmall = '策略下发（开通）'
    record.objectType = SOURCE_OBJECT_TYPE[flow.source]
    record.objectName = record.objectName ?? record.targetDevices[0]?.policyName ?? ''
    record.approvalReturned = false
    record.approvalProgress = {
      currentStepIndex: 0,
      stepStartedAt: nowText(),
      stepResults: flow.steps.map(s => ({
        stepName: s.name,
        nodeType: s.nodeType,
        result: '进行中',
        approver: '',
        time: '',
      })),
    }
    record.events = [{ time: nowText(), actor: CURRENT_USER, action: '提交审批', type: 'submit' }]
    saveFlows()
    saveRecords()
    return { ok: true, reason: '' }
  }

  /** 审批人处理当前步骤 */
  function processCurrentStep(recordId: string, result: '通过' | '拒绝', approver: string, remark: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.initiator === CURRENT_USER) return { ok: false, reason: '发起人不能审批自己的工单' }
    if (record.status !== 'pending_approval' || !record.approvalProgress) return { ok: false, reason: '工单不在审批中' }
    const flow = flowConfigs.value.find(f => f.id === record.flowConfigId)
    if (!flow) return { ok: false, reason: '审批流程不存在' }

    const progress = record.approvalProgress
    const stepIndex = progress.currentStepIndex
    const step = flow.steps[stepIndex]
    if (!step) return { ok: false, reason: '流程步骤异常' }
    const stepResult = progress.stepResults[stepIndex]
    if (!stepResult) return { ok: false, reason: '步骤记录异常' }

    stepResult.result = result
    stepResult.approver = approver
    stepResult.time = nowText()
    stepResult.remark = remark
    pushEvent(record, result === '通过' ? 'approve' : 'reject', `${step.name} — ${result}`, remark, approver)

    if (result === '拒绝') {
      record.status = 'approval_rejected'
      saveRecords()
      return { ok: true, reason: '' }
    }

    // 通过 → 流转
    return advanceToNextStep(record, flow, remark)
  }

  /** 流转到下一步；全部完成则审批同意 */
  function advanceToNextStep(record: OpenManageRecord, flow: ApprovalFlowConfig, remark: string): { ok: boolean; reason: string } {
    const progress = record.approvalProgress!
    let nextIndex = progress.currentStepIndex + 1
    // 跳过自动审批/通知节点
    while (nextIndex < flow.steps.length) {
      const step = flow.steps[nextIndex]!
      if (step.nodeType === '人工审批') break
      // 自动审批：模拟通过；通知：不阻塞自动通过
      progress.stepResults[nextIndex] = {
        stepName: step.name,
        nodeType: step.nodeType,
        result: '通过',
        approver: '系统',
        time: nowText(),
        remark: '',
      }
      nextIndex += 1
    }

    if (nextIndex >= flow.steps.length) {
      // 审批同意：已定时（期望时间在未来）→ 定时下发中；否则 → 待下发
      record.status = isFutureExpected(record) ? 'pending_deploy' : 'approval_agreed'
      record.lastApprovedAt = nowText()
      progress.currentStepIndex = nextIndex
      const history = createHistoryRecord(record, flow, remark)
      record.historyId = history.id
      pushEvent(record, 'approve', '审批通过 — 全部步骤完成', remark, '系统')
      saveRecords()
      saveHistory()
      return { ok: true, reason: '' }
    }

    progress.currentStepIndex = nextIndex
    progress.stepResults[nextIndex]!.result = '进行中'
    progress.stepStartedAt = nowText()
    saveRecords()
    return { ok: true, reason: '' }
  }

  /** 期望下发时间是否为未来（用于审批同意后落“定时下发中”） */
  function isFutureExpected(record: OpenManageRecord): boolean {
    if (!record.expectedIssueAt) return false
    const at = parseDateTime(record.expectedIssueAt)
    if (Number.isNaN(at)) return false
    return at > Date.now()
  }

  function createHistoryRecord(record: OpenManageRecord, flow: ApprovalFlowConfig, remark: string): ChangeHistoryRecord {
    const chain = [record.initiator ?? '当前用户', ...flow.steps.map(s => s.users[0] ?? s.roles[0] ?? '系统')].join('-')
    const history: ChangeHistoryRecord = {
      id: genId('hist'),
      number: genNumber(),
      workOrderName: `工单-${record.inputText.slice(0, 20)}`,
      policyName: record.targetDevices[0]?.policyName ?? '',
      source: flow.source,
      actionBig: record.actionBig ?? '新增',
      actionSmall: record.actionSmall ?? '策略下发（开通）',
      workOrderRemark: record.remark ?? '',
      approvalResult: '审批同意',
      approvalRemark: remark,
      flowConfigName: flow.name,
      approvalChain: chain,
      submitTime: record.analyzedAt,
      approvalTime: nowText(),
      execStatus: 'executing',
      deviceList: record.targetDevices.map(d => ({ name: d.deviceName, source: d.source })),
    }
    historyRecords.value.unshift(history)
    return history
  }

  // ═════════ 撤回与重新提交 ═════════

  /** 发起人撤销审批：待审批 → 已撤销；审批人待办中直接消失，发起人可重新提交（撤回/取消统一为撤销） */
  function withdrawApproval(recordId: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.initiator !== CURRENT_USER) return { ok: false, reason: '仅发起人可撤销该工单' }
    if (record.status !== 'pending_approval') return { ok: false, reason: '仅待审批状态的工单可撤销' }
    record.status = 'withdrawn'
    pushEvent(record, 'withdraw', '发起人撤销审批', '', CURRENT_USER)
    saveRecords()
    return { ok: true, reason: '' }
  }

  /** 取消执行：审批同意后、执行前；清理历史记录并转为已撤销（保留流程轨迹，可重新提交） */
  function cancelExecution(recordId: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.status !== 'approval_agreed' && record.status !== 'pending_deploy') {
      return { ok: false, reason: '当前状态不支持取消执行' }
    }
    if (record.historyId) {
      historyRecords.value = historyRecords.value.filter(h => h.id !== record.historyId)
      saveHistory()
    }
    record.status = 'withdrawn'
    record.historyId = undefined
    record.approvalReturned = false
    pushEvent(record, 'cancel-exec', '发起人撤销执行', '', CURRENT_USER)
    saveRecords()
    return { ok: true, reason: '' }
  }

  // ═════════ 撤回与重新提交 ═════════

  /** 重新提交审批（审批拒绝 / 已撤销 / 已退回后），原条目恢复为待审批，流程从头流转，不重复计使用次数 */
  function resubmitForApproval(recordId: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    const isRejected = record.status === 'approval_rejected'
    const isWithdrawn = record.status === 'withdrawn'
    const isTimeoutReturned = record.status === 'timeout_returned'
    if (!isRejected && !isWithdrawn && !isTimeoutReturned) return { ok: false, reason: '仅"审批拒绝""已撤销"或"已退回"的工单支持重新提交' }
    const flow = flowConfigs.value.find(f => f.id === record.flowConfigId)
    if (!flow) return { ok: false, reason: '原审批流程不存在，请重新走开通分析下发' }
    record.flowConfigName = flow.name
    record.status = 'pending_approval'
    record.submittedAt = nowText()
    record.lastApprovedAt = undefined
    record.approvalReturned = false
    record.approvalProgress = {
      currentStepIndex: 0,
      stepStartedAt: nowText(),
      stepResults: flow.steps.map(s => ({
        stepName: s.name,
        nodeType: s.nodeType,
        result: '进行中',
        approver: '',
        time: '',
      })),
    }
    pushEvent(record, 'resubmit', '重新提交审批', '', CURRENT_USER)
    saveRecords()
    return { ok: true, reason: '' }
  }

  /** 用户是否属于某步骤审批人（用户或角色任一命中） */
  function userInStep(step: ApprovalStep, user: string, roles: string[]): boolean {
    return step.users.includes(user) || step.roles.some(r => roles.includes(r))
  }

  // ═════════ 审批工单删除 ═════════

  /** 删除审批工单：仅发起人可删；待下发/定时下发中可删（同步清理变更历史）；审批中且有人处理过不可删；已下发不可删 */
  function deleteApprovalRecord(recordId: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.initiator !== CURRENT_USER) return { ok: false, reason: '仅发起人可删除该工单' }
    const deletableTerminal = record.status === 'approval_rejected'
      || record.status === 'deploy_failed'
      || record.status === 'cancelled'
      || record.status === 'withdrawn'
      || record.status === 'timeout_returned'
      || record.status === 'approval_agreed'
      || record.status === 'pending_deploy'
    if (record.status === 'pending_approval') {
      const processed = record.approvalProgress?.stepResults.some(s => s.result !== '进行中') ?? false
      if (processed) return { ok: false, reason: '已有审批人处理过，不可删除（可等待流程完结后处理）' }
    } else if (!deletableTerminal) {
      return { ok: false, reason: '当前状态不可删除' }
    }
    if (record.historyId) {
      historyRecords.value = historyRecords.value.filter(h => h.id !== record.historyId)
      saveHistory()
    }
    openRecords.value = openRecords.value.filter(r => r.id !== recordId)
    saveRecords()
    return { ok: true, reason: '' }
  }

  // ═════════ 执行下发 ═════════

  function executeDeploy(recordId: string, success: boolean, failReason = ''): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.status === 'deployed') return { ok: false, reason: '该记录已下发成功' }

    if (success) {
      record.status = 'deployed'
      record.deployedAt = nowText()
      record.deployFailReason = ''
      pushEvent(record, 'deploy', '执行下发 — 下发成功', '', CURRENT_USER)
      if (record.historyId) {
        const history = historyRecords.value.find(h => h.id === record.historyId)
        if (history) history.execStatus = 'exec_success'
      }
      // 策略开通-回撤工单：执行完成后原记录置“已取消”并记录回撤时间
      if (record.rollbackTargetRecordId) {
        const target = openRecords.value.find(r => r.id === record.rollbackTargetRecordId)
        if (target) {
          target.status = 'cancelled'
          target.rollbackAt = nowText()
          pushEvent(target, 'cancel-exec', '回撤工单已执行 — 策略已取消', '', '系统')
        }
      }
    } else {
      record.status = 'deploy_failed'
      record.deployFailReason = failReason || '下发执行失败'
      pushEvent(record, 'fail', '执行下发 — 下发失败', record.deployFailReason, CURRENT_USER)
      if (record.historyId) {
        const history = historyRecords.value.find(h => h.id === record.historyId)
        if (history) history.execStatus = 'exec_failed'
      }
    }
    saveRecords()
    saveHistory()
    return { ok: true, reason: '' }
  }

  /** 直接下发（无需审批）—— 进入变更历史（审批结果=无需审批），不进入变更审批 */
  function directDeploy(recordId: string, success: boolean, failReason = ''): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    record.initiator = record.initiator ?? CURRENT_USER
    record.source = record.source ?? '策略开通（新）'
    if (success) {
      record.status = 'deployed'
      record.deployedAt = nowText()
    } else {
      record.status = 'deploy_failed'
      record.deployFailReason = failReason || '下发执行失败'
    }
    const execStatus: ExecStatus = success ? 'exec_success' : 'exec_failed'
    // 已写过的历史记录仅更新执行状态，避免重复写入
    const existing = record.historyId ? historyRecords.value.find(h => h.id === record.historyId) : undefined
    if (existing) {
      existing.execStatus = execStatus
    } else {
      const history: ChangeHistoryRecord = {
        id: genId('hist'),
        number: genNumber(),
        workOrderName: `工单-${record.inputText.slice(0, 20)}`,
        policyName: record.targetDevices[0]?.policyName ?? '',
        source: record.source,
        actionBig: record.actionBig ?? '新增',
        actionSmall: record.actionSmall ?? '策略下发（开通）',
        workOrderRemark: record.remark ?? '',
        approvalResult: '无需审批',
        approvalRemark: '',
        flowConfigName: '无需审批',
        approvalChain: `${record.initiator}-系统`,
        submitTime: nowText(),
        approvalTime: nowText(),
        execStatus,
        deviceList: record.targetDevices.map(d => ({ name: d.deviceName, source: d.source })),
      }
      historyRecords.value.unshift(history)
      record.historyId = history.id
    }
    pushEvent(record, success ? 'deploy' : 'fail', success ? '无需审批直接下发 — 下发成功' : '无需审批直接下发 — 下发失败', record.deployFailReason || '', record.initiator)
    saveRecords()
    saveHistory()
    return { ok: true, reason: '' }
  }

  /**
   * 无需审批-定时下发：写入定时时间，工单置"定时下发中"并写变更历史（执行状态=执行中）；
   * 到期后由 checkScheduledDeploys 自动执行下发。
   */
  function scheduleDirectDeploy(recordId: string, scheduleAt: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    const at = parseDateTime(scheduleAt)
    if (Number.isNaN(at)) return { ok: false, reason: '定时下发时间格式错误' }
    if (at <= Date.now()) return { ok: false, reason: '定时下发时间必须晚于当前时间' }
    record.initiator = record.initiator ?? CURRENT_USER
    record.source = record.source ?? '策略开通（新）'
    record.status = 'pending_deploy'
    record.expectedIssueAt = scheduleAt
    record.deployFailReason = ''
    const existing = record.historyId ? historyRecords.value.find(h => h.id === record.historyId) : undefined
    if (existing) {
      existing.execStatus = 'executing'
    } else {
      const history: ChangeHistoryRecord = {
        id: genId('hist'),
        number: genNumber(),
        workOrderName: `工单-${record.inputText.slice(0, 20)}`,
        policyName: record.targetDevices[0]?.policyName ?? '',
        source: record.source,
        actionBig: record.actionBig ?? '新增',
        actionSmall: record.actionSmall ?? '策略下发（开通）',
        workOrderRemark: record.remark ?? '',
        approvalResult: '无需审批',
        approvalRemark: '',
        flowConfigName: '无需审批',
        approvalChain: `${record.initiator}-系统`,
        submitTime: nowText(),
        approvalTime: nowText(),
        execStatus: 'executing',
        deviceList: record.targetDevices.map(d => ({ name: d.deviceName, source: d.source })),
      }
      historyRecords.value.unshift(history)
      record.historyId = history.id
    }
    pushEvent(record, 'deploy', `定时下发已创建（${scheduleAt}）`, '', record.initiator)
    saveRecords()
    saveHistory()
    return { ok: true, reason: '' }
  }

  /** 回撤（走审批同意后执行，历史记录为 删除·策略删除） */
  function rollbackDeployed(recordId: string, flowConfigName: string): { ok: boolean; reason: string } {
    const record = openRecords.value.find(r => r.id === recordId)
    if (!record) return { ok: false, reason: '记录不存在' }
    if (record.status !== 'deployed') return { ok: false, reason: '仅下发成功的记录支持回撤' }
    record.status = 'cancelled'
    pushEvent(record, 'cancel-exec', '发起人回撤已下发策略', '', CURRENT_USER)
    const history: ChangeHistoryRecord = {
      id: genId('hist'),
      number: genNumber(),
      workOrderName: `回撤-${record.inputText.slice(0, 16)}`,
      policyName: record.targetDevices[0]?.policyName ?? '',
      source: record.source ?? '策略开通（新）',
      actionBig: '删除',
      actionSmall: '策略删除',
      workOrderRemark: '回撤已下发策略',
      approvalResult: '审批同意',
      approvalRemark: '回撤审批通过',
      flowConfigName,
      approvalChain: '当前用户-系统',
      submitTime: nowText(),
      approvalTime: nowText(),
      execStatus: 'exec_success',
      deviceList: record.targetDevices.map(d => ({ name: d.deviceName, source: d.source })),
    }
    historyRecords.value.unshift(history)
    saveRecords()
    saveHistory()
    return { ok: true, reason: '' }
  }

  // ═════════ 定时下发与回撤工单 ═════════

  /** 定时下发到期自动执行：pending_deploy 到期 → 直接 deployed（历史 exec_success） */
  function checkScheduledDeploys(): void {
    let changed = false
    for (const record of openRecords.value) {
      if (record.status !== 'pending_deploy') continue
      if (!record.expectedIssueAt) continue
      const at = parseDateTime(record.expectedIssueAt)
      if (Number.isNaN(at) || at > Date.now()) continue
      record.status = 'deployed'
      record.deployedAt = nowText()
      record.deployFailReason = ''
      pushEvent(record, 'deploy', '定时下发到期 — 自动执行成功', '', '系统')
      if (record.historyId) {
        const history = historyRecords.value.find(h => h.id === record.historyId)
        if (history) history.execStatus = 'exec_success'
      }
      if (record.rollbackTargetRecordId) {
        const target = openRecords.value.find(r => r.id === record.rollbackTargetRecordId)
        if (target) {
          target.status = 'cancelled'
          target.rollbackAt = nowText()
          pushEvent(target, 'cancel-exec', '回撤工单已执行 — 策略已取消', '', '系统')
        }
      }
      changed = true
    }
    if (changed) {
      saveRecords()
      saveHistory()
    }
  }

  /**
   * 审批超时扫描：待审批工单当前步骤超过 24 小时未处理 → 系统自动退回发起人
   * （当前步骤结果置"跳过"、approver=系统，状态变已退回，可重新提交）
   */
  function checkTimeouts(): void {
    let changed = false
    for (const record of openRecords.value) {
      if (record.status !== 'pending_approval') continue
      const progress = record.approvalProgress
      if (!progress?.stepStartedAt) continue
      const start = parseDateTime(progress.stepStartedAt)
      if (Number.isNaN(start)) continue
      if (Date.now() - start <= APPROVAL_TIMEOUT_HOURS * 3600 * 1000) continue

      const step = progress.stepResults[progress.currentStepIndex]
      if (step && step.result === '进行中') {
        step.result = '跳过'
        step.approver = '系统'
        step.time = nowText()
        step.remark = `审批超时（超过 ${APPROVAL_TIMEOUT_HOURS} 小时），系统自动退回发起人`
      }
      record.status = 'timeout_returned'
      record.approvalReturned = true
      pushEvent(record, 'return', '审批超时 — 系统退回', `超过 ${APPROVAL_TIMEOUT_HOURS} 小时未处理，自动退回发起人`, '系统')
      changed = true
    }
    if (changed) saveRecords()
  }

  /**
   * 回撤走工单：为已下发策略生成一条新审批工单（来源同原策略、动作 删除·策略开通回撤）
   * 审批通过并执行后，原记录才置“已取消”。
   */
  function createRollbackWorkOrder(sourceRecordId: string): { ok: boolean; reason: string } {
    const source = openRecords.value.find(r => r.id === sourceRecordId)
    if (!source) return { ok: false, reason: '记录不存在' }
    if (source.status !== 'deployed') return { ok: false, reason: '仅下发成功的记录支持回撤' }
    const flowSource = source.source ?? '策略开通（新）'
    const flow = getDefaultFlow(flowSource) ?? getEnabledFlows(flowSource)[0]
    if (!flow) return { ok: false, reason: '该来源无可用审批流程' }
    const record: OpenManageRecord = {
      id: genId('rec'),
      inputText: `回撤-${source.inputText.slice(0, 20)}`,
      analyzedAt: nowText(),
      status: 'pending_approval',
      session: { ...source.session },
      targetDevices: source.targetDevices.map(d => ({ ...d })),
      initiator: CURRENT_USER,
      source: flowSource,
      orderNumber: genOrderNumber(),
      submittedAt: nowText(),
      objectName: source.objectName ?? source.targetDevices[0]?.policyName ?? '',
      remark: '回撤已下发策略',
      rollbackTargetRecordId: source.id,
    }
    openRecords.value.unshift(record)
    saveRecords()
    const result = submitForApproval(record.id, flow.id, '')
    if (!result.ok) return { ok: false, reason: result.reason }
    // 回撤动作在提交后覆盖（submit 默认按“新增·策略下发”写）
    record.actionBig = '删除'
    record.actionSmall = '策略开通回撤'
    record.objectType = '策略'
    saveRecords()
    return { ok: true, reason: '' }
  }

  /**
   * 来源方入口创建工单（命中分析-策略收敛 / 安全策略-策略优化）：
   * 使用该来源默认审批流程，创建后直接提交审批（走完整审批流）。
   */
  function createSourceWorkOrder(payload: {
    inputText: string
    source: ApprovalSource
    actionBig: ChangeActionBig
    actionSmall: ChangeActionSmall
    objectType: ChangeObjectType
    objectName: string
    remark?: string
    session?: { sourceIp: string; destIp: string; port: string; protocol: string }
    targetDevices?: OpenTargetDevice[]
    objectMembers?: ObjectMember[]
    batchId?: string
  }): { ok: boolean; reason: string; recordId?: string } {
    const flow = getDefaultFlow(payload.source) ?? getEnabledFlows(payload.source)[0]
    if (!flow) return { ok: false, reason: '该来源无可用审批流程' }
    const record: OpenManageRecord = {
      id: genId('rec'),
      inputText: payload.inputText,
      analyzedAt: nowText(),
      status: 'pending_approval',
      session: payload.session ?? { sourceIp: '', destIp: '', port: '', protocol: 'TCP' },
      targetDevices: payload.targetDevices ?? [],
      initiator: CURRENT_USER,
      source: payload.source,
      orderNumber: genOrderNumber(),
      submittedAt: nowText(),
      objectType: payload.objectType,
      objectName: payload.objectName,
      remark: payload.remark ?? '',
      batchId: payload.batchId,
      objectMembers: payload.objectMembers,
    }
    openRecords.value.unshift(record)
    saveRecords()
    const result = submitForApproval(record.id, flow.id, '')
    if (!result.ok) return result
    // 来源动作在提交后覆盖（submit 默认按“新增·策略下发”写）
    record.actionBig = payload.actionBig
    record.actionSmall = payload.actionSmall
    record.objectType = payload.objectType
    record.objectName = payload.objectName
    record.remark = payload.remark ?? ''
    record.objectMembers = payload.objectMembers
    saveRecords()
    return { ok: true, reason: '', recordId: record.id }
  }

  // ═════════ 持久化 ═════════

  function loadFlows(): ApprovalFlowConfig[] {
    const flows = safeParse<ApprovalFlowConfig[]>(FLOW_STORAGE_KEY, seedFlows())
    flows.forEach(f => { f.source = (migrateSourceName(f.source) ?? f.source) as ApprovalSource })
    return flows
  }
  function loadRecords(): OpenManageRecord[] {
    const records = safeParse<OpenManageRecord[]>(RECORDS_STORAGE_KEY, seedOpenRecords())
    records.forEach(r => {
      r.source = (migrateSourceName(r.source) ?? r.source) as ApprovalSource | undefined
      // 对象类型/名称回填：来源映射类型；策略类型回退策略名称
      if (!r.objectType && r.source) r.objectType = SOURCE_OBJECT_TYPE[r.source]
      if (!r.objectName && r.objectType === '策略') r.objectName = r.targetDevices[0]?.policyName ?? ''
    })
    return records
  }
  function loadHistory(): ChangeHistoryRecord[] {
    const list = safeParse<ChangeHistoryRecord[]>(HISTORY_STORAGE_KEY, seedHistory())
    list.forEach(h => { h.source = (migrateSourceName(h.source) ?? h.source) as ApprovalSource })
    return list
  }
  function saveFlows() {
    if (typeof window !== 'undefined') localStorage.setItem(FLOW_STORAGE_KEY, JSON.stringify(flowConfigs.value))
  }
  function saveRecords() {
    if (typeof window !== 'undefined') localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(openRecords.value))
  }
  function saveHistory() {
    if (typeof window !== 'undefined') localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyRecords.value))
  }

  function safeParse<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  }

  function seedFlows(): ApprovalFlowConfig[] {
    const now = nowText()
    return [
      {
        id: 'flow_seed_1',
        name: '策略开通审批流程',
        source: '策略开通（新）',
        status: '启用',
        remark: '默认审批流程',
        steps: [
          { id: 's1', name: '安全审批', nodeType: '人工审批', users: ['张三'], roles: ['安全管理员'], order: 1, approveMode: 'or' },
          { id: 's2', name: '主管审批', nodeType: '人工审批', users: ['李四'], roles: [], order: 2, approveMode: 'or' },
        ],
        isDefault: true,
        usedCount: 0,
        createdAt: now, createdBy: '系统',
        updatedAt: now, updatedBy: '系统',
      },
      {
        id: 'flow_seed_2',
        name: '安全策略审批流程',
        source: '策略优化',
        status: '停用',
        remark: '暂未接入',
        steps: [
          { id: 's3', name: '自动校验', nodeType: '自动审批', users: [], roles: [], order: 1, approveMode: 'or' },
          { id: 's4', name: '通知管理员', nodeType: '通知', users: [], roles: ['系统管理员'], order: 2, approveMode: 'or' },
        ],
        isDefault: false,
        usedCount: 0,
        createdAt: now, createdBy: '系统',
        updatedAt: now, updatedBy: '系统',
      },
    ]
  }

  /** 审批工单示例数据（相对当前时间生成，覆盖各卡片 × 期望时间三档 × 审批/执行状态） */
  function seedOpenRecords(): OpenManageRecord[] {
    const dev = (name: string): OpenTargetDevice => ({
      id: `sd-${name}`,
      source: '路径计算',
      deviceName: name,
      deviceIp: '192.168.1.10',
      kind: 'firewall',
      needOpen: true,
      policyName: `Trust-Untrust｜any-any｜${name}`,
      policyId: `POL-2026-${name.slice(0, 4)}-01`,
      srcIp: '192.168.1.0/24',
      srcObject: '办公网段',
      dstIp: '10.10.10.0/24',
      dstObject: '核心业务区',
      serviceObject: 'Web服务',
      service: 'TCP8080',
      action: '允许',
      validUntil: '',
      openMethod: '策略下发',
      abnormal: '',
      execStatusTag: '',
      execStatusTime: '',
      verifyNeedManual: false,
      verifyManualOk: false,
      verifyBlockIssuance: false,
      verifyHint: '',
      errorInfo: '',
      pathIds: [],
    })

    const base = (inputText: string, initiator: string, number: string): OpenManageRecord => ({
      id: `rec_approval_seed_${number.slice(-2)}`,
      inputText,
      analyzedAt: relText(-80),
      status: 'pending_approval',
      session: { sourceIp: '192.168.1.10', destIp: '10.10.10.50', port: '8080', protocol: 'TCP' },
      targetDevices: [dev('FW-Core-01')],
      flowConfigId: 'flow_seed_1',
      flowConfigName: '策略开通审批流程',
      initiator,
      source: '策略开通（新）',
      orderNumber: number,
      submittedAt: relText(-70),
      actionBig: '新增',
      actionSmall: '策略下发（开通）',
      objectType: '策略',
      objectName: '',
      expectedIssueAt: relText(60),
    })

    const p1 = (): OpenManageRecord['approvalProgress'] => ({
      currentStepIndex: 0,
      stepStartedAt: relText(-10),
      stepResults: [
        { stepName: '安全审批', nodeType: '人工审批', result: '进行中', approver: '', time: '' },
        { stepName: '主管审批', nodeType: '人工审批', result: '进行中', approver: '', time: '' },
      ],
    })
    const p2 = (firstRemark: string, firstApprover = '张三'): OpenManageRecord['approvalProgress'] => ({
      currentStepIndex: 1,
      stepStartedAt: relText(-30),
      stepResults: [
        { stepName: '安全审批', nodeType: '人工审批', result: '通过', approver: firstApprover, time: relText(-60), remark: firstRemark },
        { stepName: '主管审批', nodeType: '人工审批', result: '进行中', approver: '', time: '' },
      ],
    })
    const pDone = (secondRemark: string): OpenManageRecord['approvalProgress'] => ({
      currentStepIndex: 2,
      stepStartedAt: relText(-120),
      stepResults: [
        { stepName: '安全审批', nodeType: '人工审批', result: '通过', approver: '王五', time: relText(-300), remark: '安全校验通过，同意开通' },
        { stepName: '主管审批', nodeType: '人工审批', result: '通过', approver: '李四', time: relText(-240), remark: secondRemark },
      ],
    })

    const records: OpenManageRecord[] = [
      // 待我审批-即将超时（距期望下发时间 40 分钟）
      { ...base('办公网访问门户即将超时', '李四', 'AP20260818001'), expectedIssueAt: relText(40), approvalProgress: p1() },
      // 待我审批-未超时
      { ...base('办公网访问门户正常待审', '王五', 'AP20260818002'), expectedIssueAt: relText(180), approvalProgress: p1() },
      // 待我审批-已超时（期望下发时间已过 2 小时）
      { ...base('办公网访问门户期望超时', '李四', 'AP20260818003'), expectedIssueAt: relText(-120), approvalProgress: p1() },
      // 我已审批-审批同意（张三已通过步骤1，现流转至李四）
      { ...base('核心区访问数据库链路', '王五', 'AP20260818004'), expectedIssueAt: relText(120), approvalProgress: p2('安全侧无风险，同意') },
      // 我已审批-审批拒绝（张三拒绝）
      {
        ...base('办公网访问数据库被拒', '赵六', 'AP20260818005'),
        status: 'approval_rejected',
        approvalProgress: {
          currentStepIndex: 1,
          stepResults: [
            { stepName: '安全审批', nodeType: '人工审批', result: '拒绝', approver: '张三', time: relText(-60), remark: '访问目标未备案，拒绝开通' },
            { stepName: '主管审批', nodeType: '人工审批', result: '进行中', approver: '', time: '' },
          ],
        },
      },
      // 我发起-未超时（李四待审，距期望 3 小时）
      { ...base('我发起-核心链路开通', '张三', 'AP20260818006'), expectedIssueAt: relText(180), approvalProgress: p2('安全校验通过', '王五') },
      // 我发起-审批拒绝（李四拒绝：拒绝即退回发起人，可重新提交）
      {
        ...base('我发起-门户发布开通', '张三', 'AP20260818007'),
        status: 'approval_rejected',
        approvalProgress: {
          currentStepIndex: 1,
          stepResults: [
            { stepName: '安全审批', nodeType: '人工审批', result: '通过', approver: '王五', time: relText(-180), remark: '安全侧通过' },
            { stepName: '主管审批', nodeType: '人工审批', result: '拒绝', approver: '李四', time: relText(-120), remark: '开通范围描述不清，请补充后重提' },
          ],
        },
      },
      // 我发起-已超时（期望下发时间已过 1 小时）
      { ...base('我发起-办公网改造', '张三', 'AP20260818008'), expectedIssueAt: relText(-60), approvalProgress: p1() },
      // 我发起-执行中
      {
        ...base('我发起-数据库扩容', '张三', 'AP20260818009'),
        status: 'executing',
        expectedIssueAt: relText(30),
        approvalProgress: pDone('同意执行'),
      },
      // 我发起-已拒绝（李四拒绝）
      {
        ...base('我发起-高危端口开通', '张三', 'AP20260818010'),
        status: 'approval_rejected',
        approvalProgress: {
          currentStepIndex: 1,
          stepResults: [
            { stepName: '安全审批', nodeType: '人工审批', result: '通过', approver: '王五', time: relText(-180), remark: '安全评估通过' },
            { stepName: '主管审批', nodeType: '人工审批', result: '拒绝', approver: '李四', time: relText(-120), remark: '高危端口暂不允许开通' },
          ],
        },
      },
      // 我发起-待下发
      {
        ...base('我发起-核心区策略开通', '张三', 'AP20260818011'),
        status: 'approval_agreed',
        expectedIssueAt: relText(120),
        approvalProgress: pDone('同意开通'),
      },
      // 我发起-下发失败（期望时间已过 4 小时）
      {
        ...base('我发起-门户区策略开通', '张三', 'AP20260818012'),
        status: 'deploy_failed',
        deployFailReason: '模拟下发失败：设备连接超时',
        expectedIssueAt: relText(-240),
        approvalProgress: pDone('同意开通'),
      },
      // 与我无关（钱七发起、安全策略流程，不进入张三的卡片）
      {
        ...base('安全策略优化工单', '钱七', 'AP20260818013'),
        flowConfigId: 'flow_seed_2',
        flowConfigName: '安全策略审批流程',
        source: '策略优化',
        actionBig: '编辑',
        actionSmall: '停用',
        objectType: '策略',
        status: 'approval_agreed',
        approvalProgress: {
          currentStepIndex: 2,
          stepResults: [
            { stepName: '自动校验', nodeType: '自动审批', result: '通过', approver: '系统', time: relText(-600), remark: '' },
            { stepName: '通知管理员', nodeType: '通知', result: '通过', approver: '系统', time: relText(-590), remark: '' },
          ],
        },
      },
      // 我发起-下发成功
      {
        ...base('我发起-办公区链路开通', '张三', 'AP20260818014'),
        status: 'deployed',
        deployedAt: relText(-20),
        expectedIssueAt: relText(-30),
        approvalProgress: pDone('同意，尽快执行'),
      },
      // 我发起-已退回（审批超时，系统自动退回发起人）
      {
        ...base('我发起-数据库链路开通', '张三', 'AP20260818015'),
        status: 'timeout_returned',
        approvalReturned: true,
        approvalProgress: {
          currentStepIndex: 0,
          stepStartedAt: relText(-24 * 60 - 30),
          stepResults: [
            { stepName: '安全审批', nodeType: '人工审批', result: '跳过', approver: '系统', time: relText(-30), remark: '审批超时（超过 24 小时），系统自动退回发起人' },
            { stepName: '主管审批', nodeType: '人工审批', result: '进行中', approver: '', time: '' },
          ],
        },
      },
    ]

    // 基于进度与状态推导工单流事件（种子示例）
    records.forEach(r => {
      r.events = buildSeedEvents(r)
    })
    return records
  }

  /** 种子工单流事件：由 submittedAt/stepResults/status 推导 */
  function buildSeedEvents(record: OpenManageRecord): WorkflowEvent[] {
    const events: WorkflowEvent[] = []
    const fallbackTime = record.submittedAt ?? record.analyzedAt
    events.push({ time: fallbackTime, actor: record.initiator ?? '—', action: '提交审批', type: 'submit' })
    const steps = record.approvalProgress?.stepResults ?? []
    for (const s of steps) {
      if (!s.approver || !s.time || s.result === '进行中') continue
      const type: WorkflowEventType = s.result === '通过' ? 'approve' : s.result === '退回' ? 'return' : 'reject'
      events.push({ time: s.time, actor: s.approver, action: `${s.stepName} — ${s.result}`, remark: s.remark, type })
    }
    const lastStepTime = steps[steps.length - 1]?.time || fallbackTime
    switch (record.status) {
      case 'withdrawn':
        events.push({ time: fallbackTime, actor: record.initiator ?? '—', action: '发起人撤销审批', type: 'withdraw' })
        break
      case 'executing':
        events.push({ time: lastStepTime, actor: record.initiator ?? '—', action: '执行下发 — 执行中', type: 'deploy' })
        break
      case 'deployed':
        events.push({ time: record.deployedAt ?? fallbackTime, actor: record.initiator ?? '—', action: '执行下发 — 下发成功', type: 'deploy' })
        break
      case 'deploy_failed':
        events.push({ time: lastStepTime, actor: record.initiator ?? '—', action: '执行下发 — 下发失败', remark: record.deployFailReason, type: 'fail' })
        break
      case 'timeout_returned':
        events.push({ time: lastStepTime, actor: '系统', action: '审批超时 — 系统退回', type: 'return' })
        break
    }
    return events
  }

  function seedHistory(): ChangeHistoryRecord[] {
    return [
      {
        id: 'hist_seed_1',
        number: 'CHG20260801001',
        workOrderName: '办公网访问数据库',
        policyName: 'Trust-Untrust｜1.1.1.0/24-5.5.5.0/24｜TCP8080',
        source: '策略开通（新）',
        actionBig: '新增',
        actionSmall: '策略下发（开通）',
        workOrderRemark: '业务需要',
        approvalResult: '审批同意',
        approvalRemark: '通过',
        flowConfigName: '策略开通审批流程',
        approvalChain: '当前用户-张三-李四',
        submitTime: '2026-08-01 09:00:00',
        approvalTime: '2026-08-01 10:30:00',
        execStatus: 'exec_success',
        deviceList: [{ name: 'FW-A', source: '路径计算' }],
      },
      {
        id: 'hist_seed_2',
        number: 'CHG20260802002',
        workOrderName: '安全策略优化',
        policyName: 'deny-high-risk',
        source: '策略开通（旧）',
        actionBig: '编辑',
        actionSmall: '停用',
        workOrderRemark: '关闭高风险端口',
        approvalResult: '审批同意',
        approvalRemark: '',
        flowConfigName: '策略开通审批流程',
        approvalChain: '当前用户-张三',
        submitTime: '2026-08-02 14:00:00',
        approvalTime: '2026-08-02 15:00:00',
        execStatus: 'exec_success',
        deviceList: [{ name: 'FW-B', source: '路径计算' }],
      },
    ]
  }

  // 首次初始化时处理到期的定时下发
  checkScheduledDeploys()
  // 首次初始化时处理审批超时工单
  checkTimeouts()

  return {
    flowConfigs,
    openRecords,
    historyRecords,
    addFlow,
    updateFlow,
    removeFlow,
    toggleFlowStatus,
    getDefaultFlow,
    getEnabledFlows,
    addOrUpdateAnalysisRecord,
    updateAnalyzedRecord,
    updateRecordStatus,
    removeAnalyzedRecord,
    submitForApproval,
    processCurrentStep,
    withdrawApproval,
    resubmitForApproval,
    userInStep,
    deleteApprovalRecord,
    cancelExecution,
    executeDeploy,
    directDeploy,
    scheduleDirectDeploy,
    rollbackDeployed,
    checkScheduledDeploys,
    checkTimeouts,
    createRollbackWorkOrder,
    createSourceWorkOrder,
  }
})
