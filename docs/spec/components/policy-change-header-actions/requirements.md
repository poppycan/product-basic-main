# PolicyChangeHeaderActions 需求说明

## 一、组件定位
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
- 错误态：路由异常时无高亮。
