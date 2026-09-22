·<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, reactive, ref, watch, type Ref } from 'vue';
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElIcon,
  ElInput,
  ElInputNumber,
  ElOption,
  ElPagination,
  ElSelect,
  ElSlider,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElMessage,
  ElPopover,
  ElDatePicker,
  ElCheckbox,
  ElCheckboxGroup,
  ElRadioGroup,
  ElRadioButton,
  ElSwitch,
  ElUpload,
  ElMessageBox,
} from 'element-plus';
import {
  Search,
  Star,
  ArrowDown,
  ArrowUp,
  SetUp,
  Close,
  Plus,
  InfoFilled,
  Edit,
  Top,
  Bottom,
  Hide,
  DArrowLeft,
  DArrowRight,
  Delete,
  Rank,
  Operation,
  Download,
  Tickets,
  TrendCharts,
  Monitor,
  Folder,
  Link,
  Grid,
  View,
  Clock,
  CircleCheckFilled,
  CircleCloseFilled,
  CopyDocument,
  Refresh,
  RefreshRight,
} from '@element-plus/icons-vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeMultiple from '@/components/设备树.复选.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PageHeader from '@/components/PageHeader.vue';
import PageHeaderDocIcon from '@/components/PageHeaderDocIcon.vue';
import PolicyDetailDialog from '@/components/PolicyDetailDialog.vue';
import TableSortSettingPopover from '@/components/TableSortSettingPopover.vue';
import PolicyConvergeInfo from '@/components/PolicyConvergeInfo.vue';
import PolicyConvergeCommand from '@/components/PolicyConvergeCommand.vue';
import { usePolicyConverge } from '@/composables/usePolicyConverge';
import {
  mockTagStats,
  mockBusinessTagList,
  mockPolicies,
  searchHitAnalysisPolicies,
  mockDeviceTree,
  tokenizeQuery,
  extraFiltersHasAny,
  SECURITY_POLICY_SCORE_LEVEL_META,
  SECURITY_POLICY_SCORE_TYPE_META,
} from '@/api/mock/security-policy';
import * as echarts from 'echarts';
import { generateHitAnalysisData } from '@/api/mock/security-policy';
import { calculateHitRates, generateConvergence, compactIpMask, type ConvergeConfig, type HitRateResult, type ConvergeDimensionData, type ConvergeRowData, type ConvergeActionType, CONVERGE_ACTION_LABELS, CONVERGE_PORT_ACTION_LABELS, computeAvailableActions, getDefaultConvergeAction, computeObjectName, computeConvergedValue, checkObjectReferencedByOtherPolicies } from '@/utils/converge-engine';
import { useTableSortSettings } from '@/composables/useTableSortSettings';
import { useKeywordSuggest, highlightMatch } from '@/composables/useKeywordSuggest';
import { useRouter } from 'vue-router';
import { useNewChangeOpenManageStore } from '@/stores/newChangeOpenManage';
import { exportPolicyExcel } from '@/utils/policy-export';
import type { BusinessTagItem, SuggestMatch } from '@/api/mock/security-policy';
import type { HitAnalysisData, HitTrendPoint, HitStatItem, PolicyAccessRecord } from '@/types/security-policy';
import type {
  DeviceGroup,
  NatRule,
  PolicyRow,
  SearchParams,
  TagFilterItem,
  CommonSearchItem,
  NormalCompareOp,
  SecurityPolicyScoreLevelKey,
  SecurityPolicyScoreReportItem,
  SecurityPolicyExtraFilters,
  FirewallDevice,
  AdvancedExprNode,
} from '@/types/security-policy';
import IpIdentityIcon from '@/components/IpIdentityIcon.vue';
import { useAssetInventoryStore } from '@/stores/assetInventory';
import { extractSingleIps } from '@/utils/ip';

const STORAGE_KEY = 'hitAnalysis.commonSearches';
const MAX_COMMON = 5;
const scoreSettingsVersion = inject<Ref<number>>('securityPolicyScoreSettingsVersion', ref(0));

// ---------- 左侧设备树（复选） ----------
const selectedDeviceIds = ref<string[]>([]);

/** 设备树过滤模式：全部设备 / 仅命中分析设备 */
const deviceFilterMode = ref<'all' | 'hit-analysis'>('hit-analysis');

/** 根据过滤模式过滤设备组 */
const filteredDeviceGroups = computed<DeviceGroup[]>(() => {
  const groups = mockDeviceTree;
  if (deviceFilterMode.value === 'all') return groups;
  // 'hit-analysis' 模式：只保留启用了命中分析的设备
  return groups
    .map((g) => ({
      ...g,
      children: g.children.filter((d) => d.policyAnalysisEnabled === true),
    }))
    .filter((g) => g.children.length > 0);
});

// ---------- 检索（精简大气：单输入框 + 图标） ----------
type AdvancedValueType = 'ip' | 'port' | 'protocol' | 'action' | 'text' | 'number';

interface AdvancedField {
  key: string;
  label: string;
  valueType: AdvancedValueType;
}

const searchMode = ref<'normal' | 'advanced'>('normal');
/** 高级为字段构建表达式时的回显 */
const searchInput = ref('');

/** 格式化最近命中时间为友好显示 */
function formatLastHitTime(timeStr: string | undefined | null): { text: string; isWarning: boolean } | null {
  if (!timeStr) return null;
  const now = new Date();
  const hitTime = new Date(timeStr);
  const diffMs = now.getTime() - hitTime.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);

  if (diffSec < 60) return { text: '刚刚', isWarning: false };
  if (diffMin < 60) return { text: `${diffMin}分钟前`, isWarning: false };
  if (diffHour < 24) return { text: `${diffHour}小时前`, isWarning: true };

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const hitDate = new Date(hitTime.getFullYear(), hitTime.getMonth(), hitTime.getDate());

  const dayDiff = Math.floor((today.getTime() - hitDate.getTime()) / 86400000);
  if (dayDiff === 0) return { text: '今天', isWarning: false };
  if (dayDiff === 1) return { text: '昨天', isWarning: false };
  if (dayDiff <= 5) return { text: `${dayDiff}天前`, isWarning: dayDiff >= 3 };

  return { text: `${dayDiff}天前`, isWarning: true };
}

/** 当左侧设备树单选时，获取选中设备的采集概述 */
const selectedDeviceOverview = computed<{
  deviceName: string;
  accessDataLink: string;
  syslogClientIp: string;
  lastHitTimeDisplay: { text: string; isWarning: boolean } | null;
  isConfigured: boolean; // 是否有任意关联（链路或syslog）
} | null>(() => {
  if (selectedDeviceIds.value.length !== 1) return null;
  const deviceId = selectedDeviceIds.value[0];
  // 在所有可见设备中查找
  for (const group of filteredDeviceGroups.value) {
    for (const dev of group.children) {
      if (dev.id === deviceId) {
        const hasLink = !!dev.accessDataLink;
        const hasSyslog = !!dev.syslogClientIp;
        return {
          deviceName: dev.name,
          accessDataLink: dev.accessDataLink || '未配置',
          syslogClientIp: dev.syslogClientIp || '未配置',
          lastHitTimeDisplay: formatLastHitTime(dev.lastHitTime),
          isConfigured: hasLink || hasSyslog,
        };
      }
    }
  }
  return null;
});

/** 设备采集统计 - 仅统计当前可见设备（选中或全部） */
const deviceCollectionStats = computed(() => {
  const allDevices: FirewallDevice[] = [];
  for (const group of filteredDeviceGroups.value) {
    for (const dev of group.children) {
      allDevices.push(dev);
    }
  }
  // 若选中了设备则只统计选中的
  const targetDevices = selectedDeviceIds.value.length > 0
    ? allDevices.filter(d => selectedDeviceIds.value.includes(d.id))
    : allDevices;
  const total = targetDevices.length;
  let syslogAbnormal = 0;
  let dataAbnormal = 0;
  let noConfig = 0;
  for (const dev of targetDevices) {
    const hasFetch = !!dev.fetchMode;
    const fetchFailed = dev.lastFetchSuccess === false;
    if (!hasFetch) {
      noConfig++;
      continue;
    }
    // 模拟：ssh/api/agent 可同时支持 syslog+数据采集，config-import 仅数据
    if (fetchFailed) {
      if (dev.fetchMode !== 'config-import') syslogAbnormal++;
      if (dev.fetchMode !== 'agent') dataAbnormal++;
    }
  }
  // 确保异常数不超过总数
  return {
    total,
    syslogAbnormal: Math.min(syslogAbnormal, total),
    dataAbnormal: Math.min(dataAbnormal, total),
    noConfig,
  };
});

const SCORE_LEVEL_SEARCH_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '高风险', label: '高风险' },
  { value: '中风险', label: '中风险' },
  { value: '低风险', label: '低风险' },
  { value: '无风险', label: '无风险' },
];

const normalSearchText = ref('');
const normalCompareOp = ref<NormalCompareOp>('=');

// ---------- 关键词联想（v2.0：仅资产 IP，无字段锁定） ----------
const {
  fetchSuggestions: suggestFetch,
  selectItem: suggestSelectItem,
  reset: suggestReset,
} = useKeywordSuggest(normalSearchText);
const suggestAutocompleteRef = ref<{ highlightedIndex?: number } | null>(null);
let suggestSelectTs = 0;

/** 选中联想行：回填资产主IP并触发检索 */
function onSuggestSelect(item: SuggestMatch) {
  suggestSelectTs = Date.now();
  suggestSelectItem(item);
  doSearch();
}

/** 回车：有高亮行时由 ElAutocomplete 自行选中；否则走现有模糊检索 */
function onSuggestEnter() {
  if (Date.now() - suggestSelectTs < 200) return;
  const idx = suggestAutocompleteRef.value?.highlightedIndex;
  if (typeof idx === 'number' && idx >= 0) return;
  doSearch();
}

function buildNormalQueryFingerprint(): string {
  return normalSearchText.value.trim();
}

function emptyExtraFilters(): SecurityPolicyExtraFilters {
  return {
    policyId: '',
    policyName: '',
    scoreLevelLabel: '',
    priority: '',
    srcZones: [],
    dstZones: [],
    srcObjects: [],
    dstObjects: [],
    serviceObjects: [],
    action: '',
    optimizeType: '',
    status: '',
    archive: '',
  };
}

const appliedExtraFilters = ref<SecurityPolicyExtraFilters>(emptyExtraFilters());
const moreSearchDialogVisible = ref(false);
const draftExtraFilters = ref<SecurityPolicyExtraFilters>(emptyExtraFilters());

const normalHasAnyInput = computed(
  () => normalSearchText.value.trim() !== '' || extraFiltersHasAny(appliedExtraFilters.value)
);

function getScoreLevelMeta(level: SecurityPolicyScoreLevelKey | undefined) {
  return SECURITY_POLICY_SCORE_LEVEL_META[level ?? 'excellent'];
}

/** 不含 any 为默认；全包含/部分匹配时才允许选「含 any」 */
const anyMode = ref<SearchParams['anyMode']>('exclude');
const matchMode = ref<SearchParams['matchMode']>('partial');

watch(matchMode, (m) => {
  if (m === 'equal' || m === 'exclude') {
    anyMode.value = 'exclude';
  }
});

const anyModeOptionsForUi = computed(() => {
  const allowInclude = matchMode.value === 'partial' || matchMode.value === 'fullInclude';
  return [
    { value: 'exclude' as const, label: '不含any', disabled: false },
    { value: 'include' as const, label: '含any', disabled: !allowInclude },
  ];
});


function confirmMoreSearchDialog() {
  appliedExtraFilters.value = {
    ...emptyExtraFilters(),
    ...JSON.parse(JSON.stringify(draftExtraFilters.value)),
    srcZones: [...(draftExtraFilters.value.srcZones ?? [])],
    dstZones: [...(draftExtraFilters.value.dstZones ?? [])],
    srcObjects: [...(draftExtraFilters.value.srcObjects ?? [])],
    dstObjects: [...(draftExtraFilters.value.dstObjects ?? [])],
    serviceObjects: [...(draftExtraFilters.value.serviceObjects ?? [])],
  };
  moreSearchDialogVisible.value = false;
  doSearch({ skipEmptyCheck: true });
}

function cancelMoreSearchDialog() {
  moreSearchDialogVisible.value = false;
}

const OPTIMIZE_TYPE_OPTIONS = computed(() =>
  Object.values(SECURITY_POLICY_SCORE_TYPE_META).map((m) => ({ value: m.label, label: m.label }))
);

const zoneOptionsSrc = computed(() => {
  const s = new Set<string>();
  for (const p of mockPolicies) {
    if (p.srcZone) s.add(p.srcZone);
  }
  return [...s].sort();
});
const zoneOptionsDst = computed(() => {
  const s = new Set<string>();
  for (const p of mockPolicies) {
    if (p.dstZone) s.add(p.dstZone);
  }
  return [...s].sort();
});
const objectOptionsSrc = computed(() => {
  const s = new Set<string>();
  for (const p of mockPolicies) for (const x of p.srcIp ?? []) if (x) s.add(x);
  return [...s].sort();
});
const objectOptionsDst = computed(() => {
  const s = new Set<string>();
  for (const p of mockPolicies) for (const x of p.dstIp ?? []) if (x) s.add(x);
  return [...s].sort();
});
const objectOptionsSvc = computed(() => {
  const s = new Set<string>();
  for (const p of mockPolicies) for (const x of p.service ?? []) if (x) s.add(x);
  return [...s].sort();
});

type PickerKind = 'srcZone' | 'dstZone' | 'srcObj' | 'dstObj' | 'svcObj' | '';
const multiPickerVisible = ref(false);
const multiPickerKind = ref<PickerKind>('');
const multiPickerSelected = ref<string[]>([]);
const multiPickerTitle = computed(() => {
  if (multiPickerKind.value === 'srcZone') return '选择源区域';
  if (multiPickerKind.value === 'dstZone') return '选择目的区域';
  if (multiPickerKind.value === 'srcObj') return '选择源对象';
  if (multiPickerKind.value === 'dstObj') return '选择目的对象';
  if (multiPickerKind.value === 'svcObj') return '选择服务对象';
  return '多选';
});
const multiPickerOptions = computed(() => {
  if (multiPickerKind.value === 'srcZone') return zoneOptionsSrc.value;
  if (multiPickerKind.value === 'dstZone') return zoneOptionsDst.value;
  if (multiPickerKind.value === 'srcObj') return objectOptionsSrc.value;
  if (multiPickerKind.value === 'dstObj') return objectOptionsDst.value;
  if (multiPickerKind.value === 'svcObj') return objectOptionsSvc.value;
  return [] as string[];
});

function openMultiPicker(kind: PickerKind) {
  multiPickerKind.value = kind;
  if (kind === 'srcZone') multiPickerSelected.value = [...(draftExtraFilters.value.srcZones ?? [])];
  else if (kind === 'dstZone') multiPickerSelected.value = [...(draftExtraFilters.value.dstZones ?? [])];
  else if (kind === 'srcObj') multiPickerSelected.value = [...(draftExtraFilters.value.srcObjects ?? [])];
  else if (kind === 'dstObj') multiPickerSelected.value = [...(draftExtraFilters.value.dstObjects ?? [])];
  else if (kind === 'svcObj') multiPickerSelected.value = [...(draftExtraFilters.value.serviceObjects ?? [])];
  else multiPickerSelected.value = [];
  multiPickerVisible.value = true;
}

function confirmMultiPicker() {
  const sel = [...multiPickerSelected.value];
  if (multiPickerKind.value === 'srcZone') draftExtraFilters.value.srcZones = sel;
  else if (multiPickerKind.value === 'dstZone') draftExtraFilters.value.dstZones = sel;
  else if (multiPickerKind.value === 'srcObj') draftExtraFilters.value.srcObjects = sel;
  else if (multiPickerKind.value === 'dstObj') draftExtraFilters.value.dstObjects = sel;
  else if (multiPickerKind.value === 'svcObj') draftExtraFilters.value.serviceObjects = sel;
  multiPickerVisible.value = false;
}

function displayMultiText(arr: string[] | undefined) {
  return (arr?.length ? arr.join('，') : '') || '点击选择…';
}

/** 从收藏回显高级表达式时，在尚未重建 token 前用于检索 */
const appliedAdvancedQueryRef = ref<string | null>(null);
const tagFilters = ref<TagFilterItem[]>([]);

/** 高级检索可匹配字段（列表全字段 + 命中字段，含类型信息） */
const ADVANCED_FIELDS: AdvancedField[] = [
  { key: 'policyName', label: '策略名称', valueType: 'text' },
  { key: 'policyId', label: '策略ID', valueType: 'text' },
  { key: 'device', label: '设备', valueType: 'text' },
  { key: 'scoreLevel', label: '评分等级', valueType: 'text' },
  { key: 'srcZone', label: '源区域', valueType: 'text' },
  { key: 'srcIp', label: '源IP', valueType: 'ip' },
  { key: 'srcObject', label: '源对象', valueType: 'text' },
  { key: 'snatToIp', label: 'SNAT IP（转换后源IP）', valueType: 'ip' },
  { key: 'dstZone', label: '目的区域', valueType: 'text' },
  { key: 'dstIp', label: '目的IP', valueType: 'ip' },
  { key: 'dstObject', label: '目的对象', valueType: 'text' },
  { key: 'app', label: '应用', valueType: 'text' },
  { key: 'domain', label: '域名', valueType: 'text' },
  { key: 'dnatToIp', label: 'DNAT IP（转换后目的IP）', valueType: 'ip' },
  { key: 'serviceObject', label: '服务对象', valueType: 'text' },
  { key: 'port', label: '端口', valueType: 'port' },
  { key: 'protocol', label: '协议', valueType: 'protocol' },
  { key: 'action', label: '动作', valueType: 'action' },
  { key: 'timeObject', label: '时间对象', valueType: 'text' },
  { key: 'status', label: '策略状态', valueType: 'text' },
  { key: 'priority', label: '优先级', valueType: 'number' },
  { key: 'logEnabled', label: '启用日志', valueType: 'text' },
  { key: 'optimizeType', label: '优化类型', valueType: 'text' },
  { key: 'remark', label: '策略备注', valueType: 'text' },
  { key: 'policyGroup', label: '策略组', valueType: 'text' },
  { key: 'businessTag', label: '业务标签', valueType: 'text' },
  { key: 'ticket', label: '工单信息', valueType: 'text' },
  { key: 'lines', label: '专线', valueType: 'text' },
  { key: 'assetName', label: '资产名称', valueType: 'text' },
  { key: 'hitPolicyRate', label: '策略命中率', valueType: 'number' },
  { key: 'hitCount', label: '策略命中次数', valueType: 'number' },
];

// -------- 高级检索：命令式编辑器（/ 命令面板 + 状态机）--------
type AdvPhase = 'field' | 'command' | 'operator' | 'value' | 'connector';
type AdvToken =
  | { id: string; type: 'paren'; value: '(' | ')' }
  | { id: string; type: 'connector'; value: 'and' | 'or' }
  | { id: string; type: 'condition'; field: AdvancedField; operator: string; values: string[] };

const advTokens = ref<AdvToken[]>([]);
const advPhase = ref<AdvPhase>('field');
const advInput = ref('');
const advInputRef = ref<HTMLInputElement | null>(null);
const advMenuOpen = ref(false);
const advMenuIndex = ref(0);
const advFieldSuggestions = ref<AdvancedField[]>([]);
/** 从 / 命令选择「字段」后：字段面板为顶部搜索 + 全量/过滤列表 */
const advFieldFromCommand = ref(false);
const advFieldPanelSearchKeyword = ref('');
const advFieldSearchInputRef = ref<{ focus: () => void } | null>(null);

const advDisplayedFieldList = computed(() => {
  const kw = advFieldPanelSearchKeyword.value.trim().toLowerCase();
  if (!kw) return ADVANCED_FIELDS;
  return ADVANCED_FIELDS.filter((f) => f.label.toLowerCase().includes(kw));
});

watch(advFieldPanelSearchKeyword, () => {
  advMenuIndex.value = 0;
});

const advCurrentField = ref<AdvancedField | null>(null);
const advCurrentOperator = ref<string>('');
const advCurrentValues = ref<string[]>([]);

const advCommands = [
  { key: 'field', label: '字段（字段）' },
  { key: 'operator', label: '操作符（=/!=/in/nin/>=/<=）' },
  { key: 'value', label: '值（值）' },
  { key: 'connector', label: '连接词（end/and/or）' },
  { key: 'parenL', label: '子表达（（' },
  { key: 'parenR', label: '子表达 ）（' },
] as const;

type AdvCommandKey = (typeof advCommands)[number]['key'];

const availableOperators = computed(() => {
  const f = advCurrentField.value;
  if (!f) return ['=', '!=', 'in', 'nin', '>=', '<='];
  const t = f.valueType;
  if (t === 'protocol' || t === 'action') return ['=', '!=', 'in', 'nin'];
  if (t === 'ip') return ['=', '!=', 'in', 'nin'];
  if (t === 'port' || t === 'number') return ['=', '!=', '>=', '<=', 'in', 'nin'];
  return ['=', '!=', 'in', 'nin'];
});

const advValueOptions = computed(() => {
  const f = advCurrentField.value;
  if (!f) return [] as string[];
  if (f.valueType === 'protocol') return ['TCP', 'UDP', 'ICMP'];
  if (f.valueType === 'action') return ['允许', '拒绝'];
  return [] as string[];
});

const advancedExpressionText = computed(() => {
  const parts: string[] = [];
  for (const t of advTokens.value) {
    if (t.type === 'paren') parts.push(t.value);
    if (t.type === 'connector') parts.push(t.value);
    if (t.type === 'condition') parts.push(`${t.field.label}${t.operator}${t.values.join(',')}`);
  }
  return parts.join(' ');
});

/** 结构化表达式（序列化为 JSON 传输给检索执行层，字段级过滤） */
const advancedExprJson = computed(() =>
  JSON.stringify(
    advTokens.value.map((t) =>
      t.type === 'condition'
        ? { type: 'condition', field: t.field.key, operator: t.operator, values: t.values }
        : { type: t.type, value: t.value },
    ),
  ),
);

watch(advancedExpressionText, (text) => {
  if (searchMode.value === 'advanced') searchInput.value = text;
});

watch(
  advTokens,
  () => {
    if (appliedAdvancedQueryRef.value && advTokens.value.length > 0) {
      appliedAdvancedQueryRef.value = null;
    }
  },
  { deep: true }
);

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const highlightQuerySource = computed(() => {
  if (searchMode.value === 'normal') return buildNormalQueryFingerprint();
  return (appliedAdvancedQueryRef.value ?? advancedExpressionText.value ?? '').trim();
});

function buildHighlightHtml(text: string, query: string): string {
  const raw = String(text ?? '');
  const q = query.trim();
  if (!q) return escapeHtml(raw);
  const tokens = tokenizeQuery(q);
  if (!tokens.length) return escapeHtml(raw);
  const pattern = tokens
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean)
    .join('|');
  if (!pattern) return escapeHtml(raw);
  const parts = raw.split(new RegExp(`(${pattern})`, 'gi'));
  return parts
    .map((part) => {
      if (part === '') return '';
      const test = new RegExp(`^(${pattern})$`, 'i');
      if (test.test(part)) {
        return `<mark class="search-hit">${escapeHtml(part)}</mark>`;
      }
      return escapeHtml(part);
    })
    .join('');
}

function highlightSearchHtml(text: string | number | undefined | null): string {
  return buildHighlightHtml(String(text ?? ''), highlightQuerySource.value);
}

/** 格式化命中次数显示：≤999 直接显示，>999→*.*K，>9999→*.*w，>99999→10w+ */
function formatHitCount(count: number | undefined | null): string {
  if (count == null) return '';
  if (count > 99999) return '10w+';
  if (count > 9999) return (count / 10000).toFixed(1) + 'w';
  if (count > 999) return (count / 1000).toFixed(1) + 'K';
  return String(count);
}

/** 格式化命中时间：月日时分（06-01 22:00） */
function formatHitTime(time: string | undefined | null): string {
  if (!time) return '-';
  const t = time.replace('T', ' ');
  const m = t.match(/^\d{4}-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]} ${m[3]}:${m[4]}`;
  return t.slice(0, 10);
}

/** 根据命中设置阈值返回 ElTag 类型 */
function getHitRateTagType(rate: number | undefined | null): 'danger' | 'warning' | 'success' {
  if (rate == null) return 'warning';
  const [low, high] = hitRateRange.value;
  if (rate < low) return 'danger';
  if (rate > high) return 'success';
  return 'warning';
}

/** 根据命中设置阈值返回命中率颜色 CSS 类名（用于列表行内命中率文字着色） */
function getHitRateClass(rate: number | undefined | null): string {
  if (rate == null) return '';
  const [low, high] = hitRateRange.value;
  if (rate < low) return 'hit-rate--danger';
  if (rate > high) return 'hit-rate--success';
  return 'hit-rate--warning';
}

/** v4.0 已移除 getItemHitTagType/getItemHitLabel — 命中状态不再作为独立列展示，改为在六列表格中通过未命中/命中列分别展示 */

function advOpenMenu() {
  advMenuOpen.value = true;
  advMenuIndex.value = 0;
}
function advCloseMenu() {
  advMenuOpen.value = false;
  advMenuIndex.value = 0;
}

function advSearchFields(q: string) {
  const kw = q.trim().toLowerCase();
  if (!kw) {
    advFieldSuggestions.value = [];
    return;
  }
  advFieldSuggestions.value = ADVANCED_FIELDS.filter((f) => f.label.toLowerCase().includes(kw));
}

function advOpenFieldPanelFromCommand() {
  advFieldFromCommand.value = true;
  advFieldPanelSearchKeyword.value = '';
  advMenuIndex.value = 0;
  advOpenMenu();
  nextTick(() => {
    advFieldSearchInputRef.value?.focus?.();
  });
}

function advFocusInput() {
  setTimeout(() => advInputRef.value?.focus(), 0);
}

function advStartFieldEdit() {
  advCurrentField.value = null;
  advCurrentOperator.value = '';
  advCurrentValues.value = [];
  advPhase.value = 'field';
  advInput.value = '';
  advOpenFieldPanelFromCommand();
}

function advStartOperatorEdit() {
  if (!advCurrentField.value) {
    ElMessage.warning('请先选择字段');
    return;
  }
  advPhase.value = 'operator';
  advMenuIndex.value = 0;
  advOpenMenu();
  advFocusInput();
}

function advSelectField(f: AdvancedField) {
  advFieldFromCommand.value = false;
  advFieldPanelSearchKeyword.value = '';
  advCurrentField.value = f;
  advPhase.value = 'operator';
  advInput.value = '';
  advCloseMenu();
  advOpenMenu();
  advFocusInput();
}

function advSelectOperator(op: string) {
  advCurrentOperator.value = op;
  advPhase.value = 'value';
  advInput.value = '';
  advCurrentValues.value = [];
  advCloseMenu();
  // 枚举值直接弹出选项，平铺换行
  if (advValueOptions.value.length) {
    advOpenMenu();
    nextTick(() => advFocusInput());
  } else {
    advFocusInput();
  }
}

/** 枚举值选中：单选，多选用逗号输入 */
function advSelectEnumValue(v: string) {
  if (!v) return;
  advCurrentValues.value = [v];
}

function advSelectCommand(key: AdvCommandKey) {
  // 约束：必须选中字段后才能启用「值」「操作符」
  if ((key === 'value' || key === 'operator') && !advCurrentField.value) {
    ElMessage.warning('请先选择字段');
    return;
  }
  advCloseMenu();
  advInput.value = '';
  if (key === 'field') {
    advPhase.value = 'field';
    advOpenFieldPanelFromCommand();
    return;
  }
  if (key === 'operator') {
    advPhase.value = 'operator';
    advOpenMenu();
    return;
  }
  if (key === 'value') {
    advPhase.value = 'value';
    if (advValueOptions.value.length) {
      advOpenMenu();
      nextTick(() => advFocusInput());
    }
    return;
  }
  if (key === 'connector') {
    advPhase.value = 'connector';
    advOpenMenu();
    return;
  }
  if (key === 'parenL') {
    advInsertParen('(');
    // 选中左括号后：进入字段命令
    advPhase.value = 'field';
    advFocusInput();
    return;
  }
  if (key === 'parenR') {
    advInsertParen(')');
    // 选中右括号后：默认进入连接词命令
    advPhase.value = 'connector';
    advOpenMenu();
    advFocusInput();
  }
}

function advConfirmValue(): boolean {
  const f = advCurrentField.value;
  if (!f) {
    ElMessage.warning('请先选择字段');
    return false;
  }
  if (!advCurrentOperator.value) {
    ElMessage.warning('请先选择操作符');
    return false;
  }
  if (advValueOptions.value.length) {
    if (!advCurrentValues.value.length) {
      ElMessage.warning('请先选择值');
      return false;
    }
    return true;
  }
  const raw = advInput.value.trim();
  if (!raw) {
    ElMessage.warning('请先输入值');
    return false;
  }
  const values = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (!values.length) {
    ElMessage.warning('请先输入值');
    return false;
  }
  // 格式校验（保持原有提示）
  if (f.valueType === 'ip' && values.some((v) => !validateIp(v))) {
    ElMessage.warning('仅支持IP格式');
    return false;
  }
  if (f.valueType === 'port' && values.some((v) => !validatePort(v))) {
    ElMessage.warning('仅支持端口格式');
    return false;
  }
  if (f.valueType === 'number' && values.some((v) => !/^\d+$/.test(v))) {
    ElMessage.warning('仅支持数字格式');
    return false;
  }
  if (f.valueType === 'protocol' && values.some((v) => !validateProtocol(v))) {
    ElMessage.warning('仅支持tcp,udp,icmp格式');
    return false;
  }
  advCurrentValues.value = values;
  return true;
}

function advFinalizeCondition() {
  const f = advCurrentField.value!;
  const token: AdvToken = {
    id: `t-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type: 'condition',
    field: f,
    operator: advCurrentOperator.value,
    values: [...advCurrentValues.value],
  };
  advTokens.value = [...advTokens.value, token];
  advCurrentField.value = null;
  advCurrentOperator.value = '';
  advCurrentValues.value = [];
  advInput.value = '';
  advPhase.value = 'field';
  advCloseMenu();
}

function advSelectConnector(conn: 'end' | 'and' | 'or') {
  // 约束：连接词可跟在「值」后（有字段）或「固化条件」后（最后 token 为 condition 或 )）
  const lastToken = advTokens.value[advTokens.value.length - 1];
  const lastCanFollowConnector =
    lastToken?.type === 'condition' ||
    (lastToken?.type === 'paren' && (lastToken as { value?: string }).value === ')');
  const canSelectConnector =
    advCurrentField.value ||
    advPhase.value === 'value' ||
    (advPhase.value === 'connector' && lastCanFollowConnector);
  if (!canSelectConnector) {
    ElMessage.warning('请先选择字段');
    return;
  }
  // 若当前处于 value 阶段，先确认值
  if (advPhase.value === 'value') {
    if (!advConfirmValue()) return;
  }
  // 若有未固化的完整条件（字段+操作符+值），必须先固化
  const hasCompleteCondition =
    advCurrentField.value &&
    advCurrentOperator.value &&
    (advCurrentValues.value.length > 0 || advInput.value.trim());
  if (hasCompleteCondition) {
    // 值仅在 advInput 中时，需先同步到 advCurrentValues
    if (advCurrentValues.value.length === 0 && advInput.value.trim()) {
      if (!advConfirmValue()) return;
    }
    advFinalizeCondition();
  }
  if (conn === 'end') {
    advPhase.value = 'field';
    advCloseMenu();
    return;
  }
  advTokens.value = [
    ...advTokens.value,
    { id: `t-${Date.now()}-${Math.random().toString(36).slice(2)}`, type: 'connector', value: conn },
  ];
  advPhase.value = 'field';
  advCloseMenu();
}

function advInsertParen(p: '(' | ')') {
  advTokens.value = [
    ...advTokens.value,
    { id: `t-${Date.now()}-${Math.random().toString(36).slice(2)}`, type: 'paren', value: p },
  ];
  advInput.value = '';
  advCloseMenu();
  if (p === ')') {
    advPhase.value = 'connector';
    advOpenMenu();
  } else {
    advPhase.value = 'field';
  }
}

function advRemoveToken(id: string) {
  advTokens.value = advTokens.value.filter((t) => t.id !== id);
}

const advPlaceholder = computed(() => {
  if (advPhase.value === 'field') return '输入/选择输入命令格式，逗号多值，“-”范围，“（）”子表达';
  if (advPhase.value === 'operator') return '选择操作符';
  if (advPhase.value === 'value') return advValueOptions.value.length ? '选择值' : '输入值（逗号多值、-范围）';
  return '';
});

function advHandleInput() {
  if (advPhase.value === 'field') {
    if (advInput.value.startsWith('/')) {
      advPhase.value = 'command';
      advFieldFromCommand.value = false;
      advOpenMenu();
      return;
    }
    if (advFieldFromCommand.value) {
      if (advInput.value.trim()) {
        advFieldFromCommand.value = false;
        advSearchFields(advInput.value);
        advMenuOpen.value = true;
        advMenuIndex.value = 0;
      }
      return;
    }
    advSearchFields(advInput.value);
    if (advFieldSuggestions.value.length) {
      advMenuOpen.value = true;
      advMenuIndex.value = 0;
    } else {
      advCloseMenu();
    }
  }
}

function advFieldSearchKeydown(e: Event | KeyboardEvent) {
  if (!(e instanceof KeyboardEvent)) return;
  const list = advDisplayedFieldList.value;
  const len = list.length;
  if (e.key === 'ArrowDown' && len) {
    e.preventDefault();
    advMenuIndex.value = (advMenuIndex.value + 1) % len;
  } else if (e.key === 'ArrowUp' && len) {
    e.preventDefault();
    advMenuIndex.value = (advMenuIndex.value - 1 + len) % len;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const f = list[advMenuIndex.value];
    if (f) advSelectField(f);
  }
}

function advHandleDelete() {
  // 删除逻辑：从当前构建态或已固化 token 中移除最后一项
  if (advInput.value.trim()) {
    advInput.value = '';
    advCurrentValues.value = [];
    advCloseMenu();
    return;
  }
  if (advCurrentValues.value.length > 0) {
    advCurrentValues.value = [];
    advCloseMenu();
    return;
  }
  if (advCurrentOperator.value) {
    advCurrentOperator.value = '';
    advPhase.value = 'field';
    advCloseMenu();
    return;
  }
  if (advCurrentField.value) {
    advCurrentField.value = null;
    advCurrentOperator.value = '';
    advCurrentValues.value = [];
    advPhase.value = 'field';
    advCloseMenu();
    return;
  }
  if (advTokens.value.length > 0) {
    advTokens.value = advTokens.value.slice(0, -1);
    advCloseMenu();
  }
}

function advHandleKeydown(e: KeyboardEvent) {
  // Delete/Backspace：删除最后输入或最后 token
  if (e.key === 'Delete' || e.key === 'Backspace') {
    advHandleDelete();
    e.preventDefault();
    return;
  }

  // 空输入按 Enter：提示
  if (e.key === 'Enter' && !advMenuOpen.value && !advancedExpressionText.value && !advInput.value.trim() && advPhase.value === 'field') {
    ElMessage.warning('请输入查询条件！');
    e.preventDefault();
    return;
  }

  // 触发快捷：= 进入操作符
  if (e.key === '=' && advPhase.value === 'field' && advCurrentField.value) {
    advPhase.value = 'operator';
    advOpenMenu();
    e.preventDefault();
    return;
  }

  // 括号快捷（仅在非空表达式/或通过命令时生效；空输入按规则仍走字段模糊匹配）
  if ((e.key === '(' || e.key === ')') && advPhase.value !== 'field') {
    advInsertParen(e.key as '(' | ')');
    e.preventDefault();
    return;
  }

  // 方向键选择
  if (advMenuOpen.value && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const max =
      advPhase.value === 'command'
        ? advCommands.length
        : advPhase.value === 'operator'
          ? availableOperators.value.length
          : advPhase.value === 'connector'
            ? 3
            : advPhase.value === 'value' && advValueOptions.value.length
              ? advValueOptions.value.length
              : advPhase.value === 'field' && advFieldFromCommand.value
                ? advDisplayedFieldList.value.length
                : advFieldSuggestions.value.length;
    if (max > 0) {
      if (e.key === 'ArrowDown') advMenuIndex.value = (advMenuIndex.value + 1) % max;
      else advMenuIndex.value = (advMenuIndex.value - 1 + max) % max;
      e.preventDefault();
    }
    return;
  }

  // Enter 选择
  if (e.key === 'Enter') {
    e.preventDefault();
    if (advMenuOpen.value) {
      if (advPhase.value === 'command') {
        const cmd = advCommands[advMenuIndex.value];
        if (!cmd) return;
        advSelectCommand(cmd.key);
        return;
      }
      if (advPhase.value === 'field') {
        const f = advFieldFromCommand.value
          ? advDisplayedFieldList.value[advMenuIndex.value]
          : advFieldSuggestions.value[advMenuIndex.value];
        if (f) advSelectField(f);
        return;
      }
      if (advPhase.value === 'operator') {
        const op = availableOperators.value[advMenuIndex.value];
        if (op) advSelectOperator(op);
        return;
      }
      if (advPhase.value === 'value' && advValueOptions.value.length) {
        const v = advValueOptions.value[advMenuIndex.value];
        if (v) advSelectEnumValue(v);
        return;
      }
      if (advPhase.value === 'connector') {
        const opts: Array<'end' | 'and' | 'or'> = ['end', 'and', 'or'];
        const c = opts[advMenuIndex.value];
        if (c) advSelectConnector(c);
        return;
      }
    } else {
      // 未打开菜单时 Enter 的默认行为
      if (advPhase.value === 'value') {
        if (!advConfirmValue()) return;
        advPhase.value = 'connector';
        advOpenMenu();
        return;
      }
      if (advPhase.value === 'field') {
        // 条件完整且连接词已选 end -> 再次 Enter 触发检索
        if (advancedExpressionText.value) {
          doSearch();
        }
      }
    }
  }
}

const resetAdvancedBuilder = () => {
  advTokens.value = [];
  advPhase.value = 'field';
  advInput.value = '';
  advMenuOpen.value = false;
  advMenuIndex.value = 0;
  advFieldSuggestions.value = [];
  advFieldFromCommand.value = false;
  advFieldPanelSearchKeyword.value = '';
  advCurrentField.value = null;
  advCurrentOperator.value = '';
  advCurrentValues.value = [];
};

/** 从收藏的 advancedExprJson 重建 token 流 */
function rebuildAdvTokensFromJson(json: string) {
  resetAdvancedBuilder();
  try {
    const nodes = JSON.parse(json) as AdvancedExprNode[];
    if (!Array.isArray(nodes)) return;
    advTokens.value = nodes.map((n): AdvToken => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      if (n.type === 'condition') {
        const field = ADVANCED_FIELDS.find((f) => f.key === n.field);
        return {
          id,
          type: 'condition',
          field: field ?? ({ key: n.field, label: n.field, valueType: 'text' } as AdvancedField),
          operator: n.operator,
          values: [...(n.values ?? [])],
        };
      }
      if (n.type === 'paren') return { id, type: 'paren', value: n.value } as AdvToken;
      return { id, type: 'connector', value: n.value } as AdvToken;
    });
  } catch {
    advTokens.value = [];
  }
}

function validateIp(v: string): boolean {
  const value = v.trim();
  if (!value) return false;
  // 单 IP
  const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  // 掩码
  const cidr = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;
  // 区间：a-b
  const range = /^(.+)-(.+)$/;
  if (ipv4.test(value)) {
    return value.split('.').every((n) => {
      const num = parseInt(n, 10);
      return num >= 0 && num <= 255;
    });
  }
  if (cidr.test(value)) {
    const segs = value.split('/');
    const ipPart = segs[0];
    const maskPart = segs[1];
    if (!ipPart || maskPart === undefined) return false;
    const mask = parseInt(maskPart, 10);
    if (mask < 0 || mask > 32) return false;
    return ipPart.split('.').every((n) => {
      const num = parseInt(n, 10);
      return num >= 0 && num <= 255;
    });
  }
  const rangeMatch = value.match(range);
  if (rangeMatch) {
    const left = rangeMatch[1]?.trim() ?? '';
    const right = rangeMatch[2]?.trim() ?? '';
    if (!left || !right) return false;
    return validateIp(left) && validateIp(right);
  }
  return false;
}
function validatePort(v: string): boolean {
  const value = v.trim();
  if (!value) return false;
  // 单端口
  if (/^\d+$/.test(value)) {
    const n = parseInt(value, 10);
    return !Number.isNaN(n) && n >= 1 && n <= 65535;
  }
  // 区间
  const m = value.match(/^(\d+)-(\d+)$/);
  if (m) {
    const start = parseInt(m[1] ?? '0', 10);
    const end = parseInt(m[2] ?? '0', 10);
    if ([start, end].some((n) => Number.isNaN(n))) return false;
    if (start < 1 || end > 65535) return false;
    return start <= end;
  }
  return false;
}
function validateProtocol(v: string): boolean {
  return /^(tcp|udp|icmp)$/i.test(v.trim());
}

function validateAdvancedInput(): string | null {
  // 未完成条件阻断
  if (advCurrentField.value || advCurrentOperator.value || advInput.value.trim() || advCurrentValues.value.length) {
    return '请先完成当前条件';
  }
  return null;
}

function normalizeMatchModeLocal(m: string | undefined): SearchParams['matchMode'] {
  if (m === 'all') return 'partial';
  if (m === 'include') return 'fullInclude';
  if (m === 'fullInclude' || m === 'exclude' || m === 'equal' || m === 'partial') return m;
  return 'partial';
}

const searchParams = computed<SearchParams>(() => {
  const base: SearchParams = {
    anyMode: anyMode.value,
    matchMode: matchMode.value,
    deviceIds: selectedDeviceIds.value.length > 0 ? selectedDeviceIds.value : [],
    tagFilters: tagFilters.value,
    searchMode: searchMode.value,
  };
  if (searchMode.value === 'advanced') {
    const q = appliedAdvancedQueryRef.value ?? advancedExpressionText.value;
    return {
      ...base,
      queryText: q?.trim() || undefined,
      advancedExprJson: appliedAdvancedQueryRef.value ? undefined : advancedExprJson.value,
    };
  }
  return {
    ...base,
    normalSearchText: normalSearchText.value,
    normalQueryText: buildNormalQueryFingerprint() || undefined,
    extraFilters: extraFiltersHasAny(appliedExtraFilters.value)
      ? { ...appliedExtraFilters.value }
      : undefined,
  };
});

function getSearchInputFromParams(p: Partial<SearchParams>): string {
  if (p?.searchMode === 'advanced' && p?.queryText) return p.queryText;
  if (p?.normalQueryText) return p.normalQueryText;
  if (p?.normalSearchText) return p.normalSearchText;
  const arr = [p?.policyNameOrId, p?.action, p?.srcIp, p?.dstIp, p?.port].filter(Boolean);
  return arr.join(' ');
}

/** 列表上方：对当前结果二次过滤 */
const listKeywordFilter = ref('');

const doSearch = (opts?: { skipEmptyCheck?: boolean }) => {
  if (searchMode.value === 'advanced') {
    const err = validateAdvancedInput();
    if (err) {
      ElMessage.warning(err);
      return;
    }
  } else if (!opts?.skipEmptyCheck && !normalHasAnyInput.value) {
    ElMessage.warning('请输入检索条件');
    return;
  }

  // IP校验已迁移至筛选浮窗中处理
  loading.value = true;
  currentPage.value = 1;
  setTimeout(() => {
    const res = searchHitAnalysisPolicies(searchParams.value);
    tableData.value = res.items;
    total.value = res.total;
    tagStats.value = res.tagStats;
    // 预计算所有行的命中率，确保列表与弹窗显示一致
    hitAnalysisCache.clear();
    for (const row of tableData.value) {
      if (!row.id) continue;
      const hitData = generateHitAnalysisData(row);
      hitAnalysisCache.set(row.id, hitData);
      const rates = calculateHitRates(row, hitData);
      row.hitPolicyRate = rates.overallRate;
      row.hitSrcRate = rates.src.rate ?? undefined;
      row.hitDstRate = rates.dst.rate ?? undefined;
      row.hitSvcRate = rates.port.rate ?? undefined;
      row.hitCount = rates.totalHitCount;
    }
    loading.value = false;
  }, 300);
};

// reset 时不触发 watch 自动检索与“未完成条件”提示
const suppressAutoSearch = ref(false);

const resetSearch = () => {
  suppressAutoSearch.value = true;
  searchInput.value = '';
  normalSearchText.value = '';
  suggestReset();
  normalCompareOp.value = '=';
  anyMode.value = 'exclude';
  matchMode.value = 'partial';
  appliedExtraFilters.value = emptyExtraFilters();
  listKeywordFilter.value = '';
  tagFilters.value = [];
  appliedAdvancedQueryRef.value = null;
  resetAdvancedBuilder();
  setTimeout(() => {
    suppressAutoSearch.value = false;
    doSearch({ skipEmptyCheck: true });
  }, 0);
};

const toggleToAdvancedMode = () => {
  searchMode.value = 'advanced';
  appliedAdvancedQueryRef.value = null;
  searchInput.value = advancedExpressionText.value || '';
};
const toggleToNormalMode = () => {
  searchMode.value = 'normal';
  appliedAdvancedQueryRef.value = null;
};

function switchSearchMode(mode: 'normal' | 'advanced') {
  if (mode === 'advanced') toggleToAdvancedMode();
  else toggleToNormalMode();
}

/** 供模板中模式切换按钮使用，避免 v-if 分支内对 searchMode 类型收窄导致误判 */
function toggleSearchModeIcon() {
  switchSearchMode(searchMode.value === 'normal' ? 'advanced' : 'normal');
}

// 常用检索
const commonSearches = ref<CommonSearchItem[]>([]);
const loadCommonSearches = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    commonSearches.value = raw ? JSON.parse(raw) : [];
  } catch {
    commonSearches.value = [];
  }
};
const saveAsCommon = () => {
  if (searchMode.value === 'advanced') {
    if (!advancedExpressionText.value?.trim()) {
      ElMessage.warning('请输入检索条件后再收藏');
      return;
    }
  } else if (!normalHasAnyInput.value) {
    ElMessage.warning('请输入检索条件后再收藏');
    return;
  }
  const list = [...commonSearches.value];
  const item: CommonSearchItem = {
    id: Date.now().toString(),
    label:
      searchMode.value === 'advanced'
        ? advancedExpressionText.value?.slice(0, 20) || '未命名条件'
        : buildNormalQueryFingerprint().slice(0, 20) || '未命名条件',
    params: { ...searchParams.value },
    createdAt: Date.now(),
  };
  list.unshift(item);
  if (list.length > MAX_COMMON) list.length = MAX_COMMON;
  commonSearches.value = list;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  ElMessage.success('已收藏，常用检索已同步');
};
const removeCommon = (id: string) => {
  commonSearches.value = commonSearches.value.filter((c) => c.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(commonSearches.value));
};
const applyCommon = (item: CommonSearchItem) => {
  const p = item.params;
  if (p.searchMode === 'advanced' && p.queryText) {
    if (p.advancedExprJson) {
      appliedAdvancedQueryRef.value = null;
      rebuildAdvTokensFromJson(p.advancedExprJson as string);
    } else {
      appliedAdvancedQueryRef.value = p.queryText as string;
      resetAdvancedBuilder();
    }
  } else {
    appliedAdvancedQueryRef.value = null;
  }
  if (p.searchMode) {
    searchMode.value = p.searchMode;
  } else if (p.queryText && !p.normalQueryText) {
    searchMode.value = 'advanced';
  } else {
    searchMode.value = 'normal';
  }
  if (searchMode.value === 'normal') {
    normalSearchText.value = p.normalSearchText ?? p.normalQueryText ?? '';
    normalCompareOp.value = (p.normalCompareOp as NormalCompareOp) || '=';
    if (p.extraFilters && extraFiltersHasAny(p.extraFilters)) {
      appliedExtraFilters.value = {
        ...emptyExtraFilters(),
        ...JSON.parse(JSON.stringify(p.extraFilters)),
        srcZones: [...(p.extraFilters.srcZones ?? [])],
        dstZones: [...(p.extraFilters.dstZones ?? [])],
        srcObjects: [...(p.extraFilters.srcObjects ?? [])],
        dstObjects: [...(p.extraFilters.dstObjects ?? [])],
        serviceObjects: [...(p.extraFilters.serviceObjects ?? [])],
      };
    } else {
      appliedExtraFilters.value = emptyExtraFilters();
    }
    searchInput.value = buildNormalQueryFingerprint();
  } else {
    searchInput.value =
      p && 'queryText' in p && p.queryText ? (p.queryText as string) : getSearchInputFromParams(p ?? {}) ?? '';
  }
  if (p?.anyMode !== undefined) anyMode.value = p.anyMode;
  if (p?.matchMode) matchMode.value = normalizeMatchModeLocal(p.matchMode as string);
  if (p?.tagFilters) tagFilters.value = p.tagFilters ?? [];
  doSearch({ skipEmptyCheck: true });
};

// ---------- 筛选类别（浮窗选样式） ----------
interface FilterCategoryOption {
  key: string;
  label: string;
}

interface FilterCategory {
  key: string;
  label: string;
  options: FilterCategoryOption[];
}

const filterCategories: FilterCategory[] = [
  {
    key: 'matchMode',
    label: '匹配模式',
    options: [
      { key: 'fullInclude', label: '全包含' },
      { key: 'exclude', label: '全部排除' },
      { key: 'equal', label: '精准匹配' },
      { key: 'partial', label: '部分匹配' },
    ],
  },
  {
    key: 'anyMode',
    label: 'any处理',
    options: [
      { key: 'include', label: '含any' },
      { key: 'exclude', label: '不含any' },
    ],
  },
  {
    key: 'ipCompare',
    label: 'IP比较',
    options: [
      { key: '=', label: 'IP=' },
      { key: '>=', label: 'IP≥' },
      { key: '<=', label: 'IP≤' },
      { key: '>', label: 'IP>' },
      { key: '<', label: 'IP<' },
    ],
  },
  {
    key: 'searchField',
    label: '检索条件',
    options: [
      { key: 'ip', label: 'IP' },
      { key: 'srcIp', label: '源IP' },
      { key: 'dstIp', label: '目的IP' },
      { key: 'port', label: '目的端口' },
      { key: 'action', label: '动作' },
      { key: 'name', label: '名称' },
      { key: 'keyword', label: '关键字' },
    ],
  },
  {
    key: 'scoreLevel',
    label: '评分',
    options: [
      { key: 'veryBad', label: '高风险' },
      { key: 'bad', label: '中风险' },
      { key: 'normal', label: '低风险' },
      { key: 'excellent', label: '无风险' },
    ],
  },
];

/** 高级检索时隐藏部分筛选大类 */
const visibleFilterCategories = computed(() => {
  if (searchMode.value === 'advanced') {
    return filterCategories.filter(
      (cat) => cat.key !== 'matchMode' && cat.key !== 'ipCompare' && cat.key !== 'searchField'
    );
  }
  return filterCategories;
});

/** 各筛选类别的选中项（每个类别内多选）- 已提交状态 */
const filterSelections = ref<Record<string, string[]>>({
  matchMode: [],
  anyMode: [],
  ipCompare: [],
  searchField: [],
  scoreLevel: [],
});

/** 浮窗内草稿状态 */
const draftFilterSelections = ref<Record<string, string[]>>({
  matchMode: [],
  anyMode: [],
  ipCompare: [],
  searchField: [],
  scoreLevel: [],
});
const draftTagFilters = ref<TagFilterItem[]>([]);

/** 浮窗可见性控制 */
/** 打开浮窗时初始化草稿 */
function openFilterPopover(_categoryKey: string) {
  draftFilterSelections.value = {
    matchMode: [...(filterSelections.value.matchMode ?? [])],
    anyMode: [...(filterSelections.value.anyMode ?? [])],
    ipCompare: [...(filterSelections.value.ipCompare ?? [])],
    searchField: [...(filterSelections.value.searchField ?? [])],
    scoreLevel: [...(filterSelections.value.scoreLevel ?? [])],
  };
}
function openStatPopover() {
  draftTagFilters.value = tagFilters.value.map((f) => ({ ...f }));
}

/** 浮窗内切换筛选子项（仅修改草稿） */
function draftToggleFilterOption(categoryKey: string, optionKey: string) {
  const selections = draftFilterSelections.value[categoryKey];
  if (!selections) return;
  const idx = selections.indexOf(optionKey);
  if (idx >= 0) {
    selections.splice(idx, 1);
  } else {
    selections.length = 0;
    selections.push(optionKey);
  }
}
function draftToggleTagFilter(category: TagFilterItem['category'], key: string, label: string) {
  const idx = draftTagFilters.value.findIndex((f) => f.category === category && f.key === key);
  if (idx >= 0) {
    draftTagFilters.value.splice(idx, 1);
  } else {
    draftTagFilters.value.push({ category, key, label });
  }
}

/** 判断草稿中是否已选 */
function isDraftFilterSelected(categoryKey: string, optionKey: string): boolean {
  return (draftFilterSelections.value[categoryKey] ?? []).includes(optionKey);
}
function isDraftTagSelected(category: string, key: string): boolean {
  return draftTagFilters.value.some((f) => f.category === category && f.key === key);
}

/** 确定：提交草稿到正式状态，关闭浮窗 */
function confirmFilterPopover(_categoryKey: string) {
  filterSelections.value = {
    matchMode: [...(draftFilterSelections.value.matchMode ?? [])],
    anyMode: [...(draftFilterSelections.value.anyMode ?? [])],
    ipCompare: [...(draftFilterSelections.value.ipCompare ?? [])],
    searchField: [...(draftFilterSelections.value.searchField ?? [])],
    scoreLevel: [...(draftFilterSelections.value.scoreLevel ?? [])],
  };
  closeActivePopover();
}
function confirmStatPopover() {
  tagFilters.value = draftTagFilters.value.map((f) => ({ ...f }));
  closeActivePopover();
}

/** 关闭当前打开的浮窗 */
function closeActivePopover() {
  document.body.click();
}

/** 重置浮窗内选中 */
function resetFilterPopover(categoryKey: string) {
  draftFilterSelections.value[categoryKey] = [];
}
function resetStatPopover() {
  draftTagFilters.value = [];
}

/** 获取筛选类别tab显示名称：有选中时显示选中项名称 */
function getFilterTabLabel(cat: FilterCategory): string {
  const selections = filterSelections.value[cat.key] ?? [];
  if (selections.length === 1) {
    const opt = cat.options.find((o) => o.key === selections[0]);
    return opt ? opt.label : cat.label;
  }
  return cat.label;
}

/** 清除单个筛选类别的选中项（直接提交） */
function clearSingleFilterCategory(categoryKey: string) {
  if (filterSelections.value[categoryKey]) {
    filterSelections.value[categoryKey] = [];
  }
  syncFilterToSearchParams();
  doSearch({ skipEmptyCheck: true });
}

/** 统计标签已选中的子项标签文本 */
function getStatTabSelectedLabels(tabKey: string): string {
  return tagFilters.value
    .filter((f) => f.category === tabKey)
    .map((f) => f.label)
    .join('、');
}

/** 统计标签已选中的子项数量 */
function getStatTabSelectedCount(tabKey: string): number {
  return tagFilters.value.filter((f) => f.category === tabKey).length;
}

function syncFilterToSearchParams() {
  const ms = filterSelections.value.matchMode ?? [];
  matchMode.value = ms.length === 1 ? (ms[0] as SearchParams['matchMode']) : 'partial';
  const am = filterSelections.value.anyMode ?? [];
  anyMode.value = am.length === 1 ? (am[0] as SearchParams['anyMode']) : 'exclude';
  const ic = filterSelections.value.ipCompare ?? [];
  normalCompareOp.value = ic.length === 1 ? (ic[0] as NormalCompareOp) : '=';
}

/** 判断筛选类别是否有生效选中 */
function isFilterCategoryActive(categoryKey: string): boolean {
  return (filterSelections.value[categoryKey]?.length ?? 0) > 0;
}

/** 获取筛选类别的提示文本 */
function activeFilterTooltipFor(catKey: string): string {
  const map: Record<string, string> = {
    matchMode: FILTER_MATCH_MODE_TOOLTIP,
    anyMode: FILTER_ANY_MODE_TOOLTIP,
    ipCompare: FILTER_IP_COMPARE_TOOLTIP,
    searchField: FILTER_SEARCH_FIELD_TOOLTIP,
    scoreLevel: FILTER_SCORE_LEVEL_TOOLTIP,
  };
  return map[catKey] || '';
}

/** 获取统计标签的提示文本 */
function activeStatTooltipFor(tabKey: string): string {
  const map: Record<string, string> = {
    lifecycle: LIFECYCLE_TOOLTIP,
    statusAttr: STATUS_ATTR_TOOLTIP,
    quality: QUALITY_TOOLTIP,
    risk: RISK_TOOLTIP,
    business: BUSINESS_TOOLTIP,
    policyGroup: POLICY_GROUP_TOOLTIP,
    vsys: VSYS_TOOLTIP,
  };
  return map[tabKey] || '';
}

/** 清除统计标签的所有选中 */
function clearStatTabCategory(tabKey: string) {
  tagFilters.value = tagFilters.value.filter((f) => f.category !== tabKey);
  doSearch({ skipEmptyCheck: true });
}

// ---------- 标签统计 ----------
const tagStats = ref(mockTagStats);
const statTabs = [
  { key: 'lifecycle' as const, label: '命中统计' },
  { key: 'statusAttr' as const, label: '状态/属性' },
  { key: 'quality' as const, label: '策略质量' },
  { key: 'risk' as const, label: '风险与合规' },
  { key: 'business' as const, label: '业务标签' },
  { key: 'policyGroup' as const, label: '策略组' },
  { key: 'vsys' as const, label: '虚系统' },
];
// ---------- 命中设置 ----------
const hitSettingsVisible = ref(false);
const hitSettingsTrigger = inject<Ref<number>>('hitSettingsTrigger', ref(0));
watch(hitSettingsTrigger, () => {
  hitSettingsVisible.value = true;
});
const hitRateRange = ref<[number, number]>([30, 70]);
const statPeriodDays = ref(7);
/** 更新频率：30分钟/1小时/6小时/12小时/24小时（默认每小时） */
type UpdateFrequency = '30min' | '1h' | '6h' | '12h' | '24h';
const updateFrequency = ref<UpdateFrequency>('1h');
/** 更新频率选项（命中设置弹窗） */
const updateFrequencyOptions: { value: UpdateFrequency; label: string }[] = [
  { value: '30min', label: '每30分钟' },
  { value: '1h', label: '每1小时' },
  { value: '6h', label: '每6小时' },
  { value: '12h', label: '每12小时' },
  { value: '24h', label: '每24小时' },
];
/** 更新频率 → 毫秒步长 */
const UPDATE_FREQUENCY_MS: Record<UpdateFrequency, number> = {
  '30min': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '12h': 12 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};
/** 收敛策略后缀（v2.0 写死为 -i，命中设置弹窗不再提供配置） */
const CONVERGE_SUFFIX = '-i';
/** 命中信息列表头：拼接命中统计周期（如默认 7 → 7日命中信息） */
const hitInfoColumnLabel = computed(() => `${statPeriodDays.value}日命中信息`);

// ---------- 命中数据管理 ----------
/** 目标设备集合：单选=该设备，多选=所选设备，未选=全部设备（null） */
function targetDeviceIds(): Set<string> | null {
  return selectedDeviceIds.value.length > 0 ? new Set(selectedDeviceIds.value) : null;
}

/** 清空命中数据：清空选中设备访问数据，命中信息及历史全部清空，列表显示「无命中」 */
function onClearHitData() {
  ElMessageBox.confirm(
    '清空选中设备访问数据后命中信息及命中历史都会被清空，不可恢复，确定继续？',
    '清空命中数据',
    {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
      customClass: 'warn-confirm-dialog',
      closeOnClickModal: false,
    },
  )
    .then(() => {
      const targetIds = targetDeviceIds();
      for (const row of tableData.value) {
        if (targetIds && !targetIds.has(row.deviceId)) continue;
        row.hitPolicyRate = undefined;
        row.hitCount = 0;
        row.hitSrcRate = undefined;
        row.hitDstRate = undefined;
        row.hitSvcRate = undefined;
        row.hitFirstTime = undefined;
        row.hitLastTime = '';
      }
      ElMessage.success('命中数据已清空');
    })
    .catch(() => {});
}

/** 重置命中次数：清零设备策略命中信息及历史，列表显示「无命中」 */
function onResetHitCount() {
  ElMessageBox.confirm(
    '重置后选中设备策略命中次数清零，确定重置？',
    '重置命中次数',
    {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
      customClass: 'warn-confirm-dialog',
      closeOnClickModal: false,
    },
  )
    .then(() => {
      const targetIds = targetDeviceIds();
      for (const row of tableData.value) {
        if (targetIds && !targetIds.has(row.deviceId)) continue;
        row.hitPolicyRate = undefined;
        row.hitCount = 0;
        row.hitSrcRate = undefined;
        row.hitDstRate = undefined;
        row.hitSvcRate = undefined;
        row.hitFirstTime = undefined;
        row.hitLastTime = '';
      }
      ElMessage.success('命中次数已重置');
    })
    .catch(() => {});
}

/** 更新命中率：重新计算选中设备各策略统计周期内命中率 */
function onUpdateHitRate() {
  ElMessageBox.confirm(
    '将重新计算选中设备命中率，确定继续？',
    '更新命中率',
    {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      customClass: 'warn-confirm-dialog',
      closeOnClickModal: false,
    },
  )
    .then(() => {
      const targetIds = targetDeviceIds();
      let updated = 0;
      for (const row of tableData.value) {
        if (targetIds && !targetIds.has(row.deviceId)) continue;
        const hitData = generateHitAnalysisData(row);
        hitAnalysisCache.set(row.id, hitData);
        const rates = calculateHitRates(row, hitData);
        row.hitPolicyRate = rates.overallRate;
        row.hitCount = rates.totalHitCount;
        row.hitSrcRate = rates.src.rate ?? undefined;
        row.hitDstRate = rates.dst.rate ?? undefined;
        row.hitSvcRate = rates.port.rate ?? undefined;
        updated += 1;
      }
      ElMessage.success(`命中率已重新计算（${updated} 条策略）`);
    })
    .catch(() => {});
}

// 标签过滤 - 大类开关（未勾选则整类不展示，子项勾选无效）；子项在勾选大类后生效
const tagSettingVisible = ref(false);
const lifecycleCategoryEnabled = ref(true);
const statusAttrCategoryEnabled = ref(true);
const qualityCategoryEnabled = ref(true);
const riskCategoryEnabled = ref(true);
const businessCategoryEnabled = ref(true);
const LIFECYCLE_KEYS = ['noHit7', 'noHit30', 'noHit90', 'noHit180', 'noHit', 'lowHit', 'midHit', 'highHit'];
const lifecycleVisibleKeys = ref<string[]>([...LIFECYCLE_KEYS]);
const STATUS_ATTR_KEYS = Object.keys(mockTagStats.lifecycle);
const statusAttrVisibleKeys = ref<string[]>([...STATUS_ATTR_KEYS]);
const STATUS_ATTR_LABELS: Record<string, string> = {
  disabled: '已停用',
  expired: '已过期',
  expire5d: '5天内到期',
  expire30d: '30天内到期',
  archiveMissing: '档案缺失',
  snatPolicy: 'SNAT策略',
  dnatPolicy: 'DNAT策略',
};
const qualityVisibleKeys = ref<string[]>(['redundantEffective', 'redundantIneffective', 'conflict', 'hidden', 'duplicate', 'emptyZone', 'emptyObject', 'mergeable', 'noRoute'].filter((k) => k in mockTagStats.quality));
const riskVisibleKeys = ref<string[]>(Object.keys(mockTagStats.risk ?? {}));
const businessVisibleKeys = ref<string[]>(Object.keys(mockTagStats.business).slice(0, 10));

const LIFECYCLE_LABELS: Record<string, string> = {
  noHit7: '超7天未命中',
  noHit30: '超30天未命中',
  noHit90: '超90天未命中',
  noHit180: '超180天未命中',
  noHit: '无命中',
  lowHit: '低命中',
  midHit: '中等命中',
  highHit: '高命中',
};
const QUALITY_LABELS: Record<string, string> = {
  redundantEffective: '冗余有效',
  redundantIneffective: '冗余无效',
  conflict: '冲突策略',
  hidden: '隐藏拒绝',
  duplicate: '重复',
  emptyZone: '空区域',
  emptyObject: '空对象',
  mergeable: '可合并',
  noRoute: '无路由',
};
const RISK_LABELS: Record<string, string> = {
  matrixViolation: '矩阵访问违规',
  highRiskPort: '高危端口违规',
  containsAny: '含any策略',
  broadPolicy: '宽泛策略',
  logDisabled: '日志未启用',
  remarkEmpty: '备注为空',
};
const OPTIMIZE_LABELS: Record<string, string> = {
  matrixViolation: '矩阵访问违规',
  highRiskPort: '高危端口违规',
  containsAny: '含any',
  broadPolicy: '宽泛',
  logDisabled: '日志未启用',
  remarkEmpty: '备注为空',
  redundant: '冗余',
  conflict: '冲突',
  hidden: '隐藏拒绝',
  duplicate: '重复',
  emptyZone: '空区域',
  emptyObject: '空对象',
  mergeable: '可合并',
  lowHit: '低命中',
  noRoute: '无路由',
  lowScore: '评分高风险',
  invalid: '无效',
  zombie: '僵尸',
};

const LIFECYCLE_TOOLTIP =
  '超7天未命中：最近7天无命中记录\n超30天未命中：最近30天无命中记录\n超90天未命中：最近90天无命中记录\n超180天未命中：最近180天无命中记录\n无命中：从未命中\n低命中：命中率低于低等级阈值\n中等命中：命中率在中等区间\n高命中：命中率高于高等级阈值';
const STATUS_ATTR_TOOLTIP =
  '已过期：引用时间对象已过有效期\n已停用：策略状态为已停用\n5天内到期：还有5天即将过期的策略\n30天内到期：还有30天即将过期的策略\n档案缺失：档案信息为空的策略\nSNAT策略：做了源地址转换的策略\nDNAT策略：做了目的地址转换或目的端口转换的策略';
const QUALITY_TOOLTIP =
  '冗余有效：区域和动作完全相同，且A的条件集合完全包含B，B冗余\n冗余无效：被上位策略覆盖，建议清理\n隐藏拒绝：区域相同、动作相反、且A的条件集合完全包含B，B隐藏\n冲突策略：区域相同、动作相反、条件有交集但不包含\n重复：源域、目的域、源IP、目的IP、服务、动作完全相同的策略\n空对象：策略引用的地址/服务/时间组内容为空\n空区域：源区域或目的区域为空的策略\n可合并：源/目的区域相同且源IP、目的IP、服务中仅1项不同，其它2项完全相同\n无路由：策略目的IP不在设备接口路由表的目标网络范围内';
const RISK_TOOLTIP = '矩阵访问违规：不符合合规矩阵访问规则的策略\n高危端口：含高危端口的策略\n含any：策略源/目的/服务任意包含any\n宽泛：IP数量或端口数量超过合理阈值的策略\n日志未启用：未启用日志的策略\n备注为空：无备注信息的策略';
const BUSINESS_TOOLTIP = '用户自定义标签';

// 筛选类别提示
const FILTER_MATCH_MODE_TOOLTIP =
  '全包含：结果须覆盖全部输入条件，结果范围包含检索范围\n' +
  '全部排除：结果排除所有输入条件\n' +
  '精准匹配：结果与输入条件完全一致\n' +
  '部分匹配：检索结果每一项都需要和输入条件有交叉';
const FILTER_ANY_MODE_TOOLTIP =
  '不含any：匹配时不将策略中的"any"视为通配，仅精确匹配\n' +
  '含any：匹配时将策略中的"any"视为通配，any可匹配任意输入值';
const FILTER_IP_COMPARE_TOOLTIP =
  'IP=：匹配完全相同的IP地址\n' +
  'IP≥：匹配大于或等于该值的IP\n' +
  'IP≤：匹配小于或等于该值的IP\n' +
  'IP>：匹配大于该值的IP\n' +
  'IP<：匹配小于该值的IP\n' +
  '注意：非=条件下仅支持单IP输入，不支持IP段、掩码、多值';
const FILTER_SEARCH_FIELD_TOOLTIP = '按检索字段过滤策略，选中后仅筛选包含该字段的策略';
const FILTER_SCORE_LEVEL_TOOLTIP = '按综合评分等级筛选策略';

/** 策略组标签：从 PolicyRow.policyGroupTitle 提取去重 */
const policyGroupEntries = computed(() => {
  const counts: Record<string, number> = {};
  for (const p of tableData.value) {
    const title = p.policyGroupTitle?.trim();
    if (title) {
      counts[title] = (counts[title] || 0) + 1;
    }
  }
  return Object.entries(counts).map(([label, count]) => ({ label, count }));
});

const POLICY_GROUP_TOOLTIP = '从配置获取的策略组标签信息';
// Note: activeStatTooltipFor() is used instead

/** 虚系统标签：从 PolicyRow.vsys 提取去重 */
const vsysEntries = computed(() => {
  const counts: Record<string, number> = {};
  for (const p of tableData.value) {
    const v = p.vsys?.trim();
    if (v) {
      counts[v] = (counts[v] || 0) + 1;
    }
  }
  return Object.entries(counts).map(([label, count]) => ({ label, count }));
});

const VSYS_TOOLTIP = '从配置获取的虚系统标签信息';

const visibleLifecycleEntries = computed(() =>
  LIFECYCLE_KEYS
    .filter((k) => lifecycleVisibleKeys.value.includes(k))
    .map((k) => ({ key: k, label: LIFECYCLE_LABELS[k] ?? k, count: tagStats.value.lifecycle[k] ?? 0 }))
);
const visibleStatusAttrEntries = computed(() =>
  STATUS_ATTR_KEYS
    .filter((k) => statusAttrVisibleKeys.value.includes(k))
    .map((k) => ({ key: k, label: STATUS_ATTR_LABELS[k] ?? k, count: tagStats.value.lifecycle[k] ?? 0 }))
);
const visibleQualityEntries = computed(() =>
  Object.entries(tagStats.value.quality)
    .filter(([k]) => qualityVisibleKeys.value.includes(k) && k !== 'lowScore')
    .map(([k, v]) => ({ key: k, label: QUALITY_LABELS[k] ?? k, count: v }))
);
const visibleRiskEntries = computed(() =>
  Object.entries(tagStats.value.risk ?? {})
    .filter(([k]) => riskVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: RISK_LABELS[k] ?? k, count: v }))
);
const riskFlatEntries = computed(() => {
  const result: Array<{ key: string; label: string }> = [];
  for (const entry of visibleRiskEntries.value) {
    if (entry.key === 'containsAny') {
      result.push(
        { key: 'containsAny_single', label: '单项any' },
        { key: 'containsAny_double', label: '双项any' },
        { key: 'containsAny_triple', label: '三项any' },
      );
    } else {
      result.push({ key: entry.key, label: entry.label });
    }
  }
  return result;
});
const visibleBusinessEntries = computed(() =>
  Object.entries(tagStats.value.business)
    .filter(([k]) => businessVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: k, count: v }))
);
// toggleTagFilter/isTagSelected moved to draft-based popover pattern (draftToggleTagFilter/isDraftTagFilter)

// ---------- 列表与分页 ----------
const loading = ref(false);
const tableData = ref<PolicyRow[]>([]);

function rowMatchesListKeyword(row: PolicyRow, kw: string): boolean {
  const q = kw.trim();
  if (!q) return true;
  const tokens = tokenizeQuery(q);
  if (!tokens.length) return true;
  const blob = [
    row.name,
    row.id,
    row.deviceName,
    row.srcZone,
    row.dstZone,
    ...(row.srcIp ?? []),
    ...(row.dstIp ?? []),
    ...(row.service ?? []),
    row.archive ?? '',
    row.remark ?? '',
    String(row.priority),
  ]
    .join(' ')
    .toLowerCase();
  return tokens.every((t) => blob.includes(String(t).toLowerCase()));
}

/** 有检索/条件可清空时显示重置按钮 */

watch(searchInput, () => {
  /* 高级表达式回显 */
});
const policyTableContainerRef = ref<HTMLElement | null>(null);
const tableMaxHeight = ref<number | string>(400);
let tableResizeObserver: ResizeObserver | null = null;
onMounted(() => {
  if (!policyTableContainerRef.value) return;
  tableResizeObserver = new ResizeObserver((entries) => {
    const ent = entries[0];
    if (ent?.contentRect?.height) tableMaxHeight.value = Math.floor(ent.contentRect.height);
  });
  tableResizeObserver.observe(policyTableContainerRef.value);
});
onUnmounted(() => {
  if (tableResizeObserver && policyTableContainerRef.value) {
    tableResizeObserver.disconnect();
    tableResizeObserver = null;
  }
});
const total = ref(0);
const pageSize = ref(10);
const currentPage = ref(1);

function createEmptyRow(): PolicyRow {
  return {
    id: '',
    name: '',
    deviceId: '',
    deviceName: '',
    deviceIp: '',
    enabled: false,
    priority: 0,
    action: 'allow',
    srcZone: '',
    srcIp: [],
    dstZone: '',
    dstIp: [],
    service: [],
    snatRules: [],
    dnatRules: [],
    snatSourceIps: [],
    dnatDest: '',
    lines: [],
    remark: '',
    remarkFlags: {},
    hitCount: 0,
    hitLastTime: '',
    tags: [],
    lifecycleFlags: [],
    qualityFlags: [],
    containsAny: false,
    score: 0,
    scoreLevel: 'excellent',
    scoreLevelLabel: '无风险',
    scoreMatchedTypes: [],
    scoreReportItems: [],
  };
}

/** 命中分析排序字段：数值/时间类字段平铺展示 */
const HIT_ANALYSIS_SORT_FIELDS = [
  { key: 'hitPolicyRate', label: '策略命中率', type: 'number' as const },
  { key: 'hitCount', label: '命中次数', type: 'number' as const },
  { key: 'hitSrcRate', label: '源命中率', type: 'number' as const },
  { key: 'hitDstRate', label: '目的命中率', type: 'number' as const },
  { key: 'hitSvcRate', label: '服务命中率', type: 'number' as const },
  { key: 'hitFirstTime', label: '首次发现时间', type: 'time' as const },
  { key: 'hitLastTime', label: '最后发现时间', type: 'time' as const },
  { key: 'score', label: '策略评分', type: 'number' as const },
  { key: 'priority', label: '优先级', type: 'number' as const },
];

const sortSettings = reactive(
  useTableSortSettings({
    storageKey: 'hitAnalysis.sortSettings',
    columnDefs: () => columnDefs.value,
    extraSortFields: HIT_ANALYSIS_SORT_FIELDS,
  }),
);

const tableDataForPagination = computed(() => {
  let base = tableData.value.filter((r) => r.id);
  const kw = listKeywordFilter.value.trim();
  if (kw) {
    base = base.filter((r) => rowMatchesListKeyword(r, kw));
  }
  return base;
});

const displayTotal = computed(() => tableDataForPagination.value.length);

watch(displayTotal, (t) => {
  const maxP = Math.max(1, Math.ceil(t / pageSize.value) || 1);
  if (currentPage.value > maxP) currentPage.value = maxP;
});

const paginatedTableData = computed(() => {
  const sorted = sortSettings.sortData(tableDataForPagination.value);
  const start = (currentPage.value - 1) * pageSize.value;
  const slice = sorted.slice(start, start + pageSize.value);
  if (slice.length >= pageSize.value) return slice;
  const padCount = pageSize.value - slice.length;
  return [...slice, ...Array.from({ length: padCount }, () => createEmptyRow())];
});

function onPageChange(page: number) {
  currentPage.value = page;
}
function onSizeChange(size: number) {
  pageSize.value = size;
  currentPage.value = 1;
}

// 策略明细弹窗
const rowDetailVisible = ref(false);
const rowDetailData = ref<PolicyRow | null>(null);
const hitAnalysisVisible = ref(false);
const hitAnalysisRowData = ref<PolicyRow | null>(null);

// ====== 命中分析内收敛弹窗状态 ======
type ConvergeTabType = 'policy' | 'srcIp' | 'dstIp' | 'dstPort';
const hitConvergeVisible = ref(false);
/** 当前触发收敛的命中分析行 */
const hitConvergeRowData = ref<PolicyRow | null>(null);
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
/** 当前选中的收敛模块（决定右侧命令内容） */
const activeConvergeTab = ref<ConvergeTabType>('policy');
/** 收敛命令文本 */
const convergeCommand = ref('');
/** 收敛策略名称（默认 原始策略名称_i，可编辑） */
const convergePolicyName = ref('');
const isDispatching = ref(false);
/** 收敛分析结果数据 */
const convergeData = ref<{
  policyHitRate: number | null; policyHitCount: number;
  srcHitRate: number | null; srcHitCount: number;
  dstHitRate: number | null; dstHitCount: number;
  dstPortHitRate: number | null; dstPortHitCount: number;
  beforeSrcIp: string; beforeDstIp: string; beforeDstPort: string;
  convergedPolicy: string; convergedSrcIp: string;
  convergedDstIp: string; convergedDstPort: string;
  grandTotal: number;
  convergeSuggestion: string;
  /** 逐对象收敛分析 */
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

/** 引用对象可选项列表 */
const convergeSrcAvailableObjects = ref<string[]>([]);
const convergeDstAvailableObjects = ref<string[]>([]);
const convergePortAvailableObjects = ref<string[]>([]);

/** 新增收敛对象地址（可编辑） */
const convergeSrcNewAddr = ref('');
const convergeDstNewAddr = ref('');
const convergePortNewAddr = ref('');

// ====== 逐行收敛数据（v4.0 六列表格） ======
/** 源IP维度逐行收敛数据 */
const convergeSrcRows = ref<ConvergeRowData[]>([]);
/** 目的IP维度逐行收敛数据 */
const convergeDstRows = ref<ConvergeRowData[]>([]);
/** 目的端口维度逐行收敛数据 */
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
  const invalid = parts.find((p) => !rawSet.has(p));
  if (invalid !== undefined) {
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

/**
 * 收敛类型切换处理：联动更新新增对象名称和收敛后IP
 */
function onConvergeActionChange(
  row: ConvergeRowData,
  newAction: ConvergeActionType,
  dim: 'src' | 'dst' | 'port',
) {
  // 对象"去掉未命中"操作需检查引用
  if (newAction === 'trimObjectUnhit' && row.isObject) {
    const refs = checkObjectReferencedByOtherPolicies(
      row.originalValue,
      hitConvergeRowData.value?.id ?? '',
    );
    if (refs.length > 0) {
      convergeWarnMessage.value = `对象「${row.originalValue}」被以下策略引用：${refs.join('、')}，此操作风险极高，需谨慎操作，建议更改收敛类型！`;
      convergeWarnPendingAction.value = { row, dim, newAction };
      convergeWarnVisible.value = true;
      return;
    }
  }

  // "删除未命中"模式下，删除对象内IP需检查引用
  if (convergeMode.value === 'delUnhit' && newAction === 'trimObjectUnhit' && row.isObject) {
    const refs = checkObjectReferencedByOtherPolicies(
      row.originalValue,
      hitConvergeRowData.value?.id ?? '',
    );
    if (refs.length > 0) {
      convergeWarnMessage.value = `确定删除对象「${row.originalValue}」里未命中IP/端口？对象同时被以下策略引用：${refs.join('、')}，此操作风险极高，需谨慎操作！`;
      convergeWarnPendingAction.value = { row, dim, newAction };
      convergeWarnVisible.value = true;
      return;
    }
  }

  // "删除未命中"模式下，删除整个对象需判断是否被引用
  if (convergeMode.value === 'delUnhit' && newAction === 'removeObject' && row.isObject) {
    const refs = checkObjectReferencedByOtherPolicies(
      row.originalValue,
      hitConvergeRowData.value?.id ?? '',
    );
    if (refs.length > 0) {
      ElMessage.warning(`对象「${row.originalValue}」被其他策略引用，不支持该对象删除，建议更换收敛方式`);
      return;
    }
  }

  applyConvergeAction(row, newAction, dim);
}

/** 实际执行收敛操作切换 */
function applyConvergeAction(
  row: ConvergeRowData,
  newAction: ConvergeActionType,
  _dim: 'src' | 'dst' | 'port',
) {
  row.convergeAction = newAction;
  const objName = computeObjectName(newAction, row.isObject, row.originalValue, row.hitValues, CONVERGE_SUFFIX);
  const convVal = computeConvergedValue(newAction, row.isObject, row.originalValue, row.hitValues);

  row.newObjectName = objName.name;
  row.objectNameEditable = objName.editable;
  row.convergedValue = convVal.value;
  row.convergedValueEditable = convVal.editable;

  // 触发命令更新
  generateConvergeCommand();
}

/** 警示弹窗：继续下发 */
function onConvergeWarnContinue() {
  if (convergeWarnPendingAction.value) {
    const { row, dim, newAction } = convergeWarnPendingAction.value;
    applyConvergeAction(row, newAction, dim);
  }
  convergeWarnVisible.value = false;
  convergeWarnPendingAction.value = null;
}

/** 警示弹窗：取消下发 */
function onConvergeWarnCancel() {
  convergeWarnVisible.value = false;
  convergeWarnPendingAction.value = null;
}

/** 获取收敛操作标签（根据维度选择合适的标签映射） */
function getConvergeActionLabel(action: ConvergeActionType, isPort: boolean): string {
  if (isPort) {
    return CONVERGE_PORT_ACTION_LABELS[action] || action;
  }
  return CONVERGE_ACTION_LABELS[action] || action;
}

/** 引用对象选择弹窗 */
/** 监听收敛格式切换，重新格式化新增收敛对象地址 */
watch(convergeSrcFormat, (fmt) => {
  if (!convergeData.value?.srcDimension) return;
  const dim = convergeData.value.srcDimension;
  const ips = dim.newObjectAddressIps;
  if (ips.length === 0) { convergeSrcNewAddr.value = '—'; return; }
  if (fmt === 'mask') {
    convergeSrcNewAddr.value = compactIpMask(ips);
  } else {
    convergeSrcNewAddr.value = ips.join(',');
  }
});
watch(convergeDstFormat, (fmt) => {
  if (!convergeData.value?.dstDimension) return;
  const dim = convergeData.value.dstDimension;
  const ips = dim.newObjectAddressIps;
  if (ips.length === 0) { convergeDstNewAddr.value = '—'; return; }
  if (fmt === 'mask') {
    convergeDstNewAddr.value = compactIpMask(ips);
  } else {
    convergeDstNewAddr.value = ips.join(',');
  }
});
// 端口收敛开关切换时重新分析（从不收敛切到收敛端口需要重建端口维度数据）
watch(convergePortChecked, (checked) => {
  if (checked && convergeAnalyzed.value) {
    onConvergeAnalyze();
  }
});
/** 切换时间范围自动重新分析 */
watch(convergeTimeRange, () => {
  if (convergeAnalyzed.value) {
    onConvergeAnalyze();
  }
});

const optimizeVisible = ref(false);
const configCompareVisible = ref(false);
const configCompareRows = ref<PolicyRow[]>([]);
const configImportVisible = ref(false);
const configDownloadVisible = ref(false);
const configDownloadDevices = ref<string[]>([]);
const configImportDeviceIds = ref<string[]>([]);
const configImportFiles = ref<File[]>([]);
const scoreReportVisible = ref(false);
const scoreReportRow = ref<PolicyRow | null>(null);
const pageDocVisible = ref(false);
const pageDocContent = ref('');
const pageDocLoading = ref(false);

/** 页面说明文档路径（与 docs/spec/mapping.json 中 prototypeDocPath 一致） */
const PAGE_DOC_URL = '/docs/pages/policy-analysis/hit-analysis.md';
/** PRD 文档路径 */
const PRD_DOC_URL = '/docs/pages/policy-analysis/hit-analysis-prd.md';
/** 研发任务清单文档路径 */
const DEV_TASKS_DOC_URL = '/docs/pages/policy-analysis/hit-analysis-dev-tasks.md';

/** 当前激活的文档标签：page-doc | prd | dev-tasks */
const activeDocTab = ref<'page-doc' | 'prd' | 'dev-tasks'>('page-doc');

/** 页面使用的公共组件清单（从 requirements.md 首段 blockquote 解析，与顶部按钮联动） */
const PAGE_PUBLIC_COMPONENTS = [
  { key: 'device-tree-single', name: '设备树.单选', docUrl: '/docs/components/device-tree-single.md' },
  { key: 'table-column-setting-popover', name: '列设置', docUrl: '/docs/components/table-column-setting-popover.md' },
];

/** 公共组件说明子弹窗 */
const componentDocVisible = ref(false);
const componentDocContent = ref('');
const componentDocLoading = ref(false);
const componentDocTitle = ref('');

async function loadPageDoc() {
  pageDocLoading.value = true;
  pageDocContent.value = '';
  try {
    const res = await fetch(`${PAGE_DOC_URL}?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    pageDocContent.value = res.ok ? await res.text() : '';
  } catch {
    pageDocContent.value = '';
  } finally {
    pageDocLoading.value = false;
  }
}

async function loadDevTasksDoc() {
  pageDocLoading.value = true;
  pageDocContent.value = '';
  try {
    const res = await fetch(`${DEV_TASKS_DOC_URL}?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    pageDocContent.value = res.ok ? await res.text() : '';
  } catch {
    pageDocContent.value = '';
  } finally {
    pageDocLoading.value = false;
  }
}

async function loadPrdDoc() {
  pageDocLoading.value = true;
  pageDocContent.value = '';
  try {
    const res = await fetch(`${PRD_DOC_URL}?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    pageDocContent.value = res.ok ? await res.text() : '';
  } catch {
    pageDocContent.value = '';
  } finally {
    pageDocLoading.value = false;
  }
}

function switchDocTab(tab: 'page-doc' | 'prd' | 'dev-tasks') {
  activeDocTab.value = tab;
  activePageDocVersion.value = 0;
  if (tab === 'page-doc') loadPageDoc();
  else if (tab === 'prd') loadPrdDoc();
  else loadDevTasksDoc();
}

async function openComponentDoc(key: string, name: string) {
  const comp = PAGE_PUBLIC_COMPONENTS.find(c => c.key === key);
  if (!comp) return;
  componentDocTitle.value = `公共组件说明 — ${name}`;
  componentDocContent.value = '';
  componentDocLoading.value = true;
  componentDocVisible.value = true;
  try {
    const res = await fetch(`${comp.docUrl}?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    componentDocContent.value = res.ok ? await res.text() : '# 暂无说明\n当前暂无该组件的说明文档。';
  } catch {
    componentDocContent.value = '# 暂无说明\n当前暂无该组件的说明文档。';
  } finally {
    componentDocLoading.value = false;
  }
}

function openPageDoc() {
  pageDocVisible.value = true;
  loadPageDoc();
}

watch(pageDocVisible, (visible) => {
  if (visible && !pageDocContent.value) loadPageDoc();
});

/** 解析 markdown 为章节列表（## 开头为章节标题） */
/** 页面说明版本 Tab：按一级标题拆分（Tab1 完整功能说明 / Tab2 最新迭代说明 / Tab3+ 往期存档） */
interface PageDocVersion {
  title: string;
  content: string;
}

function parsePageDocVersions(text: string): PageDocVersion[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const versions: PageDocVersion[] = [];
  let currentTitle = '';
  let currentContent: string[] = [];
  for (const line of lines) {
    if (line.startsWith('# ') && !line.startsWith('## ')) {
      if (currentTitle) {
        versions.push({ title: currentTitle, content: currentContent.join('\n').trim() });
      }
      currentTitle = line.replace(/^#\s+/, '').trim();
      currentContent = [];
    } else if (currentTitle) {
      currentContent.push(line);
    }
  }
  if (currentTitle) {
    versions.push({ title: currentTitle, content: currentContent.join('\n').trim() });
  }
  return versions;
}

const pageDocVersions = computed(() => parsePageDocVersions(pageDocContent.value));
const activePageDocVersion = ref(0);
const activePageDocVersionContent = computed(() =>
  pageDocVersions.value.length
    ? pageDocVersions.value[activePageDocVersion.value]?.content ?? ''
    : pageDocContent.value,
);

watch(pageDocVersions, (versions) => {
  if (versions.length && activePageDocVersion.value >= versions.length) {
    activePageDocVersion.value = 0;
  }
});

const parsedDocSections = computed(() => parseMarkdownSections(activePageDocVersionContent.value));

/** 解析组件文档 markdown 为章节列表 */
const parsedComponentDocSections = computed(() => parseMarkdownSections(componentDocContent.value));

/** 通用 markdown 章节解析器 */
function parseMarkdownSections(text: string): { heading: string; content: string }[] {
  if (!text) return [];
  const lines = text.split('\n').filter(l => !l.startsWith('> '));
  const sections: { heading: string; content: string }[] = [];
  let currentHeading = '';
  let currentContent: string[] = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      if (currentHeading) {
        sections.push({ heading: currentHeading, content: currentContent.join('\n').trim() });
      }
      currentHeading = line.replace(/^##\s+/, '');
      currentContent = [];
    } else if (currentHeading || line.startsWith('# ')) {
      if (line.startsWith('# ') && !currentHeading) {
        currentHeading = line.replace(/^#\s+/, '');
        continue;
      }
      currentContent.push(line);
    }
  }
  if (currentHeading) {
    sections.push({ heading: currentHeading, content: currentContent.join('\n').trim() });
  }
  return sections;
}

// 明细弹窗已提取为共享组件 PolicyDetailDialog
/** 源 IP hover 行：直接 IP 单独一行，对象名一行 + 对象 IP 每行加点 */
/** 服务 hover 行：服务名+: 换行 + 协议端口明细（每个对象可含多条协议端口） */
function serviceHoverLines(row: PolicyRow): string[] {
  const lines: string[] = [];
  const items = row.service || [];
  for (let i = 0; i < items.length; i++) {
    if (i > 0) lines.push('───');
    const item = items[i] as string;
    lines.push(item + '：');
    const details = row.serviceObjectDetails?.[String(item)];
    if (details && details.length > 0) {
      for (const d of details) {
        lines.push(d);
      }
    } else {
      lines.push(item);
    }
  }
  return lines;
}
function getSecPolicyUrl(name: string): string {
  return `/policy-detail?name=${encodeURIComponent(name)}`;
}
function getNatPolicyUrl(name: string): string {
  return `/nat-detail?name=${encodeURIComponent(name)}`;
}
function gotoSecPolicy(name: string) {
  window.location.href = getSecPolicyUrl(name);
}
function gotoNatPolicy(name?: string) {
  window.location.href = name ? getNatPolicyUrl(name) : '/nat-policy';
}
/** 将 Date 转为 yyyy-MM-dd 字符串 */
function formatDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
/** 跳转到 syslog 采集配置（占位提示，不直接跳转） */
function gotoSyslogConfig(filterAbnormal?: boolean) {
  const url = filterAbnormal ? '/syslog-collection?filter=abnormal' : '/syslog-collection';
  const msg = filterAbnormal ? `即将跳转至：${url}，过滤异常设备` : `即将跳转至：${url}`;
  ElMessage.info(msg);
}
/** 跳转到访问数据采集配置（占位提示，不直接跳转） */
function gotoDataCollectionConfig(filterAbnormal?: boolean) {
  const url = filterAbnormal ? '/data-collection?filter=abnormal' : '/data-collection';
  const msg = filterAbnormal ? `即将跳转至：${url}，过滤异常设备` : `即将跳转至：${url}`;
  ElMessage.info(msg);
}


// 批量操作
const selectedRows = ref<PolicyRow[]>([]);
function onSelectionChange(rows: PolicyRow[]) {
  selectedRows.value = rows;
}
const batchCommandVisible = ref(false);

// ---------- 列设置 ----------
/** 多字段列的子字段（与主列表单元格内块一一对应） */
interface ColumnFieldDef {
  key: string;
  label: string;
  visible: boolean;
}
interface ColumnDef {
  key: string;
  label: string;
  visible: boolean;
  fixed: 'left' | 'right' | false | '';
  order: number;
  checked?: boolean;
  /** 多字段列：仅当 >1 列时展示子字段开关；单字段列不写或仅 1 项 */
  fields?: ColumnFieldDef[];
}
interface ColumnTemplate {
  id: string;
  name: string;
  columns: ColumnDef[];
}
const COLUMN_STORAGE_KEY = 'hitAnalysis.columnTemplates';
/** 选中「默认列表」时点击「保存」写入，用于刷新后恢复用户对默认列表的修改 */
const COLUMN_DEFAULT_OVERRIDE_KEY = 'hitAnalysis.columnDefaultOverride';

function normalizeLegacyColumnOrder(order: number | undefined) {
  if (typeof order !== 'number') return order;
  let nextOrder = order;
  if (nextOrder > 9) nextOrder -= 1;
  if (nextOrder > 9) nextOrder -= 1;
  return nextOrder;
}

const DEFAULT_COLUMN_FIELDS: Record<string, ColumnFieldDef[]> = {
  policyInfo: [
    { key: 'name', label: '策略名称', visible: true },
    { key: 'id', label: '策略ID', visible: true },
    { key: 'deviceName', label: '防火墙名称', visible: true },
    { key: 'scoreInfo', label: '评分信息', visible: true },
  ],
  src: [
    { key: 'zone', label: '域', visible: true },
    { key: 'ip', label: 'IP', visible: true },
    { key: 'snat', label: 'SNAT', visible: true },
  ],
  dst: [
    { key: 'zone', label: '域', visible: true },
    { key: 'ip', label: 'IP', visible: true },
    { key: 'dnat', label: 'DNAT', visible: true },
    { key: 'appDomain', label: '应用/域名', visible: true },
  ],
  runStatus: [
    { key: 'enabled', label: '启用状态', visible: true },
    { key: 'priority', label: '优先级', visible: true },
  ],
  deviceInfo: [
    { key: 'name', label: '设备名称', visible: true },
    { key: 'ip', label: '设备IP', visible: true },
  ],
  archive: [
    { key: 'content', label: '档案内容', visible: true },
    { key: 'edit', label: '编辑', visible: true },
  ],
};

function cloneFieldsForKey(key: string): ColumnFieldDef[] | undefined {
  const defs = DEFAULT_COLUMN_FIELDS[key];
  return defs ? defs.map((f) => ({ ...f })) : undefined;
}

function getPolicyScoreTagType(row: PolicyRow): 'danger' | 'warning' | 'success' | 'info' {
  if (row.scoreLevel === 'veryBad') return 'danger';
  if (row.scoreLevel === 'bad') return 'warning';
  if (row.scoreLevel === 'normal') return 'info';
  return 'success';
}

function getPolicyScoreTagClass(row: PolicyRow): string {
  const level = row.scoreLevel ?? 'excellent';
  return `policy-score-tag--${level}`;
}

function formatPolicyScoreTag(row: PolicyRow): string {
  const label = row.scoreLevelLabel ?? getScoreLevelMeta(row.scoreLevel).label;
  const score = row.score ?? getScoreLevelMeta(row.scoreLevel).score;
  return `${label} ${score}分`;
}

/** 应用/域名：每行一个条目 */
function appDomainActiveType(row: PolicyRow): 'app' | 'domain' | null {
  const hasApps = (row.appNames?.length ?? 0) > 0;
  const hasDomains = (row.domainNames?.length ?? 0) > 0;
  if (hasApps && !hasDomains) return 'app';
  if (hasDomains && !hasApps) return 'domain';
  return null;
}

function policyIdNameTooltip(row: PolicyRow): string {
  const parts: string[] = [];
  if (row.id) parts.push(`<b>rule</b> ${row.id}`);
  if (row.name) parts.push(`<b>name</b> ${row.name}`);
  parts.push(`<b>action</b> ${row.action === 'allow' ? 'pass' : 'deny'}`);
  parts.push(`<b>source-zone</b> ${row.srcZone || '-'}`);
  parts.push(`<b>destination-zone</b> ${row.dstZone || '-'}`);
  if (row.srcIp?.length) parts.push(`<b>source-ip</b> ${row.srcIp.join('，')}`);
  if (row.dstIp?.length) parts.push(`<b>destination-ip</b> ${row.dstIp.join('，')}`);
  if (row.service?.length) parts.push(`<b>service</b> ${row.service.join('，')}`);
  return parts.join('<br>');
}

function openRowDetail(row: PolicyRow) {
  rowDetailData.value = row;
  rowDetailVisible.value = true;
}

function appDomainSingleLineText(row: PolicyRow): string {
  const apps = row.appNames ?? [];
  const domains = row.domainNames ?? [];
  if (apps.length) return apps.join('，');
  if (domains.length) return domains.join('，');
  return '';
}

/** 源列单元格 hover 分类信息 */
function srcCellTooltip(row: PolicyRow): string {
  const parts: string[] = [];
  parts.push(`<b>安全域</b>：${row.srcZone || '-'}`);
  const addrLines: string[] = [];
  for (const item of row.srcIp || []) {
    const objIps = row.srcIpObjectIps?.[item];
    if (objIps?.length) {
      addrLines.push(`${item}:<br>${objIps.join('<br>')}`);
    } else {
      addrLines.push(item);
    }
  }
  if (addrLines.length) {
    parts.push(`<b>源地址</b>：<br>${addrLines.join('<br>')}`);
  }
  const snatLines: string[] = [];
  for (const rule of row.snatRules || []) {
    snatLines.push(`${rule.fromIp} 转 ${rule.toIp}（${rule.valid ? '有效' : '无效'}）`);
  }
  if (snatLines.length) {
    parts.push(`<b>SNAT</b>：<br>${snatLines.join('<br>')}`);
  }
  return parts.join('<hr>');
}

/** 目的列单元格 hover 分类信息 */
function dstCellTooltip(row: PolicyRow): string {
  const parts: string[] = [];
  parts.push(`<b>安全域</b>：${row.dstZone || '-'}`);
  const addrLines: string[] = [];
  for (const item of row.dstIp || []) {
    const objIps = row.dstIpObjectIps?.[item];
    if (objIps?.length) {
      addrLines.push(`${item}:<br>${objIps.join('<br>')}`);
    } else {
      addrLines.push(item);
    }
  }
  if (addrLines.length) {
    parts.push(`<b>目的地址</b>：<br>${addrLines.join('<br>')}`);
  }
  const dnatLines: string[] = [];
  for (const rule of row.dnatRules || []) {
    dnatLines.push(`${rule.fromIp} 转 ${rule.toIp}（${rule.valid ? '有效' : '无效'}）`);
  }
  if (dnatLines.length) {
    parts.push(`<b>DNAT</b>：<br>${dnatLines.join('<br>')}`);
  }
  const apps = row.appNames ?? [];
  const domains = row.domainNames ?? [];
  if (apps.length || domains.length) {
    const items: string[] = [];
    if (apps.length) items.push(`应用：${apps.join('，')}`);
    if (domains.length) items.push(`域名：${domains.join('，')}`);
    parts.push(`<b>应用/域名</b><br>${items.join('<br>')}`);
  }
  return parts.join('<hr>');
}

/** 区域 hover：仅展示安全域完整信息 */
function zoneTooltip(zone: string): string {
  return `<b>安全域</b>：${zone || '-'}`;
}

/** 应用/域名 hover：仅展示关联应用/域名完整信息 */
function appDomainTooltip(row: PolicyRow): string {
  const apps = row.appNames ?? [];
  const domains = row.domainNames ?? [];
  const items: string[] = [];
  if (apps.length) items.push(`应用：${apps.join('，')}`);
  if (domains.length) items.push(`域名：${domains.join('，')}`);
  return items.join('<br>');
}

function formatScoreReportTag(row: PolicyRow): string {
  const label = row.scoreLevelLabel ?? getScoreLevelMeta(row.scoreLevel).label;
  const score = row.score ?? getScoreLevelMeta(row.scoreLevel).score;
  return `综合评分 ${label} ${score}分`;
}

const scoreReportItems = computed(() => scoreReportRow.value?.scoreReportItems ?? []);
const scoreReportLevelMeta = computed(() => getScoreLevelMeta(scoreReportRow.value?.scoreLevel));

function openScoreReport(row: PolicyRow) {
  scoreReportRow.value = row;
  scoreReportVisible.value = true;
}

function downloadScoreReport() {
  const row = scoreReportRow.value;
  if (!row) return;
  const title = `${row.name} (${row.id})`;
  const header = [
    `策略：${title}`,
    `等级：${row.scoreLevelLabel ?? scoreReportLevelMeta.value.label}`,
    `分数：${row.score ?? scoreReportLevelMeta.value.score}`,
  ];
  const body = scoreReportItems.value.length
    ? scoreReportItems.value.map((item, index) => [
        `${index + 1}. ${item.typeLabel}`,
        `说明：${item.description}`,
        `建议：${item.suggestion}`,
      ].join('\n')).join('\n\n')
    : '当前策略未命中已定义问题项，或仅命中暂未纳入分级的类型，当前按无风险处理。';
  const blob = new Blob([[...header, '', body].join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${row.id}-评分报告.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

function openOptimizeFromScoreReport(item?: SecurityPolicyScoreReportItem) {
  if (!scoreReportRow.value) return;
  scoreReportVisible.value = false;
  openOptimizeDialog(scoreReportRow.value, item?.typeLabel);
}

const defaultColumnDefs: ColumnDef[] = [
  { key: 'policyInfo', label: '策略信息', visible: true, fixed: 'left', order: 0, fields: cloneFieldsForKey('policyInfo') },
  { key: 'hitInfo', label: '命中信息', visible: true, fixed: false, order: 1 },
  { key: 'src', label: '源', visible: true, fixed: false, order: 2, fields: cloneFieldsForKey('src') },
  { key: 'dst', label: '目的', visible: true, fixed: false, order: 3, fields: cloneFieldsForKey('dst') },
  { key: 'service', label: '服务', visible: true, fixed: false, order: 4 },
  { key: 'action', label: '动作/时间', visible: true, fixed: false, order: 5 },
  { key: 'runStatus', label: '状态', visible: true, fixed: false, order: 6, fields: cloneFieldsForKey('runStatus') },
  { key: 'enableLog', label: '启用日志', visible: true, fixed: false, order: 7 },
  { key: 'optimizeType', label: '优化类型', visible: true, fixed: false, order: 8 },
  { key: 'archive', label: '档案', visible: true, fixed: false, order: 9, fields: cloneFieldsForKey('archive') },
];

function deepCloneCols(cols: ColumnDef[]): ColumnDef[] {
  return cols.map((c) => ({
    ...c,
    checked: false,
    fields: c.fields ? c.fields.map((f) => ({ ...f })) : undefined,
  }));
}

function mergeColumnDefsWithDefaults(incoming: ColumnDef[]): ColumnDef[] {
  const defaults = deepCloneCols(defaultColumnDefs);
  const sanitizedIncoming = incoming
    .filter((c) => c.key !== 'natInfo' && c.key !== 'remark')
    .map((c) => ({
      ...c,
      order: normalizeLegacyColumnOrder(c.order),
      fields: c.fields ? c.fields.map((f) => ({ ...f })) : undefined,
    }));
  const legacyNatInfo = incoming.find((c) => c.key === 'natInfo');
  const incomingMap = new Map(sanitizedIncoming.map((c) => [c.key, c]));
  return defaults.map((d) => {
    const inc = incomingMap.get(d.key);
    if (!inc) {
      if (d.key === 'src' && legacyNatInfo?.fields?.length) {
        const legacySnat = legacyNatInfo.fields.find((f) => f.key === 'snat');
        if (legacySnat) {
          d.fields = d.fields?.map((f) => (f.key === 'snat' ? { ...f, visible: legacySnat.visible } : { ...f }));
        }
      }
      if (d.key === 'dst' && legacyNatInfo?.fields?.length) {
        const legacyDnat = legacyNatInfo.fields.find((f) => f.key === 'dnat');
        if (legacyDnat) {
          d.fields = d.fields?.map((f) => (f.key === 'dnat' ? { ...f, visible: legacyDnat.visible } : { ...f }));
        }
      }
      return d;
    }
    const merged: ColumnDef = {
      ...d,
      visible: inc.visible,
      fixed: inc.fixed,
      order: typeof inc.order === 'number' ? inc.order : d.order,
      checked: false,
    };
    if (d.fields?.length && inc.fields?.length) {
      const fMap = new Map(inc.fields.map((f) => [f.key, f]));
      merged.fields = d.fields.map((bf) => {
        const mf = fMap.get(bf.key);
        return mf ? { ...bf, visible: mf.visible } : { ...bf };
      });
      if (d.key === 'src' && legacyNatInfo?.fields?.length) {
        const legacySnat = legacyNatInfo.fields.find((f) => f.key === 'snat');
        if (legacySnat) {
          merged.fields = merged.fields.map((f) => (f.key === 'snat' ? { ...f, visible: legacySnat.visible } : f));
        }
      }
      if (d.key === 'dst' && legacyNatInfo?.fields?.length) {
        const legacyDnat = legacyNatInfo.fields.find((f) => f.key === 'dnat');
        if (legacyDnat) {
          merged.fields = merged.fields.map((f) => (f.key === 'dnat' ? { ...f, visible: legacyDnat.visible } : f));
        }
      }
    } else if (d.fields) {
      merged.fields = d.fields.map((f) => ({ ...f }));
    }
    return merged;
  });
}

const columnSettingVisible = ref(false);
const columnSettingKeyword = ref('');
const columnSettingTemplate = ref('default');
const columnDefs = ref<ColumnDef[]>(deepCloneCols(defaultColumnDefs));

const defaultTemplate: ColumnTemplate = { id: 'default', name: '默认列表', columns: deepCloneCols(defaultColumnDefs) };
const columnTemplates = ref<ColumnTemplate[]>([defaultTemplate]);

try {
  const stored = localStorage.getItem(COLUMN_STORAGE_KEY);
  if (stored) {
    const parsed = JSON.parse(stored) as ColumnTemplate[];
    if (Array.isArray(parsed) && parsed.length) {
      columnTemplates.value = [
        defaultTemplate,
        ...parsed
          .filter((t) => t.id !== 'default')
          .map((t) => ({
            ...t,
            columns: mergeColumnDefsWithDefaults(t.columns || []),
          })),
      ];
    }
  }
} catch {
  /* ignore */
}

try {
  const defOverride = localStorage.getItem(COLUMN_DEFAULT_OVERRIDE_KEY);
  if (defOverride) {
    const parsed = JSON.parse(defOverride) as ColumnDef[];
    if (Array.isArray(parsed) && parsed.length) {
      columnDefs.value = mergeColumnDefsWithDefaults(parsed);
    }
  }
} catch {
  /* ignore */
}

const filteredColumnDefs = computed(() => {
  const kw = columnSettingKeyword.value.trim().toLowerCase();
  const list = [...columnDefs.value].sort((a, b) => a.order - b.order);
  if (!kw) return list;
  return list.filter((c) => {
    if (c.label.toLowerCase().includes(kw)) return true;
    return c.fields?.some((f) => f.label.toLowerCase().includes(kw)) ?? false;
  });
});

/** 主列表列渲染顺序（与列设置 order 一致） */
const sortedColumnDefsForRender = computed(() =>
  columnDefs.value.filter((c) => c.visible).sort((a, b) => a.order - b.order)
);

function columnFixedProp(col: ColumnDef): 'left' | 'right' | undefined {
  if (col.fixed === 'left') return 'left';
  if (col.fixed === 'right') return 'right';
  return undefined;
}

function isFieldVisible(colKey: string, fieldKey: string): boolean {
  const col = columnDefs.value.find((c) => c.key === colKey);
  if (!col?.visible) return false;
  if (!col.fields?.length) return true;
  const f = col.fields.find((x) => x.key === fieldKey);
  return f?.visible !== false;
}

function onColumnVisibleChange(col: ColumnDef, val: boolean) {
  col.visible = val;
  if (val && col.fields?.length) {
    col.fields.forEach((f) => {
      f.visible = true;
    });
  }
}

function filterColumnList() {
  // Enter 触发过滤，computed 已响应 keyword，无需额外逻辑
}

function onColumnTemplateChange(id: string) {
  const t = columnTemplates.value.find((x) => x.id === id);
  if (t) columnDefs.value = mergeColumnDefsWithDefaults(t.columns);
}

function resetColumnTemplate() {
  columnSettingTemplate.value = 'default';
  localStorage.removeItem(COLUMN_DEFAULT_OVERRIDE_KEY);
  columnDefs.value = deepCloneCols(defaultColumnDefs);
}

function batchColumnOp(op: 'hide' | 'show' | 'pinTop' | 'pinBottom' | 'moveUp' | 'moveDown') {
  const checked = columnDefs.value.filter((c) => c.checked);
  if (!checked.length) {
    ElMessage.warning('请先勾选要操作的列');
    return;
  }
  const sorted = [...columnDefs.value].sort((a, b) => a.order - b.order);
  const keys = new Set(checked.map((c) => c.key));
  if (op === 'hide') {
    checked.forEach((c) => (c.visible = false));
  } else if (op === 'show') {
    checked.forEach((c) => {
      c.visible = true;
      if (c.fields?.length) {
        c.fields.forEach((f) => {
          f.visible = true;
        });
      }
    });
  } else if (op === 'pinTop') {
    let minOrder = Math.min(...sorted.map((c) => c.order));
    checked.forEach((c) => {
      c.fixed = 'left';
      c.order = --minOrder;
    });
  } else if (op === 'pinBottom') {
    let maxOrder = Math.max(...sorted.map((c) => c.order));
    checked.forEach((c) => {
      c.fixed = 'right';
      c.order = ++maxOrder;
    });
  } else if (op === 'moveUp') {
    checked.forEach((c) => {
      const idx = sorted.findIndex((x) => x.key === c.key);
      if (idx > 0) {
        const prev = sorted[idx - 1];
        if (prev && !keys.has(prev.key)) {
          [c.order, prev.order] = [prev.order, c.order];
        }
      }
    });
  } else if (op === 'moveDown') {
    checked.forEach((c) => {
      const idx = sorted.findIndex((x) => x.key === c.key);
      if (idx >= 0 && idx < sorted.length - 1) {
        const next = sorted[idx + 1];
        if (next && !keys.has(next.key)) {
          [c.order, next.order] = [next.order, c.order];
        }
      }
    });
  }
}

const saveTemplateVisible = ref(false);
const saveTemplateName = ref('');
function openSaveColumnTemplate() {
  saveTemplateName.value = '';
  saveTemplateVisible.value = true;
}
function saveColumnTemplate() {
  const name = saveTemplateName.value.trim();
  if (!name) {
    ElMessage.warning('请输入模版名称');
    return;
  }
  const id = `tpl_${Date.now()}`;
  const tpl: ColumnTemplate = {
    id,
    name,
    columns: columnDefs.value.map((c) => ({
      key: c.key,
      label: c.label,
      visible: c.visible,
      fixed: c.fixed,
      order: c.order,
      fields: c.fields ? c.fields.map((f) => ({ ...f })) : undefined,
    })),
  };
  const extra = columnTemplates.value.filter((t) => t.id !== 'default');
  columnTemplates.value = [defaultTemplate, ...extra, tpl];
  columnSettingTemplate.value = id;
  localStorage.setItem(
    COLUMN_STORAGE_KEY,
    JSON.stringify(columnTemplates.value.filter((t) => t.id !== 'default'))
  );
  saveTemplateVisible.value = false;
  ElMessage.success('已保存');
}

watch(
  [selectedDeviceIds, tagFilters],
  () => {
    if (suppressAutoSearch.value) return;
    doSearch({ skipEmptyCheck: true });
  },
  { deep: true }
);

watch(scoreSettingsVersion, () => {
  doSearch({ skipEmptyCheck: true });
});

function natRulesTooltip(rules: NatRule[] | undefined): string {
  return rules?.map((r) => `${r.fromIp}转${r.toIp}:${r.ruleName}${r.valid ? '有效' : '无效'}`).join('\n') || '';
}
function optimizeTagsDisplay(row: PolicyRow): string[] {
  const lifecycle = (row.lifecycleFlags || []).map((k) => LIFECYCLE_LABELS[k] ?? k);
  const risk = (row.riskFlags || []).map((k) => OPTIMIZE_LABELS[k] ?? RISK_LABELS[k] ?? k);
  const quality = (row.qualityFlags || []).map((k) => OPTIMIZE_LABELS[k] ?? QUALITY_LABELS[k] ?? k);
  return [...lifecycle, ...risk, ...quality];
}

/** 列表导出：全部/选中/当前页（单字段列 + 命中字段 + 源/目的画像富化列） */
async function handleExportPolicies(scope: 'all' | 'selected' | 'current') {
  const rows =
    scope === 'all' ? tableData.value : scope === 'selected' ? selectedRows.value : paginatedTableData.value;
  if (!rows.length) {
    ElMessage.warning('没有可导出的数据');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const ok = await exportPolicyExcel(rows, `命中分析列表导出_${stamp}`, {
    includeHit: true,
    optimizeLabels: optimizeTagsDisplay,
  });
  if (ok) ElMessage.success('导出成功');
}
const optimizeDialogRow = ref<PolicyRow | null>(null);
const optimizeMaximized = ref(true);
const optimizeSelectedType = ref('');
const optimizeSelectedAction = ref('');
const optimizeConverge = usePolicyConverge(optimizeDialogRow, () => {
  optimizeVisible.value = false;
});
const optimizeDeleteRefs = ref(false);
const optimizeDeleteRefsLocked = ref(false);
const optimizeDeleteRefsMsg = ref('');
const optimizeRemarkInput = ref('');
const optimizeWhitelistInput = ref('');
const optimizeWhitelistSaved = ref(false);
const optimizeGeneratedCommand = ref('');
const optimizeConfigSummary = ref('');
const optimizeOriginalConfigVisible = ref(false);
const optimizeOriginalConfigTitle = ref('');
const optimizeOriginalConfigContent = ref('');
const optimizeConvergeForm = ref({
  range: '最近30天',
  serviceTop: 20,
  strategy: '按命中优先保留',
  mergeMode: '同区域同动作合并',
  mask: '/32',
});

const OPTIMIZE_ACTION_MATRIX: Record<string, { actions: string[]; suggestion: string }> = {
  已停用: { actions: ['启用', '删除'], suggestion: '恢复业务可启用；无业务可删除。' },
  已过期: { actions: ['删除'], suggestion: '无持续需求建议删除。' },
  冗余策略: { actions: ['加白', '删除'], suggestion: '被优先级高的大范围策略覆盖，建议删除冗余无效策略。' },
  冗余: { actions: ['加白', '删除'], suggestion: '被优先级高的大范围策略覆盖，建议删除冗余无效策略。' },
  冲突策略: {
    actions: ['加白', '删除'],
    suggestion: '明确业务意图清理不符合业务的策略。',
  },
  冲突: {
    actions: ['加白', '删除'],
    suggestion: '明确业务意图清理不符合业务的策略。',
  },
  隐藏拒绝: {
    actions: ['移动', '加白', '删除'],
    suggestion: '被优先级高的大范围允许策略隐藏，建议调整顺序将拒绝策略移到允许策略之前。',
  },
  隐藏: {
    actions: ['移动', '加白', '删除'],
    suggestion: '被优先级高的大范围允许策略隐藏，建议调整顺序将拒绝策略移到允许策略之前。',
  },
  重复策略: { actions: ['加白', '删除'], suggestion: '保留优先级最高的策略，其余清理。' },
  重复: { actions: ['加白', '删除'], suggestion: '保留优先级最高的策略，其余清理。' },
  空区域: { actions: ['加白', '删除'], suggestion: '补齐区域或清理无效策略。' },
  空对象: { actions: ['加白', '删除'], suggestion: '补齐对象成员或清理无效策略。' },
  可合并策略: { actions: ['合并', '加白', '删除'], suggestion: '合并同类规则减少维护成本。' },
  可合并: { actions: ['合并', '加白', '删除'], suggestion: '合并同类规则减少维护成本。' },
  无路由: { actions: ['加白', '删除'], suggestion: '目的地址无有效路由，建议补齐路由或删除策略。' },
  低命中: { actions: ['收敛', '加白', '删除'], suggestion: '收敛条件或下线低价值策略。' },
  评分高风险: { actions: ['加白', '删除'], suggestion: '建议按风险评估后加白保留或直接删除。' },
  高风险: { actions: ['加白', '删除'], suggestion: '建议按风险评估后加白保留或直接删除。' },
  含any策略: { actions: ['收敛', '加白', '删除'], suggestion: '收敛为最小必要范围。' },
  含any: { actions: ['收敛', '加白', '删除'], suggestion: '收敛为最小必要范围。' },
  备注为空: { actions: ['备注', '加白', '删除'], suggestion: '补充备注满足审计追溯。' },
  日志未启用: { actions: ['启用日志', '加白', '删除'], suggestion: '建议启用日志便于审计。' },
  矩阵访问违规: { actions: ['加白', '删除'], suggestion: '按访问矩阵整改或下线。' },
  高危端口违规: { actions: ['加白', '删除'], suggestion: '评估后替代或加固后保留。' },
  高危端口: { actions: ['加白', '删除'], suggestion: '评估后替代或加固后保留。' },
  宽泛策略: { actions: ['收敛', '加白', '删除'], suggestion: '缩小源/目的/服务范围。' },
  宽泛: { actions: ['收敛', '加白', '删除'], suggestion: '缩小源/目的/服务范围。' },
};

const SCORE_TYPE_KEY_BY_LABEL = Object.fromEntries(
  Object.entries(SECURITY_POLICY_SCORE_TYPE_META).map(([key, meta]) => [meta.label, key])
) as Record<string, keyof typeof SECURITY_POLICY_SCORE_TYPE_META>;

const optimizeCurrentTypes = computed(() => {
  const row = optimizeDialogRow.value;
  if (!row) return [] as string[];
  return optimizeTagsDisplay(row);
});

const optimizeActionOptions = computed(() => {
  const typ = optimizeSelectedType.value;
  return OPTIMIZE_ACTION_MATRIX[typ]?.actions ?? [];
});

const optimizeSuggestion = computed(() => {
  const typ = optimizeSelectedType.value;
  if (!typ) return '请选择命中优化类型。';
  if (typ === '隐藏' || typ === '隐藏拒绝') {
    return '隐藏策略 B 建议：B 被 A 完全隐藏，无法命中，建议调整顺序将 B 移到 A 之前，或拆分 A。';
  }
  const scoreTypeKey = SCORE_TYPE_KEY_BY_LABEL[typ];
  if (scoreTypeKey) {
    return SECURITY_POLICY_SCORE_TYPE_META[scoreTypeKey].suggestion;
  }
  return OPTIMIZE_ACTION_MATRIX[typ]?.suggestion ?? '建议后续结合业务上下文补充。';
});

function rowOptimizeLabels(row: PolicyRow): string[] {
  return optimizeTagsDisplay(row);
}

const OPTIMIZE_TYPES_WITH_COMPARE = new Set([
  '可合并策略',
  '可合并',
  '冗余策略',
  '冗余',
  '冲突策略',
  '冲突',
  '隐藏拒绝',
  '隐藏',
  '重复策略',
  '重复',
]);

const OPTIMIZE_TYPES_WITHOUT_COMPARE = new Set([
  '已停用',
  '已过期',
  '低命中',
  '评分高风险',
  '高风险',
  '无路由',
  '含any策略',
  '含any',
  '空区域',
  '空对象',
  '备注为空',
  '日志未启用',
  '矩阵访问违规',
  '高危端口违规',
  '高危端口',
  '宽泛策略',
  '宽泛',
]);

const optimizeTypeSupportsCompare = computed(() => {
  const typ = optimizeSelectedType.value;
  if (!typ) return false;
  if (OPTIMIZE_TYPES_WITH_COMPARE.has(typ)) return true;
  if (OPTIMIZE_TYPES_WITHOUT_COMPARE.has(typ)) return false;
  return false;
});

const optimizeRelatedRows = computed(() => {
  const base = optimizeDialogRow.value;
  const typ = optimizeSelectedType.value;
  if (!base || !typ) return [] as PolicyRow[];
  if (!optimizeTypeSupportsCompare.value) return [] as PolicyRow[];
  const source = tableData.value.filter((x) => x.id && x.id !== base.id);
  return source
    .filter((x) => rowOptimizeLabels(x).includes(typ))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 3);
});

type OptimizeFieldKey =
  | 'nameId'
  | 'srcZone'
  | 'dstZone'
  | 'srcIp'
  | 'srcObjects'
  | 'dstIp'
  | 'dstObjects'
  | 'port'
  | 'serviceObject'
  | 'action'
  | 'status'
  | 'priority';

const optimizeCompareFields: Array<{ key: OptimizeFieldKey; label: string }> = [
  { key: 'nameId', label: '名称/ID' },
  { key: 'srcZone', label: '源区域' },
  { key: 'dstZone', label: '目的区域' },
  { key: 'srcIp', label: '源IP' },
  { key: 'srcObjects', label: '源对象' },
  { key: 'dstIp', label: '目的IP' },
  { key: 'dstObjects', label: '目的对象' },
  { key: 'port', label: '端口' },
  { key: 'serviceObject', label: '服务对象' },
  { key: 'action', label: '动作' },
  { key: 'status', label: '状态' },
  { key: 'priority', label: '优先级' },
];

/** 拆分 IP 与对象：对象名在 srcIpObjectIps / dstIpObjectIps 的 key 中，其余视为 IP */
function splitIpValues(row: PolicyRow, key: 'srcIp' | 'dstIp'): { ips: string[]; objects: string[] } {
  const items = row[key] || [];
  const objectMap = key === 'srcIp' ? row.srcIpObjectIps : row.dstIpObjectIps;
  const objectNames = new Set(objectMap ? Object.keys(objectMap) : []);
  const ips: string[] = [];
  const objects: string[] = [];
  for (const item of items) {
    if (objectNames.has(item)) objects.push(item);
    else ips.push(item);
  }
  return { ips, objects };
}

/** 拆分端口与服务对象：服务对象名在 serviceObjectDetails 的 key 中，其余视为端口 */
function splitServiceValues(row: PolicyRow): { ports: string[]; objects: string[] } {
  const items = row.service || [];
  const objectNames = new Set(row.serviceObjectDetails ? Object.keys(row.serviceObjectDetails) : []);
  const ports: string[] = [];
  const objects: string[] = [];
  for (const item of items) {
    if (objectNames.has(item)) objects.push(item);
    else ports.push(item);
  }
  return { ports, objects };
}

function optimizeFieldValue(row: PolicyRow | null, key: OptimizeFieldKey): string {
  if (!row) return '-';
  if (key === 'nameId') return `${row.name} / ${row.id}`;
  if (key === 'srcZone') return row.srcZone || '-';
  if (key === 'dstZone') return row.dstZone || '-';
  if (key === 'srcIp') return splitIpValues(row, 'srcIp').ips.join('，') || '-';
  if (key === 'srcObjects') return splitIpValues(row, 'srcIp').objects.join('，') || '-';
  if (key === 'dstIp') return splitIpValues(row, 'dstIp').ips.join('，') || '-';
  if (key === 'dstObjects') return splitIpValues(row, 'dstIp').objects.join('，') || '-';
  if (key === 'port') return splitServiceValues(row).ports.join('，') || '-';
  if (key === 'serviceObject') return splitServiceValues(row).objects.join('，') || '-';
  if (key === 'action') return row.action === 'allow' ? '允许' : '拒绝';
  if (key === 'status') return row.enabled ? '启用' : '停用';
  if (key === 'priority') return String(row.priority ?? '-');
  return '-';
}

function optimizeDifferent(base: PolicyRow | null, peer: PolicyRow | null, key: OptimizeFieldKey): boolean {
  if (!peer) return false;
  return optimizeFieldValue(base, key) !== optimizeFieldValue(peer, key);
}

function resetOptimizeLowerPanel() {
  optimizeDeleteRefs.value = false;
  optimizeDeleteRefsLocked.value = false;
  optimizeDeleteRefsMsg.value = '';
  optimizeRemarkInput.value = '';
  optimizeWhitelistInput.value = '';
  optimizeWhitelistSaved.value = false;
  optimizeGeneratedCommand.value = '';
  optimizeConfigSummary.value = '';
}

function chooseDefaultAction() {
  const arr = optimizeActionOptions.value;
  optimizeSelectedAction.value = arr[0] ?? '';
}

function getObjectNameCandidates(row: PolicyRow | null): string[] {
  if (!row) return [];
  const all = [...(row.srcIp || []), ...(row.dstIp || []), ...(row.service || [])];
  return all.filter((x) => /[A-Za-z\u4e00-\u9fa5_\-]/.test(x));
}

function validateDeleteReferences() {
  const row = optimizeDialogRow.value;
  if (!row) return { ok: true, objectName: '' };
  const cands = getObjectNameCandidates(row);
  const others = tableData.value.filter((x) => x.id !== row.id);
  for (const obj of cands) {
    const refd = others.some((r) =>
      [...(r.srcIp || []), ...(r.dstIp || []), ...(r.service || [])].includes(obj)
    );
    if (refd) return { ok: false, objectName: obj };
  }
  return { ok: true, objectName: '' };
}

watch(optimizeSelectedType, () => {
  chooseDefaultAction();
  resetOptimizeLowerPanel();
});

watch(optimizeSelectedAction, () => {
  resetOptimizeLowerPanel();
});

function buildOptimizeCommand(action: string): string {
  const row = optimizeDialogRow.value;
  if (!row) return '';
  const head = `# 策略 ${row.name} (${row.id})`; 
  if (action === '删除') {
    const baseCmd = [`${head}`, `undo security-policy ${row.id}`];
    if (optimizeDeleteRefs.value) {
      baseCmd.push(`# 已勾选删除引用对象`);
      baseCmd.push(`# 删除引用地址/服务/时间对象命令将自动拼接`);
    }
    return baseCmd.join('\n');
  }
  if (action === '移动') return `${head}\n# 调整策略顺序\nmove security-policy ${row.id} before <target-policy-id>`;
  if (action === '启用') return `${head}\nenable security-policy ${row.id}`;
  if (action === '启用日志') return `${head}\nset security-policy ${row.id} log enable`;
  if (action === '合并') return `${head}\n# 合并策略\nmerge security-policy ${row.id} with <peer-policy-id>`;
  if (action === '收敛') {
    const f = optimizeConvergeForm.value;
    return `${head}\n# 收敛策略\nconverge security-policy ${row.id} --range "${f.range}" --service-top ${f.serviceTop} --strategy "${f.strategy}" --merge "${f.mergeMode}" --mask ${f.mask}`;
  }
  if (action === '备注') return `${head}\nset security-policy ${row.id} remark "${optimizeRemarkInput.value.trim()}"`;
  if (action === '加白') return `${head}\nset security-policy ${row.id} whitelist-comment "${optimizeWhitelistInput.value.trim()}"`;
  return `${head}\n# 暂无命令模板`;
}

const optimizeShowCommandArea = computed(() => {
  const a = optimizeSelectedAction.value;
  return ['删除', '移动', '启用', '启用日志', '合并'].includes(a);
});

function onToggleDeleteRefs() {
  optimizeDeleteRefsLocked.value = false;
  optimizeDeleteRefsMsg.value = '';
  if (!optimizeDeleteRefs.value) return;
  const rst = validateDeleteReferences();
  if (!rst.ok) {
    optimizeDeleteRefs.value = false;
    optimizeDeleteRefsLocked.value = true;
    optimizeDeleteRefsMsg.value = `对象${rst.objectName}已被引用不支持删除！`;
    ElMessage.warning(optimizeDeleteRefsMsg.value);
  }
}

function confirmRemark() {
  const val = optimizeRemarkInput.value.trim();
  if (!val) {
    ElMessage.warning('请输入备注内容');
    return;
  }
  optimizeGeneratedCommand.value = buildOptimizeCommand('备注');
  optimizeConfigSummary.value = `备注已更新：${val}`;
}

function saveWhitelist() {
  const val = optimizeWhitelistInput.value.trim();
  if (!val) {
    ElMessage.warning('请输入加白备注');
    return;
  }
  optimizeWhitelistSaved.value = true;
  optimizeGeneratedCommand.value = buildOptimizeCommand('加白');
  optimizeConfigSummary.value = `加白备注已保存：${val}（已锁定不可编辑）`;
}

function ensureCommandReady() {
  if (optimizeShowCommandArea.value) {
    optimizeGeneratedCommand.value = buildOptimizeCommand(optimizeSelectedAction.value);
    return true;
  }
  if (optimizeSelectedAction.value === '收敛') {
    if (!optimizeGeneratedCommand.value) {
      ElMessage.warning('请先确认收敛配置');
      return false;
    }
    return true;
  }
  if (optimizeSelectedAction.value === '备注') {
    if (!optimizeGeneratedCommand.value) {
      ElMessage.warning('请先确认备注内容');
      return false;
    }
    return true;
  }
  if (optimizeSelectedAction.value === '加白') {
    if (!optimizeGeneratedCommand.value) {
      ElMessage.warning('请先保存加白备注');
      return false;
    }
    return true;
  }
  return false;
}

function directDispatchOptimize() {
  if (!ensureCommandReady()) return;
  optimizeVisible.value = false;
  ElMessage.info('下发执行中请稍后...');
  setTimeout(() => {
    ElMessage.info('下发结果校验中请稍后...');
    setTimeout(() => {
      const ok = Math.random() > 0.2;
      if (ok) {
        ElMessage.success('下发成功！');
      } else {
        ElMessage.error('下发失败！');
      }
      ElMessage.info('已记录到开通明细（占位）');
    }, 900);
  }, 800);
}

function ticketDispatchOptimize() {
  if (!ensureCommandReady()) return;
  optimizeVisible.value = false;
  ElMessage.info('已进入工单下发流程（占位）');
}

function showOriginalConfig(row: PolicyRow | null, titlePrefix: string) {
  if (!row) return;
  optimizeOriginalConfigTitle.value = `${titlePrefix}原始配置`;
  optimizeOriginalConfigContent.value = [
    `policy id ${row.id}`,
    `name ${row.name}`,
    `source-zone ${row.srcZone}`,
    `destination-zone ${row.dstZone}`,
    `source ${row.srcIp.join(',') || 'any'}`,
    `destination ${row.dstIp.join(',') || 'any'}`,
    `service ${row.service.join(',') || 'any'}`,
    `action ${row.action}`,
    `status ${row.enabled ? 'enable' : 'disable'}`,
    `priority ${row.priority}`,
  ].join('\n');
  optimizeOriginalConfigVisible.value = true;
}

function downloadOptimizeOriginalConfig() {
  const content = optimizeOriginalConfigContent.value.trim();
  if (!content) {
    ElMessage.warning('当前无可下载的原始配置');
    return;
  }
  const safeTitle = (optimizeOriginalConfigTitle.value || '原始配置').replace(/[\\/:*?"<>|]/g, '-');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeTitle}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

const allDeviceOptions = computed(() => {
  const devs: Array<{ value: string; label: string }> = [];
  for (const p of mockPolicies) {
    if (p.deviceId && p.deviceName && !devs.some((d) => d.value === p.deviceId)) {
      devs.push({ value: p.deviceId, label: `${p.deviceName}${p.deviceIp ? ` (${p.deviceIp})` : ''}` });
    }
  }
  return devs;
});

function buildConfigCommandText(row: PolicyRow): string {
  return `rule permit${row.action === 'allow' ? '' : ' deny'} tcp source ${(row.srcZone || 'any')} ${(row.srcIp && row.srcIp[0]) || 'any'} destination ${(row.dstZone || 'any')} ${(row.dstIp && row.dstIp[0]) || 'any'} service ${(row.service && row.service[0]) || 'any'}`;
}

function openConfigCompare() {
  if (selectedRows.value.length !== 2) return;
  configCompareRows.value = [...selectedRows.value];
  configCompareVisible.value = true;
}

function onConfigFileChange(file: any) {
  if (file?.raw) {
    configImportFiles.value = [...configImportFiles.value, file.raw];
  }
}

function confirmConfigImport() {
  ElMessage.info(`配置导入已提交（占位）：${configImportDeviceIds.value.length} 个防火墙，${configImportFiles.value.length} 个文件`);
  configImportVisible.value = false;
}

function confirmConfigDownload() {
  if (!configDownloadDevices.value.length) {
    ElMessage.warning('请至少选择一个防火墙');
    return;
  }
  ElMessage.info(`配置下载已触发（占位）：${configDownloadDevices.value.length} 个防火墙`);
  configDownloadVisible.value = false;
}

function openOptimizeDialog(row: PolicyRow, preferredType?: string) {
  optimizeDialogRow.value = row;
  optimizeMaximized.value = true;
  const currentTypes = optimizeTagsDisplay(row);
  optimizeSelectedType.value = preferredType && currentTypes.includes(preferredType)
    ? preferredType
    : currentTypes[0] ?? '';
  chooseDefaultAction();
  resetOptimizeLowerPanel();
  optimizeConverge.analyze();
  optimizeGeneratedCommand.value = optimizeShowCommandArea.value
    ? buildOptimizeCommand(optimizeSelectedAction.value)
    : '';
  // 必须在最后设置 optimizeVisible，确保之前的初始化已完成
  optimizeVisible.value = true;
}
// 档案格式：业务标签(逗号)｜业务员系统｜用途｜申请人｜负责人｜工单号｜执行人/日期。专线来自 row.lines 不存档案。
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
function buildArchiveString(p: { businessTags: string[]; business: string; purpose: string; applicant: string; owner: string; ticket: string; executorDate: string }) {
  const tags = p.businessTags.join(',');
  const core = [p.business, p.purpose, p.applicant, p.owner, p.ticket, p.executorDate];
  const prefix = tags ? `${tags}｜` : '';
  return prefix + core.join('｜');
}
function formatArchiveDisplay(row: PolicyRow) {
  const parsed = parseArchive(row.archive || '');
  const tagsStr = parsed.businessTags.join('，');
  const core = [parsed.business, parsed.purpose, parsed.applicant, parsed.owner, parsed.ticket, parsed.executorDate].filter(Boolean).join('｜');
  const linesStr = (row.lines || []).join('，');
  const remarkStr = (row.remark || '').trim();
  const groupStr = row.policyGroupTitle || '';
  const parts: string[] = [];
  if (tagsStr) parts.push(tagsStr);
  if (core) parts.push(core);
  if (linesStr) parts.push(linesStr);
  if (remarkStr) parts.push(`备注：${remarkStr}`);
  if (groupStr) parts.push(`策略组：${groupStr}`);
  return parts.join(' | ') || '';
}

const archiveEditVisible = ref(false);
const archiveEditRow = ref<PolicyRow | null>(null);
const archiveForm = ref({
  businessTags: [] as BusinessTagItem[],
  business: '',
  purpose: '',
  applicant: '',
  owner: '',
  ticket: '',
  executorDate: '',
});
const archiveWorkOrderInfo = ref('');
const archiveBusinessTagPopoverVisible = ref(false);
const archiveAddTagVisible = ref(false);
const archiveNewTagName = ref('');
const businessTagListForEdit = ref<BusinessTagItem[]>([]);
const archiveSelectedTagIds = ref<string[]>([]);

function displayTagsShort(tags: BusinessTagItem[], max = 2) {
  if (!tags.length) return '';
  if (tags.length <= max) return tags.map((t) => t.name).join('，');
  return tags.slice(0, max).map((t) => t.name).join('，') + ` +${tags.length - max}`;
}

function openArchiveEdit(row: PolicyRow) {
  archiveEditRow.value = row;
  const parsed = parseArchive(row.archive || '');
  businessTagListForEdit.value = [...mockBusinessTagList];
  const tagNames = parsed.businessTags;
  archiveSelectedTagIds.value = businessTagListForEdit.value.filter((t) => tagNames.includes(t.name)).map((t) => t.id);
  const selectedTags = businessTagListForEdit.value.filter((t) => archiveSelectedTagIds.value.includes(t.id));
  archiveForm.value = {
    businessTags: selectedTags,
    business: parsed.business,
    purpose: parsed.purpose,
    applicant: parsed.applicant,
    owner: parsed.owner,
    ticket: parsed.ticket,
    executorDate: parsed.executorDate,
  };
  archiveWorkOrderInfo.value = [parsed.business, parsed.purpose, parsed.applicant, parsed.owner, parsed.ticket, parsed.executorDate].filter(Boolean).join('｜');
  archiveBusinessTagPopoverVisible.value = false;
  archiveAddTagVisible.value = false;
  archiveNewTagName.value = '';
  archiveEditVisible.value = true;
}
watch(archiveSelectedTagIds, (ids) => {
  archiveForm.value.businessTags = businessTagListForEdit.value.filter((t) => ids.includes(t.id));
}, { deep: true });
function saveArchiveAddTag() {
  const name = archiveNewTagName.value.trim();
  if (!name) {
    ElMessage.warning('标签名称必填');
    return;
  }
  const newTag: BusinessTagItem = {
    id: `tag-new-${Date.now()}`,
    name,
    createdAt: new Date().toLocaleString('zh-CN'),
    createdBy: '当前用户',
  };
  businessTagListForEdit.value = [...businessTagListForEdit.value, newTag];
  archiveSelectedTagIds.value = [...archiveSelectedTagIds.value, newTag.id];
  archiveForm.value.businessTags = [...archiveForm.value.businessTags, newTag];
  archiveAddTagVisible.value = false;
  archiveNewTagName.value = '';
  ElMessage.success('已添加标签');
}
function saveArchiveEdit() {
  const row = archiveEditRow.value;
  if (!row) return;
  const parts = archiveWorkOrderInfo.value.split('｜');
  const tagNames = archiveForm.value.businessTags.map((t) => t.name);
  row.archive = buildArchiveString({
    businessTags: tagNames,
    business: parts[0] || '',
    purpose: parts[1] || '',
    applicant: parts[2] || '',
    owner: parts[3] || '',
    ticket: parts[4] || '',
    executorDate: parts[5] || '',
  });
  archiveEditVisible.value = false;
}

const archiveEditBatchVisible = ref(false);
const archiveBatchPolicies = ref<PolicyRow[]>([]);
const archiveBatchPolicyIds = ref<string[]>([]);
const archiveBatchPolicyPopoverVisible = ref(false);
const archiveBatchForm = ref({
  businessTags: [] as BusinessTagItem[],
  business: '',
  purpose: '',
  applicant: '',
  owner: '',
  ticket: '',
  executorDate: '',
});
const archiveBatchWorkOrderInfo = ref('');
const archiveBatchSelectedTagIds = ref<string[]>([]);
const archiveBatchTagList = ref<BusinessTagItem[]>([]);
const archiveBatchTagPopoverVisible = ref(false);
const archiveBatchPolicyTableRef = ref<InstanceType<typeof ElTable> | null>(null);

function displayPoliciesShort(policies: PolicyRow[], max = 2) {
  if (!policies.length) return '';
  if (policies.length <= max) return policies.map((p) => p.name).join('，');
  return policies.slice(0, max).map((p) => p.name).join('，') + ` +${policies.length - max}`;
}

watch(archiveBatchPolicyPopoverVisible, (visible) => {
  if (visible && archiveBatchPolicyIds.value.length) {
    nextTick(() => {
      const tbl = archiveBatchPolicyTableRef.value;
      if (tbl) {
        tableData.value.forEach((r) => {
          tbl.toggleRowSelection(r, archiveBatchPolicyIds.value.includes(r.id));
        });
      }
    });
  }
});
function onArchiveBatchPolicyChange(rows: PolicyRow[]) {
  archiveBatchPolicies.value = rows;
  archiveBatchPolicyIds.value = rows.map((r) => r.id);
}
watch(archiveBatchSelectedTagIds, (ids) => {
  archiveBatchForm.value.businessTags = archiveBatchTagList.value.filter((t) => ids.includes(t.id));
}, { deep: true });
function saveArchiveEditBatch() {
  const policies = archiveBatchPolicies.value;
  if (!policies.length) {
    ElMessage.warning('请选择策略');
    return;
  }
  const f = archiveBatchForm.value;
  const tagNames = f.businessTags.map((t) => t.name);
  const parts = archiveBatchWorkOrderInfo.value.split('｜');
  const woBusiness = parts[0] || '';
  const woPurpose = parts[1] || '';
  const woApplicant = parts[2] || '';
  const woOwner = parts[3] || '';
  const woTicket = parts[4] || '';
  const woExecutorDate = parts[5] || '';
  policies.forEach((row) => {
    const parsed = parseArchive(row.archive || '');
    const updates = {
      businessTags: tagNames.length ? tagNames : parsed.businessTags,
      business: woBusiness || parsed.business,
      purpose: woPurpose || parsed.purpose,
      applicant: woApplicant || parsed.applicant,
      owner: woOwner || parsed.owner,
      ticket: woTicket || parsed.ticket,
      executorDate: woExecutorDate || parsed.executorDate,
    };
    row.archive = buildArchiveString(updates);
  });
  ElMessage.success('档案已更新');
  archiveEditBatchVisible.value = false;
}
const tagEditVisible = ref(false);
const expireExportVisible = ref(false);

const closePolicyVisible = ref(false);

function confirmClosePolicy() {
  ElMessage.info(`关闭策略提交（占位）：${selectedRows.value.length} 条策略`);
  closePolicyVisible.value = false;
}

const tagEditPolicies = ref<PolicyRow[]>([]);
const tagEditPolicyIds = ref<string[]>([]);
const tagEditTagIds = ref<string[]>([]);
const tagEditPolicyPopoverVisible = ref(false);
const tagEditTagPopoverVisible = ref(false);
const tagListForEdit = computed(() =>
  Object.entries(tagStats.value.business).map(([name]) => ({ id: name, name, remark: '' }))
);
const tagEditPolicyDisplay = computed(() =>
  tagEditPolicies.value.map((r) => r.name).join('，')
);
const tagEditTagDisplay = computed(() =>
  tagEditTagIds.value
    .map((id) => tagListForEdit.value.find((t) => t.id === id)?.name ?? id)
    .join('，')
);
watch(tagEditPolicyPopoverVisible, (visible) => {
  if (visible && tagEditPolicyIds.value.length) {
    nextTick(() => {
      const tbl = tagEditPolicyTableRef.value;
      if (tbl) {
        tableData.value.forEach((r) => {
          tbl.toggleRowSelection(r, tagEditPolicyIds.value.includes(r.id));
        });
      }
    });
  }
});
function saveTagEdit() {
  ElMessage.info('保存成功（占位）');
  tagEditVisible.value = false;
}
function cancelTagEdit() {
  tagEditVisible.value = false;
}
const tagEditPolicyTableRef = ref<InstanceType<typeof ElTable> | null>(null);
function onTagEditPolicySelectionChange(rows: PolicyRow[]) {
  tagEditPolicies.value = rows;
  tagEditPolicyIds.value = rows.map((r) => r.id);
}

const natDialogVisible = ref(false);
const natDialogData = ref<{
  type: 'snat' | 'dnat';
  rules: PolicyRow['snatRules'] | PolicyRow['dnatRules'];
  title: string;
} | null>(null);
const natSelectedRules = ref<NatRule[]>([]);
function openNatDialog(row: PolicyRow, type: 'snat' | 'dnat') {
  const rules = type === 'snat' ? row.snatRules : row.dnatRules;
  if (!rules?.length) return;
  natDialogData.value = {
    type,
    rules,
    title: type === 'snat' ? '源NAT关联信息' : '目的NAT关联信息',
  };
  natDialogVisible.value = true;
}
function onNatSelectionChange(rows: NatRule[]) {
  natSelectedRules.value = rows;
}

// ====== 命中分析弹窗逻辑 ======

/** 命中分析数据 */
const hitAnalysisData = ref<HitAnalysisData | null>(null);
/** 命中分析数据缓存：key=row.id，确保列表与弹窗使用同一份 HitAnalysisData */
const hitAnalysisCache = new Map<string, HitAnalysisData>();

/** 命中排序字段：最近命中时间 / 命中次数 */
type HitSortField = 'lastHitTime' | 'hitCount';

/** 排序字段选项（命中分析弹窗 / 下载报告弹窗共用） */
const HIT_SORT_FIELD_OPTIONS: Array<{ value: HitSortField; label: string }> = [
  { value: 'lastHitTime', label: '最近命中时间' },
  { value: 'hitCount', label: '命中次数' },
];

/** 命中分析弹窗排序字段（默认最近命中时间） */
const hitAnalysisSortField = ref<HitSortField>('lastHitTime');

/** 按排序字段排序命中统计项：最近命中时间 / 命中次数，均倒序 */
function sortHitStatItems(items: HitStatItem[], field: HitSortField): HitStatItem[] {
  return [...items].sort((a, b) =>
    field === 'hitCount' ? b.hitCount - a.hitCount : (b.lastHitTime || '').localeCompare(a.lastHitTime || ''),
  );
}

/** 按排序字段排序策略访问记录：最近命中时间对应最后命中时间 / 命中次数，均倒序 */
function sortAccessList(records: PolicyAccessRecord[], field: HitSortField): PolicyAccessRecord[] {
  return [...records].sort((a, b) =>
    field === 'hitCount' ? b.count - a.count : (b.lastTime || '').localeCompare(a.lastTime || ''),
  );
}

/** 命中分析弹窗按排序字段排序后的数据（仅影响表格展示顺序，不影响饼图与统计口径） */
const sortedHitAnalysisData = computed<HitAnalysisData | null>(() => {
  const data = hitAnalysisData.value;
  if (!data) return null;
  return {
    ...data,
    srcIpHits: sortHitStatItems(data.srcIpHits, hitAnalysisSortField.value),
    dstIpHits: sortHitStatItems(data.dstIpHits, hitAnalysisSortField.value),
    dstPortHits: sortHitStatItems(data.dstPortHits, hitAnalysisSortField.value),
    accessList: sortAccessList(data.accessList, hitAnalysisSortField.value),
  };
});

/** 趋势图时间范围 */
const trendTimeStart = ref('');
const trendTimeEnd = ref('');
const trendTimeQuickKey = ref<string>('7d');
const trendDateRange = ref<[Date, Date] | null>(null);
/** 全部快捷时间选项（用于弹窗内） */
const allTrendTimeOptions = [
  { value: '5min', label: '最近5分钟' },
  { value: '1h', label: '最近1小时' },
  { value: '24h', label: '最近24小时' },
  { value: 'today', label: '今日' },
  { value: 'yesterday', label: '昨天' },
  { value: '7d', label: '最近7天' },
  { value: '1m', label: '最近1个月' },
  { value: '3m', label: '最近3个月' },
  { value: '6m', label: '最近6个月' },
  { value: '1y', label: '最近1年' },
  { value: 'custom', label: '自定义' },
];
/** 顶部 Tab 快捷时间 — 对齐策略收敛弹窗 */
const trendTimeOptions = [
  { value: 'today', label: '今日' },
  { value: '7d', label: '最近7天' },
  { value: '1m', label: '最近1个月' },
  { value: '3m', label: '最近3个月' },
  { value: '6m', label: '最近6个月' },
  { value: '1y', label: '最近1年' },
  { value: 'custom', label: '自定义' },
];

/** 时间选择弹窗可见 */
const trendTimePickerVisible = ref(false);

function applyTrendTimeQuick(key: string) {
  trendTimeQuickKey.value = key;
  trendTimePickerVisible.value = false;
  if (key === 'custom') {
    trendTimePickerVisible.value = true;
    return;
  }
  const now = Date.now();
  const dayMs = 86400000;
  let startOffset = 7 * dayMs;
  switch (key) {
    case '5min': startOffset = 5 * 60 * 1000; break;
    case '1h': startOffset = 60 * 60 * 1000; break;
    case '24h': startOffset = dayMs; break;
    case 'today': startOffset = dayMs - (now % dayMs); break;
    case 'yesterday': startOffset = (now % dayMs) + dayMs; break;
    case '7d': startOffset = 7 * dayMs; break;
    case '1m': startOffset = 30 * dayMs; break;
    case '3m': startOffset = 90 * dayMs; break;
    case '6m': startOffset = 180 * dayMs; break;
    case '1y': startOffset = 365 * dayMs; break;
    default: return;
  }
  const end = new Date(now);
  const start = new Date(now - startOffset);
  trendTimeStart.value = formatTrendTime(start);
  trendTimeEnd.value = formatTrendTime(end);
  trendDateRange.value = [start, end];
  renderTrendChart();
}
function formatTrendTime(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}
function onPickerConfirm() {
  if (trendDateRange.value && trendDateRange.value[0] && trendDateRange.value[1]) {
    onTrendDateRangeChange(trendDateRange.value);
  }
  trendTimePickerVisible.value = false;
}
function onTrendDateRangeChange(val: [Date, Date] | null) {
  if (!val || !val[0] || !val[1]) return;
  trendTimeQuickKey.value = '';
  trendTimeStart.value = formatTrendTime(val[0]);
  trendTimeEnd.value = formatTrendTime(val[1]);
  renderTrendChart();
}

/** 对象内成员合并连续 IP 段（一个 IP 一行，连续 IP 自动合并占一行） */
function mergeConsecutiveIps(ips: string[]): string[] {
  const pure: Array<{ n: number; ip: string }> = [];
  const others: string[] = [];
  for (const ip of ips) {
    const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (m) pure.push({ n: ((+m[1]! * 256 + +m[2]!) * 256 + +m[3]!) * 256 + +m[4]!, ip });
    else others.push(ip);
  }
  pure.sort((a, b) => a.n - b.n);
  const out: string[] = [];
  let i = 0;
  while (i < pure.length) {
    const start = i;
    while (i + 1 < pure.length && pure[i + 1]!.n === pure[i]!.n + 1) i += 1;
    if (i === start) out.push(pure[start]!.ip);
    else out.push(`${pure[start]!.ip}-${pure[i]!.ip}`);
    i += 1;
  }
  out.push(...others);
  return out;
}

/** 原始源/目的/端口信息行（对象平铺 + 直接元素，供命中分析弹窗区块展示） */
function rawSideLines(kind: 'src' | 'dst' | 'port'): string[] {
  const row = hitAnalysisRowData.value;
  if (!row) return [];
  const lines: string[] = [];
  if (kind === 'port') {
    const svcObj = (row as any).serviceObjectDetails ?? {};
    for (const svc of row.service ?? []) {
      const details = svcObj[svc];
      if (details && details.length > 0) {
        lines.push(`- ${svc}：`);
        for (const d of details) lines.push(`    ${d}`);
      } else {
        lines.push(`- ${svc}`);
      }
    }
    return lines;
  }
  const items = kind === 'src' ? (row.srcIp ?? []) : (row.dstIp ?? []);
  const objMap = kind === 'src' ? (row.srcIpObjectIps ?? {}) : (row.dstIpObjectIps ?? {});
  for (const item of items) {
    const members = objMap[item];
    if (members && members.length > 0) {
      lines.push(`- ${item}：`);
      for (const seg of mergeConsecutiveIps(members)) lines.push(`    ${seg}`);
    } else {
      lines.push(`- ${item}`);
    }
  }
  return lines;
}
const rawSrcLines = computed(() => rawSideLines('src'));
const rawDstLines = computed(() => rawSideLines('dst'));
const rawPortLines = computed(() => rawSideLines('port'));
/** 标题行单行回显（多个逗号隔开，超出省略，hover 展示多行平铺浮窗） */
const rawSrcInline = computed(() => (hitAnalysisRowData.value?.srcIp ?? []).join('，'));
const rawDstInline = computed(() => (hitAnalysisRowData.value?.dstIp ?? []).join('，'));
const rawPortInline = computed(() => (hitAnalysisRowData.value?.service ?? []).join('，'));

/** 基于收敛引擎的命中率计算结果（命中分析弹窗各区块使用） */
const computedHitRates = computed<HitRateResult | null>(() => {
  if (!hitAnalysisRowData.value || !hitAnalysisData.value) return null;
  return calculateHitRates(hitAnalysisRowData.value, hitAnalysisData.value);
});

/** 将引擎计算的命中率同步回列表行，保持列表与弹窗数据一致 */
watch(computedHitRates, (rates) => {
  if (rates && hitAnalysisRowData.value) {
    hitAnalysisRowData.value.hitPolicyRate = rates.overallRate;
    hitAnalysisRowData.value.hitCount = rates.totalHitCount;
    hitAnalysisRowData.value.hitSrcRate = rates.src.rate ?? undefined;
    hitAnalysisRowData.value.hitDstRate = rates.dst.rate ?? undefined;
    hitAnalysisRowData.value.hitSvcRate = rates.port.rate ?? undefined;
  }
}, { immediate: false });

/** 打开收敛弹窗（从命中分析工具栏触发，已移除；改为各区块按钮/操作栏触发） */
function openHitConverge(type: ConvergeTabType) {
  if (!hitAnalysisRowData.value) return;
  hitConvergeRowData.value = hitAnalysisRowData.value;
  activeConvergeTab.value = type;
  convergePolicyName.value = `${hitConvergeRowData.value.name ?? hitConvergeRowData.value.id ?? ''}${CONVERGE_SUFFIX}`;

  // 根据入口类型设置收敛勾选项默认值
  if (type === 'policy') {
    convergeSrcFormat.value = 'mask';
    convergeDstFormat.value = 'mask';
    convergePortChecked.value = true;
  } else if (type === 'srcIp') {
    convergeSrcFormat.value = 'mask';
    convergeDstFormat.value = 'none';
    convergePortChecked.value = false;
  } else if (type === 'dstIp') {
    convergeSrcFormat.value = 'none';
    convergeDstFormat.value = 'mask';
    convergePortChecked.value = false;
  } else {
    convergeSrcFormat.value = 'none';
    convergeDstFormat.value = 'none';
    convergePortChecked.value = true;
  }

  // 确保命中分析数据已加载，优先从缓存获取
  if (!hitAnalysisData.value && hitConvergeRowData.value.id) {
    hitAnalysisData.value = hitAnalysisCache.get(hitConvergeRowData.value.id) ?? generateHitAnalysisData(hitConvergeRowData.value);
  }
  if (!hitAnalysisData.value) return;

  // 同步命中分析弹窗选中的时间到策略收敛弹窗
  const timeMap: Record<string, 'today' | '7d' | '1m' | '3m' | '6m' | '1y' | 'custom'> = {
    today: 'today',
    '7d': '7d', '1m': '1m', '3m': '3m', '6m': '6m', '1y': '1y', 'custom': 'custom',
  };
  if (trendTimeQuickKey.value && timeMap[trendTimeQuickKey.value]) {
    convergeTimeRange.value = timeMap[trendTimeQuickKey.value]!;
  } else if (trendDateRange.value && trendDateRange.value[0] && trendDateRange.value[1]) {
    convergeTimeRange.value = 'custom';
    convergeCustomRange.value = [formatDateStr(trendDateRange.value[0]), formatDateStr(trendDateRange.value[1])];
  }

  // 同步执行收敛分析，确保弹窗打开时数据已就绪
  onConvergeAnalyze();

  hitConvergeVisible.value = true;
  nextTick(() => syncConvergePanelHeight());
  // 等弹窗动画完成后再次同步
  setTimeout(() => syncConvergePanelHeight(), 300);
  // 将当前选中的收敛区块滚动到可见区域
  nextTick(() => {
    const activeBlock = document.querySelector('.hit-converge-block.is-active');
    if (activeBlock) {
      activeBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

/** 收敛分析：基于策略配置 + 命中清单生成收敛结果 */
function onConvergeAnalyze() {
  if (!hitConvergeRowData.value) return;
  // 兜底：若命中分析数据仍未加载，优先从缓存获取
  if (!hitAnalysisData.value && hitConvergeRowData.value.id) {
    hitAnalysisData.value = hitAnalysisCache.get(hitConvergeRowData.value.id) ?? generateHitAnalysisData(hitConvergeRowData.value);
  }
  if (!hitAnalysisData.value) return;
  const row = hitConvergeRowData.value;
  const hitData = hitAnalysisData.value;

  // 使用收敛引擎计算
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
  // 初始化可编辑对象名称、地址、引用对象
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
  // 保底：如果端口可用对象为空，从原始配置行数据中提取服务对象
  if (convergePortAvailableObjects.value.length === 0 && row.service) {
    const svcDetails = (row as any).serviceObjectDetails as Record<string, string[]> | undefined;
    if (svcDetails) {
      convergePortAvailableObjects.value = Object.keys(svcDetails);
      // 同时将全命中服务对象加入引用
      if (convergePortRefObjects.value.length === 0) {
        const hitPorts = (convergeData.value?.convergedDstPort || '').split(',').map(s => s.trim());
        for (const objName of convergePortAvailableObjects.value) {
          const ports = svcDetails[objName] || [];
          const allHit = ports.every(p => {
            const portOnly = p.replace(/^(TCP|UDP|ICMP)_/i, '');
            return hitPorts.includes(portOnly) || hitPorts.includes(p);
          });
          if (allHit) convergePortRefObjects.value.push(objName);
        }
      }
    }
  }

  // ====== v4.0: 构建逐行收敛数据 ======
  const suffix = CONVERGE_SUFFIX;
  // 源IP逐行数据
  if (result.srcDimension) {
    const dim = result.srcDimension;
    const rows: ConvergeRowData[] = [];
    // 非对象聚合行
    if (dim.nonObjectItem) {
      const ni = dim.nonObjectItem;
      const defaultAction = getDefaultConvergeAction(false, ni.hitStatus);
      const objName = computeObjectName(defaultAction, false, ni.originalValue, ni.hitValues, suffix);
      const convVal = computeConvergedValue(defaultAction, false, ni.originalValue, ni.hitValues);
      rows.push({
        originalValue: ni.originalValue,
        isObject: false,
        unhitValues: ni.unhitValues || [],
        hitValues: ni.hitValues,
        hitStatus: ni.hitStatus,
        convergeAction: defaultAction,
        availableActions: computeAvailableActions(false, ni.hitStatus),
        newObjectName: objName.name,
        objectNameEditable: objName.editable,
        convergedValue: convVal.value,
        convergedValueEditable: convVal.editable,
      });
    }
    // 对象行
    for (const item of dim.items) {
      const defaultAction = getDefaultConvergeAction(true, item.hitStatus);
      const objName = computeObjectName(defaultAction, true, item.originalValue, item.hitValues, suffix);
      const convVal = computeConvergedValue(defaultAction, true, item.originalValue, item.hitValues);
      rows.push({
        originalValue: item.originalValue,
        isObject: true,
        unhitValues: item.unhitValues || [],
        hitValues: item.hitValues,
        hitStatus: item.hitStatus,
        convergeAction: defaultAction,
        availableActions: computeAvailableActions(true, item.hitStatus),
        newObjectName: objName.name,
        objectNameEditable: objName.editable,
        convergedValue: convVal.value,
        convergedValueEditable: convVal.editable,
      });
    }
    // 排序：部分命中 > 整体命中 > 未命中
    const sortW = { partial: 0, full: 1, none: 2 } as Record<string, number>;
    rows.sort((a, b) => (sortW[a.hitStatus] ?? 0) - (sortW[b.hitStatus] ?? 0));
    convergeSrcRows.value = rows;
  } else {
    convergeSrcRows.value = [];
  }
  // 目的IP逐行数据
  if (result.dstDimension) {
    const dim = result.dstDimension;
    const rows: ConvergeRowData[] = [];
    if (dim.nonObjectItem) {
      const ni = dim.nonObjectItem;
      const defaultAction = getDefaultConvergeAction(false, ni.hitStatus);
      const objName = computeObjectName(defaultAction, false, ni.originalValue, ni.hitValues, suffix);
      const convVal = computeConvergedValue(defaultAction, false, ni.originalValue, ni.hitValues);
      rows.push({
        originalValue: ni.originalValue,
        isObject: false,
        unhitValues: ni.unhitValues || [],
        hitValues: ni.hitValues,
        hitStatus: ni.hitStatus,
        convergeAction: defaultAction,
        availableActions: computeAvailableActions(false, ni.hitStatus),
        newObjectName: objName.name,
        objectNameEditable: objName.editable,
        convergedValue: convVal.value,
        convergedValueEditable: convVal.editable,
      });
    }
    for (const item of dim.items) {
      const defaultAction = getDefaultConvergeAction(true, item.hitStatus);
      const objName = computeObjectName(defaultAction, true, item.originalValue, item.hitValues, suffix);
      const convVal = computeConvergedValue(defaultAction, true, item.originalValue, item.hitValues);
      rows.push({
        originalValue: item.originalValue,
        isObject: true,
        unhitValues: item.unhitValues || [],
        hitValues: item.hitValues,
        hitStatus: item.hitStatus,
        convergeAction: defaultAction,
        availableActions: computeAvailableActions(true, item.hitStatus),
        newObjectName: objName.name,
        objectNameEditable: objName.editable,
        convergedValue: convVal.value,
        convergedValueEditable: convVal.editable,
      });
    }
    const sortW = { partial: 0, full: 1, none: 2 } as Record<string, number>;
    rows.sort((a, b) => (sortW[a.hitStatus] ?? 0) - (sortW[b.hitStatus] ?? 0));
    convergeDstRows.value = rows;
  } else {
    convergeDstRows.value = [];
  }
  // 目的端口逐行数据
  // v4.0: 即使 portDimension 无数据（如 portEnabled=false），也尝试从策略原始端口配置构建行
  if (result.portDimension) {
    const dim = result.portDimension;
    const rows: ConvergeRowData[] = [];
    if (dim.nonObjectItem) {
      const ni = dim.nonObjectItem;
      const defaultAction = getDefaultConvergeAction(false, ni.hitStatus);
      const objName = computeObjectName(defaultAction, false, ni.originalValue, ni.hitValues, suffix);
      const convVal = computeConvergedValue(defaultAction, false, ni.originalValue, ni.hitValues);
      rows.push({
        originalValue: ni.originalValue,
        isObject: false,
        unhitValues: ni.unhitValues || [],
        hitValues: ni.hitValues,
        hitStatus: ni.hitStatus,
        convergeAction: defaultAction,
        availableActions: computeAvailableActions(false, ni.hitStatus),
        newObjectName: objName.name,
        objectNameEditable: objName.editable,
        convergedValue: convVal.value,
        convergedValueEditable: convVal.editable,
      });
    }
    for (const item of dim.items) {
      const defaultAction = getDefaultConvergeAction(true, item.hitStatus);
      const objName = computeObjectName(defaultAction, true, item.originalValue, item.hitValues, suffix);
      const convVal = computeConvergedValue(defaultAction, true, item.originalValue, item.hitValues);
      rows.push({
        originalValue: item.originalValue,
        isObject: true,
        unhitValues: item.unhitValues || [],
        hitValues: item.hitValues,
        hitStatus: item.hitStatus,
        convergeAction: defaultAction,
        availableActions: computeAvailableActions(true, item.hitStatus),
        newObjectName: objName.name,
        objectNameEditable: objName.editable,
        convergedValue: convVal.value,
        convergedValueEditable: convVal.editable,
      });
    }
    // v4.0 保底：若引擎未生成端口行数据（如 portEnabled=false），从策略原始端口配置构建基础行
    if (rows.length === 0 && row.service && row.service.length > 0) {
      const svcDetails = (row as any).serviceObjectDetails as Record<string, string[]> | undefined;
      for (const svc of row.service) {
        const isObj = !!(svcDetails && svcDetails[svc]);
        const hitStatus: 'full' | 'partial' | 'none' = convergePortChecked.value ? 'none' : 'none';
        rows.push({
          originalValue: svc,
          isObject: isObj,
          unhitValues: isObj && svcDetails ? (svcDetails[svc] || []) : [svc],
          hitValues: [],
          hitStatus,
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
    convergePortRows.value = rows;
  } else {
    convergePortRows.value = [];
  }

  convergeAnalyzed.value = true;
  generateConvergeCommand();
  // 同步左右面板高度
  nextTick(() => syncConvergePanelHeight());
  setTimeout(() => syncConvergePanelHeight(), 200);
}

function syncConvergePanelHeight() {
  const right = document.querySelector<HTMLElement>('.hit-converge-right');
  const left = document.querySelector<HTMLElement>('.hit-converge-left');
  if (!right || !left) return;
  left.style.removeProperty('height');
  right.style.removeProperty('height');
  requestAnimationFrame(() => {
    const targetH = Math.max(right.offsetHeight, left.offsetHeight, left.scrollHeight);
    left.style.setProperty('height', targetH + 'px', 'important');
    right.style.setProperty('height', targetH + 'px', 'important');
  });
}

/** 选中某个收敛模块（点击各区块的「收敛xxx」按钮） */
/** 确定收敛：根据勾选项生成组合收敛命令 */
/** 生成收敛配置命令 */
function generateConvergeCommand() {
  if (!hitConvergeRowData.value) return;
  const row = hitConvergeRowData.value;
  const tab = activeConvergeTab.value;
  const timeLabel: Record<string, string> = { '7d': '最近7天', '1m': '最近1个月', '3m': '最近3个月', '6m': '最近6个月', '1y': '最近1年', custom: '自定义' };
  const modeLabel = convergeMode.value === 'addHit' ? '新增策略' : '修改策略';
  const isAdd = convergeMode.value === 'addHit';
  const ruleName = convergePolicyName.value.trim() || `${row.name}${CONVERGE_SUFFIX}`;

  let cmd = `# ${tab === 'policy' ? '策略' : tab === 'srcIp' ? '源IP' : tab === 'dstIp' ? '目的IP' : '目的端口'}收敛配置命令\n`;
  cmd += `# 策略: ${row.name} (${row.id})\n`;
  cmd += `# rule name: ${ruleName}\n`;
  cmd += `# 采集时间范围: ${timeLabel[convergeTimeRange.value]}`;
  if (convergeTimeRange.value === 'custom' && convergeCustomRange.value) {
    cmd += ` (${convergeCustomRange.value[0]} ~ ${convergeCustomRange.value[1]})`;
  }
  cmd += `\n# 收敛方式: ${modeLabel}\n\n`;

  // ====== v4.0: 基于逐行收敛数据生成命令 ======
  const buildDimensionCmd = (dimRows: ConvergeRowData[], dimName: string, format: string) => {
    let dimCmd = '';
    let hasAnyAction = false;
    // IP格式辅助：按掩码时转为CIDR格式
    const fmtIp = (raw: string) => {
      if (!raw || raw === '—') return raw;
      const ips = raw.split(',').map(s => s.trim()).filter(Boolean);
      return format === 'mask' ? compactIpMask(ips) : ips.join(',');
    };

    for (const r of dimRows) {
      const action = r.convergeAction;

      // 跳过无需操作的行
      if (action === 'noConverge' || action === 'keepIp' || action === 'keepObject') {
        if (action === 'keepObject' && r.isObject && r.hitStatus === 'full') {
          dimCmd += `# 保持对象「${r.originalValue}」不变（全部命中，引用原始对象）\n`;
          dimCmd += `converge ${dimName} keep-object --policy-id ${row.id} --object "${r.originalValue}"\n\n`;
          hasAnyAction = true;
        }
        continue;
      }

      if (isAdd) {
        // 新增策略模式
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
        // 修改策略模式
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

  if (tab === 'policy') {
    // 综合命令：汇总各维度
    cmd += `# === 源IP收敛 ===\n`;
    cmd += buildDimensionCmd(convergeSrcRows.value, 'source-ip', convergeSrcFormat.value);
    cmd += `# === 目的IP收敛 ===\n`;
    cmd += buildDimensionCmd(convergeDstRows.value, 'dest-ip', convergeDstFormat.value);
    cmd += `# === 目的端口收敛 ===\n`;
    cmd += buildDimensionCmd(convergePortRows.value, 'dest-port', convergePortChecked.value ? 'mask' : 'none');
  } else if (tab === 'srcIp') {
    cmd += buildDimensionCmd(convergeSrcRows.value, 'source-ip', convergeSrcFormat.value);
  } else if (tab === 'dstIp') {
    cmd += buildDimensionCmd(convergeDstRows.value, 'dest-ip', convergeDstFormat.value);
  } else {
    cmd += buildDimensionCmd(convergePortRows.value, 'dest-port', convergePortChecked.value ? 'mask' : 'none');
  }

  cmd += `\n`;
  // rule name 继承收敛策略名称，统一注入到每条 converge 命令
  cmd = cmd.replace(/--policy-id\s+\S+/g, (m) => `${m} --rule-name "${ruleName}"`);
  convergeCommand.value = cmd;
}

/** 复制收敛命令 */
async function onCopyConvergeCmd() {
  try {
    await navigator.clipboard.writeText(convergeCommand.value);
    ElMessage.success('命令已复制');
  } catch {
    ElMessage.error('复制失败');
  }
}

/** 下载收敛命令 */
function onDownloadConvergeCmd() {
  const blob = new Blob([convergeCommand.value], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `converge-cmd-${hitConvergeRowData.value?.id ?? 'cmd'}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const newChangeStore = useNewChangeOpenManageStore();
const router = useRouter();

/** 工单下发：收敛动作针对单条策略，创建策略收敛工单并进入审批流程 */
function onTicketDispatch() {
  const row = hitConvergeRowData.value;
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
  void router.push('/new-change/open-approval');
}

/** 直接下发 */
async function onDirectDispatch() {
  if (!convergeCommand.value.trim()) {
    ElMessage.warning('请先生成收敛配置命令');
    return;
  }
  isDispatching.value = true;
  // 模拟下发延迟
  await new Promise(resolve => setTimeout(resolve, 2000));
  isDispatching.value = false;
  ElMessage.success('下发成功');
  hitConvergeVisible.value = false;
}
/** 下载报告勾选项 key */
type ReportDownloadKey = 'srcIp' | 'dstIp' | 'dstPort' | 'policy';

/** 下载报告弹窗可见 */
const reportDownloadVisible = ref(false);
/** 已勾选的下载内容（多选） */
const reportDownloadKeys = ref<ReportDownloadKey[]>([]);
/** 下载报告弹窗时间范围（value-format 字符串，默认回显外层选中时间） */
const reportTimeRange = ref<[string, string] | null>(null);
/** 下载报告弹窗排序字段（默认最近命中时间） */
const reportSortField = ref<HitSortField>('lastHitTime');
/** 报告导出中 */
const reportDownloading = ref(false);
/** 下载内容选项：与命中分析弹窗区块一一对应 */
const reportDownloadOptions: Array<{ key: ReportDownloadKey; label: string; sheetName: string }> = [
  { key: 'srcIp', label: '源IP命中信息', sheetName: '源IP命中信息' },
  { key: 'dstIp', label: '目的IP命中信息', sheetName: '目的IP命中信息' },
  { key: 'dstPort', label: '目的端口命中信息', sheetName: '目的端口命中信息' },
  { key: 'policy', label: '策略命中信息', sheetName: '策略命中信息' },
];

/** xlsx 模块按需加载 */
let xlsxModulePromise: Promise<typeof import('xlsx')> | null = null;
function loadXlsx() {
  if (!xlsxModulePromise) xlsxModulePromise = import('xlsx');
  return xlsxModulePromise;
}

/** 资产 store（下载报告 IP 画像字段取值） */
const assetStore = useAssetInventoryStore();

/** 下载报告 IP 画像字段（资产名称与资产组） */
interface IpPortraitRow {
  asset: string;
  assetGroup: string;
}

/** 解析单 IP 的画像字段（口径与 IP 画像浮窗一致；支持 IP:端口 自动剥端口） */
function ipPortraitOf(ip: string): IpPortraitRow {
  const single = extractSingleIps(ip)[0] ?? ip;
  const asset = assetStore.matchIp(single);
  const enr = assetStore.getEnrichment(single);
  return {
    asset: enr?.assetName ?? asset?.name ?? '',
    assetGroup: enr?.assetGroup ?? asset?.assetGroup ?? '',
  };
}

/** 时间字符串补齐秒（"YYYY-MM-DD HH:mm" -> "YYYY-MM-DD HH:mm:00"），保证字典序可比较 */
function padTimeStr(t: string): string {
  return t.length === 16 ? `${t}:00` : t;
}

/** 判断时间是否落在 [start, end] 区间（含边界，字典序比较） */
function timeInRange(t: string, start: string, end: string): boolean {
  const tt = padTimeStr(t);
  return tt >= padTimeStr(start) && tt <= padTimeStr(end);
}

/** 按所选时间段过滤命中分析数据：排行按最近命中时间，访问记录按时间交集 */
function filterHitAnalysisByRange(data: HitAnalysisData, start: string, end: string): HitAnalysisData {
  if (!start || !end) return data;
  return {
    ...data,
    srcIpHits: data.srcIpHits.filter((i) => timeInRange(i.lastHitTime, start, end)),
    dstIpHits: data.dstIpHits.filter((i) => timeInRange(i.lastHitTime, start, end)),
    dstPortHits: data.dstPortHits.filter((i) => timeInRange(i.lastHitTime, start, end)),
    accessList: data.accessList.filter((r) => padTimeStr(r.firstTime) <= padTimeStr(end) && padTimeStr(r.lastTime) >= padTimeStr(start)),
  };
}

/** 打开下载报告弹窗：默认全选，时间范围回显外层选中时间 */
function openReportDownloadDialog() {
  if (!hitAnalysisRowData.value || !hitAnalysisData.value) {
    ElMessage.warning('暂无可下载的报告数据');
    return;
  }
  reportDownloadKeys.value = reportDownloadOptions.map((o) => o.key);
  reportTimeRange.value =
    trendTimeStart.value && trendTimeEnd.value ? [trendTimeStart.value, trendTimeEnd.value] : null;
  reportSortField.value = 'lastHitTime';
  reportDownloadVisible.value = true;
}

/** 构建单个 sheet 的行数据（含表头；空数据补一行「暂无数据」） */
function buildReportSheetRows(key: ReportDownloadKey, data: HitAnalysisData): (string | number)[][] {
  const emptyRow = (width: number): (string | number)[] => ['暂无数据', ...Array(width - 1).fill('')];
  switch (key) {
    case 'srcIp': {
      const header = ['序号', '源IP', '命中次数', '最近命中时间', '源IP资产', '源IP所属项目'];
      const body = data.srcIpHits.map((i, idx) => {
        const src = ipPortraitOf(i.name);
        return [
          idx + 1, i.name, i.hitCount, i.lastHitTime,
          src.asset, src.assetGroup,
        ];
      });
      return [header, ...(body.length > 0 ? body : [emptyRow(header.length)])];
    }
    case 'dstIp': {
      const header = ['序号', '目的IP', '命中次数', '最近命中时间', '目的IP资产', '目的IP所属项目'];
      const body = data.dstIpHits.map((i, idx) => {
        const dst = ipPortraitOf(i.name);
        return [
          idx + 1, i.name, i.hitCount, i.lastHitTime,
          dst.asset, dst.assetGroup,
        ];
      });
      return [header, ...(body.length > 0 ? body : [emptyRow(header.length)])];
    }
    case 'dstPort': {
      const header = ['序号', '目的端口', '命中次数', '最近命中时间'];
      const body = data.dstPortHits.map((i, idx) => [idx + 1, i.name, i.hitCount, i.lastHitTime]);
      return [header, ...(body.length > 0 ? body : [emptyRow(header.length)])];
    }
    case 'policy': {
      const header = [
        '序号', '源IP', '目的IP', '端口', '协议', 'snat', 'dnat', '首次命中时间', '最后命中时间', '命中次数',
        '源IP资产', '源IP所属项目', '目的IP资产', '目的IP所属项目', 'snat资产', 'snat所属项目', 'dnat资产', 'dnat所属项目',
      ];
      const body = data.accessList.map((r, idx) => {
        const base = [idx + 1, r.srcIp, r.dstIp, r.dstPort, r.protocol, r.natSrcIp, r.transformDest, r.firstTime, r.lastTime, r.count];
        const src = ipPortraitOf(r.srcIp);
        const dst = ipPortraitOf(r.dstIp);
        const snat = ipPortraitOf(r.natSrcIp);
        const dnat = ipPortraitOf(r.transformDest);
        return [
          ...base,
          src.asset, src.assetGroup, dst.asset, dst.assetGroup, snat.asset, snat.assetGroup, dnat.asset, dnat.assetGroup,
        ];
      });
      return [header, ...(body.length > 0 ? body : [emptyRow(header.length)])];
    }
  }
}

/** 确认下载：按勾选项与所选时间段生成单个 xlsx，每个勾选项一个 sheet */
async function confirmReportDownload() {
  const row = hitAnalysisRowData.value;
  const data = hitAnalysisData.value;
  if (!row || !data) return;
  const selected = reportDownloadOptions.filter((o) => reportDownloadKeys.value.includes(o.key));
  if (selected.length === 0) {
    ElMessage.warning('请至少勾选一项下载内容');
    return;
  }
  if (!reportTimeRange.value || !reportTimeRange.value[0] || !reportTimeRange.value[1]) {
    ElMessage.warning('请选择时间范围');
    return;
  }
  const [start, end] = reportTimeRange.value;
  reportDownloading.value = true;
  try {
    const XLSX = await loadXlsx();
    const wb = XLSX.utils.book_new();
    const filtered = filterHitAnalysisByRange(data, start, end);
    // 按所选排序字段对导出数据排序（最近命中时间 / 命中次数）
    const sorted: HitAnalysisData = {
      ...filtered,
      srcIpHits: sortHitStatItems(filtered.srcIpHits, reportSortField.value),
      dstIpHits: sortHitStatItems(filtered.dstIpHits, reportSortField.value),
      dstPortHits: sortHitStatItems(filtered.dstPortHits, reportSortField.value),
      accessList: sortAccessList(filtered.accessList, reportSortField.value),
    };
    // 预取导出涉及的 IP 画像数据，保证画像列有值
    const portraitIps = new Set<string>();
    for (const opt of selected) {
      if (opt.key === 'srcIp') sorted.srcIpHits.forEach((i) => portraitIps.add(i.name));
      else if (opt.key === 'dstIp') sorted.dstIpHits.forEach((i) => portraitIps.add(i.name));
      else if (opt.key === 'policy') {
        sorted.accessList.forEach((r) => {
          portraitIps.add(r.srcIp);
          portraitIps.add(r.dstIp);
        });
      }
    }
    await assetStore.fetchEnrichments([...portraitIps]);
    for (const opt of selected) {
      const ws = XLSX.utils.aoa_to_sheet(buildReportSheetRows(opt.key, sorted));
      XLSX.utils.book_append_sheet(wb, ws, opt.sheetName);
    }
    const startDate = start.slice(0, 10);
    const endDate = end.slice(0, 10);
    const range = startDate !== endDate ? `${startDate}~${endDate}` : startDate;
    const safeName = (row.name ?? row.id ?? '命中分析报告').replace(/[\\/:*?"<>|]/g, '_');
    XLSX.writeFile(wb, `${safeName}-命中分析报告-${range}.xlsx`);
    reportDownloadVisible.value = false;
    ElMessage.success('报告已下载');
  } catch {
    ElMessage.error('报告下载失败，请重试');
  } finally {
    reportDownloading.value = false;
  }
}

/** 图表实例 */
let trendChartInstance: echarts.ECharts | null = null;
let srcPieChartInstance: echarts.ECharts | null = null;
let dstPieChartInstance: echarts.ECharts | null = null;
let portPieChartInstance: echarts.ECharts | null = null;
/** 饼图展开/收起状态（源IP / 目的IP / 目的端口） */
const srcPieExpanded = ref(true);
const dstPieExpanded = ref(true);
const portPieExpanded = ref(true);
/** 饼图前10/后10切换（源IP / 目的IP / 目的端口） */
const srcPieRange = ref<'top' | 'bottom'>('top');
const dstPieRange = ref<'top' | 'bottom'>('top');
const portPieRange = ref<'top' | 'bottom'>('top');

watch(hitAnalysisVisible, (val) => {
  if (val && hitAnalysisRowData.value) {
    // 优先使用预计算的缓存数据，确保与列表一致
    const rowId = hitAnalysisRowData.value.id;
    hitAnalysisData.value = hitAnalysisCache.get(rowId) ?? generateHitAnalysisData(hitAnalysisRowData.value);
    hitAnalysisSortField.value = 'lastHitTime';
    applyTrendTimeQuick('7d');
    nextTick(() => {
      renderAllCharts();
    });
  } else {
    hitAnalysisData.value = null;
    reportDownloadVisible.value = false;
    disposeAllCharts();
  }
});

// 更新频率切换时重绘趋势图
watch(updateFrequency, () => {
  if (hitAnalysisVisible.value) renderTrendChart();
});


function formatTrendPointDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const base = `${d.getFullYear()}-${mm}-${dd}`;
  if (updateFrequency.value === '24h') return base;
  if (updateFrequency.value === '30min') return `${base} ${hh}:${mi}`;
  return `${base} ${hh}:00`;
}

/** 根据更新频率与所选时间范围生成趋势点（命中趋势 X 轴按刷新频率刻度） */
function getTrendDataByRange(): HitTrendPoint[] {
  const now = Date.now();
  const startMs = trendTimeStart.value ? new Date(trendTimeStart.value.replace(' ', 'T')).getTime() : now - 7 * 86400000;
  const endMs = trendTimeEnd.value ? new Date(trendTimeEnd.value.replace(' ', 'T')).getTime() : now;
  const step = UPDATE_FREQUENCY_MS[updateFrequency.value] ?? 86400000;
  const points: HitTrendPoint[] = [];
  for (let t = startMs; t <= endMs; t += step) {
    const d = new Date(t);
    const rand = (n: number) => {
      const x = Math.sin(t / 1000 + n * 7) * 10000;
      return x - Math.floor(x);
    };
    points.push({
      date: formatTrendPointDate(d),
      count: Math.floor(rand(1) * 200) + 10,
      policyRate: +(rand(2) * 20 + 45).toFixed(1),
      srcRate: +(rand(3) * 20 + 40).toFixed(1),
      dstRate: +(rand(4) * 20 + 38).toFixed(1),
      portRate: +(rand(5) * 20 + 42).toFixed(1),
      svcRate: +(rand(6) * 10 + 3).toFixed(1),
    });
  }
  return points;
}

function renderTrendChart() {
  if (!trendChartInstance) return;
  const data = getTrendDataByRange();
  const dates = data.map((d) => d.date.slice(5));
  const colors = ['#4880F3', '#12E4CA', '#FFBE10', '#F35C3C', '#5F6E94', '#9466EF'];
  trendChartInstance.setOption({
    tooltip: { trigger: 'axis' },
    legend: {
      data: ['命中次数', '策略命中率', '源IP命中率', '目的IP命中率', '目的端口命中率'],
      top: 0,
      left: 'center',
      textStyle: { fontSize: 10 },
    },
    grid: { left: 48, right: 48, top: 32, bottom: 28 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLabel: { fontSize: 10, rotate: dates.length > 10 ? 45 : 0 },
    },
    yAxis: [
      { type: 'value', name: '命中次数', minInterval: 1, nameTextStyle: { fontSize: 10 } },
      { type: 'value', name: '命中率(%)', min: 0, max: 100, nameTextStyle: { fontSize: 10 }, splitLine: { show: false } },
    ],
    series: [
      {
        name: '命中次数',
        type: 'bar',
        data: data.map((d) => d.count),
        itemStyle: { color: colors[0] },
        barMaxWidth: 20,
      },
      { name: '策略命中率', type: 'line', yAxisIndex: 1, data: data.map((d) => d.policyRate), smooth: true, lineStyle: { color: colors[1], width: 2 }, itemStyle: { color: colors[1] } },
      { name: '源IP命中率', type: 'line', yAxisIndex: 1, data: data.map((d) => d.srcRate), smooth: true, lineStyle: { color: colors[2], width: 2 }, itemStyle: { color: colors[2] } },
      { name: '目的IP命中率', type: 'line', yAxisIndex: 1, data: data.map((d) => d.dstRate), smooth: true, lineStyle: { color: colors[3], width: 2 }, itemStyle: { color: colors[3] } },
      { name: '目的端口命中率', type: 'line', yAxisIndex: 1, data: data.map((d) => d.portRate), smooth: true, lineStyle: { color: colors[4], width: 2 }, itemStyle: { color: colors[4] } },
    ],
  });
}

function renderPieChart(domId: string, items: HitStatItem[], range: 'top' | 'bottom' = 'top'): echarts.ECharts | null {
  const dom = document.getElementById(domId);
  if (!dom) return null;
  const inst = echarts.init(dom);
  const sorted = [...items].sort((a, b) => b.hitCount - a.hitCount);
  const top = (range === 'top' ? sorted.slice(0, 10) : sorted.slice(-10)).map((i) => ({ name: i.name, value: i.hitCount }));
  const restCount = (range === 'top' ? sorted.slice(10) : sorted.slice(0, -10)).reduce((sum, i) => sum + i.hitCount, 0);
  if (restCount > 0) top.push({ name: '其他', value: restCount });
  inst.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { show: false },
    series: [
      {
        type: 'pie',
        radius: ['32%', '62%'],
        center: ['50%', '50%'],
        data: top,
        label: { fontSize: 10, formatter: '{b}\n{d}%' },
        itemStyle: { borderColor: '#fff', borderWidth: 1 },
      },
    ],
  });
  return inst;
}

function renderAllCharts() {
  disposeAllCharts();

  const trendDom = document.getElementById('hit-analysis-trend-chart');
  if (trendDom) {
    trendChartInstance = echarts.init(trendDom);
    renderTrendChart();
  }

  const data = hitAnalysisData.value;
  srcPieChartInstance = renderPieChart('hit-analysis-src-pie', data?.srcIpHits ?? [], srcPieRange.value);
  dstPieChartInstance = renderPieChart('hit-analysis-dst-pie', data?.dstIpHits ?? [], dstPieRange.value);
  portPieChartInstance = renderPieChart('hit-analysis-dst-port-pie', data?.dstPortHits ?? [], portPieRange.value);
}

function disposeAllCharts() {
  if (trendChartInstance) { trendChartInstance.dispose(); trendChartInstance = null; }
  if (srcPieChartInstance) { srcPieChartInstance.dispose(); srcPieChartInstance = null; }
  if (dstPieChartInstance) { dstPieChartInstance.dispose(); dstPieChartInstance = null; }
  if (portPieChartInstance) { portPieChartInstance.dispose(); portPieChartInstance = null; }
}

/** 按维度重渲染单个饼图（收起后 DOM 被移除，展开需重新初始化） */
function renderPieInstance(kind: 'src' | 'dst' | 'port') {
  const data = hitAnalysisData.value;
  if (kind === 'src') {
    if (srcPieChartInstance) { srcPieChartInstance.dispose(); srcPieChartInstance = null; }
    srcPieChartInstance = renderPieChart('hit-analysis-src-pie', data?.srcIpHits ?? [], srcPieRange.value);
  } else if (kind === 'dst') {
    if (dstPieChartInstance) { dstPieChartInstance.dispose(); dstPieChartInstance = null; }
    dstPieChartInstance = renderPieChart('hit-analysis-dst-pie', data?.dstIpHits ?? [], dstPieRange.value);
  } else {
    if (portPieChartInstance) { portPieChartInstance.dispose(); portPieChartInstance = null; }
    portPieChartInstance = renderPieChart('hit-analysis-dst-port-pie', data?.dstPortHits ?? [], portPieRange.value);
  }
}

// 饼图重新展开时 DOM 重新创建，需在 nextTick 后重绘图表
watch(srcPieExpanded, (v) => { if (v) nextTick(() => renderPieInstance('src')); });
watch(dstPieExpanded, (v) => { if (v) nextTick(() => renderPieInstance('dst')); });
watch(portPieExpanded, (v) => { if (v) nextTick(() => renderPieInstance('port')); });
// 前10/后10 切换时重绘饼图
watch(srcPieRange, () => { if (srcPieExpanded.value) renderPieInstance('src'); });
watch(dstPieRange, () => { if (dstPieExpanded.value) renderPieInstance('dst'); });
watch(portPieRange, () => { if (portPieExpanded.value) renderPieInstance('port'); });

// 初始加载
loadCommonSearches();
doSearch({ skipEmptyCheck: true });
</script>

<template>
  <PageHeader variant="simple" title="命中分析">
    <template #breadcrumb>
      <nav class="ph-bc-default" aria-label="breadcrumb">
        <a class="ph-bc-link">首页</a>
        <span class="ph-bc-sep">/</span>
        <a class="ph-bc-link">策略分析</a>
        <span class="ph-bc-sep">/</span>
        <span class="ph-bc-current">命中分析</span>
      </nav>
    </template>
    <template #actions>
      <ElDropdown trigger="click" @command="(cmd: string) => { if (cmd === 'hit-settings') hitSettingsVisible = true }">
        <ElButton size="small">
          页面管理<ElIcon style="margin-left:4px"><ArrowDown /></ElIcon>
        </ElButton>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem command="hit-settings">命中设置</ElDropdownItem>
          </ElDropdownMenu>
        </template>
      </ElDropdown>
      <PageHeaderDocIcon @click="openPageDoc" />
    </template>
  </PageHeader>
  <PageContent class="security-policy-page">
    <DeviceTreeLayoutShell
      class="security-policy-layout"
      storage-key="security-policy.device-tree-shell"
      :tree-width="260"
    >
      <template #tree>
        <DeviceTreeMultiple
          v-model:selected-ids="selectedDeviceIds"
          title="防火墙设备"
          :groups="filteredDeviceGroups"
          :visible-types="['firewall', 'other']"
        >
          <template #device-filter>
            <ElDropdown
              trigger="click"
              @command="(val: string) => { deviceFilterMode = val as 'all' | 'hit-analysis'; selectedDeviceIds = []; }"
            >
              <span class="device-filter-trigger">
                <ElIcon :size="16"><Operation /></ElIcon>
              </span>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="hit-analysis">
                    <span :class="{ 'filter-option-checked': deviceFilterMode === 'hit-analysis' }">
                      <ElIcon v-if="deviceFilterMode === 'hit-analysis'" size="12"><CircleCheckFilled /></ElIcon>
                      <span :class="{ 'filter-option-text': true, 'filter-option-text--checked': deviceFilterMode === 'hit-analysis' }">命中分析设备</span>
                    </span>
                  </ElDropdownItem>
                  <ElDropdownItem command="all">
                    <span :class="{ 'filter-option-checked': deviceFilterMode === 'all' }">
                      <ElIcon v-if="deviceFilterMode === 'all'" size="12"><CircleCheckFilled /></ElIcon>
                      <span :class="{ 'filter-option-text': true, 'filter-option-text--checked': deviceFilterMode === 'all' }">全部设备</span>
                    </span>
                  </ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </template>
        </DeviceTreeMultiple>
      </template>

      <!-- 右侧 -->
      <div class="right-panel">
        <!-- 访问数据采集配置统计概览（多选/全选时展示聚合统计） -->
        <div v-if="!selectedDeviceOverview && deviceCollectionStats" class="collection-overview">
          <div class="collection-overview-stats">
            <span class="collection-stat-item">
              <span class="collection-entry" @click="() => gotoSyslogConfig()">syslog采集 {{ deviceCollectionStats.syslogAbnormal }}台</span>
            </span>
            <span class="collection-stat-divider" />
            <span class="collection-stat-item">
              <span class="collection-entry" @click="() => gotoDataCollectionConfig()">访问数据采集 {{ deviceCollectionStats.dataAbnormal }}台</span>
            </span>
            <span class="collection-stat-divider" />
            <span class="collection-stat-item">
              未配置采集设备<span :class="deviceCollectionStats.noConfig > 0 ? 'stat-num--warn' : 'stat-num--ok'">{{ deviceCollectionStats.noConfig }}</span>台
            </span>
          </div>
          <div class="collection-overview-actions">
            <ElTooltip content="更新命中率" placement="top">
              <ElButton link class="collection-action-btn" @click="onUpdateHitRate">
                <ElIcon><Refresh /></ElIcon>
              </ElButton>
            </ElTooltip>
            <ElTooltip content="清空命中数据" placement="top">
              <ElButton link class="collection-action-btn collection-action-btn--danger" @click="onClearHitData">
                <ElIcon><RefreshRight /></ElIcon>
              </ElButton>
            </ElTooltip>
            <ElTooltip content="重置命中次数" placement="top">
              <ElButton link class="collection-action-btn collection-action-btn--danger" @click="onResetHitCount">
                <ElIcon><Delete /></ElIcon>
              </ElButton>
            </ElTooltip>
          </div>
        </div>
        <!-- 单选设备时展示该设备的采集概述 -->
        <div v-else-if="selectedDeviceOverview" class="collection-overview">
          <div class="collection-overview-stats">
            <span
              class="collection-stat-item"
              :class="{ 'collection-stat-item--clickable': !selectedDeviceOverview.syslogClientIp || selectedDeviceOverview.syslogClientIp === '未配置' }"
              @click="(!selectedDeviceOverview.syslogClientIp || selectedDeviceOverview.syslogClientIp === '未配置') && gotoSyslogConfig()"
            >
              <span class="collection-stat-label collection-stat-label--green">syslog采集：</span>
              <span class="collection-stat-value" :class="{ 'stat-value--unconfig': !selectedDeviceOverview.syslogClientIp || selectedDeviceOverview.syslogClientIp === '未配置' }">{{ selectedDeviceOverview.syslogClientIp }}</span>
            </span>
            <span class="collection-stat-divider" />
            <span
              class="collection-stat-item"
              :class="{ 'collection-stat-item--clickable': !selectedDeviceOverview.accessDataLink || selectedDeviceOverview.accessDataLink === '未配置' }"
              @click="(!selectedDeviceOverview.accessDataLink || selectedDeviceOverview.accessDataLink === '未配置') && gotoDataCollectionConfig()"
            >
              <span class="collection-stat-label collection-stat-label--green">访问数据采集：</span>
              <span class="collection-stat-value" :class="{ 'stat-value--unconfig': !selectedDeviceOverview.accessDataLink || selectedDeviceOverview.accessDataLink === '未配置' }">{{ selectedDeviceOverview.accessDataLink }}</span>
            </span>
            <span class="collection-stat-divider" />
            <span class="collection-stat-item">
              <span class="collection-stat-label">最近命中时间：</span>
              <ElTag
                v-if="selectedDeviceOverview.lastHitTimeDisplay"
                :type="selectedDeviceOverview.lastHitTimeDisplay.isWarning ? 'danger' : undefined"
                effect="plain"
                size="small"
              >{{ selectedDeviceOverview.lastHitTimeDisplay.text }}</ElTag>
              <span v-else class="collection-stat-value">—</span>
            </span>

          </div>
          <div class="collection-overview-device-name">{{ selectedDeviceOverview.deviceName }}</div>
          <div class="collection-overview-actions">
            <ElTooltip content="更新命中率" placement="top">
              <ElButton link class="collection-action-btn" @click="onUpdateHitRate">
                <ElIcon><Refresh /></ElIcon>
              </ElButton>
            </ElTooltip>
            <ElTooltip content="清空命中数据" placement="top">
              <ElButton link class="collection-action-btn collection-action-btn--danger" @click="onClearHitData">
                <ElIcon><RefreshRight /></ElIcon>
              </ElButton>
            </ElTooltip>
            <ElTooltip content="重置命中次数" placement="top">
              <ElButton link class="collection-action-btn collection-action-btn--danger" @click="onResetHitCount">
                <ElIcon><Delete /></ElIcon>
              </ElButton>
            </ElTooltip>
          </div>
        </div>
        <!-- 检索栏：搜索引擎风格；普通/高级明确切换 -->
        <div class="search-bar search-bar--engine">
          <div v-if="searchMode === 'normal'" class="search-normal-wrap">
            <div class="search-row search-row--engine">
              <div class="search-input search-input--engine search-input--segmented">
                <div class="search-mode-icon-inline">
                  <ElTooltip placement="bottom" effect="light" raw-content>
                    <template #content>
                      <div>
                        当前为普通检索，支持 IP 段、端口段检索。<br />
                        点击图标切换高级检索。
                      </div>
                    </template>
                    <ElButton
                      type="default"
                      circle
                      size="small"
                      class="search-mode-toggle-btn"
                      aria-label="切换普通/高级检索"
                      @click="toggleSearchModeIcon"
                    >
                      <ElIcon><Operation /></ElIcon>
                    </ElButton>
                  </ElTooltip>
                </div>
                <ElAutocomplete
                  ref="suggestAutocompleteRef"
                  v-model="normalSearchText"
                  :fetch-suggestions="suggestFetch"
                  :trigger-on-focus="false"
                  :highlight-first-item="false"
                  :debounce="150"
                  value-key="value"
                  clearable
                  class="normal-text-search"
                  popper-class="keyword-suggest-popper"
                  placeholder="输入关键字模糊检索，支持名称、IP、端口、动作等"
                  @select="onSuggestSelect"
                  @keydown.enter="onSuggestEnter"
                >
                  <template #default="{ item }">
                    <div class="keyword-suggest-item">
                      <span class="keyword-suggest-item__field">【{{ item.label }}】</span>
                      <span class="keyword-suggest-item__name">{{ item.name }}</span>
                      <span class="keyword-suggest-item__value" v-html="highlightMatch(item.value, normalSearchText)" />
                    </div>
                  </template>
                </ElAutocomplete>
                <div class="segmented-search__suffix search-suffix search-suffix--compact">
                  <ElTooltip content="清空条件">
                    <span class="search-reset-btn" role="button" tabindex="0" @click="resetSearch">
                      <ElIcon class="search-reset-btn__icon"><Close /></ElIcon>
                    </span>
                  </ElTooltip>
                  <span class="search-suffix-end">
                    <ElTooltip content="收藏当前条件">
                      <ElIcon class="search-icon" @click="saveAsCommon"><Star /></ElIcon>
                    </ElTooltip>
                    <ElButton
                      type="primary"
                      size="small"
                      class="search-submit-btn"
                      :icon="Search"
                      aria-label="搜索"
                      @click="() => doSearch()"
                    />
                  </span>
                </div>
              </div>
            </div>
            <!-- 筛选条件已迁移至下方「筛选」浮窗中 -->
          </div>

          <div v-else class="search-advanced-wrap">
            <!-- 高级模式：同一输入框内展示已添加条件标签 + 当前构建 + 连接词 -->
            <div class="search-row search-row--engine">
              <div class="search-input search-input--engine search-input--advanced">
                <div class="search-mode-icon-inline search-mode-icon-inline--advanced">
                  <ElTooltip placement="bottom" effect="light" raw-content>
                    <template #content>
                      <div>
                        当前为高级检索，支持列表全字段匹配。<br />
                        点击图标切换普通检索。
                      </div>
                    </template>
                    <ElButton
                      type="primary"
                      circle
                      size="small"
                      class="search-mode-toggle-btn"
                      aria-label="切换普通/高级检索"
                      @click="toggleSearchModeIcon"
                    >
                      <ElIcon><Operation /></ElIcon>
                    </ElButton>
                  </ElTooltip>
                </div>
              <div class="search-input__inner search-input__inner--advanced">
                <!-- 已添加 token（条件/连接词/括号） -->
                <template v-for="t in advTokens" :key="t.id">
                  <template v-if="t.type === 'paren'">
                    <span class="adv-inline-chip adv-inline-chip--paren">{{ t.value }}</span>
                  </template>
                  <template v-else-if="t.type === 'connector'">
                    <span class="adv-inline-chip adv-inline-chip--connector">{{ t.value }}</span>
                  </template>
                  <template v-else>
                    <span class="adv-inline-condition">
                      <span class="adv-inline-chip adv-inline-chip--field">{{ t.field.label }}</span>
                      <span class="adv-inline-chip adv-inline-chip--op">{{ t.operator }}</span>
                      <span class="adv-inline-chip adv-inline-chip--value">{{ t.values.join(', ') }}</span>
                    </span>
                    <ElIcon class="adv-inline-remove" @click="advRemoveToken(t.id)"><Close /></ElIcon>
                  </template>
                </template>

                <!-- 单输入框：根据命令阶段显示下拉内容 -->
                <div class="adv-inline-field-wrap">
                  <!-- 当前构建回显：字段 / 操作符（必须回显且可点击切换） -->
                  <span
                    v-if="advCurrentField"
                    class="adv-inline-chip adv-inline-chip--field"
                    @click="advStartFieldEdit"
                    title="点击重新选择字段"
                  >
                    {{ advCurrentField.label }}
                  </span>
                  <span
                    v-if="advCurrentOperator"
                    class="adv-inline-chip adv-inline-chip--op"
                    @click="advStartOperatorEdit"
                    title="点击切换操作符"
                  >
                    {{ advCurrentOperator }}
                  </span>
                  <input
                    v-model="advInput"
                    ref="advInputRef"
                    type="text"
                    class="adv-inline-input"
                    :placeholder="advPlaceholder"
                    @input="advHandleInput"
                    @keydown="advHandleKeydown"
                  />
                  <div v-if="advMenuOpen" class="adv-inline-suggestions">
                    <!-- / 命令列表 -->
                    <template v-if="advPhase === 'command'">
                      <div
                        v-for="(c, idx) in advCommands"
                        :key="c.key"
                        class="adv-inline-option"
                        :class="{ 'is-active': idx === advMenuIndex }"
                        @mousedown.prevent="advSelectCommand(c.key)"
                      >
                        {{ c.label }}
                      </div>
                    </template>
                    <!-- 字段匹配：从 / 选「字段」或「字段」编辑时：顶部搜索 + 全量/过滤列表 -->
                    <template v-else-if="advPhase === 'field' && advFieldFromCommand">
                      <div class="adv-field-panel-search">
                        <ElInput
                          ref="advFieldSearchInputRef"
                          v-model="advFieldPanelSearchKeyword"
                          size="small"
                          placeholder="搜索字段，Enter 过滤并确认选中"
                          @keydown.stop="advFieldSearchKeydown"
                        />
                      </div>
                      <div
                        v-for="(f, idx) in advDisplayedFieldList"
                        :key="f.key"
                        class="adv-inline-option"
                        :class="{ 'is-active': idx === advMenuIndex }"
                        @mousedown.prevent="advSelectField(f)"
                      >
                        {{ f.label }}
                      </div>
                      <div
                        v-if="!advDisplayedFieldList.length"
                        class="adv-inline-option adv-inline-option--empty"
                      >
                        无匹配字段
                      </div>
                    </template>
                    <template v-else-if="advPhase === 'field'">
                      <div
                        v-for="(f, idx) in advFieldSuggestions"
                        :key="f.key"
                        class="adv-inline-option"
                        :class="{ 'is-active': idx === advMenuIndex }"
                        @mousedown.prevent="advSelectField(f)"
                      >
                        {{ f.label }}
                      </div>
                    </template>
                    <!-- 操作符 -->
                    <template v-else-if="advPhase === 'operator'">
                      <div
                        v-for="(op, idx) in availableOperators"
                        :key="op"
                        class="adv-inline-option"
                        :class="{ 'is-active': idx === advMenuIndex }"
                        @mousedown.prevent="advSelectOperator(op)"
                      >
                        {{ op }}
                      </div>
                    </template>
                    <!-- 值（枚举）：平铺换行显示，无勾选符号 -->
                    <template v-else-if="advPhase === 'value' && advValueOptions.length">
                      <div
                        v-for="(v, idx) in advValueOptions"
                        :key="v"
                        class="adv-inline-option"
                        :class="{ 'is-active': idx === advMenuIndex }"
                        @mousedown.prevent.stop="advSelectEnumValue(v)"
                        @click.prevent.stop="advSelectEnumValue(v)"
                      >
                        {{ v }}
                      </div>
                    </template>
                    <!-- 连接词 -->
                    <template v-else-if="advPhase === 'connector'">
                      <div
                        v-for="(v, idx) in ['end', 'and', 'or']"
                        :key="v"
                        class="adv-inline-option"
                        :class="{ 'is-active': idx === advMenuIndex }"
                        @mousedown.prevent="advSelectConnector(v as any)"
                      >
                        {{ v }}
                      </div>
                    </template>
                  </div>
                </div>
              </div>
              <span class="search-input__suffix search-suffix search-suffix--compact">
                <ElTooltip content="清空条件">
                  <span class="search-reset-btn" role="button" tabindex="0" @click="resetSearch">
                    <ElIcon class="search-reset-btn__icon"><Close /></ElIcon>
                  </span>
                </ElTooltip>
                <span class="search-suffix-end">
                  <span class="any-mode-toggle-group">
                    <ElTooltip placement="top" :show-after="200">
                      <template #content>
                        <div class="match-mode-tooltip">
                          <div>不含any：匹配时不将策略中的"any"视为通配，仅精确匹配</div>
                        </div>
                      </template>
                      <span
                        class="any-mode-icon"
                        :class="{ 'is-active': anyMode === 'exclude' }"
                        @click="anyMode = 'exclude'"
                      >
                        <span class="any-icon-strikethrough">any</span>
                      </span>
                    </ElTooltip>
                    <ElTooltip placement="top" :show-after="200">
                      <template #content>
                        <div class="match-mode-tooltip">
                          <div>含any：匹配时将策略中的"any"视为通配，any可匹配任意输入值</div>
                        </div>
                      </template>
                      <span
                        class="any-mode-icon"
                        :class="{ 'is-active': anyMode === 'include', 'is-disabled': anyModeOptionsForUi[1]?.disabled }"
                        @click="!anyModeOptionsForUi[1]?.disabled && (anyMode = 'include')"
                      >
                        <span class="any-icon-text">含any</span>
                      </span>
                    </ElTooltip>
                  </span>
                  <ElTooltip content="收藏当前条件">
                    <ElIcon class="search-icon" @click="saveAsCommon"><Star /></ElIcon>
                  </ElTooltip>
                  <ElTooltip content="搜索" placement="bottom">
                    <ElButton
                      type="primary"
                      size="small"
                      class="search-submit-btn"
                      :icon="Search"
                      aria-label="搜索"
                      @click="() => doSearch()"
                    />
                  </ElTooltip>
                </span>
              </span>
            </div>
            <span class="search-engine-more-spacer" aria-hidden="true" />
            </div>
          </div>

          <div v-if="commonSearches.length" class="common-searches">
            <span class="common-label">收藏条件：</span>
            <div class="common-tags">
              <ElTag
                v-for="c in commonSearches"
                :key="c.id"
                class="common-tag"
                closable
                @close="removeCommon(c.id)"
                @click="applyCommon(c)"
              >
                {{ c.label }}
              </ElTag>
            </div>
          </div>

        </div>

        <!-- 策略筛选 + 标签统计（浮窗选样式） -->
        <div class="tag-stats-section">
          <div class="tag-stats-header">
            <div class="tag-stats-header-left">
              <span class="tag-title">筛选</span>
              <div class="stat-tabs" style="flex:1;">
                <!-- 筛选类别标签（单选，选中后显示子项名称+叉） -->
                <ElPopover
                  v-for="cat in visibleFilterCategories"
                  :key="'filter-' + cat.key"
                  placement="bottom-start"
                  trigger="click"
                  :width="340"
                  popper-class="filter-popover-popper"
                  @show="openFilterPopover(cat.key)"
                >
                  <template #reference>
                    <span
                      class="stat-tab"
                      :class="{ 'has-selection': isFilterCategoryActive(cat.key) }"
                    >
                      <template v-if="isFilterCategoryActive(cat.key)">
                        <span class="stat-tab-selected">{{ getFilterTabLabel(cat) }}</span>
                        <ElIcon class="stat-tab-close-icon" @click.stop="clearSingleFilterCategory(cat.key)"><Close /></ElIcon>
                      </template>
                      <template v-else>
                        {{ cat.label }}
                      </template>
                    </span>
                  </template>
                  <div class="filter-popover-body">
                    <div class="filter-popover-options">
                      <ElTooltip :content="activeFilterTooltipFor(cat.key)" popper-class="tag-stats-tooltip-popper"><ElIcon class="tag-tip filter-popover-inline-tip"><InfoFilled /></ElIcon></ElTooltip>
                      <ElTag
                        v-for="opt in cat.options"
                        :key="opt.key"
                        size="small"
                        class="filter-tag"
                        :type="isDraftFilterSelected(cat.key, opt.key) ? 'primary' : 'info'" :effect="isDraftFilterSelected(cat.key, opt.key) ? 'dark' : 'plain'"
                        @click="draftToggleFilterOption(cat.key, opt.key)"
                      >
                        {{ opt.label }}
                      </ElTag>
                    </div>
                    <div class="filter-popover-footer">
                      <ElButton size="small" @click="resetFilterPopover(cat.key)">重置</ElButton>
                      <ElButton size="small" type="primary" @click="confirmFilterPopover(cat.key)">确定</ElButton>
                    </div>
                  </div>
                </ElPopover>
                <!-- 统计标签（多选，选中后显示计数+叉） -->
                <ElPopover
                  v-for="tab in statTabs"
                  :key="'stat-' + tab.key"
                  placement="bottom-start"
                  trigger="click"
                  :width="360"
                  popper-class="filter-popover-popper"
                  @show="openStatPopover()"
                >
                  <template #reference>
                    <span
                      class="stat-tab"
                      :class="{ 'has-selection': getStatTabSelectedCount(tab.key) > 0 }"
                    >
                      <ElTooltip
                        :content="getStatTabSelectedLabels(tab.key)"
                        :disabled="getStatTabSelectedCount(tab.key) === 0"
                        placement="top"
                      >
                        <span>
                          {{ tab.label }}<template v-if="getStatTabSelectedCount(tab.key) > 0"> +{{ getStatTabSelectedCount(tab.key) }}</template>
                        </span>
                      </ElTooltip>
                      <ElIcon v-if="getStatTabSelectedCount(tab.key) > 0" class="stat-tab-close-icon" @click.stop="clearStatTabCategory(tab.key)"><Close /></ElIcon>
                    </span>
                  </template>
                  <div class="filter-popover-body">
                    <div class="filter-popover-options">
                      <ElTooltip :content="activeStatTooltipFor(tab.key)" popper-class="tag-stats-tooltip-popper"><ElIcon class="tag-tip filter-popover-inline-tip"><InfoFilled /></ElIcon></ElTooltip>
                      <!-- 命中统计子标签 -->
                      <template v-if="tab.key === 'lifecycle'">
                        <ElTag
                          v-for="it in visibleLifecycleEntries"
                          :key="'lc-' + it.key"
                          size="small"
                          class="filter-tag"
                          :type="isDraftTagSelected('lifecycle', it.key) ? 'primary' : 'info'" :effect="isDraftTagSelected('lifecycle', it.key) ? 'dark' : 'plain'"
                          @click="draftToggleTagFilter('lifecycle', it.key, it.label)"
                        >
                          {{ it.label }}
                        </ElTag>
                      </template>
                      <!-- 业务标签 -->
                      <template v-else-if="tab.key === 'business'">
                        <ElTag
                          v-for="it in visibleBusinessEntries"
                          :key="'b-' + it.key"
                          size="small"
                          class="filter-tag"
                          :type="isDraftTagSelected('business', it.key) ? 'primary' : 'info'" :effect="isDraftTagSelected('business', it.key) ? 'dark' : 'plain'"
                          @click="draftToggleTagFilter('business', it.key, it.label)"
                        >
                          {{ it.label }}
                        </ElTag>
                      </template>
                      <!-- 策略组标签 -->
                      <template v-else-if="tab.key === 'policyGroup'">
                        <ElTag
                          v-for="it in policyGroupEntries"
                          :key="'pg-' + it.label"
                          size="small"
                          class="filter-tag"
                          :type="isDraftTagSelected('policyGroup', it.label) ? 'primary' : 'info'" :effect="isDraftTagSelected('policyGroup', it.label) ? 'dark' : 'plain'"
                          @click="draftToggleTagFilter('policyGroup', it.label, it.label)"
                        >
                          {{ it.label }}
                        </ElTag>
                      </template>
                      <!-- 虚系统标签 -->
                      <template v-else-if="tab.key === 'vsys'">
                        <ElTag
                          v-for="it in vsysEntries"
                          :key="'vsys-' + it.label"
                          size="small"
                          class="filter-tag"
                          :type="isDraftTagSelected('vsys', it.label) ? 'primary' : 'info'" :effect="isDraftTagSelected('vsys', it.label) ? 'dark' : 'plain'"
                          @click="draftToggleTagFilter('vsys', it.label, it.label)"
                        >
                          {{ it.label }}
                        </ElTag>
                      </template>
                      <!-- 其他大类 -->
                      <template v-else>
                        <template v-if="tab.key === 'statusAttr'">
                          <ElTag
                            v-for="it in visibleStatusAttrEntries"
                            :key="'sa-' + it.key"
                            size="small"
                            class="filter-tag"
                            :type="isDraftTagSelected('statusAttr', it.key) ? 'primary' : 'info'" :effect="isDraftTagSelected('statusAttr', it.key) ? 'dark' : 'plain'"
                            @click="draftToggleTagFilter('statusAttr', it.key, it.label)"
                          >
                            {{ it.label }}
                          </ElTag>
                        </template>
                        <template v-else-if="tab.key === 'risk'">
                          <ElTag
                            v-for="it in riskFlatEntries"
                            :key="'risk-' + it.key"
                            size="small"
                            class="filter-tag"
                            :type="isDraftTagSelected('risk', it.key) ? 'primary' : 'info'" :effect="isDraftTagSelected('risk', it.key) ? 'dark' : 'plain'"
                            @click="draftToggleTagFilter('risk', it.key, it.label)"
                          >
                            {{ it.label }}
                          </ElTag>
                        </template>
                        <template v-else>
                          <ElTag
                            v-for="it in (tab.key === 'quality' ? visibleQualityEntries : visibleRiskEntries)"
                            :key="tab.key + '-' + it.key"
                            size="small"
                            class="filter-tag"
                            :type="isDraftTagSelected(tab.key, it.key) ? 'primary' : 'info'" :effect="isDraftTagSelected(tab.key, it.key) ? 'dark' : 'plain'"
                            @click="draftToggleTagFilter(tab.key, it.key, it.label)"
                          >
                            {{ it.label }}
                          </ElTag>
                        </template>
                      </template>
                    </div>
                    <div class="filter-popover-footer">
                      <ElButton size="small" @click="resetStatPopover()">重置</ElButton>
                      <ElButton size="small" type="primary" @click="confirmStatPopover()">确定</ElButton>
                    </div>
                  </div>
                </ElPopover>
              </div>
            </div>
          </div>
        </div>

        <!-- 标签过滤设置 -->
        <ElDialog v-model="tagSettingVisible" title="标签过滤设置" width="600px">
          <div class="tag-setting-body">
            <div class="tag-setting-group">
              <ElCheckbox v-model="lifecycleCategoryEnabled" class="tag-setting-category-master">
                显示「命中统计」大类
              </ElCheckbox>
              <ElCheckboxGroup v-model="lifecycleVisibleKeys" :disabled="!lifecycleCategoryEnabled">
                <ElCheckbox v-for="k in LIFECYCLE_KEYS" :key="'sl-' + k" :label="k">
                  {{ LIFECYCLE_LABELS[k] ?? k }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
            <div class="tag-setting-group">
              <ElCheckbox v-model="statusAttrCategoryEnabled" class="tag-setting-category-master">
                显示「状态/属性」大类
              </ElCheckbox>
              <ElCheckboxGroup v-model="statusAttrVisibleKeys" :disabled="!statusAttrCategoryEnabled">
                <ElCheckbox v-for="k in STATUS_ATTR_KEYS" :key="'sa-' + k" :label="k">
                  {{ STATUS_ATTR_LABELS[k] ?? k }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
            <div class="tag-setting-group">
              <ElCheckbox v-model="qualityCategoryEnabled" class="tag-setting-category-master">
                显示「策略质量」大类
              </ElCheckbox>
              <ElCheckboxGroup v-model="qualityVisibleKeys" :disabled="!qualityCategoryEnabled">
                <ElCheckbox v-for="k in Object.keys(QUALITY_LABELS)" :key="'sq-' + k" :label="k">
                  {{ QUALITY_LABELS[k] }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
            <div class="tag-setting-group">
              <ElCheckbox v-model="riskCategoryEnabled" class="tag-setting-category-master">
                显示「风险与合规」大类
              </ElCheckbox>
              <ElCheckboxGroup v-model="riskVisibleKeys" :disabled="!riskCategoryEnabled">
                <ElCheckbox v-for="k in Object.keys(tagStats.risk || {})" :key="'sr-' + k" :label="k">
                  {{ RISK_LABELS[k] ?? k }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
            <div class="tag-setting-group">
              <ElCheckbox v-model="businessCategoryEnabled" class="tag-setting-category-master">
                显示「业务标签」大类
              </ElCheckbox>
              <ElCheckboxGroup
                v-model="businessVisibleKeys"
                :max="10"
                :disabled="!businessCategoryEnabled"
              >
                <ElCheckbox v-for="k in Object.keys(tagStats.business)" :key="'sb-' + k" :label="k">
                  {{ k }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
          </div>
        </ElDialog>

        <!-- 命中设置弹窗 -->
        <ElDialog v-model="hitSettingsVisible" title="命中设置" width="520px">
          <div class="hit-settings-content">
            <!-- 命中率范围 -->
            <div class="hit-settings-field">
              <div class="hit-settings-label">命中率范围</div>
              <div class="hit-slider-wrap">
                <div class="hit-slider-bg">
                  <div
                    class="hit-slider-segment hit-slider-segment--low"
                    :style="{ width: hitRateRange[0] + '%' }"
                  />
                  <div
                    class="hit-slider-segment hit-slider-segment--mid"
                    :style="{ width: (hitRateRange[1] - hitRateRange[0]) + '%' }"
                  />
                  <div
                    class="hit-slider-segment hit-slider-segment--high"
                    :style="{ width: (100 - hitRateRange[1]) + '%' }"
                  />
                </div>
                <ElSlider
                  v-model="hitRateRange"
                  range
                  :min="0"
                  :max="100"
                  :step="1"
                  :format-tooltip="(v: number) => `${v}%`"
                  :show-tooltip="true"
                />
                <div class="hit-slider-labels">
                  <span class="hit-slider-label">0%</span>
                  <span class="hit-slider-label hit-slider-label--low">低命中{{ hitRateRange[0] }}%</span>
                  <span class="hit-slider-label hit-slider-label--mid">中等命中{{ hitRateRange[1] }}%</span>
                  <span class="hit-slider-label">100%</span>
                </div>
              </div>
            </div>
            <!-- 命中统计周期 -->
            <div class="hit-settings-field">
              <div class="hit-settings-label">
                命中统计周期
                <ElTooltip content="统计周期n天内的策略命中，超过该周期的命中不做命中统计" placement="top" :show-after="200">
                  <ElIcon class="hit-settings-tip"><InfoFilled /></ElIcon>
                </ElTooltip>
              </div>
              <div class="hit-settings-row">
                <ElInputNumber v-model="statPeriodDays" :min="1" :max="365" controls-position="right" style="width: 140px;" />
                <span class="hit-settings-unit">天</span>
              </div>
            </div>
            <!-- 更新频率 -->
            <div class="hit-settings-field">
              <div class="hit-settings-label">更新频率</div>
              <div class="hit-settings-row">
                <ElRadioGroup v-model="updateFrequency" size="small">
                  <ElRadioButton v-for="opt in updateFrequencyOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</ElRadioButton>
                </ElRadioGroup>
              </div>
            </div>
          </div>
          <template #footer>
            <ElButton @click="hitSettingsVisible = false">关闭</ElButton>
          </template>
        </ElDialog>

        <!-- 列表区域：铺满空白，仅表格内部出现滚动条 -->
        <div class="table-area" v-loading="loading">
          <div class="table-wrap">
            <div class="table-toolbar">
              <ElTooltip content="导出" placement="top">
              <ElDropdown trigger="click">
                <ElButton type="primary" size="small"><ElIcon><Download /></ElIcon></ElButton>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem @click="handleExportPolicies('all')">全部</ElDropdownItem>
                    <ElDropdownItem @click="handleExportPolicies('selected')">选中</ElDropdownItem>
                    <ElDropdownItem @click="handleExportPolicies('current')">当前页</ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
              </ElTooltip>
              <ElTooltip content="查看命令" placement="top">
                <ElButton type="primary" size="small" @click="batchCommandVisible = true"><ElIcon><Tickets /></ElIcon></ElButton>
              </ElTooltip>

              <div class="table-toolbar__right">
                <TableSortSettingPopover :api="sortSettings" />
                <span class="column-setting-icon" title="列设置" @click="columnSettingVisible = true">
                  <ElIcon :size="18"><SetUp /></ElIcon>
                </span>
              </div>
            </div>
            <div class="policy-table-container" ref="policyTableContainerRef">
              <ElTable
                class="hit-analysis-table"
                :data="paginatedTableData"
                :max-height="tableMaxHeight"
                border
                stripe
                @selection-change="onSelectionChange"
              >
            <ElTableColumn type="selection" width="44" fixed="left" />
            <template v-for="col in sortedColumnDefsForRender" :key="col.key">
              <ElTableColumn
                v-if="col.key === 'policyInfo'"
                :label="col.label"
                min-width="160"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-three-line policy-info-cell">
                    <ElTooltip
                      placement="top"
                      popper-class="addr-cell-tooltip"
                      :disabled="!row.id && !row.name"
                    >
                      <template #content>
                        <div class="addr-tooltip-content" v-html="policyIdNameTooltip(row)" />
                      </template>
                      <div v-if="isFieldVisible('policyInfo', 'name') || isFieldVisible('policyInfo', 'id')" class="cell-line cell-ellipsis policy-id-name-line" @click.stop="openRowDetail(row)">
                        <span class="policy-id-name-text">
                          <template v-if="isFieldVisible('policyInfo', 'name') && row.name">
                            <span v-html="highlightSearchHtml(row.name)" />
                            <template v-if="isFieldVisible('policyInfo', 'id') && row.id">｜</template>
                          </template>
                          <template v-if="isFieldVisible('policyInfo', 'id') && row.id">
                            <span v-html="highlightSearchHtml(row.id)" />
                          </template>
                        </span>
                        <ElIcon class="policy-detail-inline-icon"><View /></ElIcon>
                      </div>
                    </ElTooltip>
                    <div v-if="row.policyGroupTitle" class="cell-line cell-ellipsis policy-group-line">
                      <ElIcon class="policy-group-icon"><Folder /></ElIcon>
                      <span class="policy-group-name">{{ row.policyGroupTitle }}</span>
                    </div>
                    <div v-if="isFieldVisible('policyInfo', 'deviceName')" class="cell-line cell-ellipsis policy-device-line">
                      <ElIcon class="policy-device-icon"><Monitor /></ElIcon>
                      <span v-html="highlightSearchHtml(row.deviceName)" />
                      <template v-if="row.vsys">·{{ row.vsys }}</template>
                    </div>
                    <div v-if="isFieldVisible('policyInfo', 'scoreInfo') && row.score !== undefined" class="cell-line policy-score-line">
                      <ElTag
                        :type="getPolicyScoreTagType(row)"
                        size="small"
                        effect="light"
                        :class="['policy-score-tag', getPolicyScoreTagClass(row)]"
                        @click="openScoreReport(row)"
                      >
                        <span class="policy-score-tag__content">
                          <span>{{ formatPolicyScoreTag(row) }}</span>
                          <ElIcon class="policy-score-tag__icon"><View /></ElIcon>
                        </span>
                      </ElTag>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'src'" :label="col.label" min-width="160" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line policy-address-cell">
                    <div v-if="isFieldVisible('src', 'zone')" class="cell-line cell-ellipsis zone-line">
                      <ElIcon class="zone-icon"><Grid /></ElIcon>
                      <ElTooltip
                        placement="top"
                        popper-class="addr-cell-tooltip"
                        :disabled="!row.srcZone"
                      >
                        <template #content>
                          <div class="addr-tooltip-content" v-html="zoneTooltip(row.srcZone)" />
                        </template>
                        <span v-html="highlightSearchHtml(row.srcZone)" />
                      </ElTooltip>
                    </div>
                    <div v-if="isFieldVisible('src', 'ip')" class="cell-line cell-ellipsis addr-row">
                      <IpIdentityIcon v-if="row.srcIp?.length" :ips="[...(row.srcIp ?? []), ...(row.snatSourceIps ?? [])]" />
                      <ElTooltip
                        placement="top"
                        popper-class="addr-cell-tooltip"
                        :disabled="!row.srcZone && !row.srcIp?.length && !row.snatSourceIps?.length"
                      >
                        <template #content>
                          <div class="addr-tooltip-content" v-html="srcCellTooltip(row)" />
                        </template>
                        <span v-html="highlightSearchHtml(row.srcIp?.length ? row.srcIp.join('，') : '-')" />
                      </ElTooltip>
                    </div>
                    <div
                      v-if="isFieldVisible('src', 'snat') && row.snatSourceIps && row.snatSourceIps.length"
                      class="nat-cell-line"
                    >
                      <IpIdentityIcon v-if="!row.srcIp?.length" :ips="row.snatSourceIps" />
                      <ElPopover
                        v-if="row.snatRules && row.snatRules.length"
                        trigger="hover"
                        placement="top"
                        :width="240"
                      >
                        <template #reference>
                          <span
                            class="nat-cell-text nat-cell-text--clickable"
                            @click.stop="openNatDialog(row, 'snat')"
                          >
                            SNAT<span v-html="highlightSearchHtml(row.snatSourceIps.join('，'))" />
                          </span>
                        </template>
                        <div style="white-space: pre-wrap; font-size: 12px;">{{ natRulesTooltip(row.snatRules) }}</div>
                      </ElPopover>
                      <span
                        v-else
                        class="nat-cell-text nat-cell-text--clickable"
                        @click.stop="openNatDialog(row, 'snat')"
                      >
                        SNAT<span v-html="highlightSearchHtml(row.snatSourceIps.join('，'))" />
                      </span>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'dst'" :label="col.label" min-width="160" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line policy-address-cell">
                    <div v-if="isFieldVisible('dst', 'zone')" class="cell-line cell-ellipsis zone-line">
                      <ElIcon class="zone-icon"><Grid /></ElIcon>
                      <ElTooltip
                        placement="top"
                        popper-class="addr-cell-tooltip"
                        :disabled="!row.dstZone"
                      >
                        <template #content>
                          <div class="addr-tooltip-content" v-html="zoneTooltip(row.dstZone)" />
                        </template>
                        <span v-html="highlightSearchHtml(row.dstZone)" />
                      </ElTooltip>
                    </div>
                    <div v-if="isFieldVisible('dst', 'ip')" class="cell-line cell-ellipsis addr-row">
                      <IpIdentityIcon v-if="row.dstIp?.length" :ips="[...(row.dstIp ?? []), ...(row.dnatDest ? [row.dnatDest] : [])]" />
                      <ElTooltip
                        placement="top"
                        popper-class="addr-cell-tooltip"
                        :disabled="!row.dstZone && !row.dstIp?.length && !row.dnatDest && !row.appNames?.length && !row.domainNames?.length"
                      >
                        <template #content>
                          <div class="addr-tooltip-content" v-html="dstCellTooltip(row)" />
                        </template>
                        <span v-html="highlightSearchHtml(row.dstIp?.length ? row.dstIp.join('，') : '-')" />
                      </ElTooltip>
                    </div>
                    <div v-if="isFieldVisible('dst', 'dnat') && row.dnatDest" class="nat-cell-line">
                      <IpIdentityIcon v-if="!row.dstIp?.length" :ips="[row.dnatDest]" />
                      <ElPopover
                        v-if="row.dnatRules && row.dnatRules.length"
                        trigger="hover"
                        placement="top"
                        :width="240"
                      >
                        <template #reference>
                          <span
                            class="nat-cell-text nat-cell-text--clickable"
                            @click.stop="openNatDialog(row, 'dnat')"
                          >
                            DNAT<span v-html="highlightSearchHtml(row.dnatDest)" />
                          </span>
                        </template>
                        <div style="white-space: pre-wrap; font-size: 12px;">{{ natRulesTooltip(row.dnatRules) }}</div>
                      </ElPopover>
                      <span
                        v-else
                        class="nat-cell-text nat-cell-text--clickable"
                        @click.stop="openNatDialog(row, 'dnat')"
                      >
                        DNAT<span v-html="highlightSearchHtml(row.dnatDest)" />
                      </span>
                    </div>
                    <div v-if="isFieldVisible('dst', 'appDomain') && (row.appNames?.length || row.domainNames?.length)" class="nat-cell-line app-domain-inline">
                      <ElIcon class="app-domain-inline-icon" :class="appDomainActiveType(row) === 'app' ? 'app-domain-inline-icon--app' : 'app-domain-inline-icon--domain'">
                        <Monitor v-if="appDomainActiveType(row) === 'app'" />
                        <Link v-else />
                      </ElIcon>
                      <ElTooltip
                        placement="top"
                        popper-class="addr-cell-tooltip"
                        :disabled="!(row.appNames?.length || row.domainNames?.length)"
                      >
                        <template #content>
                          <div class="addr-tooltip-content" v-html="appDomainTooltip(row)" />
                        </template>
                        <span class="nat-cell-text" v-html="highlightSearchHtml(appDomainSingleLineText(row))" />
                      </ElTooltip>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'service'" :label="col.label" min-width="90" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line service-cell">
                    <ElTooltip placement="top" :disabled="!row.service?.length" popper-class="tag-stats-tooltip-popper">
                      <template #content>
                        <div class="hover-ip-list">
                          <div v-for="(line, idx) in serviceHoverLines(row)" :key="idx" class="hover-ip-line">{{ line }}</div>
                        </div>
                      </template>
                      <div
                        class="cell-line cell-ellipsis service-text"
                        v-html="highlightSearchHtml(row.service?.length ? row.service.join('，') : '-')"
                      />
                    </ElTooltip>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'action'" :label="col.label" min-width="100" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line action-time-cell">
                    <div class="action-line">
                      <ElIcon v-if="row.action === 'allow'" class="action-icon--on"><CircleCheckFilled /></ElIcon>
                      <ElIcon v-else class="action-icon--off"><CircleCloseFilled /></ElIcon>
                      <span class="action-text" v-html="highlightSearchHtml(row.action === 'allow' ? '允许' : '拒绝')" />
                    </div>
                    <ElTooltip
                      v-if="row.timeObjectName"
                      :content="row.timeObjectSource || row.timeObjectName"
                      placement="top"
                    >
                      <span class="time-object-line">
                        <ElIcon class="time-object-icon"><Clock /></ElIcon>
                        <span class="time-object-text" v-html="highlightSearchHtml(row.timeObjectName)" />
                      </span>
                    </ElTooltip>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'hitInfo'" :label="hitInfoColumnLabel" min-width="280" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id && row.hitPolicyRate != null && row.hitPolicyRate > 0" class="hit-info-cell">
                    <div class="hit-info-line hit-info-line--policy">
                      命中率<span :class="getHitRateClass(row.hitPolicyRate)">{{ row.hitPolicyRate }}%</span> ｜次数{{ formatHitCount(row.hitCount) }}
                      <ElTooltip content="命中分析" placement="top">
                        <ElButton
                          link
                          type="primary"
                          size="small"
                          class="hit-analysis-inline-btn"
                          @click="() => { hitAnalysisRowData = row; hitAnalysisVisible = true; }"
                        >
                          <ElIcon><TrendCharts /></ElIcon>
                        </ElButton>
                      </ElTooltip>
                    </div>
                    <div class="hit-info-line hit-info-line--sub">
                      源<span :class="getHitRateClass(row.hitSrcRate)">{{ row.hitSrcRate ?? '-' }}%</span>　目的<span :class="getHitRateClass(row.hitDstRate)">{{ row.hitDstRate ?? '-' }}%</span>　端口<span :class="getHitRateClass(row.hitSvcRate)">{{ row.hitSvcRate ?? '-' }}%</span>
                    </div>
                    <div v-if="row.hitFirstTime" class="hit-info-line hit-info-line--time">
                      首次{{ formatHitTime(row.hitFirstTime) }}｜最近{{ formatHitTime(row.hitLastTime) }}
                    </div>
                  </div>
                  <span v-else-if="row.id" class="hit-info-empty">无命中</span>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'optimizeType'" :label="col.label" min-width="140" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line optimize-type-cell">
                    <span v-if="optimizeTagsDisplay(row).length > 0" v-html="highlightSearchHtml(optimizeTagsDisplay(row).join('，'))" />
                    <span v-else class="optimize-text-empty"></span>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="col.key === 'runStatus'"
                :label="col.label"
                min-width="100"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="run-status-cell">
                    <div v-if="isFieldVisible('runStatus', 'enabled')" class="run-status-line run-status-log">
                      <ElIcon v-if="row.enabled" class="run-status-log-icon--on"><CircleCheckFilled /></ElIcon>
                      <ElIcon v-else class="run-status-log-icon--off"><CircleCloseFilled /></ElIcon>
                      <span class="run-status-log-text">{{ row.enabled ? '启用策略' : '策略停用' }}</span>
                    </div>
                    <div v-if="isFieldVisible('runStatus', 'priority')" class="run-status-line">
                      <span class="run-status-priority">优先级 <span v-html="highlightSearchHtml(row.priority)" /></span>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="col.key === 'enableLog'"
                :label="col.label"
                min-width="130"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="enable-log-cell">
                    <ElTooltip
                      v-if="row.logTypes && row.logTypes.length > 0"
                      :content="row.logTypes.join('，')"
                      placement="top"
                    >
                      <span class="enable-log-text">{{ row.logTypes.join('，') }}</span>
                    </ElTooltip>
                    <span v-else class="enable-log-text enable-log-text--empty">-</span>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="col.key === 'archive'"
                :label="col.label"
                min-width="200"
                class-name="archive-column-cell"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="archive-cell">
                    <span v-if="isFieldVisible('archive', 'content')" class="archive-text-wrap">
                      <ElTooltip v-if="formatArchiveDisplay(row)" :content="formatArchiveDisplay(row)" placement="top">
                        <span class="archive-text archive-text-two-line" v-html="highlightSearchHtml(formatArchiveDisplay(row))" />
                      </ElTooltip>
                      <span v-else class="archive-text archive-text-two-line">&nbsp;</span>
                    </span>
                    <ElIcon v-if="isFieldVisible('archive', 'edit')" class="archive-edit-icon" @click.stop="openArchiveEdit(row)"><Edit /></ElIcon>
                  </div>
                </template>
              </ElTableColumn>
            </template>
          </ElTable>
          </div>
          <div class="table-pagination">
            <ElPagination
              v-model:current-page="currentPage"
              v-model:page-size="pageSize"
              :total="displayTotal"
              :page-sizes="[10, 20, 50, 100, 200]"
              layout="total, sizes, prev, pager, next"
              @current-change="onPageChange"
              @size-change="onSizeChange"
            />
          </div>
        </div>
      </div>
    </div>
    </DeviceTreeLayoutShell>

    <!-- NAT 关联信息弹窗 -->
    <ElDialog v-model="natDialogVisible" :title="natDialogData?.title" width="720px">
      <div class="table-toolbar">
        <ElDropdown trigger="click">
          <ElButton size="small">
            导出<ElIcon class="el-icon--right"><ArrowDown /></ElIcon>
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem @click="ElMessage.info('导出全部 NAT 规则（占位）')">全部</ElDropdownItem>
              <ElDropdownItem @click="ElMessage.info('导出选中 NAT 规则（占位）')">选中</ElDropdownItem>
              <ElDropdownItem @click="ElMessage.info('导出当前页 NAT 规则（占位）')">当前页</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
      </div>
      <ElTable
        :data="[...(natDialogData?.rules ?? []), ...Array.from({ length: Math.max(0, 10 - (natDialogData?.rules?.length || 0)) }, () => ({ fromIp: '', toIp: '', ruleName: '', valid: undefined }))]"
        border
        size="small"
        @selection-change="onNatSelectionChange"
      >
        <ElTableColumn type="selection" width="44" />
        <ElTableColumn prop="fromIp" label="转换前IP" width="140" />
        <ElTableColumn prop="toIp" label="转换后IP" width="160" />
        <ElTableColumn
          v-if="natDialogData?.type === 'dnat'"
          label="转换前端口"
          width="120"
        >
          <template #default>
            <span>-</span>
          </template>
        </ElTableColumn>
        <ElTableColumn
          v-if="natDialogData?.type === 'dnat'"
          label="转换后端口"
          width="120"
        >
          <template #default>
            <span>-</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="有效性" width="90">
          <template #default="{ row }">
            <span v-if="row.valid === true">有效</span>
            <span v-else-if="row.valid === false">无效</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="关联nat策略" min-width="160">
          <template #default="{ row }">
            <ElButton
              v-if="row.ruleName"
              link
              type="primary"
              size="small"
              @click="() => gotoNatPolicy(row.ruleName)"
            >
              {{ row.ruleName }}
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div class="table-pagination">
        <ElPagination
          :total="natDialogData?.rules?.length || 0"
          :page-size="10"
          layout="total, prev, pager, next"
        />
      </div>
    </ElDialog>

    <!-- 策略明细弹窗（共享组件） -->
    <PolicyDetailDialog
      v-model="rowDetailVisible"
      :row="rowDetailData"
      @optimize-open="(row, type) => openOptimizeDialog(row, type)"
      @archive-edit="(row) => openArchiveEdit(row)"
      @goto-sec-policy="(name) => gotoSecPolicy(name)"
      @goto-nat-policy="(name) => gotoNatPolicy(name)"
    />
    <ElDialog
      v-model="scoreReportVisible"
      width="720px"
      class="score-report-dialog"
    >
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">评分报告</span>
          <DialogPrototypeDoc doc-key="policy-analysis-security-policy-score-report" business-short-name="安全策略" />
        </div>
      </template>
      <div v-if="scoreReportRow" class="score-report-dialog__body">
        <div class="score-report-dialog__summary">
          <div>
            <div class="score-report-dialog__title">{{ scoreReportRow.name }}（{{ scoreReportRow.id }}）</div>
            <div class="score-report-dialog__desc">{{ scoreReportLevelMeta.description }}</div>
          </div>
          <ElTag :type="scoreReportLevelMeta.color" size="large">{{ formatScoreReportTag(scoreReportRow) }}</ElTag>
        </div>

        <div v-if="scoreReportItems.length" class="score-report-dialog__list">
          <div v-for="item in scoreReportItems" :key="`${scoreReportRow.id}-${item.typeKey}`" class="score-report-card">
            <div class="score-report-card__header">
              <span class="score-report-card__title">{{ item.typeLabel }}</span>
              <ElTag :type="getScoreLevelMeta(item.levelKey).color" size="small">{{ item.levelLabel }} {{ item.score }}分</ElTag>
            </div>
            <div class="score-report-card__line">说明：{{ item.description }}</div>
            <div class="score-report-card__line score-report-card__line--action">
              <span class="score-report-card__text">建议：{{ item.suggestion }}</span>
              <ElButton type="primary" link @click="openOptimizeFromScoreReport(item)">去处理</ElButton>
            </div>
          </div>
        </div>

        <div v-else class="score-report-empty">
          当前策略未命中已定义问题项，或仅命中暂未纳入分级的类型，当前按无风险处理。
        </div>
      </div>

      <template #footer>
        <div class="score-report-dialog__footer">
          <ElButton @click="scoreReportVisible = false">关闭</ElButton>
          <ElButton type="primary" plain @click="downloadScoreReport">下载</ElButton>
        </div>
      </template>
    </ElDialog>

    <ElDialog
      v-model="optimizeVisible"
      :fullscreen="optimizeMaximized"
      width="92vw"
      top="2vh"
      class="optimize-dialog"
    >
      <template #header="{ titleId, titleClass }">
        <div class="optimize-dialog__header">
          <span :id="titleId" :class="titleClass">策略优化</span>
          <DialogPrototypeDoc
            docKey="policy-analysis-security-policy-optimize"
            businessShortName="策略优化"
            tooltip-text="原型说明"
          />
        </div>
      </template>
      <div class="optimize-dialog__layout">
        <div class="optimize-dialog__main">
          <div class="optimize-dialog__left">
            <div class="optimize-panel optimize-panel--info">
              <div class="optimize-panel__title">命中类型与建议</div>
              <div v-if="optimizeCurrentTypes.length === 0" class="optimize-empty">
                当前策略暂无优化建议
              </div>
              <div v-else class="optimize-types">
                <ElTag
                  v-for="typ in optimizeCurrentTypes"
                  :key="typ"
                  size="small"
                  :type="optimizeSelectedType === typ ? 'primary' : 'info'"
                  :effect="optimizeSelectedType === typ ? 'dark' : 'plain'"
                  class="optimize-type-tag"
                  @click="optimizeSelectedType = typ"
                >
                  {{ typ }}
                </ElTag>
              </div>
              <div v-if="optimizeCurrentTypes.length > 0" class="optimize-suggestion">{{ optimizeSuggestion }}</div>

              <template v-if="optimizeSelectedAction === '收敛'">
                <PolicyConvergeInfo :converge="optimizeConverge" />
              </template>
              <template v-else>
                <div class="optimize-panel__sub-head">
                  <div class="optimize-panel__sub-title">策略信息</div>
                  <div class="optimize-origin-actions">
                    <ElButton size="small" @click="showOriginalConfig(optimizeDialogRow, '当前策略')">当前原始配置</ElButton>
                    <ElButton size="small" @click="openConfigCompare">配置对比</ElButton>
                  </div>
                </div>
                <div class="optimize-compare">
                  <div class="optimize-compare__head">
                    <span>字段</span>
                    <span>当前策略</span>
                    <span>相关策略</span>
                  </div>
                  <div
                    v-for="peer in optimizeTypeSupportsCompare && optimizeRelatedRows.length ? optimizeRelatedRows : [null]"
                    :key="peer?.id || 'empty-peer'"
                    class="optimize-compare__block"
                  >
                    <div
                      v-for="f in optimizeCompareFields"
                      :key="`${peer?.id || 'empty-peer'}-${f.key}`"
                      class="optimize-compare__row"
                      :class="{ 'is-diff': optimizeDifferent(optimizeDialogRow, peer, f.key) }"
                    >
                      <span class="optimize-compare__k">{{ f.label }}</span>
                      <span class="optimize-compare__v" :title="optimizeFieldValue(optimizeDialogRow, f.key)">
                        {{ optimizeFieldValue(optimizeDialogRow, f.key) }}
                      </span>
                      <span class="optimize-compare__v" :title="optimizeFieldValue(peer, f.key)">
                        {{ optimizeFieldValue(peer, f.key) }}
                      </span>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>

          <div class="optimize-dialog__right">
            <div class="optimize-panel optimize-panel--operate">
              <div class="optimize-panel__title">处理方式</div>
              <div class="optimize-actions">
                <ElButton
                  v-for="act in optimizeActionOptions"
                  :key="act"
                  size="small"
                  :type="optimizeSelectedAction === act ? 'primary' : 'default'"
                  @click="optimizeSelectedAction = act"
                >
                  {{ act }}
                </ElButton>
              </div>

              <div v-if="optimizeShowCommandArea" class="optimize-form">
                <div v-if="optimizeSelectedAction === '删除'" class="optimize-delete-extra">
                  <ElCheckbox
                    v-model="optimizeDeleteRefs"
                    :disabled="optimizeDeleteRefsLocked"
                    @change="onToggleDeleteRefs"
                  >
                    删除引用对象
                  </ElCheckbox>
                  <span v-if="optimizeDeleteRefsMsg" class="optimize-warn">{{ optimizeDeleteRefsMsg }}</span>
                </div>
              </div>

              <div v-else-if="optimizeSelectedAction === '收敛'" class="optimize-form optimize-form--converge">
                <PolicyConvergeCommand :converge="optimizeConverge" />
              </div>

              <div v-else-if="optimizeSelectedAction === '备注'" class="optimize-form">
                <div class="optimize-form__row">
                  <span>备注</span>
                  <ElInput
                    v-model="optimizeRemarkInput"
                    maxlength="60"
                    show-word-limit
                    placeholder="请输入备注，最多60字"
                  />
                  <ElButton type="primary" @click="confirmRemark">确定</ElButton>
                </div>
              </div>

              <div v-else-if="optimizeSelectedAction === '加白'" class="optimize-form">
                <div class="optimize-form__row">
                  <span>加白备注</span>
                  <ElInput
                    v-model="optimizeWhitelistInput"
                    maxlength="32"
                    show-word-limit
                    :disabled="optimizeWhitelistSaved"
                    placeholder="请输入加白备注，最多32字"
                  />
                </div>
              </div>

              <ElDivider v-if="optimizeSelectedAction !== '收敛'" class="optimize-command-divider" />
              <div v-if="optimizeSelectedAction !== '收敛'" class="optimize-panel__title optimize-panel__title--command">配置命令</div>

              <div v-if="optimizeSelectedAction !== '收敛'" class="optimize-command-box">
                <div v-if="optimizeSelectedAction === '加白'" class="optimize-command-empty">选中操作无需生成命令</div>
                <ElInput
                  v-else-if="optimizeShowCommandArea"
                  :model-value="buildOptimizeCommand(optimizeSelectedAction)"
                  type="textarea"
                  :rows="18"
                  readonly
                />
                <ElInput
                  v-else-if="optimizeGeneratedCommand"
                  :model-value="optimizeGeneratedCommand"
                  type="textarea"
                  :rows="18"
                  readonly
                />
                <div v-else class="optimize-command-empty">当前操作尚未生成命令。</div>
              </div>

              <div v-if="optimizeConfigSummary && optimizeSelectedAction !== '收敛'" class="optimize-config-summary">{{ optimizeConfigSummary }}</div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="optimize-dialog__footer">
          <ElButton @click="optimizeVisible = false">关闭</ElButton>
          <ElButton
            v-if="optimizeSelectedAction === '加白'"
            type="primary"
            :disabled="optimizeWhitelistSaved"
            @click="saveWhitelist"
          >
            保存
          </ElButton>
          <template v-else-if="optimizeSelectedAction !== '收敛'">
            <ElButton type="primary" @click="directDispatchOptimize">直接下发</ElButton>
            <ElButton type="primary" plain @click="ticketDispatchOptimize">工单下发</ElButton>
          </template>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="optimizeOriginalConfigVisible" width="800px">
      <template #header="{ titleId, titleClass }">
        <div class="optimize-origin-dialog__header">
          <span :id="titleId" :class="titleClass">{{ optimizeOriginalConfigTitle }}</span>
          <ElButton size="small" @click="downloadOptimizeOriginalConfig">下载</ElButton>
        </div>
      </template>
      <pre class="optimize-origin-pre">{{ optimizeOriginalConfigContent }}</pre>
    </ElDialog>
    <ElDialog v-model="batchCommandVisible" title="配置命令" width="640px">
      <div style="min-height: 160px; color: var(--el-text-color-secondary);">配置命令内容后续补充（占位）。</div>
    </ElDialog>
    <ElDialog v-model="archiveEditBatchVisible" title="编辑档案" width="680px">
      <div class="archive-edit-form">
        <div class="archive-edit-row">
          <span class="archive-edit-label">策略</span>
          <div class="archive-edit-tag-wrap">
            <ElPopover
              v-model:visible="archiveBatchPolicyPopoverVisible"
              placement="bottom-start"
              :width="600"
              trigger="click"
            >
              <template #reference>
                <ElInput
                  :model-value="displayPoliciesShort(archiveBatchPolicies, 2)"
                  readonly
                  placeholder="点击选择策略（支持多选）"
                  class="archive-tag-input"
                  @click="archiveBatchPolicyPopoverVisible = !archiveBatchPolicyPopoverVisible"
                />
              </template>
              <ElTable
                ref="archiveBatchPolicyTableRef"
                :data="tableData"
                max-height="260"
                size="small"
                @selection-change="onArchiveBatchPolicyChange"
              >
                <ElTableColumn type="selection" width="44" />
                <ElTableColumn prop="name" label="策略名" min-width="100" />
                <ElTableColumn prop="id" label="ID" width="80" />
                <ElTableColumn label="源IP" min-width="100">
                  <template #default="{ row }">{{ (row.srcIp || []).slice(0, 2).join(',') || '-' }}</template>
                </ElTableColumn>
                <ElTableColumn label="目的IP" min-width="100">
                  <template #default="{ row }">{{ (row.dstIp || []).slice(0, 2).join(',') || '-' }}</template>
                </ElTableColumn>
                <ElTableColumn label="服务" min-width="90">
                  <template #default="{ row }">{{ (row.service || []).slice(0, 2).join(',') || '-' }}</template>
                </ElTableColumn>
                <ElTableColumn label="动作" width="70">
                  <template #default="{ row }">{{ row.action === 'allow' ? '允许' : '拒绝' }}</template>
                </ElTableColumn>
              </ElTable>
            </ElPopover>
          </div>
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">业务标签</span>
          <div class="archive-edit-tag-wrap">
            <ElPopover
              v-model:visible="archiveBatchTagPopoverVisible"
              placement="bottom-start"
              :width="400"
              trigger="click"
            >
              <template #reference>
                <ElInput
                  :model-value="archiveBatchForm.businessTags.length ? displayTagsShort(archiveBatchForm.businessTags, 2) : ''"
                  readonly
                  placeholder="点击选择标签（支持多选）"
                  class="archive-tag-input"
                  @click="archiveBatchTagPopoverVisible = !archiveBatchTagPopoverVisible"
                />
              </template>
              <ElCheckboxGroup v-model="archiveBatchSelectedTagIds">
                <div v-for="t in archiveBatchTagList" :key="t.id" class="archive-tag-item">
                  <ElCheckbox :label="t.id">{{ t.name }}</ElCheckbox>
                  <span class="archive-tag-meta">{{ t.createdAt }} / {{ t.createdBy }}</span>
                </div>
              </ElCheckboxGroup>
            </ElPopover>
          </div>
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">工单信息</span>
          <ElInput v-model="archiveBatchWorkOrderInfo" placeholder="业务系统｜用途｜申请人｜负责人｜工单号｜执行人/日期" clearable />
        </div>
      </div>
      <template #footer>
        <ElButton @click="archiveEditBatchVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveArchiveEditBatch">保存</ElButton>
      </template>
    </ElDialog>
    <ElDialog v-model="archiveEditVisible" title="编辑档案" width="640px">
      <div class="archive-edit-form">
        <div class="archive-edit-row">
          <span class="archive-edit-label">策略</span>
          <ElInput :model-value="archiveEditRow?.name" readonly placeholder="-" />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">业务标签</span>
          <div class="archive-edit-tag-wrap">
            <ElPopover
              v-model:visible="archiveBusinessTagPopoverVisible"
              placement="bottom-start"
              :width="400"
              trigger="click"
            >
              <template #reference>
                <ElInput
                  :model-value="displayTagsShort(archiveForm.businessTags, 2)"
                  readonly
                  placeholder="点击选择标签（支持多选）"
                  class="archive-tag-input"
                  @click="archiveBusinessTagPopoverVisible = !archiveBusinessTagPopoverVisible"
                />
              </template>
              <ElCheckboxGroup v-model="archiveSelectedTagIds">
                <div v-for="t in businessTagListForEdit" :key="t.id" class="archive-tag-item">
                  <ElCheckbox :label="t.id">{{ t.name }}</ElCheckbox>
                  <span class="archive-tag-meta">{{ t.createdAt }} / {{ t.createdBy }}</span>
                </div>
              </ElCheckboxGroup>
            </ElPopover>
            <ElIcon class="archive-add-tag-icon" @click="archiveAddTagVisible = true"><Plus /></ElIcon>
          </div>
          <ElDialog v-model="archiveAddTagVisible" title="添加标签" width="400px" append-to-body>
            <ElInput v-model="archiveNewTagName" placeholder="标签名称（必填）" clearable />
            <template #footer>
              <ElButton @click="archiveAddTagVisible = false">取消</ElButton>
              <ElButton type="primary" @click="saveArchiveAddTag">保存</ElButton>
            </template>
          </ElDialog>
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">工单信息</span>
          <ElInput v-model="archiveWorkOrderInfo" placeholder="业务系统｜用途｜申请人｜负责人｜工单号｜执行人/日期" clearable />
        </div>
        <div class="archive-edit-row archive-edit-row--readonly">
          <span class="archive-edit-label">
            <span>策略备注</span>
            <ElTooltip content="数据从配置文件获取，仅读" placement="top">
              <ElIcon class="archive-lines-tip"><InfoFilled /></ElIcon>
            </ElTooltip>
          </span>
          <ElInput :model-value="archiveEditRow?.remark || ''" readonly placeholder="-" type="textarea" :rows="2" />
        </div>
        <div class="archive-edit-row archive-edit-row--readonly">
          <span class="archive-edit-label">
            <span>策略组</span>
            <ElTooltip content="从配置获取的策略组标签信息，仅读" placement="top">
              <ElIcon class="archive-lines-tip"><InfoFilled /></ElIcon>
            </ElTooltip>
          </span>
          <ElInput :model-value="archiveEditRow?.policyGroupTitle || ''" readonly placeholder="-" />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">
            <span>专线</span>
            <ElTooltip content="专线自动关联仅作回显，暂不支持手动编辑，若未开通专线业务可忽略该配置" placement="top">
              <ElIcon class="archive-lines-tip"><InfoFilled /></ElIcon>
            </ElTooltip>
          </span>
          <ElInput :model-value="(archiveEditRow?.lines || []).join('，')" readonly placeholder="-" />
        </div>
      </div>
      <template #footer>
        <ElButton @click="archiveEditVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveArchiveEdit">保存</ElButton>
      </template>
    </ElDialog>
    <ElDialog v-model="tagEditVisible" title="编辑标签" width="560px">
      <div class="tag-edit-form">
        <div class="tag-edit-row">
          <span class="tag-edit-label">策略：</span>
          <ElPopover
            v-model:visible="tagEditPolicyPopoverVisible"
            placement="bottom-start"
            :width="520"
            trigger="click"
          >
            <template #reference>
              <ElInput
                :model-value="tagEditPolicyDisplay"
                readonly
                placeholder="点击选择策略（支持多选）"
                @click="tagEditPolicyPopoverVisible = !tagEditPolicyPopoverVisible"
              />
            </template>
            <ElTable
              ref="tagEditPolicyTableRef"
              :data="tableData"
              max-height="220"
              size="small"
              @selection-change="onTagEditPolicySelectionChange"
            >
              <ElTableColumn type="selection" width="44" />
              <ElTableColumn prop="name" label="名称" min-width="100" />
              <ElTableColumn prop="id" label="ID" width="80" />
              <ElTableColumn prop="priority" label="优先级" width="70" />
              <ElTableColumn label="源" min-width="90">
                <template #default="{ row }">{{ row.srcZone }} {{ (row.srcIp || []).slice(0, 2).join(',') }}</template>
              </ElTableColumn>
              <ElTableColumn label="目的" min-width="90">
                <template #default="{ row }">{{ row.dstZone }} {{ (row.dstIp || []).slice(0, 2).join(',') }}</template>
              </ElTableColumn>
              <ElTableColumn label="服务" min-width="90">
                <template #default="{ row }">{{ (row.service || []).slice(0, 2).join(',') }}</template>
              </ElTableColumn>
              <ElTableColumn prop="action" label="动作" width="60" />
            </ElTable>
          </ElPopover>
        </div>
        <div class="tag-edit-row">
          <span class="tag-edit-label">标签：</span>
          <ElPopover
            v-model:visible="tagEditTagPopoverVisible"
            placement="bottom-start"
            :width="360"
            trigger="click"
          >
            <template #reference>
              <ElInput
                :model-value="tagEditTagDisplay"
                readonly
                placeholder="点击选择标签（支持多选）"
                @click="tagEditTagPopoverVisible = !tagEditTagPopoverVisible"
              />
            </template>
            <ElCheckboxGroup v-model="tagEditTagIds">
              <div v-for="t in tagListForEdit" :key="t.id" class="tag-edit-tag-option">
                <ElCheckbox :label="t.id">{{ t.name }}</ElCheckbox>
                <span v-if="t.remark" class="tag-edit-tag-remark">{{ t.remark }}</span>
              </div>
            </ElCheckboxGroup>
          </ElPopover>
        </div>
      </div>
      <template #footer>
        <ElButton @click="cancelTagEdit">取消</ElButton>
        <ElButton type="primary" @click="saveTagEdit">保存</ElButton>
      </template>
    </ElDialog>
    <ElDialog v-model="expireExportVisible" title="到期策略导出" width="640px">
      <div style="min-height: 160px; color: var(--el-text-color-secondary);">到期策略导出内容后续补充（占位）。</div>
    </ElDialog>
    <ElDialog v-model="closePolicyVisible" title="关闭策略" width="480px">
      <div style="min-height: 120px; color: var(--el-text-color-secondary);">
        <p>已选中 <strong>{{ selectedRows.length }}</strong> 条策略，确认关闭？</p>
        <p style="margin-top: 8px; font-size: 12px;">（URL 占位，后续对接关闭流程）</p>
      </div>
      <template #footer>
        <ElButton @click="closePolicyVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmClosePolicy">确定关闭</ElButton>
      </template>
    </ElDialog>

    <!-- 列设置弹窗 -->
    <ElDialog
      v-model="columnSettingVisible"
      title="列设置"
      width="560px"
      :close-on-click-modal="false"
    >
      <div class="column-setting-panel">
        <div class="column-setting-header">
          <ElInput
            v-model="columnSettingKeyword"
            placeholder="输入关键字"
            size="small"
            clearable
            class="column-setting-search"
            @keydown.enter="filterColumnList"
          >
            <template #prefix>
              <ElIcon><Search /></ElIcon>
            </template>
          </ElInput>
          <div class="column-setting-tpl">
            <ElSelect
              v-model="columnSettingTemplate"
              size="small"
              placeholder="模版"
              class="column-setting-select"
              @change="onColumnTemplateChange"
            >
              <ElOption
                v-for="t in columnTemplates"
                :key="t.id"
                :label="t.name"
                :value="t.id"
              />
            </ElSelect>
          </div>
        </div>
        <div class="column-setting-batch">
          <ElTooltip content="隐藏" placement="top">
            <span class="column-setting-batch-icon" @click="batchColumnOp('hide')">
              <ElIcon :size="18"><Hide /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="显示" placement="top">
            <span class="column-setting-batch-icon" @click="batchColumnOp('show')">
              <ElIcon :size="18"><View /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="置顶" placement="top">
            <span class="column-setting-batch-icon" @click="batchColumnOp('pinTop')">
              <ElIcon :size="18"><Top /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="置底" placement="top">
            <span class="column-setting-batch-icon" @click="batchColumnOp('pinBottom')">
              <ElIcon :size="18"><Bottom /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="上移" placement="top">
            <span class="column-setting-batch-icon" @click="batchColumnOp('moveUp')">
              <ElIcon :size="18"><ArrowUp /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="下移" placement="top">
            <span class="column-setting-batch-icon" @click="batchColumnOp('moveDown')">
              <ElIcon :size="18"><ArrowDown /></ElIcon>
            </span>
          </ElTooltip>
        </div>
        <div class="column-setting-list">
          <div class="column-setting-list-header">
            <span class="col-check">固定列</span>
            <span class="col-num">#</span>
            <span class="col-name">表头名称</span>
            <span class="col-vis">隐藏/显示</span>
            <span class="col-fix">固定位置</span>
          </div>
          <template v-for="(col, idx) in filteredColumnDefs" :key="col.key">
            <div class="column-setting-row">
              <span class="col-check">
                <ElCheckbox v-model="col.checked" />
              </span>
              <span class="col-num">{{ idx + 1 }}</span>
              <span class="col-name">{{ col.label }}</span>
              <span class="col-vis">
                <ElSwitch
                  :model-value="col.visible"
                  size="small"
                  @update:model-value="(v) => onColumnVisibleChange(col, !!v)"
                />
              </span>
              <span class="col-fix">
                <span class="column-fix-seg">
                  <ElTooltip content="左固定" placement="top">
                    <span
                      class="column-fix-seg__btn"
                      :class="{ 'is-active': col.fixed === 'left' }"
                      @click="col.fixed = 'left'"
                    >
                      <ElIcon :size="16"><DArrowLeft /></ElIcon>
                    </span>
                  </ElTooltip>
                  <ElTooltip content="不固定" placement="top">
                    <span
                      class="column-fix-seg__btn"
                      :class="{ 'is-active': col.fixed === false || col.fixed === '' }"
                      @click="col.fixed = false"
                    >
                      <ElIcon :size="16"><Rank /></ElIcon>
                    </span>
                  </ElTooltip>
                  <ElTooltip content="右固定" placement="top">
                    <span
                      class="column-fix-seg__btn"
                      :class="{ 'is-active': col.fixed === 'right' }"
                      @click="col.fixed = 'right'"
                    >
                      <ElIcon :size="16"><DArrowRight /></ElIcon>
                    </span>
                  </ElTooltip>
                </span>
              </span>
            </div>
            <!-- 子字段控制暂隐藏 -->
            <!-- <template v-if="isMultiFieldColumnDef(col)">
              <div
                v-for="f in col.fields"
                :key="col.key + '-' + f.key"
                class="column-setting-subrow"
              >
                <span class="col-check" />
                <span class="col-num" />
                <span class="col-name col-name--sub">{{ f.label }}</span>
                <span class="col-vis">
                  <ElSwitch
                    :model-value="f.visible"
                    size="small"
                    @update:model-value="(v) => onFieldVisibleChange(col, f.key, !!v)"
                  />
                </span>
                <span class="col-fix" />
              </div>
            </template> -->
          </template>
        </div>
      </div>

      <template #footer>
        <div class="column-setting-dialog-footer">
          <ElButton @click="openSaveColumnTemplate">另存为</ElButton>
          <ElButton @click="resetColumnTemplate">重置</ElButton>
          <ElButton type="primary" @click="columnSettingVisible = false">保存</ElButton>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="saveTemplateVisible" title="另存为列设置模版" width="400px">
      <ElInput v-model="saveTemplateName" placeholder="输入模版名称" clearable @keydown.enter="saveColumnTemplate" />
      <template #footer>
        <ElButton @click="saveTemplateVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveColumnTemplate">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 更多检索条件弹窗（全字段） -->
    <ElDialog v-model="moreSearchDialogVisible" title="更多检索条件" width="640px" @close="cancelMoreSearchDialog">
      <div class="more-search-form">
        <div class="more-search-form__row">
          <span class="more-search-form__label">ID</span>
          <ElInput v-model="draftExtraFilters.policyId" placeholder="输入策略 ID" clearable size="small" />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">名称</span>
          <ElInput v-model="draftExtraFilters.policyName" placeholder="输入策略名称" clearable size="small" />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">评分等级</span>
          <ElSelect v-model="draftExtraFilters.scoreLevelLabel" placeholder="请选择" clearable size="small" style="width:100%">
            <ElOption v-for="opt in SCORE_LEVEL_SEARCH_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </ElSelect>
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">优先级</span>
          <ElInput v-model="draftExtraFilters.priority" placeholder="输入优先级" clearable size="small" />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">源区域</span>
          <ElInput
            :model-value="displayMultiText(draftExtraFilters.srcZones)"
            readonly
            placeholder="点击选择…"
            size="small"
            @click="openMultiPicker('srcZone')"
          />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">目的区域</span>
          <ElInput
            :model-value="displayMultiText(draftExtraFilters.dstZones)"
            readonly
            placeholder="点击选择…"
            size="small"
            @click="openMultiPicker('dstZone')"
          />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">源对象</span>
          <ElInput
            :model-value="displayMultiText(draftExtraFilters.srcObjects)"
            readonly
            placeholder="点击选择…"
            size="small"
            @click="openMultiPicker('srcObj')"
          />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">目的对象</span>
          <ElInput
            :model-value="displayMultiText(draftExtraFilters.dstObjects)"
            readonly
            placeholder="点击选择…"
            size="small"
            @click="openMultiPicker('dstObj')"
          />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">服务对象</span>
          <ElInput
            :model-value="displayMultiText(draftExtraFilters.serviceObjects)"
            readonly
            placeholder="点击选择…"
            size="small"
            @click="openMultiPicker('svcObj')"
          />
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">动作</span>
          <ElSelect v-model="draftExtraFilters.action" placeholder="请选择" clearable size="small" style="width:100%">
            <ElOption label="允许" value="allow" />
            <ElOption label="拒绝" value="deny" />
          </ElSelect>
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">优化类型</span>
          <ElSelect v-model="draftExtraFilters.optimizeType" placeholder="请选择" clearable size="small" style="width:100%">
            <ElOption v-for="opt in OPTIMIZE_TYPE_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </ElSelect>
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">状态</span>
          <ElSelect v-model="draftExtraFilters.status" placeholder="请选择" clearable size="small" style="width:100%">
            <ElOption label="启用" value="enabled" />
            <ElOption label="停用" value="disabled" />
          </ElSelect>
        </div>
        <div class="more-search-form__row">
          <span class="more-search-form__label">档案</span>
          <ElInput v-model="draftExtraFilters.archive" placeholder="输入档案内容" clearable size="small" />
        </div>
      </div>
      <template #footer>
        <ElButton @click="cancelMoreSearchDialog">取消</ElButton>
        <ElButton type="primary" @click="confirmMoreSearchDialog">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 多选弹窗（源区域/目的区域/源对象/目的对象/服务对象） -->
    <ElDialog v-model="multiPickerVisible" :title="multiPickerTitle" width="480px">
      <ElCheckboxGroup v-model="multiPickerSelected" class="multi-picker-group">
        <ElCheckbox v-for="opt in multiPickerOptions" :key="opt" :label="opt">
          {{ opt }}
        </ElCheckbox>
      </ElCheckboxGroup>
      <template #footer>
        <ElButton @click="multiPickerVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmMultiPicker">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 对比分析弹窗 -->
    <ElDialog v-model="configCompareVisible" title="对比分析" width="90vw" top="4vh">
      <div class="config-compare-layout" v-if="configCompareRows.length === 2">
        <div class="config-compare-panel" v-for="(row, idx) in configCompareRows" :key="row.id">
          <div class="config-compare-panel__title">{{ idx === 0 ? '策略 A' : '策略 B' }} — {{ row.name }} ({{ row.id }})</div>
          <pre class="config-compare-pre">{{ buildConfigCommandText(row) }}</pre>
        </div>
      </div>
      <template #footer>
        <ElButton @click="configCompareVisible = false">关闭</ElButton>
      </template>
    </ElDialog>

    <!-- 配置导入弹窗 -->
    <ElDialog v-model="configImportVisible" title="配置导入" width="560px">
      <div class="config-import-form">
        <div class="config-import-form__row">
          <span class="config-import-form__label">选择防火墙</span>
          <ElSelect v-model="configImportDeviceIds" multiple placeholder="请选择防火墙" style="width:100%" size="small">
            <ElOption
              v-for="dev in allDeviceOptions"
              :key="dev.value"
              :label="dev.label"
              :value="dev.value"
            />
          </ElSelect>
        </div>
        <div class="config-import-form__row">
          <span class="config-import-form__label">选择配置文件</span>
          <ElUpload
            :auto-upload="false"
            :show-file-list="true"
            :limit="10"
            :on-change="onConfigFileChange"
            class="config-import-upload"
          >
            <ElButton size="small" type="primary">选择文件</ElButton>
            <template #tip>
              <div class="el-upload__tip">支持 .txt / .cfg / .conf 格式</div>
            </template>
          </ElUpload>
        </div>
      </div>
      <template #footer>
        <ElButton @click="configImportVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmConfigImport">确定导入</ElButton>
      </template>
    </ElDialog>

    <!-- 配置下载弹窗 -->
    <ElDialog v-model="configDownloadVisible" title="配置下载" width="480px">
      <div class="config-download-form">
        <div class="config-download-form__row">
          <span class="config-download-form__label">选择防火墙</span>
          <ElSelect v-model="configDownloadDevices" multiple placeholder="请选择防火墙" style="width:100%" size="small">
            <ElOption
              v-for="dev in allDeviceOptions"
              :key="dev.value"
              :label="dev.label"
              :value="dev.value"
            />
          </ElSelect>
        </div>
      </div>
      <template #footer>
        <ElButton @click="configDownloadVisible = false">取消</ElButton>
        <ElButton type="primary" @click="confirmConfigDownload">确定下载</ElButton>
      </template>
    </ElDialog>

    <!-- 命中分析弹窗 -->
    <ElDialog
      v-model="hitAnalysisVisible"
      title="命中分析"
      :fullscreen="true"
      class="hit-analysis-dialog"
      destroy-on-close
    >
      <template #header="{ titleId, titleClass }">
        <div class="hit-analysis-dialog-header">
          <span :id="titleId" :class="titleClass">命中分析</span>
          <DialogPrototypeDoc doc-key="policy-analysis-hit-analysis" business-short-name="安全策略" />
        </div>
      </template>
      <div v-if="hitAnalysisRowData && hitAnalysisData" class="hit-analysis-dialog-body">
        <!-- 策略信息紧凑条：名称｜ID：源》目的：服务 -->
        <div class="hit-analysis-policy-bar">
          <span class="policy-bar-name">{{ hitAnalysisRowData.name || '-' }}</span>
          <span class="policy-bar-sep">｜</span>
          <span class="policy-bar-id">{{ hitAnalysisRowData.id || '-' }}</span>
          <span class="policy-bar-colon">：</span>
          <span class="policy-bar-addr policy-bar-addr--src">{{ (hitAnalysisRowData.srcIp && hitAnalysisRowData.srcIp.length) ? hitAnalysisRowData.srcIp.join('，') : '-' }}</span>
          <span class="policy-bar-arrow">》</span>
          <span class="policy-bar-addr policy-bar-addr--dst">{{ (hitAnalysisRowData.dstIp && hitAnalysisRowData.dstIp.length) ? hitAnalysisRowData.dstIp.join('，') : '-' }}</span>
          <span class="policy-bar-colon">：</span>
          <span class="policy-bar-addr policy-bar-addr--svc">{{ (hitAnalysisRowData.service && hitAnalysisRowData.service.length) ? hitAnalysisRowData.service.join('，') : '-' }}</span>
        </div>

        <!-- 全局工具栏：时间选择器（左）+ 操作icon（右） -->
        <div class="hit-analysis-toolbar">
          <div class="hit-analysis-toolbar-left">
            <div class="trend-time-tabs">
              <span
                v-for="opt in trendTimeOptions"
                :key="opt.value"
                class="trend-time-tab"
                :class="{ 'is-active': trendTimeQuickKey === opt.value }"
                @click="applyTrendTimeQuick(opt.value)"
              >{{ opt.label }}</span>
            </div>
            <ElPopover
              v-model:visible="trendTimePickerVisible"
              placement="bottom-start"
              :width="680"
              trigger="click"
              popper-class="trend-time-popover"
            >
              <template #reference>
                <span class="trend-time-range-clickable">{{ trendTimeStart }} – {{ trendTimeEnd }}</span>
              </template>
              <div class="trend-time-picker-popup">
                <div class="picker-popup-left">
                  <div
                    v-for="opt in allTrendTimeOptions"
                    :key="opt.value"
                    class="picker-quick-item"
                    :class="{ 'is-active': trendTimeQuickKey === opt.value }"
                    @click="applyTrendTimeQuick(opt.value)"
                  >{{ opt.label }}</div>
                </div>
                <div class="picker-popup-right">
                  <div class="picker-custom-row">
                    <ElInput
                      :model-value="trendDateRange ? trendDateRange[0]?.toISOString().slice(0,10) : ''"
                      placeholder="开始日期"
                      size="small"
                      readonly
                    />
                    <span class="picker-time-sep">{{ trendDateRange ? trendDateRange[0]?.toTimeString().slice(0,8) : '00:00:00' }}</span>
                    <span class="picker-arrow">→</span>
                    <ElInput
                      :model-value="trendDateRange ? trendDateRange[1]?.toISOString().slice(0,10) : ''"
                      placeholder="结束日期"
                      size="small"
                      readonly
                    />
                    <span class="picker-time-sep">{{ trendDateRange ? trendDateRange[1]?.toTimeString().slice(0,8) : '00:00:00' }}</span>
                  </div>
                  <div style="margin-top:8px;">
                    <ElDatePicker
                      v-model="trendDateRange"
                      type="daterange"
                      range-separator="至"
                      start-placeholder="开始日期"
                      end-placeholder="结束日期"
                      @change="onTrendDateRangeChange"
                    />
                  </div>
                </div>
              </div>
              <div class="picker-popup-footer">
                <ElButton size="small" @click="trendTimePickerVisible = false">清空</ElButton>
                <ElButton size="small" type="primary" @click="onPickerConfirm">确定</ElButton>
              </div>
            </ElPopover>
          </div>
          <div class="hit-analysis-toolbar-actions">
            <ElButton type="primary" size="small" @click="openReportDownloadDialog">
              <ElIcon><Download /></ElIcon>下载报告
            </ElButton>
          </div>
        </div>

        <!-- 排序字段配置 -->
        <div class="hit-analysis-sort-config">
          <span class="hit-analysis-sort-config__label">排序字段</span>
          <ElRadioGroup v-model="hitAnalysisSortField" size="small">
            <ElRadioButton
              v-for="opt in HIT_SORT_FIELD_OPTIONS"
              :key="opt.value"
              :value="opt.value"
            >{{ opt.label }}</ElRadioButton>
          </ElRadioGroup>
        </div>

        <!-- 命中趋势图（整行） -->
        <div class="hit-analysis-trend hit-analysis-trend--full">
          <div class="hit-analysis-section-title-row">
            <span class="hit-analysis-section-title">命中趋势</span>
          </div>
          <div id="hit-analysis-trend-chart" class="hit-analysis-chart trend-chart"></div>
        </div>

        <!-- 源IP命中 -->
        <div class="hit-analysis-rank-row">
          <div class="hit-analysis-rank-block">
            <div class="hit-analysis-rank-header">
              <span class="hit-analysis-section-title">源IP</span>
              <div class="hit-analysis-rank-stats">
                <ElTag size="small" :type="getHitRateTagType(computedHitRates?.src.rate)" effect="light">命中率：{{ computedHitRates?.src.rate != null ? computedHitRates.src.rate + '%' : '—' }}</ElTag>
              </div>
              <ElButton size="small" type="primary" :disabled="!((computedHitRates?.src.totalHitCount ?? 0) > 0) || computedHitRates?.src.rate === 100" @click="openHitConverge('srcIp')">收敛</ElButton>
              <ElTooltip placement="top" effect="light" :disabled="rawSrcLines.length <= 3">
                <template #content>
                  <div class="hit-raw-lines">
                    <div v-for="(line, idx) in rawSrcLines" :key="idx">{{ line }}</div>
                  </div>
                </template>
                <span v-if="rawSrcInline" class="hit-analysis-raw-inline">原始：{{ rawSrcInline }}</span>
              </ElTooltip>
            </div>
            <div class="hit-analysis-rank-body">
              <div class="hit-analysis-rank-chart-toggle">
                <ElTooltip :content="srcPieExpanded ? '收起饼图' : '展开饼图'" placement="top">
                  <ElButton link class="chart-collapse-btn" @click="srcPieExpanded = !srcPieExpanded">
                    <ElIcon :size="14"><DArrowLeft v-if="srcPieExpanded" /><DArrowRight v-else /></ElIcon>
                  </ElButton>
                </ElTooltip>
              </div>
              <div v-if="srcPieExpanded" class="hit-analysis-rank-chart-wrap">
                <div class="hit-analysis-rank-chart-head">
                  <ElRadioGroup v-model="srcPieRange" size="small" class="hit-analysis-rank-toggle">
                    <ElRadioButton value="top">前10</ElRadioButton>
                    <ElRadioButton value="bottom">后10</ElRadioButton>
                  </ElRadioGroup>
                </div>
                <div id="hit-analysis-src-pie" class="hit-analysis-chart pie-chart"></div>
              </div>
              <div class="hit-analysis-rank-table-wrap">
                <ElTable :data="sortedHitAnalysisData?.srcIpHits ?? []" border size="small" max-height="280" style="width:100%">
                  <ElTableColumn type="index" label="序号" width="50" />
                  <ElTableColumn label="IP" min-width="120">
                    <template #default="{ row }">
                      <span class="hit-rank-ip-cell">
                        <IpIdentityIcon :ips="row.name ? [row.name] : []" />
                        <span>{{ row.name }}</span>
                      </span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn prop="hitCount" label="命中次数" min-width="90" sortable />
                  <ElTableColumn prop="lastHitTime" label="最近命中时间" min-width="150" sortable />
                </ElTable>
              </div>
            </div>
          </div>
        </div>
        <!-- 目的IP命中 -->
        <div class="hit-analysis-rank-row">
          <div class="hit-analysis-rank-block">
            <div class="hit-analysis-rank-header">
              <span class="hit-analysis-section-title">目的IP</span>
              <div class="hit-analysis-rank-stats">
                <ElTag size="small" :type="getHitRateTagType(computedHitRates?.dst.rate)" effect="light">命中率：{{ computedHitRates?.dst.rate != null ? computedHitRates.dst.rate + '%' : '—' }}</ElTag>
              </div>
              <ElButton size="small" type="primary" :disabled="!((computedHitRates?.dst.totalHitCount ?? 0) > 0) || computedHitRates?.dst.rate === 100" @click="openHitConverge('dstIp')">收敛</ElButton>
              <ElTooltip placement="top" effect="light" :disabled="rawDstLines.length <= 3">
                <template #content>
                  <div class="hit-raw-lines">
                    <div v-for="(line, idx) in rawDstLines" :key="idx">{{ line }}</div>
                  </div>
                </template>
                <span v-if="rawDstInline" class="hit-analysis-raw-inline">原始：{{ rawDstInline }}</span>
              </ElTooltip>
            </div>
            <div class="hit-analysis-rank-body">
              <div class="hit-analysis-rank-chart-toggle">
                <ElTooltip :content="dstPieExpanded ? '收起饼图' : '展开饼图'" placement="top">
                  <ElButton link class="chart-collapse-btn" @click="dstPieExpanded = !dstPieExpanded">
                    <ElIcon :size="14"><DArrowLeft v-if="dstPieExpanded" /><DArrowRight v-else /></ElIcon>
                  </ElButton>
                </ElTooltip>
              </div>
              <div v-if="dstPieExpanded" class="hit-analysis-rank-chart-wrap">
                <div class="hit-analysis-rank-chart-head">
                  <ElRadioGroup v-model="dstPieRange" size="small" class="hit-analysis-rank-toggle">
                    <ElRadioButton value="top">前10</ElRadioButton>
                    <ElRadioButton value="bottom">后10</ElRadioButton>
                  </ElRadioGroup>
                </div>
                <div id="hit-analysis-dst-pie" class="hit-analysis-chart pie-chart"></div>
              </div>
              <div class="hit-analysis-rank-table-wrap">
                <ElTable :data="sortedHitAnalysisData?.dstIpHits ?? []" border size="small" max-height="280" style="width:100%">
                  <ElTableColumn type="index" label="序号" width="50" />
                  <ElTableColumn label="IP" min-width="120">
                    <template #default="{ row }">
                      <span class="hit-rank-ip-cell">
                        <IpIdentityIcon :ips="row.name ? [row.name] : []" />
                        <span>{{ row.name }}</span>
                      </span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn prop="hitCount" label="命中次数" min-width="90" sortable />
                  <ElTableColumn prop="lastHitTime" label="最近命中时间" min-width="150" sortable />
                </ElTable>
              </div>
            </div>
          </div>
        </div>

        <div class="hit-analysis-rank-row">
          <!-- 目的端口命中 -->
          <div class="hit-analysis-rank-block">
            <div class="hit-analysis-rank-header">
              <span class="hit-analysis-section-title">目的端口</span>
              <div class="hit-analysis-rank-stats">
                <ElTag size="small" :type="getHitRateTagType(computedHitRates?.port.rate)" effect="light">命中率：{{ computedHitRates?.port.rate != null ? computedHitRates.port.rate + '%' : '—' }}</ElTag>
              </div>
              <ElButton size="small" type="primary" :disabled="!((computedHitRates?.port.totalHitCount ?? 0) > 0) || computedHitRates?.port.rate === 100" @click="openHitConverge('dstPort')">收敛</ElButton>
              <ElTooltip placement="top" effect="light" :disabled="rawPortLines.length <= 3">
                <template #content>
                  <div class="hit-raw-lines">
                    <div v-for="(line, idx) in rawPortLines" :key="idx">{{ line }}</div>
                  </div>
                </template>
                <span v-if="rawPortInline" class="hit-analysis-raw-inline">原始：{{ rawPortInline }}</span>
              </ElTooltip>
            </div>
            <div class="hit-analysis-rank-body">
              <div class="hit-analysis-rank-chart-toggle">
                <ElTooltip :content="portPieExpanded ? '收起饼图' : '展开饼图'" placement="top">
                  <ElButton link class="chart-collapse-btn" @click="portPieExpanded = !portPieExpanded">
                    <ElIcon :size="14"><DArrowLeft v-if="portPieExpanded" /><DArrowRight v-else /></ElIcon>
                  </ElButton>
                </ElTooltip>
              </div>
              <div v-if="portPieExpanded" class="hit-analysis-rank-chart-wrap">
                <div class="hit-analysis-rank-chart-head">
                  <ElRadioGroup v-model="portPieRange" size="small" class="hit-analysis-rank-toggle">
                    <ElRadioButton value="top">前10</ElRadioButton>
                    <ElRadioButton value="bottom">后10</ElRadioButton>
                  </ElRadioGroup>
                </div>
                <div id="hit-analysis-dst-port-pie" class="hit-analysis-chart pie-chart"></div>
              </div>
              <div class="hit-analysis-rank-table-wrap">
                <ElTable :data="sortedHitAnalysisData?.dstPortHits ?? []" border size="small" max-height="280" style="width:100%">
                  <ElTableColumn type="index" label="序号" width="50" />
                  <ElTableColumn prop="name" label="端口" min-width="80" />
                  <ElTableColumn prop="hitCount" label="命中次数" min-width="90" sortable />
                  <ElTableColumn prop="lastHitTime" label="最近命中时间" min-width="150" sortable />
                </ElTable>
              </div>
            </div>
          </div>

        </div>

        <!-- 策略命中信息 -->
        <div class="hit-analysis-section">
          <div class="hit-analysis-section-title-row">
            <span class="hit-analysis-section-title">策略命中信息</span>
            <span class="hit-stats">
              <ElTag size="small" :type="(hitAnalysisRowData.hitCount ?? 0) > 0 ? undefined : 'info'" effect="light">命中次数：{{ formatHitCount(hitAnalysisRowData.hitCount) || '-' }}</ElTag>
              <ElTag size="small" :type="getHitRateTagType(hitAnalysisRowData.hitPolicyRate)" effect="light">命中率：{{ hitAnalysisRowData.hitPolicyRate ?? '-' }}%</ElTag>
            </span>
            <ElButton size="small" type="primary" :disabled="!((hitAnalysisRowData.hitPolicyRate ?? 100) > 0 && (hitAnalysisRowData.hitPolicyRate ?? 100) < 100 && (hitAnalysisRowData.hitCount ?? 0) > 0)" @click="openHitConverge('policy')">收敛</ElButton>
          </div>
          <div class="detail-table-wrap hit-analysis-access-table">
            <ElTable :data="sortedHitAnalysisData?.accessList ?? []" border size="small" max-height="200">
              <ElTableColumn type="index" label="序号" width="50" />
              <ElTableColumn label="源IP" min-width="100">
                <template #default="{ row }">
                  <span class="hit-rank-ip-cell">
                    <IpIdentityIcon :ips="row.srcIp ? [row.srcIp] : []" />
                    <span>{{ row.srcIp }}</span>
                  </span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="目的IP" min-width="100">
                <template #default="{ row }">
                  <span class="hit-rank-ip-cell">
                    <IpIdentityIcon :ips="row.dstIp ? [row.dstIp] : []" />
                    <span>{{ row.dstIp }}</span>
                  </span>
                </template>
              </ElTableColumn>
              <ElTableColumn prop="dstPort" label="端口" width="70" />
              <ElTableColumn prop="protocol" label="协议" width="70" />
              <ElTableColumn label="snat" min-width="110">
                <template #default="{ row }">
                  <span class="hit-rank-ip-cell">
                    <IpIdentityIcon :ips="row.natSrcIp && row.natSrcIp !== '-' ? [row.natSrcIp] : []" />
                    <span>{{ row.natSrcIp }}</span>
                  </span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="dnat" min-width="110">
                <template #default="{ row }">
                  <span class="hit-rank-ip-cell">
                    <IpIdentityIcon :ips="row.transformDest && row.transformDest !== '-' ? [row.transformDest] : []" />
                    <span>{{ row.transformDest }}</span>
                  </span>
                </template>
              </ElTableColumn>
              <ElTableColumn prop="firstTime" label="首次命中时间" width="130" sortable />
              <ElTableColumn prop="lastTime" label="最后命中时间" width="130" sortable />
              <ElTableColumn prop="count" label="命中次数" width="80" sortable />
              <template #empty><div class="table-empty">暂无策略访问记录</div></template>
            </ElTable>
          </div>
        </div>
      </div>
      <template #footer></template>
    </ElDialog>

    <!-- 下载报告弹窗：勾选下载内容，单个 xlsx 分 sheet -->
    <ElDialog
      v-model="reportDownloadVisible"
      title="下载报告"
      width="480px"
      append-to-body
      destroy-on-close
    >
      <div class="report-download-form">
        <div class="report-download-form__row">
          <span class="report-download-form__label">策略名称</span>
          <span class="report-download-form__value">{{ hitAnalysisRowData?.name ?? '-' }}</span>
        </div>
        <div class="report-download-form__row">
          <span class="report-download-form__label">时间范围</span>
          <ElDatePicker
            v-model="reportTimeRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            class="report-download-time-picker"
          />
        </div>
        <div class="report-download-form__row">
          <span class="report-download-form__label">排序字段</span>
          <ElRadioGroup v-model="reportSortField" size="small">
            <ElRadioButton
              v-for="opt in HIT_SORT_FIELD_OPTIONS"
              :key="opt.value"
              :value="opt.value"
            >{{ opt.label }}</ElRadioButton>
          </ElRadioGroup>
        </div>
        <div class="report-download-form__row">
          <span class="report-download-form__label">下载内容</span>
          <ElCheckboxGroup v-model="reportDownloadKeys" class="report-download-checkboxes">
            <ElCheckbox
              v-for="opt in reportDownloadOptions"
              :key="opt.key"
              :value="opt.key"
            >{{ opt.label }}</ElCheckbox>
          </ElCheckboxGroup>
        </div>
      </div>
      <template #footer>
        <ElButton @click="reportDownloadVisible = false">取消</ElButton>
        <ElButton
          type="primary"
          :loading="reportDownloading"
          :disabled="reportDownloadKeys.length === 0 || !reportTimeRange"
          @click="confirmReportDownload"
        >下载</ElButton>
      </template>
    </ElDialog>

    <!-- 收敛弹窗 -->
    <ElDialog v-model="hitConvergeVisible" width="min(1280px, 96vw)" fullscreen destroy-on-close class="hit-converge-dialog">
      <template #header="{ titleId, titleClass }">
        <div class="hit-converge-dialog__header">
          <span :id="titleId" :class="titleClass">策略收敛</span>
          <DialogPrototypeDoc doc-key="policy-analysis-hit-converge" business-short-name="策略收敛" />
        </div>
      </template>
      <template v-if="hitConvergeRowData">
        <!-- 顶部：收敛配置 -->
        <div class="hit-converge-config">
          <div class="hit-converge-config-row">
            <ElTooltip content="采集时间范围" placement="top" :show-after="200">
              <ElIcon class="hit-converge-config-icon"><Clock /></ElIcon>
            </ElTooltip>
            <ElRadioGroup v-model="convergeTimeRange" size="small">
              <ElRadioButton value="today">今日</ElRadioButton>
              <ElRadioButton value="7d">最近7天</ElRadioButton>
              <ElRadioButton value="1m">最近1个月</ElRadioButton>
              <ElRadioButton value="3m">最近3个月</ElRadioButton>
              <ElRadioButton value="6m">最近6个月</ElRadioButton>
              <ElRadioButton value="1y">最近1年</ElRadioButton>
              <ElRadioButton value="custom">自定义</ElRadioButton>
            </ElRadioGroup>
            <ElDatePicker
              v-if="convergeTimeRange === 'custom'"
              v-model="convergeCustomRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始"
              end-placeholder="结束"
              size="small"
              style="margin-left:8px"
            />
          </div>
          <div v-if="convergeAnalyzed && convergeData" class="hit-converge-suggestion">
            {{ convergeData.convergeSuggestion }}
          </div>
        </div>

        <!-- 下方：左右分栏 -->
        <div class="hit-converge-layout">
          <!-- 左侧：收敛分析（4个区块纵向排列） -->
          <div class="hit-converge-left">
            <!-- 策略命中信息 -->
            <div class="hit-converge-block">
              <div class="hit-converge-block-header">
                <span class="hit-converge-block-title">策略收敛</span>
                <span class="hit-converge-block-stats">
                  <ElTag size="small" :type="getHitRateTagType(convergeData?.policyHitRate ?? hitAnalysisRowData?.hitPolicyRate)">命中率：{{ convergeData?.policyHitRate ?? hitAnalysisRowData?.hitPolicyRate ?? '-' }}%</ElTag>
                  <ElTag size="small" :type="(convergeData?.policyHitCount ?? hitAnalysisRowData?.hitCount ?? 0) > 0 ? undefined : 'info'">命中数：{{ formatHitCount(convergeData?.policyHitCount ?? hitAnalysisRowData?.hitCount) || '-' }}</ElTag>
                </span>
              </div>
              <template v-if="convergeAnalyzed && convergeData">
                <div class="hit-converge-compare">
                  <!-- 收敛策略名称 -->
                  <div class="hit-converge-policy-name-row">
                    <span class="hit-converge-policy-name-label">收敛策略名称</span>
                    <ElInput v-model="convergePolicyName" size="small" placeholder="收敛策略名称" class="hit-converge-policy-name-input" @input="generateConvergeCommand" />
                  </div>
                  <!-- 源IP 逐对象对比 -->
                  <div class="hit-converge-compare-row">
                    <div class="hit-converge-compare-header">
                      <span class="hit-converge-compare-label"><span class="hit-converge-dim-name">源IP</span>（命中率<span :class="getHitRateClass(convergeData.srcHitRate)">{{ convergeData.srcHitRate != null ? convergeData.srcHitRate + '%' : '—' }}</span>）</span>
                      <template v-if="convergeData.srcHitRate === 100">
                        <ElTag size="small" type="success" class="converge-no-need-tag">无需收敛</ElTag>
                      </template>
                      <span v-else-if="(convergeData.srcHitCount ?? 0) > 0" class="hit-converge-compare-actions">
                        <label class="converge-radio-label" :class="{ 'is-checked': convergeSrcFormat === 'mask' }" @click="convergeSrcFormat = 'mask'"><span class="converge-radio-dot"></span>按掩码收敛</label>
                        <label class="converge-radio-label" :class="{ 'is-checked': convergeSrcFormat === 'ip' }" @click="convergeSrcFormat = 'ip'"><span class="converge-radio-dot"></span>按IP收敛</label>
                        <label class="converge-radio-label converge-radio-label--none" :class="{ 'is-checked': convergeSrcFormat === 'none' }" @click="convergeSrcFormat = 'none'"><span class="converge-radio-dot"></span>不收敛</label>
                      </span>
                    </div>
                    <template v-if="convergeData.srcHitRate === 100">
                      <!-- 100% 命中，无需收敛 → 不显示明细与汇总 -->
                    </template>
                    <template v-else-if="convergeSrcFormat !== 'none' && convergeSrcRows.length > 0">
                      <!-- v4.0 六列明细表 -->
                      <div class="converge-items-wrap converge-items-wrap--v4">
                        <div class="converge-items-header converge-items-header--v4">
                          <span class="converge-items-cell converge-items-cell--name">原始信息</span>
                          <span class="converge-items-cell converge-items-cell--unhit">未命中IP</span>
                          <span class="converge-items-cell converge-items-cell--hit">命中IP</span>
                          <span class="converge-items-cell converge-items-cell--action">收敛类型</span>
                          <span class="converge-items-cell converge-items-cell--objname">新增对象名称</span>
                          <span class="converge-items-cell converge-items-cell--convval">收敛后IP</span>
                        </div>
                        <div v-for="row in convergeSrcRows" :key="row.originalValue + (row.isObject ? '-obj' : '-nonobj')" class="converge-items-row converge-items-row--v4" :class="'converge-items-row--' + row.hitStatus">
                          <!-- 原始信息 -->
                          <span class="converge-items-cell converge-items-cell--name" :title="row.originalValue">
                            {{ row.originalValue }}
                          </span>
                          <!-- 未命中IP -->
                          <span class="converge-items-cell converge-items-cell--unhit" :title="row.unhitValues.join(', ')">
                            <span v-if="row.unhitValues.length === 0 && row.hitStatus !== 'partial'" class="converge-empty-cell">—</span>
                            <span v-else-if="row.unhitValues.length > 0" class="converge-unhit-text">{{ row.unhitValues.join(', ') }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                          <!-- 命中IP -->
                          <span class="converge-items-cell converge-items-cell--hit" :title="row.hitValues.join(', ')">
                            <span v-if="row.hitStatus === 'none'" class="converge-empty-cell">—</span>
                            <span v-else class="converge-hit-text">{{ row.hitValues.join(', ') }}</span>
                          </span>
                          <!-- 收敛类型 -->
                          <span class="converge-items-cell converge-items-cell--action">
                            <ElSelect
                              :model-value="row.convergeAction"
                              size="small"
                              class="converge-action-select"
                              :disabled="row.availableActions.length <= 1"
                              @update:model-value="(val: ConvergeActionType) => onConvergeActionChange(row, val, 'src')"
                            >
                              <ElOption
                                v-for="act in row.availableActions"
                                :key="act"
                                :label="getConvergeActionLabel(act, false)"
                                :value="act"
                              />
                            </ElSelect>
                          </span>
                          <!-- 新增对象名称 -->
                          <span class="converge-items-cell converge-items-cell--objname" :title="row.newObjectName">
                            <span v-if="row.objectNameEditable" class="converge-editable-cell">
                              <span class="converge-readonly-text">{{ row.newObjectName }}</span>
                              <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'name', 'src')"><Edit /></ElIcon>
                            </span>
                            <span v-else-if="row.newObjectName" class="converge-readonly-text">{{ row.newObjectName }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                          <!-- 收敛后IP -->
                          <span class="converge-items-cell converge-items-cell--convval" :title="row.convergedValue">
                            <span v-if="row.convergedValueEditable" class="converge-editable-cell">
                              <span class="converge-readonly-text">{{ row.convergedValue }}</span>
                              <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'value', 'src')"><Edit /></ElIcon>
                            </span>
                            <span v-else-if="row.convergedValue" class="converge-readonly-text">{{ row.convergedValue }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                        </div>
                      </div>
                      <!-- 收敛汇总区（暂隐藏，后续可能需要） -->
                      <div v-if="false" class="converge-summary">
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">收敛新增地址对象：</span>
                          <ElInput v-model="convergeSrcObjectName" size="small" placeholder="输入对象名称" class="converge-object-name-input" />
                        </div>
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">对象地址：</span>
                          <ElInput v-model="convergeSrcNewAddr" type="textarea" :rows="2" size="small" placeholder="收敛后地址" class="converge-addr-input" />
                        </div>
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">收敛引用对象：</span>
                          <ElSelect
                            v-model="convergeSrcRefObjects"
                            multiple
                            filterable
                            collapse-tags
                            placeholder="可选"
                            size="small"
                            class="converge-ref-select"
                          >
                            <ElOption
                              v-for="o in convergeSrcAvailableObjects"
                              :key="o"
                              :label="o"
                              :value="o"
                            />
                          </ElSelect>
                        </div>
                      </div>
                    </template>
                    <template v-else>
                    </template>
                  </div>

                  <!-- 目的IP 逐对象对比 -->
                  <div class="hit-converge-compare-row">
                    <div class="hit-converge-compare-header">
                      <span class="hit-converge-compare-label"><span class="hit-converge-dim-name">目的IP</span>（命中率<span :class="getHitRateClass(convergeData.dstHitRate)">{{ convergeData.dstHitRate != null ? convergeData.dstHitRate + '%' : '—' }}</span>）</span>
                      <template v-if="convergeData.dstHitRate === 100">
                        <ElTag size="small" type="success" class="converge-no-need-tag">无需收敛</ElTag>
                      </template>
                      <span v-else-if="(convergeData.dstHitCount ?? 0) > 0" class="hit-converge-compare-actions">
                        <label class="converge-radio-label" :class="{ 'is-checked': convergeDstFormat === 'mask' }" @click="convergeDstFormat = 'mask'"><span class="converge-radio-dot"></span>按掩码收敛</label>
                        <label class="converge-radio-label" :class="{ 'is-checked': convergeDstFormat === 'ip' }" @click="convergeDstFormat = 'ip'"><span class="converge-radio-dot"></span>按IP收敛</label>
                        <label class="converge-radio-label converge-radio-label--none" :class="{ 'is-checked': convergeDstFormat === 'none' }" @click="convergeDstFormat = 'none'"><span class="converge-radio-dot"></span>不收敛</label>
                      </span>
                    </div>
                    <template v-if="convergeData.dstHitRate === 100">
                      <!-- 100% 命中，无需收敛 → 不显示明细与汇总 -->
                    </template>
                    <template v-else-if="convergeDstFormat !== 'none' && convergeDstRows.length > 0">
                      <!-- v4.0 六列明细表 -->
                      <div class="converge-items-wrap converge-items-wrap--v4">
                        <div class="converge-items-header converge-items-header--v4">
                          <span class="converge-items-cell converge-items-cell--name">原始信息</span>
                          <span class="converge-items-cell converge-items-cell--unhit">未命中IP</span>
                          <span class="converge-items-cell converge-items-cell--hit">命中IP</span>
                          <span class="converge-items-cell converge-items-cell--action">收敛类型</span>
                          <span class="converge-items-cell converge-items-cell--objname">新增对象名称</span>
                          <span class="converge-items-cell converge-items-cell--convval">收敛后IP</span>
                        </div>
                        <div v-for="row in convergeDstRows" :key="row.originalValue + (row.isObject ? '-obj' : '-nonobj')" class="converge-items-row converge-items-row--v4" :class="'converge-items-row--' + row.hitStatus">
                          <span class="converge-items-cell converge-items-cell--name" :title="row.originalValue">
                            {{ row.originalValue }}
                          </span>
                          <span class="converge-items-cell converge-items-cell--unhit" :title="row.unhitValues.join(', ')">
                            <span v-if="row.unhitValues.length === 0 && row.hitStatus !== 'partial'" class="converge-empty-cell">—</span>
                            <span v-else-if="row.unhitValues.length > 0" class="converge-unhit-text">{{ row.unhitValues.join(', ') }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                          <span class="converge-items-cell converge-items-cell--hit" :title="row.hitValues.join(', ')">
                            <span v-if="row.hitStatus === 'none'" class="converge-empty-cell">—</span>
                            <span v-else class="converge-hit-text">{{ row.hitValues.join(', ') }}</span>
                          </span>
                          <span class="converge-items-cell converge-items-cell--action">
                            <ElSelect
                              :model-value="row.convergeAction"
                              size="small"
                              class="converge-action-select"
                              :disabled="row.availableActions.length <= 1"
                              @update:model-value="(val: ConvergeActionType) => onConvergeActionChange(row, val, 'dst')"
                            >
                              <ElOption
                                v-for="act in row.availableActions"
                                :key="act"
                                :label="getConvergeActionLabel(act, false)"
                                :value="act"
                              />
                            </ElSelect>
                          </span>
                          <span class="converge-items-cell converge-items-cell--objname" :title="row.newObjectName">
                            <span v-if="row.objectNameEditable" class="converge-editable-cell">
                              <span class="converge-readonly-text">{{ row.newObjectName }}</span>
                              <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'name', 'dst')"><Edit /></ElIcon>
                            </span>
                            <span v-else-if="row.newObjectName" class="converge-readonly-text">{{ row.newObjectName }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                          <span class="converge-items-cell converge-items-cell--convval" :title="row.convergedValue">
                            <span v-if="row.convergedValueEditable" class="converge-editable-cell">
                              <span class="converge-readonly-text">{{ row.convergedValue }}</span>
                              <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'value', 'dst')"><Edit /></ElIcon>
                            </span>
                            <span v-else-if="row.convergedValue" class="converge-readonly-text">{{ row.convergedValue }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                        </div>
                      </div>
                      <!-- 收敛汇总区（暂隐藏，后续可能需要） -->
                      <div v-if="false" class="converge-summary">
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">收敛新增地址对象：</span>
                          <ElInput v-model="convergeDstObjectName" size="small" placeholder="输入对象名称" class="converge-object-name-input" />
                        </div>
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">对象地址：</span>
                          <ElInput v-model="convergeDstNewAddr" type="textarea" :rows="2" size="small" placeholder="收敛后地址" class="converge-addr-input" />
                        </div>
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">收敛引用对象：</span>
                          <ElSelect
                            v-model="convergeDstRefObjects"
                            multiple
                            filterable
                            collapse-tags
                            placeholder="可选"
                            size="small"
                            class="converge-ref-select"
                          >
                            <ElOption
                              v-for="o in convergeDstAvailableObjects"
                              :key="o"
                              :label="o"
                              :value="o"
                            />
                          </ElSelect>
                        </div>
                      </div>
                    </template>
                    <template v-else>
                    </template>
                  </div>

                  <!-- 目的端口 逐对象对比 -->
                  <div class="hit-converge-compare-row">
                    <div class="hit-converge-compare-header">
                      <span class="hit-converge-compare-label"><span class="hit-converge-dim-name">目的端口</span>（命中率<span :class="getHitRateClass(convergeData.dstPortHitRate)">{{ convergeData.dstPortHitRate != null ? convergeData.dstPortHitRate + '%' : '—' }}</span>）</span>
                      <template v-if="convergeData.dstPortHitRate === 100">
                        <ElTag size="small" type="success" class="converge-no-need-tag">无需收敛</ElTag>
                      </template>
                      <span v-else-if="(convergeData.dstPortHitCount ?? 0) > 0" class="hit-converge-compare-actions">
                        <label class="converge-radio-label" :class="{ 'is-checked': convergePortChecked }" @click="convergePortChecked = true"><span class="converge-radio-dot"></span>收敛端口</label>
                        <label class="converge-radio-label converge-radio-label--none" :class="{ 'is-checked': !convergePortChecked }" @click="convergePortChecked = false"><span class="converge-radio-dot"></span>不收敛</label>
                      </span>
                    </div>
                    <template v-if="convergeData.dstPortHitRate === 100">
                      <!-- 100% 命中，无需收敛 → 不显示明细与汇总 -->
                    </template>
                    <template v-else-if="convergePortChecked && convergePortRows.length > 0">
                      <!-- v4.0 六列明细表（端口维度） -->
                      <div class="converge-items-wrap converge-items-wrap--v4">
                        <div class="converge-items-header converge-items-header--v4">
                          <span class="converge-items-cell converge-items-cell--name">原始信息</span>
                          <span class="converge-items-cell converge-items-cell--unhit">未命中端口</span>
                          <span class="converge-items-cell converge-items-cell--hit">命中端口</span>
                          <span class="converge-items-cell converge-items-cell--action">收敛类型</span>
                          <span class="converge-items-cell converge-items-cell--objname">新增对象名称</span>
                          <span class="converge-items-cell converge-items-cell--convval">收敛后端口</span>
                        </div>
                        <div v-for="row in convergePortRows" :key="row.originalValue + (row.isObject ? '-obj' : '-nonobj')" class="converge-items-row converge-items-row--v4" :class="'converge-items-row--' + row.hitStatus">
                          <span class="converge-items-cell converge-items-cell--name" :title="row.originalValue">
                            {{ row.originalValue }}
                          </span>
                          <span class="converge-items-cell converge-items-cell--unhit">
                            <span v-if="row.unhitValues.length === 0 && row.hitStatus !== 'partial'" class="converge-empty-cell">—</span>
                            <span v-else-if="row.unhitValues.length > 0" class="converge-unhit-text">{{ row.unhitValues.join(', ') }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                          <span class="converge-items-cell converge-items-cell--hit">
                            <span v-if="row.hitStatus === 'none'" class="converge-empty-cell">—</span>
                            <span v-else class="converge-hit-text">{{ row.hitValues.join(', ') }}</span>
                          </span>
                          <span class="converge-items-cell converge-items-cell--action">
                            <ElSelect
                              :model-value="row.convergeAction"
                              size="small"
                              class="converge-action-select"
                              :disabled="row.availableActions.length <= 1"
                              @update:model-value="(val: ConvergeActionType) => onConvergeActionChange(row, val, 'port')"
                            >
                              <ElOption
                                v-for="act in row.availableActions"
                                :key="act"
                                :label="getConvergeActionLabel(act, true)"
                                :value="act"
                              />
                            </ElSelect>
                          </span>
                          <span class="converge-items-cell converge-items-cell--objname" :title="row.newObjectName">
                            <span v-if="row.objectNameEditable" class="converge-editable-cell">
                              <span class="converge-readonly-text">{{ row.newObjectName }}</span>
                              <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'name', 'port')"><Edit /></ElIcon>
                            </span>
                            <span v-else-if="row.newObjectName" class="converge-readonly-text">{{ row.newObjectName }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                          <span class="converge-items-cell converge-items-cell--convval" :title="row.convergedValue">
                            <span v-if="row.convergedValueEditable" class="converge-editable-cell">
                              <span class="converge-readonly-text">{{ row.convergedValue }}</span>
                              <ElIcon class="converge-edit-icon" size="12" @click.stop="openConvergeEdit(row, 'value', 'port')"><Edit /></ElIcon>
                            </span>
                            <span v-else-if="row.convergedValue" class="converge-readonly-text">{{ row.convergedValue }}</span>
                            <span v-else class="converge-empty-cell">—</span>
                          </span>
                        </div>
                      </div>
                      <!-- 收敛汇总区（暂隐藏，后续可能需要） -->
                      <div v-if="false" class="converge-summary">
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">收敛新增地址对象：</span>
                          <ElInput v-model="convergePortObjectName" size="small" placeholder="输入对象名称" class="converge-object-name-input" />
                        </div>
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">对象协议/端口：</span>
                          <ElInput v-model="convergePortNewAddr" type="textarea" :rows="2" size="small" placeholder="如 TCP_443" class="converge-addr-input" />
                        </div>
                        <div class="converge-summary-row">
                          <span class="converge-summary-label">收敛引用服务对象：</span>
                          <ElSelect
                            v-model="convergePortRefObjects"
                            multiple
                            filterable
                            collapse-tags
                            placeholder="可选"
                            size="small"
                            class="converge-ref-select"
                          >
                            <ElOption
                              v-for="o in convergePortAvailableObjects"
                              :key="o"
                              :label="o"
                              :value="o"
                            />
                          </ElSelect>
                        </div>
                      </div>
                    </template>
                    <template v-else>
                    </template>
                  </div>
                </div>
                <div v-if="(convergeData.policyHitRate ?? 100) > 0 && (convergeData.policyHitRate ?? 100) < 100" class="hit-converge-confirm-row">
                  <ElButton size="small" type="primary" @click="generateConvergeCommand()">更新配置命令</ElButton>
                </div>
              </template>
            </div>
          </div>

          <!-- 右侧：配置命令 -->
          <div class="hit-converge-right">
            <div class="hit-converge-cmd-head">
              <span class="hit-converge-panel-title">配置命令</span>
              <div class="hit-converge-cmd-actions">
                <ElRadioGroup v-model="convergeMode" size="small" @change="() => { if (convergeAnalyzed) onConvergeAnalyze(); }">
                  <ElRadioButton value="addHit">新增策略</ElRadioButton>
                  <ElRadioButton value="delUnhit">修改策略</ElRadioButton>
                </ElRadioGroup>
                <ElButton size="small" :icon="CopyDocument" @click="onCopyConvergeCmd">复制</ElButton>
                <ElButton size="small" :icon="Download" @click="onDownloadConvergeCmd">下载</ElButton>
              </div>
            </div>
            <div class="hit-converge-cmd-body">
              <ElInput
                v-model="convergeCommand"
                type="textarea"
                readonly
                :autosize="{ minRows: 18, maxRows: 28 }"
                class="hit-converge-cmd-text"
                placeholder="请先点击左侧「确定」生成收敛分析，再选择「收敛xxx」按钮查看对应命令"
              />
            </div>
            <div class="hit-converge-cmd-footer">
              <ElButton size="small" type="primary" @click="onTicketDispatch">工单下发</ElButton>
              <ElButton size="small" type="primary" :loading="isDispatching" @click="onDirectDispatch">直接下发</ElButton>
            </div>
          </div>
        </div>
      </template>

    </ElDialog>

    <!-- 对象引用检查警示弹窗 -->
    <ElDialog v-model="convergeWarnVisible" title="操作风险警示" width="520px" class="converge-warn-dialog" :close-on-click-modal="false">
      <div class="converge-warn-body">
        <ElAlert type="error" :closable="false" show-icon>
          <template #title>
            <div style="white-space: pre-line;">{{ convergeWarnMessage }}</div>
          </template>
        </ElAlert>
      </div>
      <template #footer>
        <div class="converge-warn-footer">
          <ElButton type="danger" @click="onConvergeWarnContinue">继续下发</ElButton>
          <ElButton @click="onConvergeWarnCancel">取消下发</ElButton>
        </div>
      </template>
    </ElDialog>

    <!-- 收敛编辑弹窗 -->
    <ElDialog v-model="convergeEditVisible" title="编辑" width="400px" class="converge-edit-dialog" :close-on-click-modal="false" @close="cancelConvergeEdit">
      <div class="converge-edit-body">
        <ElInput
          v-model="convergeEditTempValue"
          type="textarea"
          :rows="3"
          size="small"
          placeholder="输入值"
        />
        <div v-if="convergeEditError" class="converge-edit-error">{{ convergeEditError }}</div>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <ElButton type="primary" @click="confirmConvergeEdit">确定</ElButton>
          <ElButton @click="cancelConvergeEdit">取消</ElButton>
        </div>
      </template>
    </ElDialog>

  </PageContent>

  <!-- 页面说明弹窗 -->
  <ElDialog v-model="pageDocVisible" title="页面说明" width="720px" class="page-doc-dialog">
    <!-- 顶部导航按钮区（固定导航，不属于 Markdown 正文） -->
    <div class="page-doc-nav">
      <ElButton
        size="small"
        :type="activeDocTab === 'page-doc' ? 'primary' : 'default'"
        @click="switchDocTab('page-doc')"
      >页面说明</ElButton>
      <ElButton
        size="small"
        :type="activeDocTab === 'prd' ? 'primary' : 'default'"
        @click="switchDocTab('prd')"
      >PRD 文档</ElButton>
      <ElButton
        size="small"
        :type="activeDocTab === 'dev-tasks' ? 'primary' : 'default'"
        @click="switchDocTab('dev-tasks')"
      >研发任务清单</ElButton>
      <ElDivider direction="vertical" />
      <template v-for="comp in PAGE_PUBLIC_COMPONENTS" :key="comp.key">
        <ElButton
          size="small"
          @click="openComponentDoc(comp.key, comp.name)"
        >{{ comp.name }}</ElButton>
      </template>
    </div>
    <div v-loading="pageDocLoading" class="page-doc-body">
      <div v-if="activeDocTab === 'page-doc' && pageDocVersions.length > 1" class="page-doc-version-tabs">
        <ElButton
          v-for="(v, i) in pageDocVersions"
          :key="v.title"
          size="small"
          :type="activePageDocVersion === i ? 'primary' : 'default'"
          @click="activePageDocVersion = i"
        >{{ v.title }}</ElButton>
      </div>
      <template v-if="parsedDocSections.length">
        <div v-for="section in parsedDocSections" :key="section.heading" class="page-doc-section">
          <h3>{{ section.heading }}</h3>
          <pre class="page-doc-section__content">{{ section.content }}</pre>
        </div>
      </template>
      <p v-else-if="!pageDocLoading" class="page-doc-empty">文档建设中……</p>
    </div>
    <template #footer>
      <ElButton @click="pageDocVisible = false">关闭</ElButton>
    </template>
  </ElDialog>

  <!-- 公共组件说明子弹窗 -->
  <ElDialog v-model="componentDocVisible" :title="componentDocTitle" width="640px" class="page-doc-dialog">
    <div v-loading="componentDocLoading" class="page-doc-body">
      <template v-if="parsedComponentDocSections.length">
        <div v-for="section in parsedComponentDocSections" :key="section.heading" class="page-doc-section">
          <h3>{{ section.heading }}</h3>
          <pre class="page-doc-section__content">{{ section.content }}</pre>
        </div>
      </template>
      <p v-else-if="!componentDocLoading" class="page-doc-empty">文档建设中……</p>
    </div>
    <template #footer>
      <ElButton @click="componentDocVisible = false">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
/* ====== 命中分析弹窗 ====== */
.hit-analysis-dialog :deep(.el-dialog__body) {
  max-height: calc(100vh - 110px);
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px 20px;
}
.hit-analysis-dialog-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hit-analysis-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
/* 策略信息紧凑条 */
.hit-analysis-policy-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  padding: 8px 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  width: 100%;
  box-sizing: border-box;
  flex-wrap: wrap;
}
.policy-bar-name {
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.policy-bar-sep {
  color: var(--el-text-color-placeholder);
}
.policy-bar-id {
  color: var(--el-text-color-secondary);
  font-family: monospace;
}
.policy-bar-colon {
  color: var(--el-text-color-placeholder);
  margin: 0 2px;
}
.policy-bar-arrow {
  color: var(--el-text-color-placeholder);
  margin: 0 2px;
  font-weight: 600;
}
/* 源IP：蓝色背景+字体 */
.policy-bar-addr--src {
  background: #ecf5ff;
  color: #409eff;
  padding: 1px 6px;
  border-radius: 4px;
  font-family: monospace;
  font-size: 12px;
}
/* 目的IP + 服务：绿色背景+字体 */
.policy-bar-addr--dst,
.policy-bar-addr--svc {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
  padding: 1px 6px;
  border-radius: 4px;
  font-family: monospace;
  font-size: 12px;
}
/* 全局工具栏 */
.hit-analysis-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0;
  margin: 0;
}
.hit-analysis-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
/* 命中分析弹窗：排序字段配置 */
.hit-analysis-sort-config {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  margin: 12px 0 0;
}
.hit-analysis-sort-config__label {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.hit-analysis-trend {
  width: 100%;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 12px;
  box-sizing: border-box;
}
.hit-analysis-section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}
.hit-analysis-toolbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.trend-time-tabs {
  display: flex;
  align-items: center;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  overflow: hidden;
}
.trend-time-tab {
  padding: 4px 14px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  border-right: 1px solid var(--el-border-color);
  white-space: nowrap;
  transition: background 0.15s, color 0.15s;
}
.trend-time-tab:last-child {
  border-right: none;
}
.trend-time-tab:hover {
  background: var(--el-fill-color-light);
}
.trend-time-tab.is-active {
  background: var(--el-color-primary);
  color: #fff;
}
.trend-time-range-clickable {
  font-size: 12px;
  color: var(--el-color-primary);
  cursor: pointer;
  white-space: nowrap;
  padding: 2px 8px;
  border: 1px dashed var(--el-color-primary-light-5);
  border-radius: 4px;
  transition: background 0.15s;
}
.trend-time-range-clickable:hover {
  background: var(--el-color-primary-light-9);
}
/* 时间选择弹窗 */
.trend-time-picker-popup {
  display: flex;
  gap: 0;
}
.picker-popup-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  min-width: 120px;
  border-right: 1px solid var(--el-border-color-lighter);
}
.picker-quick-item {
  padding: 5px 12px;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  color: var(--el-text-color-regular);
  white-space: nowrap;
  transition: background 0.15s, color 0.15s;
}
.picker-quick-item:hover {
  background: var(--el-fill-color-light);
}
.picker-quick-item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.picker-popup-right {
  flex: 1;
  padding: 8px 12px;
  min-width: 0;
}
.picker-custom-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.picker-custom-row .el-input {
  width: 110px;
}
.picker-time-sep {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.picker-arrow {
  font-size: 14px;
  color: var(--el-text-color-placeholder);
}
.picker-popup-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
  margin-top: 8px;
}

/* 图表容器 */
.hit-analysis-chart {
  width: 100%;
  height: 100%;
}
.trend-chart {
  height: 200px;
}
.pie-chart {
  height: 240px;
}
/* 策略命中信息 */
.hit-analysis-section {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 12px;
  width: 100%;
  box-sizing: border-box;
}
.hit-analysis-section-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.hit-analysis-section-title-row .hit-analysis-section-title {
  margin-bottom: 0;
}
.hit-analysis-section-title-row .hit-stats {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
  min-width: 0;
}
.hit-analysis-access-table {
  margin-top: 4px;
}
.hit-analysis-access-table :deep(.el-table) {
  font-size: 12px;
}
/* 命中排行行（2列网格） */
.hit-analysis-rank-row {
  display: flex;
  flex-direction: column;
  width: 100%;
}
.hit-analysis-rank-block {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 12px;
  box-sizing: border-box;
  width: 100%;
  display: flex;
  flex-direction: column;
}
.hit-analysis-rank-block .hit-analysis-rank-body {
  flex: 1;
  min-height: 0;
}
.hit-analysis-rank-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.hit-analysis-rank-header .hit-analysis-section-title {
  margin-bottom: 0;
  flex-shrink: 0;
}
.hit-analysis-rank-stats {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
  min-width: 0;
}
.hit-analysis-rank-stats .el-tag {
  font-size: 11px;
}
.hit-analysis-rank-toggle :deep(.el-radio-button__inner) {
  font-size: 11px;
  padding: 3px 8px;
}
.hit-analysis-rank-body {
  display: flex;
  flex-direction: row;
  gap: 8px;
  min-width: 0;
}
.hit-analysis-raw-inline {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 360px;
  min-width: 0;
  flex-shrink: 1;
  margin-left: auto;
}
.hit-raw-lines {
  white-space: pre;
  line-height: 1.7;
  font-size: 12px;
}
.hit-analysis-trend-tip {
  color: var(--el-text-color-secondary);
  cursor: help;
  font-size: 14px;
}
.collection-overview-actions {
  display: flex;
  gap: 2px;
  align-items: center;
  margin-left: 4px;
  flex-shrink: 0;
}
.collection-action-btn {
  color: var(--el-color-primary);
  padding: 4px;
}
.collection-action-btn:hover {
  color: var(--el-color-primary-light-3);
}
.collection-action-btn--danger {
  color: var(--el-color-danger);
}
.collection-action-btn--danger:hover {
  color: var(--el-color-danger-light-3);
}
.converge-edit-error {
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
  margin-top: 6px;
}
.chart-collapse-btn {
  flex-shrink: 0;
  align-self: center;
  padding: 4px 2px;
  color: var(--el-text-color-secondary);
}
.hit-analysis-rank-table-wrap.is-full {
  flex: 1;
  min-width: 0;
}
.hit-analysis-rank-chart-toggle {
  flex: 0 0 28px;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hit-analysis-rank-chart-wrap {
  flex: 0 0 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.hit-analysis-rank-chart-head {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex-shrink: 0;
  margin-bottom: 4px;
}
.hit-analysis-rank-chart-wrap .hit-analysis-rank-toggle {
  align-self: flex-start;
  margin-bottom: 4px;
}
.hit-analysis-rank-table-wrap {
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.security-policy-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border: none;
  box-shadow: none;
}
.security-policy-layout {
  flex: 1;
  display: flex;
  gap: 12px;
  min-height: 0;
  overflow: hidden;
}
.right-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  overflow: hidden;
}
/* 流量采集配置统计概览 */
.collection-overview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
  font-size: 12px;
}
.collection-overview-stats {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.collection-stat-item {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--el-text-color-regular);
}
.collection-stat-item--clickable {
  cursor: pointer;
}
.collection-stat-item--clickable:hover .collection-stat-value {
  text-decoration: underline;
}
.collection-stat-label {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.collection-stat-label--green {
  color: var(--el-color-primary);
}
.collection-stat-value {
  color: var(--el-text-color-primary);
  font-weight: 500;
}
.collection-overview-device-name {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  white-space: nowrap;
  margin-left: auto;
}
.stat-num--ok {
  color: var(--el-color-success);
  font-weight: 600;
}
.stat-num--warn {
  color: var(--el-color-danger);
  font-weight: 600;
}
.stat-value--unconfig {
  color: var(--el-color-danger);
  font-weight: 600;
}
.stat-sep {
  color: var(--el-text-color-placeholder);
}
.collection-goto {
  color: var(--el-color-primary);
  cursor: pointer;
  margin-left: 4px;
  white-space: nowrap;
}
.collection-goto:hover {
  text-decoration: underline;
}
.collection-stat-divider {
  width: 1px;
  height: 14px;
  background: var(--el-border-color);
}
.collection-overview-entries {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}
.collection-entry {
  color: var(--el-color-primary);
  cursor: pointer;
  white-space: nowrap;
  font-weight: 500;
}
.collection-entry:hover {
  text-decoration: underline;
}
.search-bar {
  padding: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-fill-color-light);
}
.search-bar--engine {
  --search-mode-switch-h: 28px;
  --search-tab-active-bg: #e8f5f0;
  --search-tab-active-color: #047857;
  --search-tab-muted: #94a3b8;
  --search-engine-h: 40px;
}
/* 检索条与条件区整体卡片 */
.search-bar.search-bar--engine {
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  border-radius: 8px;
  padding: 12px;
}
.search-mode-tabs-wrap {
  display: inline-flex;
  align-items: flex-start;
  padding-bottom: 7px;
}
.search-mode-tabs-wrap--in-input {
  align-items: center;
  padding-bottom: 0;
  padding-right: 10px;
  margin-right: 2px;
  border-right: 1px solid var(--el-border-color);
}
.more-search-link__icon {
  transform: rotate(90deg);
  font-size: 16px;
}
.search-row.search-row--engine > :deep(.el-popover) {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
.search-row.search-row--engine :deep(.el-tooltip__trigger) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  outline: none;
}
.more-search-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--search-mode-switch-h);
  min-height: var(--search-mode-switch-h);
  padding: 0 10px;
  box-sizing: border-box;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--el-color-primary);
  font-size: 12px;
  line-height: 1.35;
  cursor: pointer;
  transition: background 0.15s;
}
.more-search-link--icon-only {
  width: auto;
  height: auto;
  min-height: unset;
  min-width: unset;
  padding: 2px;
  gap: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--el-color-primary);
  box-sizing: border-box;
}
.more-search-link--icon-only:hover {
  background: var(--el-fill-color-light);
}
.more-search-link:hover:not(.more-search-link--icon-only) {
  background: var(--el-color-primary-light-9);
}
.more-search-popover {
  padding: 4px 0;
}
.more-search-popover__row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.more-search-popover__row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}
.more-search-popover__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}
.more-search-popover__label--with-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.more-search-popover__tip-icon {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  cursor: help;
  vertical-align: middle;
}
.more-search-popover__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.more-search-popover__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
  margin-top: 4px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.more-search-pill {
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid var(--el-border-color);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font-size: 12px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s,
    color 0.15s;
}
.more-search-pill:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.more-search-pill.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.search-hit {
  color: var(--el-color-success);
  text-decoration: underline;
  background: transparent !important;
  font-weight: inherit;
  padding: 0;
}
mark.search-hit {
  background: transparent !important;
}
.search-mode-tabs {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
}
.search-mode-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  cursor: pointer;
  padding: 4px 12px;
  min-height: var(--search-mode-switch-h);
  box-sizing: border-box;
  font-size: 12px;
  line-height: 1.35;
  color: var(--el-text-color-secondary);
  background: transparent;
  white-space: nowrap;
  border-radius: 6px;
  transition:
    background 0.15s,
    color 0.15s;
}
.search-mode-tab:not(.is-active)::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -6px;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 5px solid transparent;
  border-right: 5px solid transparent;
  border-top: 5px solid var(--el-border-color-lighter);
  opacity: 0.5;
  pointer-events: none;
}
.search-mode-tab:hover:not(.is-active) {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}
.search-mode-tab.is-active {
  color: var(--el-color-primary);
  font-weight: 600;
  background: var(--el-color-primary-light-9);
  box-shadow: none;
}
.search-mode-tab.is-active::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -6px;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-top: 6px solid var(--el-color-primary-light-9);
  opacity: 1;
  pointer-events: none;
}
/* 嵌入输入框内：参考图样式（薄荷绿选中、灰字未选、竖线分隔），去掉底部小三角 */
.search-mode-tabs-wrap--in-input .search-mode-tab:not(.is-active)::after,
.search-mode-tabs-wrap--in-input .search-mode-tab.is-active::after {
  display: none;
}
.search-mode-tabs-wrap--in-input .search-mode-tab {
  color: var(--search-tab-muted);
  font-weight: 500;
}
.search-mode-tabs-wrap--in-input .search-mode-tab:hover:not(.is-active) {
  color: #64748b;
  background: transparent;
}
.search-mode-tabs-wrap--in-input .search-mode-tab.is-active {
  color: var(--search-tab-active-color);
  font-weight: 600;
  background: var(--search-tab-active-bg);
  box-shadow: none;
}
.search-normal-wrap,
.search-advanced-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.search-row--engine {
  display: flex;
  align-items: center;
  gap: 4px;
}
.search-engine-more-spacer {
  flex-shrink: 0;
  width: 22px;
  align-self: stretch;
  min-height: var(--search-engine-h);
  pointer-events: none;
}
.search-row.search-row--engine .search-input--engine {
  flex: 1;
  min-width: 0;
}
/* 普通检索 ElInput 与高级检索自定义外壳共用同一套「输入框」皮肤（对齐 large .el-input__wrapper） */
.search-row.search-row--engine .search-input--engine :deep(.el-input__wrapper),
.search-row.search-row--engine .search-input--engine.search-input--advanced {
  border-radius: 8px;
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  border: none;
  background-color: var(--el-bg-color);
}
.search-row.search-row--engine .search-input--engine :deep(.el-input__wrapper) {
  padding-left: 4px;
  /* 与 40px 行高、32px 查询按钮对齐：上下各约 4px 留白，右侧与之一致 */
  padding-right: 4px;
  min-height: var(--search-engine-h);
  height: var(--search-engine-h);
  box-sizing: border-box;
}
.search-row.search-row--engine .search-input--engine :deep(.el-input__prefix) {
  margin-right: 4px;
}
.search-row.search-row--engine .search-input--engine :deep(.el-input__prefix-inner) {
  display: inline-flex;
  align-items: center;
}
.search-row.search-row--engine .search-input--engine.search-input--advanced {
  padding: 1px 4px 1px 4px;
  display: flex;
  align-items: center;
  min-height: var(--search-engine-h);
  width: 100%;
  background: var(--el-bg-color);
  box-sizing: border-box;
  transition: box-shadow 0.2s;
}
.search-row.search-row--engine .search-submit-btn.el-button--primary {
  min-width: 36px;
  height: 32px;
  padding: 0 12px;
  border-radius: 6px;
  border: none;
  margin-left: 0;
}
.search-row.search-row--engine .search-submit-btn.el-button--primary :deep(.el-icon) {
  font-size: 16px;
}
.search-input--advanced > .search-mode-tabs-wrap--in-input {
  flex-shrink: 0;
}
.search-row.search-row--engine .search-input--engine :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}
.search-row.search-row--engine .search-input--engine.search-input--advanced:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}
.search-row.search-row--engine .search-input--engine.search-input--segmented {
  display: flex;
  align-items: stretch;
  padding: 1px 4px 1px 4px;
  min-height: var(--search-engine-h);
  width: 100%;
  background: var(--el-bg-color);
  box-sizing: border-box;
  border-radius: 8px;
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  transition: box-shadow 0.2s;
}
.search-row.search-row--engine .search-input--engine.search-input--segmented:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}
.search-input--segmented > .search-mode-tabs-wrap--in-input {
  flex-shrink: 0;
  align-self: center;
}
.normal-text-search {
  flex: 1;
  min-width: 0;
}
.normal-text-search :deep(.el-input__wrapper) {
  border: none !important;
  box-shadow: none !important;
  background: transparent;
  padding: 4px 8px;
}
.normal-text-search :deep(.el-input__inner) {
  border: none;
  background: transparent;
}
/* ElAutocomplete 内层 el-input 外壳透明化（锚定带 data-v 的分段外壳，避免双框） */
.search-input--segmented :deep(.normal-text-search .el-input__wrapper) {
  border: none !important;
  box-shadow: none !important;
  background: transparent !important;
}
.suggest-field-chip {
  flex-shrink: 0;
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 4px;
  padding: 2px 6px 2px 8px;
  border-radius: 4px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 12px;
  line-height: 18px;
  user-select: none;
}
.suggest-field-chip__close {
  cursor: pointer;
  font-size: 12px;
}
.suggest-field-chip__close:hover {
  color: var(--el-color-primary-dark-2);
}
.segmented-search-body {
  flex: 1;
  display: flex;
  align-items: stretch;
  min-width: 0;
  overflow: hidden;
}
.segmented-search__label {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
  background: #f1f5f9;
}
.segmented-search__input {
  flex: 1;
  min-width: 72px;
  border: none;
  outline: none;
  padding: 0 10px;
  font-size: 13px;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
}
.segmented-search__input--keyword {
  min-width: 120px;
}
.segmented-search__suffix {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding-left: 4px;
}
.more-search-pill:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.search-suffix--compact {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding-right: 0;
}
.search-suffix-end {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.search-toolbar-normal,
.search-toolbar-advanced {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 6px 4px 2px;
}
.any-mode-toggle-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-right: 4px;
  padding-right: 8px;
  border-right: 1px solid var(--el-border-color-light, #e4e7ed);
}
.any-mode-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 26px;
  border-radius: 5px;
  border: none;
  background: transparent;
  cursor: pointer;
  user-select: none;
  transition: all 0.2s;
}
.any-mode-icon:hover {
  background: var(--el-fill-color, #e8eaed);
}
.any-mode-icon.is-active {
  background: var(--el-color-primary-light-9, #ecf5ff);
}
.any-mode-icon.is-disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.any-mode-icon.is-disabled:hover {
  background: var(--el-fill-color-lighter, #f5f7fa);
  border-color: var(--el-border-color-light, #e4e7ed);
}
.any-icon-text {
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: var(--el-text-color-secondary);
  letter-spacing: 0.5px;
  white-space: nowrap;
}
.any-mode-icon.is-active .any-icon-text {
  color: var(--el-color-primary);
}
.any-icon-strikethrough {
  position: relative;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: var(--el-text-color-secondary);
  letter-spacing: 0.5px;
}
.any-icon-strikethrough::after {
  content: '';
  position: absolute;
  left: -1px;
  right: -1px;
  top: 50%;
  height: 1.5px;
  background: var(--el-text-color-secondary);
  transform: translateY(-50%);
  border-radius: 1px;
}
.any-mode-icon.is-active .any-icon-strikethrough {
  color: var(--el-color-primary);
}
.any-mode-icon.is-active .any-icon-strikethrough::after {
  background: var(--el-color-primary);
}
.match-mode-icons {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.match-mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s,
    color 0.15s;
}
.match-mode-btn:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.match-mode-btn.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.match-mode-tip__title {
  font-weight: 600;
  margin-bottom: 4px;
}
.match-mode-tip__desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
  max-width: 280px;
}
.match-mode-tip__desc--wide {
  max-width: 320px;
}
.match-mode-tip--summary p {
  margin: 0 0 6px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
  max-width: 320px;
}
.match-mode-tip--summary p:last-child {
  margin-bottom: 0;
}
.match-mode-tip__category {
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.match-mode-tip--summary-line {
  display: block;
}
.any-toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.any-pill {
  font-size: 12px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s,
    color 0.15s;
}
.any-pill:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.any-pill.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
/* 检索模式切换 Icon（嵌入检索栏输入框最左侧） */
.search-mode-icon-inline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding-left: 4px;
  z-index: 1;
}
.search-mode-icon-inline + .search-input--engine :deep(.el-input__wrapper) {
  padding-left: 0;
}
.search-mode-icon-inline .search-mode-toggle-btn {
  width: 26px;
  height: 26px;
}

/* 条件区平铺分组样式 */
.search-meta-row--tiled {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0;
  margin-top: 8px;
  padding: 10px 12px;
  background: var(--el-bg-color);
  border-radius: 6px;
}
.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
}
.filter-group + .filter-group {
  border-left: 1px solid var(--el-border-color-lighter);
}
.filter-group-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
.filter-group-options {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.filter-option {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  font-size: 12px;
  line-height: 22px;
  border-radius: 4px;
  border: 1px solid transparent;
  background: var(--el-fill-color-light, #f5f7fa);
  color: var(--el-text-color-regular);
  cursor: pointer;
  user-select: none;
  transition: all 0.15s;
}
.filter-option:hover {
  background: var(--el-fill-color, #e8eaed);
}
.filter-option.is-active {
  background: var(--el-color-primary-light-9, #ecf5ff);
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.filter-option.is-disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.filter-group-tip {
  cursor: help;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  margin-left: 2px;
}
.filter-group-tip:hover {
  color: var(--el-color-primary);
}

.search-row {
  display: flex;
  align-items: center;
  gap: 0;
}
.search-row .search-input {
  flex: 1;
  min-width: 0;
}
.search-row .search-input :deep(.el-input__wrapper) {
  border-radius: 8px;
}
.search-icon {
  cursor: pointer;
  font-size: 16px;
  margin: 0 4px;
}
.search-row.search-row--engine .search-suffix--compact .search-icon {
  margin: 0;
  color: var(--el-input-icon-color, var(--el-text-color-placeholder));
}
.search-icon:hover {
  color: var(--el-color-primary);
}
.search-reset-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0 4px;
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: var(--el-input-icon-color, var(--el-text-color-placeholder));
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.15s;
}
.search-reset-btn:hover {
  background: transparent;
  color: var(--el-color-primary);
}
.search-reset-btn__icon {
  font-size: 16px;
}
.search-suffix {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.match-select {
  width: 100px;
}
/* 匹配下拉：去掉外边框（含 focus/hover 态） */
.match-select :deep(.el-select__wrapper),
.match-select :deep(.el-input__wrapper) {
  padding: 4px 8px;
  border: none !important;
  box-shadow: none !important;
  background: transparent;
}
.match-select :deep(.el-select__wrapper:hover),
.match-select :deep(.el-select__wrapper.is-focused),
.match-select :deep(.el-select__wrapper.is-focus),
.match-select :deep(.el-input__wrapper:hover),
.match-select :deep(.el-input__wrapper.is-focused),
.match-select :deep(.el-input__wrapper.is-focus) {
  border: none !important;
  box-shadow: none !important;
}
.any-icon {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
  user-select: none;
  border: none;
  background: transparent;
  color: var(--el-text-color-regular);
}
.any-icon:hover {
  color: var(--el-color-primary);
}
.any-icon--active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.any-icon--exclude .any-icon-slash {
  text-decoration: line-through;
}
.common-searches {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}
.common-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.common-tag {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-7);
  cursor: pointer;
}
/* 高级模式：外层皮肤已随 .search-input--engine 与普通过检共用；以下仅保留内部布局 */
.search-input--advanced .search-input__inner {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 3px 0;
}
.search-input--advanced .search-input__inner--advanced {
  align-content: center;
}
.search-input--advanced .search-input__suffix.search-suffix {
  margin-left: auto;
  flex-shrink: 0;
}
.adv-inline-condition {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.adv-inline-chip {
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
  box-shadow: 0 0 0 1px rgba(148, 163, 184, 0.35);
}
.adv-inline-chip--field {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 500;
}
.adv-inline-chip--op {
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
}
.adv-inline-chip--value {
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
}
.adv-inline-chip--connector {
  background: #e5e7eb;
  color: var(--el-text-color-primary);
}
.adv-inline-chip-close {
  cursor: pointer;
  font-size: 12px;
  margin-left: 2px;
}
.adv-inline-chip-close:hover {
  color: var(--el-color-danger);
}
.adv-inline-remove {
  cursor: pointer;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.adv-inline-remove:hover {
  color: var(--el-color-danger);
}
.adv-inline-field-wrap {
  position: relative;
  display: inline-flex;
  min-width: 140px;
}
.adv-inline-input {
  border: none;
  outline: none;
  font-size: 14px;
  line-height: 22px;
  padding: 2px 4px;
  min-width: 120px;
  background: transparent;
  color: var(--el-text-color-regular);
}
.adv-inline-input::placeholder {
  color: var(--el-text-color-placeholder);
}
.adv-inline-value-input {
  min-width: 100px;
  max-width: 180px;
}
.adv-inline-suggestions {
  position: absolute;
  z-index: 9999;
  left: 0;
  top: 100%;
  margin-top: 2px;
  min-width: 160px;
  max-height: 200px;
  overflow: auto;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  box-shadow: var(--el-box-shadow-light);
}
.adv-inline-suggestions:has(.adv-field-panel-search) {
  min-width: 220px;
  max-height: 280px;
}
.adv-field-panel-search {
  padding: 6px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  position: sticky;
  top: 0;
  z-index: 1;
}
.adv-inline-option--empty {
  color: var(--el-text-color-placeholder);
  cursor: default;
}
.adv-inline-option--empty:hover {
  background: transparent;
}
.adv-inline-option {
  display: block;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
}
.adv-inline-option.is-active {
  background: var(--el-color-primary-light-7);
  color: var(--el-color-primary);
}
.adv-inline-option:hover {
  background: var(--el-color-primary-light-9);
}
.adv-inline-chip--paren {
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-primary);
  font-weight: 600;
}
.adv-inline-op,
.adv-inline-connector {
  width: 72px;
}
.adv-inline-op :deep(.el-input__wrapper),
.adv-inline-connector :deep(.el-input__wrapper) {
  padding: 2px 6px;
  box-shadow: none;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}
.adv-inline-value {
  min-width: 100px;
  max-width: 140px;
}
.adv-inline-value :deep(.el-input__wrapper) {
  padding: 2px 6px;
  border-radius: 4px;
}
.tag-stats-section {
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  overflow: hidden;
}
.tag-stats-header {
  padding: 8px 12px;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--el-fill-color-lighter);
}
.tag-stats-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}
.stat-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.stat-tab {
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  font-size: 12px;
  line-height: 26px;
  border-radius: 4px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  transition: background 0.15s, color 0.15s;
}
.stat-tab:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}
.stat-tab.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 500;
}
.tag-stats-body {
  padding: 8px 12px;
}
.tag-group {
  margin-bottom: 8px;
}
.tag-group-title {
  margin-right: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.lifecycle-tag-wrap {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin: 2px 0;
}
.lifecycle-tag-icon {
  cursor: help;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}
.lifecycle-tag-icon:hover {
  color: var(--el-color-primary);
}
.filter-tag {
  margin: 2px 4px 2px 0;
  cursor: pointer;
}
.tag-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.tag-setting,
.tag-refresh,
.tag-tip {
  cursor: help;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.tag-setting,
.tag-refresh {
  cursor: pointer;
}
.tag-setting:hover,
.tag-refresh:hover,
.tag-tip:hover {
  color: var(--el-color-primary);
}
.stat-tab.has-selection {
  color: var(--el-color-primary);
  font-weight: 500;
}
.stat-tab-selected {
  color: var(--el-color-primary);
  font-weight: 500;
}
.stat-tab-close-icon {
  font-size: 11px;
  margin-left: 3px;
  cursor: pointer;
  color: var(--el-color-primary);
  vertical-align: middle;
}
.stat-tab-close-icon:hover {
  color: var(--el-color-danger);
}
.filter-popover-popper {
  padding: 12px !important;
}
.filter-popover-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.filter-popover-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.filter-popover-inline-tip {
  font-size: 14px;
  cursor: help;
  color: var(--el-color-info);
}
.filter-popover-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.filter-query-btn {
  flex-shrink: 0;
  margin-left: auto;
}
.business-row {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  max-width: 100%;
  overflow: hidden;
  gap: 4px;
  font-size: 12px;
}

/* ---------- 命中设置浮窗 ---------- */
.hit-settings-popover {
  padding: 16px !important;
}
.hit-settings-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.hit-settings-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hit-settings-field--row {
  flex-direction: row;
  align-items: center;
  gap: 12px;
}
.hit-settings-field--row .hit-settings-label {
  white-space: nowrap;
  flex-shrink: 0;
}
.hit-settings-field--row .el-input {
  flex: 1;
  min-width: 0;
}
.hit-settings-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.hit-settings-tip {
  cursor: help;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}
.hit-settings-tip:hover {
  color: var(--el-color-primary);
}
.hit-settings-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hit-settings-unit {
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.hit-slider-wrap {
  position: relative;
  padding: 4px 0 0;
}
.hit-slider-bg {
  position: absolute;
  top: 10px;
  left: 0;
  right: 0;
  height: 6px;
  display: flex;
  border-radius: 3px;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}
.hit-slider-segment {
  height: 100%;
  transition: width 0.15s ease;
}
.hit-slider-segment--low {
  background: var(--el-color-danger, #FA3F3F);
}
.hit-slider-segment--mid {
  background: var(--el-color-warning, #FF8B37);
}
.hit-slider-segment--high {
  background: var(--el-color-success, #4DC274);
}
.hit-slider-wrap :deep(.el-slider) {
  position: relative;
  z-index: 1;
}
.hit-slider-wrap :deep(.el-slider__runway) {
  background: transparent !important;
  margin: 0;
}
.hit-slider-wrap :deep(.el-slider__bar) {
  background: transparent !important;
}
.hit-slider-labels {
  display: flex;
  justify-content: space-between;
  margin-top: 2px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.hit-slider-label--low {
  color: var(--el-color-danger, #FA3F3F);
  font-weight: 500;
}
.hit-slider-label--mid {
  color: var(--el-color-warning, #FF8B37);
  font-weight: 500;
}
.biz-more {
  cursor: pointer;
  color: var(--el-text-color-secondary);
  margin-left: 4px;
}
.biz-more:hover {
  color: var(--el-color-primary);
}
.biz-more-panel {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.biz-more-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
  margin-top: 4px;
}
.tag-setting-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.tag-setting-category-master {
  display: flex;
  margin-bottom: 8px;
  font-weight: 600;
}
.tag-setting-group :deep(.el-checkbox-group) {
  margin-left: 24px;
}
.table-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 0 8px;
}
.table-toolbar > * {
  flex-shrink: 0;
}
.table-toolbar > :not(.table-toolbar__right) {
  margin: 0 !important;
}
.table-toolbar__right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}
.column-setting-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  border-radius: 4px;
  transition: color 0.2s, background 0.2s;
}
.column-setting-icon:hover {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}
/* 运行状态列 */
.run-status-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-end;
  text-align: right;
}
.run-status-line {
  display: flex;
  align-items: center;
  font-size: 12px;
}
.run-status-priority {
  color: var(--el-text-color-secondary);
}
.run-status-log {
  gap: 4px;
  color: var(--el-text-color-secondary);
}
.run-status-log-icon--on {
  font-size: 14px;
  color: var(--el-color-success);
}
.run-status-log-icon--off {
  font-size: 14px;
  color: var(--el-color-danger);
}
.run-status-log-text {
  color: var(--el-text-color-secondary);
}

/* 启用日志列 */
.enable-log-cell {
  display: flex;
  align-items: center;
}
.enable-log-text {
  font-size: 12px;
  color: var(--el-text-color-regular);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-all;
  line-height: 1.4;
  max-height: 2.8em;
}
.enable-log-text--empty {
  color: var(--el-text-color-placeholder);
}

:deep(.el-table .col-no-wrap .cell),
:deep(.el-table th.el-table__cell) {
  white-space: nowrap;
}
/* 规范 3.2：表头高 40px、内容文字 13px */
:deep(.el-table th.el-table__cell) {
  height: 40px;
}
:deep(.el-table td.el-table__cell) {
  font-size: 13px;
}
/* 规范 3.7：标签高 20px */
:deep(.el-tag) {
  height: 20px;
  line-height: 20px;
}
/* 表格单元格紧凑高度 */
:deep(.el-table__cell) {
  padding-top: 4px !important;
  padding-bottom: 4px !important;
}
:deep(.el-table__cell .cell) {
  line-height: 1.3;
}
.hit-analysis-table :deep(.el-table__cell) {
  padding: 4px 10px !important;
}
:deep(.el-table .el-table__header-wrapper th) {
  white-space: nowrap;
}
/* 列设置弹窗 */
.column-setting-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.column-setting-header {
  display: flex;
  gap: 8px;
  align-items: center;
}
.column-setting-search {
  flex: 1;
  min-width: 0;
}
.column-setting-tpl {
  display: flex;
  gap: 8px;
  align-items: center;
}
.column-setting-select {
  width: 120px;
}
.column-setting-batch {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
.column-setting-batch-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-blank);
  transition: color 0.2s, background 0.2s, border-color 0.2s;
}
.column-setting-batch-icon:hover {
  color: #fff;
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
}
.column-fix-seg {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  overflow: hidden;
}
.column-fix-seg__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-blank);
  transition: color 0.15s, background 0.15s;
}
.column-fix-seg__btn:hover {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}
.column-fix-seg__btn.is-active {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.column-setting-subrow {
  display: flex;
  align-items: center;
  padding: 4px 10px 4px 10px;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}
.column-name--sub {
  padding-left: 20px;
  color: var(--el-text-color-secondary);
}
.column-setting-list {
  max-height: 320px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}
.column-setting-list-header {
  display: flex;
  align-items: center;
  padding: 8px 10px;
  font-size: 12px;
  font-weight: 600;
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.column-setting-list-header .col-check { width: 36px; flex-shrink: 0; }
.column-setting-list-header .col-num { width: 40px; flex-shrink: 0; }
.column-setting-list-header .col-name { flex: 1; min-width: 80px; }
.column-setting-list-header .col-vis { width: 80px; flex-shrink: 0; }
.column-setting-list-header .col-fix { width: 132px; flex-shrink: 0; }
.column-setting-row {
  display: flex;
  align-items: center;
  padding: 6px 10px;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.column-setting-row:last-child { border-bottom: none; }
.column-setting-row .col-check { width: 36px; flex-shrink: 0; }
.column-setting-row .col-num { width: 40px; flex-shrink: 0; }
.column-setting-row .col-name { flex: 1; min-width: 80px; }
.column-setting-row .col-vis { width: 80px; flex-shrink: 0; }
.column-setting-row .col-fix { width: 132px; flex-shrink: 0; }
.column-setting-subrow .col-check { width: 36px; flex-shrink: 0; }
.column-setting-subrow .col-num { width: 40px; flex-shrink: 0; }
.column-setting-subrow .col-name { flex: 1; min-width: 80px; }
.column-setting-subrow .col-vis { width: 80px; flex-shrink: 0; }
.column-setting-subrow .col-fix { width: 132px; flex-shrink: 0; }
.column-setting-dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.table-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.table-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  width: 100%;
  overflow: hidden;
}
.table-toolbar {
  flex-shrink: 0;
}
.op-more-btn .el-icon--right {
  margin-left: 4px;
}
.hover-ip-list {
  text-align: left;
  padding: 4px 0;
}
.hover-ip-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.hover-ip-item {
  font-size: 12px;
  padding-left: 8px;
}
.hover-ip-line {
  font-size: 12px;
  line-height: 1.5;
}
.service-cell .service-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
  white-space: normal;
}
.nat-cell .nat-trigger {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-right: 6px;
  font-size: 12px;
}
.nat-cell .nat-trigger:hover {
  color: var(--el-color-primary);
}
.nat-cell-line {
  font-size: 12px;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.nat-cell--single .nat-cell-line {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
  white-space: normal;
  max-height: 2.7em;
}
.tags-text-wrap {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
  white-space: normal;
}
.tags-combined-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 2.7em;
  overflow: hidden;
}
.tags-combined-wrap .tag-in-cell {
  flex-shrink: 0;
}
.hit-info-cell {
  line-height: 1.5;
  font-size: 12px;
}
.hit-info-line--policy {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.hit-analysis-inline-btn {
  margin-left: 2px;
  font-size: 14px;
}
.hit-info-line--sub {
  color: var(--el-text-color-secondary);
  margin-top: 2px;
}
.hit-info-line--time {
  color: var(--el-text-color-secondary);
  margin-top: 2px;
}
/* 命中率阈值区间颜色（与命中设置滑块阈值一致） */
.hit-rate--danger {
  color: #F56C6C;
  font-weight: 600;
}
.hit-rate--warning {
  color: #E6A23C;
  font-weight: 600;
}
.hit-rate--success {
  color: #67C23A;
  font-weight: 600;
}
.hit-info-empty {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}
.optimize-type-cell {
  position: relative;
}
.optimize-text-link {
  cursor: pointer;
  color: var(--el-color-primary);
  text-decoration: underline;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
  white-space: normal;
}
.optimize-text-link:hover {
  color: var(--el-color-primary-light-3);
}

.segmented-search__select {
  min-width: 0;
  width: 100%;
}

.policy-score-line {
  margin-top: 2px;
}

.policy-score-tag {
  cursor: pointer;
  user-select: none;
}

/* 评分标签四档配色（参考中心组件 UI 规范功能色，背景/边框按主色生成） */
.policy-score-tag--veryBad {
  --score-tag-color: #bc0004;
  --score-tag-bg: rgba(188, 0, 4, 0.1);
  --score-tag-border: rgba(188, 0, 4, 0.28);
}
.policy-score-tag--bad {
  --score-tag-color: #fa3f3f;
  --score-tag-bg: rgba(250, 63, 63, 0.1);
  --score-tag-border: rgba(250, 63, 63, 0.28);
}
.policy-score-tag--normal {
  --score-tag-color: #ff8b37;
  --score-tag-bg: rgba(255, 139, 55, 0.12);
  --score-tag-border: rgba(255, 139, 55, 0.3);
}
.policy-score-tag--excellent {
  --score-tag-color: #4dc274;
  --score-tag-bg: rgba(77, 194, 116, 0.12);
  --score-tag-border: rgba(77, 194, 116, 0.3);
}
.policy-score-tag--veryBad,
.policy-score-tag--bad,
.policy-score-tag--normal,
.policy-score-tag--excellent {
  --el-tag-bg-color: var(--score-tag-bg);
  --el-tag-border-color: var(--score-tag-border);
  --el-tag-text-color: var(--score-tag-color);
  --el-tag-hover-color: var(--score-tag-bg);
  background-color: var(--score-tag-bg);
  border-color: var(--score-tag-border);
  color: var(--score-tag-color);
}

.policy-score-tag__content {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  white-space: nowrap;
}

.policy-score-tag__icon {
  flex-shrink: 0;
  margin-left: 4px;
}

/* 动作/时间列 */
.action-time-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.action-line {
  display: flex;
  align-items: center;
  gap: 4px;
}
.action-icon--on {
  font-size: 14px;
  color: var(--el-color-success);
}
.action-icon--off {
  font-size: 14px;
  color: var(--el-color-danger);
}
.action-text {
  font-size: 12px;
}
.time-object-line {
  display: flex;
  align-items: center;
  gap: 4px;
}
.time-object-icon {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.time-object-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.app-domain-inline {
  color: var(--el-text-color-placeholder);
}
.app-domain-empty {
  color: var(--el-text-color-placeholder);
}

.app-domain-inline {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}
.app-domain-inline-icon {
  flex-shrink: 0;
  font-size: 13px;
}
.app-domain-inline-icon--app {
  color: var(--el-text-color-secondary);
}
.app-domain-inline-icon--domain {
  color: var(--el-text-color-secondary);
}

.policy-info-cell {
  max-height: none;
  font-size: 12px;
}
.policy-info-cell .cell-line {
  line-height: 1.3;
}

.cell-three-line {
  display: flex;
  flex-direction: column;
}

.policy-device-line {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.policy-device-icon {
  font-size: 13px;
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

.policy-group-line {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.policy-group-icon {
  font-size: 13px;
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}
.policy-group-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.policy-address-cell {
  max-height: none;
}

/* 区域图标 */
.zone-line {
  display: flex;
  align-items: center;
  gap: 4px;
}
.zone-icon {
  font-size: 14px;
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

/* IP 地址图标 */
/* IP 地址图标 */
.addr-row {
  display: flex;
  align-items: center;
  gap: 2px;
}
.addr-ip-line {
  display: flex;
  align-items: center;
  gap: 4px;
}
.addr-ip-icon {
  font-size: 14px;
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

.addr-ip-empty {
  color: var(--el-text-color-placeholder);
}

/* 全局资产 IP 匹配：NAT 文本绿色下划线可点击 */
.nat-cell-text--clickable {
  color: var(--el-color-primary);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.nat-cell-text--clickable:hover {
  color: var(--el-color-primary-dark-2);
}

/* 策略信息列 详情入口 */
.policy-id-name-line {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.policy-id-name-line:hover {
  color: var(--el-color-primary);
}
.policy-id-name-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.policy-detail-inline-icon {
  flex-shrink: 0;
  font-size: 14px;
  color: var(--el-color-primary);
}

/* 源/目的单元格分类 tooltip */
.addr-tooltip-content {
  width: 400px;
  font-size: 12px;
  line-height: 1.8;
  word-break: break-all;
  overflow-wrap: break-word;
}
.addr-tooltip-content hr {
  margin: 6px 0;
  border: none;
  border-top: 1px dashed var(--el-border-color);
}
.addr-tooltip-content b {
  color: var(--el-text-color-primary);
}

.policy-score-line :deep(.el-tag) {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  max-width: 100%;
  white-space: nowrap;
}

.policy-score-line :deep(.el-tag__content) {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  white-space: nowrap;
}

.score-report-dialog__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.score-report-dialog__summary {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-extra-light);
}

.score-report-dialog__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.score-report-dialog__desc {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}

.score-report-dialog__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.score-report-card {
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
}

.score-report-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.score-report-card__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.score-report-card__line {
  color: var(--el-text-color-regular);
  line-height: 1.5;
}

.score-report-card__line--action {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.score-report-card__text {
  min-width: 0;
  flex: 1;
}

.score-report-card__line--action :deep(.el-button) {
  flex-shrink: 0;
  min-height: auto;
  padding: 0;
  justify-content: flex-end;
}

.score-report-empty {
  padding: 18px 16px;
  color: var(--el-text-color-secondary);
  line-height: 1.7;
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
  background: var(--el-fill-color-extra-light);
}

.score-report-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.optimize-hover-op {
  display: none;
  position: absolute;
  right: 0;
  top: -18px;
  font-size: 12px;
  color: var(--el-color-primary);
}
.optimize-type-cell:hover .optimize-hover-op {
  display: inline-block;
}
.optimize-tags-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  max-height: 2.7em;
  overflow: hidden;
}
.optimize-icon {
  margin-left: 4px;
  cursor: pointer;
  color: var(--el-color-warning);
  flex-shrink: 0;
}
.optimize-icon:hover {
  color: var(--el-color-warning-dark-2);
}
.optimize-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.optimize-dialog :deep(.el-dialog) {
  max-height: 88vh;
}
.optimize-dialog :deep(.el-dialog__body) {
  padding-top: 10px;
  padding-bottom: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.optimize-dialog__layout {
  display: flex;
  flex-direction: column;
  min-height: calc(70vh - 8px);
  max-height: calc(70vh - 8px);
  overflow: hidden;
}
.optimize-dialog__main {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(360px, 0.85fr);
  gap: 12px;
  flex: 1;
  min-height: 0;
}
.optimize-dialog__left {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  overflow: auto;
  padding-right: 2px;
}
.optimize-dialog__right {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.optimize-dialog__main.optimize-dialog__main--converge {
  grid-template-columns: 1fr;
}
.optimize-form--converge {
  flex: 1;
  min-height: 0;
  display: flex;
}
.optimize-panel {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  padding: 10px;
  background: var(--el-fill-color-extra-light);
}
.optimize-panel--info {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.optimize-panel--compare {
  background: var(--el-bg-color);
}
.optimize-panel--operate {
  background: var(--el-bg-color);
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.optimize-panel__title {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 8px;
}
.optimize-panel__title--command {
  margin-bottom: 0;
}
.optimize-panel__sub-title {
  font-weight: 600;
  font-size: 13px;
}
.optimize-panel__sub-head {
  margin-top: 10px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.optimize-types {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.optimize-type-tag {
  cursor: pointer;
  user-select: none;
}
.optimize-suggestion {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 6px;
  padding: 8px;
}
.optimize-actions {
  margin-top: 4px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.optimize-compare {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  flex: 1;
  min-height: 0;
}
.optimize-compare__head,
.optimize-compare__row {
  display: grid;
  grid-template-columns: 120px 1fr 1fr;
  gap: 8px;
  align-items: center;
  padding: 6px 8px;
  font-size: 12px;
}
.optimize-compare__head {
  position: sticky;
  top: 0;
  background: var(--el-fill-color);
  z-index: 1;
  font-weight: 600;
}
.optimize-compare__block + .optimize-compare__block {
  border-top: 1px dashed var(--el-border-color-lighter);
}
.optimize-compare__row.is-diff {
  background: rgba(245, 108, 108, 0.08);
}
.optimize-compare__k {
  color: var(--el-text-color-secondary);
}
.optimize-compare__v {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.optimize-origin-actions {
  display: flex;
  gap: 8px;
  flex-wrap: nowrap;
}
.optimize-empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-height: 84px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.optimize-command-box {
  margin-top: 8px;
  max-height: 280px;
  overflow-y: auto;
  overflow-x: hidden;
}
.optimize-delete-extra {
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.optimize-warn {
  color: var(--el-color-danger);
  font-size: 12px;
}
.optimize-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 6px;
}
.optimize-form__row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  overflow-x: auto;
  font-size: 12px;
}
.optimize-config-summary {
  margin-top: 10px;
  padding: 8px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.5;
}
.optimize-command-divider {
  margin: 12px 0 8px;
}
/* 导出命中信息弹窗 */
.export-hit-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.export-hit-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.export-hit-label {
  font-size: 13px;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  min-width: 80px;
  text-align: right;
}
.export-hit-label.required::before {
  content: '* ';
  color: var(--el-color-danger);
}
.optimize-command-empty {
  min-height: 340px;
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-extra-light);
}
.optimize-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-shrink: 0;
  padding: 12px 0 0 0;
  border-top: 1px solid var(--el-border-color-lighter);
}
@media (max-width: 1200px) {
  .optimize-dialog__main {
    grid-template-columns: minmax(0, 1fr) minmax(320px, 0.95fr);
  }
}
@media (max-width: 960px) {
  .optimize-dialog__main {
    grid-template-columns: 1fr;
  }
  .optimize-dialog__right {
    min-height: 360px;
  }
  .optimize-command-empty {
    min-height: 220px;
  }
}
.optimize-origin-pre {
  margin: 0;
  white-space: pre-wrap;
  font-size: 12px;
  line-height: 1.5;
}
.optimize-origin-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.archive-column-cell .el-table__cell {
  overflow: visible;
}
.archive-column-cell .cell {
  overflow: visible;
}
.archive-column-cell .cell {
  overflow: visible !important;
}
.archive-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 1.5em;
}
.archive-text-wrap {
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.archive-text {
  display: block;
  min-height: 1.35em;
  font-size: 12px;
}
.archive-text-two-line {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
  white-space: normal;
  line-height: 1.35;
}
.archive-edit-icon {
  flex-shrink: 0;
  cursor: pointer;
  color: var(--el-color-primary);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  width: 20px;
  height: 20px;
}
.archive-edit-icon:hover {
  opacity: 0.7;
}
.archive-column-cell .cell {
  overflow: visible;
}
.archive-edit-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.archive-edit-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.archive-edit-row--readonly {
  align-items: flex-start;
}
.archive-edit-label {
  width: 100px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  line-height: 32px;
}
.archive-edit-tag-wrap {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
}
.archive-edit-tag-wrap .el-popover__reference {
  flex: 1;
}
.archive-edit-row .el-input {
  flex: 1;
}
.archive-edit-row .el-textarea {
  flex: 1;
}
.archive-edit-lines-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
}
.archive-lines-tip {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
  cursor: help;
}
.archive-lines-tip:hover {
  color: var(--el-color-primary);
}
.tag-edit-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.tag-edit-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.tag-edit-label {
  width: 60px;
  flex-shrink: 0;
  line-height: 32px;
}
.tag-edit-row .el-input {
  flex: 1;
}
.tag-edit-tag-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}
.tag-edit-tag-remark {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.remark-warn {
  color: var(--el-color-warning);
}
.nat-icon {
  margin-left: 4px;
  cursor: help;
  font-size: 12px;
}
.tags-in-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
/* 列设置弹窗 */
.column-setting-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px;
}
.column-setting-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
.column-setting-search {
  flex: 1;
  min-width: 0;
}
.column-setting-tpl {
  display: flex;
  align-items: center;
  gap: 8px;
}
.column-setting-select {
  width: 120px;
}
.column-setting-batch {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.column-setting-list {
  max-height: 240px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}
.column-setting-list-header {
  display: flex;
  align-items: center;
  padding: 8px 10px;
  font-size: 12px;
  font-weight: 600;
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.column-setting-row {
  display: flex;
  align-items: center;
  padding: 6px 10px;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.column-setting-row:last-child {
  border-bottom: none;
}
.column-setting-list-header .col-check,
.column-setting-row .col-check { width: 36px; flex-shrink: 0; }
.column-setting-list-header .col-num,
.column-setting-row .col-num { width: 40px; flex-shrink: 0; }
.column-setting-list-header .col-name,
.column-setting-row .col-name { flex: 1; min-width: 0; }
.column-setting-list-header .col-vis,
.column-setting-row .col-vis { width: 70px; flex-shrink: 0; }
.column-setting-list-header .col-fix,
.column-setting-row .col-fix { width: 140px; flex-shrink: 0; }
/* 命中分析弹窗 */
.hit-analysis-dialog-body {
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hit-analysis-dialog-placeholder {
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 14px;
  line-height: 2;
}
/* 策略明细弹窗 */
.policy-detail-dialog :deep(.el-dialog__body) {
  max-height: 70vh;
  overflow-y: auto;
}
.policy-detail-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.policy-detail-header-left {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.tag-block {
  display: inline-block;
  width: 8px;
  height: 16px;
  border-radius: 2px;
  flex-shrink: 0;
}
.policy-detail-desc {
  font-size: 13px;
  word-break: break-all;
}
.policy-detail-desc .desc-status.enabled { color: var(--el-color-success); }
.policy-detail-desc .desc-status.disabled { color: var(--el-color-danger); }
.policy-detail-desc .desc-action.allow { color: var(--el-color-success); }
.policy-detail-desc .desc-action.deny { color: var(--el-color-danger); }
.policy-detail-header-right {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}
.policy-detail-header-actions {
  flex-shrink: 0;
}
.detail-max-btn {
  flex-shrink: 0;
}
.valid-ip .section-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.policy-detail-body {
  padding: 0;
}
.policy-detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.policy-detail-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.policy-detail-section {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 12px;
  min-width: 0;
}
.policy-detail-section.base-info { grid-column: 1; }
.policy-detail-section.hit-info { grid-column: 2; }
.section-title {
  font-weight: 600;
  margin-bottom: 8px;
  font-size: 13px;
}
.section-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.section-title-row .section-title {
  margin-bottom: 0;
}
.info-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 16px;
  font-size: 12px;
}
.info-row { display: contents; }
.info-row .info-k { color: var(--el-text-color-secondary); }
.info-row .info-v { word-break: break-all; }
.info-remark, .info-source {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.info-remark {
  background: var(--el-fill-color-light);
  padding: 10px 12px;
  border-radius: 4px;
  margin-left: -12px;
  margin-right: -12px;
  padding-left: 12px;
  padding-right: 12px;
}
.info-remark .info-k, .info-source .info-k {
  display: block;
  margin-bottom: 4px;
  color: var(--el-text-color-secondary);
  font-weight: 600;
}
.info-source pre {
  margin: 0;
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-all;
}
.hit-bars { display: flex; flex-direction: column; gap: 8px; }
.hit-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.hit-label { min-width: 70px; }
.hit-bar-wrap { flex: 1; display: flex; align-items: center; gap: 8px; }
.hit-bar-wrap :deep(.el-progress) { flex: 1; }
.hit-count { flex-shrink: 0; color: var(--el-text-color-secondary); }
.detail-table-wrap { min-height: 0; }
.valid-ip-body { display: flex; flex-direction: column; gap: 8px; }
.valid-ip-row { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.valid-ip-row .info-k { color: var(--el-text-color-secondary); min-width: 70px; }
.valid-ip-row .info-v { flex: 1; word-break: break-all; }
.valid-ip-tip { color: var(--el-color-info); cursor: help; margin-left: 4px; }
.detail-link { color: var(--el-color-primary); text-decoration: none; }
.detail-link:hover { text-decoration: underline; }
.table-empty { padding: 16px; text-align: center; color: var(--el-text-color-placeholder); font-size: 12px; }

/* 更多检索条件弹窗表单 */
.more-search-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0;
}
.more-search-form__row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.more-search-form__label {
  flex-shrink: 0;
  width: 72px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-align: right;
}
.more-search-form__row > :not(.more-search-form__label) {
  flex: 1;
}

/* 多选弹窗 */
.multi-picker-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 360px;
  overflow-y: auto;
  padding: 8px 0;
}

/* 对比分析弹窗 */
.config-compare-layout {
  display: flex;
  gap: 16px;
  min-height: 360px;
}
.config-compare-panel {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  overflow: hidden;
}
.config-compare-panel__title {
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color);
}
.config-compare-pre {
  margin: 0;
  padding: 12px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  overflow: auto;
  max-height: 480px;
  background: var(--el-fill-color-blank);
}

/* 配置导入弹窗 */
.config-import-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 0;
}
.config-import-form__row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.config-import-form__label {
  flex-shrink: 0;
  width: 100px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-align: right;
  line-height: 32px;
}
.config-import-form__row > :not(.config-import-form__label) {
  flex: 1;
}
.config-import-upload {
  flex: 1;
}

/* 配置下载弹窗 */
.config-download-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 0;
}
.config-download-form__row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.config-download-form__label {
  flex-shrink: 0;
  width: 100px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-align: right;
}
.config-download-form__row > :not(.config-download-form__label) {
  flex: 1;
}

/* 命中分析弹窗内 IP 列（IP 画像 icon + 文本） */
.hit-rank-ip-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/* 下载报告弹窗（勾选下载内容） */
.report-download-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 0;
}
.report-download-form__row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.report-download-form__label {
  flex-shrink: 0;
  width: 100px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-align: right;
  line-height: 32px;
}
.report-download-form__row > :not(.report-download-form__label) {
  flex: 1;
}
.report-download-form__value {
  font-size: 13px;
  color: var(--el-text-color-primary);
  line-height: 32px;
  word-break: break-all;
}
.report-download-time-picker {
  width: 100%;
}
.report-download-time-picker .el-range-separator {
  flex-shrink: 0;
}
.report-download-checkboxes {
  display: flex;
  flex-direction: column;
}
.report-download-checkboxes .el-checkbox {
  height: 32px;
  margin-right: 0;
}

/* 命中分析页面设备树过滤icon下拉 */
.device-filter-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  transition: background-color 0.2s, color 0.2s;
  flex-shrink: 0;
}
.device-filter-trigger:hover {
  background-color: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.filter-option-checked {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.filter-option-checked .el-icon {
  color: var(--el-color-primary);
}
.filter-option-text {
  margin-left: 4px;
}
.filter-option-text--checked {
  font-weight: 500;
}

/* ====== 收敛弹窗 ====== */
.hit-converge-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
}
.hit-converge-dialog :deep(.el-dialog__body) {
  max-height: calc(100vh - 140px);
  overflow: hidden;
  padding: 12px 16px;
}
.hit-converge-config {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 8px 14px;
  margin-bottom: 12px;
  background: var(--el-fill-color-lighter);
}
.hit-converge-config-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  overflow: hidden;
}
.hit-converge-config-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.hit-converge-config-icon {
  color: var(--el-text-color-secondary);
  cursor: help;
  flex-shrink: 0;
  font-size: 15px;
}
.hit-converge-layout {
  display: flex;
  gap: 16px;
  min-height: 420px;
  max-height: calc(100vh - 320px);
  align-items: stretch;
}
.hit-converge-left {
  flex: 2;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.hit-converge-right {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.hit-converge-left {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}
.hit-converge-block {
  flex: 1;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
}
.hit-converge-block.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.hit-converge-block-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  flex-wrap: wrap;
  gap: 4px;
}
.hit-converge-block-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.hit-converge-block-stats {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.hit-converge-result {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  min-width: 0;
  overflow: hidden;
}
.hit-converge-result-label {
  white-space: nowrap;
  flex-shrink: 0;
}
.hit-converge-result-code {
  background: var(--el-fill-color);
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 12px;
  color: var(--el-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 260px;
  display: inline-block;
  flex-shrink: 1;
  min-width: 0;
  cursor: default;
}
.hit-converge-result-btn {
  flex-shrink: 0;
  margin-left: auto;
  margin-top: 6px;
}
/* 收敛行头部：标签左、操作按钮右 */
.hit-converge-compare-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 12px;
}
/* 收敛勾选操作按钮行 */
.hit-converge-compare-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin-left: auto;
}
.converge-radio-label,
.converge-check-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  padding: 2px 6px;
  border-radius: 4px;
  transition: color 0.15s, background 0.15s;
}
.converge-radio-label:hover,
.converge-check-label:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.converge-no-need-tag {
  margin-left: 8px;
  flex-shrink: 0;
}
.hit-converge-compare-actions.is-disabled {
  pointer-events: none;
  opacity: 0.45;
}
.converge-radio-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid var(--el-border-color);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: border-color 0.15s, background 0.15s;
}
.converge-radio-label.is-checked .converge-radio-dot {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
}
.converge-radio-label.is-checked .converge-radio-dot::after {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #fff;
}
.converge-radio-label.is-checked {
  color: var(--el-color-primary);
  font-weight: 600;
}
.converge-radio-label--none.is-checked {
  color: var(--el-text-color-placeholder);
  font-weight: 400;
}
.converge-radio-label--none.is-checked .converge-radio-dot {
  border-color: var(--el-text-color-placeholder);
  background: var(--el-text-color-placeholder);
}
.converge-check-box {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1.5px solid var(--el-border-color);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: border-color 0.15s, background 0.15s;
}
.converge-check-label.is-checked .converge-check-box {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
}
.converge-check-label.is-checked .converge-check-box::after {
  content: '';
  width: 3px;
  height: 6px;
  border: solid #fff;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
  margin-top: -1px;
}
.converge-check-label.is-checked {
  color: var(--el-color-primary);
  font-weight: 600;
}
/* 确定收敛行 — 固定在底部，不受内容滚动影响 */
.hit-converge-confirm-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-light);
  position: sticky;
  bottom: 0;
  background: var(--el-fill-color-blank, #fff);
  z-index: 2;
}
.hit-converge-confirm-summary {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

/* 旧样式保留兼容 */
.hit-converge-result-btns {
  display: flex;
  gap: 6px;
  margin-top: 6px;
  margin-left: auto;
}
/* 收敛前后对比 */
.hit-converge-compare {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 6px 0;
  font-size: 12px;
}
.hit-converge-policy-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-light);
}
.hit-converge-policy-name-label {
  flex-shrink: 0;
  color: var(--el-text-color-regular);
}
.hit-converge-policy-name-input {
  width: 260px;
}
.hit-converge-compare-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 6px 0;
  border-bottom: 1px dashed var(--el-border-color-light);
}
.hit-converge-compare-row:last-child {
  border-bottom: none;
}
.hit-converge-compare-arrow {
  align-self: center;
  color: var(--el-color-primary);
  flex-shrink: 0;
  font-size: 14px;
}
.hit-converge-compare-label {
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
.hit-converge-dim-name {
  color: #000;
  font-weight: 700;
}
.hit-converge-compare-before,
.hit-converge-compare-after {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  padding: 2px 8px;
  border-radius: 3px;
  font-size: 11px;
  display: block;
}
.hit-converge-compare-before {
  background: var(--el-color-info-light-9);
  color: var(--el-color-info);
}
.hit-converge-compare-after {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
}
.hit-converge-compare-after--none {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-placeholder);
  font-style: italic;
}
/* 收敛建议结论 */
.hit-converge-suggestion {
  margin-top: 8px;
  padding: 6px 10px;
  font-size: 12px;
  color: var(--el-color-warning-dark-2);
  background: var(--el-color-warning-light-9);
  border-radius: 4px;
  line-height: 1.5;
}

/* ===== 逐对象对比明细表 ===== */
.converge-items-wrap {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
  margin-top: 4px;
}
.converge-items-header {
  display: flex;
  background: var(--el-fill-color-light);
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  border-bottom: 1px solid var(--el-border-color-light);
  padding: 4px 8px;
}
.converge-items-row {
  display: flex;
  font-size: 11px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding: 4px 8px;
  align-items: center;
  min-height: 30px;
}
.converge-items-row:last-child {
  border-bottom: none;
}
.converge-items-cell {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0 4px;
}
.converge-items-cell--name {
  flex: 1.5;
  font-family: monospace;
  font-size: 11px;
}
.converge-items-cell--status {
  flex: 0 0 72px;
  text-align: center;
}
.converge-items-cell--status .el-tag {
  font-size: 10px;
  padding: 0 4px;
  height: 20px;
  line-height: 18px;
}
.converge-items-cell--after {
  flex: 1.5;
  display: flex;
  align-items: center;
}

/* ===== v4.0 六列明细表样式 ===== */
.converge-items-wrap--v4 {
  /* 六列表格宽度更大 */
}
.converge-items-header--v4 {
  /* 六列 header */
}
.converge-items-row--v4 {
  min-height: 36px;
  gap: 2px;
}
/* 新增列宽度分配 */
.converge-items-cell--unhit {
  flex: 1.2;
  display: flex;
  align-items: center;
  font-family: monospace;
  font-size: 11px;
  color: var(--el-text-color-regular);
}
.converge-items-cell--hit {
  flex: 1.2;
  display: flex;
  align-items: center;
  font-family: monospace;
  font-size: 11px;
  color: var(--el-color-success);
}
.converge-items-cell--action {
  flex: 0 0 140px;
  display: flex;
  align-items: center;
}
.converge-items-cell--objname {
  flex: 1.2;
  display: flex;
  align-items: center;
  min-width: 80px;
}
.converge-items-cell--convval {
  flex: 1.2;
  display: flex;
  align-items: center;
  min-width: 80px;
}
/* 内联输入框 */
.converge-inline-input {
  width: 100%;
}
.converge-inline-input :deep(.el-input__wrapper) {
  padding: 0 4px;
  box-shadow: none;
  background: transparent;
}
.converge-inline-input :deep(.el-input__inner) {
  font-size: 11px;
  font-family: monospace;
  height: 24px;
  line-height: 24px;
}
/* 只读文本 */
.converge-readonly-text {
  font-family: monospace;
  font-size: 11px;
  color: var(--el-text-color-regular);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 空单元格 */
.converge-empty-cell {
  color: var(--el-text-color-placeholder);
  font-size: 11px;
}
/* 未命中文本 */
.converge-unhit-text {
  color: var(--el-text-color-regular);
  font-family: monospace;
  font-size: 11px;
  word-break: break-all;
}
/* 命中文本 */
.converge-hit-text {
  color: var(--el-color-success);
  font-family: monospace;
  font-size: 11px;
  word-break: break-all;
}
/* 收敛类型下拉 */
.converge-action-select {
  width: 100%;
}
.converge-action-select :deep(.el-select__wrapper) {
  padding: 0 4px;
  min-height: 24px;
  box-shadow: none !important;
}
.converge-action-select :deep(.el-select__placeholder) {
  font-size: 11px;
}
.converge-action-select :deep(.el-select__selected-item) {
  font-size: 11px;
}
/* 可编辑单元格 */
.converge-editable-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}
.converge-edit-icon {
  cursor: pointer;
  color: var(--el-color-primary);
  flex-shrink: 0;
  opacity: 0.6;
  transition: opacity 0.15s;
}
.converge-edit-icon:hover {
  opacity: 1;
}
.converge-edit-body {
  padding: 8px 0;
}
/* 警示弹窗 */
.converge-warn-body {
  padding: 8px 0;
}
.converge-warn-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.converge-item-input {
  width: 100%;
  min-width: 80px;
}
.converge-item-input :deep(.el-input__wrapper) {
  padding: 0 6px;
}
.converge-item-input :deep(.el-input__inner) {
  font-size: 11px;
  font-family: monospace;
}
.converge-no-hit {
  color: var(--el-text-color-placeholder);
  font-style: italic;
  font-size: 11px;
}
.converge-full-hit {
  font-family: monospace;
  font-size: 11px;
  color: var(--el-color-success);
}
/* 引用对象多选 */
.converge-ref-select {
  flex: 1;
  min-width: 0;
}
.converge-ref-select :deep(.el-select__wrapper) {
  min-height: 24px;
  font-size: 12px;
  padding: 0 4px;
}
.converge-ref-select :deep(.el-tag) {
  font-size: 11px;
  line-height: 18px;
  height: 18px;
  margin: 1px;
}
/* 汇总区 */
.converge-summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  font-size: 12px;
}
.converge-summary-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.converge-summary-label {
  color: var(--el-text-color-secondary);
  white-space: normal;
  word-break: break-word;
  flex-shrink: 0;
  width: 5em;
  min-width: 5em;
  font-size: 11px;
  line-height: 1.6;
}
.converge-summary-value {
  font-family: monospace;
  font-size: 11px;
  color: var(--el-color-primary);
  word-break: break-all;
}
.converge-object-name-input {
  flex: 1;
  min-width: 0;
}
.converge-object-name-input :deep(.el-input__wrapper) {
  padding: 0 6px;
}
.converge-object-name-input :deep(.el-input__inner) {
  font-size: 12px;
}

/* 收敛地址输入 */
.converge-addr-input {
  flex: 1;
  min-width: 0;
}
.converge-addr-input :deep(.el-input__wrapper) {
  padding: 0 6px;
}
.converge-addr-input :deep(.el-input__inner) {
  font-size: 12px;
  font-family: monospace;
}
.converge-addr-input :deep(.el-textarea__inner) {
  font-size: 12px;
  font-family: monospace;
  padding: 4px 6px;
  min-height: 32px;
}

/* 命令区收敛配置行 */
.hit-converge-mini-table {
  font-size: 11px;
}
.hit-converge-mini-table :deep(.el-table) {
  font-size: 11px;
}
.hit-converge-mini-table :deep(.el-table th) {
  font-size: 11px;
  padding: 4px 0;
}
.hit-converge-mini-table :deep(.el-table td) {
  font-size: 11px;
  padding: 3px 0;
}
.hit-converge-right {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  overflow: hidden;
}
.hit-converge-cmd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-lighter);
}
.hit-converge-panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.hit-converge-cmd-actions {
  display: flex;
  gap: 6px;
}
.hit-converge-cmd-body {
  flex: 1;
  padding: 8px;
  min-height: 0;
}
.hit-converge-cmd-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-light);
}
.hit-converge-cmd-text :deep(textarea) {
  font-family: 'SF Mono', 'Monaco', 'Menlo', 'Consolas', monospace;
  font-size: 12px;
  line-height: 1.5;
  background: #1e1e1e;
  color: #d4d4d4;
  border-radius: 4px;
}
.hit-converge-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
}

/* ====== 页面说明弹窗 ====== */
.page-doc-dialog :deep(.el-dialog__body) {
  max-height: calc(100vh - 160px);
  overflow-y: auto;
  padding: 16px 20px;
}
.page-doc-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.page-doc-body {
  min-height: 60px;
}
.page-doc-version-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.page-doc-section {
  margin-bottom: 16px;
}
.page-doc-section h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 0 0 6px 0;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.page-doc-section__content {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-lighter);
  padding: 8px 10px;
  border-radius: 4px;
  margin: 0;
  max-height: 300px;
  overflow-y: auto;
}
.page-doc-empty {
  text-align: center;
  color: var(--el-text-color-placeholder);
  padding: 40px 0;
  font-size: 14px;
}
</style>
<style>
/* 统计区域标签 hover 提示：每类定义单独一行显示 */
.tag-stats-tooltip-popper {
  white-space: pre-line;
}
</style>
