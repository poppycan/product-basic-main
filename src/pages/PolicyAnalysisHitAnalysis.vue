<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch, type Ref } from 'vue';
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
  ElProgress,
  ElCheckbox,
  ElCheckboxGroup,
  ElSwitch,
  ElUpload,
} from 'element-plus';
import {
  Refresh,
  Search,
  Star,
  ArrowDown,
  ArrowUp,
  WarningFilled,
  MoreFilled,
  SetUp,
  Close,
  Setting,
  Plus,
  InfoFilled,
  Edit,
  Top,
  Bottom,
  View,
  Hide,
  DArrowLeft,
  DArrowRight,
  Rank,
  Operation,
} from '@element-plus/icons-vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeSingle from '@/components/设备树.单选.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import {
  mockTagStats,
  mockBusinessTagList,
  mockPolicies,
  searchPolicies,
  tokenizeQuery,
  normalCompareOpEnabledForTarget,
  extraFiltersHasAny,
  SECURITY_POLICY_SCORE_LEVEL_META,
  SECURITY_POLICY_SCORE_TYPE_META,
} from '@/api/mock/security-policy';
import type { BusinessTagItem } from '@/api/mock/security-policy';
import type {
  NatRule,
  PolicyRow,
  SearchParams,
  TagFilterItem,
  CommonSearchItem,
  NormalSearchTarget,
  NormalCompareOp,
  SecurityPolicyScoreLevelKey,
  SecurityPolicyScoreReportItem,
  SecurityPolicyExtraFilters,
} from '@/types/security-policy';

const STORAGE_KEY = 'hitAnalysis.commonSearches';
const MAX_COMMON = 5;
const scoreSettingsVersion = inject<Ref<number>>('securityPolicyScoreSettingsVersion', ref(0));

// ---------- 左侧设备树（单选） ----------
const selectedDeviceId = ref<string | null>(null);

// ---------- 检索（精简大气：单输入框 + 图标） ----------
type AdvancedValueType = 'ip' | 'port' | 'protocol' | 'action' | 'text' | 'number';

interface AdvancedField {
  key: string;
  label: string;
  valueType: AdvancedValueType;
}

interface NormalSegmentFieldDef {
  key: string;
  label: string;
  placeholder: string;
  options?: Array<{ value: string; label: string }>;
}

const searchMode = ref<'normal' | 'advanced'>('normal');
/** 高级为字段构建表达式时的回显 */
const searchInput = ref('');

const SCORE_LEVEL_SEARCH_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '高风险', label: '高风险' },
  { value: '中风险', label: '中风险' },
  { value: '低风险', label: '低风险' },
  { value: '无风险', label: '无风险' },
];

/** 检索栏下方：IP 条件（仅对 IP 类分段参与 mock 比较） */
const IP_COMPARE_OPTIONS: { value: NormalCompareOp; label: string }[] = [
  { value: '=', label: 'IP=' },
  { value: '>=', label: 'IP≥' },
  { value: '<=', label: 'IP≤' },
  { value: '>', label: 'IP>' },
  { value: '<', label: 'IP<' },
];

/** 固定六段：IP、源 IP、目的 IP、目的端口、名称、关键字 */
const normalSearchTarget = ref<NormalSearchTarget>('fixed_quad');
const normalSegmentValues = ref<string[]>(['', '', '', '', '', '']);
const normalCompareOp = ref<NormalCompareOp>('=');

const normalSegmentFieldDefs = computed<NormalSegmentFieldDef[]>(() => [
  { key: 'ip', label: 'IP', placeholder: '支持 IP、IP 段、IP/24、多值' },
  { key: 'srcIp', label: '源', placeholder: '支持 IP、IP 段、多值' },
  { key: 'dstIp', label: '目的', placeholder: '支持 IP、IP 段、多值' },
  { key: 'port', label: '端口', placeholder: '支持端口、端口区间、多值' },
  { key: 'name', label: '名称', placeholder: '支持策略名称模糊匹配' },
  { key: 'keyword', label: '关键字', placeholder: '支持多关键字模糊匹配' },
]);

const normalCompareOpEnabled = computed(() => normalCompareOpEnabledForTarget(normalSearchTarget.value));

watch(normalCompareOpEnabled, (en) => {
  if (!en) normalCompareOp.value = '=';
});

function buildNormalQueryFingerprint(): string {
  return normalSegmentValues.value.map((s) => (s ?? '').trim()).filter(Boolean).join(' ');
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
  () =>
    normalSegmentValues.value.some((s) => (s ?? '').trim()) || extraFiltersHasAny(appliedExtraFilters.value)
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

function openMoreSearchDialog() {
  draftExtraFilters.value = {
    ...emptyExtraFilters(),
    ...JSON.parse(JSON.stringify(appliedExtraFilters.value)),
    srcZones: [...(appliedExtraFilters.value.srcZones ?? [])],
    dstZones: [...(appliedExtraFilters.value.dstZones ?? [])],
    srcObjects: [...(appliedExtraFilters.value.srcObjects ?? [])],
    dstObjects: [...(appliedExtraFilters.value.dstObjects ?? [])],
    serviceObjects: [...(appliedExtraFilters.value.serviceObjects ?? [])],
  };
  moreSearchDialogVisible.value = true;
}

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

/** 高级检索可匹配字段（含类型信息） */
const ADVANCED_FIELDS: AdvancedField[] = [
  { key: 'ip', label: 'IP', valueType: 'ip' },
  { key: 'srcIp', label: '源IP', valueType: 'ip' },
  { key: 'dstIp', label: '目的IP', valueType: 'ip' },
  { key: 'port', label: '目的端口', valueType: 'port' },
  { key: 'srcZone', label: '源区域', valueType: 'text' },
  { key: 'dstZone', label: '目的区域', valueType: 'text' },
  { key: 'protocol', label: '协议', valueType: 'protocol' },
  { key: 'snatFromIp', label: '转换前源IP', valueType: 'ip' },
  { key: 'snatToIp', label: '转换后源IP', valueType: 'ip' },
  { key: 'dnatFromIp', label: '转换前目的IP', valueType: 'ip' },
  { key: 'dnatToIp', label: '转换后目的IP', valueType: 'ip' },
  { key: 'dnatFromPort', label: '转换前端口', valueType: 'port' },
  { key: 'dnatToPort', label: '转换后端口', valueType: 'port' },
  { key: 'priority', label: '优先级', valueType: 'number' },
  { key: 'action', label: '动作', valueType: 'action' },
  { key: 'optimizeType', label: '优化类型', valueType: 'text' },
  { key: 'status', label: '状态', valueType: 'text' },
  { key: 'scoreLevel', label: '评分等级', valueType: 'text' },
  { key: 'policyId', label: '策略ID', valueType: 'text' },
  { key: 'policyName', label: '策略名称', valueType: 'text' },
  { key: 'archive', label: '档案', valueType: 'text' },
  { key: 'lines', label: '关联专线', valueType: 'text' },
  { key: 'owner', label: '负责人', valueType: 'text' },
  { key: 'applicant', label: '申请人', valueType: 'text' },
  { key: 'executor', label: '执行人', valueType: 'text' },
  { key: 'business', label: '业务', valueType: 'text' },
  { key: 'remark', label: '备注', valueType: 'text' },
  { key: 'comment', label: '注释', valueType: 'text' },
  { key: 'ticket', label: '工单', valueType: 'text' },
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

const matchModeOptions: {
  value: SearchParams['matchMode'];
  label: string;
  desc: string;
}[] = [
  {
    value: 'fullInclude',
    label: '全包含',
    desc: '结果须覆盖全部输入条件，结果范围包含检索范围。',
  },
  {
    value: 'exclude',
    label: '全部排除',
    desc: '结果排除所有输入条件。',
  },
  {
    value: 'equal',
    label: '精准匹配',
    desc: '结果与输入条件完全一致。',
  },
  {
    value: 'partial',
    label: '部分匹配',
    desc: '检索结果每一项都需要和输入条件有交叉。',
  },
];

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
  if ((f.valueType === 'port' || f.valueType === 'number') && values.some((v) => !validatePort(v))) {
    ElMessage.warning('仅支持端口格式');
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
    deviceIds: selectedDeviceId.value ? [selectedDeviceId.value] : [],
    tagFilters: tagFilters.value,
    searchMode: searchMode.value,
  };
  if (searchMode.value === 'advanced') {
    const q = appliedAdvancedQueryRef.value ?? advancedExpressionText.value;
    return { ...base, queryText: q?.trim() || undefined };
  }
  return {
    ...base,
    normalSearchTarget: normalSearchTarget.value,
    normalSegmentValues: [...normalSegmentValues.value],
    normalCompareOp:
      normalCompareOpEnabled.value && normalCompareOp.value ? normalCompareOp.value : undefined,
    normalQueryText: buildNormalQueryFingerprint() || undefined,
    extraFilters: extraFiltersHasAny(appliedExtraFilters.value)
      ? { ...appliedExtraFilters.value }
      : undefined,
  };
});

