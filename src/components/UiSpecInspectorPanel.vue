<script setup lang="ts">
/**
 * UI 规范校验(Inspector)浮层 + 全局文档弹窗。
 * - 始终挂载(App.vue),仅当 enabled 时注册事件监听。
 * - hover 命中映射表元素 → 高亮 + 精确标注浮层(纯 EP 组件仅显示名称+章节)。
 * - 浮层纯展示、鼠标事件穿透(pointer-events: none),不参与任何交互,保证元素捕捉灵敏。
 * - 全局 icon → 960px 全文弹窗(章节折叠)。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElDialog } from 'element-plus';
import { Delete, Edit, MoreFilled } from '@element-plus/icons-vue';
import { useUiSpecInspector } from '@/composables/useUiSpecInspector';

const {
  enabled,
  activeRule,
  activeDetail,
  tipPos,
  fullDocVisible,
  fullDocGroups,
  docFullLoading,
  toggle,
  clearInspect,
  applyInspect,
  resolveUiSpecRule,
  scheduleHide,
} = useUiSpecInspector();

let hoverTimer: number | null = null;
let pending: MouseEvent | null = null;

/** setTimeout(0) 节流处理 hover(rAF 在后台标签页会被冻结,不可用) */
function scheduleInspect(e: MouseEvent) {
  pending = e;
  if (hoverTimer !== null) return;
  hoverTimer = window.setTimeout(() => {
    hoverTimer = null;
    const evt = pending;
    pending = null;
    if (!evt || !enabled.value) return;
    const target = evt.target;
    if (!(target instanceof Element)) return;
    const hit = resolveUiSpecRule(target);
    if (hit) applyInspect(hit.rule, hit.el);
    else scheduleHide();
  }, 0);
}

function onMouseOver(e: MouseEvent) {
  if (!enabled.value) return;
  scheduleInspect(e);
}

function onMouseOut() {
  if (!enabled.value) return;
  // 移出元素不立即消失,400ms 缓冲后消失(进入浮层可取消)
  scheduleHide();
}

function onScroll() {
  // 页面滚动时元素位置变化,立即清除浮层与高亮
  if (enabled.value) clearInspect();
}

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !enabled.value) return;
  // 全文弹窗打开时 Esc 只关闭弹窗(由 ElDialog 处理)
  if (fullDocVisible.value) return;
  toggle();
}

const tipStyle = computed(() => ({
  left: `${tipPos.value.left}px`,
  top: `${tipPos.value.top}px`,
}));

/* ── 全文弹窗:可视化 / 文字 Tab ── */
const fullDocTab = ref<'visual' | 'text'>('visual');

/* 可视化规范数据(源自设计稿 MeaXure 导出,严格按设计稿内容) */
/* 各类型文字描述(设计稿原文) */
const uiSpecDescriptions: Record<string, string[]> = {
  color: ['颜色是UI界面设计中使用的色彩体系，这里定义了主色、功能色、中性色三部分色彩。'],
  chart: ['图表颜色：主色十个，扩展色10个。'],
  font: [
    '字体是界面设计中最基本的构成要素之一。',
    '字体家族优先使用系统默认的界面字体，同时提供一套利于屏显的备用字体库，来维护在不同平台以及浏览器显示下，字体始终保持良好的可读性和易读性。',
    'font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", Roboto, Arial, "Noto Sans", sans-serif;',
    '字号是指字体的字号大小。行高可以理解为一个包裹在字体外面的无形的盒子。',
    '一般情况下，字体的 regular(常规)、medium(中黑) 分别对应代码中的 400、500。',
  ],
  button: [
    '用于开始一个即时操作，包含主、次、辅助、文字、图标按钮等。',
    '按钮大小：默认使用中号按钮，特殊情况使用大号或小号。',
    '按钮交互状态：各按钮在不同交互状态下的样式——常态、悬停、点击、禁用等状态。',
  ],
  input: [
    '用户与数据的交互，用户可以输入任意字母，数字或符号（除非另有限制）的内容。输入框可以跨越单行或多行。',
    '输入框状态有：默认状态、鼠标悬停、输入中、输入完成、禁用、报错等状态；',
    '输入框内的默认文案常规为「请输入」，如果需要具体的内容提示，默认文案为「请输入XX」。如：「请输入真实姓名」。',
  ],
  select: [
    '下拉框：用户与数据的交互，用户可以输入任意字母，数字或符号（除非另有限制）的内容。输入框可以跨越单行或多行。',
    '选择器-多选：选中：选中选项右侧给于勾选标记。再次点击选中选项可取消选中；',
    '超过一行：如标签一行展示不下，则响应式自动收缩，使用数字表达显示不下的选项数量。多选超过输入框宽度时，自动省略。',
  ],
  cascader: [
    '需要从一组相关联的数据集合中进行选择的组件，举例：省市区县镇村、公司层级等。',
    '单选：常规：最多展示8个选择项，少于8个则显示实际个数自适应，多余8个则出现滚动条。下拉选择器根据屏幕位置决定向下展示或者向上展示；Hover：触发子选项直至最后一级；选中：选中后再次激活默认展开所在的选择菜单；存在不可用项；若下拉菜单处于页面右侧，则需要考虑下拉菜单贴边显示处理；若下拉菜单处于页面底部，则需要考虑下拉菜单贴边显示处理。',
    '连级选择-多选：选中：若单个选项无法显示全部则多余部分显示为「…」；超过一行：当右侧空间无法显示选项则进入下一行。输入框随选项数量高度自适应。',
  ],
  tree: [
    '用清晰的树型层级结构展示信息，可展开或折叠。',
    '单选：默认状态；鼠标悬停；激活：点击树前面的展开icon，当前树节点展开，点击展开的树节点，当前树节点收起；选中：点击某个树节点后，选中项在单选框中显示。',
    '多选：默认状态；悬停；激活：点击树前面的展开icon，当前树节点展开，点击展开的树节点icon，当前树节点收起；选中：选中某节点或多个节点后，选中节点以标签的样式显示在选择框中；选中父节点时，默认选中此父节点下的所有子节点，若取消某个子节点的选中状态，父节点选中状态变为「部分选中」。',
  ],
  choice: [
    '在多个备选项中选中单个或多个选项的组件。',
    '单选：选项横向排列，间距30px；选项纵向排列，间距10px。',
    '多选：选项横向排列，间距30px；选项纵向排列，间距10px。',
  ],
  tag: [
    '进行标记和分类的小标签。',
    '使用场景：1、用于标记事物的属性和维度。2、用于信息的选择、筛选、分类。',
    '基本样式：1、常规样式；2、带关闭功能，标签中可以操作对其进行删除；3、关闭图标-hover。',
    '彩色标签：不支持选中状态，仅作为标签展示。',
    '可选择标签：1、默认状态；2、选中状态；3、hover状态。',
    '不同尺寸：支持两种尺寸，可以在不同场景下选择合适的标签尺寸。',
  ],
  table: [
    '包含基础、分组、多列表单等。',
    '表格规则：1、布局：为适应多分辨率的要求，表格默认采用百分比布局；2、表头：表头文本不建议换行显示，表头按业务重要程度及强相关性从左到右排列；3、对齐：基本字段统一左对齐，例如：链接／名称／信息等；数据类字段居中对齐，例如：序号/时间/操作；4、固定表头和列：一般尽量避免横向滚动条，如无法避免横向滚动条时，需冻结主信息列或操作列，其它列滚动；5、排序：通常表格里，具有「数据」类型的列，可进行排序，默认按照具体业务需求排序，通常从新到旧，从大到小排序，点击上箭头是「升序」、点击下箭头是「降序」；6、文本：对于单行文本的单元格，文字超过表格的最大字符数时，未显示内容用「…」表示，如「ABABA…」来表示更多，且鼠标hover上时出现 tips 信息展示；7、为空：表格没有数据的情况显示「暂无数据」居中显示，且此时显示表头，但不显示分页组件；8、操作列：如果表格中有操作列按钮大于3个时，采用下拉方式呈现更多操作。',
  ],
};

