/**
 * IP 格式判断工具
 */

/** 判断是否为单 IPv4 地址 */
export function isSingleIpv4(value: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(trimmed);
}

/** 判断是否为内网 IPv4（RFC1918 私有段 + 回环 + 链路本地） */
export function isPrivateIpv4(value: string): boolean {
  if (!isSingleIpv4(value)) return false;
  const parts = value.trim().split('.').map(Number);
  const a = parts[0] ?? -1;
  const b = parts[1] ?? -1;
  return (
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** 判断是否为单 IPv6 地址（简略判断） */
export function isSingleIpv6(value: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.includes(':') &&
    !trimmed.includes('/') &&
    !trimmed.includes('-') &&
    trimmed.split(':').length >= 2
  );
}

/** 判断是否为单 IP（IPv4 或 IPv6） */
export function isSingleIp(value: string): boolean {
  return isSingleIpv4(value) || isSingleIpv6(value);
}

/** 判断是否为 CIDR 掩码格式 */
export function isCidr(value: string): boolean {
  return /\/\d{1,3}$/.test(value.trim());
}

/** 判断是否为 IP 段格式 */
export function isIpRange(value: string): boolean {
  return /-/.test(value.trim()) && !value.includes('/');
}

/** 将单 IP / CIDR / IP 段归一为可判内网的 IPv4 基址（CIDR→网络地址、IP段→起始 IP、单 IP→本身；非 IPv4 返回 null） */
export function toIpv4Base(value: string): string | null {
  const trimmed = value.trim();
  if (isSingleIpv4(trimmed)) return trimmed;
  const slash = trimmed.indexOf('/');
  if (slash > 0) {
    const base = trimmed.slice(0, slash);
    return isSingleIpv4(base) ? base : null;
  }
  if (isIpRange(trimmed)) {
    const idx = trimmed.indexOf('-');
    const start = trimmed.slice(0, idx).trim();
    return isSingleIpv4(start) ? start : null;
  }
  return null;
}

/** 是否可画像的 IP 值（单 IP / CIDR / IP 段；域名/对象名等非 IP 值返回 false） */
export function isProfileableIp(value: string): boolean {
  if (!value) return false;
  if (isSingleIp(value)) return true;
  return toIpv4Base(value) !== null;
}

/** 剥离 IPv4:端口 形式的端口部分（如 10.0.0.5:8443 → 10.0.0.5），其余原样返回 */
function stripIpPort(value: string): string {
  const m = value.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/);
  return m ? m[1]! : value;
}

/** 从逗号分隔的字符串中提取所有单 IP */
export function extractSingleIps(value: string): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .map(stripIpPort)
    .filter((s) => isSingleIp(s) && s !== 'any' && s !== 'ANY');
}

/** 提取纯单 IP：仅当整值（可带 :端口）为单 IP 时返回，逗号分隔多值/CIDR/IP段/对象名返回 null */
export function extractPureSingleIp(value: string): string | null {
  if (!value) return null;
  const single = stripIpPort(value.trim());
  return isSingleIp(single) && single !== 'any' && single !== 'ANY' ? single : null;
}

/** 将逗号分隔的 IP 字符串拆为独立 IP 元素（保留单 IP / IP 段 / CIDR；剥端口；过滤对象名/域名等非 IP 值） */
export function extractIpElements(value: string): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => stripIpPort(s.trim()))
    .filter((s) => isProfileableIp(s) && s !== 'any' && s !== 'ANY');
}

/** IPv4 → 32 位整数（非 IPv4 返回 null） */
export function ipv4ToNumber(value: string): number | null {
  const parts = value.trim().split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    n = n * 256 + octet;
  }
  return n;
}

/** 32 位整数 → IPv4 字符串 */
export function numberToIpv4(num: number): string {
  return [(num >>> 24) & 255, (num >>> 16) & 255, (num >>> 8) & 255, num & 255].join('.');
}

/** 展开 IPv4 段区间为单个 IP（从起始到结束，最多 limit 个；非 IPv4 或起始>结束返回 []） */
export function expandIpRangeIps(range: string, limit: number): string[] {
  const idx = range.indexOf('-');
  if (idx < 0) return [];
  const start = range.slice(0, idx).trim();
  const end = range.slice(idx + 1).trim();
  const s = ipv4ToNumber(start);
  const e = ipv4ToNumber(end);
  if (s === null || e === null || e < s) return [];
  const out: string[] = [];
  for (let n = s; n <= e && out.length < limit; n++) out.push(numberToIpv4(n));
  return out;
}