function getSearchInputFromParams(p: Partial<SearchParams>): string {
  if (p?.searchMode === 'advanced' && p?.queryText) return p.queryText;
  const structured = [...(p.normalSegmentValues ?? []).map((x) => (x ?? '').trim()).filter(Boolean)].join(' ').trim();
  if (structured) return structured;
  if (p?.normalQueryText) return p.normalQueryText;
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

  // 非=比较操作符时校验IP字段仅支持单IP
  const SINGLE_IP_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
  if (normalCompareOp.value && normalCompareOp.value !== '=' && searchMode.value === 'normal') {
    const ipIndices = [0, 1, 2];
    for (const idx of ipIndices) {
      const val = (normalSegmentValues.value[idx] ?? '').trim();
      if (!val) continue;
      if (!SINGLE_IP_RE.test(val)) {
        ElMessage.warning('非 "IP=" 条件下仅支持单IP输入，不支持IP段、掩码、多值');
        return;
      }
    }
  }
  loading.value = true;
  currentPage.value = 1;
  setTimeout(() => {
    const res = searchPolicies(searchParams.value);
    tableData.value = res.items;
    total.value = res.total;
    tagStats.value = res.tagStats;
    loading.value = false;
  }, 300);
};

// reset 时不触发 watch 自动检索与“未完成条件”提示
const suppressAutoSearch = ref(false);

const resetSearch = () => {
  suppressAutoSearch.value = true;
  searchInput.value = '';
  normalSearchTarget.value = 'fixed_quad';
  normalSegmentValues.value = ['', '', '', '', '', ''];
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

const onSearchKeydown = (e: Event) => {
  if (searchMode.value === 'advanced') return;
  if ((e as KeyboardEvent).key === 'Enter') doSearch();
};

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
    appliedAdvancedQueryRef.value = p.queryText as string;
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
    normalSearchTarget.value = 'fixed_quad';
    const segs = p.normalSegmentValues ?? [];
    normalSegmentValues.value = [segs[0] ?? '', segs[1] ?? '', segs[2] ?? '', segs[3] ?? '', segs[4] ?? '', segs[5] ?? ''];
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

// ---------- 标签统计 ----------
const tagStats = ref(mockTagStats);
const activeStatTab = ref<'lifecycle' | 'statusAttr' | 'quality' | 'risk' | 'business' | 'policyGroup'>('lifecycle');
const statTabs = [
  { key: 'lifecycle' as const, label: '命中统计' },
  { key: 'statusAttr' as const, label: '状态/属性' },
  { key: 'quality' as const, label: '策略质量' },
  { key: 'risk' as const, label: '风险与合规' },
  { key: 'business' as const, label: '业务标签' },
  { key: 'policyGroup' as const, label: '策略组' },
];
function refreshTagStats() {
  doSearch({ skipEmptyCheck: true });
}

// ---------- 命中设置 ----------
const hitSettingsVisible = ref(false);
const hitRateRange = ref<[number, number]>([30, 70]);
const statPeriodDays = ref(7);
const refreshInterval = ref('1h');
const convergeSuffix = ref('-i');
const convergeDateFormat = ref('不显示');
const REFRESH_OPTIONS = [
  { label: '1分钟', value: '1m' },
  { label: '10分钟', value: '10m' },
  { label: '30分钟', value: '30m' },
  { label: '1小时', value: '1h' },
  { label: '12小时', value: '12h' },
  { label: '24小时', value: '24h' },
];
const CONVERGE_DATE_OPTIONS = [
  { label: '不显示', value: '不显示' },
  { label: 'ddHH', value: 'ddHH' },
  { label: 'HHmmss', value: 'HHmmss' },
  { label: 'ddHHmm', value: 'ddHHmm' },
  { label: 'yyyyMMdd', value: 'yyyyMMdd' },
  { label: 'yyyyMMddHHmm', value: 'yyyyMMddHHmm' },
  { label: 'yyyyMMddHHmmss', value: 'yyyyMMddHHmmss' },
];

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
const qualityVisibleKeys = ref<string[]>(Object.keys(mockTagStats.quality));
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
  redundant: '冗余策略',
  conflict: '冲突策略',
  hidden: '隐藏拒绝',
  duplicate: '重复策略',
  emptyZone: '空区域',
  emptyObject: '空对象',
  mergeable: '可合并策略',
  noRoute: '无路由',
  lowScore: '评分高风险',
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
  ...Object.fromEntries(Object.entries(RISK_LABELS).map(([k, v]) => [k, v])),
  redundant: '冗余策略',
  conflict: '冲突策略',
  hidden: '隐藏拒绝',
  duplicate: '重复策略',
  emptyZone: '空区域',
  emptyObject: '空对象',
  mergeable: '可合并策略',
  lowHit: '低命中',
  noRoute: '无路由',
  lowScore: '评分高风险',
  invalid: '无效',
  zombie: '僵尸策略',
};

const LIFECYCLE_TOOLTIP =
  '超7天未命中：最近7天无命中记录\n超30天未命中：最近30天无命中记录\n超90天未命中：最近90天无命中记录\n超180天未命中：最近180天无命中记录\n无命中：从未命中\n低命中：命中率低于低等级阈值\n中等命中：命中率在中等区间\n高命中：命中率高于高等级阈值';
const STATUS_ATTR_TOOLTIP =
  '已过期：引用时间对象已过有效期\n已停用：策略状态为已停用\n5天内到期：还有5天即将过期的策略\n30天内到期：还有30天即将过期的策略\n档案缺失：档案信息为空的策略\nSNAT策略：做了源地址转换的策略\nDNAT策略：做了目的地址转换或目的端口转换的策略';
const QUALITY_TOOLTIP =
  '重复策略：源域、目的域、源IP、目的IP、服务、动作完全相同的策略\n冗余策略：区域和动作完全相同，且A的条件集合完全包含B，B冗余\n隐藏策略：区域相同、动作相反、且A的条件集合完全包含B，B隐藏\n冲突策略：区域相同、动作相反、条件有交集但不包含\n空对象策略：策略引用的地址/服务/时间组内容为空\n空区域：源区域或目的区域为空的策略\n可合并策略：源/目的区域相同且源IP、目的IP、服务中仅1项不同，其它2项完全相同\n低命中：命中统计周期内命中率低于低等级阈值\n无路由：策略目的IP不在设备接口路由表的目标网络范围内\n评分高风险：最终等级回显为高风险的策略';
const RISK_TOOLTIP = '矩阵访问违规：不符合合规矩阵访问规则的策略\n高危端口：含高危端口的策略\n含any：策略源/目的/服务任意包含any\n宽泛：IP数量或端口数量超过合理阈值的策略\n日志未启用：未启用日志的策略\n备注为空：无备注信息的策略';
const BUSINESS_TOOLTIP = '用户自定义标签';

const BUSINESS_MAX_VISIBLE = 6;
const POLICY_GROUP_MAX_VISIBLE = 6;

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
const policyGroupMoreVisible = ref(false);

const POLICY_GROUP_TOOLTIP = '从配置获取的策略组标签信息';
const activeStatTooltip = computed(() => {
  const map: Record<string, string> = {
    lifecycle: LIFECYCLE_TOOLTIP,
    statusAttr: STATUS_ATTR_TOOLTIP,
    quality: QUALITY_TOOLTIP,
    risk: RISK_TOOLTIP,
    business: BUSINESS_TOOLTIP,
    policyGroup: POLICY_GROUP_TOOLTIP,
  };
  return map[activeStatTab.value] || '';
});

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
    .filter(([k]) => qualityVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: QUALITY_LABELS[k] ?? k, count: v }))
);
const visibleRiskEntries = computed(() =>
  Object.entries(tagStats.value.risk ?? {})
    .filter(([k]) => riskVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: RISK_LABELS[k] ?? k, count: v }))
);
const visibleBusinessEntries = computed(() =>
  Object.entries(tagStats.value.business)
    .filter(([k]) => businessVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: k, count: v }))
);
const businessMoreVisible = ref(false);
const addBusinessVisible = ref(false);
const addBusinessName = ref('');
const editBusinessVisible = ref(false);
const editBusinessName = ref('');
const editBusinessOriginal = ref('');

function openAddBusiness() {
  addBusinessName.value = '';
  addBusinessVisible.value = true;
}
function saveAddBusiness() {
  const name = addBusinessName.value.trim();
  if (!name) return;
  if (!(name in tagStats.value.business)) tagStats.value.business[name] = 0;
  if (!businessVisibleKeys.value.includes(name) && businessVisibleKeys.value.length < 10) {
    businessVisibleKeys.value = [...businessVisibleKeys.value, name];
  }
  addBusinessVisible.value = false;
}
function openEditBusiness(name: string) {
  editBusinessOriginal.value = name;
  editBusinessName.value = name;
  editBusinessVisible.value = true;
}
function saveEditBusiness() {
  const from = editBusinessOriginal.value;
  const to = editBusinessName.value.trim();
  if (!from || !to) return;
  if (from === to) {
    editBusinessVisible.value = false;
    return;
  }
  const count = tagStats.value.business[from] ?? 0;
  delete tagStats.value.business[from];
  tagStats.value.business[to] = count;
  businessVisibleKeys.value = businessVisibleKeys.value.map((k) => (k === from ? to : k));
  // 已选过滤项也同步 label
  tagFilters.value = tagFilters.value.map((f) => (f.category === 'business' && f.label === from ? { ...f, label: to, key: to } : f));
  editBusinessVisible.value = false;
}
const toggleTagFilter = (category: 'lifecycle' | 'statusAttr' | 'quality' | 'risk' | 'business' | 'policyGroup', key: string, _label: string) => {
  const item: TagFilterItem = { category, key, label: _label || key };
  const idx = tagFilters.value.findIndex((f) => f.category === category && f.key === key);
  if (idx >= 0) tagFilters.value = tagFilters.value.filter((_, i) => i !== idx);
  else tagFilters.value = [...tagFilters.value, item];
  doSearch({ skipEmptyCheck: true });
};

