/**
 * UI 规范校验(Inspector)元素映射表。
 * - selector: CSS 选择器,数组顺序即匹配优先级(更具体的放前面)。
 * - section: 对应「中心组件UI规范.md」中的章节标题(### 或 ## 级,不含 # 前缀)。
 * - type: 稳定元素类型标识(浮层展示,便于按类型全局查找/替换)。
 * - epNative: 纯 Element Plus 组件,浮层仅显示名称+章节,不做像素标注。
 * - textKind: 文字类型标签(存在时浮层实时标注文字颜色/字号/字重/字体)。
 * 文档变更(改标题)时必须同步更新此处 section。
 */

export interface UiSpecRule {
  /** CSS 选择器(支持后代选择器) */
  selector: string;
  /** 元素名称(浮层展示) */
  name: string;
  /** 对应规范文档章节标题 */
  section: string;
  /** 浮层一句话摘要 */
  summary: string;
  /** 稳定元素类型标识 */
  type: string;
  /** 纯 EP 组件:不做像素标注 */
  epNative?: boolean;
  /** 文字类型标签(有文字的定制元素) */
  textKind?: string;
  /** 双档规范期望值(浅色/深色主题),浮层按当前主题展示 */
  expect?: { light: string; dark: string };
}

export const UI_SPEC_RULES: UiSpecRule[] = [
  // ── 表格操作列按钮(置于 .el-button 之前) ──
  {
    selector: '.el-table .op-cell .el-button, .el-table .op-column .el-button',
    name: '行内操作按钮',
    section: '3.1 按钮',
    summary: '文字按钮:普通 primary / 撤销 warning / 执行 success / 删除 danger;size=small;纯图标必带 tooltip。',
    type: 'op-button',
    textKind: '操作按钮文字',
  },
  // ── 统计标签(置于 .el-tag 之前) ──
  {
    selector: '.el-tag.stat-chip',
    name: '筛选统计标签',
    section: '3.7 标签',
    summary: '未选中 info+plain,选中语义色+dark,禁用 opacity 0.55;数量英文括号。',
    type: 'stat-chip',
    textKind: '标签文字',
    expect: {
      light: '未选中 info+plain / 选中语义色+dark / 禁用 opacity 0.55',
      dark: '未选中深色 info+plain / 选中语义色亮阶+dark',
    },
  },
  // ── 树数量徽标 ──
  {
    selector: '.dt3d-node-count, .line-tree-node__count',
    name: '树数量徽标',
    section: '3.7 标签',
    summary: '设备树 12px / placeholder 色;专线树 11px / secondary 色。',
    type: 'tree-count-badge',
    textKind: '数量文字',
    expect: {
      light: '设备树 12px #a8abb2 / 专线树 11px #909399',
      dark: '设备树 12px #8b949e / 专线树 11px #8b949e',
    },
  },
  {
    selector: '.dt3d-node-badge',
    name: '树胶囊徽标',
    section: '3.7 标签',
    summary: '高 18px、圆角 999px;备份变体 warning 浅底 + warning 字。',
    type: 'tree-badge',
    textKind: '徽标文字',
    expect: {
      light: 'warning 浅底(light-9) + warning 字 #FF8B37',
      dark: 'warning 深底(混 #1f283a) + warning 字亮阶',
    },
  },
  // ── 表格 ──
  {
    selector: '.el-table th.el-table__cell',
    name: '表头单元格',
    section: '3.2 表格',
    summary: '白底、文字 #909399、字重 600、高度 40px;含默认列宽标注。',
    type: 'table-header-cell',
    textKind: '表头文字',
    expect: {
      light: '底 #ffffff · 文字 #909399 · 字重 600 · 高 40px',
      dark: '底 #1f283a · 文字 #8b949e · 字重 600 · 高 40px',
    },
  },
  {
    selector: '.el-table td.el-table__cell',
    name: '内容单元格',
    section: '3.2 表格',
    summary: '文字 13px;紧凑模式上下 padding 4px、line-height 1.3;含列宽标注。',
    type: 'table-cell',
    textKind: '内容文字',
    expect: {
      light: '文字 #606266 · 13px',
      dark: '文字 #b7b5bf · 13px',
    },
  },
  // ── 策略信息列(名称/ID 行、策略组、设备名分层颜色,置于内容单元格之前) ──
  {
    selector: '.policy-id-name-line',
    name: '策略名称/ID',
    section: '3.2 表格',
    summary: '策略信息列首行:策略ID｜策略名称,文字 #606266(比下方策略组/设备名深),点击打开详情。',
    type: 'policy-name-id',
    textKind: '名称ID文字',
    expect: {
      light: '12px · 字重 400 · 文字 #606266 · hover 主色',
      dark: '12px · 字重 400 · 文字 #b7b5bf · hover 主色',
    },
  },
  {
    selector: '.policy-group-name',
    name: '策略组',
    section: '3.2 表格',
    summary: '策略信息列第二行:策略组名称,文字 #909399(次要色),12px。',
    type: 'policy-group',
    textKind: '策略组文字',
    expect: {
      light: '12px · 文字 #909399',
      dark: '12px · 文字 #8b949e',
    },
  },
  {
    selector: '.policy-device-link',
    name: '设备名',
    section: '3.2 表格',
    summary: '策略信息列第三行:防火墙名称(含虚系统后缀),文字 #909399,12px;hover 主色下划线。',
    type: 'policy-device',
    textKind: '设备名文字',
    expect: {
      light: '12px · 文字 #909399 · hover 主色下划线',
      dark: '12px · 文字 #8b949e · hover 主色下划线',
    },
  },
  {
    selector: '.el-table',
    name: '标准列表表格',
    section: '3.2 表格',
    summary: '包裹 .policy-table-container;表头 40px;hover #f5f7fa;操作列固定右侧。',
    type: 'data-table',
  },
  {
    selector: '.policy-table-container',
    name: '表格容器',
    section: '3.2 表格',
    summary: '弹性铺满、表格内部滚动、横向滚动始终可用。',
    type: 'table-container',
  },
  {
    selector: '.table-toolbar',
    name: '列表工具栏',
    section: '3.2 表格',
    summary: 'gap 8px,右侧操作组 .table-toolbar__right 右对齐。',
    type: 'table-toolbar',
  },
  {
    selector: '.el-pagination',
    name: '分页器',
    section: '3.2 表格',
    summary: '.table-pagination 右对齐,固定在表格底部。',
    type: 'pagination',
    epNative: true,
  },
  // ── 树 ──
  {
    selector: '.el-tree-node__content',
    name: '树节点',
    section: '3.3 树',
    summary: '高 26px(专线树 32px)、缩进 18px、hover #f5f7fa、选中主色浅底。',
    type: 'tree-node',
    textKind: '树节点文字',
    expect: {
      light: '高 26px(专线 32px) · hover #f5f7fa · 选中主色浅底',
      dark: '高 26px(专线 32px) · hover #20273c · 选中主色深底',
    },
  },
  {
    selector: '.el-tree',
    name: '树',
    section: '3.3 树',
    summary: '单选 highlight-current;复选 show-checkbox 去重;右键菜单两套。',
    type: 'el-tree',
    epNative: true,
  },
  // ── 弹窗/抽屉 ──
  {
    selector: '.el-dialog',
    name: '弹窗',
    section: '3.5 弹窗与抽屉',
    summary: '宽度按 11 档(400~960px);footer 取消(左)+确定(右)。',
    type: 'el-dialog',
    epNative: true,
  },
  {
    selector: '.el-drawer',
    name: '抽屉',
    section: '3.5 弹窗与抽屉',
    summary: '详情面板与告警类;告警抽屉浅底 #fafafa。',
    type: 'el-drawer',
    epNative: true,
  },
  // ── 表单 ──
  {
    selector: '.el-input, .el-textarea',
    name: '输入框',
    section: '3.4 表单与输入',
    summary: '输入字符 13px;占位符 #B7B5BF;占位「请输入/请输入XX」。',
    type: 'el-input',
    epNative: true,
  },
  {
    selector: '.el-select',
    name: '下拉选择',
    section: '3.4 表单与输入',
    summary: '占位「请选择」;多选溢出 +N;选中项主色 500;贴边显示。',
    type: 'el-select',
    epNative: true,
  },
  {
    selector: '.el-cascader',
    name: '级联选择',
    section: '3.4 表单与输入',
    summary: '单选最多 8 项滚动;hover 触发子级;二次悬停快捷删除;多选溢出「…」。',
    type: 'el-cascader',
    epNative: true,
  },
  {
    selector: '.el-radio, .el-radio-group',
    name: '单选框',
    section: '3.4 表单与输入',
    summary: '横向间距 30px、纵向 10px;选中项文字主色。',
    type: 'el-radio',
    epNative: true,
  },
  {
    selector: '.el-checkbox, .el-checkbox-group',
    name: '多选框',
    section: '3.4 表单与输入',
    summary: '横向间距 30px、纵向 10px;支持部分选中。',
    type: 'el-checkbox',
    epNative: true,
  },
  {
    selector: '.el-form-item',
    name: '表单项',
    section: '3.4 表单与输入',
    summary: 'label-width 70~124px 选档;弹窗紧凑表单 size=small。',
    type: 'el-form-item',
    epNative: true,
  },
  // ── 按钮/标签/图标 ──
  {
    selector: '.el-button',
    name: '按钮',
    section: '3.1 按钮',
    summary: '一视图仅一个 primary;工具栏 size=small;提交带 loading。',
    type: 'el-button',
    epNative: true,
  },
  // ── 策略评分标签（置于 .el-tag 之前，更具体优先） ──
  {
    selector: '.policy-score-tag',
    name: '策略评分标签',
    section: '3.7 标签',
    summary: '评分四档：高 #BC0004 / 中 #FA3F3F / 低 #FF8B37 / 无 #4DC274；浅底（主色 10%）+ 主色字；点击打开评分报告。',
    type: 'score-tag',
    textKind: '评分文字',
    expect: {
      light: '13px · 高 20px · 浅底(主色 10%) + 主色字 · 高 #BC0004 / 中 #FA3F3F / 低 #FF8B37 / 无 #4DC274',
      dark: '13px · 高 20px · 浅底(主色 10%) + 主色字 · 四档色与浅色一致',
    },
  },
  {
    selector: '.el-tag',
    name: '标签',
    section: '3.7 标签',
    summary: '13px、高 20px、圆角 4px;状态→type 语义映射见 3.7。',
    type: 'el-tag',
    textKind: '标签文字',
    expect: {
      light: '13px · 高 20px · 圆角 4px · 状态语义色(浅阶)',
      dark: '13px · 高 20px · 圆角 4px · 状态语义色(深色映射)',
    },
  },
  {
    selector: '.el-icon, .app-icon',
    name: '图标',
    section: '3.8 图标',
    summary: 'iconfont + AppIcon 引用;:size 传参;默认继承文字色;纯图标操作必带 tooltip。',
    type: 'icon',
    epNative: true,
  },
  // ── 空态 ──
  {
    selector: '.el-empty',
    name: '空态',
    section: '3.9 空态与加载',
    summary: 'image-size 60/80/120;表格空态用 #empty 插槽 + .table-empty。',
    type: 'el-empty',
    epNative: true,
  },
  // ── 检索与筛选区(安全策略/命中分析,引擎式检索,自定义元素) ──
  {
    selector: '.search-bar',
    name: '检索栏(引擎式)',
    section: '2. 页面布局骨架(平台级)',
    summary: '搜索引擎风格检索条:普通/高级模式切换、单输入框+图标;条件区卡片化。',
    type: 'search-bar',
  },
  {
    selector: '.search-input--engine',
    name: '检索输入框外壳',
    section: '2. 页面布局骨架(平台级)',
    summary: '对齐 large .el-input__wrapper 皮肤;左侧嵌入模式切换图标。',
    type: 'search-input-shell',
    textKind: '输入文字',
  },
  {
    selector: '.adv-inline-chip',
    name: '高级检索条件标签',
    section: '3.7 标签',
    summary: '字段/操作符/值/连接词/括号分色 chip;可点击编辑、可移除。',
    type: 'adv-chip',
    textKind: '条件文字',
  },
  {
    selector: '.adv-inline-input',
    name: '高级检索输入框',
    section: '2. 页面布局骨架(平台级)',
    summary: '无边框内嵌输入,跟随命令阶段显示建议列表。',
    type: 'adv-inline-input',
    textKind: '输入文字',
  },
  {
    selector: '.adv-inline-option',
    name: '高级检索建议项',
    section: '2. 页面布局骨架(平台级)',
    summary: '命令/字段/操作符/值下拉选项,选中项高亮。',
    type: 'adv-option',
    textKind: '选项文字',
  },
  {
    selector: '.common-searches',
    name: '收藏条件区',
    section: '2. 页面布局骨架(平台级)',
    summary: '「收藏条件:」+ 可点击/可关闭标签。',
    type: 'common-searches',
  },
  {
    selector: '.tag-stats-section',
    name: '筛选与标签统计区',
    section: '2. 页面布局骨架(平台级)',
    summary: '筛选类别标签(单选)+ 标签统计;popover 浮窗选样式。',
    type: 'filter-stats-section',
  },
  {
    selector: '.stat-tab',
    name: '筛选类别标签',
    section: '2. 页面布局骨架(平台级)',
    summary: '点击弹出 340px 筛选浮窗;选中后显示子项名称+叉。',
    type: 'filter-tab',
    textKind: '标签文字',
  },
  {
    selector: '.tag-title',
    name: '区域标题',
    section: '2. 页面布局骨架(平台级)',
    summary: '「筛选」分区标题。',
    type: 'section-title',
    textKind: '标题文字',
  },
  // ── 筛选面板 ──
  {
    selector: '.tag-panel',
    name: '筛选标签面板',
    section: '3.7 标签',
    summary: 'background-soft 底、圆角 8px、内边距 10px 14px。',
    type: 'tag-panel',
    expect: {
      light: 'background-soft #f4f6f8 · 圆角 8px · 内边距 10px 14px',
      dark: 'background-soft #20273c · 圆角 8px · 内边距 10px 14px',
    },
  },
];
