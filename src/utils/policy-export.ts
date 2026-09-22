/**
 * 安全策略 / 命中分析 列表导出 Excel
 * - 主字段拆为单字段列(子字段平铺)
 * - 附加源/目的 IP 画像富化列:资产、资产组(类别)、名字表、网段、应用、IP地理位置
 *
 * Phase 1~3 使用 mock 画像数据,Phase 4 切真实 API 时替换 enrichmentDb 数据源。
 */
import type { PolicyRow } from '@/types/security-policy';
import { enrichmentDb } from '@/api/mock/asset-inventory';
import { SECURITY_POLICY_SCORE_LEVEL_META } from '@/api/mock/security-policy';
import { extractSingleIps } from '@/utils/ip';

export interface PolicyExportOptions {
  /** 是否包含命中分析字段(综合/源/目的/端口命中率、首次/最近命中时间) */
  includeHit?: boolean;
  /** 优化类型标签解析(与页面展示一致,默认取原始 flag 拼接) */
  optimizeLabels?: (row: PolicyRow) => string[];
}

let xlsxModulePromise: Promise<typeof import('xlsx')> | null = null;
function loadXlsx() {
  if (!xlsxModulePromise) xlsxModulePromise = import('xlsx');
  return xlsxModulePromise;
}

/** 拆出 IP 字段元素中的单项(逗号分隔) */
function splitIpParts(items: string[] | undefined): string[] {
  const out: string[] = [];
  for (const item of items ?? []) {
    for (const part of item.split(',')) {
      const t = part.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

type EnrichKey = 'assetName' | 'assetGroup';

/** 收集一组 IP 在画像中指定维度的全部值(去重后顿号连接,无值返回空串) */
function enrichSide(ips: string[], key: EnrichKey): string {
  const set = new Set<string>();
  for (const ip of ips) {
    const e = enrichmentDb[ip];
    const v = e?.[key];
    if (v) set.add(v);
  }
  return [...set].join('、');
}

function join(items: string[] | undefined): string {
  return (items ?? []).join('，');
}

function scoreLabelOf(row: PolicyRow): string {
  const meta = SECURITY_POLICY_SCORE_LEVEL_META[row.scoreLevel ?? 'excellent'];
  const label = row.scoreLevelLabel ?? meta.label;
  const score = row.score ?? meta.score;
  return `${label} ${score}分`;
}

/** 档案格式：业务标签(逗号)｜业务员系统｜用途｜申请人｜负责人｜工单号｜执行人/日期（与页面 parseArchive 一致） */
function parseArchive(archive: string) {
  const s = (archive || '').split('｜');
  if (s.length >= 7) {
    return {
      businessTags: s[0] ? s[0].split(',').map((t) => t.trim()).filter(Boolean) : [],
      business: s[1] || '',
      purpose: s[2] || '',
      applicant: s[3] || '',
      owner: s[4] || '',
      ticket: s[5] || '',
      executorDate: s[6] || '',
    };
  }
  return {
    businessTags: [] as string[],
    business: s[0] || '',
    purpose: s[1] || '',
    applicant: s[2] || '',
    owner: s[3] || '',
    ticket: s[4] || '',
    executorDate: s[5] || '',
  };
}

export function buildPolicyExportSheet(
  rows: PolicyRow[],
  opts: PolicyExportOptions = {}
): { header: string[]; data: (string | number)[][] } {
  const resolveOptimize =
    opts.optimizeLabels ??
    ((row: PolicyRow) => [
      ...(row.lifecycleFlags ?? []),
      ...(row.riskFlags ?? []),
      ...(row.qualityFlags ?? []),
    ]);

  const header: string[] = [
    '策略ID',
    '策略名称',
    '防火墙名称',
    '评分信息',
    ...(opts.includeHit
      ? ['综合命中率', '命中次数', '源命中率', '目的命中率', '端口命中率', '首次命中时间', '最近命中时间']
      : []),
    '源区域',
    '源IP',
    'SNAT',
    '目的区域',
    '目的IP',
    'DNAT',
    '应用',
    '域名',
    '服务',
    '动作',
    '时间对象',
    '启用状态',
    '优先级',
    '日志',
    '优化类型',
    '档案业务标签',
    '业务员系统',
    '用途',
    '申请人',
    '负责人',
    '工单号',
    '执行人/日期',
    '源资产',
    '源所属项目',
    '目的资产',
    '目的所属项目',
    'SNAT资产',
    'SNAT所属项目',
    'DNAT资产',
    'DNAT所属项目',
  ];

  const data = rows.map((row) => {
    // 四侧画像 IP 口径与列表列一一对应：源/目的取各自 IP 列、SNAT 取 SNAT 列、DNAT 取 DNAT 列（支持 IP:端口 剥端口）
    const srcIps = splitIpParts(row.srcIp);
    const dstIps = splitIpParts(row.dstIp);
    const snatIps = splitIpParts(row.snatSourceIps);
    const dnatIps = extractSingleIps(row.dnatDest ?? '');
    const archive = parseArchive(row.archive ?? '');
    const hitFields = opts.includeHit
      ? [
          row.hitPolicyRate ?? '',
          row.hitCount,
          row.hitSrcRate ?? '',
          row.hitDstRate ?? '',
          row.hitSvcRate ?? '',
          row.hitFirstTime ?? '',
          row.hitLastTime ?? '',
        ]
      : [];
    return [
      row.id,
      row.name,
      row.deviceName,
      scoreLabelOf(row),
      ...hitFields,
      row.srcZone,
      join(row.srcIp),
      join(row.snatSourceIps),
      row.dstZone,
      join(row.dstIp),
      row.dnatDest ?? '',
      join(row.appNames),
      join(row.domainNames),
      join(row.service),
      row.action === 'allow' ? '允许' : '拒绝',
      row.timeObjectName ?? '',
      row.enabled ? '启用' : '停用',
      row.priority,
      join(row.logTypes),
      resolveOptimize(row).join('，'),
      archive.businessTags.join('，'),
      archive.business,
      archive.purpose,
      archive.applicant,
      archive.owner,
      archive.ticket,
      archive.executorDate,
      enrichSide(srcIps, 'assetName'),
      enrichSide(srcIps, 'assetGroup'),
      enrichSide(dstIps, 'assetName'),
      enrichSide(dstIps, 'assetGroup'),
      enrichSide(snatIps, 'assetName'),
      enrichSide(snatIps, 'assetGroup'),
      enrichSide(dnatIps, 'assetName'),
      enrichSide(dnatIps, 'assetGroup'),
    ];
  });

  return { header, data };
}

/** 导出策略列表为单个 xlsx(单 sheet「策略列表」);无数据返回 false */
export async function exportPolicyExcel(
  rows: PolicyRow[],
  fileName: string,
  opts?: PolicyExportOptions
): Promise<boolean> {
  if (!rows.length) return false;
  const XLSX = await loadXlsx();
  const { header, data } = buildPolicyExportSheet(rows, opts);
  const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '策略列表');
  XLSX.writeFile(wb, `${fileName}.xlsx`);
  return true;
}
