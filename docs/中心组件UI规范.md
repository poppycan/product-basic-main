# 重点组件UI规范

> **定位**:平台前端统一交互与样式基线。组件库为 Element Plus(^2.13.1)；图标统一使用 iconfont(见 3.8)。
> **设计基准**:`UI规范/UI规范-更新/index.html`(MeaXure 导出,11 个画板:字体/颜色/按钮/输入框/下拉框/级联选择/树选择/单选框多选框/表格/标签/标签组件)。**全部页面以本设计稿为准实现**,本文档负责把设计稿翻译为 Element Plus 落地规范。
> **写作原则**:设计稿定义的色值/字号/规则优先;Element Plus 默认样式补充;本文档只写「设计基准」「平台覆盖值」「统一交互规则」「组件选择标准」。

---

## 0. 适用范围与引用约定

- 所有页面与组件以 Element Plus 默认主题为基线,样式优先直接调用 EP 组件与属性,少写自定义 CSS。
- **全部颜色必须引用 CSS 变量,禁止硬编码色值**(深浅主题切换依赖变量)。
- 所有页面/组件必须适配浅色、深色双主题。
- 页面生成遵循 `docs/页面UI规范.md`(页头 + 说明 icon、文档映射、doc:sync 门禁等)。
- 交互统一的是「模式」:什么场景用哪个组件、按钮层级、弹窗档位、二次确认——这是本文档的重心。

---

## 1. 主题与色板(平台级覆盖)

### 1.1 主色体系

平台主色**可切换**,不是固定单一色值。设计稿定义三套配色(与 `src/config/theme.ts` 完全一致):

| 配色 | 主色 | 次要主色 | hover 背景 | 页面背景 | 说明 |
|---|---|---|---|---|---|
| 清新绿(默认) | `#00AB79` | `#66CFB0` | `#ECF7F5` | `#F1F5F7` | 浅色主题 |
| 星空紫 | `#6954F0` | `#9588EA` | `#F1EFFB` | `#F6F5FD` | 浅色主题 |
| 深海蓝 | `#325CD8` | `#5574CD` | `#1E2949` | `#1F283A` | 暗色主题(中性色取暗色档) |

每套配色的完整 14 色体系(设计稿「颜色」画板):

| 编号 | 紫 | 绿 | 蓝 | 用途 |
|---|---|---|---|---|
| 1 | #6954F0 | #00AB79 | #325CD8 | 主色/重要按钮、文本 hover、重要文字提示 |
| 2 | #9588EA | #66CFB0 | #5574CD | 次要主色/其他次要提示 |
| 3 | #F1EFFB | #ECF7F5 | #1E2949 | 某些元素 hover 的背景色 |
| 4 | #BC0004 | #BC0004 | #BC0004 | 高风险标签(策略评分「高」档,唯一保留使用) |
| 5 | #FA3F3F | #FA3F3F | #FA3F3F | 错误提示、删除按钮、风险操作警告、警示、次重要标签 |
| 6 | #FF8B37 | #FF8B37 | #FF8B37 | 功能色3/警示、次次重要标签 |
| 7 | #FFD757 | #FFD757 | #FFD757 | 功能色4/警示、标签 |
| 8 | #4DC274 | #4DC274 | #4DC274 | 功能色5/成功提示、完成状态图标 |
| 9 | #2E2B3B | #212121 | #D5D3E0 | 中性色1/标题文字、重要文字 |
| 10 | #4A4759 | #3F3F3F | #B7B5BF | 中性色2/常规正文文字 |
| 11 | #5F5C70 | #747474 | #5F5C70 | 中性色3/次要文字 |
| 12 | #9793B0 | #ACACAC | #757289 | 中性色4/占位文字、提示文字、禁用文字 |
| 13 | #E9E6F9 | #F0F0F0 | #373D4E | 中性色5/分割线、输入框、次要按钮边框 |
| 14 | #F6F5FD | #F1F5F7 | #1F283A | 中性色6/页面背景色 |

