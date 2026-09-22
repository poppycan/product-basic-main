import { describe, it, expect, beforeEach } from 'vitest';
import {
  submitApprovalRecords,
  processApprovalRecord,
  markTimedOutApprovalRecords,
  getApprovalMapByPolicyId,
  listApprovalRecords,
  deleteApprovalRecord,
  resubmitApprovalRecord,
  updateApprovalRecordConfig,
} from '@/utils/policyChangeApproval';

const mockRows = [
  {
    id: 'd1',
    firewall: 'DC-R20-ZX防',
    policyName: 'trust_untrust_208',
    src: '192.168.100.22',
    dst: '172.17.240.208',
    service: 'TCP_UDP_9100',
    action: '允许',
    validUntil: '永久有效',
    analysisResult: 'need' as const,
    openMethod: '自动开通',
    abnormal: '',
  },
];

const defaultOptions = {
  issuanceMode: 'immediate' as const,
  approvalDeadlineAt: '2026-06-05 23:59:59',
  timeoutAction: 'resubmit' as const,
};

describe('policyChangeApproval', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('提交审批应生成记录并更新审批状态为待审批', () => {
    const { submitTime } = submitApprovalRecords('plo_001', mockRows, defaultOptions);
    expect(submitTime).toBeTruthy();
    const map = getApprovalMapByPolicyId('plo_001');
    expect(map['d1']!.approvalStatus).toBe('待审批');
    expect(map['d1']!.approvalSubmitTime).toBe(submitTime);
  });

  it('审批通过应更新状态为同意', () => {
    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;
    processApprovalRecord(recordId, '同意', '审批通过');
    const updatedMap = getApprovalMapByPolicyId('plo_001');
    expect(updatedMap['d1']!.approvalStatus).toBe('同意');
    expect(updatedMap['d1']!.approvalRemark).toBe('审批通过');
  });

  it('审批拒绝应更新状态为拒绝', () => {
    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const map = getApprovalMapByPolicyId('plo_001');
    processApprovalRecord(map['d1']!.id, '拒绝', '不合规');
    const updated = getApprovalMapByPolicyId('plo_001');
    expect(updated['d1']!.approvalStatus).toBe('拒绝');
  });

  it('超时节点到达后审批应标记为已超时', () => {
    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const future = Date.parse('2026-06-06 12:00:00');
    const count = markTimedOutApprovalRecords(future);
    expect(count).toBeGreaterThanOrEqual(1);
    const map = getApprovalMapByPolicyId('plo_001');
    expect(map['d1']!.approvalStatus).toBe('已超时');
  });

  it('已超时+resubmit 不允许审批人操作', () => {
    submitApprovalRecords('plo_001', mockRows, {
      ...defaultOptions,
      timeoutAction: 'resubmit',
    });
    // 先标记超时
    const future = Date.parse('2026-06-06 12:00:00');
    markTimedOutApprovalRecords(future);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;
    // 审批人尝试处理应返回 null
    const result = processApprovalRecord(recordId, '同意', '超时后审批');
    expect(result).toBeNull();
  });

  it('已超时+resubmit 支持发起人重新提交', () => {
    submitApprovalRecords('plo_001', mockRows, {
      ...defaultOptions,
      timeoutAction: 'resubmit',
    });
    const future = Date.parse('2026-06-06 12:00:00');
    markTimedOutApprovalRecords(future);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;
    // 发起人重新提交
    const updated = resubmitApprovalRecord(recordId, '2026-06-10 23:59:59');
    expect(updated).not.toBeNull();
    expect(updated!.approvalStatus).toBe('待审批');
    expect(updated!.approvalDeadlineAt).toBe('2026-06-10 23:59:59');
  });

  it('已超时+approverSpecify 允许审批人处理', () => {
    submitApprovalRecords('plo_001', mockRows, {
      ...defaultOptions,
      timeoutAction: 'approverSpecify',
    });
    const future = Date.parse('2026-06-06 12:00:00');
    markTimedOutApprovalRecords(future);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;
    // 审批人处理超时记录 - 重新选择时间后下发
    const result = processApprovalRecord(recordId, '同意', '超时后同意', {
      issuanceMode: 'scheduled',
      scheduledIssueAt: '2026-06-08 10:00:00',
    });
    expect(result).not.toBeNull();
    expect(result!.approvalStatus).toBe('同意');
    expect(result!.issuanceMode).toBe('scheduled');
    expect(result!.scheduledIssueAt).toBe('2026-06-08 10:00:00');
  });

  it('审批中更新配置快照', () => {
    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;
    // 更新配置
    const updated = updateApprovalRecordConfig(recordId, {
      ...mockRows[0]!,
      src: '10.0.0.1',
      dst: '10.0.0.2',
    });
    expect(updated).not.toBeNull();
    expect(updated!.src).toBe('10.0.0.1');
    expect(updated!.dst).toBe('10.0.0.2');
  });

  it('删除审批 — 待审批状态可删除（新逻辑），同意后可删除', () => {
    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;

    // 待审批状态可删除（新逻辑支持）
    const deleted = deleteApprovalRecord(recordId);
    expect(deleted).toBe(true);

    // 重新提交
    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const map2 = getApprovalMapByPolicyId('plo_001');
    const recordId2 = map2['d1']!.id;
    // 先审批通过
    processApprovalRecord(recordId2, '同意', '');
    // 同意后可删除
    const deletedAfter = deleteApprovalRecord(recordId2);
    expect(deletedAfter).toBe(true);
    const updated = getApprovalMapByPolicyId('plo_001');
    expect(updated['d1']!).toBeUndefined();
  });

  it('已超时+approverSpecify 不可删除', () => {
    submitApprovalRecords('plo_001', mockRows, {
      ...defaultOptions,
      timeoutAction: 'approverSpecify',
    });
    const future = Date.parse('2026-06-06 12:00:00');
    markTimedOutApprovalRecords(future);
    const map = getApprovalMapByPolicyId('plo_001');
    const recordId = map['d1']!.id;
    const deleted = deleteApprovalRecord(recordId);
    expect(deleted).toBe(false);
  });

  it('listApprovalRecords 应返回所有记录（含 mock 种子数据）', () => {
    const before = listApprovalRecords().length;
    expect(before).toBe(7); // 7 条内置 mock 种子数据

    submitApprovalRecords('plo_001', mockRows, defaultOptions);
    const after = listApprovalRecords();
    expect(after.length).toBe(before + 1);
    expect(after[0]!.policyId).toBe('plo_001');
  });
});