/* 颜色体系(三套配色 · 14 色) */
const uiColorPalettes: Array<{ name: string; colors: Array<{ hex: string; label: string }> }> = [
  {
    name: '配色一:紫色',
    colors: [
      { hex: '#6954F0', label: '主色/用于重要按钮、文本hover颜色、重要文字提示等' },
      { hex: '#9588EA', label: '次要主色/用于其他次要警示' },
      { hex: '#F1EFFB', label: '次要主色/用于某些元素hover的背景色' },
      { hex: '#BC0004', label: '功能色1/用于错误提示、删除按钮、风险操作警告' },
      { hex: '#FA3F3F', label: '功能色2/用于警示、某些次重要标签' },
      { hex: '#FF8B37', label: '功能色3/用于警示、某些次次重要标签' },
      { hex: '#FFD757', label: '功能色4' },
      { hex: '#4DC274', label: '功能色5/用于成功提示、完成状态图标' },
      { hex: '#2E2B3B', label: '中性色1/用于标题文字、重要文字' },
      { hex: '#4A4759', label: '中性色2/用于常规正文文字' },
      { hex: '#5F5C70', label: '中性色3/用于次要文字' },
      { hex: '#9793B0', label: '中性色4/用于占位文字、提示文字、禁用文字' },
      { hex: '#E9E6F9', label: '中性色5/用于分割线、输入框、次要按钮边框' },
      { hex: '#F6F5FD', label: '中性色6/用于页面背景色' },
    ],
  },
  {
    name: '配色二:绿色',
    colors: [
      { hex: '#00AB79', label: '主色/用于重要按钮、文本hover颜色、重要文字提示等' },
      { hex: '#66CFB0', label: '次要主色/用于其他次要提示' },
      { hex: '#ECF7F5', label: '次要主色/用于某些元素hover的背景色' },
      { hex: '#BC0004', label: '功能色1/用于警示、标签' },
      { hex: '#FA3F3F', label: '功能色2/用于警示、标签' },
      { hex: '#FF8B37', label: '功能色3/用于警示、标签' },
      { hex: '#FFD757', label: '功能色4/用于警示、标签' },
      { hex: '#4DC274', label: '功能色5/用于成功提示、完成状态图标' },
      { hex: '#212121', label: '中性色1/用于标题文字、重要文字' },
      { hex: '#3F3F3F', label: '中性色2/用于常规正文文字' },
      { hex: '#747474', label: '中性色3/用于次要文字' },
      { hex: '#ACACAC', label: '中性色4/用于占位文字、提示文字、禁用文字' },
      { hex: '#F0F0F0', label: '中性色5/用于分割线、输入框、次要按钮边框' },
      { hex: '#F1F5F7', label: '中性色6/用于页面背景色' },
    ],
  },
  {
    name: '配色三:蓝色',
    colors: [
      { hex: '#325CD8', label: '主色/用于重要按钮、文本hover颜色、重要文字提示等' },
      { hex: '#5574CD', label: '次要主色/用于其他次要警示' },
      { hex: '#1E2949', label: '次要主色/用于某些元素hover的背景色' },
      { hex: '#BC0004', label: '功能色1/用于警示、标签' },
      { hex: '#FA3F3F', label: '功能色2/用于警示、标签' },
      { hex: '#FF8B37', label: '功能色3/用于警示、标签' },
      { hex: '#FFD757', label: '功能色4/用于警示、标签' },
      { hex: '#4DC274', label: '功能色5/用于成功提示、完成状态图标' },
      { hex: '#D5D3E0', label: '中性色1/用于标题文字、重要文字' },
      { hex: '#B7B5BF', label: '中性色2/用于常规正文文字' },
      { hex: '#5F5C70', label: '中性色3/用于次要文字' },
      { hex: '#757289', label: '中性色4/用于占位文字、提示文字、禁用文字' },
      { hex: '#373D4E', label: '中性色5/用于分割线、输入框、次要按钮边框' },
      { hex: '#1F283A', label: '中性色6/用于页面背景色' },
    ],
  },
];

/* 字体堆栈与字重 */
const uiFontStack = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", Roboto, Arial, "Noto Sans", sans-serif';
const uiFontWeights = [
  { name: 'Regular', weight: 400 },
  { name: 'Medium', weight: 500 },
];

const uiFontScale = [
  { size: '12px', lineHeight: '18px', use: '辅助文字' },
  { size: '13px', lineHeight: '20px', use: '正文(小)' },
  { size: '14px', lineHeight: '22px', use: '正文' },
  { size: '16px', lineHeight: '24px', use: '小标题' },
  { size: '18px', lineHeight: '26px', use: '标题' },
  { size: '20px', lineHeight: '28px', use: '主标题' },
  { size: '24px', lineHeight: '32px', use: '超大标题' },
];

/* 按钮状态中文标签 */
const uiButtonStateLabels: Record<string, string> = { normal: '常态', hover: '悬停', active: '点击', disabled: '禁用' };

/* 按钮尺寸(大/中/小) */
const uiButtonSizes = [
  { name: '大', w: 100, h: 40, fs: 16 },
  { name: '中(默认)', w: 84, h: 32, fs: 13 },
  { name: '小', w: 68, h: 24, fs: 12 },
];

/* 按钮交互状态(三套主题 · 主要按钮/次要按钮/文字按钮) */
const uiButtonStates = [
  {
    theme: '紫色',
    primary: { normal: '#6954F0', hover: '#6954F0', active: '#5643CA', disabled: '#C6BDFE' },
    plain: { normal: '#6954F0', hover: '#6954F0', active: '#5644CC', disabled: '#C0B6FF' },
    text: { normal: '#2B2742', hover: '#6954F0', active: '#5642CA', disabled: '#B7B5BF' },
  },
  {
    theme: '绿色',
    primary: { normal: '#00AB7A', hover: '#0CB685', active: '#018962', disabled: '#89D5BF' },
    plain: { normal: '#00AB7A', hover: '#00AB7A', active: '#00AB7A', disabled: '#00AB7A' },
    text: { normal: '#2B2742', hover: '#00AB7A', active: '#008B63', disabled: '#2B2742' },
  },
  {
    theme: '蓝色(暗夜)',
    primary: { normal: '#325CD8', hover: '#4C71E0', active: '#234BBF', disabled: '#325CD8' },
    plain: { normal: '#325CD8', hover: '#325CD8', active: '#4B78FC', disabled: '#325CD8' },
    text: { normal: '#335BD8', hover: '#335BD8', active: '#234CBF', disabled: '#444A5D' },
  },
];

/* 输入框/下拉框/级联/树选择尺寸 */
const uiInputSizes = [
  { name: '大', w: 300, h: 40, fs: 16 },
  { name: '中(默认)', w: 260, h: 32, fs: 13 },
  { name: '小', w: 260, h: 24, fs: 12 },
];
const uiFieldSizes = [
  { name: '大', w: 300, h: 40, fs: 16 },
  { name: '中(默认)', w: 260, h: 32, fs: 13 },
  { name: '小', w: 240, h: 24, fs: 12 },
];

/* 彩色标签(源文档「标签」画板,8 个实底白字,不支持选中) */
const uiTagFunctional = [
  { hex: '#BC0004', label: '高风险标签' },
  { hex: '#FA3F3F', label: '错误/删除/风险/警示' },
  { hex: '#FF8B37', label: '警示' },
  { hex: '#FFC842', label: '警示/提示' },
  { hex: '#4DC274', label: '成功/完成' },
  { hex: '#936DFF', label: '紫色主色系' },
  { hex: '#938DB7', label: '紫灰(中性)' },
  { hex: '#61BCFE', label: '浅蓝(信息)' },
];

/* 图表颜色(主色 10 + 扩展色 10) */
const uiChartColors = {
  primary: ['#4880F3', '#12E4CA', '#5F6E94', '#FFBE10', '#F35C3C', '#4DCDF3', '#9466EF', '#FF9833', '#0AB3A3', '#FF8EC2'],
  extended: ['#A3BCF1', '#BAE8E2', '#B0B6C6', '#FCE6AA', '#FFBEB1', '#BAEFFF', '#D5C2F9', '#FCD0A6', '#99D9D3', '#FFE0ED'],
};

/* 主色系标签(三套配色) */
const uiTagPrimaryThemes = [
  { name: '紫色', primary: '#6954F0', secondary: '#9588EA' },
  { name: '绿色', primary: '#00AB79', secondary: '#66CFB0' },
  { name: '蓝色', primary: '#325CD8', secondary: '#5574CD' },
];

/* 统计标签组件示例(分组前缀 + 标签名(数量),数量用英文括号;active 为高亮项;设计稿「标签组件」画板) */
const uiStatTagGroups: Array<{ prefix: string; tags: Array<{ label: string; count: number; active?: boolean }> }> = [
  {
    prefix: '策略统计：',
    tags: [
      { label: '策略总数', count: 1036 },
      { label: '过期策略', count: 12 },
      { label: '未过期策略', count: 36 },
      { label: '启用策略', count: 119 },
      { label: '停用策略', count: 36 },
      { label: '收敛策略', count: 36 },
      { label: '未命中策略', count: 36, active: true },
      { label: '启用的未过期策略', count: 36 },
    ],
  },
  {
    prefix: '基础分析：',
    tags: [
      { label: '重复策略', count: 12 },
      { label: '冗余策略', count: 12 },
      { label: '隐藏策略', count: 12 },
      { label: '宽泛策略', count: 12 },
      { label: '可合并策略', count: 11 },
      { label: '空对象策略', count: 11 },
      { label: '高危端口策略', count: 25 },
      { label: '空区域策略', count: 11, active: true },
      { label: '隐藏拒绝策略', count: 25 },
      { label: '冲突策略', count: 12 },
    ],
  },
  {
    prefix: '空区域策略：',
    tags: [
      { label: '超7天未命中', count: 130 },
      { label: '超一个月未命中', count: 131 },
      { label: '超三个月未命中', count: 131, active: true },
      { label: '超半年未命中', count: 130 },
    ],
  },
  {
    prefix: '统计标签：',
    tags: [
      { label: '标签占位', count: 1036 },
      { label: '标签占位', count: 12 },
      { label: '标签占位', count: 119 },
      { label: '标签占位', count: 36 },
    ],
  },
];

