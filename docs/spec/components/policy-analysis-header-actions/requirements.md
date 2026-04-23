# PolicyAnalysisHeaderActions 需求说明

## 一、组件定位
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
- 错误态：未命中路由时无高亮。