/** 展开 IPv4 CIDR 为单个 IP（从网络地址开始，最多 limit 个；非法返回 []） */
export function expandCidrIps(cidr: string, limit: number): string[] {
  const slash = cidr.indexOf('/');
  if (slash < 0) return [];
  const base = cidr.slice(0, slash).trim();
  const mask = Number(cidr.slice(slash + 1));
  const baseNum = ipv4ToNumber(base);
  if (baseNum === null || !Number.isInteger(mask) || mask < 0 || mask > 32) return [];
  const hostBits = 32 - mask;
  const netBase = hostBits === 0 ? baseNum : Math.floor(baseNum / 2 ** hostBits) * 2 ** hostBits;
  const total = 2 ** hostBits;
  const out: string[] = [];
  const max = Math.min(total, limit);
  for (let i = 0; i < max; i++) out.push(numberToIpv4(netBase + i));
  return out;
}

/** 展开 IPv4 段区间，从末尾（最大值）往前取 limit 个（用于 Top N 降序） */
export function expandIpRangeTopIps(range: string, limit: number): string[] {
  const idx = range.indexOf('-');
  if (idx < 0) return [];
  const start = range.slice(0, idx).trim();
  const end = range.slice(idx + 1).trim();
  const s = ipv4ToNumber(start);
  const e = ipv4ToNumber(end);
  if (s === null || e === null || e < s) return [];
  const out: string[] = [];
  for (let n = e; n >= s && out.length < limit; n--) out.push(numberToIpv4(n));
  return out;
}

/** 展开 IPv4 CIDR，从网段末尾（最大主机地址）往前取 limit 个（用于 Top N 降序；跳过网络地址与广播地址） */
export function expandCidrTopIps(cidr: string, limit: number): string[] {
  const slash = cidr.indexOf('/');
  if (slash < 0) return [];
  const base = cidr.slice(0, slash).trim();
  const mask = Number(cidr.slice(slash + 1));
  const baseNum = ipv4ToNumber(base);
  if (baseNum === null || !Number.isInteger(mask) || mask < 0 || mask > 32) return [];
  const hostBits = 32 - mask;
  const netBase = hostBits === 0 ? baseNum : Math.floor(baseNum / 2 ** hostBits) * 2 ** hostBits;
  const total = 2 ** hostBits;
  const last = total > 2 ? netBase + total - 2 : netBase + total - 1;
  const first = total > 2 ? netBase + 1 : netBase;
  const out: string[] = [];
  for (let n = last; n >= first && out.length < limit; n--) out.push(numberToIpv4(n));
  return out;
}

/** 判断 IP 是否在 CIDR 网段内（IPv4 数值比较；IPv6 按地址部分前缀近似匹配） */
export function isIpInCidr(ip: string, cidr: string): boolean {
  const net = cidr.trim();
  const slash = net.indexOf('/');
  if (slash < 0) return ip.trim() === net;
  const base = net.slice(0, slash);
  const mask = Number(net.slice(slash + 1));
  const ipNum = ipv4ToNumber(ip);
  const baseNum = ipv4ToNumber(base);
  if (ipNum !== null && baseNum !== null && Number.isInteger(mask) && mask >= 0 && mask <= 32) {
    const shift = 32 - mask;
    if (shift === 0) return ipNum === baseNum;
    const ipNet = Math.floor(ipNum / 2 ** shift) * 2 ** shift;
    const baseNet = Math.floor(baseNum / 2 ** shift) * 2 ** shift;
    return ipNet === baseNet;
  }
  // IPv6 近似：按地址部分前缀匹配
  return ip.trim().toLowerCase().startsWith(base.toLowerCase());
}

/** 判断 IP 是否在 IP 段区间内（IPv4 数值比较；IPv6 按字符串比较近似） */
export function isIpInRange(ip: string, range: string): boolean {
  const idx = range.indexOf('-');
  if (idx < 0) return ip.trim() === range.trim();
  const start = range.slice(0, idx).trim();
  const end = range.slice(idx + 1).trim();
  if (!start || !end) return false;
  const ipNum = ipv4ToNumber(ip);
  const sNum = ipv4ToNumber(start);
  const eNum = ipv4ToNumber(end);
  if (ipNum !== null && sNum !== null && eNum !== null) {
    return ipNum >= sNum && ipNum <= eNum;
  }
  return ip.trim() >= start && ip.trim() <= end;
}