/* 可视化规范:左侧类型导航 + 右侧内容(组件类用真实 EP 组件) */
const specNavList = [
  { key: 'color', label: '颜色' },
  { key: 'chart', label: '图表颜色' },
  { key: 'font', label: '字体' },
  { key: 'button', label: '按钮' },
  { key: 'input', label: '输入框' },
  { key: 'select', label: '下拉框' },
  { key: 'cascader', label: '级联选择' },
  { key: 'tree', label: '树选择' },
  { key: 'choice', label: '单选/多选框' },
  { key: 'tag', label: '标签' },
  { key: 'table', label: '表格' },
];

const activeSpecType = ref('color');

/* 可视化规范:点击示例框显示尺寸 */
const sizeTip = ref<{ left: number; top: number; text: string } | null>(null);

function onVisualClick(e: MouseEvent) {
  const target = e.target as Element | null;
  const el = target?.closest?.('[data-size]') as HTMLElement | null;
  if (!el) {
    sizeTip.value = null;
    return;
  }
  const rect = el.getBoundingClientRect();
  sizeTip.value = {
    left: rect.left + rect.width / 2,
    top: rect.top - 6,
    text: el.dataset.size || '',
  };
}

/* 下拉框选项状态 */
const uiSelectOptionStates = [
  { label: '下拉选项1-悬浮状态', hover: true },
  { label: '下拉选项2-默认状态', hover: false },
  { label: '下拉选项3-默认状态', hover: false },
  { label: '下拉选项4-悬浮状态', hover: true },
  { label: '下拉选项5-禁用状态', disabled: true },
];

/* 级联选择静态面板(列宽 136 / 选项行高 32) */
const uiCascaderRows = [
  ['一级选项1', '二级选项1', '三级选项1'],
  ['一级选项2', '二级选项2', '三级选项2'],
  ['一级选项3', '二级选项3', '三级选项3'],
  ['一级选项4', '二级选项4', '三级选项4'],
];

const uiTreeData = [
  {
    id: 1,
    label: '树结构-父级(一级)',
    children: [
      {
        id: 11,
        label: '树结构-父级(二级)',
        children: [
          { id: 111, label: '树结构-子级' },
          { id: 112, label: '树结构-子级' },
        ],
      },
      { id: 12, label: '树结构-父级(二级)' },
      { id: 13, label: '树结构-父级(二级)' },
    ],
  },
  { id: 2, label: '树结构-父级(一级)', disabled: true },
  { id: 3, label: '树结构-父级(一级)' },
];

const uiCascaderOptions = [
  {
    value: 'zhejiang',
    label: '一级选项1',
    children: [{ value: 'hangzhou', label: '二级选项1', children: [{ value: 'xihu', label: '三级选项1' }] }],
  },
  {
    value: 'jiangsu',
    label: '一级选项2',
    children: [{ value: 'nanjing', label: '二级选项2', children: [{ value: 'zhonghuamen', label: '三级选项2' }] }],
  },
  {
    value: 'shandong',
    label: '一级选项3',
    children: [{ value: 'jinan', label: '二级选项3', children: [{ value: 'lixia', label: '三级选项3' }] }],
  },
  { value: 'disabled', label: '一级选项4(禁用)', disabled: true },
];

const uiSelectOptions = ['下拉选项1', '下拉选项2', '下拉选项3', '下拉选项4', '下拉选项5'];

const uiTableRows = [
  { id: 1, name: 'agentld', value: '67686364-7e43-4735-8669-48360c466…' },
  { id: 2, name: 'agentld', value: '67686364-7e43-4735-8669-48360c4' },
  { id: 3, name: 'agentld', value: '67686364-7e43-4735-8669-48360c46667686364-7e43-4735-8669-48360c46667686364-7e43-4735-8669-48360c466…' },
  { id: 4, name: 'agentld', value: '67686364-7e43-4735-8669-48360c' },
];

/* ── 全文弹窗章节折叠 ── */
const fullExpanded = ref<Record<string, boolean>>({});

function toggleFull(title: string) {
  fullExpanded.value[title] = !fullExpanded.value[title];
}

onMounted(() => {
  document.addEventListener('mouseover', onMouseOver);
  document.addEventListener('mouseout', onMouseOut);
  document.addEventListener('scroll', onScroll, true);
  document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener('mouseover', onMouseOver);
  document.removeEventListener('mouseout', onMouseOut);
  document.removeEventListener('scroll', onScroll, true);
  document.removeEventListener('keydown', onKeydown);
  if (hoverTimer !== null) window.clearTimeout(hoverTimer);
  clearInspect();
});
</script>

