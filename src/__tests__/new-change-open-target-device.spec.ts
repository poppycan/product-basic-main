import { describe, expect, it } from 'vitest'
import { buildLegacyOpenTargetDeviceRows } from '@/composables/useNewChangeAnalysis'
import type { OpenTargetDevice } from '@/types/new-change-open'

describe('新变更开通目标设备列表兼容旧版策略开通表格', () => {
  it('应按旧版表格字段输出同样的展示信息', () => {
    const devices: OpenTargetDevice[] = [
      {
        id: 'fw-01',
        source: '路径计算',
        deviceName: '办公出口防火墙',
        deviceIp: '10.10.10.10',
        kind: 'firewall',
        needOpen: true,
        policyName: '策略-A',
        srcIp: '192.168.1.10',
        dstIp: '10.0.0.5',
        service: 'TCP_443',
        action: '允许',
        validUntil: '永久有效',
        openMethod: '自动开通',
        abnormal: '缺少 NAT',
        execStatusTag: '待下发',
        execStatusTime: '2026-08-31 11:45:02',
        verifyNeedManual: false,
        verifyManualOk: true,
        verifyBlockIssuance: false,
        verifyHint: '',
        errorInfo: '',
        pathIds: ['p-1'],
        remark: '备注示例',
        approvalStatus: '未提交',
        approvalRemark: '',
        approvalSubmitTime: '',
        approvalTime: '',
        createdAt: '2026-08-31 11:45:02',
      },
    ]

    const rows = buildLegacyOpenTargetDeviceRows(devices)

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      firewall: '办公出口防火墙',
      policyName: '策略-A',
      src: '192.168.1.10',
      dst: '10.0.0.5',
      service: 'TCP_443',
      action: '允许',
      validUntil: '永久有效',
      analysisResult: 'need',
      openMethod: '自动开通',
      abnormal: '缺少 NAT',
      execStatusTag: '待下发',
      execStatusTime: '2026-08-31 11:45:02',
      approvalStatus: '未提交',
      remark: '备注示例',
      createdAt: '2026-08-31 11:45:02',
    })
  })
})
