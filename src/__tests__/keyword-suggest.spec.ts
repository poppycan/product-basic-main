import { describe, it, expect } from 'vitest';
import {
  mockPolicies,
  mockHitAnalysisPolicies,
  suggestFieldMatches,
  assetMainIpMatchesToken,
  policyMatchesIpQuery,
  keywordSearchPolicies,
  searchPolicies,
  searchHitAnalysisPolicies,
} from '@/api/mock/security-policy';

describe('关键词联想 v2.0 suggestFieldMatches（资产名 + 资产 IP）', () => {
  it('输入不足2字符不出浮窗', () => {
    expect(suggestFieldMatches('1')).toEqual([]);
    expect(suggestFieldMatches(' ')).toEqual([]);
  });

  it('资产名文本输入联想，回显主IP', () => {
    expect(suggestFieldMatches('同仁堂')).toContainEqual({ label: '资产', name: '同仁堂机房', value: '1.1.1.1', fillValue: '1.1.1.1' });
    expect(suggestFieldMatches('Pool')).toContainEqual({ label: '资产', name: 'Pool_gzl_9080', value: '10.0.0.1', fillValue: '10.0.0.1' });
    expect(suggestFieldMatches('SW-Distri')).toContainEqual({ label: '资产', name: 'SW-Distribution-A', value: '10.0.0.8', fillValue: '10.0.0.8' });
  });

  it('纯数字输入与其他字符串一致参与联想', () => {
    expect(suggestFieldMatches('9080')).toContainEqual({ label: '资产', name: 'Pool_gzl_9080', value: '10.0.0.1', fillValue: '10.0.0.1' });
  });

  it('其他IP命中时回显命中的 IP', () => {
    expect(suggestFieldMatches('10.10.10.')).toContainEqual({ label: '资产', name: 'SW-Distribution-A', value: '10.10.10.1', fillValue: '10.10.10.1' });
    const rows = suggestFieldMatches('10.0.0.');
    expect(rows).toContainEqual({ label: '资产', name: 'Pool_gzl_9080', value: '10.0.0.1', fillValue: '10.0.0.1' });
    expect(rows).toContainEqual({ label: '资产', name: 'SW-Distribution-A', value: '10.0.0.8', fillValue: '10.0.0.8' });
  });

  it('IP 前缀 1.1. 联想出主IP匹配的资产行', () => {
    const rows = suggestFieldMatches('1.1.');
    expect(rows).toContainEqual({ label: '资产', name: '同仁堂机房', value: '1.1.1.1', fillValue: '1.1.1.1' });
    expect(rows).toContainEqual({ label: '资产', name: '运维主机', value: '1.1.2.3', fillValue: '1.1.2.3' });
  });

  it('完整 IP 精确命中对应资产', () => {
    const rows = suggestFieldMatches('1.1.1.1');
    expect(rows).toEqual([{ label: '资产', name: '同仁堂机房', value: '1.1.1.1', fillValue: '1.1.1.1' }]);
  });

  it('CIDR 输入联想网段内资产', () => {
    const rows = suggestFieldMatches('1.1.1.0/24');
    expect(rows).toContainEqual({ label: '资产', name: '同仁堂机房', value: '1.1.1.1', fillValue: '1.1.1.1' });
    expect(rows).not.toContainEqual(expect.objectContaining({ fillValue: '1.1.2.3' }));
  });

  it('IP 段输入联想区间内资产', () => {
    const rows = suggestFieldMatches('1.1.2.1-1.1.2.9');
    expect(rows).toEqual([{ label: '资产', name: '运维主机', value: '1.1.2.3', fillValue: '1.1.2.3' }]);
  });

  it('多值输入逐 token 任一命中', () => {
    const rows = suggestFieldMatches('1.1.1.1,1.1.2.3');
    expect(rows).toContainEqual({ label: '资产', name: '同仁堂机房', value: '1.1.1.1', fillValue: '1.1.1.1' });
    expect(rows).toContainEqual({ label: '资产', name: '运维主机', value: '1.1.2.3', fillValue: '1.1.2.3' });
  });

  it('assetMainIpMatchesToken 各形态', () => {
    expect(assetMainIpMatchesToken('1.1.', '1.1.1.1')).toBe(true);
    expect(assetMainIpMatchesToken('1.1.1.1', '1.1.1.1')).toBe(true);
    expect(assetMainIpMatchesToken('1.1.1.0/24', '1.1.1.1')).toBe(true);
    expect(assetMainIpMatchesToken('1.1.1.1-1.1.1.5', '1.1.1.1')).toBe(true);
    expect(assetMainIpMatchesToken('1.1.2.1-1.1.2.9', '1.1.1.1')).toBe(false);
    expect(assetMainIpMatchesToken('2001:db8::', '2001:db8::1')).toBe(true);
    expect(assetMainIpMatchesToken('2001:db8::1', '2001:db8::1')).toBe(true);
  });

  it('所属项目联想回显值仅 IP 列表、不带名称', () => {
    const rows = suggestFieldMatches('成都办公网');
    expect(rows).toContainEqual({
      label: '所属项目',
      name: '成都办公网',
      value: '2.2.2.2，3.3.3.3',
      fillValue: '2.2.2.2，3.3.3.3',
    });
    expect(rows).not.toContainEqual(expect.objectContaining({ label: '所属项目', value: expect.stringContaining('成都办公网') }));
  });
});