<template>
  <!-- hover 浮层(纯展示,pointer-events 穿透,不拦截鼠标事件) -->
  <Teleport to="body">
    <div
      v-if="enabled && activeRule && !fullDocVisible"
      class="ui-spec-ui ui-spec-tip"
      :style="tipStyle"
    >
      <div class="ui-spec-tip__head">
        <span class="ui-spec-tip__type">{{ activeRule.type }}</span>
        <span class="ui-spec-tip__name">{{ activeRule.name }}</span>
        <span class="ui-spec-tip__section">{{ activeRule.section }}</span>
      </div>

      <!-- 纯 EP 组件:仅名称+章节 -->
      <template v-if="activeRule.epNative">
        <div class="ui-spec-tip__native">引用 Element Plus 组件,继承默认样式,详见对应章节</div>
      </template>

      <!-- 平台定制元素:精确标注(实时读取真实渲染值) -->
      <template v-else-if="activeDetail">
        <div class="ui-spec-tip__specs">
          <div class="ui-spec-tip__spec-row">
            <span class="ui-spec-tip__spec-label">主题</span>
            <span class="ui-spec-tip__spec-value">{{ activeDetail.theme === 'dark' ? '深色' : '浅色' }}</span>
          </div>
          <div class="ui-spec-tip__spec-row">
            <span class="ui-spec-tip__spec-label">尺寸</span>
            <span class="ui-spec-tip__spec-value">{{ activeDetail.size }}</span>
          </div>
          <div v-if="activeDetail.background" class="ui-spec-tip__spec-row">
            <span class="ui-spec-tip__spec-label">背景色</span>
            <span class="ui-spec-tip__spec-value">{{ activeDetail.background }}</span>
          </div>
          <div v-if="activeDetail.border" class="ui-spec-tip__spec-row">
            <span class="ui-spec-tip__spec-label">边框</span>
            <span class="ui-spec-tip__spec-value">{{ activeDetail.border }}</span>
          </div>
          <div v-if="activeDetail.radius" class="ui-spec-tip__spec-row">
            <span class="ui-spec-tip__spec-label">圆角</span>
            <span class="ui-spec-tip__spec-value">{{ activeDetail.radius }}</span>
          </div>
          <div v-if="activeDetail.col" class="ui-spec-tip__spec-row">
            <span class="ui-spec-tip__spec-label">列宽</span>
            <span class="ui-spec-tip__spec-value">
              实际 {{ activeDetail.col.actual }}<template v-if="activeDetail.col.config"> / 配置 {{ activeDetail.col.config }}</template>
            </span>
          </div>
          <template v-if="activeDetail.text">
            <div class="ui-spec-tip__spec-row">
              <span class="ui-spec-tip__spec-label">文字</span>
              <span class="ui-spec-tip__spec-value">
                {{ activeDetail.text.kind }} · {{ activeDetail.text.size }} · 字重 {{ activeDetail.text.weight }}
              </span>
            </div>
            <div class="ui-spec-tip__spec-row">
              <span class="ui-spec-tip__spec-label">字体</span>
              <span class="ui-spec-tip__spec-value">{{ activeDetail.text.font }} · {{ activeDetail.text.color }}</span>
            </div>
            <div v-if="activeDetail.text.sample" class="ui-spec-tip__spec-row">
              <span class="ui-spec-tip__spec-label">示例</span>
              <span class="ui-spec-tip__spec-value">「{{ activeDetail.text.sample }}」</span>
            </div>
          </template>
          <div v-if="activeDetail.expect" class="ui-spec-tip__spec-row ui-spec-tip__spec-row--expect">
            <span class="ui-spec-tip__spec-label">规范期望</span>
            <span class="ui-spec-tip__spec-value">{{ activeDetail.expect }}</span>
          </div>
        </div>
      </template>

      <div class="ui-spec-tip__summary">{{ activeRule.summary }}</div>
    </div>
  </Teleport>

  <!-- 全局 UI 规范全文弹窗(960px,可视化 + 文字双 Tab) -->
  <ElDialog
    v-model="fullDocVisible"
    title="全局 UI 规范 — 中心组件UI规范.md"
    width="960px"
    append-to-body
    class="ui-spec-ui"
  >
    <div class="ui-spec-full-tabs">
      <button
        type="button"
        class="ui-spec-full-tab"
        :class="{ 'is-active': fullDocTab === 'visual' }"
        @click="fullDocTab = 'visual'"
      >可视化规范</button>
      <button
        type="button"
        class="ui-spec-full-tab"
        :class="{ 'is-active': fullDocTab === 'text' }"
        @click="fullDocTab = 'text'"
      >文字规范</button>
    </div>

    <!-- 可视化规范(左导航 + 右内容,组件类用真实 EP 组件) -->
    <div v-if="fullDocTab === 'visual'" class="ui-spec-visual-layout">
      <div class="ui-spec-visual-nav">
        <div
          v-for="item in specNavList"
          :key="item.key"
          class="ui-spec-visual-nav__item"
          :class="{ 'is-active': activeSpecType === item.key }"
          @click="activeSpecType = item.key"
        >{{ item.label }}</div>
      </div>

      <div class="ui-spec-visual-content" @click="onVisualClick">
        <!-- 颜色 -->
        <div v-if="activeSpecType === 'color'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">颜色体系(三套配色 · 14 色)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.color" :key="d">{{ d }}</p>
          </div>
          <div v-for="pal in uiColorPalettes" :key="pal.name" class="ui-spec-visual__palette">
            <div class="ui-spec-visual__palette-name">{{ pal.name }}</div>
            <div class="ui-spec-visual__swatches">
              <div v-for="c in pal.colors" :key="c.hex" class="ui-spec-visual__swatch">
                <div class="ui-spec-visual__swatch-chip" :style="{ background: c.hex }"></div>
                <div class="ui-spec-visual__swatch-meta">
                  <div class="ui-spec-visual__swatch-hex">{{ c.hex }}</div>
                  <div class="ui-spec-visual__swatch-label">{{ c.label }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 图表颜色 -->
        <div v-else-if="activeSpecType === 'chart'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">图表颜色(主色 10 + 扩展色 10)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.chart" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">主色</div>
          <div class="ui-spec-visual__chart-row">
            <div v-for="(c, i) in uiChartColors.primary" :key="c" class="ui-spec-visual__chart-swatch">
              <div class="ui-spec-visual__chart-chip" :style="{ background: c }"></div>
              <div class="ui-spec-visual__chart-hex">{{ i + 1 }} · {{ c }}</div>
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">扩展色</div>
          <div class="ui-spec-visual__chart-row">
            <div v-for="(c, i) in uiChartColors.extended" :key="c" class="ui-spec-visual__chart-swatch">
              <div class="ui-spec-visual__chart-chip" :style="{ background: c }"></div>
              <div class="ui-spec-visual__chart-hex">{{ i + 1 }} · {{ c }}</div>
            </div>
          </div>
        </div>

        <!-- 字体 -->
        <div v-else-if="activeSpecType === 'font'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">字体与字号</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.font" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">字体家族(font-family)</div>
          <pre class="ui-spec-visual__font-stack">{{ uiFontStack }}</pre>
          <div class="ui-spec-visual__sub-title">字号与行高</div>
          <div v-for="f in uiFontScale" :key="f.size" class="ui-spec-visual__font-row">
            <div class="ui-spec-visual__font-meta">{{ f.size }} / {{ f.lineHeight }} · {{ f.use }}</div>
            <div class="ui-spec-visual__font-sample" :style="{ fontSize: f.size, lineHeight: f.lineHeight }">示例文字 Aa 123</div>
          </div>
          <div class="ui-spec-visual__sub-title">字重</div>
          <div class="ui-spec-visual__demo-row">
            <div v-for="w in uiFontWeights" :key="w.name" class="ui-spec-visual__font-weight">
              <div class="ui-spec-visual__font-weight-name">{{ w.name }}</div>
              <div class="ui-spec-visual__font-weight-sample" :style="{ fontWeight: w.weight }">系统</div>
              <div class="ui-spec-visual__font-weight-code">{{ w.weight }}</div>
            </div>
          </div>
        </div>

        <!-- 按钮 -->
        <div v-else-if="activeSpecType === 'button'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">按钮(ElButton)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.button" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">大小三档(点击框可显示尺寸)</div>
          <div class="ui-spec-visual__demo-row">
            <div v-for="s in uiButtonSizes" :key="s.name" class="ui-spec-visual__box" :data-size="`${s.name} · ${s.w} × ${s.h}px · 字号 ${s.fs}px`">
              <ElButton type="primary" :style="{ width: `${s.w}px`, height: `${s.h}px`, fontSize: `${s.fs}px`, padding: '0' }">主要按钮</ElButton>
              <span class="ui-spec-visual__size-label">{{ s.name }} {{ s.w }}×{{ s.h }}</span>
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">类型</div>
          <div class="ui-spec-visual__demo-row">
            <div class="ui-spec-visual__box" data-size="主要按钮 · 中 84 × 32px">
              <ElButton type="primary">主要按钮</ElButton>
            </div>
            <div class="ui-spec-visual__box" data-size="次要按钮 · 中 84 × 32px">
              <ElButton>次要按钮</ElButton>
            </div>
            <div class="ui-spec-visual__box" data-size="朴素按钮 · 中 84 × 32px">
              <ElButton type="primary" plain>朴素按钮</ElButton>
            </div>
            <div class="ui-spec-visual__box" data-size="文字按钮 · 字号 13px">
              <ElButton type="primary" text>编辑 删除</ElButton>
            </div>
            <div class="ui-spec-visual__box" data-size="删除(文字按钮) · 字号 13px">
              <ElButton type="danger" text>删除</ElButton>
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">交互状态(三套主题 · 主要/次要/文字按钮)</div>
          <div v-for="b in uiButtonStates" :key="b.theme" class="ui-spec-visual__state-block">
            <div class="ui-spec-visual__state-theme">{{ b.theme }}</div>
            <div class="ui-spec-visual__state-row">
              <span class="ui-spec-visual__state-kind">主要按钮</span>
              <span v-for="(v, k) in b.primary" :key="k" class="ui-spec-visual__btn-chip" :style="{ background: v, borderColor: v }">
                <i class="ui-spec-visual__state-dot" :style="{ background: v }"></i>{{ uiButtonStateLabels[k] }}
              </span>
            </div>
            <div class="ui-spec-visual__state-row">
              <span class="ui-spec-visual__state-kind">次要按钮</span>
              <span v-for="(v, k) in b.plain" :key="k" class="ui-spec-visual__btn-chip ui-spec-visual__btn-chip--plain" :style="{ color: v, borderColor: v }">
                {{ uiButtonStateLabels[k] }}
              </span>
            </div>
            <div class="ui-spec-visual__state-row">
              <span class="ui-spec-visual__state-kind">文字按钮</span>
              <span v-for="(v, k) in b.text" :key="k" class="ui-spec-visual__btn-chip ui-spec-visual__btn-chip--text" :style="{ color: v }">
                {{ uiButtonStateLabels[k] }}
              </span>
            </div>
          </div>
        </div>

        <!-- 输入框 -->
        <div v-else-if="activeSpecType === 'input'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">输入框(ElInput)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.input" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">大小三档(点击框可显示尺寸)</div>
          <div class="ui-spec-visual__demo-col">
            <div v-for="s in uiInputSizes" :key="s.name" class="ui-spec-visual__box" :data-size="`${s.name} · ${s.w} × ${s.h}px · 字号 ${s.fs}px`">
              <ElInput :placeholder="'请输入'" :style="{ width: `${s.w}px` }" :size="s.name === '大' ? 'large' : s.name === '小' ? 'small' : 'default'" />
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">状态(默认/悬停/输入中/输入完成/禁用/报错)</div>
          <div class="ui-spec-visual__demo-col">
            <div class="ui-spec-visual__box" data-size="默认状态 · 260 × 32px"><ElInput placeholder="请输入" class="ui-spec-demo-input" /></div>
            <div class="ui-spec-visual__box" data-size="输入中 · 260 × 32px"><ElInput placeholder="请输入" model-value="输入中" class="ui-spec-demo-input" /></div>
            <div class="ui-spec-visual__box" data-size="输入完成 · 260 × 32px"><ElInput placeholder="请输入" model-value="输入完成" class="ui-spec-demo-input" /></div>
            <div class="ui-spec-visual__box" data-size="禁用 · 260 × 32px"><ElInput placeholder="请输入" model-value="禁用" disabled class="ui-spec-demo-input" /></div>
            <div class="ui-spec-visual__box" data-size="报错 · 260 × 32px">
              <ElInput placeholder="请输入" model-value="报错" class="ui-spec-demo-input ui-spec-demo-input--error" />
              <div class="ui-spec-error-tip">报错说明提示</div>
            </div>
          </div>
        </div>

        <!-- 下拉框 -->
        <div v-else-if="activeSpecType === 'select'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">下拉框(ElSelect)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.select" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">大小三档(点击框可显示尺寸)</div>
          <div class="ui-spec-visual__demo-col">
            <div v-for="s in uiFieldSizes" :key="s.name" class="ui-spec-visual__box" :data-size="`${s.name} · ${s.w} × ${s.h}px · 字号 ${s.fs}px`">
              <ElSelect :placeholder="'请选择'" :style="{ width: `${s.w}px` }">
                <ElOption v-for="o in uiSelectOptions" :key="o" :label="o" :value="o" />
              </ElSelect>
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">单选状态(默认/悬停/选择完成/禁用/选择后悬停)</div>
          <div class="ui-spec-visual__demo-col">
            <div class="ui-spec-visual__box" data-size="默认状态 · 260 × 32px"><ElSelect placeholder="请选择" class="ui-spec-demo-input"><ElOption v-for="o in uiSelectOptions" :key="o" :label="o" :value="o" /></ElSelect></div>
            <div class="ui-spec-visual__box" data-size="选择完成 · 260 × 32px"><ElSelect placeholder="请选择" :model-value="'下拉选项1'" class="ui-spec-demo-input"><ElOption v-for="o in uiSelectOptions" :key="o" :label="o" :value="o" /></ElSelect></div>
            <div class="ui-spec-visual__box" data-size="禁用状态 · 260 × 32px"><ElSelect placeholder="请选择" disabled class="ui-spec-demo-input"><ElOption v-for="o in uiSelectOptions" :key="o" :label="o" :value="o" /></ElSelect></div>
          </div>
          <div class="ui-spec-visual__sub-title">下拉面板(面板 260 × 170 · 选项 250 × 30)</div>
          <div class="ui-spec-visual__select-panel" data-size="下拉面板 · 260 × 170px">
            <div v-for="(o, i) in uiSelectOptionStates" :key="o.label" class="ui-spec-visual__select-opt" :class="{ 'is-hover': o.hover, 'is-disabled': o.disabled }">
              {{ o.label }}
              <span v-if="o.disabled" class="ui-spec-visual__select-opt-tag">禁用</span>
              <span v-else-if="o.hover" class="ui-spec-visual__select-opt-tag">悬浮</span>
              <span v-else class="ui-spec-visual__select-opt-tag">默认</span>
              <span class="ui-spec-visual__opt-idx">{{ i + 1 }}</span>
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">多选(选中勾选 · 溢出 +N…)</div>
          <div class="ui-spec-visual__box" data-size="多选 · 260 × 32px(标签 72×24 / 溢出 35×24)">
            <ElSelect
              multiple
              placeholder="请选择"
              :model-value="['下拉选项1', '下拉选项2', '下拉选项3']"
              collapse-tags
              class="ui-spec-demo-input"
            >
              <ElOption v-for="o in uiSelectOptions" :key="o" :label="o" :value="o" />
            </ElSelect>
          </div>
        </div>

        <!-- 级联选择 -->
        <div v-else-if="activeSpecType === 'cascader'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">级联选择(ElCascader)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.cascader" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">单选</div>
          <div class="ui-spec-visual__box" data-size="输入框 · 240 × 32px">
            <ElCascader :options="uiCascaderOptions" placeholder="请选择" class="ui-spec-demo-input ui-spec-demo-input--240" />
          </div>
          <div class="ui-spec-visual__sub-title">单选面板(单列 138 × 140 / 三列 412 × 140 · 列宽 136 · 行高 32)</div>
          <div class="ui-spec-visual__cascader-panel" data-size="三列面板 · 412 × 140px">
            <div class="ui-spec-visual__cascader-col" v-for="col in 3" :key="col">
              <div v-for="(row, i) in uiCascaderRows" :key="row[col - 1]" class="ui-spec-visual__cascader-opt" :class="{ 'is-active': i === 1 && col === 2 }">
                {{ row[col - 1] }}
              </div>
            </div>
          </div>
          <div class="ui-spec-visual__note">选中项二次悬停可快捷删除;菜单贴边显示;hover 触发子级直至最后一级</div>
          <div class="ui-spec-visual__sub-title">多选(标签溢出 +N…)</div>
          <div class="ui-spec-visual__box" data-size="多选 · 240 × 32px">
            <ElCascader :options="uiCascaderOptions" :props="{ multiple: true }" placeholder="请选择" class="ui-spec-demo-input ui-spec-demo-input--240" collapse-tags />
          </div>
        </div>

        <!-- 树选择 -->
        <div v-else-if="activeSpecType === 'tree'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">树选择(ElTree)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.tree" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">单选(默认/悬停/激活/选中/二次悬停/禁用)</div>
          <div class="ui-spec-visual__tree" data-size="树节点行高 32px · 层级缩进 20px">
            <ElTree :data="uiTreeData" node-key="id" default-expand-all :indent="20" :props="{ label: 'label', children: 'children' }" highlight-current />
          </div>
          <div class="ui-spec-visual__sub-title">多选(父子联动 · 部分选中)</div>
          <div class="ui-spec-visual__tree" data-size="树节点行高 32px · 层级缩进 20px">
            <ElTree :data="uiTreeData" node-key="id" default-expand-all :indent="20" show-checkbox :props="{ label: 'label', children: 'children' }" />
          </div>
          <div class="ui-spec-visual__note">选父节点默认全选子节点,取消子节点后父节点为「部分选中」;选中项以标签样式显示在选择框中</div>
        </div>

        <!-- 单选/多选框 -->
        <div v-else-if="activeSpecType === 'choice'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">单选框 / 多选框</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.choice" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">单选框(图标 14 × 14)</div>
          <div class="ui-spec-visual__choice-row" data-size="选项间距 30px(横)/ 10px(纵)">
            <span class="ui-spec-visual__radio">未选</span>
            <span class="ui-spec-visual__radio is-checked">可选</span>
            <span class="ui-spec-visual__radio is-disabled">未选失效项</span>
            <span class="ui-spec-visual__radio is-checked is-disabled">已选失效项</span>
            <span class="ui-spec-visual__radio is-hover">hover样式</span>
          </div>
          <div class="ui-spec-visual__sub-title">单选按钮组(默认 / hover / 选中 · 选项 73 × 30)</div>
          <div class="ui-spec-visual__demo-row">
            <div class="ui-spec-visual__choice-chip" data-size="默认 · 73 × 30px">选项一</div>
            <div class="ui-spec-visual__choice-chip is-hover" data-size="hover · 73 × 30px">选项一</div>
            <div class="ui-spec-visual__choice-chip is-active" data-size="选中 · 73 × 30px">选项一</div>
          </div>
          <div class="ui-spec-visual__sub-title">多选框(图标 14 × 14)</div>
          <div class="ui-spec-visual__choice-row" data-size="选项间距 30px(横)/ 10px(纵)">
            <span class="ui-spec-visual__checkbox">未选</span>
            <span class="ui-spec-visual__checkbox is-checked">可选<i class="ui-spec-visual__tick"></i></span>
            <span class="ui-spec-visual__checkbox is-indeterminate">部分选中<i class="ui-spec-visual__bar"></i></span>
            <span class="ui-spec-visual__checkbox is-disabled">未选失效项</span>
            <span class="ui-spec-visual__checkbox is-checked is-disabled">已选失效项<i class="ui-spec-visual__tick"></i></span>
            <span class="ui-spec-visual__checkbox is-hover">hover样式</span>
          </div>
        </div>

        <!-- 标签 -->
        <div v-else-if="activeSpecType === 'tag'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">标签(ElTag)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.tag" :key="d">{{ d }}</p>
          </div>
          <div class="ui-spec-visual__sub-title">基本样式(常规 46×24 / 可关闭 60×24)</div>
          <div class="ui-spec-visual__tags">
            <div class="ui-spec-visual__box" data-size="常规 · 46 × 24px"><ElTag>标签</ElTag></div>
            <div class="ui-spec-visual__box" data-size="可关闭 · 60 × 24px"><ElTag closable>标签</ElTag></div>
            <div class="ui-spec-visual__box" data-size="关闭图标-hover · 60 × 24px"><ElTag closable class="ui-spec-tag-close-hover">标签</ElTag></div>
          </div>
          <div class="ui-spec-visual__sub-title">彩色标签(8 个 · 46×24,不支持选中)</div>
          <div class="ui-spec-visual__tags">
            <div v-for="t in uiTagFunctional" :key="t.hex" class="ui-spec-visual__box" data-size="46 × 24px">
              <ElTag :style="{ background: t.hex, color: '#fff', borderColor: t.hex }">{{ t.label }}</ElTag>
            </div>
          </div>
          <div class="ui-spec-visual__sub-title">主色标签(三套配色 · 主色/次要主色)</div>
          <div v-for="th in uiTagPrimaryThemes" :key="th.name" class="ui-spec-visual__tags">
            <div class="ui-spec-visual__box" data-size="46 × 24px"><ElTag :style="{ background: th.primary, color: '#fff', borderColor: th.primary }">{{ th.name }}·主色</ElTag></div>
            <div class="ui-spec-visual__box" data-size="46 × 24px"><ElTag :style="{ background: th.secondary, color: '#fff', borderColor: th.secondary }">{{ th.name }}·次要主色</ElTag></div>
          </div>
          <div class="ui-spec-visual__sub-title">可选择标签(默认 / 选中 / hover · 46×24)</div>
          <div class="ui-spec-visual__tags">
            <div class="ui-spec-visual__box" data-size="默认 · 46 × 24px"><ElTag>默认状态</ElTag></div>
            <div class="ui-spec-visual__box" data-size="选中 · 46 × 24px"><ElTag type="primary" effect="dark">选中状态</ElTag></div>
            <div class="ui-spec-visual__box" data-size="hover · 46 × 24px"><ElTag class="ui-spec-visual__tag-hover">hover状态</ElTag></div>
          </div>
          <div class="ui-spec-visual__sub-title">不同尺寸(大号 72×28 · 小号 68×24 · 字号 13px)</div>
          <div class="ui-spec-visual__tags">
            <div class="ui-spec-visual__box" data-size="大号 · 72 × 28px"><ElTag size="large">大号标签</ElTag></div>
            <div class="ui-spec-visual__box" data-size="大号(带数量) · 97 × 28px"><ElTag size="large">大号标签(22)</ElTag></div>
            <div class="ui-spec-visual__box" data-size="小号 · 68 × 24px"><ElTag size="small">小号标签</ElTag></div>
            <div class="ui-spec-visual__box" data-size="小号(带数量) · 90 × 24px"><ElTag size="small">小号标签(12)</ElTag></div>
          </div>
          <div class="ui-spec-visual__sub-title">统计标签组件(标签高度 28px · 数量用英文括号)</div>
          <div class="ui-spec-visual__note">PS:标签数量的括号用英文括号</div>
          <div v-for="g in uiStatTagGroups" :key="g.prefix" class="ui-spec-visual__stat-group" data-size="标签 · 高度 28px">
            <span class="ui-spec-visual__stat-prefix">{{ g.prefix }}</span>
            <ElTag
              v-for="t in g.tags"
              :key="t.label"
              :type="t.active ? 'primary' : 'info'"
              :effect="t.active ? 'dark' : 'plain'"
            >{{ t.label }}({{ t.count }})</ElTag>
          </div>
        </div>

        <!-- 表格 -->
        <div v-else-if="activeSpecType === 'table'" class="ui-spec-visual__section">
          <div class="ui-spec-visual__title">表格(ElTable)</div>
          <div class="ui-spec-visual__desc">
            <p v-for="d in uiSpecDescriptions.table" :key="d">{{ d }}</p>
          </div>

          <div class="ui-spec-visual__sub-title">表格规则(8 条)</div>
          <ol class="ui-spec-visual__rules">
            <li>布局：为适应多分辨率的要求，表格默认采用百分比布局。</li>
            <li>表头：表头文本不建议换行显示，表头按业务重要程度及强相关性从左到右排列。</li>
            <li>对齐：基本字段统一左对齐(链接/名称/信息等)，数据类字段居中对齐(序号/时间/操作)。</li>
            <li>固定表头和列：尽量避免横向滚动条，无法避免时冻结主信息列或操作列，其它列滚动。</li>
            <li>排序：数据类列可排序，默认按业务需求排序，通常从新到旧、从大到小；点击上箭头是「升序」、下箭头是「降序」。</li>
            <li>文本：单行文本超长时未显示内容用「…」表示，如「ABABA…」，hover 出现 tips 展示全部信息。</li>
            <li>为空：没有数据显示「暂无数据」居中，仍显示表头，但不显示分页组件。</li>
            <li>操作列：操作列按钮大于 3 个时，采用下拉方式呈现更多操作。</li>
          </ol>

          <div class="ui-spec-visual__sub-title">三套主题(表头 / 内容行文字色)</div>
          <div class="ui-spec-visual__demo-row">
            <div class="ui-spec-visual__box" data-size="表头 14px / 内容行 13px">
              <div class="ui-spec-visual__table-theme">
                <div class="ui-spec-visual__table-theme-name">主题一:紫色</div>
                <div class="ui-spec-visual__table-theme-row"><span class="ui-spec-visual__table-theme-head" style="color:#918DA5">表头 #918DA5</span><span style="color:#2E2B3B">内容行 #2E2B3B</span></div>
              </div>
            </div>
            <div class="ui-spec-visual__box" data-size="表头 14px / 内容行 13px">
              <div class="ui-spec-visual__table-theme">
                <div class="ui-spec-visual__table-theme-name">主题二:绿色</div>
                <div class="ui-spec-visual__table-theme-row"><span class="ui-spec-visual__table-theme-head" style="color:#929393">表头 #929393</span><span style="color:#2E2B3B">内容行 #2E2B3B</span></div>
              </div>
            </div>
            <div class="ui-spec-visual__box" data-size="表头 14px / 内容行 13px">
              <div class="ui-spec-visual__table-theme ui-spec-visual__table-theme--dark">
                <div class="ui-spec-visual__table-theme-name">主题三:蓝色(暗夜)</div>
                <div class="ui-spec-visual__table-theme-row"><span class="ui-spec-visual__table-theme-head" style="color:rgba(255,255,255,.5)">表头 #FFFFFF 50%</span><span style="color:#E1E1E1">内容行 #E1E1E1</span></div>
              </div>
            </div>
          </div>

          <div class="ui-spec-visual__sub-title">基本样式(表头 14px/500 · 内容行 13px · 行高 42px)</div>
          <ElTable :data="uiTableRows">
            <ElTableColumn prop="id" label="序号" width="70" align="center" />
            <ElTableColumn prop="name" label="字段1" />
            <ElTableColumn prop="value" label="字段2" show-overflow-tooltip />
            <ElTableColumn prop="value" label="字段3" show-overflow-tooltip />
            <ElTableColumn label="操作" width="150" fixed="right">
              <template #default>
                <ElButton type="primary" text size="small" class="ui-spec-table-op" title="编辑"><ElIcon :size="14"><Edit /></ElIcon></ElButton>
                <ElButton type="danger" text size="small" class="ui-spec-table-op" title="删除"><ElIcon :size="14"><Delete /></ElIcon></ElButton>
                <ElButton type="primary" text size="small" class="ui-spec-table-op" title="更多"><ElIcon :size="14"><MoreFilled /></ElIcon></ElButton>
              </template>
            </ElTableColumn>
          </ElTable>

          <div class="ui-spec-visual__sub-title">自动省略(字段内容较长自动省略,hover 显示 tips)</div>
          <ElTable :data="uiTableRows">
            <ElTableColumn prop="id" label="序号" width="70" align="center" />
            <ElTableColumn prop="name" label="字段1" />
            <ElTableColumn prop="value" label="字段2(长文本)" show-overflow-tooltip />
          </ElTable>

          <div class="ui-spec-visual__sub-title">固定表头和列(横纵内容过多时可固定)</div>
          <ElTable :data="uiTableRows" height="140">
            <ElTableColumn prop="id" label="序号" width="70" align="center" />
            <ElTableColumn prop="name" label="字段1" />
            <ElTableColumn prop="value" label="字段2" show-overflow-tooltip />
            <ElTableColumn label="操作" width="150" fixed="right">
              <template #default>
                <ElButton type="primary" text size="small" class="ui-spec-table-op" title="编辑"><ElIcon :size="14"><Edit /></ElIcon></ElButton>
                <ElButton type="danger" text size="small" class="ui-spec-table-op" title="删除"><ElIcon :size="14"><Delete /></ElIcon></ElButton>
                <ElButton type="primary" text size="small" class="ui-spec-table-op" title="更多"><ElIcon :size="14"><MoreFilled /></ElIcon></ElButton>
              </template>
            </ElTableColumn>
          </ElTable>

          <div class="ui-spec-visual__sub-title">为空(暂无数据居中,显示表头,不显示分页)</div>
          <ElTable :data="[]" empty-text="暂无数据">
            <ElTableColumn prop="id" label="序号" width="70" align="center" />
            <ElTableColumn prop="name" label="字段1" />
            <ElTableColumn prop="value" label="字段2" />
          </ElTable>

          <div class="ui-spec-visual__sub-title">表头排序(图标三态色 · 三套主题)</div>
          <div class="ui-spec-visual__sort-row">
            <span class="ui-spec-visual__sort-state">紫色 <i class="ui-spec-visual__dot" style="background:#B0AEBE"></i>默认 <i class="ui-spec-visual__dot" style="background:#75718C"></i>hover <i class="ui-spec-visual__dot" style="background:#6954F0"></i>选中</span>
            <span class="ui-spec-visual__sort-state">绿色 <i class="ui-spec-visual__dot" style="background:#A9A9A9"></i>默认 <i class="ui-spec-visual__dot" style="background:#575D5D"></i>hover <i class="ui-spec-visual__dot" style="background:#00AB79"></i>选中</span>
            <span class="ui-spec-visual__sort-state">蓝色 <i class="ui-spec-visual__dot" style="background:#8F929C"></i>默认 <i class="ui-spec-visual__dot" style="background:#3E4560"></i>hover <i class="ui-spec-visual__dot" style="background:#325CD8"></i>选中</span>
          </div>
          <div class="ui-spec-visual__note">未选中 hover 提示「点击升序/点击降序」;选中 hover 提示「取消升序/取消降序」</div>
        </div>

        <!-- 点击框显示尺寸 -->
        <div v-if="sizeTip" class="ui-spec-size-tip" :style="{ left: `${sizeTip.left}px`, top: `${sizeTip.top}px` }">{{ sizeTip.text }}</div>
      </div>
    </div>

    <!-- 文字规范(章节折叠) -->
    <div v-else v-loading="docFullLoading" class="ui-spec-full">
      <div v-for="group in fullDocGroups" :key="group.title" class="ui-spec-full__group">
        <button
          type="button"
          class="ui-spec-full__toggle"
          @click="toggleFull(group.title)"
        >
          <span class="ui-spec-full__toggle-arrow">{{ fullExpanded[group.title] === false ? '▸' : '▾' }}</span>
          {{ group.title }}
        </button>
        <div v-if="fullExpanded[group.title] !== false" class="ui-spec-full__body">
          <pre v-if="group.intro" class="ui-spec-full__intro">{{ group.intro }}</pre>
          <div v-for="sub in group.subs" :key="sub.title" class="ui-spec-full__sub">
            <div class="ui-spec-full__sub-title">{{ sub.title }}</div>
            <pre class="ui-spec-full__pre">{{ sub.content }}</pre>
          </div>
          <div v-if="!group.intro && !group.subs.length" class="ui-spec-full__empty">(本节无内容)</div>
        </div>
      </div>
    </div>
  </ElDialog>
</template>

<style>
/* 全局样式(浮层与高亮作用在 body 下,不能 scoped) */
.ui-spec-inspect {
  outline: 2px dashed var(--el-color-primary, #00ab79) !important;
  outline-offset: 2px;
}

.ui-spec-tip {
  position: fixed;
  z-index: 4000;
  width: 300px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.14);
  /* 纯展示:鼠标事件穿透,不拦截 hover 捕捉 */
  pointer-events: none;
  cursor: default;
  font-size: 12px;
}

.ui-spec-tip__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ui-spec-tip__type {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 11px;
  line-height: 16px;
}

.ui-spec-tip__name {
  font-weight: 600;
  color: var(--el-color-primary);
  font-size: 13px;
}

.ui-spec-tip__section {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.ui-spec-tip__native {
  margin-top: 8px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border-radius: 6px;
  padding: 6px 8px;
}

.ui-spec-tip__specs {
  margin-top: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ui-spec-tip__spec-row {
  display: flex;
  gap: 8px;
  line-height: 1.5;
}

.ui-spec-tip__spec-label {
  flex-shrink: 0;
  width: 48px;
  color: var(--el-text-color-secondary);
}

.ui-spec-tip__spec-value {
  color: var(--el-text-color-regular);
  word-break: break-all;
}

.ui-spec-tip__spec-row--expect {
  margin-top: 2px;
  padding-top: 4px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.ui-spec-tip__spec-row--expect .ui-spec-tip__spec-label {
  color: var(--el-color-primary);
}

.ui-spec-tip__spec-row--expect .ui-spec-tip__spec-value {
  color: var(--el-color-primary);
  font-weight: 600;
}

.ui-spec-tip__summary {
  margin-top: 6px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
}

/* ── 全局全文弹窗 ── */
.ui-spec-full {
  max-height: 65vh;
  overflow: auto;
  padding-right: 4px;
}

.ui-spec-full__group {
  margin-bottom: 4px;
}

.ui-spec-full__toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.ui-spec-full__toggle:hover {
  background: var(--el-color-primary-light-9);
}

.ui-spec-full__toggle-arrow {
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.ui-spec-full__body {
  padding: 4px 8px 8px 18px;
}

.ui-spec-full__intro {
  margin: 0 0 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  font-family: inherit;
}

.ui-spec-full__sub {
  margin-top: 8px;
}

.ui-spec-full__sub-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
  margin-bottom: 4px;
}

.ui-spec-full__pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
  font-family: inherit;
}

.ui-spec-full__empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

/* ── 全文弹窗 Tab 切换 ── */
.ui-spec-full-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding-bottom: 8px;
}

.ui-spec-full-tab {
  padding: 6px 14px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 13px;
  cursor: pointer;
}

.ui-spec-full-tab:hover {
  background: var(--el-fill-color-light);
}

.ui-spec-full-tab.is-active {
  background: var(--el-color-primary);
  color: #fff;
  font-weight: 600;
}

/* ── 可视化规范 ── */
.ui-spec-visual {
  max-height: 65vh;
  overflow: auto;
  padding-right: 4px;
}

.ui-spec-visual__section {
  margin-bottom: 22px;
}

.ui-spec-visual__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 10px;
  padding-left: 8px;
  border-left: 3px solid var(--el-color-primary);
}

.ui-spec-visual__palette {
  margin-bottom: 12px;
}

.ui-spec-visual__palette-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 6px;
}

