# PolicyAnalysisHeaderActions 需求说明

## 一、组件定位
- 组件标识：policy-analysis-header-actions
- 源码路径：src/components/PolicyAnalysisHeaderActions.vue
- 适用范围：策略分析页签切换。
- 不适用范围：策略变更页签。

## 二、文案与按钮（必须完整）
- 按钮：安全策略、对象托管、命中分析。
- 菜单项：当页签数量超过最大平铺数时，超出项收纳到“更多”。
- 弹窗标题：无。
- 提示文案：无。

## 三、数值与默认值（必须完整）
- 默认值：无 props。
- 最大平铺数：4。
- 长度限制：无。
- 宽高/尺寸：统一按钮样式。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：/policy-analysis/security-policy、/policy-analysis/object-hosting、/policy-analysis/hit-analysis。
- 动态标识生成规则：route.path 命中时对应按钮高亮；超出最大平铺数时，当前页签优先保留在平铺区，其余超出项收纳到“更多”。

## 五、交互说明（动作 -> 结果）
1. 动作：点击安全策略。
结果：跳转 /policy-analysis/security-policy。
2. 动作：点击对象托管。
结果：跳转 /policy-analysis/object-hosting。
3. 动作：点击命中分析。
结果：跳转 /policy-analysis/hit-analysis。
4. 动作：点击“更多”中的页签项。
结果：跳转对应路由。

## 六、状态与边界
- 默认态：当前路由按钮高亮。
- 空态：无。
- 禁用态：无。
- 错误态：未命中路由时无高亮。
- 溢出态：当页签数量超过最大平铺数时，超出项统一收纳到“更多”。