describe('选中联想行过滤 policyMatchesIpQuery（字符串包含，速度优先）', () => {
  const complex = () => mockPolicies.find((p) => p.id === '06518-Q')!;

  it('src/dst IP形元素与对象IP成员、SNAT/DNAT 转换后 toIp 参与', () => {
    // srcIp 含 1.1.1.1
    expect(policyMatchesIpQuery(complex(), '1.1.1.1')).toBe(true);
    // srcIpObjectIps「Office IP」成员
    expect(policyMatchesIpQuery(complex(), '192.168.20.45')).toBe(true);
    // dstIpObjectIps「Office」成员（同 DNAT toIp）
    expect(policyMatchesIpQuery(complex(), '10.2.1.1')).toBe(true);
    // SNAT 转换后 toIp
    expect(policyMatchesIpQuery(complex(), '203.0.113.11')).toBe(true);
    // DNAT 转换后 toIp
    expect(policyMatchesIpQuery(complex(), '192.168.5.10')).toBe(true);
  });

  it('snatSourceIps / dnatDest / 规则 fromIp 不参与', () => {
    // dnatDest = 203.0.113.30:80（转换前+端口）不参与
    expect(policyMatchesIpQuery(complex(), '203.0.113.30')).toBe(false);
    const onlyFrom = {
      ...complex(),
      id: 'x-from',
      srcIp: [],
      dstIp: [],
      srcIpObjectIps: {},
      dstIpObjectIps: {},
      snatSourceIps: ['7.7.7.7'],
      dnatDest: '8.8.8.8:80',
      snatRules: [{ fromIp: '6.6.6.6', toIp: '9.9.9.9', ruleName: 'r', valid: true }],
      dnatRules: [],
    } as ReturnType<typeof complex>;
    expect(policyMatchesIpQuery(onlyFrom, '6.6.6.6')).toBe(false);
    expect(policyMatchesIpQuery(onlyFrom, '9.9.9.9')).toBe(true);
    expect(policyMatchesIpQuery(onlyFrom, '7.7.7.7')).toBe(false);
    expect(policyMatchesIpQuery(onlyFrom, '8.8.8.8')).toBe(false);
  });

  it('字符串包含：1.1.1.1 命中 1.1.1.1-1.1.1.2 属预期', () => {
    const converge = mockHitAnalysisPolicies.find((p) => p.id === 'converge-demo')!;
    expect(policyMatchesIpQuery(converge, '1.1.1.1')).toBe(true);
  });
});

