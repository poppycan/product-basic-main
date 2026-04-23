# TimeFilterBar 需求说明

## 一、组件定位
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
- 错误态：非法时间由控件层拦截。
