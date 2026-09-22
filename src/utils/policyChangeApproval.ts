export type ApprovalStatus = '待审批' | '同意' | '拒绝' | '已超时';
export type IssuanceMode = 'immediate' | 'scheduled';
export type TimeoutAction = 'resubmit' | 'approverSpecify';

export interface ApprovalRecord {
  id: string;
  policyId: string;
  deviceRowId: string;
  firewall: string;
  policyName: string;
  src: string;
  dst: string;
  service: string;
  action: string;
  validUntil: string;
  analysisResult: string;
  openMethod: string;
  abnormal: string;
  execStatusTag?: string;
  execStatusTime?: string;
  approvalStatus: ApprovalStatus;
  approvalRemark: string;
  approvalSubmitTime: string;
  approvalTime: string;
  issuanceMode?: IssuanceMode;
  scheduledIssueAt?: string;
  approvalDeadlineAt?: string;
  timeoutAt?: string;
  rescheduledFromTimeout?: boolean;
  remark?: string;
  verifyHint?: string;
  errorInfo?: string;
  createdAt?: string;
  /** 超时处理方式：resubmit=退回发起人重新提交, approverSpecify=审批人指定下发时间 */
  timeoutAction?: TimeoutAction;
  /** 提交时的配置快照（用于审批中编辑后更新） */
  configSnapshot?: string;
}

export interface ApprovalSubmitDeviceRow {
  id: string;
  firewall: string;
  policyName: string;
  src: string;
  dst: string;
  service: string;
  action: string;
  validUntil: string;
  analysisResult: 'none' | 'need';
  openMethod: string;
  abnormal: string;
  execStatusTag?: string;
  execStatusTime?: string;
  remark?: string;
  verifyHint?: string;
  errorInfo?: string;
  createdAt?: string;
}

export interface ApprovalSubmitOptions {
  issuanceMode: IssuanceMode;
  scheduledIssueAt?: string;
  approvalDeadlineAt: string;
  /** 超时处理方式 */
  timeoutAction: TimeoutAction;
}

export interface ApprovalProcessOptions {
  issuanceMode?: IssuanceMode;
  scheduledIssueAt?: string;
}

const STORAGE_KEY = 'policy-change-open.approvals';

function formatTextByDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function nowText() {
  return formatTextByDate(new Date());
}