.ui-spec-visual__swatches {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
}

.ui-spec-visual__swatch {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.ui-spec-visual__swatch-chip {
  width: 40px;
  height: 28px;
  border-radius: 4px;
  border: 1px solid rgba(0, 0, 0, 0.08);
  flex-shrink: 0;
}

.ui-spec-visual__swatch-meta {
  min-width: 0;
}

.ui-spec-visual__swatch-hex {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.ui-spec-visual__swatch-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
}

.ui-spec-visual__font-row {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding: 6px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}

.ui-spec-visual__font-meta {
  flex-shrink: 0;
  width: 190px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ui-spec-visual__font-sample {
  color: var(--el-text-color-primary);
}

.ui-spec-visual__btn-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}

.ui-spec-visual__btn-theme {
  flex-shrink: 0;
  width: 48px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.ui-spec-visual__btn-primary {
  border: none;
  border-radius: 4px;
  padding: 6px 16px;
  color: #fff;
  font-size: 13px;
  cursor: default;
}

.ui-spec-visual__btn-text {
  font-size: 13px;
  letter-spacing: 2px;
}

.ui-spec-visual__btn-states {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ui-spec-visual__dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  margin-right: 2px;
  vertical-align: -2px;
}

.ui-spec-visual__sub-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 14px 0 8px;
}

.ui-spec-visual__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
  align-items: center;
}

