import { describe, it, expect } from 'vitest';
import { calculateHitRates } from '@/utils/converge-engine';
import type { HitAnalysisData, PolicyRow, NatRule, PolicyAccessRecord } from '@/types/security-policy';

function makePolicy(partial: Partial<PolicyRow>): PolicyRow {
  return {
    id: 't1',
    name: 't1',
    deviceId: 'd1',
    deviceName: 'd1',
    enabled: true,
    priority: 1,
    action: 'allow',
    srcZone: 'Trust',
    srcIp: [],
    dstZone: 'Untrust',
    dstIp: [],
    service: [],
    lines: [],
    remark: '',
    tags: [],
    hitCount: 0,
    hitLastTime: '',
    ...partial,
  } as unknown as PolicyRow;
}

function rule(fromIp: string, toIp: string): NatRule {
  return { fromIp, toIp, ruleName: 'r', valid: true };
}

function record(partial: Partial<PolicyAccessRecord>): PolicyAccessRecord {
  return {
    srcIp: '1.1.1.1',
    natSrcIp: '-',
    dstIp: '2.2.2.2',
    transformDest: '-',
    dstPort: '80',
    protocol: 'TCP',
    firstTime: '2026-08-01 08:00',
    lastTime: '2026-08-01 09:00',
    count: 1,
    firstLink: '专线001',
    ...partial,
  };
}

function dataOf(records: PolicyAccessRecord[]): HitAnalysisData {
  return {
    trend: [],
    accessList: records,
    srcIpHits: [],
    dstIpHits: [],
    dstPortHits: [],
    serviceHits: [],
  };
}

describe('命中率口径 v2.0（含 NAT）', () => {
  it('无 NAT 示例：源5/目的2/端口1，2 条访问 → 源2次20%、目的2次100%、端口2次100%、策略2次20%', () => {
    const policy = makePolicy({
      srcIp: ['1.1.1.1-1.1.1.5'],
      dstIp: ['CD'],
      dstIpObjectIps: { CD: ['2.2.2.2', '2.2.2.3'] },
      service: ['TCP_80'],
    });
    const r = calculateHitRates(policy, dataOf([
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.2', dstPort: '80' }),
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.3', dstPort: '80' }),
    ]));
    expect(r.totalHitCount).toBe(2);
    expect(r.overallRate).toBe(20);
    expect(r.src.rate).toBe(20);
    expect(r.src.totalHitCount).toBe(2);
    expect(r.dst.rate).toBe(100);
    expect(r.dst.totalHitCount).toBe(2);
    expect(r.port.rate).toBe(100);
    expect(r.port.totalHitCount).toBe(2);
  });

  it('SNAT：snat 后 IP 命中计入转换前源IP，转换前命中不统计', () => {
    const policy = makePolicy({
      srcIp: ['1.1.1.1'],
      dstIp: ['2.2.2.2'],
      service: ['TCP_80'],
      snatRules: [rule('1.1.1.1', '1.1.1.2')],
    });
    const r = calculateHitRates(policy, dataOf([
      record({ srcIp: '1.1.1.1', natSrcIp: '1.1.1.2', dstIp: '2.2.2.2', dstPort: '80' }), // snat 后命中 → 计入 1.1.1.1
      record({ srcIp: '1.1.1.1', natSrcIp: '-', dstIp: '2.2.2.2', dstPort: '80' }),       // 转换前命中（墙前）→ 忽略
    ]));
    expect(r.totalHitCount).toBe(1);
    expect(r.src.rate).toBe(100);
    expect(r.src.totalHitCount).toBe(1);
    expect(r.src.items).toEqual(['1.1.1.1']);
  });

  it('先 dnat 后策略：只统计转换后目的命中，显示转换前 IP；转换前命中忽略', () => {
    const policy = makePolicy({
      srcIp: ['1.1.1.1'],
      dstIp: ['2.2.2.1'],
      service: ['TCP_443'],
      dnatRules: [rule('2.2.2.1', '2.2.2.2')],
      dnatMatchMode: '先dnat后策略',
    });
    const r = calculateHitRates(policy, dataOf([
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.1', dstPort: '443', transformDest: '2.2.2.2:443' }), // 转换后命中 → 显示 2.2.2.1
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.1', dstPort: '443', transformDest: '-' }),            // 转换前命中 → 忽略
    ]));
    expect(r.totalHitCount).toBe(1);
    expect(r.dst.rate).toBe(100);
    expect(r.dst.items).toEqual(['2.2.2.1']);
    expect(r.port.rate).toBe(100);
    expect(r.port.items).toEqual(['443']);
  });

  it('先策略后 dnat：只统计转换前目的命中，转换后命中不统计', () => {
    const policy = makePolicy({
      srcIp: ['1.1.1.1'],
      dstIp: ['2.2.2.1'],
      service: ['TCP_443'],
      dnatRules: [rule('2.2.2.1', '2.2.2.2')],
      dnatMatchMode: '先策略后dnat',
    });
    const r = calculateHitRates(policy, dataOf([
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.1', dstPort: '443', transformDest: '2.2.2.2:443' }), // 转换后命中 → 忽略
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.1', dstPort: '443', transformDest: '-' }),            // 转换前命中 → 计入
    ]));
    expect(r.totalHitCount).toBe(1);
    expect(r.dst.rate).toBe(100);
    expect(r.dst.items).toEqual(['2.2.2.1']);
  });

  it('策略命中率 = 命中次数 ÷ 总规则数（源×目的×端口）', () => {
    const policy = makePolicy({
      srcIp: ['1.1.1.1-1.1.1.5'],
      dstIp: ['CD'],
      dstIpObjectIps: { CD: ['2.2.2.2', '2.2.2.3'] },
      service: ['TCP_80'],
    });
    const r = calculateHitRates(policy, dataOf([
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.2', dstPort: '80' }),
      record({ srcIp: '1.1.1.1', dstIp: '2.2.2.3', dstPort: '80' }),
    ]));
    // 总规则数 = 5 × 2 × 1 = 10；命中次数 2 → 20%
    expect(r.overallRate).toBe(20);
  });
});
