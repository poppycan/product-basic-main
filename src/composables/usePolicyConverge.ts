import { ref, watch, type Ref } from 'vue';
import { ElMessage } from 'element-plus';
import { useRouter } from 'vue-router';
import { generateHitAnalysisData } from '@/api/mock/security-policy';
import {
  generateConvergence,
  compactIpMask,
  type ConvergeConfig,
  type ConvergeDimensionData,
  type ConvergeRowData,
  type ConvergeActionType,
  CONVERGE_ACTION_LABELS,
  CONVERGE_PORT_ACTION_LABELS,
  computeAvailableActions,
  getDefaultConvergeAction,
  computeObjectName,
  computeConvergedValue,
  checkObjectReferencedByOtherPolicies,
} from '@/utils/converge-engine';
import { useNewChangeOpenManageStore } from '@/stores/newChangeOpenManage';
import type { PolicyRow } from '@/types/security-policy';

/** 收敛策略后缀 */
const CONVERGE_SUFFIX = '-i';

export function usePolicyConverge(rowRef: Ref<PolicyRow | null>, onDispatchSuccess?: () => void) {
  const router = useRouter();
  const newChangeStore = useNewChangeOpenManageStore();

  /** 收敛配置 */
  const convergeTimeRange = ref<'today' | '7d' | '1m' | '3m' | '6m' | '1y' | 'custom'>('1m');
  const convergeCustomRange = ref<[string, string] | null>(null);
  const convergeMode = ref<'addHit' | 'delUnhit'>('addHit');
  const convergeMask = ref(32);
  const convergeIpRange = ref('');
  const convergeAnalyzed = ref(false);

  /** 策略收敛勾选项 */
  const convergeSrcFormat = ref<'ip' | 'mask' | 'none'>('mask');
  const convergeDstFormat = ref<'ip' | 'mask' | 'none'>('mask');
  const convergePortChecked = ref(true);

  /** 收敛命令文本 */
  const convergeCommand = ref('');
  /** 收敛策略名称（默认 原始策略名称_i，可编辑） */
  const convergePolicyName = ref('');

  /** 收敛分析结果数据 */
  const convergeData = ref<{
    policyHitRate: number | null;
    policyHitCount: number;
    srcHitRate: number | null;
    srcHitCount: number;
    dstHitRate: number | null;
    dstHitCount: number;
    dstPortHitRate: number | null;
    dstPortHitCount: number;
    beforeSrcIp: string;
    beforeDstIp: string;
    beforeDstPort: string;
    convergedPolicy: string;
    convergedSrcIp: string;
    convergedDstIp: string;
    convergedDstPort: string;
    grandTotal: number;
    convergeSuggestion: string;
    srcDimension: ConvergeDimensionData | null;
    dstDimension: ConvergeDimensionData | null;
    portDimension: ConvergeDimensionData | null;
  } | null>(null);

  /** 收敛后对象名称（可编辑） */
  const convergeSrcObjectName = ref('');
  const convergeDstObjectName = ref('');
  const convergePortObjectName = ref('');

  /** 收敛引用对象（可编辑多选） */
  const convergeSrcRefObjects = ref<string[]>([]);
  const convergeDstRefObjects = ref<string[]>([]);
  const convergePortRefObjects = ref<string[]>([]);

  /** 可选对象列表 */
  const convergeSrcAvailableObjects = ref<string[]>([]);
  const convergeDstAvailableObjects = ref<string[]>([]);
  const convergePortAvailableObjects = ref<string[]>([]);

  /** 新增收敛对象地址（可编辑） */
  const convergeSrcNewAddr = ref('');
  const convergeDstNewAddr = ref('');
  const convergePortNewAddr = ref('');

  /** 逐行收敛数据（六列表格） */
  const convergeSrcRows = ref<ConvergeRowData[]>([]);
  const convergeDstRows = ref<ConvergeRowData[]>([]);
  const convergePortRows = ref<ConvergeRowData[]>([]);

  /** 对象引用检查警示弹窗 */
  const convergeWarnVisible = ref(false);
  const convergeWarnMessage = ref('');
  const convergeWarnPendingAction = ref<{ row: ConvergeRowData; dim: 'src' | 'dst' | 'port'; newAction: ConvergeActionType } | null>(null);

  /** 编辑弹窗（新增对象名称/收敛后IP） */
  const convergeEditVisible = ref(false);
  const convergeEditRow = ref<ConvergeRowData | null>(null);
  const convergeEditField = ref<'name' | 'value'>('name');
  const convergeEditDim = ref<'src' | 'dst' | 'port'>('src');
  const convergeEditTempValue = ref('');
  const convergeEditError = ref('');

  const isDispatching = ref(false);

  /** 格式化命中次数 */
  function formatHitCount(count: number | undefined | null): string {
    if (count == null) return '';
    if (count > 99999) return '10w+';
    if (count > 9999) return (count / 10000).toFixed(1) + 'w';
    if (count > 999) return (count / 1000).toFixed(1) + 'K';
    return String(count);
  }

  /** 命中率 ElTag 类型（固定阈值，与命中分析一致） */
  function getHitRateTagType(rate: number | undefined | null): 'danger' | 'warning' | 'success' {
    if (rate == null) return 'warning';
    if (rate < 30) return 'danger';
    if (rate > 80) return 'success';
    return 'warning';
  }

  /** 命中率颜色 CSS 类名 */
  function getHitRateClass(rate: number | undefined | null): string {
    if (rate == null) return '';
    if (rate < 30) return 'hit-rate--danger';
    if (rate > 80) return 'hit-rate--success';
    return 'hit-rate--warning';
  }

  function openConvergeEdit(row: ConvergeRowData, field: 'name' | 'value', dim: 'src' | 'dst' | 'port') {
    convergeEditRow.value = row;
    convergeEditField.value = field;
    convergeEditDim.value = dim;
    convergeEditTempValue.value = field === 'name' ? row.newObjectName : row.convergedValue;
    convergeEditError.value = '';
    convergeEditVisible.value = true;
  }

  function confirmConvergeEdit() {
    if (!convergeEditRow.value) return;
    if (convergeEditField.value === 'name') {
      convergeEditRow.value.newObjectName = convergeEditTempValue.value;
      convergeEditVisible.value = false;
      generateConvergeCommand();
      return;
    }
    // 收敛后值校验：按逗号拆分逐项校验，每一项必须属于该行原始信息（未命中 + 命中的全部元素）
    const rawSet = new Set([...convergeEditRow.value.hitValues, ...convergeEditRow.value.unhitValues]);
    const parts = convergeEditTempValue.value.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.some((p) => !rawSet.has(p))) {
      convergeEditError.value = convergeEditDim.value === 'port' ? '端口需在原始信息里' : 'IP需在原始信息里';
      return;
    }
    convergeEditRow.value.convergedValue = convergeEditTempValue.value;
    convergeEditVisible.value = false;
    convergeEditError.value = '';
    generateConvergeCommand();
  }

  function cancelConvergeEdit() {
    convergeEditVisible.value = false;
    convergeEditError.value = '';
  }

  /** 收敛类型切换处理：联动更新新增对象名称和收敛后IP */
  function onConvergeActionChange(
    row: ConvergeRowData,
    newAction: ConvergeActionType,
    dim: 'src' | 'dst' | 'port',
  ) {
    if (newAction === 'trimObjectUnhit' && row.isObject) {
      const refs = checkObjectReferencedByOtherPolicies(row.originalValue, rowRef.value?.id ?? '');
      if (refs.length > 0) {
        convergeWarnMessage.value = `对象「${row.originalValue}」被以下策略引用：${refs.join('、')}，此操作风险极高，需谨慎操作，建议更改收敛类型！`;
        convergeWarnPendingAction.value = { row, dim, newAction };
        convergeWarnVisible.value = true;
        return;
      }
    }
    if (convergeMode.value === 'delUnhit' && newAction === 'trimObjectUnhit' && row.isObject) {
      const refs = checkObjectReferencedByOtherPolicies(row.originalValue, rowRef.value?.id ?? '');
      if (refs.length > 0) {
        convergeWarnMessage.value = `确定删除对象「${row.originalValue}」里未命中IP/端口？对象同时被以下策略引用：${refs.join('、')}，此操作风险极高，需谨慎操作！`;
        convergeWarnPendingAction.value = { row, dim, newAction };
        convergeWarnVisible.value = true;
        return;
      }
    }
    if (convergeMode.value === 'delUnhit' && newAction === 'removeObject' && row.isObject) {
      const refs = checkObjectReferencedByOtherPolicies(row.originalValue, rowRef.value?.id ?? '');
      if (refs.length > 0) {
        ElMessage.warning(`对象「${row.originalValue}」被其他策略引用，不支持该对象删除，建议更换收敛方式`);
        return;
      }
    }
    applyConvergeAction(row, newAction);
  }

  /** 实际执行收敛操作切换 */
  function applyConvergeAction(
    row: ConvergeRowData,
    newAction: ConvergeActionType,
  ) {
    row.convergeAction = newAction;
    const objName = computeObjectName(newAction, row.isObject, row.originalValue, row.hitValues, CONVERGE_SUFFIX);
    const convVal = computeConvergedValue(newAction, row.isObject, row.originalValue, row.hitValues);
    row.newObjectName = objName.name;
    row.objectNameEditable = objName.editable;
    row.convergedValue = convVal.value;
    row.convergedValueEditable = convVal.editable;
    generateConvergeCommand();
  }

  function onConvergeWarnContinue() {
    if (convergeWarnPendingAction.value) {
      const { row, newAction } = convergeWarnPendingAction.value;
      applyConvergeAction(row, newAction);
    }
    convergeWarnVisible.value = false;
    convergeWarnPendingAction.value = null;
  }

  function onConvergeWarnCancel() {
    convergeWarnVisible.value = false;
    convergeWarnPendingAction.value = null;
  }

  function getConvergeActionLabel(action: ConvergeActionType, isPort: boolean): string {
    if (isPort) return CONVERGE_PORT_ACTION_LABELS[action] || action;
    return CONVERGE_ACTION_LABELS[action] || action;
  }

  /** 收敛分析：基于策略配置 + 命中清单生成收敛结果 */
  function onConvergeAnalyze() {
    const row = rowRef.value;
    if (!row) return;
    const hitData = generateHitAnalysisData(row);
    const config: ConvergeConfig = {
      timeRange: convergeTimeRange.value,
      mode: convergeMode.value,
      mask: convergeMask.value,
      ipRange: convergeIpRange.value || undefined,
      addressThreshold: 24,
      srcFormat: convergeSrcFormat.value,
      dstFormat: convergeDstFormat.value,
      portEnabled: convergePortChecked.value,
      portMinHitThreshold: 3,
    };
    const result = generateConvergence(row, hitData, config);
    const rates = result.hitRates;

    convergeData.value = {
      policyHitRate: rates.overallRate > 0 || rates.totalHitCount > 0 ? rates.overallRate : null,
      policyHitCount: rates.totalHitCount,
      srcHitRate: rates.src.rate,
      srcHitCount: rates.src.hitDistinctCount,
      dstHitRate: rates.dst.rate,
      dstHitCount: rates.dst.hitDistinctCount,
      dstPortHitRate: rates.port.rate,
      dstPortHitCount: rates.port.hitDistinctCount,
      beforeSrcIp: result.beforeSrcIp,
      beforeDstIp: result.beforeDstIp,
      beforeDstPort: result.beforeDstPort,
      convergedPolicy: result.convergedPolicy,
      convergedSrcIp: result.convergedSrcIp,
      convergedDstIp: result.convergedDstIp,
      convergedDstPort: result.convergedDstPort,
      grandTotal: rates.totalHitCount,
      convergeSuggestion: result.convergeSuggestion,
      srcDimension: result.srcDimension,
      dstDimension: result.dstDimension,
      portDimension: result.portDimension,
    };

    if (result.srcDimension) {
      convergeSrcObjectName.value = result.srcDimension.defaultObjectName;
      const srcIps = result.srcDimension.newObjectAddressIps;
      convergeSrcNewAddr.value = convergeSrcFormat.value === 'mask' && srcIps.length > 0
        ? compactIpMask(srcIps)
        : srcIps.join(',') || '—';
      convergeSrcRefObjects.value = [...result.srcDimension.referencedObjectNames];
      convergeSrcAvailableObjects.value = [...result.srcDimension.availableObjectNames];
    }
    if (result.dstDimension) {
      convergeDstObjectName.value = result.dstDimension.defaultObjectName;
      const dstIps = result.dstDimension.newObjectAddressIps;
      convergeDstNewAddr.value = convergeDstFormat.value === 'mask' && dstIps.length > 0
        ? compactIpMask(dstIps)
        : dstIps.join(',') || '—';
      convergeDstRefObjects.value = [...result.dstDimension.referencedObjectNames];
      convergeDstAvailableObjects.value = [...result.dstDimension.availableObjectNames];
    }
    if (result.portDimension) {
      convergePortObjectName.value = result.portDimension.defaultObjectName;
      convergePortNewAddr.value = result.portDimension.newObjectAddress;
      convergePortRefObjects.value = [...result.portDimension.referencedObjectNames];
      convergePortAvailableObjects.value = [...result.portDimension.availableObjectNames];
    }

    const suffix = CONVERGE_SUFFIX;
    convergeSrcRows.value = buildRows(result.srcDimension, suffix);
    convergeDstRows.value = buildRows(result.dstDimension, suffix);
    convergePortRows.value = buildPortRows(result.portDimension, row, suffix);

    convergeAnalyzed.value = true;
    generateConvergeCommand();
  }

  /** 构建 IP 维度逐行收敛数据 */
  function buildRows(
    dimension: ConvergeDimensionData | null,
    suffix: string,
  ): ConvergeRowData[] {
    if (!dimension) return [];
    const rows: ConvergeRowData[] = [];
    if (dimension.nonObjectItem) {
      rows.push(toRowData(dimension.nonObjectItem, false, suffix));
    }
    for (const item of dimension.items) {
      rows.push(toRowData(item, true, suffix));
    }
    const sortW = { partial: 0, full: 1, none: 2 } as Record<string, number>;
    rows.sort((a, b) => (sortW[a.hitStatus] ?? 0) - (sortW[b.hitStatus] ?? 0));
    return rows;
  }

  /** 构建端口维度逐行收敛数据（含保底） */
  function buildPortRows(
    dimension: ConvergeDimensionData | null,
    row: PolicyRow,
    suffix: string,
  ): ConvergeRowData[] {
    const rows = buildRows(dimension, suffix);
    if (rows.length === 0 && row.service && row.service.length > 0) {
      const svcDetails = row.serviceObjectDetails;
      for (const svc of row.service) {
        const isObj = !!(svcDetails && svcDetails[svc]);
        rows.push({
          originalValue: svc,
          isObject: isObj,
          unhitValues: isObj && svcDetails ? (svcDetails[svc] || []) : [svc],
          hitValues: [],
          hitStatus: 'none',
          convergeAction: 'noConverge',
          availableActions: ['noConverge'],
          newObjectName: '',
          objectNameEditable: false,
          convergedValue: '',
          convergedValueEditable: false,
        });
      }
    }
    const sortW = { partial: 0, full: 1, none: 2 } as Record<string, number>;
    rows.sort((a, b) => (sortW[a.hitStatus] ?? 0) - (sortW[b.hitStatus] ?? 0));
    return rows;
  }

  /** 将引擎分析项转为逐行数据 */
  function toRowData(item: { originalValue: string; hitValues: string[]; unhitValues: string[]; hitStatus: 'full' | 'partial' | 'none' }, isObject: boolean, suffix: string): ConvergeRowData {
    const defaultAction = getDefaultConvergeAction(isObject, item.hitStatus);
    const objName = computeObjectName(defaultAction, isObject, item.originalValue, item.hitValues, suffix);
    const convVal = computeConvergedValue(defaultAction, isObject, item.originalValue, item.hitValues);
    return {
      originalValue: item.originalValue,
      isObject,
      unhitValues: item.unhitValues || [],
      hitValues: item.hitValues,
      hitStatus: item.hitStatus,
      convergeAction: defaultAction,
      availableActions: computeAvailableActions(isObject, item.hitStatus),
      newObjectName: objName.name,
      objectNameEditable: objName.editable,
      convergedValue: convVal.value,
      convergedValueEditable: convVal.editable,
    };
  }

  /** 生成收敛配置命令 */
  function generateConvergeCommand() {
    const row = rowRef.value;
    if (!row) return;
    const timeLabel: Record<string, string> = { '7d': '最近7天', '1m': '最近1个月', '3m': '最近3个月', '6m': '最近6个月', '1y': '最近1年', custom: '自定义' };
    const modeLabel = convergeMode.value === 'addHit' ? '新增策略' : '修改策略';
    const isAdd = convergeMode.value === 'addHit';
    const ruleName = convergePolicyName.value.trim() || `${row.name}${CONVERGE_SUFFIX}`;

    let cmd = `# 策略收敛配置命令\n`;
    cmd += `# 策略: ${row.name} (${row.id})\n`;
    cmd += `# rule name: ${ruleName}\n`;
    cmd += `# 采集时间范围: ${timeLabel[convergeTimeRange.value]}`;
    if (convergeTimeRange.value === 'custom' && convergeCustomRange.value) {
      cmd += ` (${convergeCustomRange.value[0]} ~ ${convergeCustomRange.value[1]})`;
    }
    cmd += `\n# 收敛方式: ${modeLabel}\n\n`;

    const buildDimensionCmd = (dimRows: ConvergeRowData[], dimName: string, format: string) => {
      let dimCmd = '';
      let hasAnyAction = false;
      const fmtIp = (raw: string) => {
        if (!raw || raw === '—') return raw;
        const ips = raw.split(',').map(s => s.trim()).filter(Boolean);
        return format === 'mask' ? compactIpMask(ips) : ips.join(',');
      };
      for (const r of dimRows) {
        const action = r.convergeAction;
        if (action === 'noConverge' || action === 'keepIp' || action === 'keepObject') {
          if (action === 'keepObject' && r.isObject && r.hitStatus === 'full') {
            dimCmd += `# 保持对象「${r.originalValue}」不变（全部命中，引用原始对象）\n`;
            dimCmd += `converge ${dimName} keep-object --policy-id ${row.id} --object "${r.originalValue}"\n\n`;
            hasAnyAction = true;
          }
          continue;
        }
        if (isAdd) {
          switch (action) {
            case 'addHitObject': {
              const name = r.newObjectName || (r.originalValue + CONVERGE_SUFFIX);
              const ip = r.convergedValue || r.hitValues.join(',');
              dimCmd += `# 新增命中${dimName.includes('port') ? '端口' : 'IP'}对象: ${name}\n`;
              dimCmd += `converge ${dimName} add-object --policy-id ${row.id} --name "${name}" --${dimName.includes('port') ? 'ports' : 'ips'} "${ip}" --format ${format}\n\n`;
              hasAnyAction = true;
              break;
            }
            case 'trimIpUnhit': {
              const name = r.newObjectName || '';
              const ip = r.convergedValue || r.hitValues.join(',');
              dimCmd += `# 去掉未命中${dimName.includes('port') ? '端口' : 'IP'}，保留命中: ${name || '(聚合)'}\n`;
              dimCmd += `converge ${dimName} trim-unhit --policy-id ${row.id} --${dimName.includes('port') ? 'ports' : 'ips'} "${ip}" --format ${format}`;
              if (name) dimCmd += ` --name "${name}"`;
              dimCmd += `\n\n`;
              hasAnyAction = true;
              break;
            }
            case 'removeObject': {
              dimCmd += `# 从策略移除对象「${r.originalValue}」\n`;
              dimCmd += `converge ${dimName} remove-object --policy-id ${row.id} --object "${r.originalValue}"\n\n`;
              hasAnyAction = true;
              break;
            }
            case 'trimObjectUnhit': {
              dimCmd += `# 去掉对象「${r.originalValue}」中未命中${dimName.includes('port') ? '端口' : 'IP'}\n`;
              dimCmd += `converge ${dimName} trim-object-unhit --policy-id ${row.id} --object "${r.originalValue}"\n\n`;
              hasAnyAction = true;
              break;
            }
          }
        } else {
          switch (action) {
            case 'addHitObject': {
              const name = r.newObjectName || (r.originalValue + CONVERGE_SUFFIX);
              const ip = fmtIp(r.convergedValue || r.hitValues.join(','));
              dimCmd += `# 新增命中${dimName.includes('port') ? '端口' : 'IP'}对象: ${name}（保留命中部分）\n`;
              dimCmd += `converge ${dimName} add-object --policy-id ${row.id} --name "${name}" --${dimName.includes('port') ? 'ports' : 'ips'} "${ip}" --format ${format}\n\n`;
              hasAnyAction = true;
              break;
            }
            case 'trimIpUnhit': {
              const ip = fmtIp(r.convergedValue || r.hitValues.join(','));
              const unhit = r.unhitValues.join(',');
              dimCmd += `# 删除未命中${dimName.includes('port') ? '端口' : 'IP'}: ${unhit}\n`;
              dimCmd += `# 保留命中: ${ip}\n`;
              dimCmd += `converge ${dimName} delete-unhit --policy-id ${row.id} --unhit "${unhit}" --keep "${ip}" --format ${format}\n\n`;
              hasAnyAction = true;
              break;
            }
            case 'removeObject': {
              dimCmd += `# 从策略移除对象「${r.originalValue}」（全部未命中）\n`;
              dimCmd += `converge ${dimName} remove-object --policy-id ${row.id} --object "${r.originalValue}"\n\n`;
              hasAnyAction = true;
              break;
            }
            case 'trimObjectUnhit': {
              const unhit = r.unhitValues.join(',');
              dimCmd += `# 删除对象「${r.originalValue}」中未命中部分: ${unhit}\n`;
              dimCmd += `converge ${dimName} delete-object-unhit --policy-id ${row.id} --object "${r.originalValue}" --unhit "${unhit}"\n\n`;
              hasAnyAction = true;
              break;
            }
          }
        }
      }
      if (!hasAnyAction) {
        dimCmd += `# ${dimName}维度：无需操作\n\n`;
      }
      return dimCmd;
    };

    cmd += `# === 源IP收敛 ===\n`;
    cmd += buildDimensionCmd(convergeSrcRows.value, 'source-ip', convergeSrcFormat.value);
    cmd += `# === 目的IP收敛 ===\n`;
    cmd += buildDimensionCmd(convergeDstRows.value, 'dest-ip', convergeDstFormat.value);
    cmd += `# === 目的端口收敛 ===\n`;
    cmd += buildDimensionCmd(convergePortRows.value, 'dest-port', convergePortChecked.value ? 'mask' : 'none');

    cmd += `\n`;
    cmd = cmd.replace(/--policy-id\s+\S+/g, (m) => `${m} --rule-name "${ruleName}"`);
    convergeCommand.value = cmd;
  }

  async function onCopyConvergeCmd() {
    try {
      await navigator.clipboard.writeText(convergeCommand.value);
      ElMessage.success('命令已复制');
    } catch {
      ElMessage.error('复制失败');
    }
  }

  function onDownloadConvergeCmd() {
    const blob = new Blob([convergeCommand.value], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `converge-cmd-${rowRef.value?.id ?? 'cmd'}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /** 工单下发 */
  function onTicketDispatch() {
    const row = rowRef.value;
    if (!row) {
      ElMessage.warning('缺少策略信息');
      return;
    }
    const isAdd = convergeMode.value === 'addHit';
    const result = newChangeStore.createSourceWorkOrder({
      inputText: `策略收敛-${row.name}`,
      source: '策略收敛',
      actionBig: isAdd ? '新增' : '编辑',
      actionSmall: isAdd ? '收敛策略新增' : '收敛策略修改',
      objectType: '策略',
      objectName: row.name,
      remark: row.remark || '',
      session: {
        sourceIp: row.srcIp?.[0] ?? '',
        destIp: row.dstIp?.[0] ?? '',
        port: row.service?.[0] ?? '',
        protocol: 'TCP',
      },
      targetDevices: [{
        id: `ext-${row.id}`,
        source: '路径计算',
        deviceName: row.deviceName || '—',
        deviceIp: row.deviceIp || '',
        kind: 'firewall',
        needOpen: true,
        policyName: row.name,
        policyId: row.id,
        srcIp: (row.srcIp ?? []).join(','),
        srcObject: row.srcZone,
        dstIp: (row.dstIp ?? []).join(','),
        dstObject: row.dstZone,
        service: (row.service ?? []).join(','),
        serviceObject: '',
        action: row.action === 'deny' ? '拒绝' : '允许',
        validUntil: '',
        openMethod: '策略下发',
        abnormal: '',
        execStatusTag: '',
        execStatusTime: '',
        verifyNeedManual: false,
        verifyManualOk: false,
        verifyBlockIssuance: false,
        verifyHint: '',
        errorInfo: '',
        pathIds: [],
        remark: row.remark || '',
      }],
    });
    if (!result.ok) {
      ElMessage.warning(result.reason);
      return;
    }
    ElMessage.success('已生成策略收敛工单，进入审批流程');
    onDispatchSuccess?.();
    void router.push('/new-change/open-approval');
  }

  /** 直接下发 */
  async function onDirectDispatch() {
    if (!convergeCommand.value.trim()) {
      ElMessage.warning('请先生成收敛配置命令');
      return;
    }
    isDispatching.value = true;
    await new Promise(resolve => setTimeout(resolve, 2000));
    isDispatching.value = false;
    ElMessage.success('下发成功');
    onDispatchSuccess?.();
  }

  watch(convergeSrcFormat, (fmt) => {
    if (!convergeData.value?.srcDimension) return;
    const dim = convergeData.value.srcDimension;
    const ips = dim.newObjectAddressIps;
    if (ips.length === 0) { convergeSrcNewAddr.value = '—'; return; }
    convergeSrcNewAddr.value = fmt === 'mask' ? compactIpMask(ips) : ips.join(',');
  });
  watch(convergeDstFormat, (fmt) => {
    if (!convergeData.value?.dstDimension) return;
    const dim = convergeData.value.dstDimension;
    const ips = dim.newObjectAddressIps;
    if (ips.length === 0) { convergeDstNewAddr.value = '—'; return; }
    convergeDstNewAddr.value = fmt === 'mask' ? compactIpMask(ips) : ips.join(',');
  });
  watch(convergePortChecked, (checked) => {
    if (checked && convergeAnalyzed.value) onConvergeAnalyze();
  });
  watch(convergeTimeRange, () => {
    if (convergeAnalyzed.value) onConvergeAnalyze();
  });

  /** 重置并重新分析（打开弹窗时调用） */
  function analyze() {
    const row = rowRef.value;
    if (!row) return;
    convergeTimeRange.value = '1m';
    convergeCustomRange.value = null;
    convergeMode.value = 'addHit';
    convergeSrcFormat.value = 'mask';
    convergeDstFormat.value = 'mask';
    convergePortChecked.value = true;
    convergeAnalyzed.value = false;
    convergeCommand.value = '';
    convergePolicyName.value = `${row.name ?? row.id ?? ''}${CONVERGE_SUFFIX}`;
    onConvergeAnalyze();
  }

  watch(rowRef, (row) => {
    if (row) analyze();
  }, { immediate: true });

  return {
    convergeTimeRange,
    convergeCustomRange,
    convergeMode,
    convergeMask,
    convergeIpRange,
    convergeAnalyzed,
    convergeSrcFormat,
    convergeDstFormat,
    convergePortChecked,
    convergeCommand,
    convergePolicyName,
    convergeData,
    convergeSrcObjectName,
    convergeDstObjectName,
    convergePortObjectName,
    convergeSrcRefObjects,
    convergeDstRefObjects,
    convergePortRefObjects,
    convergeSrcAvailableObjects,
    convergeDstAvailableObjects,
    convergePortAvailableObjects,
    convergeSrcNewAddr,
    convergeDstNewAddr,
    convergePortNewAddr,
    convergeSrcRows,
    convergeDstRows,
    convergePortRows,
    convergeWarnVisible,
    convergeWarnMessage,
    convergeEditVisible,
    convergeEditRow,
    convergeEditField,
    convergeEditDim,
    convergeEditTempValue,
    convergeEditError,
    isDispatching,
    formatHitCount,
    getHitRateTagType,
    getHitRateClass,
    openConvergeEdit,
    confirmConvergeEdit,
    cancelConvergeEdit,
    onConvergeActionChange,
    onConvergeWarnContinue,
    onConvergeWarnCancel,
    getConvergeActionLabel,
    onConvergeAnalyze,
    generateConvergeCommand,
    onCopyConvergeCmd,
    onDownloadConvergeCmd,
    onTicketDispatch,
    onDirectDispatch,
    analyze,
  };
}

export type PolicyConverge = ReturnType<typeof usePolicyConverge>;