const isTagSelected = (category: string, key: string) =>
  tagFilters.value.some((f) => f.category === category && f.key === key);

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
  const start = (currentPage.value - 1) * pageSize.value;
  const slice = tableDataForPagination.value.slice(start, start + pageSize.value);
  if (slice.length >= pageSize.value) return slice;
  const padCount = pageSize.value - slice.length;
  return [...slice, ...Array.from({ length: padCount }, () => createEmptyRow())];
});

function indexMethod(index: number) {
  return (currentPage.value - 1) * pageSize.value + index + 1;
}

function onPageChange(page: number) {
  currentPage.value = page;
}
function onSizeChange(size: number) {
  pageSize.value = size;
  currentPage.value = 1;
}

// 操作列：详情、命中分析
const OPERATIONS = [
  { key: 'detail', label: '详情', handler: (row?: PolicyRow) => { if (row?.id) { rowDetailData.value = row; rowDetailVisible.value = true; } } },
  { key: 'hitAnalysis', label: '命中分析', handler: (row?: PolicyRow) => { if (row?.id) { hitAnalysisRowData.value = row; hitAnalysisVisible.value = true; } } },
  { key: 'converge', label: '收敛', handler: (row?: PolicyRow) => { if (row?.id) { convergeRowData.value = row; convergeVisible.value = true; } } },
];
const visibleOps = computed(() => OPERATIONS);

// 策略明细弹窗
const rowDetailVisible = ref(false);
const rowDetailData = ref<PolicyRow | null>(null);
const hitAnalysisVisible = ref(false);
const hitAnalysisRowData = ref<PolicyRow | null>(null);
const convergeVisible = ref(false);
const convergeRowData = ref<PolicyRow | null>(null);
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

