import { describe, it, expect } from 'vitest';
import { buildPolicyExportSheet } from '@/utils/policy-export';
import { mockHitAnalysisPolicies } from '@/api/mock/security-policy';

describe('列表导出 buildPolicyExportSheet', () => {
  it('主字段拆单列,命中页包含命中字段与源/目的画像资产列', () => {
    const { header, data } = buildPolicyExportSheet(mockHitAnalysisPolicies.slice(0, 1), {
      includeHit: true,
    });
    for (const col of [
      '策略ID',
      '策略名称',
      '防火墙名称',
      '综合命中率',
      '源区域',
      '源IP',
      '源资产',
      '源所属项目',
      '目的资产',
      '目的所属项目',
    ]) {
      expect(header).toContain(col);
    }
    for (const col of ['源名字表', '源网段', '源应用', '源IP地理位置', '目的名字表', '目的网段', '目的应用', '目的IP地理位置']) {
      expect(header).not.toContain(col);
    }
    expect(data[0]!.length).toBe(header.length);
  });

  it('安全策略页导出不含命中字段', () => {
    const { header } = buildPolicyExportSheet(mockHitAnalysisPolicies.slice(0, 1));
    expect(header).not.toContain('综合命中率');
    expect(header).toContain('源资产');
  });

  it('命中资产后目的资产列回填画像资产名', () => {
    const asset = mockHitAnalysisPolicies.find((p) => p.id === 'hit-demo-asset-match')!;
    const { header, data } = buildPolicyExportSheet([asset]);
    const idx = header.indexOf('目的资产');
    expect(data[0]![idx]).toContain('SW-Distribution-A');
  });

  it('无数据行返回空表', () => {
    const { header, data } = buildPolicyExportSheet([]);
    expect(header.length).toBeGreaterThan(0);
    expect(data).toEqual([]);
  });

  it('档案字段拆分为 7 个子列', () => {
    const row = {
      ...mockHitAnalysisPolicies[0]!,
      archive: '金融,财务｜财务系统｜访问数据库｜张三｜李四｜inc-2043｜王五/2026-04-23',
    } as typeof mockHitAnalysisPolicies[0];
    const { header, data } = buildPolicyExportSheet([row]);
    const idx = (col: string) => header.indexOf(col);
    expect(header).not.toContain('档案');
    expect(data[0]![idx('档案业务标签')]).toBe('金融，财务');
    expect(data[0]![idx('业务员系统')]).toBe('财务系统');
    expect(data[0]![idx('用途')]).toBe('访问数据库');
    expect(data[0]![idx('申请人')]).toBe('张三');
    expect(data[0]![idx('负责人')]).toBe('李四');
    expect(data[0]![idx('工单号')]).toBe('inc-2043');
    expect(data[0]![idx('执行人/日期')]).toBe('王五/2026-04-23');
  });

  it('四侧资产与所属项目列各自取对应列 IP 画像，DNAT 支持 IP:端口 剥端口', () => {
    const base = { ...mockHitAnalysisPolicies[0]! };
    const row = {
      ...base,
      srcIp: ['10.0.0.1'],
      dstIp: ['10.0.0.8'],
      snatSourceIps: ['10.0.0.8'],
      dnatDest: '10.0.0.5:8080',
    } as typeof base;
    const { header, data } = buildPolicyExportSheet([row]);
    const v = (name: string) => data[0]![header.indexOf(name)];

    expect(v('源资产')).toBe('Pool_gzl_9080');
    expect(v('源所属项目')).toBe('核心业务组');
    expect(v('目的资产')).toBe('SW-Distribution-A');
    expect(v('目的所属项目')).toBe('网络设备组');
    expect(v('SNAT资产')).toBe('SW-Distribution-A');
    expect(v('SNAT所属项目')).toBe('网络设备组');
    expect(v('DNAT资产')).toBe('Probe-NetMon-01');
    expect(v('DNAT所属项目')).toBe('监控组');
  });

  it('源/目的列不再混入 SNAT/DNAT IP，无 SNAT/DNAT 时对应列留空', () => {
    const base = { ...mockHitAnalysisPolicies[0]! };
    const row = {
      ...base,
      srcIp: ['10.0.0.1'],
      dstIp: ['10.0.0.1'],
      snatSourceIps: ['10.0.0.8'],
      dnatDest: '',
    } as typeof base;
    const { header, data } = buildPolicyExportSheet([row]);
    const v = (name: string) => data[0]![header.indexOf(name)];

    expect(v('源资产')).toBe('Pool_gzl_9080');
    expect(v('SNAT资产')).toBe('SW-Distribution-A');
    expect(v('DNAT资产')).toBe('');
    expect(v('DNAT所属项目')).toBe('');
  });
});
