import { describe, it, expect } from 'vitest';

// ── 从 PolicyChangeOpen.vue 提取的纯函数 ──

function buildServiceFromAddForm(protocol: string, port: string): string {
  const map: Record<string, string> = {
    tcpudp: 'TCP_UDP',
    tcp: 'TCP',
    udp: 'UDP',
    icmp: 'ICMP',
  };
  const base = map[protocol] ?? 'ANY';
  return port ? `${base}_${port}` : base;
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function normalizeIpFieldForDisplay(v: string): string {
  return v.replace(/[，；]/g, ',').replace(/[；]/g, ',').trim();
}

function execStatusTagType(
  s: string,
): 'info' | 'success' | 'danger' | 'warning' {
  const m: Record<string, 'info' | 'success' | 'danger' | 'warning'> = {
    '待下发': 'info',
    '下发成功': 'success',
    '下发失败': 'danger',
    '回撤成功': 'success',
    '回撤失败': 'warning',
  };
  return m[s] ?? 'info';
}

function statusLabel(s: string): string {
  const map: Record<string, string> = {
    incomplete: '未完成',
    completed: '已完成',
    cancelled: '已取消',
  };
  return map[s] ?? s;
}

// ── 测试用例 ──

describe('buildServiceFromAddForm', () => {
  it('无端口时仅返回协议名', () => {
    expect(buildServiceFromAddForm('tcp', '')).toBe('TCP');
    expect(buildServiceFromAddForm('tcpudp', '')).toBe('TCP_UDP');
    expect(buildServiceFromAddForm('udp', '')).toBe('UDP');
    expect(buildServiceFromAddForm('icmp', '')).toBe('ICMP');
  });

  it('有端口时拼接为 协议_端口 格式', () => {
    expect(buildServiceFromAddForm('tcp', '80')).toBe('TCP_80');
    expect(buildServiceFromAddForm('udp', '500,4500')).toBe('UDP_500,4500');
    expect(buildServiceFromAddForm('tcp', '1-65535')).toBe('TCP_1-65535');
  });
});

describe('startOfDay / endOfDay', () => {
  it('startOfDay 应重置为当天 00:00:00', () => {
    const d = new Date('2026-06-05T12:34:56.789');
    const r = startOfDay(d);
    expect(r.getFullYear()).toBe(2026);
    expect(r.getMonth()).toBe(5); // 6月
    expect(r.getDate()).toBe(5);
    expect(r.getHours()).toBe(0);
    expect(r.getMinutes()).toBe(0);
    expect(r.getSeconds()).toBe(0);
    expect(r.getMilliseconds()).toBe(0);
  });

  it('endOfDay 应设为当天 23:59:59.999', () => {
    const d = new Date('2026-06-05T12:34:56.789');
    const r = endOfDay(d);
    expect(r.getHours()).toBe(23);
    expect(r.getMinutes()).toBe(59);
    expect(r.getSeconds()).toBe(59);
    expect(r.getMilliseconds()).toBe(999);
  });
});

describe('normalizeIpFieldForDisplay', () => {
  it('中文逗号应替换为英文逗号', () => {
    expect(normalizeIpFieldForDisplay('192.168.1.1，192.168.1.2')).toBe(
      '192.168.1.1,192.168.1.2',
    );
  });

  it('中文分号应替换为英文逗号', () => {
    expect(normalizeIpFieldForDisplay('10.0.0.1；10.0.0.2')).toBe(
      '10.0.0.1,10.0.0.2',
    );
  });

  it('应 trim 首尾空格', () => {
    expect(normalizeIpFieldForDisplay('  192.168.1.1  ')).toBe('192.168.1.1');
  });
});

describe('execStatusTagType', () => {
  it('应返回正确的 ElTag type', () => {
    expect(execStatusTagType('待下发')).toBe('info');
    expect(execStatusTagType('下发成功')).toBe('success');
    expect(execStatusTagType('下发失败')).toBe('danger');
    expect(execStatusTagType('回撤成功')).toBe('success');
    expect(execStatusTagType('回撤失败')).toBe('warning');
  });

  it('未知状态应返回 info', () => {
    expect(execStatusTagType('未知')).toBe('info');
  });
});

describe('statusLabel', () => {
  it('应返回中文状态名', () => {
    expect(statusLabel('incomplete')).toBe('未完成');
    expect(statusLabel('completed')).toBe('已完成');
    expect(statusLabel('cancelled')).toBe('已取消');
  });
});
