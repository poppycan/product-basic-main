import { beforeEach, describe, expect, it } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useNewChangeOpenManageStore, parseDateTime } from '@/stores/newChangeOpenManage'

function futureText(minutes: number): string {
  const d = new Date(Date.now() + minutes * 60000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

describe('新变更-无需审批定时下发', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  function createAnalyzedRecord() {
    const store = useNewChangeOpenManageStore()
    return store.addOrUpdateAnalysisRecord(
      '1.1.1.1>2.2.2.2:443',
      { sourceIp: '1.1.1.1', destIp: '2.2.2.2', port: '443', protocol: 'TCP' },
      [],
    )
  }

  it('定时下发：工单置定时下发中，写变更历史（无需审批/执行中）', () => {
    const store = useNewChangeOpenManageStore()
    const record = createAnalyzedRecord()
    const at = futureText(60)

    const result = store.scheduleDirectDeploy(record.id, at)

    expect(result.ok).toBe(true)
    expect(record.status).toBe('pending_deploy')
    expect(record.expectedIssueAt).toBe(at)
    const history = store.historyRecords.find(h => h.id === record.historyId)
    expect(history?.approvalResult).toBe('无需审批')
    expect(history?.execStatus).toBe('executing')
  })

  it('定时时间必须晚于当前时间', () => {
    const store = useNewChangeOpenManageStore()
    const record = createAnalyzedRecord()
    const past = '2020-01-01 00:00:00'
    const result = store.scheduleDirectDeploy(record.id, past)
    expect(result.ok).toBe(false)
    expect(record.status).toBe('analyzed')
  })

  it('到期后 checkScheduledDeploys 自动执行下发并更新历史执行状态', () => {
    const store = useNewChangeOpenManageStore()
    const record = createAnalyzedRecord()
    store.scheduleDirectDeploy(record.id, futureText(60))
    // 模拟已到期
    record.expectedIssueAt = '2020-01-01 00:00:00'

    store.checkScheduledDeploys()

    expect(record.status).toBe('deployed')
    expect(record.deployedAt).toBeTruthy()
    const history = store.historyRecords.find(h => h.id === record.historyId)
    expect(history?.execStatus).toBe('exec_success')
  })

  it('parseDateTime 兼容 datetime-local 无秒格式', () => {
    expect(Number.isNaN(parseDateTime('2026-08-31 14:30'))).toBe(false)
    expect(parseDateTime('2026-08-31T14:30')).toBeGreaterThan(0)
  })
})
