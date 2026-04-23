# 设备树.单选 需求说明

## 一、组件定位
- 组件标识：device-tree-single
- 源码路径：src/components/设备树.单选.vue
- 适用范围：单设备过滤。
- 不适用范围：多设备并集过滤。

## 二、文案与按钮（必须完整）
- 按钮：继承 DeviceTreePanel 全部按钮与菜单。
- 菜单项：继承 DeviceTreePanel。
- 弹窗标题：继承 DeviceTreePanel。
- 提示文案：title 默认“设备”。

## 三、数值与默认值（必须完整）
- 默认值：selectedId 默认 null，title 默认“设备”。
- 长度限制：继承 DeviceTreePanel（组名 32、设备名 64）。
- 宽高/尺寸：继承 DeviceTreePanel（宽 260）。
- 延迟/时间：继承 DeviceTreePanel（id 使用 Date.now()）。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：mode 固定 single。
- 路由/键名：v-model:selectedId。
- 动态标识生成规则：无新增规则。

## 五、交互说明（动作 -> 结果）
1. 动作：单击设备节点。
结果：右侧过滤为该设备。
2. 动作：再次点击同设备。
结果：取消选中，右侧恢复展示全部设备。
3. 动作：右键父组/子设备。
结果：打开对应右键菜单并执行增删改流程。

## 六、状态与边界
- 默认态：selectedId=null，表示不过滤。
- 空态：无设备时空树。
- 禁用态：默认组操作禁用。
- 错误态：操作失败展示 message。