// 策略明细弹窗
const detailMaximized = ref(false);
const TAG_COLORS = ['#67c23a', '#409eff', '#e6a23c', '#f56c6c', '#909399'];
// 策略明细弹窗用虚拟数据
const detailServiceList = [
  { serviceName: '', dstPort: '', protocol: 'ip', srcPort: '', dstIp: '', icmpType: '', icmpCode: '', protocolNo: '' },
  { serviceName: 'https', dstPort: '443', protocol: 'TCP', srcPort: '2309', dstIp: '192.168.10.15', icmpType: '', icmpCode: '', protocolNo: '' },
  { serviceName: 'http', dstPort: '80', protocol: 'TCP', srcPort: '-', dstIp: '192.168.10.15', icmpType: '', icmpCode: '', protocolNo: '' },
];
const detailRefObjects: { type: string; name: string; members: string; excluded: string; effective: string; secPolicy: string; natPolicy: string; source: string }[] = [
  { type: '地址', name: 'Office', members: '192.168.0.2-192.168.0.9', excluded: '192.168.0.7', effective: '192.168.0.2-192.168.0.6,192.168.0.8-192.168.0.9', secPolicy: 'block01,block02', natPolicy: 'snatrul_02,snatrul_19', source: 'object-group ip address Office\n  network 192.168.0.2 255.255.255.248' },
];
const detailAccessList: { srcIp: string; natSrcIp: string; dstIp: string; transformDest: string; dstPort: string; protocol: string; firstTime: string; lastTime: string; count: number; firstLink: string }[] = [
  { srcIp: '192.168.1.5', natSrcIp: '110.1.1.1', dstIp: '10.0.0.5', transformDest: '172.168.8.12:80', dstPort: '80', protocol: 'TCP', firstTime: '2026-03-06 11:10', lastTime: '2026-03-07 12:10', count: 22, firstLink: '专线001' },
  { srcIp: '192.168.1.6', natSrcIp: '-', dstIp: '10.0.0.6', transformDest: '10.0.0.6', dstPort: '443', protocol: 'TCP', firstTime: '2026-03-05 09:00', lastTime: '2026-03-07 14:30', count: 15, firstLink: '专线002' },
];
const detailHitInfo = [
  { label: '策略', percentage: 85, count: 22 },
  { label: '服务', percentage: 70, count: 18 },
  { label: '端口', percentage: 60, count: 15 },
  { label: '源IP', percentage: 45, count: 12 },
  { label: '目的IP', percentage: 55, count: 14 },
];
/** 源 IP hover 行：直接 IP 单独一行，对象名一行 + 对象 IP 每行加点 */
function srcIpHoverLines(row: PolicyRow): string[] {
  const lines: string[] = [];
  for (const item of row.srcIp || []) {
    const objIps = row.srcIpObjectIps?.[item];
    if (objIps?.length) {
      lines.push(item);
      objIps.forEach((ip) => lines.push('·' + ip));
    } else {
      lines.push(item);
    }
  }
  return lines;
}
/** 目的 IP hover 行：同上 */
function dstIpHoverLines(row: PolicyRow): string[] {
  const lines: string[] = [];
  for (const item of row.dstIp || []) {
    const objIps = row.dstIpObjectIps?.[item];
    if (objIps?.length) {
      lines.push(item);
      objIps.forEach((ip) => lines.push('·' + ip));
    } else {
      lines.push(item);
    }
  }
  return lines;
}
/** 服务 hover 行：服务名一行 + 若有对象明细则下一行加点显示协议端口 */
function serviceHoverLines(row: PolicyRow): string[] {
  const lines: string[] = [];
  for (const item of row.service || []) {
    lines.push(item);
    const detail = row.serviceObjectDetails?.[item];
    if (detail) lines.push('·' + detail);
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
function gotoTagManage() {
  window.location.href = '/tag-manage'; // 占位，内容待补充
}

// 策略明细-源数据（配置文件格式，多行）
const detailSourceData = computed(() => {
  const d = rowDetailData.value;
  if (!d) return '';
  return `rule permit tcp source ${(d.srcIp && d.srcIp[0]) || 'any'} destination ${(d.dstIp && d.dstIp[0]) || 'any'} service ${(d.service && d.service[0]) || 'any'}`;
});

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
  ],
  statusPriority: [
    { key: 'status', label: '状态', visible: true },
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

function getPolicyScoreTagType(row: PolicyRow): 'danger' | 'warning' | 'success' {
  if (row.scoreLevel === 'veryBad' || row.scoreLevel === 'bad') return 'danger';
  if (row.scoreLevel === 'normal') return 'warning';
  return 'success';
}

function formatPolicyScoreTag(row: PolicyRow): string {
  const label = row.scoreLevelLabel ?? getScoreLevelMeta(row.scoreLevel).label;
  const score = row.score ?? getScoreLevelMeta(row.scoreLevel).score;
  return `${label} ${score}分`;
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
  { key: 'policyInfo', label: '策略信息', visible: true, fixed: false, order: 0, fields: cloneFieldsForKey('policyInfo') },
  { key: 'src', label: '源', visible: true, fixed: false, order: 1, fields: cloneFieldsForKey('src') },
  { key: 'dst', label: '目的', visible: true, fixed: false, order: 2, fields: cloneFieldsForKey('dst') },
  { key: 'service', label: '服务', visible: true, fixed: false, order: 3 },
  { key: 'action', label: '动作', visible: true, fixed: false, order: 4 },
  { key: 'hitInfo', label: '命中信息', visible: true, fixed: false, order: 5 },
  { key: 'optimizeType', label: '优化类型', visible: true, fixed: false, order: 6 },
  { key: 'statusPriority', label: '状态/优先级', visible: true, fixed: false, order: 6, fields: cloneFieldsForKey('statusPriority') },
  { key: 'deviceInfo', label: '设备信息', visible: true, fixed: false, order: 7, fields: cloneFieldsForKey('deviceInfo') },
  { key: 'archive', label: '档案', visible: true, fixed: false, order: 8, fields: cloneFieldsForKey('archive') },
  { key: 'operation', label: '操作', visible: true, fixed: 'right', order: 9 },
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

function isMultiFieldColumnDef(col: ColumnDef): boolean {
  return !!(col.fields && col.fields.length > 1);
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

function onFieldVisibleChange(col: ColumnDef, fieldKey: string, val: boolean) {
  if (!col.fields?.length) return;
  if (!val) {
    const visibleCount = col.fields.filter((f) => f.visible && f.key !== fieldKey).length;
    if (visibleCount === 0) {
      ElMessage.warning('至少保留一个子字段显示');
      return;
    }
  }
  const f = col.fields.find((x) => x.key === fieldKey);
  if (f) f.visible = val;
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

function snapshotColumnDefsForTemplate(): ColumnDef[] {
  return columnDefs.value.map((c) => ({
    key: c.key,
    label: c.label,
    visible: c.visible,
    fixed: c.fixed,
    order: c.order,
    fields: c.fields ? c.fields.map((f) => ({ ...f })) : undefined,
  }));
}

/** 将当前列设置写入选中的列表样式（模版），表格已实时跟随 columnDefs，保存用于持久化与对齐模版快照 */
function saveCurrentColumnTemplate() {
  const id = columnSettingTemplate.value;
  const tpl = columnTemplates.value.find((x) => x.id === id);
  if (!tpl) {
    ElMessage.warning('未找到当前列表样式');
    return;
  }
  tpl.columns = snapshotColumnDefsForTemplate();
  if (id === 'default') {
    localStorage.setItem(COLUMN_DEFAULT_OVERRIDE_KEY, JSON.stringify(tpl.columns));
  } else {
    localStorage.setItem(
      COLUMN_STORAGE_KEY,
      JSON.stringify(columnTemplates.value.filter((t) => t.id !== 'default'))
    );
  }
  ElMessage.success('已保存');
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
  [selectedDeviceId, tagFilters],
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
const optimizeDialogRow = ref<PolicyRow | null>(null);
const optimizeMaximized = ref(true);
const optimizeSelectedType = ref('');
const optimizeSelectedAction = ref('');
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
  冗余策略: { actions: ['加白', '删除'], suggestion: '由上位策略覆盖，建议清理。' },
  冗余: { actions: ['加白', '删除'], suggestion: '由上位策略覆盖，建议清理。' },
  冲突策略: {
    actions: ['加白', '删除'],
    suggestion: '明确业务意图后拆解为无重叠条件集合，或调整顺序并固化。',
  },
  冲突: {
    actions: ['加白', '删除'],
    suggestion: '明确业务意图后拆解为无重叠条件集合，或调整顺序并固化。',
  },
  隐藏拒绝: {
    actions: ['移动', '加白', '删除'],
    suggestion: '被上位策略隐藏，建议移动顺序或拆分上位策略。',
  },
  隐藏: {
    actions: ['移动', '加白', '删除'],
    suggestion: '被上位策略隐藏，建议移动顺序或拆分上位策略。',
  },
  重复策略: { actions: ['加白', '删除'], suggestion: '保留一条主策略，其余清理。' },
  重复: { actions: ['加白', '删除'], suggestion: '保留一条主策略，其余清理。' },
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
  | 'dstIp'
  | 'service'
  | 'action'
  | 'status'
  | 'priority';

const optimizeCompareFields: Array<{ key: OptimizeFieldKey; label: string }> = [
  { key: 'nameId', label: '名称/ID' },
  { key: 'srcZone', label: '源区域' },
  { key: 'dstZone', label: '目的区域' },
  { key: 'srcIp', label: '源对象' },
  { key: 'dstIp', label: '目的对象' },
  { key: 'service', label: '服务对象' },
  { key: 'action', label: '动作' },
  { key: 'status', label: '状态' },
  { key: 'priority', label: '优先级' },
];

function optimizeFieldValue(row: PolicyRow | null, key: OptimizeFieldKey): string {
  if (!row) return '-';
  if (key === 'nameId') return `${row.name} / ${row.id}`;
  if (key === 'srcZone') return row.srcZone || '-';
  if (key === 'dstZone') return row.dstZone || '-';
  if (key === 'srcIp') return row.srcIp?.join('，') || '-';
  if (key === 'dstIp') return row.dstIp?.join('，') || '-';
  if (key === 'service') return row.service?.join('，') || '-';
  if (key === 'action') return row.action === 'allow' ? '允许' : '拒绝';
  if (key === 'status') return row.enabled ? '启用' : '停用';
  if (key === 'priority') return String(row.priority ?? '-');
  return '-';
}

function optimizeDifferent(base: PolicyRow | null, peer: PolicyRow | null, key: OptimizeFieldKey): boolean {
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

function confirmConverge() {
  optimizeGeneratedCommand.value = buildOptimizeCommand('收敛');
  optimizeConfigSummary.value = '';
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

function openConfigDownload() {
  configDownloadDevices.value = selectedDeviceId.value ? [selectedDeviceId.value] : [];
  configDownloadVisible.value = true;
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
  const tagNames = archiveForm.value.businessTags.map((t) => t.name);
  row.archive = buildArchiveString({
    businessTags: tagNames,
    business: archiveForm.value.business,
    purpose: archiveForm.value.purpose,
    applicant: archiveForm.value.applicant,
    owner: archiveForm.value.owner,
    ticket: archiveForm.value.ticket,
    executorDate: archiveForm.value.executorDate,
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
  policies.forEach((row) => {
    const parsed = parseArchive(row.archive || '');
    const updates = {
      businessTags: tagNames.length ? tagNames : parsed.businessTags,
      business: f.business || parsed.business,
      purpose: f.purpose || parsed.purpose,
      applicant: f.applicant || parsed.applicant,
      owner: f.owner || parsed.owner,
      ticket: f.ticket || parsed.ticket,
      executorDate: f.executorDate || parsed.executorDate,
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

// 初始加载
loadCommonSearches();
doSearch({ skipEmptyCheck: true });
</script>

<template>
  <PageContent class="security-policy-page">
    <DeviceTreeLayoutShell
      class="security-policy-layout"
      storage-key="security-policy.device-tree-shell"
      :tree-width="260"
    >
      <template #tree>
        <DeviceTreeSingle v-model:selected-id="selectedDeviceId" title="防火墙设备" />
      </template>

      <!-- 右侧 -->
      <div class="right-panel">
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
                <div class="segmented-search-body">
                  <template v-for="(def, idx) in normalSegmentFieldDefs" :key="def.key + '-' + idx">
                    <span class="segmented-search__label">{{ def.label }}</span>
                    <ElSelect
                      v-if="def.options?.length"
                      v-model="normalSegmentValues[idx]"
                      class="segmented-search__select"
                      :placeholder="def.placeholder"
                    >
                      <ElOption
                        v-for="option in def.options"
                        :key="option.value"
                        :label="option.label"
                        :value="option.value"
                      />
                    </ElSelect>
                    <input
                      v-else
                      v-model="normalSegmentValues[idx]"
                      type="text"
                      class="segmented-search__input"
                      :placeholder="def.placeholder"
                      :aria-label="def.label"
                      @keydown="onSearchKeydown"
                    />
                  </template>
                </div>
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
              <button
                v-show="false"
                type="button"
                class="more-search-link more-search-link--icon-only"
                aria-label="更多检索条件"
                title="更多检索条件"
                @click="openMoreSearchDialog"
              >
                <ElIcon class="more-search-link__icon"><MoreFilled /></ElIcon>
              </button>
            </div>
            <div v-if="searchMode === 'normal'" class="search-meta-row search-meta-row--tiled">
              <div class="filter-group">
                <span class="filter-group-label">
                  IP比较
                  <ElTooltip placement="top" :show-after="200">
                    <template #content>
                      <div class="match-mode-tooltip">
                        <div>IP=：匹配完全相同的IP地址</div>
                        <div>IP≥：匹配大于或等于该值的IP</div>
                        <div>IP≤：匹配小于或等于该值的IP</div>
                        <div>IP>：匹配大于该值的IP</div>
                        <div>IP<：匹配小于该值的IP</div>
                        <div style="margin-top:4px;color:var(--el-color-warning);font-size:11px;">非=条件下仅支持单IP输入，不支持IP段、掩码、多值</div>
                      </div>
                    </template>
                    <ElIcon class="filter-group-tip"><InfoFilled /></ElIcon>
                  </ElTooltip>
                </span>
                <div class="filter-group-options">
                  <span
                    v-for="o in IP_COMPARE_OPTIONS"
                    :key="o.value"
                    class="filter-option"
                    :class="{ 'is-active': normalCompareOp === o.value }"
                    @click="normalCompareOp = o.value"
                  >
                    {{ o.label }}
                  </span>
                </div>
              </div>
              <div class="filter-group">
                <span class="filter-group-label">
                  Any处理
                  <ElTooltip placement="top" :show-after="200">
                    <template #content>
                      <div class="match-mode-tooltip">
                        <div>不含any：匹配时不将策略中的"any"视为通配，仅精确匹配</div>
                        <div>含any：匹配时将策略中的"any"视为通配，any可匹配任意输入值</div>
                      </div>
                    </template>
                    <ElIcon class="filter-group-tip"><InfoFilled /></ElIcon>
                  </ElTooltip>
                </span>
                <div class="filter-group-options">
                  <span
                    v-for="o in anyModeOptionsForUi"
                    :key="o.value"
                    class="filter-option"
                    :class="{ 'is-active': anyMode === o.value, 'is-disabled': o.disabled }"
                    @click="!o.disabled && (anyMode = o.value)"
                  >
                    {{ o.label }}
                  </span>
                </div>
              </div>
              <div class="filter-group">
                <span class="filter-group-label">
                  匹配模式
                  <ElTooltip placement="top" :show-after="200">
                    <template #content>
                      <div class="match-mode-tooltip">
                        <div>全包含：结果须覆盖全部输入条件，结果范围包含检索范围</div>
                        <div>全部排除：结果排除所有输入条件</div>
                        <div>精准匹配：结果与输入条件完全一致</div>
                        <div>部分匹配：检索结果每一项都需要和输入条件有交叉</div>
                      </div>
                    </template>
                    <ElIcon class="filter-group-tip"><InfoFilled /></ElIcon>
                  </ElTooltip>
                </span>
                <div class="filter-group-options">
                  <span
                    v-for="m in matchModeOptions"
                    :key="m.value"
                    class="filter-option"
                    :class="{ 'is-active': matchMode === m.value }"
                    :title="m.desc"
                    @click="matchMode = m.value"
                  >
                    {{ m.label }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div v-else class="search-advanced-wrap">
            <!-- 高级模式：同一输入框内展示已添加条件标签 + 当前构建 + 连接词 -->
            <div class="search-row search-row--engine">
              <div class="search-input search-input--engine search-input--advanced">
                <div class="search-mode-icon-inline search-mode-icon-inline--advanced">
                  <ElTooltip placement="bottom" effect="light" raw-content>
                    <template #content>
                      <div>
                        当前为高级检索，支持字符串匹配。<br />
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

        <!-- 策略标签统计 -->
        <div class="tag-stats-section">
          <div class="tag-stats-header">
            <div class="tag-stats-header-left">
              <span class="tag-title">
                统计
                <ElTooltip content="设置显示的子标签统计项">
                  <ElIcon v-show="false" class="tag-setting" @click.stop="tagSettingVisible = true"><Setting /></ElIcon>
                </ElTooltip>
                <ElTooltip content="刷新统计信息">
                  <ElIcon class="tag-refresh" @click.stop="refreshTagStats"><Refresh /></ElIcon>
                </ElTooltip>
                <ElPopover
                  v-model:visible="hitSettingsVisible"
                  placement="bottom-start"
                  :width="440"
                  popper-class="hit-settings-popover"
                >
                  <template #reference>
                    <span
                      class="hit-settings-trigger"
                      title="命中设置"
                      @click.stop="hitSettingsVisible = !hitSettingsVisible"
                    >
                      <ElIcon class="tag-setting" style="margin-left: 4px;"><Setting /></ElIcon>
                    </span>
                  </template>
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
                    <!-- 命中率更新频率 -->
                    <div class="hit-settings-field">
                      <div class="hit-settings-label">命中率更新频率</div>
                      <ElSelect v-model="refreshInterval" style="width: 100%;">
                        <ElOption v-for="o in REFRESH_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                      </ElSelect>
                    </div>
                    <!-- 策略收敛后缀 -->
                    <div class="hit-settings-field">
                      <div class="hit-settings-label">
                        策略收敛后缀
                        <ElTooltip content="策略名称最大长度为32，超过将会被截取掉，建议使用最精简后缀，默认后缀'-i'，最多10个字符" placement="top" :show-after="200">
                          <ElIcon class="hit-settings-tip"><InfoFilled /></ElIcon>
                        </ElTooltip>
                      </div>
                      <ElInput v-model="convergeSuffix" :maxlength="10" placeholder="请输入收敛后缀" style="width: 100%;" />
                    </div>
                    <!-- 策略收敛日期 -->
                    <div class="hit-settings-field">
                      <div class="hit-settings-label">策略收敛日期</div>
                      <ElSelect v-model="convergeDateFormat" style="width: 100%;">
                        <ElOption v-for="o in CONVERGE_DATE_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                      </ElSelect>
                    </div>
                  </div>
                </ElPopover>
              </span>
              <div class="stat-tabs" @click.stop>
                <span
                  v-for="tab in statTabs"
                  :key="tab.key"
                  class="stat-tab"
                  :class="{ 'is-active': activeStatTab === tab.key }"
                  @click="activeStatTab = tab.key"
                >
                  {{ tab.label }}
                </span>
              </div>
            </div>
          </div>
          <div class="tag-stats-body">
            <div class="tag-group">
              <ElTooltip :content="activeStatTooltip" popper-class="tag-stats-tooltip-popper"><ElIcon class="tag-tip tag-tip--inline"><InfoFilled /></ElIcon></ElTooltip>
              <!-- 业务标签（与其它标签样式统一，右键编辑/删除） -->
              <template v-if="activeStatTab === 'business'">
                <span class="business-row">
                  <template v-for="(it, idx) in visibleBusinessEntries" :key="'b-' + it.key">
                    <ElTag
                      v-if="idx < BUSINESS_MAX_VISIBLE"
                      :type="isTagSelected('business', it.key) ? 'primary' : 'info'"
                      size="small"
                      class="filter-tag"
                      @click="toggleTagFilter('business', it.key, it.label)"
                      @contextmenu.prevent="openEditBusiness(it.key)"
                    >
                      {{ it.label }} {{ it.count }}
                    </ElTag>
                  </template>
                  <ElPopover v-model:visible="businessMoreVisible" placement="bottom-start" :width="360" trigger="click">
                    <template #reference>
                      <ElIcon v-if="visibleBusinessEntries.length > BUSINESS_MAX_VISIBLE" class="biz-more"><MoreFilled /></ElIcon>
                    </template>
                    <div class="biz-more-panel">
                      <ElTag
                        v-for="it in visibleBusinessEntries"
                        :key="'bm-' + it.key"
                        size="small"
                        class="filter-tag"
                        :type="isTagSelected('business', it.key) ? 'primary' : 'info'"
                        @click="toggleTagFilter('business', it.key, it.label)"
                      >
                        {{ it.label }} {{ it.count }}
                      </ElTag>
                      <div class="biz-more-actions">
                        <ElButton size="small" text @click="openAddBusiness">添加</ElButton>
                        <ElButton size="small" text @click="gotoTagManage">标签管理</ElButton>
                      </div>
                    </div>
                  </ElPopover>
                </span>
              </template>
              <!-- 策略组标签 -->
              <template v-else-if="activeStatTab === 'policyGroup'">
                <span class="business-row">
                  <template v-for="(it, idx) in policyGroupEntries" :key="'pg-' + it.label">
                    <ElTag
                      v-if="idx < POLICY_GROUP_MAX_VISIBLE"
                      :type="isTagSelected('policyGroup', it.label) ? 'primary' : 'info'"
                      size="small"
                      class="filter-tag"
                      @click="toggleTagFilter('policyGroup', it.label, it.label)"
                    >
                      {{ it.label }} ({{ it.count }})
                    </ElTag>
                  </template>
                  <ElPopover v-model:visible="policyGroupMoreVisible" placement="bottom-start" :width="360" trigger="click">
                    <template #reference>
                      <ElIcon v-if="policyGroupEntries.length > POLICY_GROUP_MAX_VISIBLE" class="biz-more"><MoreFilled /></ElIcon>
                    </template>
                    <div class="biz-more-panel">
                      <ElTag
                        v-for="it in policyGroupEntries"
                        :key="'pgm-' + it.label"
                        size="small"
                        class="filter-tag"
                        :type="isTagSelected('policyGroup', it.label) ? 'primary' : 'info'"
                        @click="toggleTagFilter('policyGroup', it.label, it.label)"
                      >
                        {{ it.label }} ({{ it.count }})
                      </ElTag>
                    </div>
                  </ElPopover>
                </span>
              </template>
              <!-- 命中统计子标签 -->
              <template v-else-if="activeStatTab === 'lifecycle'">
                <ElTag
                  v-for="it in visibleLifecycleEntries"
                  :key="'lc-' + it.key"
                  :type="isTagSelected('lifecycle', it.key) ? 'primary' : 'info'"
                  size="small"
                  class="filter-tag"
                  @click="toggleTagFilter('lifecycle', it.key, it.label)"
                >
                  {{ it.label }} {{ it.count }}
                </ElTag>
              </template>
              <!-- 状态/属性子标签 -->
              <template v-else-if="activeStatTab === 'statusAttr'">
                <ElTag
                  v-for="it in visibleStatusAttrEntries"
                  :key="'sa-' + it.key"
                  :type="isTagSelected('statusAttr', it.key) ? 'primary' : 'info'"
                  size="small"
                  class="filter-tag"
                  @click="toggleTagFilter('statusAttr', it.key, it.label)"
                >
                  {{ it.label }} {{ it.count }}
                </ElTag>
              </template>
              <!-- 其他大类 -->
              <template v-else>
                <ElTag
                  v-for="it in (activeStatTab === 'quality' ? visibleQualityEntries : visibleRiskEntries)"
                  :key="activeStatTab + '-' + it.key"
                  :type="isTagSelected(activeStatTab, it.key) ? 'primary' : 'info'"
                  size="small"
                  class="filter-tag"
                  @click="toggleTagFilter(activeStatTab, it.key, it.label)"
                >
                  {{ it.label }} {{ it.count }}
                </ElTag>
              </template>
            </div>
          </div>
        </div>

        <!-- 标签过滤设置 -->
        <ElDialog v-model="tagSettingVisible" title="标签过滤设置" width="620px">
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
                <ElCheckbox v-for="k in Object.keys(tagStats.quality)" :key="'sq-' + k" :label="k">
                  {{ QUALITY_LABELS[k] ?? k }}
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

        <!-- 业务标签添加/编辑 -->
        <ElDialog v-model="addBusinessVisible" title="添加业务标签" width="420px">
          <ElInput v-model="addBusinessName" placeholder="标签名" />
          <template #footer>
            <ElButton @click="addBusinessVisible = false">取消</ElButton>
            <ElButton type="primary" @click="saveAddBusiness">保存</ElButton>
          </template>
        </ElDialog>
        <ElDialog v-model="editBusinessVisible" title="编辑业务标签" width="420px">
          <ElInput v-model="editBusinessName" placeholder="标签名" />
          <template #footer>
            <ElButton @click="editBusinessVisible = false">取消</ElButton>
            <ElButton type="primary" @click="saveEditBusiness">保存</ElButton>
          </template>
        </ElDialog>

        <!-- 列表区域：铺满空白，仅表格内部出现滚动条 -->
        <div class="table-area" v-loading="loading">
          <div class="table-wrap">
            <div class="table-toolbar">
              <ElDropdown trigger="click">
                <ElButton type="primary" size="small">导出<ElIcon class="el-icon--right"><ArrowDown /></ElIcon></ElButton>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem @click="ElMessage.info('导出全部（占位）')">全部</ElDropdownItem>
                    <ElDropdownItem @click="ElMessage.info('导出选中（占位）')">选中</ElDropdownItem>
                    <ElDropdownItem @click="ElMessage.info('导出当前页（占位）')">当前页</ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
              <ElButton type="primary" size="small" @click="batchCommandVisible = true">查看命令</ElButton>
              <ElButton type="primary" size="small" @click="openConfigDownload">配置下载</ElButton>
              <ElButton type="primary" size="small" @click="configImportVisible = true">配置导入</ElButton>
              <div class="table-toolbar__right">
                <ElPopover
                  v-model:visible="columnSettingVisible"
                  placement="bottom-end"
                  :width="520"
                  trigger="click"
                >
                  <template #reference>
                    <span class="column-setting-icon" title="列设置">
                      <ElIcon :size="18"><SetUp /></ElIcon>
                    </span>
                  </template>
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
                        <ElButton type="primary" size="small" @click="resetColumnTemplate">重置</ElButton>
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
                        <span class="col-check">序号</span>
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
                        <template v-if="isMultiFieldColumnDef(col)">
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
                        </template>
                      </template>
                    </div>
                    <div class="column-setting-footer">
                      <ElButton type="primary" @click="openSaveColumnTemplate">另存为</ElButton>
                      <ElButton type="primary" @click="saveCurrentColumnTemplate">保存</ElButton>
                    </div>
                  </div>
                </ElPopover>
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
            <ElTableColumn label="序号" type="index" width="60" :index="indexMethod" />
            <template v-for="col in sortedColumnDefsForRender" :key="col.key">
              <ElTableColumn
                v-if="col.key === 'policyInfo'"
                :label="col.label"
                min-width="120"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line policy-info-cell">
                    <div v-if="isFieldVisible('policyInfo', 'name')" class="cell-line cell-ellipsis" v-html="highlightSearchHtml(row.name)" />
                    <div v-if="isFieldVisible('policyInfo', 'id')" class="cell-line cell-ellipsis">
                      <span>ID：</span><span v-html="highlightSearchHtml(row.id)" />
                    </div>
                    <div v-if="isFieldVisible('policyInfo', 'scoreInfo') && row.score !== undefined" class="cell-line policy-score-line">
                      <ElTag
                        :type="getPolicyScoreTagType(row)"
                        size="small"
                        effect="light"
                        class="policy-score-tag"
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
                    <div v-if="isFieldVisible('src', 'zone')" class="cell-line cell-ellipsis" v-html="highlightSearchHtml('域：' + row.srcZone)" />
                    <ElTooltip
                      v-if="isFieldVisible('src', 'ip')"
                      placement="top"
                      :disabled="!row.srcIp?.length"
                      popper-class="tag-stats-tooltip-popper"
                    >
                      <template #content>
                        <div class="hover-ip-list">
                          <div v-for="(line, idx) in srcIpHoverLines(row)" :key="idx" class="hover-ip-line">{{ line }}</div>
                        </div>
                      </template>
                      <div
                        class="cell-line cell-ellipsis"
                        v-html="highlightSearchHtml(row.srcIp?.length ? 'IP：' + row.srcIp.join('，') : 'IP：-')"
                      />
                    </ElTooltip>
                    <div
                      v-if="isFieldVisible('src', 'snat') && row.snatSourceIps && row.snatSourceIps.length"
                      class="nat-cell-line"
                    >
                      <ElTooltip
                        v-if="row.snatRules && row.snatRules.length"
                        :content="natRulesTooltip(row.snatRules)"
                      >
                        <ElIcon class="nat-icon" @click.stop="openNatDialog(row, 'snat')"><WarningFilled /></ElIcon>
                      </ElTooltip>
                      <ElTooltip :content="row.snatSourceIps.join('，')">
                        <span class="nat-cell-text" v-html="highlightSearchHtml('snat：' + row.snatSourceIps.join('，'))" />
                      </ElTooltip>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'dst'" :label="col.label" min-width="160" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line policy-address-cell">
                    <div v-if="isFieldVisible('dst', 'zone')" class="cell-line cell-ellipsis" v-html="highlightSearchHtml('域：' + row.dstZone)" />
                    <ElTooltip
                      v-if="isFieldVisible('dst', 'ip')"
                      placement="top"
                      :disabled="!row.dstIp?.length"
                      popper-class="tag-stats-tooltip-popper"
                    >
                      <template #content>
                        <div class="hover-ip-list">
                          <div v-for="(line, idx) in dstIpHoverLines(row)" :key="idx" class="hover-ip-line">{{ line }}</div>
                        </div>
                      </template>
                      <div
                        class="cell-line cell-ellipsis"
                        v-html="highlightSearchHtml(row.dstIp?.length ? 'IP：' + row.dstIp.join('，') : 'IP：-')"
                      />
                    </ElTooltip>
                    <div v-if="isFieldVisible('dst', 'dnat') && row.dnatDest" class="nat-cell-line">
                      <ElTooltip
                        v-if="row.dnatRules && row.dnatRules.length"
                        :content="natRulesTooltip(row.dnatRules)"
                      >
                        <ElIcon class="nat-icon" @click.stop="openNatDialog(row, 'dnat')"><WarningFilled /></ElIcon>
                      </ElTooltip>
                      <ElTooltip :content="row.dnatDest">
                        <span class="nat-cell-text" v-html="highlightSearchHtml('dnat：' + row.dnatDest)" />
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
              <ElTableColumn v-if="col.key === 'action'" :label="col.label" width="70" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <ElTag v-if="row.id" :type="row.action === 'allow' ? 'success' : 'danger'" size="small">
                    <span v-html="highlightSearchHtml(row.action === 'allow' ? '允许' : '拒绝')" />
                  </ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'hitInfo'" :label="col.label" min-width="180" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id && row.hitPolicyRate != null" class="hit-info-cell">
                    <div class="hit-info-line hit-info-line--policy">策略{{ row.hitPolicyRate }}%</div>
                    <div class="hit-info-line hit-info-line--sub">
                      源{{ row.hitSrcRate ?? '-' }}%　目的{{ row.hitDstRate ?? '-' }}%　服务{{ row.hitSvcRate ?? '-' }}%
                    </div>
                  </div>
                  <span v-else-if="row.id && row.hitPolicyRate == null" class="hit-info-empty">--</span>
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
                v-if="col.key === 'statusPriority'"
                :label="col.label"
                min-width="100"
                class-name="col-no-wrap"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="status-priority-cell">
                    <ElTag v-if="isFieldVisible('statusPriority', 'status')" :type="row.enabled ? 'success' : 'danger'" size="small">{{ row.enabled ? '启用' : '停用' }}</ElTag>
                    <span v-if="isFieldVisible('statusPriority', 'priority')" class="priority-val" v-html="highlightSearchHtml(row.priority)" />
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn v-if="col.key === 'deviceInfo'" :label="col.label" width="120" :fixed="columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line">
                    <div v-if="isFieldVisible('deviceInfo', 'name')" class="cell-line" v-html="highlightSearchHtml(row.deviceName)" />
                    <div v-if="isFieldVisible('deviceInfo', 'ip')" class="cell-line" v-html="highlightSearchHtml(row.deviceIp ?? '')" />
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
              <ElTableColumn
                v-if="col.key === 'operation'"
                :label="col.label"
                width="200"
                class-name="op-column"
                :fixed="columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <span v-if="row.id" class="op-cell">
                    <ElButton
                      v-for="op in visibleOps"
                      :key="op.key"
                      link
                      type="primary"
                      size="small"
                      @click="op.handler(row)"
                    >
                      {{ op.label }}
                    </ElButton>
                  </span>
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

    <!-- 策略明细弹窗 -->
    <ElDialog
      v-model="rowDetailVisible"
      title="明细"
      :width="detailMaximized ? '100%' : '960px'"
      :fullscreen="detailMaximized"
      class="policy-detail-dialog"
      :close-on-click-modal="true"
      @closed="detailMaximized = false"
    >
      <template #header>
        <div class="policy-detail-header">
          <div class="policy-detail-header-left">
            <span v-for="(tag, i) in (rowDetailData?.tags || [])" :key="tag" class="tag-block" :style="{ background: TAG_COLORS[i % TAG_COLORS.length] }" />
            <span class="policy-detail-desc">
              {{ rowDetailData?.name || rowDetailData?.id }}/{{ rowDetailData?.id }}（<span class="desc-status" :class="rowDetailData?.enabled ? 'enabled' : 'disabled'">{{ rowDetailData?.enabled ? '启用' : '停用' }}</span>）：<span class="desc-src">{{ rowDetailData?.srcZone || '-' }}，{{ (rowDetailData?.srcIp && rowDetailData.srcIp.length) ? rowDetailData.srcIp.join('，') : '-' }}</span>><span class="desc-dst">{{ rowDetailData?.dstZone || '-' }}，{{ (rowDetailData?.dstIp && rowDetailData.dstIp.length) ? rowDetailData.dstIp.join('，') : '-' }}</span>：<span class="desc-svc">{{ (rowDetailData?.service && rowDetailData.service.length) ? rowDetailData.service.join(',') : '-' }}</span>，<span class="desc-action" :class="rowDetailData?.action === 'allow' ? 'allow' : 'deny'">{{ rowDetailData?.action === 'allow' ? '允许' : '拒绝' }}</span>
            </span>
          </div>
          <div class="policy-detail-header-right">
            <span>首次命中时间：{{ rowDetailData?.hitFirstTime || '2026-03-06 11:10' }}</span>
            <span>最近命中时间：{{ rowDetailData?.hitLastTime || '2026-03-07 12:10' }}</span>
          </div>
          <div class="policy-detail-header-actions">
            <ElButton class="detail-max-btn" text @click="detailMaximized = !detailMaximized">
              {{ detailMaximized ? '还原' : '最大化' }}
            </ElButton>
          </div>
        </div>
      </template>
      <div v-if="rowDetailData" class="policy-detail-body">
        <div class="policy-detail-content">
          <div class="policy-detail-row">
            <div class="policy-detail-section base-info">
              <div class="section-title">基础信息</div>
              <div class="info-grid">
                <div class="info-row"><span class="info-k">防火墙</span><span class="info-v">{{ rowDetailData.deviceName || '-' }}</span></div>
                <div class="info-row"><span class="info-k">源区域</span><span class="info-v">{{ rowDetailData.srcZone || '-' }}</span></div>
                <div class="info-row"><span class="info-k">源IP</span><span class="info-v">{{ (rowDetailData.srcIp && rowDetailData.srcIp.length) ? rowDetailData.srcIp.join('，') : '-' }}</span></div>
                <div class="info-row"><span class="info-k">目的区域</span><span class="info-v">{{ rowDetailData.dstZone || '-' }}</span></div>
                <div class="info-row"><span class="info-k">目的IP</span><span class="info-v">{{ (rowDetailData.dstIp && rowDetailData.dstIp.length) ? rowDetailData.dstIp.join('，') : '-' }}</span></div>
                <div class="info-row"><span class="info-k">优先级</span><span class="info-v">{{ rowDetailData.priority ?? '-' }}</span></div>
                <div class="info-row"><span class="info-k">命中次数</span><span class="info-v">{{ rowDetailData.hitCount ?? '-' }}</span></div>
                <div class="info-row"><span class="info-k">有效期</span><span class="info-v">-</span></div>
              </div>
              <div class="info-remark">
                <span class="info-k">备注</span>
                <span class="info-v">{{ rowDetailData.remark || '-' }}</span>
              </div>
              <div class="info-source">
                <span class="info-k">源数据</span>
                <pre class="info-v">{{ detailSourceData }}</pre>
              </div>
            </div>
            <div class="policy-detail-section hit-info">
              <div class="section-title">命中信息</div>
              <div class="hit-bars">
                <div v-for="h in detailHitInfo" :key="h.label" class="hit-item">
                  <span class="hit-label">{{ h.label }}命中率</span>
                  <div class="hit-bar-wrap">
                    <ElProgress :percentage="h.percentage" :show-text="false" />
                    <span class="hit-count">{{ h.count }}次</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="policy-detail-row">
            <div class="policy-detail-section">
              <div class="section-title">服务列表</div>
              <div class="detail-table-wrap">
                <ElTable :data="detailServiceList" border size="small" max-height="200">
                  <ElTableColumn type="index" label="序号" width="60" />
                  <ElTableColumn prop="serviceName" label="服务名称" min-width="100" />
                  <ElTableColumn prop="dstPort" label="目的端口" width="90" />
                  <ElTableColumn prop="protocol" label="协议" width="90" />
                  <ElTableColumn prop="srcPort" label="源端口" width="90" />
                  <ElTableColumn prop="dstIp" label="目的IP" min-width="120" />
                  <ElTableColumn prop="icmpType" label="ICMP类型" width="90" />
                  <ElTableColumn prop="icmpCode" label="ICMP编码" width="90" />
                  <ElTableColumn prop="protocolNo" label="协议号" width="80" />
                  <template #empty>
                    <div class="table-empty">当前页没有数据</div>
                  </template>
                </ElTable>
              </div>
            </div>
            <div class="policy-detail-section valid-ip">
              <div class="section-title">
                有效IP
                <ElTooltip placement="top" effect="dark" popper-class="valid-ip-tooltip-popper">
                  <template #content>
                    <span class="valid-ip-tooltip-text">1、源区域与源IP有交叉部分为有效IP；<br />2、目的区域与目的IP交叉部分为有效目的IP</span>
                  </template>
                  <ElIcon class="valid-ip-tip"><InfoFilled /></ElIcon>
                </ElTooltip>
              </div>
              <div class="valid-ip-body">
                <div class="valid-ip-row">
                  <span class="info-k">有效源IP</span>
                  <span class="info-v">{{ (rowDetailData.srcIp && rowDetailData.srcIp[0]) || '192.168.11.0/24' }}</span>
                </div>
                <div class="valid-ip-row">
                  <span class="info-k">有效目的IP</span>
                  <span class="info-v">{{ (rowDetailData.dstIp && rowDetailData.dstIp[0]) || '10.0.0.0/8' }}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="policy-detail-row">
            <div class="policy-detail-section">
              <div class="section-title">引用对象</div>
              <div class="detail-table-wrap">
                <ElTable :data="detailRefObjects" border size="small" max-height="200">
                  <ElTableColumn type="index" label="序号" width="60" />
                  <ElTableColumn prop="type" label="类型" width="80" />
                  <ElTableColumn prop="name" label="名称" min-width="100" />
                  <ElTableColumn prop="members" label="成员" min-width="120" />
                  <ElTableColumn prop="excluded" label="排除成员" min-width="100" />
                  <ElTableColumn prop="effective" label="有效成员" min-width="120" />
                  <ElTableColumn label="关联安全策略" min-width="140">
                    <template #default="{ row }">
                      <span v-for="(n, i) in (row.secPolicy || '').split(',').filter(Boolean)" :key="i">
                        <a v-if="n" href="#" class="detail-link" @click.prevent="gotoSecPolicy(n)">{{ n }}</a><span v-if="(i as number) < (row.secPolicy || '').split(',').filter(Boolean).length - 1">，</span>
                      </span>
                      <span v-if="!row.secPolicy">-</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn label="关联NAT策略" min-width="140">
                    <template #default="{ row }">
                      <span v-for="(n, i) in (row.natPolicy || '').split(',').filter(Boolean)" :key="i">
                        <a v-if="n" href="#" class="detail-link" @click.prevent="gotoNatPolicy(n)">{{ n }}</a><span v-if="(i as number) < (row.natPolicy || '').split(',').filter(Boolean).length - 1">，</span>
                      </span>
                      <span v-if="!row.natPolicy">-</span>
                    </template>
                  </ElTableColumn>
                  <ElTableColumn prop="source" label="源数据" min-width="120" show-overflow-tooltip />
                  <template #empty>
                    <div class="table-empty">当前页没有数据</div>
                  </template>
                </ElTable>
              </div>
            </div>
            <div class="policy-detail-section">
              <div class="section-title">策略访问</div>
              <div class="detail-table-wrap">
                <ElTable :data="detailAccessList" border size="small" max-height="200">
                  <ElTableColumn type="index" label="序号" width="60" />
                  <ElTableColumn prop="srcIp" label="源IP" min-width="100" />
                  <ElTableColumn prop="natSrcIp" label="转换前源IP" min-width="110" />
                  <ElTableColumn prop="dstIp" label="目的IP" min-width="100" />
                  <ElTableColumn prop="transformDest" label="转换目的信息" min-width="120" />
                  <ElTableColumn prop="dstPort" label="目的端口" width="90" />
                  <ElTableColumn prop="protocol" label="协议" width="80" />
                  <ElTableColumn prop="firstTime" label="首次发现时间" width="120" />
                  <ElTableColumn prop="lastTime" label="最近发现时间" width="120" />
                  <ElTableColumn prop="count" label="发现次数" width="90" />
                  <ElTableColumn prop="firstLink" label="首次发现连路" min-width="100" />
                  <template #empty>
                    <div class="table-empty">当前页没有数据</div>
                  </template>
                </ElTable>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ElDialog>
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
                <ElButton
                  v-for="typ in optimizeCurrentTypes"
                  :key="typ"
                  size="small"
                  :type="optimizeSelectedType === typ ? 'primary' : 'default'"
                  @click="optimizeSelectedType = typ"
                >
                  {{ typ }}
                </ElButton>
              </div>
              <div v-if="optimizeCurrentTypes.length > 0" class="optimize-suggestion">{{ optimizeSuggestion }}</div>

              <div class="optimize-panel__sub-head">
                <div class="optimize-panel__sub-title">策略信息</div>
                <div class="optimize-origin-actions">
                  <ElButton size="small" @click="showOriginalConfig(optimizeDialogRow, '当前策略')">当前原始配置</ElButton>
                  <ElButton
                    v-if="optimizeTypeSupportsCompare && optimizeRelatedRows.length"
                    size="small"
                    @click="showOriginalConfig(optimizeRelatedRows[0] ?? null, '对比策略')"
                  >
                    对比原始配置
                  </ElButton>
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

              <div v-else-if="optimizeSelectedAction === '收敛'" class="optimize-form">
                <div class="optimize-form__row">
                  <span>采集时间范围</span>
                  <ElSelect v-model="optimizeConvergeForm.range" style="width: 220px">
                    <ElOption label="最近7天" value="最近7天" />
                    <ElOption label="最近30天" value="最近30天" />
                    <ElOption label="最近90天" value="最近90天" />
                  </ElSelect>
                  <span>服务访问top</span>
                  <ElSelect v-model="optimizeConvergeForm.serviceTop" style="width: 140px">
                    <ElOption :label="10" :value="10" />
                    <ElOption :label="20" :value="20" />
                    <ElOption :label="50" :value="50" />
                  </ElSelect>
                </div>
                <div class="optimize-form__row">
                  <span>收敛方式</span>
                  <ElSelect v-model="optimizeConvergeForm.strategy" style="width: 220px">
                    <ElOption label="按命中优先保留" value="按命中优先保留" />
                    <ElOption label="按最小权限收敛" value="按最小权限收敛" />
                  </ElSelect>
                  <span>合并方式</span>
                  <ElSelect v-model="optimizeConvergeForm.mergeMode" style="width: 220px">
                    <ElOption label="同区域同动作合并" value="同区域同动作合并" />
                    <ElOption label="同方向策略合并" value="同方向策略合并" />
                  </ElSelect>
                </div>
                <div class="optimize-form__row">
                  <span>子网掩码</span>
                  <ElSelect v-model="optimizeConvergeForm.mask" style="width: 140px">
                    <ElOption label="/32" value="/32" />
                    <ElOption label="/24" value="/24" />
                    <ElOption label="/16" value="/16" />
                  </ElSelect>
                  <ElButton type="primary" @click="confirmConverge">确定</ElButton>
                </div>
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

              <ElDivider class="optimize-command-divider" />
              <div class="optimize-panel__title optimize-panel__title--command">配置命令</div>

              <div class="optimize-command-box">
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

              <div v-if="optimizeConfigSummary" class="optimize-config-summary">{{ optimizeConfigSummary }}</div>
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
          <template v-else>
            <ElButton type="primary" @click="directDispatchOptimize">直接下发</ElButton>
            <ElButton type="primary" plain @click="ticketDispatchOptimize">工单下发</ElButton>
          </template>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="optimizeOriginalConfigVisible" width="760px">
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
          <span class="archive-edit-label">业务员系统</span>
          <ElInput v-model="archiveBatchForm.business" placeholder="留空不更新" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">用途</span>
          <ElInput v-model="archiveBatchForm.purpose" placeholder="留空不更新" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">申请人</span>
          <ElInput v-model="archiveBatchForm.applicant" placeholder="留空不更新" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">负责人</span>
          <ElInput v-model="archiveBatchForm.owner" placeholder="留空不更新" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">工单号</span>
          <ElInput v-model="archiveBatchForm.ticket" placeholder="留空不更新" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">执行人/日期</span>
          <ElInput v-model="archiveBatchForm.executorDate" placeholder="留空不更新" clearable />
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
          <span class="archive-edit-label">业务员系统</span>
          <ElInput v-model="archiveForm.business" placeholder="请输入" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">用途</span>
          <ElInput v-model="archiveForm.purpose" placeholder="请输入" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">申请人</span>
          <ElInput v-model="archiveForm.applicant" placeholder="请输入" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">负责人</span>
          <ElInput v-model="archiveForm.owner" placeholder="请输入" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">工单号</span>
          <ElInput v-model="archiveForm.ticket" placeholder="请输入" clearable />
        </div>
        <div class="archive-edit-row">
          <span class="archive-edit-label">执行人/日期</span>
          <ElInput v-model="archiveForm.executorDate" placeholder="请输入" clearable />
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
          <span class="archive-edit-label">专线</span>
          <div class="archive-edit-lines-wrap">
            <ElInput :model-value="(archiveEditRow?.lines || []).join('，')" readonly placeholder="-" />
            <ElTooltip content="专线自动关联仅作回显，暂不支持手动编辑，若未开通专线业务可忽略该配置" placement="top">
              <ElIcon class="archive-lines-tip"><InfoFilled /></ElIcon>
            </ElTooltip>
          </div>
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
    <ElDialog v-model="hitAnalysisVisible" title="命中分析" width="720px" destroy-on-close>
      <div v-if="hitAnalysisRowData" class="hit-analysis-dialog-body">
        <p class="hit-analysis-dialog-placeholder">
          命中分析内容待补充<br />
          策略：{{ hitAnalysisRowData.name }}（{{ hitAnalysisRowData.id }}）
        </p>
      </div>
      <template #footer>
        <ElButton @click="hitAnalysisVisible = false">关闭</ElButton>
      </template>
    </ElDialog>

    <!-- 收敛弹窗 -->
    <ElDialog v-model="convergeVisible" title="策略收敛" width="720px" destroy-on-close>
      <div v-if="convergeRowData" class="hit-analysis-dialog-body">
        <p class="hit-analysis-dialog-placeholder">
          策略收敛内容待补充<br />
          策略：{{ convergeRowData.name }}（{{ convergeRowData.id }}）
        </p>
      </div>
      <template #footer>
        <ElButton @click="convergeVisible = false">关闭</ElButton>
      </template>
    </ElDialog>

  </PageContent>
</template>

<style scoped>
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
  border-right: 1px solid #e2e8f0;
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
  box-shadow: 0 0 0 1px #e2e8f0 inset;
  border: none;
  background-color: #fff;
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
  background: #fff;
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
  background: #fff;
  box-sizing: border-box;
  border-radius: 8px;
  box-shadow: 0 0 0 1px #e2e8f0 inset;
  transition: box-shadow 0.2s;
}
.search-row.search-row--engine .search-input--engine.search-input--segmented:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}
.search-input--segmented > .search-mode-tabs-wrap--in-input {
  flex-shrink: 0;
  align-self: center;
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
  background: #fff;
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
  background: var(--el-color-danger, #f56c6c);
}
.hit-slider-segment--mid {
  background: var(--el-color-warning, #e6a23c);
}
.hit-slider-segment--high {
  background: var(--el-color-success, #67c23a);
}
.hit-slider-wrap .el-slider {
  position: relative;
  z-index: 1;
}
.hit-slider-wrap .el-slider__runway {
  background: transparent !important;
  margin: 0;
}
.hit-slider-wrap .el-slider__bar {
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
  color: var(--el-color-danger, #f56c6c);
  font-weight: 500;
}
.hit-slider-label--mid {
  color: var(--el-color-warning, #e6a23c);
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
.status-priority-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
.status-priority-cell .priority-val {
  color: var(--el-text-color-secondary);
}
:deep(.el-table .col-no-wrap .cell),
:deep(.el-table th.el-table__cell) {
  white-space: nowrap;
}
.hit-analysis-table :deep(.el-table__cell) {
  padding-left: 10px !important;
  padding-right: 10px !important;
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
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
  border-color: var(--el-color-primary-light-5);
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
.column-setting-footer {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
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
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.hit-info-line--sub {
  color: var(--el-text-color-secondary);
  margin-top: 2px;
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

.policy-info-cell {
  max-height: none;
}

.policy-address-cell {
  max-height: none;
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
  color: var(--el-text-color-secondary);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  width: 20px;
  height: 20px;
}
.archive-edit-icon:hover {
  color: var(--el-color-primary);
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
/* 状态/优先级列：单行紧凑展示 */
.status-priority-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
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
</style>
<style>
/* 统计区域标签 hover 提示：每类定义单独一行显示 */
.tag-stats-tooltip-popper {
  white-space: pre-line;
}
</style>
