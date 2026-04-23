# SecurityPolicyDeviceTree 需求说明

## 一、组件定位
- 组件标识：security-policy-device-tree
- 源码路径：src/components/SecurityPolicyDeviceTree.vue
- 适用范围：安全策略页多选设备树封装。
- 不适用范围：单选场景。

## 二、文案与按钮（必须完整）
- 按钮：继承设备树.复选。
- 菜单项：继承设备树.复选。
- 弹窗标题：继承设备树.复选。
- 提示文案：title 默认“设备”。

## 三、数值与默认值（必须完整）
- 默认值：selectedIds 默认 []，title 默认“设备”。
- 长度限制：继承 DeviceTreePanel。
- 宽高/尺寸：继承 DeviceTreePanel。
- 延迟/时间：继承 DeviceTreePanel。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：无。
- 路由/键名：v-model:selectedIds。
- 动态标识生成规则：无。

## 五、交互说明（动作 -> 结果）
1. 动作：勾选设备。
结果：更新 selectedIds，供右侧列表过滤。
2. 动作：树内增删改操作。
结果：透传 update:groups 到父级。

## 六、状态与边界
- 默认态：无勾选。
- 空态：空树可显示。
- 禁用态：默认组禁用编辑/删除。
- 错误态：校验失败提示。
