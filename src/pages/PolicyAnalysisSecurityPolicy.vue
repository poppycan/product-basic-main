<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, reactive, ref, watch, type Ref } from 'vue';
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElIcon,
  ElInput,
  ElOption,
  ElPagination,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElMessage,
  ElMessageBox,
  ElPopover,
  ElCheckbox,
  ElCheckboxGroup,
  ElUpload,
} from 'element-plus';
import {
  Search,
  Star,
  ArrowDown,
  Close,
  Plus,
  InfoFilled,
  Edit,
  View,
  Operation,
  Download,
  Tickets,
  Delete,
  CopyDocument,
  Clock,
  CircleClose,
  Monitor,
  Folder,
  Link,
  Grid,
  CircleCheckFilled,
  CircleCloseFilled,
} from '@element-plus/icons-vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import PageContent from '@/components/PageContent.vue';
import SecurityPolicyDeviceTree from '@/components/SecurityPolicyDeviceTree.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PolicyDetailDialog from '@/components/PolicyDetailDialog.vue';
import ColumnSettingCombinedTable from '@/components/ColumnSettingCombinedTable.vue';
import TableSortSettingPopover from '@/components/TableSortSettingPopover.vue';
import PolicyConvergeInfo from '@/components/PolicyConvergeInfo.vue';
import PolicyConvergeCommand from '@/components/PolicyConvergeCommand.vue';
import { usePolicyConverge } from '@/composables/usePolicyConverge';
import { useTableColumnSettings } from '@/composables/useTableColumnSettings';
import { useTableSortSettings } from '@/composables/useTableSortSettings';
import { useKeywordSuggest, highlightMatch } from '@/composables/useKeywordSuggest';
import { exportPolicyExcel } from '@/utils/policy-export';
import { useRoute, useRouter } from 'vue-router';
import { useNewChangeOpenManageStore, type ChangeActionSmall, type ObjectMember } from '@/stores/newChangeOpenManage';
import type { ColumnDef, ColumnFieldDef } from '@/types/table-column-setting';
import {
  mockTagStats,
  mockBusinessTagList,
  mockPolicies,
  searchPolicies,
  tokenizeQuery,
  extraFiltersHasAny,
  SECURITY_POLICY_SCORE_LEVEL_META,
  SECURITY_POLICY_SCORE_TYPE_META,
} from '@/api/mock/security-policy';
import type { BusinessTagItem, SuggestMatch } from '@/api/mock/security-policy';
import { addWhitelistRecord, getWhitelistedTypesForPolicy } from '@/stores/optimizeWhitelist';
import IpIdentityIcon from '@/components/IpIdentityIcon.vue';
import type {
  NatRule,
  PolicyRow,
  SearchParams,
  TagFilterItem,
  CommonSearchItem,
  NormalCompareOp,
  SecurityPolicyScoreLevelKey,
  SecurityPolicyScoreTypeKey,
  SecurityPolicyScoreReportItem,
  SecurityPolicyExtraFilters,
  AdvancedExprNode,
} from '@/types/security-policy';

const STORAGE_KEY = 'securityPolicy.commonSearches';
const MAX_COMMON = 5;
const scoreSettingsVersion = inject<Ref<number>>('securityPolicyScoreSettingsVersion', ref(0));

// ---------- 左侧设备树（组件：SecurityPolicyDeviceTree） ----------
const route = useRoute();
const selectedDeviceIds = ref<string[]>(
  typeof route.query.deviceId === 'string' && route.query.deviceId ? [route.query.deviceId] : [],
);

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

const SCORE_LEVEL_SEARCH_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '高风险', label: '高风险' },
  { value: '中风险', label: '中风险' },
  { value: '低风险', label: '低风险' },
  { value: '无风险', label: '无风险' },
];

/** 普通检索：任意文本模糊匹配 */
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

const HIDDEN_SCORE_TYPE_KEYS = new Set<SecurityPolicyScoreTypeKey>(['lowHit', 'noHit']);

/** 不含 any 为默认；全包含/部分匹配时才允许选「含 any」 */
const anyMode = ref<SearchParams['anyMode']>('');
const matchMode = ref<SearchParams['matchMode']>('partial');

watch(matchMode, (m) => {
  if (m === 'equal' || m === 'exclude') {
    anyMode.value = 'exclude';
  }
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
  Object.entries(SECURITY_POLICY_SCORE_TYPE_META)
    .filter(([key]) => !HIDDEN_SCORE_TYPE_KEYS.has(key as SecurityPolicyScoreTypeKey))
    .map(([, m]) => ({ value: m.label, label: m.label }))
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

/** 高级检索可匹配字段（列表全字段，含类型信息） */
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
    deviceIds: selectedDeviceIds.value,
    tagFilters: tagFilters.value,
    searchMode: searchMode.value,
  };
  if (searchMode.value === 'advanced') {
    const q = appliedAdvancedQueryRef.value ?? advancedExpressionText.value;
    return {
      ...base,
      queryText: q?.trim() || undefined,
      advancedExprJson: appliedAdvancedQueryRef.value ? undefined : advancedExprJson.value,
      filterSelections: { ...filterSelections.value },
    };
  }
  return {
    ...base,
    normalQueryText: buildNormalQueryFingerprint() || undefined,
    extraFilters: extraFiltersHasAny(appliedExtraFilters.value)
      ? { ...appliedExtraFilters.value }
      : undefined,
    filterSelections: { ...filterSelections.value },
  };
});

function getSearchInputFromParams(p: Partial<SearchParams>): string {
  if (p?.searchMode === 'advanced' && p?.queryText) return p.queryText;
  if (p?.normalQueryText) return p.normalQueryText;
  const arr = [p?.policyNameOrId, p?.action, p?.srcIp, p?.dstIp, p?.port].filter(Boolean);
  return arr.join(' ');
}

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
  normalSearchText.value = '';
  suggestReset();
  normalCompareOp.value = '=';
  anyMode.value = '';
  matchMode.value = 'partial';
  appliedExtraFilters.value = emptyExtraFilters();
  tagFilters.value = [];
  appliedAdvancedQueryRef.value = null;
  resetAdvancedBuilder();
  clearAllFilterSelections();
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
const clearAllCommon = async () => {
  try {
    await ElMessageBox.confirm('清空后将删除全部收藏条件，且不可恢复。确定清空吗？', '清空收藏', {
      confirmButtonText: '确定清空',
      cancelButtonText: '取消',
      type: 'warning',
    });
  } catch {
    return;
  }
  commonSearches.value = [];
  localStorage.removeItem(STORAGE_KEY);
  ElMessage.success('已清空全部收藏');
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
    normalSearchText.value = p.normalQueryText ?? getSearchInputFromParams(p ?? {}) ?? '';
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
  // 恢复筛选区域选项
  if (p?.filterSelections) {
    filterSelections.value = {
      matchMode: [...(p.filterSelections.matchMode ?? [])],
      anyMode: [...(p.filterSelections.anyMode ?? [])],
      ipCompare: [...(p.filterSelections.ipCompare ?? [])],
      searchField: [...(p.filterSelections.searchField ?? [])],
      scoreLevel: [...(p.filterSelections.scoreLevel ?? [])],
    };
    syncFilterToSearchParams();
  } else {
    // 清空筛选
    for (const key of Object.keys(filterSelections.value)) {
      filterSelections.value[key] = [];
    }
    syncFilterToSearchParams();
  }
  doSearch({ skipEmptyCheck: true });
};