- 功能色(4~8)三套配色共用同一组色值;中性色(9~14)随配色与明暗变化。
- **图表颜色**:主色 10 个(#4880F3、#12E4CA、#5F6E94、#FFBE10、#F35C3C、#4DCDF3、#9466EF、#FF9833、#0AB3A3、#FF8EC2)+ 扩展色 10 个(#A3BCF1、#BAE8E2、#B0B6C6、#FCE6AA、#FFBEB1、#BAEFFF、#D5C2F9、#FCD0A6、#99D9D3、#FFE0ED),用于图表数据系列配色。

运行时由 `src/stores/app.ts` 的 `applyTheme` 注入以下变量,主色浅色阶自动生成、随主色联动:

- `--primary-color` / `--primary-color-rgb`
- `--el-color-primary` / `--el-color-primary-dark-2` / `--el-color-primary-light-3 / -5 / -7 / -8 / -9`

**使用规则(必读)**:

- 主操作按钮、链接、选中态、激活态、高亮文字 → `var(--el-color-primary)` 或 `var(--primary-color)`。
- 选中底色、浅色标签底、浅底高亮 → `--el-color-primary-light-9`;较深浅底 → `-light-8`;hover 主色变浅 → `-light-3`。
- 半透明阴影 → `rgba(var(--primary-color-rgb), 0.12)` 等。
- **禁止**出现 `#1890FF` / `#E6F7FF` 等 Ant Design 蓝色板残留。

### 1.2 深浅双主题

- 主题切换通过 `[data-theme='dark']` 生效(`src/styles/theme.css`),背景/文字/边框/导航色全部变量化。
- 特殊情况允许强制浅色:列设置、排序设置浮窗(`.el-popper.is-light.column-setting-popper / .sort-setting-popper` 在 `src/styles/index.css` 已强制白底)。

### 1.3 CSS 变量语义映射表

| 变量 | 浅色值 | 用途 |
|---|---|---|
| `--primary-color` | `#00AB79` | 主色(见 1.1) |
| `--primary-color-rgb` | `0,171,121` | rgba() 阴影 |
| `--color-background` | `#ffffff` | 页面底色 |
| `--color-background-soft` | `#f4f6f8` | 分区面板底(检索/筛选/tag-panel) |
| `--color-surface` | `#ffffff` | 卡片表面 |
| `--color-text` | `#111d29` | 页面级正文 |
| `--color-text-secondary` | `#4b5563` | 页面级次级文字 |
| `--color-border` | `#e5e7eb` | 页面级边框 |
| `--color-side-nav` / `-text` | `#0f2936` / `#ffffff` | 侧边导航 |
| `--el-text-color-primary` | `#303133` | 组件正文 |
| `--el-text-color-regular` | `#606266` | 表格内容、常规文字 |
| `--el-text-color-secondary` | `#909399` | 表头文字、次级标签、数量徽标 |
| `--el-text-color-placeholder` | `#a8abb2` | 输入占位符、空态文字、图标默认色 |
| `--el-border-color` | `#dcdfe6` | 组件边框 |
| `--el-border-color-light` | `#e4e7ed` | 浅边框(右键菜单等) |
| `--el-border-color-lighter` | `#ebeef5` | 更浅边框(分区面板等) |
| `--el-fill-color-light` | `#f5f7fa` | hover 底色(表格行/树节点/菜单项) |
| `--el-bg-color` / `-overlay` | `#ffffff` | 组件背景 |
| `--el-color-success` | `#4DC274`(规范功能色5) | 成功/完成状态 |
| `--el-color-warning` | `#FF8B37`(规范功能色3) | 警告/警示 |
| `--el-color-danger` | `#FA3F3F`(规范功能色2) | 错误/删除/风险操作 |
| `--el-color-error` | `#FA3F3F`(规范功能色2) | 表单校验错误 |
| `--el-color-info` | 中性色3(#5F5C70 / #747474) | 中性/未知 |

> 落地要求:用 `applyTheme` 或全局变量按上表覆盖 EP 语义色,使 `ElTag/ElMessage/ElButton` 的 success/warning/danger 与设计稿一致;`#BC0004` 仅保留用于高风险标签(策略评分「高」档)。

### 1.4 字体

- 应用级字体栈 `--font-family-base`:`system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', 'PingFang SC', Roboto, Arial, 'Noto Sans', sans-serif`(与设计稿「字体」画板完全一致)。
- EP 组件字体 `--el-font-family`:`"Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "微软雅黑", Arial, sans-serif`。
- **字重**:regular(常规)= 400、medium(中黑)= 500,一般只用这两档。

**字号与行高配对(设计稿,全平台唯一基准)**:

| 字号 | 行高 | 用于 |
|---|---|---|
| 12px | 18px | 辅助文字 |
| 13px | 20px | 正文(小) |
| 14px | 22px | 正文 |
| 16px | 24px | 小标题 |
| 18px | 26px | 标题 |
| 20px | 28px | 主标题 |
| 24px | 32px | 超大标题 |

- 表格单元格紧凑模式 `line-height: 1.3`、多行单元格 1.35(平台覆盖,见 3.2)。

### 1.5 文字类型规格表(颜色/字号/字重)

| 文字类型 | 颜色 | 字号 | 字重 |
|---|---|---|---|
| 页面正文 | 中性色2 `#4A4759`(紫)/ `#3F3F3F`(绿) | 14px | 400 |
| 标题文字 | 中性色1 `#2E2B3B`(紫)/ `#212121`(绿) | 16~24px | 500 |
| 表头文字 | 14px | **500**(设计稿);EP 落地 600 | 随主题(紫 #918DA5 / 绿 #929393) |
| 表格内容文字 | 13px | 400 | 紫主题 #2E2B3B(中性色1) |
| 输入框输入字符 | 13~14px | 400 | 常规正文色 `#4A4659` |
| 占位符文本(输入框/下拉) | `#B7B5BF`(设计稿)/ `--el-input-placeholder-color` | 13px | 400 |
| 次要文字 | 中性色3 #5F5C70(紫)/ #747474(绿) | 12~13px | 400 |
| 占位/提示/禁用文字 | 中性色4 #9793B0(紫)/ #ACACAC(绿) | 12~13px | 400 |
| 报错提示文字 | `#EC3736` | 12px | 400 |
| 选中/高亮文字 | `var(--el-color-primary)`(随主色) | 同正文 | 500 |

- 字体:页面级用 `--font-family-base`,EP 组件内用 `--el-font-family`(见 1.4)。
- 字号/行高严格按 1.4 配对表;文字色一律走变量(中性色 1~4 按当前配色切换),禁止 Ant 蓝色板。

---

## 2. 页面布局骨架(平台级)

- **全屏不滚动**:`html / body / #app` 均 `overflow: hidden`,整页不出现滚动条;页面内部区域各自滚动。
- **页头**:统一 `PageHeader.vue`,右侧带页面说明 icon,点击弹出 640px 说明弹窗(`PageDocDialog.vue`),展示当前功能页文档;无文档时显示「文档建设中」占位。
- **列表页标准分区**(自上而下):
  1. 检索/筛选区:背景 `--color-background-soft`、圆角 8px、内边距 `12px 14px`、gap 8~10px(`query-filters` / `tag-panel`)。
     - **引擎式检索栏**(安全策略/命中分析,`.search-bar.search-bar--engine`):单输入框 + 左侧模式切换图标,普通/高级检索可切换;高级检索为内嵌条件标签(字段/操作符/值/连接词/括号分色 chip)+ 命令建议列表;右侧收藏/清空/搜索按钮;下方「收藏条件:」可点击可关闭标签。
     - **筛选与标签统计区**(`.tag-stats-section`):「筛选」标题 + 筛选类别标签(单选,点击弹 340px 浮窗选样式,选中后标签显示子项名称+叉)。
  2. 工具栏:`.table-toolbar`,gap 8px,右侧操作组 `.table-toolbar__right` 右对齐。
  3. 表格:`.policy-table-container` 弹性铺满剩余高度,表格内部滚动,分页器固定在底部。
  4. 分页:`.table-pagination`,右对齐,`padding: 12px 0 0`。
- **间距体系**:4px(图标与文字)、8px(工具栏/按钮间距)、12~14px(分区内边距)、16px(常规模块间距)。
- **圆角**:EP 组件默认 4px;页面卡片/分区 8px;树内面板、右键菜单 6px。
- 公共组件统一放 `src/components`,优先复用已有封装(设备树、选择弹窗、列设置等)。

---

## 3. 组件使用规范

> 每节格式:**继承 EP 默认(不重复定义)→ 平台覆盖(必须遵守)→ 统一交互规则**。

### 3.1 按钮(ElButton)

**设计基准(必读,设计稿「按钮」画板)** :

- 大小三档:大 / 中(默认)/ 小;默认使用中号,特殊情况用大号或小号。
- 按钮文字字号:大 16px、中 13px、小 12px;主按钮文字白色、字重 500。
- 类型:主要按钮(实心白字)、次要按钮、文字按钮(编辑/删除)、图标按钮。
- 交互状态:默认 / 鼠标悬停 / 鼠标点击 / 禁用。

| 主题 | 主要按钮常态 | 主要按钮悬停 | 主要按钮点击 | 主要按钮禁用 | 文字按钮常态 | 文字按钮悬停 | 文字按钮点击 | 文字按钮禁用 |
|---|---|---|---|---|---|---|---|---|
| 绿 | #00AB7A | #0CB685 | #018962 | #89D5BF | #00AB7A | #00AB7A | #008B63 | #2B2742 |
| 紫 | #6954F0 | #6954F0 | #5643CA | #C6BDFE | #6954F0 | #6954F0 | #5642CA | #B7B5BF |
| 蓝 | #325CD8 | #4C71E0 | #234BBF | #325CD8 | #335BD8 | #4C70E0 | #234CBF | #444A5D |

**继承 EP 默认**:尺寸体系 large 40px / default 32px / small 24px;圆角、聚焦态等随 EP。

**平台覆盖与使用规则**:

- **层级**:一个页面/弹窗只允许一个 `type="primary"` 主操作;次要操作用默认按钮;弱化操作用 `plain`;行内文字操作(查看/编辑/删除)用 `type="primary" text`(文字按钮);危险操作 `type="danger"`。
- `is-plain is-primary` 平台已定制:边框与文字主色、hover 12% 主色底(`src/styles/index.css`)。
- **尺寸**:工具栏与表格操作列统一 `size="small"`;弹窗 footer 按钮默认尺寸或 small;页面主按钮(如「直接下发」)默认尺寸。
- 纯图标按钮必带 `ElTooltip` 说明。
- 提交类按钮带 `:loading` 与显式 `:disabled` 条件,防止重复提交。

**按操作类型的按钮选型表(全平台统一)** :

| 操作类型 | 示例 | 按钮选型 |
|---|---|---|
| 主操作 | 保存、确定、新建、添加、下发确认 | `type="primary"` 实心(一个视图仅一个) |
| 普通操作 | 查看、编辑、详情、导入、导出、更新、启用、配置、重新提交 | 表格行内 `type="primary" text`;工具栏 `primary` 实心或 `default` |
| 正向执行 | 执行下发、重试下发、审批通过 | `type="success" text`(行内) |
| 警示操作 | 删除、移除、停用、禁用 | `type="danger"`(行内 `text`;工具栏可实心) |
| 撤回/中止类 | 撤销审批、取消执行 | `type="warning" text`(与警告语义一致) |
| 中性操作 | 取消、关闭、返回、重置 | 默认按钮(`default`) |

- 文字按钮(text/link)颜色即语义色:主色 / success #4DC274 / warning #FF8B37 / danger #FA3F3F。
- 实心按钮:语义色底 + 白字;hover 用对应 light-3 浅化。
- 参考实现:`NewChangeOpenApproval.vue` 操作列(详情/审批 primary text、撤销审批 warning text、执行下发 success text、删除 danger text)。

### 3.2 表格(ElTable)

**设计基准(必读,设计稿「表格」画板)** :

1. **布局**:为适应多分辨率,表格默认采用百分比布局。
2. **表头**:表头文本不换行,表头按业务重要程度及强相关性从左到右排列。
3. **对齐**:基本字段统一左对齐(链接/名称/信息等);数据类字段居中对齐(序号/时间/操作)。
4. **固定表头和列**:尽量避免横向滚动条;无法避免时,冻结主信息列或操作列,其它列滚动。
5. **排序**:数据类列可排序,默认从新到旧、从大到小;点击上箭头升序、下箭头降序;未选中时 hover 提示「点击升序/点击降序」,选中时提示「取消升序/取消降序」;排序图标色:默认 `#B0AEBE`(紫)/ `#A9A9A9`(绿)/ `#8F929C`(蓝)、hover `#75718C`(紫)/ `#575D5D`(绿)/ `#3E4560`(蓝)、选中态用主色。
6. **文本省略**:单行文本超过最大字符数时用「…」省略,hover 显示 tips 展示全部信息。
7. **为空**:表格无数据显示「暂无数据」居中,此时仍显示表头,但不显示分页组件。
8. **操作列**:操作按钮大于 3 个时,采用下拉方式呈现更多操作(如「更多」)。

- 表头文字 14px / 字重 500(紫主题 #918DA5、绿主题 #929393、蓝主题 #969696);内容行文字 13px(紫主题 #2E2B3B)。
- 行高基准(设计稿「表格」画板实测):表头行 38px、内容行 42px;EP 落地表头 40px(默认),内容行紧凑模式(单元格上下 padding 4px、line-height 1.3)与 42px 对齐。
- 行内操作按钮:编辑/删除/更多,13px 文字按钮。

**继承 EP 默认**:表头高 40px、白底;行 hover `--el-fill-color-light`;边框、排序图标激活随主色。

**平台覆盖(必须遵守,`src/styles/table-list.css`)**:

- 列表统一包裹 `.policy-table-container`;单元格上下 padding 4px、`.cell` line-height 1.3(紧凑行)。
- 单元格左右内边距 12px(EP 默认),非 16px。
- 同列多字段单元格:
  - `.cell-two-line`:两行截断;
  - `.cell-multi-field` + `--full`(超长省略)/ `--spare`(可换行占用空白);
  - 单值长文本:`.cell-line` / `.cell-ellipsis`;
  - 多标签堆叠:`.tags-text`(最多两行)。
- 操作列固定右侧 `op-column`(左右 padding 12px),按钮容器 `.op-cell` gap 4px。
- 表头不换行、`min-width: 0`;有横向溢出时表格内始终可横向滚动。
- 分页统一 `.table-pagination` 右对齐、固定在表格底部(表格铺满,分页不随内容跳动)。

**统一交互规则**:

- 列设置走 `TableColumnSettingPopover.vue`(560px 弹窗),排序设置走 `TableSortSettingPopover.vue`,浮窗强制浅色主题。
- 表格空态:`#empty` 插槽 + `.table-empty`(padding 16px、居中、`--el-text-color-placeholder`、12px)。
- 状态展示用 `ElTag size="small"`;表格操作列按钮间距 8px(实际 4px gap + 8px 间距按 `.op-cell` 统一)。

### 3.3 树(ElTree)

**继承 EP 默认**:节点高 26px、每层缩进 18px、hover `--el-fill-color-light`、展开图标 caret、`highlight-current` 选中底 `--el-color-primary-light-9`、选中文字随主色。

**平台覆盖**:

| 场景 | 覆盖 |
|---|---|
| 专线树(`DedicatedLineTreePanel`) | 节点高 **32px**;节点 13px;数量徽标 11px `--el-text-color-secondary`、距 8px;选中 label 主色 + 字重 600 |
| 设备树(`DeviceTreePanel`) | 树面板 260px 宽卡片容器(边框 `--el-border-color`、圆角 8px、padding 8px);标题行 13px 字重 500;节点 13px |
| 加号入口 | `.dt3d-add-icon`:28×28 圆角渐变按钮(`primary` → `light-3`),hover 主色阴影 |
| 节点图标 | Folder / Monitor / Connection 等,默认 `--el-text-color-secondary`;维度根节点图标主色 |

**统一交互规则**:

- 单选:开启 `highlight-current` + `node-key="id"`,再次点击当前选中节点取消选中。
- 复选:`show-checkbox`,同一设备在不同维度出现时自动去重。
- 右键菜单:分组节点与设备节点两套菜单;菜单容器圆角 6px、边框 `--el-border-color-light`、hover `--el-fill-color-light`、danger 项 `--el-color-danger`。
- 树内搜索:关键字过滤节点并自动展开命中路径。
- 设备节点 7 天未更新配置 → 显示感叹号徽标(`--el-color-warning`)+ hover tooltip。

### 3.4 表单与输入(ElForm / ElInput / ElSelect)

**设计基准(必读,设计稿「输入框/下拉框/级联选择/单选框和多选框」画板)** :

- **输入框大小(三档高度,设计稿实测)**:大 40px(文字 16px)/ 中默认 32px(文字 13px)/ 小 24px(文字 12px);白底、边框中性色5(`#E9E6F9`)、圆角 4px;占位符颜色 `#B7B5BF`。
- **输入框状态**:默认、鼠标悬停、输入中、输入完成、禁用、报错;报错提示文字 12px `#EC3736`。
- **占位文案**:默认「请输入」;需要具体提示时「请输入XX」(如「请输入真实姓名」)。
- **下拉框**:占位「请选择」;状态同输入框(默认/悬停/展开/选择完成/禁用/选择后悬停);选项 hover 显示背景高亮,选中项文字色(设计稿实测):紫 `#6C54FF` / 绿 `#00AB7A` / 蓝 `#335BD8`;多选标签式展示,溢出 `+N…`。
- **级联选择(单选)**:最多展示 8 个选择项,少于 8 个自适应,超过出现滚动条;hover 触发子选项直至最后一级;选中后再次激活默认展开所在菜单;存在不可用项;下拉菜单在页面右侧/底部时贴边显示;选中项二次悬停可快捷删除。
- **级联选择(多选)**:单个选项无法显示全部时多余部分显示「…」;右侧空间不足时换行,输入框高度自适应。
- **单选框/多选框**:选项横向排列间距 30px、纵向排列间距 10px;状态:未选/可选/hover/选中/未选失效项/已选失效项/部分选中(多选);选中项文字主色。

**继承 EP 默认**:输入框中档 32px、占位符 `--el-input-placeholder-color`、聚焦边框主色、错误态 `--el-color-error`;三档高度按设计稿落地:大 40px / 中 32px / 小 24px(如表单/工具栏用小档)。

**平台覆盖与使用规则**:

- `label-width` 按标签长度选档:短标签 70~80px、常规 88~100px、长标签 108~124px(项目实测范围)。
- 弹窗内多字段紧凑表单用 `size="small"`(如审批配置、策略表单)。
- 校验:统一 `rules` + 提交时 `validate()`;校验失败不关闭弹窗、提示文案与实际字段对应。
- 编辑类弹窗统一 `:close-on-click-modal="false"`。
- 选择器字段(应用/策略/设备)复用 `src/components` 已有选择组件(如 `选择弹窗.vue`、`DataSearch*Selector.vue`、`NatTablePickerField.vue`),不另造弹窗。

### 3.5 弹窗与抽屉(ElDialog / ElDrawer)

**宽度档位(项目实测,新弹窗按内容对齐档位)**:

| 宽度 | 场景 |
|---|---|
| 400px | 简单确认/小表单(另存为模版、分组简单编辑) |
| 480px | 选择器弹窗(合并策略/置顶策略/应用)、设备组添加/编辑 |
| 520px | 更新配置、变更摘要、NAT 选择、调整目标设备、告警处理 |
| 560px | 采集设置、列设置 |
| 600px | 变更历史 |
| 640px | **统一页面说明弹窗**(`page-doc-dialog`)、选择弹窗、设备属性 |
| 680px | 专线表单(多字段) |
| 720px | 配置预览、策略列表 |
| 800px | 告警详情 |
| 860px | 配置详情 |
| 960px | 工单详情(左栏 66% 基础信息+策略表,右栏窄栏工单流) |

**统一规则**:

- footer 固定「取消(左)+ 确定(右)」,确定为主操作;按钮文案按业务使用「保存/确定/删除」等动作词。
- 嵌套选择类弹窗 `append-to-body` + `align-center`。
- 抽屉用于详情面板与告警(如 `DeviceOverviewDetailPanel.vue`、`AlarmDrawer.vue`,告警抽屉浅底 `#fafafa`)。
- 弹窗内不重复放页面级工具栏;说明类弹窗统一 640px。

### 3.6 消息反馈(ElMessage / ElMessageBox)

- **成功**:操作完成后 `ElMessage.success`(如「已保存」「下发成功」「已重新提交审批」)。
- **拦截/告警**:条件不满足、被拒绝时 `ElMessage.warning`(如「发起人不能审批自己的工单」)。
- **危险操作确认**:统一 `ElMessageBox.confirm(文案, 标题, { type: 'warning' })`:
  - 文案先讲**后果**再确认动作(如「删除后不可恢复」「撤销后审批人待办中将不再显示该工单」);
  - 标题用动作名(「确认删除」「撤销审批」「删除拓扑组」)或「提示」;
  - `confirmButtonText` 用动作词(「删除」「撤销审批」)或「确定」,`cancelButtonText` 默认「取消」(撤销类可用「再想想」)。
- 一般不使用 error 弹窗阻断,业务失败用 warning + 说明原因。

### 3.7 标签(ElTag)
**设计基准(必读,设计稿「标签/标签组件」画板)** :

- **使用场景**:标记事物的属性和维度;信息的选择、筛选、分类。
- **基本样式**:常规标签、可关闭标签(带关闭图标,关闭图标有 hover 态)。
- **彩色标签**:不支持选中状态,仅作为标签展示(功能色/主色实底白字)。
- **可选择标签**:默认状态 / 选中状态 / hover 状态。
- **尺寸**:大号标签、小号标签两档,按场景选择。
- **统计标签组件**(如「策略统计」「基础分析」分组):
  - 格式:分组前缀(如「策略统计:」)+ 标签名 + 数量,数量置于标签内;
  - **数量括号必须用英文括号**,如「策略总数(1036)」;
  - 高亮项(选中/警示)用主色 500 文字或主色实底白字,如「超三个月未命中(131)」;前缀文字用次要色 `#747474`。
**尺寸(EP 默认,全平台统一)**:

| 属性 | 值 |
|---|---|
| 字号 | 13px(设计稿「标签」画板实测;覆盖 EP 默认 12px,落地需同步 `--el-tag-font-size`) |
| 高度 | 小号 20px / 大号 28px(设计稿两档;EP 落地小号用 default 20px、大号自定义 28px) |
| 内边距 | 默认 `0 9px`;small `0 8px` |
| 圆角 | 4px;胶囊型 `round` 9999px |
| 行高 | 20px(设计稿 `line-height: 20px`) |

- 常规标签文字色:紫主题 `#2B2742`(中性近黑);选中/实底标签为白字;分组前缀 `#747474`。

**effect 三档用法**:

| effect | 外观 | 场景 |
|---|---|---|
| `dark` | 语义色底 + 白字 | 选中态、强强调 |
| `light` | 语义色浅底 + 语义色字 | 状态展示(常用) |
| `plain` | 白底 + 语义色边框/文字 | 未选中筛选标签、弱强调 |

**业务状态 → type 映射(全平台统一)**:

| type | 颜色 | 场景 |
|---|---|---|
| `success` | #4DC274 | 成功/在线/已完成/审批同意/下发成功/未超时 |
| `warning` | #FF8B37 | 警告/即将超时/待下发/处理中 |
| `danger` | #FA3F3F | 失败/已超时/审批拒绝/下发失败 |
| `info` | 中性色3(随主题 #5F5C70 / #747474) | 中性/未知/已撤销/未选中筛选标签 |
| `primary` | 主色(随主题) | 选中态强调、主色语义 |

- **策略评分标签**(安全策略/命中分析列表「策略信息」栏,`.policy-score-tag`):四档色固定、不随主题变化——高 `#BC0004`、中 `#FA3F3F`、低 `#FF8B37`、无 `#4DC274`;样式为 `light`(主色 10% 浅底 + 主色字),点击打开评分报告。

- 表格内状态标签统一 `size="small"`;多个标签堆叠用 `.tags-text`(最多两行)。
- 主色浅底(`--el-color-primary-light-9`)可用于「处理中」类标签,与语义色并存。

**筛选统计标签(stat-chip,参考 `NewChangeOpenApproval.vue`)**:

- 组件:`ElTag` + `class="stat-chip"`,点击切换筛选。
- 未选中:`type="info"` + `effect="plain"`(灰描边)。
- 选中:`type` 随语义(primary / success 等)+ `effect="dark"`(实底白字)。
- 禁用:`stat-chip--disabled`(cursor not-allowed、opacity 0.55)。
- 行前缀(`tag-row__prefix`):13px、字重 500、`--el-text-color-secondary`、min-width 64px。
- 容器 `tag-panel`:`--color-background-soft` 底、边框 `--el-border-color-lighter`、圆角 8px、内边距 `10px 14px`、行间距 8px。

**树内数量徽标**:

| 位置 | 字号 | 颜色 |
|---|---|---|
| 设备树计数(`.dt3d-node-count`) | 12px | `--el-text-color-placeholder` |
| 专线树计数(`.line-tree-node__count`) | 11px | `--el-text-color-secondary` |
| 设备树胶囊徽标(`.dt3d-node-badge`) | 12px、高 18px、圆角 999px | 底 `--el-fill-color-light`、字 `--el-text-color-secondary`;备份变体 `warning-light-9` 底 + warning 字 |

### 3.8 图标(iconfont)

- 图标来源统一为 iconfont,优先项目「微澈」(projectId=1805449),缺失时用公共库;禁止从 `@element-plus/icons-vue` 引入。
- 统一通过 `AppIcon` 组件(`src/components/AppIcon.vue`)引用,禁止页面散落 `<svg>` / `<i class="iconfont">`。
- 尺寸用 `:size` 传参,常用档:12px(行内小图标)、14px(操作图标)、16px(标准)、20~28px(功能按钮)、48px(空态/上传)、60~120px(页面空态)。
- 颜色默认继承文字色;可交互图标 hover 变主色;状态图标用语义色(success/warning/danger)。
- 所有纯图标操作必带 `ElTooltip`。

### 3.9 空态与加载

- 页面级空态:`el-empty`(`:image-size` 60/80/120 按区域大小)。
- 表格级空态(设计稿规则):无数据时显示「暂无数据」居中,**仍显示表头,不显示分页组件**;样式 `#empty` 插槽 + `.table-empty`(12px、居中、占位色)。
- 加载:按钮 `loading`、列表 `v-loading`。
- 说明文档缺失:说明弹窗显示「文档建设中」,禁止空白或报错直出。

---

## 4. 统一交互规则(全平台强制)

1. **危险操作必须二次确认**(`ElMessageBox.confirm`,见 3.6):删除(设备/设备组/专线/策略/告警/配置/历史记录)、撤销审批、取消执行、手动结束策略、删除安全域等。项目实测清单:`NewChangeOpenApproval`(撤销审批/取消执行/删除)、`DedicatedLineManagement`(删除专线)、`AlarmCenter`(删除告警)、`NewChangeApprovalConfig`(删除配置)、`PolicyChangeNetworkTopology`(删除拓扑组)等。
2. **主操作唯一**:同一视图内 primary 按钮不超过一个。
3. **防重复提交**:所有提交/下发/审批按钮带 `loading` 与禁用条件。
4. **筛选联动**:分页/筛选条件变更后回到第 1 页。
5. **文案一致**:同含义操作全平台用同一文案(如撤销统一「撤销审批」、提示统一「确定/取消」)。
6. **说明 icon**:每个功能页页头右侧必须有说明 icon,点击弹 640px 说明弹窗。
7. **主题适配**:新增样式必须写变量,深浅主题下都需人工验证。

---

## 5. 文档联动与维护

- 本文档为公共组件样式基线,与 `docs/页面UI规范.md`(页面生成与文档体系规范)配套使用。
- 公共组件代码改动时,必须同步本文档对应小节。
- 新增组件前先读本文档;新增色值必须走 CSS 变量。
- 提交门禁:`npm run docs:sync` + `npm run docs:check-staged`;CI 执行 `npm run docs:check-all`(见 `docs/页面UI规范.md` 2.7)。
- 本文档取代旧 `docs/重点组件UI说明.md`,旧文档不再作为实现依据。
- **UI 规范校验工具**:顶栏「UI 规范校验」开关,开启后 hover 页面元素即显示元素名与对应章节,点击浮层查看完整段落。运行时读取 `public/docs/ui-spec.md`(本文档副本,由 `npm run docs:ui-spec` / `docs:sync` 同步);元素映射表在 `src/config/ui-spec-map.ts`,文档改章节标题时必须同步更新映射表 section 字段。

---

## 6. 附录 A:旧文档值 → 实际值修正对照表

> 旧文档按 Ant Design 蓝色板编写,以下为逐项修正结果(前端以此表为准)。

### 树组件

| 规范点 | 旧文档值 | 实际值 |
|---|---|---|
| 节点高度 | 32px | EP 默认 26px;专线树显式 32px |
| 每层缩进 | 24px | EP 默认 18px |
| Hover 背景 | #F5F5F5 | `--el-fill-color-light` #f5f7fa |
| 选中背景 | #E6F7FF | `--el-color-primary-light-9`(随主色) |
| 选中文字 | #1890FF | `--el-color-primary`(选中加字重 600) |
| 展开图标 | ▶/▼ 12px #BFBFBF | EP caret 图标(占位色) |
| 数量徽标 | 12px #8C8C8C 距 4px | 11px `--el-text-color-secondary` 距 8px(专线树) |
| 加号图标 | 12px 蓝色加号 | 28×28 渐变圆角按钮(primary→light-3) |

### 表格组件

| 规范点 | 旧文档值 | 实际值 |
|---|---|---|
| 表头高度 | 48px | 40px |
| 表头背景 | #FAFAFA | #ffffff(白底) |
| 表头文字 | #262626 / 500 | `--el-text-color-secondary` #909399 / 600 |
| 行高 | 48px | 默认 48px;平台紧凑模式(上下 padding 4px、line-height 1.3) |
| 单元格 padding | 左右 16px | `.cell` 左右 12px + 上下 4px |
| 行 Hover | #F5F5F5 | #f5f7fa |
| 行分隔线 | #E8E8E8 | `--el-table-border-color` #ebeef5 |
| 排序图标 | 12px #BFBFBF → #1890FF | EP caret,激活随主色 |
| 状态标签色 | #52C41A / #FAAD14 / #F5222D | success #4DC274 / warning #FF8B37 / danger #FA3F3F |

### 通用元素

| 规范点 | 实际值 |
|---|---|
| 主色 | `--primary-color` 默认 #00AB79(可切换) |
| 正文/次级文字 | #303133 / #909399 |
| 占位符 | #a8abb2 |
| 边框 | #dcdfe6 / #e4e7ed / #ebeef5 |
| 字体 | `--font-family-base` system-ui 优先;EP 组件 `--el-font-family` |
| 图标尺寸体系 | `ElIcon :size` 自由传参(12~120px 按场景) |
| 面包屑 | 当前深灰(`--color-text`)、历史链接 `--primary-color`(绿) |

---

## 7. 附录 B:常用尺寸速查表

| 项 | 值 |
|---|---|
| 字号/行高(设计稿) | 12/18 辅助、13/20 正文(小)、14/22 正文、16/24 小标题、18/26 标题、20/28 主标题、24/32 超大标题 |
| 字重 | 400 常规 / 500 中黑 |
| 组件尺寸(按钮/输入) | large 40px / default 32px / small 24px(EP) |
| 表格 | 表头 40px、内容行 48px(紧凑更矮);表头 14px/500、内容 13px |
| 树节点高 | 26px(专线树 32px);每层缩进 18px |
| 弹窗宽度档位 | 400/480/520/560/600/640/680/720/800/860/960px(见 3.5) |
| 说明弹窗 | 统一 640px |
| 圆角 | EP 组件 4px / 卡片与分区 8px / 内面板与菜单 6px |
| 间距 | 4px(图标文字)/ 8px(工具栏)/ 12~14px(分区内边距)/ 16px(模块);单选多选横向 30px、纵向 10px |

*注:所有颜色见 1.3 变量表;所有数值以代码实现为准,本表随代码变更同步更新。*