describe('兜底检索 keywordSearchPolicies v2.0（未选联想行回车）', () => {
  it('不区分输入形态：全部列表字段字符串包含（备注含相同片段也命中）', () => {
    const kwDemo = mockPolicies.find((p) => p.id === 'kw-demo-suggest')!;
    const remarkOnly = {
      ...kwDemo,
      id: 'x1',
      srcIp: ['2.2.2.2'],
      dstIp: ['3.3.3.3'],
      srcIpObjectIps: {},
      dstIpObjectIps: {},
      snatRules: [],
      dnatRules: [],
      snatSourceIps: [],
      dnatDest: '',
      remark: '地址 1.1. 记录',
    } as typeof kwDemo;
    expect(keywordSearchPolicies('1.1.', [remarkOnly], 'partial').map((p) => p.id)).toEqual(['x1']);
    const hits = keywordSearchPolicies('1.1.', mockPolicies, 'partial').map((p) => p.id);
    expect(hits).toContain('06518-Q');
    expect(hits).toContain('kw-demo-suggest');
  });

  it('对象IP成员参与兜底匹配', () => {
    const hits = keywordSearchPolicies('3.3.3.1', mockHitAnalysisPolicies, 'partial').map((p) => p.id);
    expect(hits).toContain('converge-demo');
  });

  it('文本输入按全部列表字段包含（区域/备注均可命中）', () => {
    const kwDemo = mockPolicies.find((p) => p.id === 'kw-demo-suggest')!;
    const nameHit = { ...kwDemo, id: 'x2', name: 'SW-Distri-Core', remark: '' } as typeof kwDemo;
    const zoneOnly = {
      ...kwDemo,
      id: 'x3',
      name: 'other',
      remark: '',
      srcZone: 'SW-Distri-zone',
    } as typeof kwDemo;
    const hits = keywordSearchPolicies('SW-Distri', [nameHit, zoneOnly, kwDemo], 'partial').map((p) => p.id);
    expect(hits).toEqual(expect.arrayContaining(['x2', 'x3', 'kw-demo-suggest']));

    // 仅画像资产名（非列表字段）不参与兜底
    const complex = mockPolicies.find((p) => p.id === '06518-Q')!;
    expect(keywordSearchPolicies('同仁堂', [complex], 'partial')).toEqual([]);
  });

  it('数字输入扫端口与策略ID', () => {
    const kwDemo = mockPolicies.find((p) => p.id === 'kw-demo-suggest')!;
    const portOnly = {
      ...kwDemo,
      id: 'x4',
      name: '',
      remark: '',
      srcIp: [],
      dstIp: [],
      service: ['TCP_8080'],
    } as typeof kwDemo;
    const idHit = { ...kwDemo, id: '8080', name: '', remark: '', srcIp: [], dstIp: [], service: [] } as typeof kwDemo;
    const hits = keywordSearchPolicies('80', [portOnly, idHit], 'partial').map((p) => p.id);
    expect(hits).toEqual(expect.arrayContaining(['x4', '8080']));
  });

  it('全包含/排除/精准语义保留', () => {
    const kwDemo = mockPolicies.find((p) => p.id === 'kw-demo-suggest')!;
    expect(keywordSearchPolicies('SW-Distri 放行', [kwDemo], 'fullInclude').map((p) => p.id)).toEqual([
      'kw-demo-suggest',
    ]);
    expect(keywordSearchPolicies('SW-Distri 不存在', [kwDemo], 'fullInclude')).toEqual([]);
    expect(keywordSearchPolicies('SW-Distri 不存在', [kwDemo], 'exclude').map((p) => p.id)).toEqual([
      'kw-demo-suggest',
    ]);
    expect(keywordSearchPolicies('pol_sw_distri', mockPolicies, 'equal').map((p) => p.id)).toEqual([
      'kw-demo-suggest',
    ]);
  });

  it('接入 searchPolicies：未选行回车走兜底字段集', () => {
    const res = searchPolicies({
      anyMode: '',
      matchMode: 'partial',
      deviceIds: [],
      tagFilters: [],
      searchMode: 'normal',
      normalQueryText: '1.1.1.1',
    });
    expect(res.items.map((p) => p.id)).toContain('06518-Q');

    const resHa = searchHitAnalysisPolicies({
      anyMode: '',
      matchMode: 'partial',
      deviceIds: [],
      tagFilters: [],
      searchMode: 'normal',
      normalQueryText: '1.1.1.1',
    });
    expect(resHa.items.map((p) => p.id)).toContain('converge-demo');
  });
});
