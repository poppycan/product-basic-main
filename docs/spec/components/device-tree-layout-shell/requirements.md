# DeviceTreeLayoutShell 需求说明

## 一、组件定位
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
- 错误态：localStorage 失败时降级为会话内状态。
