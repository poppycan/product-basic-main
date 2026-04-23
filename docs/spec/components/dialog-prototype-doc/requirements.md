# DialogPrototypeDoc 需求说明

## 一、组件定位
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
- 错误态：网络异常不抛错，统一兜底。