// ---------- 筛选类别定义 ----------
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

/** 确定：提交草稿到正式状态，关闭浮窗，立即触发搜索 */
function confirmFilterPopover(_categoryKey: string) {
  filterSelections.value = {
    matchMode: [...(draftFilterSelections.value.matchMode ?? [])],
    anyMode: [...(draftFilterSelections.value.anyMode ?? [])],
    ipCompare: [...(draftFilterSelections.value.ipCompare ?? [])],
    searchField: [...(draftFilterSelections.value.searchField ?? [])],
    scoreLevel: [...(draftFilterSelections.value.scoreLevel ?? [])],
  };
  syncFilterToSearchParams();
  doSearch({ skipEmptyCheck: true });
  closeActivePopover();
}
function confirmStatPopover() {
  tagFilters.value = draftTagFilters.value.map((f) => ({ ...f }));
  doSearch({ skipEmptyCheck: true });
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
  anyMode.value = am.length === 1 ? (am[0] as SearchParams['anyMode']) : '';
  const ic = filterSelections.value.ipCompare ?? [];
  normalCompareOp.value = ic.length === 1 ? (ic[0] as NormalCompareOp) : '=';
}

function clearAllFilterSelections() {
  for (const key of Object.keys(filterSelections.value)) {
    filterSelections.value[key] = [];
  }
  syncFilterToSearchParams();
  doSearch({ skipEmptyCheck: true });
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

// ---------- 标签统计（可折叠） ----------
const tagStats = ref(mockTagStats);
const statTabs = [
  { key: 'quality' as const, label: '策略质量' },
  { key: 'lifecycle' as const, label: '状态/属性' },
  { key: 'risk' as const, label: '风险与合规' },
  { key: 'business' as const, label: '业务标签' },
  { key: 'policyGroup' as const, label: '策略组' },
  { key: 'vsys' as const, label: '虚系统' },
];
// 标签过滤 - 大类开关（未勾选则整类不展示，子项勾选无效）；子项在勾选大类后生效
const tagSettingVisible = ref(false);
const lifecycleCategoryEnabled = ref(true);
const qualityCategoryEnabled = ref(true);
const riskCategoryEnabled = ref(true);
const businessCategoryEnabled = ref(true);
const lifecycleVisibleKeys = ref<string[]>(Object.keys(mockTagStats.lifecycle));
const qualityVisibleKeys = ref<string[]>(['redundantEffective', 'redundantIneffective', 'conflict', 'hidden', 'duplicate', 'emptyZone', 'emptyObject', 'mergeable', 'noRoute'].filter((k) => k in mockTagStats.quality));
const riskVisibleKeys = ref<string[]>(Object.keys(mockTagStats.risk ?? {}));
const businessVisibleKeys = ref<string[]>(Object.keys(mockTagStats.business).slice(0, 10));

const LIFECYCLE_LABELS: Record<string, string> = {
  disabled: '已停用',
  expired: '已过期',
  expire5d: '5天内到期',
  expire30d: '30天内到期',
  archiveMissing: '档案缺失',
  snatPolicy: 'SNAT策略',
  dnatPolicy: 'DNAT策略',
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
  srcAny: '源any',
  dstAny: '目的any',
  svcAny: '服务any',
  broadPolicy: '宽泛策略',
  logDisabled: '日志未启用',
  remarkEmpty: '备注为空',
};
const OPTIMIZE_LABELS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(RISK_LABELS).map(([k, v]) => [k, v])),
  srcAny: '含any',
  dstAny: '含any',
  svcAny: '含any',
  redundantEffective: '冗余有效',
  redundantIneffective: '冗余无效',
  conflict: '冲突',
  hidden: '隐藏拒绝',
  duplicate: '重复',
  emptyZone: '空区域',
  emptyObject: '空对象',
  mergeable: '可合并',
  noRoute: '无路由',
  broadPolicy: '宽泛',
  containsAny: '含any',
  expired: '过期',
  highRiskPort: '高危端口',
  matrixViolation: '矩阵访问违规',
  disabled: '停用',
  logDisabled: '日志未启用',
  remarkEmpty: '备注为空',
  lowScore: '评分高风险',
  invalid: '无效',
  zombie: '僵尸',
};

const LIFECYCLE_TOOLTIP =
  '已过期：引用时间对象已过有效期\n已停用：策略状态为已停用\n5天内到期：还有5天即将过期的策略\n30天内到期：还有30天即将过期的策略\n档案缺失：档案信息为空的策略\nSNAT策略：做了源地址转换的策略\nDNAT策略：做了目的地址转换或目的端口转换的策略';
const QUALITY_TOOLTIP =
  '冗余有效：有效策略A的源、目的区域相同且源、目的IP、服务完全包含有效策略B且动作相同，若A优先级＜B优先级，A被标记成B的冗余有效策略\n冗余无效：有效策略A的源、目的区域相同且源、目的IP、服务完全包含有效策略B且动作相同，若A优先级＞B优先级，B被标记成A策略的冗余无效策略\n隐藏拒绝：区域相同、被优先级高的大范围允许策略隐藏的小范围拒绝策略\n冲突策略：区域相同、源IP、目的IP、服务、区域相同，动作不同的策略\n重复：源域、目的域、源IP、目的IP、服务、动作完全相同的策略\n空对象：策略引用的地址/服务/时间组内容为空\n空区域：源区域或目的区域为空的策略\n可合并：源、目的区域相等且源IP、目的IP、服务只有一项不同\n无路由：策略目的IP不在设备接口路由表的目标网络范围内';
const RISK_TOOLTIP = '矩阵访问违规：不符合合规矩阵访问规则的策略\n高危端口：含高危端口的策略\n源any：策略源IP包含any\n目的any：策略目的IP包含any\n服务any：策略服务包含any\n宽泛：IP数量或端口数量超过合理阈值的策略\n日志未启用：未启用日志的策略\n备注为空：无备注信息的策略';
const BUSINESS_TOOLTIP =
  '办公网：办公网出口相关策略\n财务系统：财务系统相关策略\n内网管理：内网管理相关策略\n用户可自定义添加业务标签';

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

const visibleLifecycleEntries = computed(() =>
  Object.entries(tagStats.value.lifecycle)
    .filter(([k]) => lifecycleVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: LIFECYCLE_LABELS[k] ?? k, count: v }))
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

