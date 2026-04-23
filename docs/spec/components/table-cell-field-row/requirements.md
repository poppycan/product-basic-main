# TableCellFieldRow 需求说明

## 一、组件定位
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
- 错误态：无。
