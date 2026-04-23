# PolicyChangeOpenPrototypeDoc 需求说明

## 一、组件定位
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
- 错误态：加载失败时兜底。
