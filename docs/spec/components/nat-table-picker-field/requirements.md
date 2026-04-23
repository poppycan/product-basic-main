# NatTablePickerField 需求说明

## 一、组件定位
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
- 错误态：rowKey 不合法时无法正确选中。