function buildApprovalMockRecords(): ApprovalRecord[] {
  const now = Date.now();
  const t = (offsetMs: number) => formatTextByDate(new Date(now + offsetMs));
  return [
    {
      id: 'mock-expired-approval-1',
      policyId: 'mock-policy-expired-1',
      deviceRowId: 'mock-device-expired-1',
      firewall: '互联网出口防火墙-A',
      policyName: 'MOCK-过期审批-立即下发',
      src: '10.10.1.0/24',
      dst: '172.16.88.10',
      service: 'TCP_443',
      action: '允许',
      validUntil: '永久有效',
      analysisResult: '需要开通',
      openMethod: '自动开通',
      abnormal: '',
      execStatusTag: '待下发',
      execStatusTime: '',
      approvalStatus: '待审批',
      approvalRemark: '',
      approvalSubmitTime: t(-2 * 60 * 60 * 1000),
      approvalTime: '',
      issuanceMode: 'immediate',
      scheduledIssueAt: '',
      approvalDeadlineAt: t(-60 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟已过期数据-1',
      verifyHint: '',
      errorInfo: '',
      createdAt: t(-2 * 60 * 60 * 1000),
    },
    {
      id: 'mock-expired-approval-2',
      policyId: 'mock-policy-expired-2',
      deviceRowId: 'mock-device-expired-2',
      firewall: '核心区防火墙-B',
      policyName: 'MOCK-过期审批-定时下发',
      src: '192.168.20.15',
      dst: '10.20.30.0/24',
      service: 'UDP_53',
      action: '允许',
      validUntil: '2026-12-31 23:59:59',
      analysisResult: '需要开通',
      openMethod: '半自动（需人工确认网段）',
      abnormal: '模拟数据：用于已超时二次动作交互验证',
      execStatusTag: '待下发',
      execStatusTime: '',
      approvalStatus: '待审批',
      approvalRemark: '',
      approvalSubmitTime: t(-90 * 60 * 1000),
      approvalTime: '',
      issuanceMode: 'scheduled',
      scheduledIssueAt: t(2 * 60 * 60 * 1000),
      approvalDeadlineAt: t(-30 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟已过期数据-2',
      verifyHint: '',
      errorInfo: '',
      createdAt: t(-90 * 60 * 1000),
    },
    {
      id: 'mock-pending-approval-1',
      policyId: 'mock-policy-pending-1',
      deviceRowId: 'mock-device-pending-1',
      firewall: '园区防火墙-C',
      policyName: 'MOCK-待审批-未超时',
      src: '10.66.10.0/24',
      dst: '172.20.5.15',
      service: 'TCP_22',
      action: '允许',
      validUntil: '2027-12-31 23:59:59',
      analysisResult: '需要开通',
      openMethod: '自动开通',
      abnormal: '',
      execStatusTag: '待下发',
      execStatusTime: '',
      approvalStatus: '待审批',
      approvalRemark: '',
      approvalSubmitTime: t(-10 * 60 * 1000),
      approvalTime: '',
      issuanceMode: 'immediate',
      scheduledIssueAt: '',
      approvalDeadlineAt: t(30 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟待审批未超时',
      verifyHint: '',
      errorInfo: '',
      createdAt: t(-10 * 60 * 1000),
    },
    {
      id: 'mock-approved-immediate-1',
      policyId: 'mock-policy-approved-immediate-1',
      deviceRowId: 'mock-device-approved-immediate-1',
      firewall: '数据中心防火墙-A',
      policyName: 'MOCK-审批同意-立即下发成功',
      src: '192.168.100.10',
      dst: '10.30.40.0/24',
      service: 'TCP_443',
      action: '允许',
      validUntil: '永久有效',
      analysisResult: '需要开通',
      openMethod: '自动开通',
      abnormal: '',
      execStatusTag: '下发成功',
      execStatusTime: t(-50 * 60 * 1000),
      approvalStatus: '同意',
      approvalRemark: '审批通过，立即执行',
      approvalSubmitTime: t(-60 * 60 * 1000),
      approvalTime: t(-50 * 60 * 1000),
      issuanceMode: 'immediate',
      scheduledIssueAt: '',
      approvalDeadlineAt: t(-40 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟审批同意后立即成功',
      verifyHint: '联通验证通过',
      errorInfo: '',
      createdAt: t(-60 * 60 * 1000),
    },
    {
      id: 'mock-approved-scheduled-pending-1',
      policyId: 'mock-policy-approved-scheduled-pending-1',
      deviceRowId: 'mock-device-approved-scheduled-pending-1',
      firewall: '分支防火墙-D',
      policyName: 'MOCK-审批同意-定时待下发',
      src: '10.88.1.0/24',
      dst: '172.31.10.10',
      service: 'UDP_53',
      action: '允许',
      validUntil: '2026-12-31 23:59:59',
      analysisResult: '需要开通',
      openMethod: '半自动（需人工确认网段）',
      abnormal: '',
      execStatusTag: '待下发',
      execStatusTime: '',
      approvalStatus: '同意',
      approvalRemark: '审批通过，等待定时执行',
      approvalSubmitTime: t(-45 * 60 * 1000),
      approvalTime: t(-40 * 60 * 1000),
      issuanceMode: 'scheduled',
      scheduledIssueAt: t(40 * 60 * 1000),
      approvalDeadlineAt: t(-20 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟定时待下发',
      verifyHint: '窗口期执行',
      errorInfo: '',
      createdAt: t(-45 * 60 * 1000),
    },
    {
      id: 'mock-approved-failed-1',
      policyId: 'mock-policy-approved-failed-1',
      deviceRowId: 'mock-device-approved-failed-1',
      firewall: '核心防火墙-E',
      policyName: 'MOCK-审批同意-下发失败',
      src: '172.16.99.0/24',
      dst: '10.50.60.8',
      service: 'TCP_1521',
      action: '允许',
      validUntil: '2026-10-31 23:59:59',
      analysisResult: '需要开通',
      openMethod: '自动开通',
      abnormal: '模拟设备返回错误码',
      execStatusTag: '下发失败',
      execStatusTime: t(-25 * 60 * 1000),
      approvalStatus: '同意',
      approvalRemark: '审批通过',
      approvalSubmitTime: t(-35 * 60 * 1000),
      approvalTime: t(-30 * 60 * 1000),
      issuanceMode: 'immediate',
      scheduledIssueAt: '',
      approvalDeadlineAt: t(-15 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟下发失败状态',
      verifyHint: '需人工复核策略语法',
      errorInfo: '设备响应超时，策略未生效',
      createdAt: t(-35 * 60 * 1000),
    },
    {
      id: 'mock-rejected-approval-1',
      policyId: 'mock-policy-rejected-1',
      deviceRowId: 'mock-device-rejected-1',
      firewall: '边界防火墙-F',
      policyName: 'MOCK-审批拒绝',
      src: '10.77.20.12',
      dst: '192.168.210.0/24',
      service: 'TCP_3306',
      action: '拒绝',
      validUntil: '2026-08-31 23:59:59',
      analysisResult: '需要开通',
      openMethod: '人工开通',
      abnormal: '风险评估不通过',
      execStatusTag: '待下发',
      execStatusTime: '',
      approvalStatus: '拒绝',
      approvalRemark: '高风险端口，拒绝开通',
      approvalSubmitTime: t(-70 * 60 * 1000),
      approvalTime: t(-65 * 60 * 1000),
      issuanceMode: 'immediate',
      scheduledIssueAt: '',
      approvalDeadlineAt: t(-50 * 60 * 1000),
      timeoutAt: '',
      rescheduledFromTimeout: false,
      remark: '模拟审批拒绝状态',
      verifyHint: '建议改走堡垒机代理',
      errorInfo: '',
      createdAt: t(-70 * 60 * 1000),
    },
  ];
}

function ensureExpiredMockRecords(records: ApprovalRecord[]) {
  const mocks = buildApprovalMockRecords();
  const idSet = new Set(records.map((item) => item.id));
  const missingMocks = mocks.filter((item) => !idSet.has(item.id));
  if (missingMocks.length === 0) return records;
  return [...missingMocks, ...records];
}

function safeParse(raw: string | null): ApprovalRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ApprovalRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function listApprovalRecords(): ApprovalRecord[] {
  if (typeof window === 'undefined') return [];
  const parsed = safeParse(window.localStorage.getItem(STORAGE_KEY));
  const seeded = ensureExpiredMockRecords(parsed);
  if (seeded !== parsed) {
    saveApprovalRecords(seeded);
  }
  return seeded;
}

export function saveApprovalRecords(records: ApprovalRecord[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export function submitApprovalRecords(policyId: string, rows: ApprovalSubmitDeviceRow[], options: ApprovalSubmitOptions) {
  const current = listApprovalRecords();
  const submitTime = nowText();
  const next = [...current];

  rows.forEach((row) => {
    const id = `${policyId}::${row.id}`;
    const idx = next.findIndex((item) => item.id === id);
    const payload: ApprovalRecord = {
      id,
      policyId,
      deviceRowId: row.id,
      firewall: row.firewall,
      policyName: row.policyName,
      src: row.src,
      dst: row.dst,
      service: row.service,
      action: row.action,
      validUntil: row.validUntil,
      analysisResult: row.analysisResult === 'none' ? '无需开通' : '需要开通',
      openMethod: row.openMethod,
      abnormal: row.abnormal,
      execStatusTag: '待下发',
      execStatusTime: '',
      approvalStatus: '待审批',
      approvalRemark: '',
      approvalSubmitTime: submitTime,
      approvalTime: '',
      issuanceMode: options.issuanceMode,
      scheduledIssueAt: options.issuanceMode === 'scheduled' ? (options.scheduledIssueAt || '') : '',
      approvalDeadlineAt: options.approvalDeadlineAt,
      timeoutAt: '',
      rescheduledFromTimeout: false,
      timeoutAction: options.timeoutAction,
      configSnapshot: JSON.stringify(row),
      remark: row.remark ?? '',
      verifyHint: row.verifyHint ?? '',
      errorInfo: row.errorInfo ?? '',
      createdAt: row.createdAt ?? '',
    };
    if (idx >= 0) next[idx] = payload;
    else next.unshift(payload);
  });

  saveApprovalRecords(next);
  return { submitTime, records: next };
}

export function processApprovalRecord(id: string, result: '同意' | '拒绝', remark: string, options?: ApprovalProcessOptions) {
  const current = listApprovalRecords();
  const idx = current.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const target = current[idx];
  if (!target) return null;

  // 超时处理方式为 resubmit 时，不允许审批人操作已超时记录
  if (target.approvalStatus === '已超时' && target.timeoutAction === 'resubmit') {
    return null;
  }

  const now = nowText();
  const isApproved = result === '同意';
  const nextIssuanceMode = isApproved ? (options?.issuanceMode || target.issuanceMode || 'immediate') : (target.issuanceMode || 'immediate');
  const nextScheduledIssueAt = nextIssuanceMode === 'scheduled' ? (options?.scheduledIssueAt || target.scheduledIssueAt || '') : '';
  const nextExecStatusTag = !isApproved
    ? '待下发'
    : (nextIssuanceMode === 'immediate' ? '下发成功' : '待下发');
  const nextExecStatusTime = !isApproved
    ? ''
    : (nextIssuanceMode === 'immediate' ? now : '');
  current[idx] = {
    ...target,
    approvalStatus: result,
    execStatusTag: nextExecStatusTag,
    execStatusTime: nextExecStatusTime,
    approvalRemark: remark.trim(),
    approvalTime: now,
    issuanceMode: nextIssuanceMode,
    scheduledIssueAt: nextScheduledIssueAt,
    timeoutAt: result === '同意' ? '' : (target.timeoutAt || ''),
    rescheduledFromTimeout: target.approvalStatus === '已超时' && isApproved
      ? nextIssuanceMode === 'scheduled'
      : (target.rescheduledFromTimeout || false),
  };
  saveApprovalRecords(current);
  return current[idx];
}

/**
 * 审批中/已超时场景下，发起人更新配置快照
 */
export function updateApprovalRecordConfig(id: string, config: ApprovalSubmitDeviceRow) {
  const current = listApprovalRecords();
  const idx = current.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const target = current[idx]!;
  // 仅待审批和已超时可更新配置
  if (target.approvalStatus !== '待审批' && target.approvalStatus !== '已超时') return null;
  current[idx] = {
    ...target,
    firewall: config.firewall,
    policyName: config.policyName,
    src: config.src,
    dst: config.dst,
    service: config.service,
    action: config.action,
    validUntil: config.validUntil,
    analysisResult: config.analysisResult === 'none' ? '无需开通' : '需要开通',
    openMethod: config.openMethod,
    abnormal: config.abnormal,
    configSnapshot: JSON.stringify(config),
    remark: config.remark ?? '',
    verifyHint: config.verifyHint ?? '',
    errorInfo: config.errorInfo ?? '',
  };
  saveApprovalRecords(current);
  return current[idx];
}

/**
 * 超时后发起人重新提交（timeoutAction=resubmit 时使用）
 */
export function resubmitApprovalRecord(id: string, expectedTime: string) {
  const current = listApprovalRecords();
  const idx = current.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const target = current[idx]!;
  if (target.approvalStatus !== '已超时') return null;
  if (target.timeoutAction !== 'resubmit') return null;
  const submitTime = nowText();
  current[idx] = {
    ...target,
    approvalStatus: '待审批',
    approvalRemark: '',
    approvalSubmitTime: submitTime,
    approvalTime: '',
    approvalDeadlineAt: expectedTime,
    scheduledIssueAt: expectedTime,
    timeoutAt: '',
    rescheduledFromTimeout: true,
  };
  saveApprovalRecords(current);
  return current[idx];
}

function parseDateTime(value: string) {
  if (!value) return NaN;
  const ts = Date.parse(value.replace(/-/g, '/'));
  return Number.isNaN(ts) ? NaN : ts;
}

export function markTimedOutApprovalRecords(now = Date.now()) {
  const current = listApprovalRecords();
  let changed = 0;
  const next = current.map((item) => {
    if (item.approvalStatus !== '待审批') return item;
    const deadlineTs = parseDateTime(item.approvalDeadlineAt || '');
    if (Number.isNaN(deadlineTs) || now <= deadlineTs) return item;
    changed += 1;
    return {
      ...item,
      approvalStatus: '已超时' as ApprovalStatus,
      timeoutAt: item.timeoutAt || nowText(),
      execStatusTag: '待下发',
      execStatusTime: '',
    };
  });
  if (changed > 0) saveApprovalRecords(next);
  return changed;
}

export function runDueScheduledIssuance(now = Date.now()) {
  const current = listApprovalRecords();
  let changed = 0;
  const next = current.map((item) => {
    if (item.approvalStatus !== '同意') return item;
    if (item.issuanceMode !== 'scheduled') return item;
    if ((item.execStatusTag || '') !== '待下发') return item;
    const scheduledTs = parseDateTime(item.scheduledIssueAt || '');
    if (Number.isNaN(scheduledTs) || now < scheduledTs) return item;
    changed += 1;
    return {
      ...item,
      execStatusTag: '下发成功',
      execStatusTime: nowText(),
    };
  });
  if (changed > 0) saveApprovalRecords(next);
  return changed;
}

export function deleteApprovalRecord(id: string) {
  const current = listApprovalRecords();
  const target = current.find((item) => item.id === id);
  // 待审批/已超时（resubmit）状态允许删除，以便重新提交
  if (!target) return false;
  // 已超时且 timeoutAction=approverSpecify 时不允许删除（等待审批人处理）
  if (target.approvalStatus === '已超时' && target.timeoutAction === 'approverSpecify') return false;
  // 已审批状态（同意/拒绝）允许删除
  if (target.approvalStatus === '同意' || target.approvalStatus === '拒绝') {
    const next = current.filter((item) => item.id !== id);
    saveApprovalRecords(next);
    return true;
  }
  // 待审批 和 已超时(resubmit) 允许删除
  const next = current.filter((item) => item.id !== id);
  saveApprovalRecords(next);
  return true;
}

export function getApprovalMapByPolicyId(policyId: string) {
  const records = listApprovalRecords().filter((item) => item.policyId === policyId);
  const map: Record<string, ApprovalRecord> = {};
  records.forEach((item) => {
    map[item.deviceRowId] = item;
  });
  return map;
}
