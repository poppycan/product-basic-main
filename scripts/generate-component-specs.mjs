import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const baseDir = path.join(root, 'docs/spec/components');
const tplPath = path.join(root, 'docs/spec/templates/component-requirements-template.md');

const template = `# {组件名} 需求说明（公共组件）

## 一、组件定位
- 组件标识：{componentKey}
- 源码路径：{componentPath}
- 适用范围：
- 不适用范围：

## 二、文案与按钮（必须完整）
- 按钮：
- 菜单项：
- 弹窗标题：
- 提示文案（tooltip/placeholder/confirm/message）：

## 三、数值与默认值（必须完整）
- 默认值：
- 长度限制：
- 宽高/尺寸：
- 延迟/时间：

## 四、关键标识（必须完整）
- 常量：
- 枚举值：
- 路由/键名：
- 动态标识生成规则：

## 五、交互说明（动作 -> 结果）
1. 动作：
结果：
2. 动作：
结果：

## 六、状态与边界
- 默认态：
- 空态：
- 禁用态：
- 错误态：
`;

const docs = [
  {
    key: 'device-tree-layout-shell',
    componentPath: 'src/components/DeviceTreeLayoutShell.vue',
    title: 'DeviceTreeLayoutShell',
    body: `## 一、组件定位
- 组件标识：device-tree-layout-shell
- 源码路径：src/components/DeviceTreeLayoutShell.vue
- 适用范围：左侧设备树容器收起/展开。
- 不适用范围：普通抽屉和通用侧栏。

## 二、文案与按钮（必须完整）
- 按钮：收起设备树、展开设备树。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：收起按钮默认文案“收起设备树”，展开按钮默认文案“展开设备树”。

## 三、数值与默认值（必须完整）
- 默认值：treeWidth=260，defaultCollapsed=false，rememberState=true，storageKey='device-tree-layout-shell'。
- 长度限制：无。
- 宽高/尺寸：默认宽度 260px。
- 延迟/时间：动画时长 180ms。

## 四、关键标识（必须完整）
- 常量：无独立常量。
- 枚举值：无。
- 路由/键名：持久化键为 {storageKey}:{route.path}。
- 动态标识生成规则：按 route.path 分开保存折叠状态。

## 五、交互说明（动作 -> 结果）
1. 动作：点击收起。
结果：左侧树折叠，宽度归零。
2. 动作：点击展开。
结果：左侧树恢复到配置宽度。
3. 动作：刷新页面。
结果：恢复该路由上次折叠状态。

## 六、状态与边界
- 默认态：由 defaultCollapsed 和 localStorage 共同决定。
- 空态：tree 插槽为空时仅展示壳布局。
- 禁用态：无。
- 错误态：localStorage 失败时降级为会话内状态。`
  },
  {
    key: 'device-tree-panel',
    componentPath: 'src/components/DeviceTreePanel.vue',
    title: 'DeviceTreePanel',
    body: `## 一、组件定位
- 组件标识：device-tree-panel
- 源码路径：src/components/DeviceTreePanel.vue
- 适用范围：单选/复选设备树主组件。
- 不适用范围：非树形筛选场景。

## 二、文案与按钮（必须完整）
- 按钮：添加设备图标、添加设备弹窗“取消/确定”、添加组弹窗“取消/确定”、编辑组弹窗“取消/保存”。
- 菜单项：
设备右键菜单：设备管理、设备详情、配置更新、配置下载、Web 登录、属性、删除设备。
父组右键菜单：添加设备、添加组、编辑组、删除组。
- 弹窗标题：属性、添加设备、添加设备组、编辑设备组、删除设备（确认框）、删除设备组（确认框）。
- 提示文案：
工具按钮提示“添加设备（未指定组时归入默认组）”；搜索占位“输入关键字”；
组名校验“请输入组名称”“组名称不超过 32 字”；
设备名校验“请输入设备名称”；
删除设备确认“删除后，该设备在平台中心的信息将全部清除，历史记录不予保留，且不可恢复。确定删除吗？”；
删除组确认“删除后，该组内 N 台设备将移入「默认组」，且不可恢复。确定删除吗？”。

## 三、数值与默认值（必须完整）
- 默认值：title='设备'；groups 缺省使用 mockDeviceTree。
- 长度限制：组名最大 32；设备名称最大 64。
- 宽高/尺寸：左树宽 260px；添加按钮 28x28；面板圆角 8；树区圆角 6。
- 延迟/时间：新增设备 id=fw-{Date.now()}；新增组 id=group-{Date.now()}。

## 四、关键标识（必须完整）
- 常量：DEFAULT_GROUP_ID='group-default'。
- 枚举值：mode='single'|'multiple'；contextMenuKind='device'|'group'。
- 路由/键名：Web 登录 URL 规则 https://{ip}/。
- 动态标识生成规则：设备状态图标启用=🟢、停用=🔴；备用设备标签“备用”。

## 五、交互说明（动作 -> 结果）
1. 动作：single 模式点击设备。
结果：选中后高亮；再次点击同节点取消选中。
2. 动作：multiple 模式勾选节点。
结果：selectedIds 自动汇总子设备 id。
3. 动作：右键父组执行“添加设备/编辑组/删除组”。
结果：打开对应弹窗并在保存后更新 groups。
4. 动作：右键设备执行“删除设备”。
结果：确认后删除，并同步清理 selectedId/selectedIds。
5. 动作：输入搜索词。
结果：按设备名与 IP 模糊筛选。

## 六、状态与边界
- 默认态：展示全量设备树。
- 空态：groups 为空时显示空树容器。
- 禁用态：默认组不允许编辑/删除。
- 错误态：校验失败弹 message 并阻断提交。`
  },
  {
    key: 'device-tree-single',
    componentPath: 'src/components/设备树.单选.vue',
    title: '设备树.单选',
    body: `## 一、组件定位
- 组件标识：device-tree-single
- 源码路径：src/components/设备树.单选.vue
- 适用范围：单设备过滤。
- 不适用范围：多设备并集过滤。

## 二、文案与按钮（必须完整）
- 按钮：继承 DeviceTreePanel 全部按钮与菜单。
- 菜单项：继承 DeviceTreePanel。
- 弹窗标题：继承 DeviceTreePanel。
- 提示文案：title 默认“设备”。

## 三、数值与默认值（必须完整）
- 默认值：selectedId 默认 null，title 默认“设备”。
- 长度限制：继承 DeviceTreePanel（组名 32、设备名 64）。
- 宽高/尺寸：继承 DeviceTreePanel（宽 260）。
- 延迟/时间：继承 DeviceTreePanel（id 使用 Date.now()）。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：mode 固定 single。
- 路由/键名：v-model:selectedId。
- 动态标识生成规则：无新增规则。

## 五、交互说明（动作 -> 结果）
1. 动作：单击设备节点。
结果：右侧过滤为该设备。
2. 动作：再次点击同设备。
结果：取消选中，右侧恢复展示全部设备。
3. 动作：右键父组/子设备。
结果：打开对应右键菜单并执行增删改流程。

## 六、状态与边界
- 默认态：selectedId=null，表示不过滤。
- 空态：无设备时空树。
- 禁用态：默认组操作禁用。
- 错误态：操作失败展示 message。`
  },
  {
    key: 'device-tree-multiple',
    componentPath: 'src/components/设备树.复选.vue',
    title: '设备树.复选',
    body: `## 一、组件定位
- 组件标识：device-tree-multiple
- 源码路径：src/components/设备树.复选.vue
- 适用范围：多设备批量过滤。
- 不适用范围：严格单选过滤。

## 二、文案与按钮（必须完整）
- 按钮：继承 DeviceTreePanel 全部按钮。
- 菜单项：继承 DeviceTreePanel，且右键仅作用当前节点。
- 弹窗标题：继承 DeviceTreePanel。
- 提示文案：title 默认“设备”。

## 三、数值与默认值（必须完整）
- 默认值：selectedIds 默认 []。
- 长度限制：继承 DeviceTreePanel。
- 宽高/尺寸：继承 DeviceTreePanel。
- 延迟/时间：继承 DeviceTreePanel。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：mode 固定 multiple。
- 路由/键名：v-model:selectedIds。
- 动态标识生成规则：无新增规则。

## 五、交互说明（动作 -> 结果）
1. 动作：勾选设备。
结果：selectedIds 收集全部勾选设备。
2. 动作：取消全部勾选。
结果：右侧恢复全量展示。
3. 动作：右键节点。
结果：仅作用于右键目标节点，不对全部勾选批量执行。

## 六、状态与边界
- 默认态：selectedIds=[] 表示不过滤。
- 空态：空树可渲染。
- 禁用态：默认组编辑/删除禁用。
- 错误态：校验失败提示并中断。`
  },
  {
    key: 'dialog-prototype-doc',
    componentPath: 'src/components/DialogPrototypeDoc.vue',
    title: 'DialogPrototypeDoc',
    body: `## 一、组件定位
- 组件标识：dialog-prototype-doc
- 源码路径：src/components/DialogPrototypeDoc.vue
- 适用范围：弹窗原型说明查看入口。
- 不适用范围：业务内容详情展示。

## 二、文案与按钮（必须完整）
- 按钮：文档图标按钮。
- 菜单项：无。
- 弹窗标题：优先 subDialogTitle，否则“说明 - businessShortName”。
- 提示文案：按钮 tooltip“查看说明”；缺失文档显示“暂无说明”。

## 三、数值与默认值（必须完整）
- 默认值：docKey/docUrl 二选一；businessShortName 必填。
- 长度限制：无。
- 宽高/尺寸：弹窗宽度 640px。
- 延迟/时间：打开后异步 fetch 文档。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：docKey 对应 /docs/pages/dialogs/{docKey}.md。
- 动态标识生成规则：有 docUrl 时优先使用 docUrl。

## 五、交互说明（动作 -> 结果）
1. 动作：点击说明按钮。
结果：弹窗打开并加载文档。
2. 动作：加载失败。
结果：显示“暂无说明”。

## 六、状态与边界
- 默认态：弹窗关闭。
- 空态：无文档时显示占位文案。
- 禁用态：无。
- 错误态：网络异常不抛错，统一兜底。`
  },
  {
    key: 'hello-world',
    componentPath: 'src/components/HelloWorld.vue',
    title: 'HelloWorld',
    body: `## 一、组件定位
- 组件标识：hello-world
- 源码路径：src/components/HelloWorld.vue
- 适用范围：Vue 示例演示。
- 不适用范围：正式业务功能。

## 二、文案与按钮（必须完整）
- 按钮：count is {count}。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：count=0。
- 长度限制：无。
- 宽高/尺寸：无。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：props.msg。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：点击按钮。
结果：count 加 1。

## 六、状态与边界
- 默认态：显示 msg 与 count。
- 空态：msg 为空仍可显示。
- 禁用态：无。
- 错误态：无。`
  },
  {
    key: 'multi-field-cell',
    componentPath: 'src/components/MultiFieldCell.vue',
    title: 'MultiFieldCell',
    body: `## 一、组件定位
- 组件标识：multi-field-cell
- 源码路径：src/components/MultiFieldCell.vue
- 适用范围：表格多字段布局容器。
- 不适用范围：业务交互逻辑组件。

## 二、文案与按钮（必须完整）
- 按钮：无。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：spare 必填，无默认值。
- 长度限制：无。
- 宽高/尺寸：由父容器控制。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：spare=true|false。
- 路由/键名：无。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：spare=true。
结果：允许字段借位换行。
2. 动作：spare=false。
结果：按行稳态展示。

## 六、状态与边界
- 默认态：按 props 渲染。
- 空态：无插槽内容时空白。
- 禁用态：无。
- 错误态：无。`
  },
  {
    key: 'multi-line-table-cell',
    componentPath: 'src/components/MultiLineTableCell.vue',
    title: 'MultiLineTableCell',
    body: `## 一、组件定位
- 组件标识：multi-line-table-cell
- 源码路径：src/components/MultiLineTableCell.vue
- 适用范围：同列多字段多行展示。
- 不适用范围：单字段简单展示。

## 二、文案与按钮（必须完整）
- 按钮：无。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：tooltip 来自字段配置或子组件。

## 三、数值与默认值（必须完整）
- 默认值：spare='auto'；hideEmptyRows=true。
- 长度限制：无。
- 宽高/尺寸：由列宽决定。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：spare=true|false|'auto'。
- 路由/键名：无。
- 动态标识生成规则：auto 时按空行自动决定是否借位。

## 五、交互说明（动作 -> 结果）
1. 动作：传入 fields。
结果：配置模式渲染。
2. 动作：不传 fields，使用插槽。
结果：插槽模式渲染。
3. 动作：hideEmptyRows=true。
结果：全空字段行不展示。

## 六、状态与边界
- 默认态：按字段列表展示。
- 空态：空字段时显示空单元格。
- 禁用态：无。
- 错误态：异常字段忽略。`
  },
  {
    key: 'nat-ip-kind-field',
    componentPath: 'src/components/NatIpKindField.vue',
    title: 'NatIpKindField',
    body: `## 一、组件定位
- 组件标识：nat-ip-kind-field
- 源码路径：src/components/NatIpKindField.vue
- 适用范围：地址对象/IP/CIDR 一体化输入。
- 不适用范围：纯文本字段。

## 二、文案与按钮（必须完整）
- 按钮：类型下拉选项“地址对象、IP、掩码”。
- 菜单项：无右键菜单。
- 弹窗标题：对象选择由 NatTablePickerField 管理。
- 提示文案：IP 占位“单个 IPv4，如 192.168.1.1”；掩码占位“例：192.168.10.5/24”。

## 三、数值与默认值（必须完整）
- 默认值：disabled=false；kind 自动推断。
- 长度限制：无硬编码长度。
- 宽高/尺寸：地址对象列宽 name=120，address=140。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：kind='object'|'ip'|'cidr'。
- 路由/键名：modelValue。
- 动态标识生成规则：包含“/”->cidr；IPv4 正则命中->ip；其余->object。

## 五、交互说明（动作 -> 结果）
1. 动作：切换 kind。
结果：切换输入控件并更新值。
2. 动作：输入 IP 或 CIDR。
结果：实时更新 modelValue。
3. 动作：选择对象。
结果：写入对象值。

## 六、状态与边界
- 默认态：按当前值推断类型。
- 空态：空值可提交。
- 禁用态：disabled=true 禁用输入。
- 错误态：格式问题由外层规则处理。`
  },
  {
    key: 'nat-table-picker-field',
    componentPath: 'src/components/NatTablePickerField.vue',
    title: 'NatTablePickerField',
    body: `## 一、组件定位
- 组件标识：nat-table-picker-field
- 源码路径：src/components/NatTablePickerField.vue
- 适用范围：字典项表格单选。
- 不适用范围：多选树。

## 二、文案与按钮（必须完整）
- 按钮：清空按钮（title=清空）。
- 菜单项：无。
- 弹窗标题：默认“请选择”。
- 提示文案：placeholder 默认“点击选择”；搜索占位默认“输入名称搜索”。

## 三、数值与默认值（必须完整）
- 默认值：placeholder='点击选择'，dialogTitle='请选择'，disabled=false，clearToAny=false，clearFallback='any'。
- 长度限制：无。
- 宽高/尺寸：由父容器控制。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：clearToAny true/false。
- 路由/键名：rowKey、displayKey、searchKeys。
- 动态标识生成规则：清空时按 clearToAny 决定空值或回退值。

## 五、交互说明（动作 -> 结果）
1. 动作：点击输入框。
结果：打开弹窗并初始化 pending 选中。
2. 动作：搜索并点击行。
结果：设置 pending 选中值。
3. 动作：确认。
结果：update:modelValue 并关闭弹窗。
4. 动作：清空。
结果：输出空值或 any。

## 六、状态与边界
- 默认态：回显当前值。
- 空态：rows 为空显示空列表。
- 禁用态：disabled=true 禁止打开。
- 错误态：rowKey 不合法时无法正确选中。`
  },
  {
    key: 'navigation-item',
    componentPath: 'src/components/NavigationItem.vue',
    title: 'NavigationItem',
    body: `## 一、组件定位
- 组件标识：navigation-item
- 源码路径：src/components/NavigationItem.vue
- 适用范围：一级导航按钮。
- 不适用范围：多级菜单。

## 二、文案与按钮（必须完整）
- 按钮：导航按钮本体。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：label 由父组件传入。

## 三、数值与默认值（必须完整）
- 默认值：active=false。
- 长度限制：无。
- 宽高/尺寸：宽 72；图标区 32x32；激活条高度 52。
- 延迟/时间：hover 过渡 0.2s。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：active true/false。
- 路由/键名：无。
- 动态标识生成规则：active 时应用 nav-button--active。

## 五、交互说明（动作 -> 结果）
1. 动作：点击按钮。
结果：触发 click 事件供父组件路由跳转。

## 六、状态与边界
- 默认态：普通态。
- 空态：无图标时只显示文字。
- 禁用态：无。
- 错误态：无。`
  },
  {
    key: 'page-content',
    componentPath: 'src/components/PageContent.vue',
    title: 'PageContent',
    body: `## 一、组件定位
- 组件标识：page-content
- 源码路径：src/components/PageContent.vue
- 适用范围：页面内容区统一容器。
- 不适用范围：业务交互组件。

## 二、文案与按钮（必须完整）
- 按钮：无。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：无 props。
- 长度限制：无。
- 宽高/尺寸：padding 12；移动端 10；圆角 8。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：无。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：渲染插槽。
结果：内容呈现在统一视觉容器内。

## 六、状态与边界
- 默认态：内容正常展示。
- 空态：插槽为空展示空白容器。
- 禁用态：无。
- 错误态：无。`
  },
  {
    key: 'page-header',
    componentPath: 'src/components/PageHeader.vue',
    title: 'PageHeader',
    body: `## 一、组件定位
- 组件标识：page-header
- 源码路径：src/components/PageHeader.vue
- 适用范围：页面头部标准化展示。
- 不适用范围：弹窗头。

## 二、文案与按钮（必须完整）
- 按钮：返回按钮（showBack）；首页面包屑入口。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：默认面包屑“首页”；标题、副标题、标签由 props 给出。

## 三、数值与默认值（必须完整）
- 默认值：title=''，subtitle=''，tag=''，showBack=false，showEmptyIcon=false，size='medium'，variant='default'。
- 长度限制：无。
- 宽高/尺寸：由样式系统控制。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：variant='default'|'simple'。
- 路由/键名：无固定路由。
- 动态标识生成规则：variant 决定单行或双行头布局。

## 五、交互说明（动作 -> 结果）
1. 动作：点击返回。
结果：触发 back。
2. 动作：点击首页。
结果：触发 home。
3. 动作：插槽注入 breadcrumb/actions/extra/icon/title-append。
结果：对应区域替换默认内容。

## 六、状态与边界
- 默认态：按 variant 渲染。
- 空态：title 为空仍保留结构。
- 禁用态：无。
- 错误态：无。`
  },
  {
    key: 'policy-analysis-header-actions',
    componentPath: 'src/components/PolicyAnalysisHeaderActions.vue',
    title: 'PolicyAnalysisHeaderActions',
    body: `## 一、组件定位
- 组件标识：policy-analysis-header-actions
- 源码路径：src/components/PolicyAnalysisHeaderActions.vue
- 适用范围：策略分析页签切换。
- 不适用范围：策略变更页签。

## 二、文案与按钮（必须完整）
- 按钮：安全策略、命中分析。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：无 props。
- 长度限制：无。
- 宽高/尺寸：统一按钮样式。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：/policy-analysis/security-policy、/policy-analysis/hit-analysis。
- 动态标识生成规则：route.path 命中时按钮 primary。

## 五、交互说明（动作 -> 结果）
1. 动作：点击安全策略。
结果：跳转 /policy-analysis/security-policy。
2. 动作：点击命中分析。
结果：跳转 /policy-analysis/hit-analysis。

## 六、状态与边界
- 默认态：当前路由按钮高亮。
- 空态：无。
- 禁用态：无。
- 错误态：未命中路由时无高亮。`
  },
  {
    key: 'policy-change-adjust-dialog',
    componentPath: 'src/components/PolicyChangeAdjustDialog.vue',
    title: 'PolicyChangeAdjustDialog',
    body: `## 一、组件定位
- 组件标识：policy-change-adjust-dialog
- 源码路径：src/components/PolicyChangeAdjustDialog.vue
- 适用范围：策略调整编辑弹窗。
- 不适用范围：只读详情面板。

## 二、文案与按钮（必须完整）
- 按钮：保存、关闭、更新命令、编辑、复制、下载、翻译（占位）、选择可合并策略、选择置顶策略。
- 菜单项：无。
- 弹窗标题：主弹窗标题；子弹窗“选择可合并策略”“选择置顶策略”。
- 提示文案：
问题处理：新建策略/可合并策略；
策略 ID：系统分配/自定义；
部署位置：置顶/可合并策略之前/插入指定策略之前/插入置顶策略之后；
有效期：永久/自定义；
动作：允许/拒绝；
只读原因提示“当前为下发成功、回撤成功或回撤失败，仅可查看配置与命令”。

## 三、数值与默认值（必须完整）
- 默认值：issueMode='new'，policyIdMode='system'，deployPosition='top'，validityMode='permanent'，actionAllow=true。
- 长度限制：策略名称 32；对象名称 32；备注 512。
- 宽高/尺寸：双栏阈值 960px；内容区高度 min(70vh,720px)；命令编辑器 minRows=18,maxRows=28。
- 延迟/时间：有效期使用 daterange；命令同步区块标签固定。

## 四、关键标识（必须完整）
- 常量：REF_OPTIONS、ZONE_OPTIONS、ZONE_TOOLTIP。
- 枚举值：issueMode(new/merge)、policyIdMode(system/custom)、deployPosition(top/before_merge/insert_before_top/insert_after_top)、validityMode(permanent/custom)、serviceProtocol(tcpudp/tcp/udp/icmp)。
- 路由/键名：无固定路由。
- 动态标识生成规则：命令同步块使用 ---FORM_SYNC--- 与 ---END--- 包裹。

## 五、交互说明（动作 -> 结果）
1. 动作：切换 issueMode。
结果：联动部署位置可选项与合并策略选择区显示。
2. 动作：点击“更新命令”。
结果：根据当前表单生成命令文本。
3. 动作：点击“编辑命令”并保存。
结果：解析命令并回写表单字段。
4. 动作：点击“保存”。
结果：先校验必填和有效期，校验通过 emit save。

## 六、状态与边界
- 默认态：按 deviceRow 初始化。
- 空态：deviceRow 为空时显示默认空值。
- 禁用态：非待下发/下发失败状态只读。
- 错误态：校验失败阻断保存并提示。`
  },
  {
    key: 'policy-change-header-actions',
    componentPath: 'src/components/PolicyChangeHeaderActions.vue',
    title: 'PolicyChangeHeaderActions',
    body: `## 一、组件定位
- 组件标识：policy-change-header-actions
- 源码路径：src/components/PolicyChangeHeaderActions.vue
- 适用范围：策略变更页面切换按钮组。
- 不适用范围：策略分析模块。

## 二、文案与按钮（必须完整）
- 按钮：策略开通、NAT 开通、策略开通明细、策略回收。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：无。
- 长度限制：无。
- 宽高/尺寸：统一按钮样式。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：/policy-change/open、/policy-change/nat-open、/policy-change/open-detail、/policy-change/recycle。
- 动态标识生成规则：当前 route.path 命中按钮高亮。

## 五、交互说明（动作 -> 结果）
1. 动作：点击任一按钮。
结果：router.push 对应路由。

## 六、状态与边界
- 默认态：命中路由按钮高亮。
- 空态：无。
- 禁用态：无。
- 错误态：路由异常时无高亮。`
  },
  {
    key: 'policy-change-header-breadcrumb',
    componentPath: 'src/components/PolicyChangeHeaderBreadcrumb.vue',
    title: 'PolicyChangeHeaderBreadcrumb',
    body: `## 一、组件定位
- 组件标识：policy-change-header-breadcrumb
- 源码路径：src/components/PolicyChangeHeaderBreadcrumb.vue
- 适用范围：策略变更面包屑展示。
- 不适用范围：多级路由树导航。

## 二、文案与按钮（必须完整）
- 按钮：策略变更（可点击）。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：子页名映射：策略开通、NAT 开通、策略开通明细、策略回收、策略修改、策略编辑。

## 三、数值与默认值（必须完整）
- 默认值：未命中映射时回退“策略开通”。
- 长度限制：无。
- 宽高/尺寸：无。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：LABEL_BY_NAME。
- 枚举值：route.name 映射值集合。
- 路由/键名：点击根面包屑跳转 name='policy-change-open'。
- 动态标识生成规则：entryLabel 由 route.name 实时计算。

## 五、交互说明（动作 -> 结果）
1. 动作：点击“策略变更”。
结果：回到策略开通主页。
2. 动作：路由切换。
结果：面包屑末级文案自动变化。

## 六、状态与边界
- 默认态：显示“策略变更 / 子页”。
- 空态：未知路由显示回退名称。
- 禁用态：无。
- 错误态：无。`
  },
  {
    key: 'policy-change-open-prototype-doc',
    componentPath: 'src/components/PolicyChangeOpenPrototypeDoc.vue',
    title: 'PolicyChangeOpenPrototypeDoc',
    body: `## 一、组件定位
- 组件标识：policy-change-open-prototype-doc
- 源码路径：src/components/PolicyChangeOpenPrototypeDoc.vue
- 适用范围：策略开通页说明入口。
- 不适用范围：其他页面。

## 二、文案与按钮（必须完整）
- 按钮：复用说明按钮。
- 菜单项：无。
- 弹窗标题：原型说明。
- 提示文案：businessShortName='策略开通'。

## 三、数值与默认值（必须完整）
- 默认值：docUrl 固定 /docs/pages/policy-change-open.md。
- 长度限制：无。
- 宽高/尺寸：继承 DialogPrototypeDoc。
- 延迟/时间：异步加载。

## 四、关键标识（必须完整）
- 常量：固定文档 URL。
- 枚举值：无。
- 路由/键名：/docs/pages/policy-change-open.md。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：点击说明按钮。
结果：打开弹窗并加载策略开通说明。

## 六、状态与边界
- 默认态：入口可点击。
- 空态：文档缺失时显示“暂无说明”。
- 禁用态：无。
- 错误态：加载失败时兜底。`
  },
  {
    key: 'security-policy-device-tree',
    componentPath: 'src/components/SecurityPolicyDeviceTree.vue',
    title: 'SecurityPolicyDeviceTree',
    body: `## 一、组件定位
- 组件标识：security-policy-device-tree
- 源码路径：src/components/SecurityPolicyDeviceTree.vue
- 适用范围：安全策略页多选设备树封装。
- 不适用范围：单选场景。

## 二、文案与按钮（必须完整）
- 按钮：继承设备树.复选。
- 菜单项：继承设备树.复选。
- 弹窗标题：继承设备树.复选。
- 提示文案：title 默认“设备”。

## 三、数值与默认值（必须完整）
- 默认值：selectedIds 默认 []，title 默认“设备”。
- 长度限制：继承 DeviceTreePanel。
- 宽高/尺寸：继承 DeviceTreePanel。
- 延迟/时间：继承 DeviceTreePanel。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：v-model:selectedIds。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：勾选设备。
结果：更新 selectedIds，供右侧列表过滤。
2. 动作：树内增删改操作。
结果：透传 update:groups 到父级。

## 六、状态与边界
- 默认态：无勾选。
- 空态：空树可显示。
- 禁用态：默认组禁用编辑/删除。
- 错误态：校验失败提示。`
  },
  {
    key: 'table-cell-field-row',
    componentPath: 'src/components/TableCellFieldRow.vue',
    title: 'TableCellFieldRow',
    body: `## 一、组件定位
- 组件标识：table-cell-field-row
- 源码路径：src/components/TableCellFieldRow.vue
- 适用范围：表格字段单行文本展示。
- 不适用范围：复杂编辑交互。

## 二、文案与按钮（必须完整）
- 按钮：无。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：tooltip 默认显示 text，可由 tooltip 覆盖。

## 三、数值与默认值（必须完整）
- 默认值：disableTooltip=false。
- 长度限制：无。
- 宽高/尺寸：跟随列宽。
- 延迟/时间：tooltip 延迟 show-after=280ms。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：disableTooltip=true|false。
- 路由/键名：无。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：鼠标悬停。
结果：280ms 后显示 tooltip。
2. 动作：disableTooltip=true。
结果：tooltip 关闭。

## 六、状态与边界
- 默认态：显示字段文本。
- 空态：文本为空时显示空行。
- 禁用态：tooltip 禁用态。
- 错误态：无。`
  },
  {
    key: 'table-column-setting-popover',
    componentPath: 'src/components/TableColumnSettingPopover.vue',
    title: 'TableColumnSettingPopover',
    body: `## 一、组件定位
- 组件标识：table-column-setting-popover
- 源码路径：src/components/TableColumnSettingPopover.vue
- 适用范围：表格列配置（显隐/固定/排序）。
- 不适用范围：表单字段配置。

## 二、文案与按钮（必须完整）
- 按钮：设置入口按钮、重置、批量操作按钮（隐藏/显示/置顶/置底/上移/下移）。
- 菜单项：固定位置切换（左固定/不固定/右固定）。
- 弹窗标题：无独立弹窗，使用 popover。
- 提示文案：搜索占位“输入关键字”；列表样式占位“列表样式”；各批量按钮 tooltip 与按钮同名。

## 三、数值与默认值（必须完整）
- 默认值：列配置来自 api。
- 长度限制：无。
- 宽高/尺寸：popover 宽 520px。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：fixed='left'|false|'right'。
- 路由/键名：无。
- 动态标识生成规则：批量动作按当前勾选列集执行。

## 五、交互说明（动作 -> 结果）
1. 动作：点击设置按钮。
结果：打开配置面板。
2. 动作：搜索列名。
结果：列表过滤。
3. 动作：批量动作。
结果：更新列显隐和顺序。
4. 动作：切换固定位置。
结果：更新 fixed 状态。

## 六、状态与边界
- 默认态：按当前列配置显示。
- 空态：无列时空列表。
- 禁用态：锁定列操作受限。
- 错误态：api 异常时不崩溃。`
  },
  {
    key: 'time-filter-bar',
    componentPath: 'src/components/TimeFilterBar.vue',
    title: 'TimeFilterBar',
    body: `## 一、组件定位
- 组件标识：time-filter-bar
- 源码路径：src/components/TimeFilterBar.vue
- 适用范围：时间区间过滤。
- 不适用范围：单点时间输入。

## 二、文案与按钮（必须完整）
- 按钮：快捷按钮“今日、本周、上周、本月、最近一个月”。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：ariaLabel 默认“时间过滤”；DatePicker 占位“开始时间/结束时间”。

## 三、数值与默认值（必须完整）
- 默认值：pickerWidth=400；showIcon=true。
- 长度限制：无。
- 宽高/尺寸：选择器默认宽 400。
- 延迟/时间：格式 YYYY-MM-DD HH:mm:ss；defaultTime=[00:00:00,23:59:59]。

## 四、关键标识（必须完整）
- 常量：预设 today/week/lastWeek/month/lastMonth。
- 枚举值：TimeRangePreset 五项。
- 路由/键名：v-model=[Date, Date]|null。
- 动态标识生成规则：快捷项计算起止时间。

## 五、交互说明（动作 -> 结果）
1. 动作：点击快捷项。
结果：写入对应时间区间。
2. 动作：手工选范围。
结果：更新 v-model。
3. 动作：清空。
结果：恢复不过滤。

## 六、状态与边界
- 默认态：可为空。
- 空态：空值表示不按时间过滤。
- 禁用态：无。
- 错误态：非法时间由控件层拦截。`
  },
  {
    key: 'multi-line-table-cell-exports',
    componentPath: 'src/components/multi-line-table-cell.ts',
    title: 'multi-line-table-cell.ts',
    body: `## 一、组件定位
- 组件标识：multi-line-table-cell-exports
- 源码路径：src/components/multi-line-table-cell.ts
- 适用范围：多行单元格组件统一导出入口。
- 不适用范围：业务逻辑处理。

## 二、文案与按钮（必须完整）
- 按钮：无。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：无。
- 长度限制：无。
- 宽高/尺寸：无。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：导出项 MultiLineTableCell、TableCellFieldRow、MultiFieldCell、MultiLineField。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：在业务模块 import 本文件。
结果：可从单入口获取相关组件与类型。

## 六、状态与边界
- 默认态：导出正常。
- 空态：无。
- 禁用态：无。
- 错误态：路径错误会在编译阶段失败。`
  },
  {
    key: 'selection-dialog-picker',
    componentPath: 'src/components/选择弹窗.vue',
    title: '选择弹窗',
    body: `## 一、组件定位
- 组件标识：selection-dialog-picker
- 源码路径：src/components/选择弹窗.vue
- 适用范围：只读输入触发的表格单选。
- 不适用范围：多选树或级联选择。

## 二、文案与按钮（必须完整）
- 按钮：关闭、确定、清空（hover 才显示）。
- 菜单项：无。
- 弹窗标题：默认“选择”。
- 提示文案：placeholder 默认“点击选择”；搜索占位默认“输入名称搜索”。

## 三、数值与默认值（必须完整）
- 默认值：modelValue=''，title='选择'，placeholder='点击选择'，clearable=true，disabled=false，rowKey='id'，nameKey='name'。
- 长度限制：无。
- 宽高/尺寸：弹窗宽 640px。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：disabledRowKeys 用于禁用项；draftSelectedKey 作为临时选中值。
- 动态标识生成规则：确认后 draftSelectedKey 写回 modelValue。

## 五、交互说明（动作 -> 结果）
1. 动作：点击输入框。
结果：打开弹窗。
2. 动作：输入关键字。
结果：按 nameKey 模糊过滤。
3. 动作：点击行并确定。
结果：回填 modelValue 并触发 confirm。
4. 动作：点击清空。
结果：清空值并触发 clear。

## 六、状态与边界
- 默认态：回显当前值。
- 空态：items 为空显示空列表。
- 禁用态：disabled=true 禁止打开。
- 错误态：禁用行不可选择。`
  }
];

function renderDoc(item) {
  return `# ${item.title} 需求说明\n\n${item.body}\n`;
}

fs.mkdirSync(baseDir, { recursive: true });
fs.writeFileSync(tplPath, template, 'utf8');

for (const item of docs) {
  const dir = path.join(baseDir, item.key);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'requirements.md'), renderDoc(item), 'utf8');
}

const mapping = {
  version: 'v1',
  updatedAt: '2026-04-17',
  description: '公共组件文档映射（src/components）',
  components: docs
    .map((item) => ({
      componentKey: item.key,
      componentPath: item.componentPath,
      requirementDocPath: `docs/spec/components/${item.key}/requirements.md`,
    }))
    .sort((a, b) => a.componentKey.localeCompare(b.componentKey, 'zh-Hans-CN')),
};

fs.writeFileSync(path.join(baseDir, 'mapping.json'), `${JSON.stringify(mapping, null, 2)}\n`, 'utf8');

console.log(`Generated ${docs.length} component docs.`);