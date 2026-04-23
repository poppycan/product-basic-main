# 选择弹窗 需求说明

## 一、组件定位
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
- 错误态：禁用行不可选择。
