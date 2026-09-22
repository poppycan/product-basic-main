import { beforeEach, describe, expect, it } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useNewChangeOpenManageStore, OPEN_STATUS_LABELS } from '@/stores/newChangeOpenManage'

describe('新变更-审批超时自动处理', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  function createPendingRecord() {
    const store = useNewChangeOpenManageStore()
    const record = store.addOrUpdateAnalysisRecord(
      '1.1.1.1>2.2.2.2:443',
      { sourceIp: '1.1.1.1', destIp: '2.2.2.2', port: '443', protocol: 'TCP' },
      [],
    )
    const flow = store.getDefaultFlow('策略开通（新）')
    expect(flow).toBeTruthy()
    const submit = store.submitForApproval(record.id, flow!.id, '')
    expect(submit.ok).toBe(true)
    return { store, record }
  }

  it('当前步骤超过 24 小时未处理 → 系统自动退回发起人', () => {
    const { store, record } = createPendingRecord()
    // 模拟当前步骤 25 小时前开始
    record.approvalProgress!.stepStartedAt = '2020-01-01 00:00:00'

    store.checkTimeouts()

    expect(record.status).toBe('timeout_returned')
    expect(OPEN_STATUS_LABELS[record.status]).toBe('已退回')
    expect(record.approvalReturned).toBe(true)
    expect(record.approvalProgress!.stepResults[0]?.result).toBe('跳过')
    expect(record.approvalProgress!.stepResults[0]?.approver).toBe('系统')
    expect(record.events?.some(e => e.type === 'return' && e.action.includes('审批超时'))).toBe(true)
  })

  it('未超时的待审批工单不受影响', () => {
    const { store, record } = createPendingRecord()
    store.checkTimeouts()
    expect(record.status).toBe('pending_approval')
  })

  it('已退回工单可重新提交，重新走审批流程', () => {
    const { store, record } = createPendingRecord()
    record.approvalProgress!.stepStartedAt = '2020-01-01 00:00:00'
    store.checkTimeouts()
    expect(record.status).toBe('timeout_returned')

    const result = store.resubmitForApproval(record.id)
    expect(result.ok).toBe(true)
    expect(record.status).toBe('pending_approval')
    expect(record.approvalReturned).toBe(false)
    expect(record.lastApprovedAt).toBeUndefined()
  })

  it('已退回工单可删除', () => {
    const { store, record } = createPendingRecord()
    record.approvalProgress!.stepStartedAt = '2020-01-01 00:00:00'
    store.checkTimeouts()

    const removed = store.removeAnalyzedRecord(record.id)
    expect(removed.ok).toBe(true)
    expect(store.openRecords.some(r => r.id === record.id)).toBe(false)
  })
})