.ui-spec-visual__tag {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 18px;
}

.ui-spec-visual__tag--plain {
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  border: 1px solid var(--el-border-color-light);
}

.ui-spec-visual__tag--hover {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  border: 1px solid var(--el-color-primary-light-5);
}

.ui-spec-visual__tag--large {
  padding: 6px 14px;
  font-size: 13px;
  line-height: 20px;
}

.ui-spec-visual__tag-close {
  margin-left: 6px;
  font-style: normal;
  color: var(--el-text-color-secondary);
  cursor: default;
}

.ui-spec-visual__stat-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}

.ui-spec-visual__stat-prefix {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.ui-spec-visual__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.ui-spec-visual__table th,
.ui-spec-visual__table td {
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding: 8px 12px;
  text-align: left;
}

.ui-spec-visual__table th {
  background: var(--el-bg-color);
  color: var(--el-text-color-secondary);
  font-weight: 600;
}

.ui-spec-visual__table td {
  color: var(--el-text-color-regular);
}

.ui-spec-visual__table a {
  color: var(--el-color-primary);
  text-decoration: none;
  margin-right: 8px;
}

.ui-spec-visual__table a.is-danger {
  color: var(--el-color-danger);
}

/* ── 图表颜色 ── */
.ui-spec-visual__chart-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ui-spec-visual__chart-swatch {
  width: 92px;
  text-align: center;
}

.ui-spec-visual__chart-chip {
  height: 28px;
  border-radius: 4px;
  border: 1px solid rgba(0, 0, 0, 0.08);
}

.ui-spec-visual__chart-hex {
  margin-top: 3px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

/* ── 单选框/多选框(设计稿:横向间距 30px · 纵向间距 10px) ── */
.ui-spec-visual__choice-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 30px;
  margin-bottom: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.ui-spec-visual__radio::before,
.ui-spec-visual__checkbox::before {
  display: inline-block;
  width: 14px;
  height: 14px;
  margin-right: 6px;
  vertical-align: -2px;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  content: '';
}

.ui-spec-visual__radio::before {
  border-radius: 50%;
}

.ui-spec-visual__checkbox::before {
  border-radius: 2px;
}

.ui-spec-visual__radio.is-checked::before {
  border-color: var(--el-color-primary);
  background: radial-gradient(circle, var(--el-color-primary) 0 3px, var(--el-bg-color) 3px 5px);
}

.ui-spec-visual__checkbox.is-checked::before {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
}

.ui-spec-visual__checkbox.is-indeterminate::before {
  border-color: var(--el-color-primary);
  background: var(--el-bg-color);
}

.ui-spec-visual__radio.is-hover::before,
.ui-spec-visual__checkbox.is-hover::before {
  border-color: var(--el-color-primary);
}

.ui-spec-visual__radio.is-disabled,
.ui-spec-visual__checkbox.is-disabled {
  color: var(--el-text-color-placeholder);
}

.ui-spec-visual__radio.is-disabled::before,
.ui-spec-visual__checkbox.is-disabled::before {
  border-color: var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
}

/* 已选失效项(设计稿:灰底灰框 · 单选灰点 8×8 / 多选灰勾) */
.ui-spec-visual__radio.is-checked.is-disabled::before {
  border-color: var(--el-border-color-lighter);
  background: radial-gradient(circle, #b2b1b9 0 4px, var(--el-fill-color-light) 4px 5.5px);
}

.ui-spec-visual__checkbox.is-checked.is-disabled::before {
  border-color: var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
}

/* 选中勾 / 部分选中横杠(设计稿:勾 8×6 · 横杠 8×2,定位相对框) */
.ui-spec-visual__radio,
.ui-spec-visual__checkbox {
  position: relative;
}

.ui-spec-visual__tick {
  position: absolute;
  left: 5px;
  top: 3px;
  width: 4px;
  height: 8px;
  border-right: 1.5px solid #fff;
  border-bottom: 1.5px solid #fff;
  transform: rotate(45deg);
  pointer-events: none;
}

.ui-spec-visual__checkbox.is-disabled .ui-spec-visual__tick {
  border-color: #b2b1b9;
}

.ui-spec-visual__bar {
  position: absolute;
  left: 3px;
  top: 6px;
  width: 8px;
  height: 2px;
  background: var(--el-color-primary);
  pointer-events: none;
}

.ui-spec-visual__note {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* ── 树选择(设计稿:节点行高 32 · 字号 13 · 缩进 20) ── */
.ui-spec-visual__tree {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 8px;
}

/* EP 在 .el-tree 根上声明 --el-tree-node-content-height:26px 与字号 14px,需同层高优先级覆写 */
.ui-spec-visual__tree .el-tree {
  --el-tree-node-content-height: 32px;
  font-size: 13px;
}

/* 节点标签经 ElText 渲染,自带 14px,需覆写为设计稿 13px */
.ui-spec-visual__tree .el-tree .el-text {
  font-size: 13px;
}

.ui-spec-visual__tree-node {
  font-size: 13px;
  line-height: 26px;
  color: var(--el-text-color-regular);
}

.ui-spec-visual__tree-node--child {
  padding-left: 22px;
}

.ui-spec-visual__tree-node--grand {
  padding-left: 44px;
}

.ui-spec-visual__tree-node.is-selected {
  color: var(--el-color-primary);
  font-weight: 600;
}

/* ── 级联选择 ── */
.ui-spec-visual__cascader {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 8px;
}

.ui-spec-visual__cascader-input {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 5px 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  margin-bottom: 8px;
}

.ui-spec-visual__cascader-clear {
  color: var(--el-text-color-placeholder);
  font-style: normal;
}

/* 级联面板(设计稿:三列 412×140 · 列宽 136 · 行高 32) */
.ui-spec-visual__cascader-panel {
  box-sizing: border-box;
  display: flex;
  width: 412px;
  height: 140px;
  padding: 6px 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  overflow: hidden;
}

.ui-spec-visual__cascader-col {
  flex: none;
  width: 136px;
  min-width: 0;
  border-right: 1px solid var(--el-border-color-lighter);
}

.ui-spec-visual__cascader-col:last-child {
  border-right: none;
}

.ui-spec-visual__cascader-opt {
  height: 32px;
  padding: 0 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 32px;
}

.ui-spec-visual__cascader-opt.is-active {
  color: var(--el-color-primary);
  font-weight: 600;
  background: var(--el-color-primary-light-9);
}

.ui-spec-visual__cascader-opt.is-disabled {
  color: var(--el-text-color-placeholder);
}

/* ── 可视化规范:左右布局 ── */
.ui-spec-visual-layout {
  display: flex;
  gap: 12px;
  height: 65vh;
  min-height: 380px;
}

.ui-spec-visual-nav {
  flex-shrink: 0;
  width: 132px;
  border-right: 1px solid var(--el-border-color-lighter);
  padding-right: 8px;
  overflow-y: auto;
}

.ui-spec-visual-nav__item {
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  line-height: 1.4;
}

.ui-spec-visual-nav__item:hover {
  background: var(--el-fill-color-light);
}

.ui-spec-visual-nav__item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.ui-spec-visual-content {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding-right: 4px;
}

/* ── 可视化 demo 元素 ── */
.ui-spec-visual__demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.ui-spec-visual__demo-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.ui-spec-demo-input {
  width: 260px;
}

.ui-spec-demo-input--240 {
  width: 240px;
}

.ui-spec-demo-input--wide {
  width: 320px;
}

.ui-spec-demo-input--error .el-input__wrapper {
  box-shadow: 0 0 0 1px var(--el-color-danger) inset;
}

.ui-spec-error-tip {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-color-danger);
}

.ui-spec-visual__rules {
  margin: 0 0 8px;
  padding-left: 20px;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
}

.ui-spec-visual__sort-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}

.ui-spec-visual__sort-state {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* ── 类型文字描述 ── */
.ui-spec-visual__desc {
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
}

.ui-spec-visual__desc p {
  margin: 0 0 4px;
}

.ui-spec-visual__desc p:last-child {
  margin-bottom: 0;
}

/* ── 字体堆栈与字重 ── */
.ui-spec-visual__font-stack {
  margin: 0 0 8px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  word-break: break-all;
  font-family: inherit;
}

.ui-spec-visual__font-weight {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 90px;
  padding: 10px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.ui-spec-visual__font-weight-name {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ui-spec-visual__font-weight-sample {
  font-size: 28px;
  line-height: 1.2;
  color: var(--el-text-color-primary);
}

.ui-spec-visual__font-weight-code {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

/* ── 点击显示尺寸 ── */
.ui-spec-visual__box {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  cursor: pointer;
}

.ui-spec-visual__box:hover .ui-spec-visual__size-label {
  color: var(--el-color-primary);
}

.ui-spec-visual__size-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  line-height: 1.3;
}

.ui-spec-size-tip {
  position: fixed;
  z-index: 5000;
  padding: 3px 8px;
  border-radius: 4px;
  background: rgba(20, 20, 30, 0.82);
  color: #fff;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
  transform: translate(-50%, -100%);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

/* ── 按钮交互状态 ── */
.ui-spec-visual__state-block {
  margin-bottom: 10px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.ui-spec-visual__state-theme {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.ui-spec-visual__state-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.ui-spec-visual__state-row:last-child {
  margin-bottom: 0;
}

.ui-spec-visual__state-kind {
  flex-shrink: 0;
  width: 56px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 按钮交互状态 chip(设计稿按钮 84×32 · 圆角 6) */
.ui-spec-visual__btn-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 84px;
  height: 32px;
  gap: 4px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 12px;
  color: #fff;
}

.ui-spec-visual__btn-chip--plain {
  background: transparent;
}

.ui-spec-visual__btn-chip--text {
  background: transparent;
  border: none;
}

.ui-spec-visual__state-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
}

/* ── 下拉框面板(设计稿:面板 260×170 · 选项 250×30) ── */
.ui-spec-visual__select-panel {
  box-sizing: border-box;
  width: 260px;
  height: 170px;
  padding: 10px 5px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 8px;
  cursor: pointer;
}

.ui-spec-visual__select-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.ui-spec-visual__select-opt.is-hover {
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.ui-spec-visual__select-opt.is-disabled {
  color: var(--el-text-color-placeholder);
}

.ui-spec-visual__select-opt-tag {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.ui-spec-visual__opt-idx {
  margin-left: auto;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

/* ── 单选按钮组 chips(设计稿:73×30) ── */
.ui-spec-visual__choice-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 73px;
  height: 30px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
}

.ui-spec-visual__choice-chip.is-hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}

.ui-spec-visual__choice-chip.is-active {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}

/* ── 标签关闭图标 hover ── */
.ui-spec-tag-close-hover .el-tag__close {
  color: var(--el-color-primary);
}

/* ── 表格三套主题 ── */
.ui-spec-visual__table-theme {
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
}

.ui-spec-visual__table-theme--dark {
  background: #1F283A;
  border-color: #373D4E;
}

.ui-spec-visual__table-theme-name {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.ui-spec-visual__table-theme--dark .ui-spec-visual__table-theme-name {
  color: #fff;
}

.ui-spec-visual__table-theme-row {
  display: flex;
  gap: 12px;
  font-size: 12px;
}

.ui-spec-visual__table-theme-head {
  font-weight: 600;
}

/* ── 可视化标签尺寸覆盖(全局 .el-tag 高 20px,设计稿为 24/28px) ── */
.ui-spec-visual__tags .el-tag {
  height: 24px;
  font-size: 13px;
}

.ui-spec-visual__tags .el-tag--large {
  height: 28px;
}

.ui-spec-visual__tags .el-tag--small {
  height: 24px;
}

/* 普通标签(设计稿:白底 · 浅边框 · 深字) */
.ui-spec-visual__tags .el-tag:not(.el-tag--primary) {
  background: #fff;
  border-color: var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
}

/* hover 态(设计稿:浅底 · 深字) */
.ui-spec-visual__tags .el-tag.ui-spec-visual__tag-hover {
  background: var(--el-fill-color-light);
  border-color: var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
}

/* 统计标签组件(标签组件画板:高度 28px · 白底浅边框深字,选中主色) */
.ui-spec-visual__stat-group .el-tag {
  height: 28px;
  font-size: 13px;
}

.ui-spec-visual__stat-group .el-tag--plain {
  background: #fff;
  border-color: var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
}

/* 下拉/级联多选内部的选中标签(设计稿:24px) */
.ui-spec-visual__box .el-select .el-tag,
.ui-spec-visual__box .el-cascader .el-tag {
  height: 24px;
}

/* ── 可视化表格尺寸(设计稿:表头 14/500 · 内容 13 · 行高 42) ── */
.ui-spec-visual__section .el-table {
  font-size: 13px;
}

.ui-spec-visual__section .el-table .cell {
  line-height: 42px;
}

.ui-spec-visual__section .el-table .el-table__cell {
  height: 42px;
  padding: 0;
}

.ui-spec-visual__section .el-table th .cell {
  font-size: 14px;
  font-weight: 500;
}

/* 表格操作列纯图标按钮(紧凑排布,不换行) */
.ui-spec-table-op {
  padding: 0 5px;
  margin-left: 0;
}

.ui-spec-table-op + .ui-spec-table-op {
  margin-left: 8px;
}
</style>
