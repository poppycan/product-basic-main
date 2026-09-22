import { describe, it, expect } from 'vitest';
import { searchPolicies } from '@/api/mock/security-policy';
import type { AdvancedExprNode, SearchParams } from '@/types/security-policy';

/** 构造高级检索结构化参数 */
function advParams(nodes: AdvancedExprNode[], extra: Partial<SearchParams> = {}): SearchParams {
  return {
    anyMode: '',
    matchMode: 'partial',
    deviceIds: [],
    tagFilters: [],
    searchMode: 'advanced',
    queryText: 'x',
    advancedExprJson: JSON.stringify(nodes),
    ...extra,
  };
}

function cond(field: string, operator: string, values: string[]): AdvancedExprNode {
  return { type: 'condition', field, operator, values };
}

function ids(nodes: AdvancedExprNode[], extra?: Partial<SearchParams>): string[] {
  return searchPolicies(advParams(nodes, extra)).items.map((p) => p.id);
}

const COMPLEX = '06518-Q'; // srcIp 含 1.1.1.1 + Office IP；service TCP_80/TCP_443；allow/Trust；工单 inc-3001 等

describe('高级检索：字段级结构化匹配（列表全字段）', () => {
  it('策略名称 / 策略ID / 设备 / 评分等级', () => {
    expect(ids([cond('policyName', '=', ['complex-demo'])])).toContain(COMPLEX);
    expect(ids([cond('policyId', '=', ['06518'])])).toContain(COMPLEX);
    expect(ids([cond('device', '=', ['FG-101C'])])).toContain(COMPLEX);
    expect(ids([cond('device', '=', ['10.0.1.101'])])).toContain(COMPLEX);
    expect(ids([cond('scoreLevel', '=', ['无风险'])])).toContain(COMPLEX);
  });

  it('区域 / 源IP / 源对象 / SNAT IP（转换后源IP）', () => {
    expect(ids([cond('srcZone', '=', ['Trust'])])).toContain(COMPLEX);
    expect(ids([cond('dstZone', '=', ['Untrust'])])).toContain(COMPLEX);
    expect(ids([cond('srcIp', '=', ['1.1.1.1'])])).toContain(COMPLEX);
    // 对象成员 IP 参与源IP匹配
    expect(ids([cond('srcIp', '=', ['192.16.10.159'])])).toContain(COMPLEX);
    expect(ids([cond('srcObject', '=', ['Office IP'])])).toContain(COMPLEX);
    expect(ids([cond('snatToIp', '=', ['203.0.113.10'])])).toContain(COMPLEX);
  });

  it('目的IP / 目的对象 / 应用 / 域名 / DNAT IP（转换后目的IP）', () => {
    expect(ids([cond('dstIp', '=', ['10.2.1.1'])])).toContain(COMPLEX);
    expect(ids([cond('dstObject', '=', ['BR-DC'])])).toContain(COMPLEX);
    expect(ids([cond('app', '=', ['企业微信'])])).toContain(COMPLEX);
    expect(ids([cond('domain', '=', ['portal.example.com'])])).toContain(COMPLEX);
    expect(ids([cond('dnatToIp', '=', ['10.2.1.1'])])).toContain(COMPLEX);
  });

  it('服务对象 / 端口（数值比较） / 协议', () => {
    expect(ids([cond('serviceObject', '=', ['TCP_80'])])).toContain(COMPLEX);
    expect(ids([cond('port', '=', ['443'])])).toContain(COMPLEX);
    expect(ids([cond('port', '>=', ['443'])])).toContain(COMPLEX);
    expect(ids([cond('port', '<=', ['79'])])).not.toContain(COMPLEX);
    expect(ids([cond('protocol', '=', ['tcp'])])).toContain(COMPLEX);
    expect(ids([cond('protocol', '=', ['udp'])])).not.toContain(COMPLEX);
  });

  it('动作 / 时间对象 / 策略状态 / 优先级 / 启用日志', () => {
    expect(ids([cond('action', '=', ['允许'])])).toContain(COMPLEX);
    expect(ids([cond('action', '=', ['拒绝'])])).not.toContain(COMPLEX);
    expect(ids([cond('timeObject', '=', ['work-time'])])).toContain(COMPLEX);
    expect(ids([cond('status', '=', ['启用'])])).toContain(COMPLEX);
    expect(ids([cond('priority', '>=', ['6'])])).toContain(COMPLEX);
    expect(ids([cond('priority', '<=', ['5'])])).not.toContain(COMPLEX);
    expect(ids([cond('logEnabled', '=', ['是'])])).toContain(COMPLEX);
  });

  it('策略备注 / 策略组 / 业务标签 / 工单信息 / 专线', () => {
    expect(ids([cond('remark', '=', ['复杂示例'])])).toContain(COMPLEX);
    expect(ids([cond('policyGroup', '=', ['办公网出口组'])])).toContain(COMPLEX);
    expect(ids([cond('businessTag', '=', ['办公网'])])).toContain(COMPLEX);
    expect(ids([cond('ticket', '=', ['inc-3001'])])).toContain(COMPLEX);
    expect(ids([cond('lines', '=', ['专线001'])])).toContain(COMPLEX);
  });

  it('资产名称：行内单 IP 命中的资产名', () => {
    // 1.1.1.1 -> 资产「同仁堂机房」
    expect(ids([cond('assetName', '=', ['同仁堂'])])).toContain(COMPLEX);
  });

  it('命中分析字段：策略命中率 / 策略命中次数', () => {
    expect(ids([cond('hitPolicyRate', '>=', ['70'])])).toContain(COMPLEX);
    expect(ids([cond('hitCount', '>=', ['1000'])])).toContain(COMPLEX);
    expect(ids([cond('hitCount', '<=', ['100'])])).not.toContain(COMPLEX);
  });

  it('and / or / 括号组合', () => {
    const andHit = ids([cond('action', '=', ['允许']), { type: 'connector', value: 'and' }, cond('srcIp', '=', ['1.1.1.1'])]);
    expect(andHit).toContain(COMPLEX);
    const andMiss = ids([cond('action', '=', ['允许']), { type: 'connector', value: 'and' }, cond('srcIp', '=', ['9.9.9.9'])]);
    expect(andMiss).not.toContain(COMPLEX);
    const orHit = ids([cond('action', '=', ['拒绝']), { type: 'connector', value: 'or' }, cond('srcIp', '=', ['1.1.1.1'])]);
    expect(orHit).toContain(COMPLEX);
    const parenMiss = ids([
      { type: 'paren', value: '(' },
      cond('srcIp', '=', ['1.1.1.1']),
      { type: 'connector', value: 'or' },
      cond('srcIp', '=', ['2.2.2.2']),
      { type: 'paren', value: ')' },
      { type: 'connector', value: 'and' },
      cond('action', '=', ['拒绝']),
    ]);
    expect(parenMiss).not.toContain(COMPLEX);
  });

  it('操作符取反：!= / nin', () => {
    expect(ids([cond('action', '!=', ['允许'])])).not.toContain(COMPLEX);
    expect(ids([cond('srcIp', 'nin', ['1.1.1.1', '2.2.2.2'])])).not.toContain(COMPLEX);
    expect(ids([cond('srcIp', 'nin', ['9.9.9.9'])])).toContain(COMPLEX);
  });

  it('匹配模式 equal：字段值精确等于', () => {
    const hit = ids([cond('status', '=', ['启用'])], { matchMode: 'equal' });
    expect(hit).toContain(COMPLEX);
    const miss = ids([cond('status', '=', ['启'])], { matchMode: 'equal' });
    expect(miss).not.toContain(COMPLEX);
  });

  it('无 advancedExprJson 时回退 queryText 文本匹配（名称/ID/区域）', () => {
    const res = searchPolicies({
      anyMode: '',
      matchMode: 'partial',
      deviceIds: [],
      tagFilters: [],
      searchMode: 'advanced',
      queryText: 'complex-demo',
    });
    expect(res.items.map((p) => p.id)).toContain(COMPLEX);
  });
});