const riskFlatEntries = computed(() => visibleRiskEntries.value);
const visibleBusinessEntries = computed(() =>
  Object.entries(tagStats.value.business)
    .filter(([k]) => businessVisibleKeys.value.includes(k))
    .map(([k, v]) => ({ key: k, label: k, count: v }))
);
const addBusinessVisible = ref(false);
const addBusinessName = ref('');
const editBusinessVisible = ref(false);
const editBusinessName = ref('');
const editBusinessOriginal = ref('');

function saveAddBusiness() {
  const name = addBusinessName.value.trim();
  if (!name) return;
  if (!(name in tagStats.value.business)) tagStats.value.business[name] = 0;
  if (!businessVisibleKeys.value.includes(name) && businessVisibleKeys.value.length < 10) {
    businessVisibleKeys.value = [...businessVisibleKeys.value, name];
  }
  addBusinessVisible.value = false;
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

// ---------- 列表与分页 ----------
const loading = ref(false);
const tableData = ref<PolicyRow[]>([]);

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

const tableDataForPagination = computed(() =>
  tableData.value.filter((r) => r.id)
);

const displayTotal = computed(() => tableDataForPagination.value.length);

watch(displayTotal, (t) => {
  const maxP = Math.max(1, Math.ceil(t / pageSize.value) || 1);
  if (currentPage.value > maxP) currentPage.value = maxP;
});

/** 安全策略排序字段：数值/时间类字段平铺展示 */
const SECURITY_POLICY_SORT_FIELDS = [
  { key: 'score', label: '策略评分', type: 'number' as const },
  { key: 'priority', label: '优先级', type: 'number' as const },
  { key: 'hitCount', label: '命中次数', type: 'number' as const },
  { key: 'hitLastTime', label: '最后发现时间', type: 'time' as const },
];

const securityPolicySortSettings = reactive(
  useTableSortSettings({
    storageKey: 'securityPolicy.sortSettings',
    columnDefs: () => columnApi.columnDefs,
    extraSortFields: SECURITY_POLICY_SORT_FIELDS,
  }),
);

const paginatedTableData = computed(() => {
  const sorted = securityPolicySortSettings.sortData(tableDataForPagination.value);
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

// 操作列：详情

// 策略明细弹窗
const rowDetailVisible = ref(false);
const rowDetailData = ref<PolicyRow | null>(null);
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
function gotoWorkOrder() {
  window.location.href = '/work-order';
}
function gotoWorkOrderDirect() {
  window.location.href = '/work-order/direct';
}
function gotoDeviceManagement(deviceName: string) {
  window.location.href = `/device-management?keyword=${encodeURIComponent(deviceName)}`;
}

// 策略明细-源数据（配置文件格式，多行）


// 批量操作
const selectedRows = ref<PolicyRow[]>([]);
function onSelectionChange(rows: PolicyRow[]) {
  selectedRows.value = rows;
}
const batchCommandVisible = ref(false);

// ---------- 列设置 ----------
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

/** 应用/域名：每行一个条目（app 或 domain） */
function appDomainActiveType(row: PolicyRow): 'app' | 'domain' | null {
  const hasApps = (row.appNames?.length ?? 0) > 0;
  const hasDomains = (row.domainNames?.length ?? 0) > 0;
  if (hasApps && !hasDomains) return 'app';
  if (hasDomains && !hasApps) return 'domain';
  return null; // 两者都有或都没有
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
const scoreReportDisplayItems = computed(() =>
  scoreReportItems.value.filter((item) => !HIDDEN_SCORE_TYPE_KEYS.has(item.typeKey))
);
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
  const body = scoreReportDisplayItems.value.length
    ? scoreReportDisplayItems.value.map((item, index) => [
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
  { key: 'src', label: '源', visible: true, fixed: false, order: 1, fields: cloneFieldsForKey('src') },
  { key: 'dst', label: '目的', visible: true, fixed: false, order: 2, fields: cloneFieldsForKey('dst') },
  { key: 'service', label: '服务', visible: true, fixed: false, order: 3 },
  { key: 'action', label: '动作/时间', visible: true, fixed: false, order: 4 },
  { key: 'runStatus', label: '状态', visible: true, fixed: false, order: 5, fields: cloneFieldsForKey('runStatus') },
  { key: 'enableLog', label: '启用日志', visible: true, fixed: false, order: 6 },
  { key: 'optimizeType', label: '优化类型', visible: true, fixed: false, order: 7 },
  { key: 'archive', label: '档案', visible: true, fixed: false, order: 8, fields: cloneFieldsForKey('archive') },
];

// 列设置 - 使用列设置组合表组件统一管理
const columnApi = reactive(useTableColumnSettings(defaultColumnDefs, {
  templatesKey: 'securityPolicy.columnTemplates',
  defaultOverrideKey: 'securityPolicy.columnDefaultOverride',
}));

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
const LIFECYCLE_TO_OPTIMIZE_LABEL: Record<string, string> = {
  disabled: '停用',
  expired: '过期',
};

function optimizeTagsDisplay(row: PolicyRow): string[] {
  // 优化类型列只展示：策略质量全部标签、已过期/已停用、风险合规全部标签
  // SNAT/DNAT/expire5d/expire30d/archiveMissing 不在优化类型列展示
  const lifecycle = (row.lifecycleFlags || [])
    .filter((k) => k === 'disabled' || k === 'expired')
    .map((k) => LIFECYCLE_TO_OPTIMIZE_LABEL[k] ?? LIFECYCLE_LABELS[k] ?? k);
  // 风险合规：将 srcAny/dstAny/svcAny 合并为"含any"（只出现一次），其余正常映射
  const ANY_KEYS = new Set(['srcAny', 'dstAny', 'svcAny']);
  const hasAny = (row.riskFlags ?? []).some((k) => ANY_KEYS.has(k));
  const risk = (row.riskFlags || [])
    .filter((k) => !HIDDEN_SCORE_TYPE_KEYS.has(k as SecurityPolicyScoreTypeKey) && !ANY_KEYS.has(k))
    .map((k) => OPTIMIZE_LABELS[k] ?? RISK_LABELS[k] ?? k);
  if (hasAny) risk.push('含any');
  const quality = (row.qualityFlags || [])
    .filter((k) => !HIDDEN_SCORE_TYPE_KEYS.has(k as SecurityPolicyScoreTypeKey))
    .map((k) => OPTIMIZE_LABELS[k] ?? QUALITY_LABELS[k] ?? k);
  // 排除已加白的优化类型
  const whitelisted = getWhitelistedTypesForPolicy(row.id);
  return [...lifecycle, ...risk, ...quality].filter((t) => !whitelisted.has(t));
}

/** 列表导出：全部/选中/当前页（单字段列 + 源/目的/SNAT/DNAT 画像富化列） */
async function handleExportPolicies(scope: 'all' | 'selected' | 'current') {
  const rows =
    scope === 'all' ? tableData.value : scope === 'selected' ? selectedRows.value : paginatedTableData.value;
  if (!rows.length) {
    ElMessage.warning('没有可导出的数据');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const ok = await exportPolicyExcel(rows, `安全策略列表导出_${stamp}`, {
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
/** 加白时批量选择的优化类型 */
const optimizeWhitelistBatchTypes = ref<string[]>([]);
function toggleWhitelistType(typ: string) {
  const idx = optimizeWhitelistBatchTypes.value.indexOf(typ);
  if (idx >= 0) {
    optimizeWhitelistBatchTypes.value.splice(idx, 1);
  } else {
    optimizeWhitelistBatchTypes.value.push(typ);
  }
}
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
  可合并: { actions: ['合并', '加白', '删除'], suggestion: '合并同类规则减少维护成本。' },
  重复: { actions: ['加白', '删除'], suggestion: '保留优先级最高的策略，其余清理。' },
  冗余有效: { actions: ['加白', '删除'], suggestion: '若为预期业务配置可加白保留，否则建议拆分大范围策略。' },
  冗余无效: { actions: ['加白', '删除'], suggestion: '被优先级高的大范围策略覆盖，建议删除冗余无效策略。' },
  隐藏拒绝: {
    actions: ['移动', '加白', '删除'],
    suggestion: '被优先级高的大范围允许策略隐藏，建议调整顺序将拒绝策略移到允许策略之前。',
  },
  冲突: {
    actions: ['加白', '删除'],
    suggestion: '明确业务意图清理不符合业务的策略。',
  },
  空对象: { actions: ['加白', '删除'], suggestion: '补齐对象成员或清理无效策略。' },
  空区域: { actions: ['加白', '删除'], suggestion: '补齐区域或清理无效策略。' },
  无路由: { actions: ['加白', '删除'], suggestion: '目的地址无有效路由，建议补齐路由或删除策略。' },
  宽泛: { actions: ['收敛', '加白', '删除'], suggestion: '缩小源/目的/服务范围。' },
  含any: { actions: ['收敛', '加白', '删除'], suggestion: '收敛为最小必要范围。' },
  过期: { actions: ['删除', '加白'], suggestion: '无持续需求建议删除。' },
  高危端口: { actions: ['加白', '删除'], suggestion: '评估后替代或加固后保留。' },
  矩阵访问违规: { actions: ['加白', '删除'], suggestion: '按访问矩阵整改或下线。' },
  停用: { actions: ['启用', '加白', '删除'], suggestion: '恢复业务可启用；无业务可删除。' },
  已停用: { actions: ['启用', '加白', '删除'], suggestion: '恢复业务可启用；无业务可删除。' },
  日志未启用: { actions: ['启用日志', '加白', '删除'], suggestion: '建议启用日志便于审计。' },
  备注为空: { actions: ['备注', '加白', '删除'], suggestion: '补充备注满足审计追溯。' },
  已过期: { actions: ['删除', '加白'], suggestion: '无持续需求建议删除。' },
};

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
  return OPTIMIZE_ACTION_MATRIX[typ]?.suggestion ?? '建议后续结合业务上下文补充。';
});

function rowOptimizeLabels(row: PolicyRow): string[] {
  return optimizeTagsDisplay(row);
}

const OPTIMIZE_TYPES_WITH_COMPARE = new Set([
  '可合并',
  '重复',
  '冗余有效',
  '冗余无效',
  '隐藏拒绝',
  '冲突',
]);

const OPTIMIZE_TYPES_WITHOUT_COMPARE = new Set([
  '空对象',
  '空区域',
  '无路由',
  '宽泛',
  '含any',
  '过期',
  '高危端口',
  '矩阵访问违规',
  '停用',
  '日志未启用',
  '备注为空',
]);

const optimizeTypeSupportsCompare = computed(() => {
  const typ = optimizeSelectedType.value;
  if (!typ) return false;
  if (OPTIMIZE_TYPES_WITH_COMPARE.has(typ)) return true;
  if (OPTIMIZE_TYPES_WITHOUT_COMPARE.has(typ)) return false;
  return false;
});

/** 互补优化类型映射：有对比策略但标签不同，需要关联查找 */
const COMPLEMENTARY_OPTIMIZE_TYPES: Record<string, string[]> = {
  '冗余有效': ['冗余无效'],
  '冗余无效': ['冗余有效'],
};

const optimizeRelatedRows = computed(() => {
  const base = optimizeDialogRow.value;
  const typ = optimizeSelectedType.value;
  if (!base || !typ) return [] as PolicyRow[];
  if (!optimizeTypeSupportsCompare.value) return [] as PolicyRow[];
  const source = tableData.value.filter((x) => x.id && x.id !== base.id);
  // 收集需要匹配的类型标签：当前类型 + 互补类型
  const matchTypes = [typ, ...(COMPLEMENTARY_OPTIMIZE_TYPES[typ] ?? [])];
  return source
    .filter((x) => matchTypes.some((t) => rowOptimizeLabels(x).includes(t)))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 5);
});

/** 当前选中的相关策略索引（默认选中第一条） */
const optimizeSelectedPeerIdx = ref(0);
/** 当前选中的相关策略行 */
const optimizeSelectedPeerRow = computed((): PolicyRow | null => {
  const peers = optimizeRelatedRows.value;
  if (peers.length === 0) return null;
  const idx = Math.min(optimizeSelectedPeerIdx.value, peers.length - 1);
  return peers[idx] ?? null;
});

watch(optimizeRelatedRows, () => {
  // 相关策略列表变化时，重置选中索引
  optimizeSelectedPeerIdx.value = 0;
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
  optimizeWhitelistBatchTypes.value = [];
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

watch(optimizeSelectedAction, (act) => {
  resetOptimizeLowerPanel();
  // 切换为加白时，默认选中当前选中的优化类型
  if (act === '加白') {
    optimizeWhitelistBatchTypes.value = optimizeSelectedType.value
      ? [optimizeSelectedType.value]
      : [];
  } else {
    optimizeWhitelistBatchTypes.value = [];
  }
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
  if (optimizeWhitelistBatchTypes.value.length === 0) {
    ElMessage.warning('请至少选择一个优化类型');
    return;
  }
  const row = optimizeDialogRow.value;
  if (row) {
    addWhitelistRecord(row, val, optimizeWhitelistBatchTypes.value);
  }
  optimizeWhitelistSaved.value = true;
  optimizeGeneratedCommand.value = buildOptimizeCommand('加白');
  const typesStr = optimizeWhitelistBatchTypes.value.join('、');
  optimizeConfigSummary.value = `已加白类型：${typesStr}，备注：${val}（已锁定不可编辑）`;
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

const newChangeStore = useNewChangeOpenManageStore();
const router = useRouter();

/** 优化处理动作 → 工单动作小类（来源=策略优化，小类由来源锁定） */
const OPTIMIZE_ACTION_SMALLS: Record<string, ChangeActionSmall> = {
  删除: '策略删除',
  合并: '合并',
  移动: '移动',
  收敛: '收敛',
  启用: '启用',
  启用日志: '启用日志',
  备注: '备注',
};

/** 构建策略对象成员列表（地址对象显示 IP，服务对象显示 协议_端口） */
function buildObjectMembers(row: PolicyRow | null): ObjectMember[] {
  if (!row) return [];
  const list: ObjectMember[] = [];
  const names = new Set<string>();
  const pushMap = (map: Record<string, string[]> | undefined) => {
    for (const [name, members] of Object.entries(map ?? {})) {
      if (names.has(name)) continue;
      names.add(name);
      list.push({ name, member: members.join('、') });
    }
  };
  pushMap(row.srcIpObjectIps);
  pushMap(row.dstIpObjectIps);
  pushMap(row.serviceObjectDetails);
  // 兜底：对象名候选无成员明细时，按名称占位
  for (const name of getObjectNameCandidates(row)) {
    if (!names.has(name)) {
      names.add(name);
      list.push({ name, member: '—' });
    }
  }
  return list;
}

function ticketDispatchOptimize() {
  if (!ensureCommandReady()) return;
  const row = optimizeDialogRow.value;
  if (!row) {
    ElMessage.warning('缺少策略信息');
    return;
  }
  const action = optimizeSelectedAction.value;
  const actionBig = action === '删除' ? '删除' : '编辑';
  const actionSmall = OPTIMIZE_ACTION_SMALLS[action] ?? '内容编辑';
  const batchId = action === '删除' && optimizeDeleteRefs.value ? `BATCH-${Date.now()}` : undefined;
  const device = {
    id: `ext-${row.id}`,
    source: '路径计算' as const,
    deviceName: row.deviceName || '—',
    deviceIp: row.deviceIp || '',
    kind: 'firewall' as const,
    needOpen: true,
    policyName: row.name,
    policyId: row.id,
    srcIp: (row.srcIp ?? []).join(','),
    srcObject: row.srcZone,
    dstIp: (row.dstIp ?? []).join(','),
    dstObject: row.dstZone,
    service: (row.service ?? []).join(','),
    serviceObject: '',
    action: row.action === 'deny' ? ('拒绝' as const) : ('允许' as const),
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
  };
  const r1 = newChangeStore.createSourceWorkOrder({
    inputText: `策略优化-${row.name}`,
    source: '策略优化',
    actionBig,
    actionSmall,
    objectType: '策略',
    objectName: row.name,
    remark: action === '备注' ? optimizeRemarkInput.value.trim() : row.remark || '',
    session: {
      sourceIp: row.srcIp?.[0] ?? '',
      destIp: row.dstIp?.[0] ?? '',
      port: row.service?.[0] ?? '',
      protocol: 'TCP',
    },
    targetDevices: [device],
    batchId,
  });
  if (!r1.ok) {
    ElMessage.warning(r1.reason);
    return;
  }
  // 删除引用对象：引用校验通过后，合并生成一条策略对象删除工单
  let r2ok = false;
  if (action === '删除' && optimizeDeleteRefs.value && !optimizeDeleteRefsLocked.value) {
    const members = buildObjectMembers(row);
    if (members.length > 0) {
      const r2 = newChangeStore.createSourceWorkOrder({
        inputText: `删除引用对象-${row.name}`,
        source: '策略优化',
        actionBig: '删除',
        actionSmall: '删除策略对象',
        objectType: '策略对象',
        objectName: members.map(m => m.name).join('、'),
        remark: `随策略「${row.name}」删除引用对象`,
        objectMembers: members,
        batchId,
      });
      r2ok = r2.ok;
    }
  }
  optimizeVisible.value = false;
  ElMessage.success(r2ok ? '已生成策略优化工单与删除引用对象工单，进入审批流程' : '已生成策略优化工单，进入审批流程');
  void router.push('/new-change/open-approval');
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

function openArchiveEditBatch() {
  const sel = selectedRows.value.length ? [...selectedRows.value] : [];
  archiveBatchPolicies.value = sel;
  archiveBatchPolicyIds.value = sel.map((r) => r.id);
  archiveBatchTagList.value = [...mockBusinessTagList];
  archiveBatchForm.value = {
    businessTags: [],
    business: '',
    purpose: '',
    applicant: '',
    owner: '',
    ticket: '',
    executorDate: '',
  };
  archiveBatchWorkOrderInfo.value = '';
  archiveBatchSelectedTagIds.value = [];
  archiveBatchPolicyPopoverVisible.value = false;
  archiveBatchTagPopoverVisible.value = false;
  archiveEditBatchVisible.value = true;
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

function openClosePolicyDialog() {
  closePolicyVisible.value = true;
}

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
        <SecurityPolicyDeviceTree v-model:selected-ids="selectedDeviceIds" :visible-types="['firewall', 'other']" />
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
                        当前为普通检索，支持任意关键字模糊匹配。<br />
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
            <!-- 筛选条件已移至下方筛选区域 -->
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
            <ElTooltip content="清空收藏" placement="top">
              <ElIcon class="common-clear" @click="clearAllCommon"><Delete /></ElIcon>
            </ElTooltip>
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
                      <!-- 业务标签 -->
                      <template v-if="tab.key === 'business'">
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
                        <template v-if="tab.key === 'risk'">
                          <!-- 风险与合规：源any/目的any/服务any与其他项平铺 -->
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
                            v-for="it in (tab.key === 'lifecycle' ? visibleLifecycleEntries : visibleQualityEntries)"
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
                显示「状态/属性」大类
              </ElCheckbox>
              <ElCheckboxGroup v-model="lifecycleVisibleKeys" :disabled="!lifecycleCategoryEnabled">
                <ElCheckbox v-for="k in Object.keys(tagStats.lifecycle)" :key="'sl-' + k" :label="k">
                  {{ LIFECYCLE_LABELS[k] ?? k }}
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

        <!-- 业务标签添加/编辑 -->
        <ElDialog v-model="addBusinessVisible" title="添加业务标签" width="400px">
          <ElInput v-model="addBusinessName" placeholder="标签名" />
          <template #footer>
            <ElButton @click="addBusinessVisible = false">取消</ElButton>
            <ElButton type="primary" @click="saveAddBusiness">保存</ElButton>
          </template>
        </ElDialog>
        <ElDialog v-model="editBusinessVisible" title="编辑业务标签" width="400px">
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
              <ElDropdown trigger="click">
                <ElButton type="primary" size="small"><ElIcon><Tickets /></ElIcon></ElButton>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem @click="batchCommandVisible = true">全部</ElDropdownItem>
                    <ElDropdownItem @click="batchCommandVisible = true">选中</ElDropdownItem>
                    <ElDropdownItem @click="batchCommandVisible = true">当前页</ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
              </ElTooltip>
              <ElTooltip content="编辑档案" placement="top">
                <ElButton type="primary" size="small" @click="openArchiveEditBatch"><ElIcon><Edit /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="回收" placement="top">
              <ElDropdown trigger="click">
                <ElButton type="danger" size="small"><ElIcon><Delete /></ElIcon></ElButton>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem @click="gotoWorkOrder">工单回收</ElDropdownItem>
                    <ElDropdownItem @click="gotoWorkOrderDirect">直接回收</ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
              </ElTooltip>
              <ElTooltip content="对比分析" placement="top">
                <ElButton type="primary" size="small" :disabled="selectedRows.length !== 2" @click="openConfigCompare"><ElIcon><CopyDocument /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="关闭策略" placement="top">
                <ElButton type="danger" size="small" :disabled="selectedRows.length === 0" @click="openClosePolicyDialog"><ElIcon><CircleClose /></ElIcon></ElButton>
              </ElTooltip>
              <ElTooltip content="到期策略导出" placement="top">
                <ElButton type="primary" size="small" @click="expireExportVisible = true"><ElIcon><Clock /></ElIcon></ElButton>
              </ElTooltip>
              <div class="table-toolbar__right">
                <TableSortSettingPopover :api="securityPolicySortSettings" />
                <ColumnSettingCombinedTable :api="columnApi" />
              </div>
            </div>
            <div class="policy-table-container" ref="policyTableContainerRef">
              <ElTable
                :data="paginatedTableData"
                :max-height="tableMaxHeight"
                border
                stripe
                @selection-change="onSelectionChange"
              >
            <ElTableColumn type="selection" width="44" fixed="left" />
            <template v-for="col in columnApi.sortedColumnDefsForRender" :key="col.key">
              <ElTableColumn
                v-if="col.key === 'policyInfo'"
                :label="col.label"
                min-width="160"
                :fixed="columnApi.columnFixedProp(col)"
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
                      <div v-if="columnApi.isFieldVisible('policyInfo', 'name') || columnApi.isFieldVisible('policyInfo', 'id')" class="cell-line cell-ellipsis policy-id-name-line" @click.stop="openRowDetail(row)">
                        <span class="policy-id-name-text">
                          <template v-if="columnApi.isFieldVisible('policyInfo', 'id') && row.id">
                            <span v-html="highlightSearchHtml(row.id)" />
                            <template v-if="columnApi.isFieldVisible('policyInfo', 'name') && row.name">|</template>
                          </template>
                          <template v-if="columnApi.isFieldVisible('policyInfo', 'name') && row.name">
                            <span v-html="highlightSearchHtml(row.name)" />
                          </template>
                        </span>
                        <ElIcon class="policy-detail-inline-icon"><View /></ElIcon>
                      </div>
                    </ElTooltip>
                    <div v-if="row.policyGroupTitle" class="cell-line cell-ellipsis policy-group-line">
                      <ElIcon class="policy-group-icon"><Folder /></ElIcon>
                      <span class="policy-group-name">{{ row.policyGroupTitle }}</span>
                    </div>
                    <div v-if="columnApi.isFieldVisible('policyInfo', 'deviceName')" class="cell-line cell-ellipsis policy-device-line">
                      <ElTooltip content="设备管理" placement="top">
                        <span class="policy-device-link" @click="gotoDeviceManagement(row.deviceName)">
                          <ElIcon class="policy-device-icon"><Monitor /></ElIcon>
                          <span v-html="highlightSearchHtml(row.deviceName)" />
                          <template v-if="row.vsys">·{{ row.vsys }}</template>
                        </span>
                      </ElTooltip>
                    </div>
                    <div v-if="columnApi.isFieldVisible('policyInfo', 'scoreInfo') && row.score !== undefined" class="cell-line policy-score-line">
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
              <ElTableColumn v-if="col.key === 'src'" :label="col.label" min-width="160" :fixed="columnApi.columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line policy-address-cell">
                    <div v-if="columnApi.isFieldVisible('src', 'zone')" class="cell-line cell-ellipsis zone-line">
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
                    <div v-if="columnApi.isFieldVisible('src', 'ip')" class="cell-line cell-ellipsis addr-row">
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
                      v-if="columnApi.isFieldVisible('src', 'snat') && row.snatSourceIps && row.snatSourceIps.length"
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
              <ElTableColumn v-if="col.key === 'dst'" :label="col.label" min-width="160" :fixed="columnApi.columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line policy-address-cell">
                    <div v-if="columnApi.isFieldVisible('dst', 'zone')" class="cell-line cell-ellipsis zone-line">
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
                    <div v-if="columnApi.isFieldVisible('dst', 'ip')" class="cell-line cell-ellipsis addr-row">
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
                    <div v-if="columnApi.isFieldVisible('dst', 'dnat') && row.dnatDest" class="nat-cell-line">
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
                    <div v-if="columnApi.isFieldVisible('dst', 'appDomain') && (row.appNames?.length || row.domainNames?.length)" class="nat-cell-line app-domain-inline">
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
              <ElTableColumn v-if="col.key === 'service'" :label="col.label" min-width="90" :fixed="columnApi.columnFixedProp(col)">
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
              <ElTableColumn v-if="col.key === 'action'" :label="col.label" min-width="100" :fixed="columnApi.columnFixedProp(col)">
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
              <ElTableColumn v-if="col.key === 'optimizeType'" :label="col.label" min-width="140" :fixed="columnApi.columnFixedProp(col)">
                <template #default="{ row }">
                  <div v-if="row.id" class="cell-two-line optimize-type-cell">
                    <ElTooltip
                      v-if="optimizeTagsDisplay(row).length > 0"
                      content="去优化"
                      placement="top"
                    >
                      <span
                        class="optimize-text-link"
                        @click="openOptimizeDialog(row)"
                        v-html="highlightSearchHtml(optimizeTagsDisplay(row).join('，'))"
                      />
                    </ElTooltip>
                    <span v-if="optimizeTagsDisplay(row).length > 0" class="optimize-hover-op">去优化</span>
                    <span v-else class="optimize-text-empty"></span>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="col.key === 'runStatus'"
                :label="col.label"
                min-width="100"
                :fixed="columnApi.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="run-status-cell">
                    <div v-if="columnApi.isFieldVisible('runStatus', 'enabled')" class="run-status-line run-status-log">
                      <ElIcon v-if="row.enabled" class="run-status-log-icon--on"><CircleCheckFilled /></ElIcon>
                      <ElIcon v-else class="run-status-log-icon--off"><CircleCloseFilled /></ElIcon>
                      <span class="run-status-log-text">{{ row.enabled ? '启用策略' : '策略停用' }}</span>
                    </div>
                    <div v-if="columnApi.isFieldVisible('runStatus', 'priority')" class="run-status-line">
                      <span class="run-status-priority">优先级 <span v-html="highlightSearchHtml(row.priority)" /></span>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="col.key === 'enableLog'"
                :label="col.label"
                min-width="130"
                :fixed="columnApi.columnFixedProp(col)"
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
                :fixed="columnApi.columnFixedProp(col)"
              >
                <template #default="{ row }">
                  <div v-if="row.id" class="archive-cell">
                    <span v-if="columnApi.isFieldVisible('archive', 'content')" class="archive-text-wrap">
                      <ElTooltip v-if="formatArchiveDisplay(row)" :content="formatArchiveDisplay(row)" placement="top">
                        <span class="archive-text archive-text-two-line" v-html="highlightSearchHtml(formatArchiveDisplay(row))" />
                      </ElTooltip>
                      <span v-else class="archive-text archive-text-two-line">&nbsp;</span>
                    </span>
                    <ElIcon v-if="columnApi.isFieldVisible('archive', 'edit')" class="archive-edit-icon" @click.stop="openArchiveEdit(row)"><Edit /></ElIcon>
                  </div>
                </template>
              </ElTableColumn>
            </template>
          </ElTable>
          </div>
          <div v-if="displayTotal > 0" class="table-pagination">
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

        <div v-if="scoreReportDisplayItems.length" class="score-report-dialog__list">
          <div v-for="item in scoreReportDisplayItems" :key="`${scoreReportRow.id}-${item.typeKey}`" class="score-report-card">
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
              <!-- 所有模式均使用单选切换 -->
              <div class="optimize-types">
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

              <!-- 有对比策略时：平铺展示相关策略供用户切换 -->
              <div
                v-if="optimizeTypeSupportsCompare && optimizeRelatedRows.length > 0"
                class="optimize-peer-tiles"
              >
                <span class="optimize-peer-label">相关策略：</span>
                <ElTag
                  v-for="(peer, pIdx) in optimizeRelatedRows"
                  :key="peer.id"
                  :type="optimizeSelectedPeerIdx === pIdx ? 'primary' : 'info'"
                  :effect="optimizeSelectedPeerIdx === pIdx ? 'dark' : 'plain'"
                  size="small"
                  class="optimize-peer-tag"
                  :class="{ 'is-selected': optimizeSelectedPeerIdx === pIdx }"
                  @click="optimizeSelectedPeerIdx = pIdx; resetOptimizeLowerPanel()"
                >
                  {{ peer.name }}
                  <template v-if="optimizeSelectedPeerIdx === pIdx">&nbsp;✓</template>
                </ElTag>
              </div>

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
                  <div class="optimize-compare__block">
                    <div
                      v-for="f in optimizeCompareFields"
                      :key="`compare-${f.key}`"
                      class="optimize-compare__row"
                      :class="{ 'is-diff': optimizeDifferent(optimizeDialogRow, optimizeSelectedPeerRow, f.key) }"
                    >
                      <span class="optimize-compare__k">{{ f.label }}</span>
                      <span class="optimize-compare__v" :title="optimizeFieldValue(optimizeDialogRow, f.key)">
                        {{ optimizeFieldValue(optimizeDialogRow, f.key) }}
                      </span>
                      <span class="optimize-compare__v" :title="optimizeFieldValue(optimizeSelectedPeerRow, f.key)">
                        {{ optimizeFieldValue(optimizeSelectedPeerRow, f.key) }}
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
                  <span class="optimize-form__label">
                    加白类型
                    <ElTooltip
                      content="勾选类型后策略将不再归入该优化项，可在「优化加白名单」中管理"
                      placement="top"
                      :show-after="200"
                    >
                      <ElIcon style="margin-left: 2px; cursor: help; font-size: 13px; color: var(--el-text-color-secondary);">
                        <InfoFilled />
                      </ElIcon>
                    </ElTooltip>
                  </span>
                  <div class="optimize-form__whitelist-types">
                    <ElTag
                      v-for="typ in optimizeCurrentTypes"
                      :key="typ"
                      size="small"
                      :type="optimizeWhitelistBatchTypes.includes(typ) ? 'primary' : 'info'"
                      :effect="optimizeWhitelistBatchTypes.includes(typ) ? 'dark' : 'plain'"
                      class="optimize-peer-tag"
                      @click="toggleWhitelistType(typ)"
                    >
                      {{ typ }}
                      <template v-if="optimizeWhitelistBatchTypes.includes(typ)">&nbsp;✓</template>
                    </ElTag>
                  </div>
                </div>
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
    <ElDialog v-model="expireExportVisible" title="到期策略导出" width="640px">
      <div style="min-height: 160px; color: var(--el-text-color-secondary);">到期策略导出内容后续补充（占位）。</div>
    </ElDialog>
    <!-- 列设置模版保存已移至列设置组合表组件内 -->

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

/* 条件区平铺样式（与命中分析一致） */
.search-meta-row--tiled {
  display: flex;
  align-items: center;
  gap: 24px;
  margin-top: 8px;
  flex-wrap: nowrap;
  overflow-x: auto;
}
.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.filter-group-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.filter-group-tip {
  font-size: 12px;
  cursor: help;
  color: var(--el-color-info);
}
.filter-group-options {
  display: inline-flex;
  flex-wrap: nowrap;
  gap: 4px;
}
.filter-option {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  font-size: 12px;
  line-height: 22px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}
.filter-option:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.filter-option.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 500;
}
.filter-option.is-disabled {
  opacity: 0.4;
  cursor: not-allowed;
  pointer-events: none;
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
.common-clear {
  margin-left: auto;
  font-size: 14px;
  color: var(--el-color-danger);
  cursor: pointer;
  transition: color 0.15s;
}
.common-clear:hover {
  color: var(--el-color-danger-light-3);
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
.biz-more {
  cursor: pointer;
  color: var(--el-text-color-secondary);
  margin-left: 4px;
}
.biz-more:hover {
  color: var(--el-color-primary);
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
.risk-tree-section {
  width: 100%;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.tree-parent-row {
  width: 100%;
  margin-bottom: 2px;
}
.tree-parent-tag {
  cursor: pointer;
}
.tree-expand-icon {
  display: inline-flex;
  align-items: center;
  font-size: 9px;
  margin-right: 4px;
  cursor: pointer;
  user-select: none;
  width: 12px;
}
.tree-children-row {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-left: 20px;
  margin-bottom: 4px;
}
.tree-child-tag {
  font-size: 11px;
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
.policy-device-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  color: inherit;
  text-decoration: none;
}
.policy-device-link:hover {
  color: var(--el-color-primary);
  text-decoration: underline;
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
.optimize-peer-tiles {
  margin: 8px 0 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.optimize-peer-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.optimize-peer-tag {
  cursor: pointer;
  user-select: none;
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
/* 策略明细弹窗 */
.policy-detail-dialog :deep(.el-dialog__body) {
  max-height: 70vh;
  overflow-y: auto;
  padding: 16px 20px;
}
.policy-detail-dialog.is-fullscreen :deep(.el-dialog__body) {
  max-height: calc(100vh - 110px);
  overflow-y: auto;
}
.policy-detail-header-simple {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}
.policy-detail-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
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
.policy-detail-section.full-width {
  grid-column: 1 / -1;
}
.section-title {
  font-weight: 600;
  margin-bottom: 8px;
  font-size: 13px;
}
.section-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  flex-wrap: wrap;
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
.info-row .info-k { color: var(--el-text-color-secondary); white-space: nowrap; }
.info-row .info-v { word-break: break-all; }
.info-remark {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  padding: 10px 12px;
  border-radius: 4px;
  margin-left: -12px;
  margin-right: -12px;
  padding-left: 12px;
  padding-right: 12px;
}
.info-remark .info-k {
  display: block;
  margin-bottom: 4px;
  color: var(--el-text-color-secondary);
  font-weight: 600;
}
.info-source {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.info-source .info-k {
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
/* 优化类型链接（无标签样式，纯文本点击） */
.optimize-type-link {
  color: var(--el-color-primary);
  cursor: pointer;
}
.optimize-type-link:hover {
  text-decoration: underline;
}
/* 命中统计标签行 */
.hit-stats {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}
.hit-stat-tag {
  font-size: 12px;
}
.detail-table-wrap { min-height: 0; }
.valid-ip-body { display: flex; flex-direction: column; gap: 8px; }
.valid-ip-row { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.valid-ip-row .info-k { color: var(--el-text-color-secondary); min-width: 70px; }
.valid-ip-row .info-v { flex: 1; word-break: break-all; }
.valid-ip-tip { color: var(--el-color-info); cursor: help; margin-left: 4px; }
/* 基础信息+有效IP合并区块 */
.base-info-validip {
  grid-column: 1;
}
.base-info-grid {
  display: grid;
  grid-template-columns: auto 1fr auto 1fr;
  gap: 4px 8px;
  font-size: 12px;
}
.base-info-grid .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.base-info-grid .info-v {
  word-break: break-all;
  padding-right: 8px;
}
.info-full-row {
  grid-column: 1 / -1;
  display: flex;
  gap: 4px;
  align-items: baseline;
}
.info-full-row .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
.base-info-divider {
  margin: 10px -12px 10px -12px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.valid-ip-section {
  padding-top: 2px;
}
.valid-ip-section .section-title-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
}
.valid-ip-section .section-title {
  margin-bottom: 0;
}
.valid-ip-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 16px;
  font-size: 12px;
}
.valid-ip-field {
  display: flex;
  gap: 4px;
  align-items: baseline;
}
.valid-ip-field .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
.valid-ip-field .info-v {
  word-break: break-all;
}
/* 档案网格 */
.archive-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  font-size: 12px;
  max-height: 200px;
  overflow-y: auto;
}
.archive-row {
  display: contents;
}
.archive-row .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.archive-row .info-v {
  word-break: break-all;
}
/* 合并方框（基础信息+有效IP+档案） */
.merged-main-box {
  padding: 12px;
}
.merged-top-row {
  display: grid;
  grid-template-columns: 1fr 1px 1fr;
  gap: 0;
}
.merged-col-divider {
  width: 1px;
  background: var(--el-border-color-lighter);
  align-self: stretch;
}
.merged-left-col {
  min-width: 0;
}
.merged-right-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.merged-mid-divider {
  margin: 10px 0 10px 0;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.merged-bottom-row {
  min-width: 0;
}
/* 6列网格（基础信息每行4字段） */
.base-info-grid-6col {
  display: grid;
  grid-template-columns: auto 1fr auto 1fr auto 1fr;
  gap: 4px 6px;
  font-size: 12px;
}
.base-info-grid-6col .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.base-info-grid-6col .info-v {
  word-break: break-all;
  padding-right: 4px;
}
.info-full-row-6col {
  grid-column: 1 / -1;
  display: flex;
  gap: 4px;
  align-items: baseline;
}
.info-full-row-6col .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
/* 档案3列网格（全宽展开） */
.archive-grid-3col {
  display: grid;
  grid-template-columns: auto 1fr auto 1fr auto 1fr;
  gap: 3px 6px;
  font-size: 12px;
  max-height: 120px;
  overflow-y: auto;
}
.archive-grid-3col .info-k {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.archive-grid-3col .info-v {
  word-break: break-all;
  padding-right: 8px;
}
.archive-grid-3col--wide {
  max-height: none;
  gap: 4px 16px;
}
/* 有效IP */
.valid-ip-multiline {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
  font-size: 12px;
  flex: 1;
}
.valid-ip-multiline-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px 10px 10px;
  background: var(--el-fill-color-light, #f5f7fa);
}
.valid-ip-multiline-col:last-child {
  border-left: 1px solid var(--el-border-color-lighter);
}
.valid-ip-multiline-col .info-k {
  color: var(--el-text-color-secondary);
  font-weight: 600;
  margin-bottom: 6px;
  font-size: 12px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.valid-ip-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}
.valid-ip-item {
  font-size: 12px;
  line-height: 1.8;
  word-break: break-all;
  padding: 2px 4px;
  border-radius: 3px;
  font-family: var(--el-font-family-mono, 'SF Mono', 'Fira Code', monospace);
}
.valid-ip-item:hover {
  background: rgba(255, 255, 255, 0.7);
}
.detail-link { color: var(--el-color-primary); text-decoration: none; }
.detail-link:hover { text-decoration: underline; }
.table-empty { padding: 16px; text-align: center; color: var(--el-text-color-placeholder); font-size: 12px; }
/* NAT 有效性颜色 */
.nat-valid-yes { color: var(--el-color-success); }
.nat-valid-no { color: var(--el-color-danger); }
/* 源数据展示 */
.detail-source-data-wrap {
  max-height: 280px;
  overflow-y: auto;
}
.detail-source-pre {
  margin: 0;
  font-size: 11px;
  white-space: pre;
  word-break: keep-all;
  line-height: 1.6;
  font-family: var(--el-font-family-mono, 'SF Mono', 'Fira Code', 'Cascadia Code', monospace);
}

/* 表格工具栏-关键字过滤 */
.table-toolbar__keyword {
  display: inline-flex;
  align-items: center;
}
.keyword-filter-input {
  width: 150px;
}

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
/* 加白表单内的类型标签展示 */
.optimize-form__whitelist-types {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
  min-width: 0;
}
.optimize-form__label {
  white-space: nowrap;
  flex-shrink: 0;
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
</style>
<style>
/* 统计区域标签 hover 提示：每类定义单独一行显示 */
.tag-stats-tooltip-popper {
  white-space: pre-line;
}
</style>
