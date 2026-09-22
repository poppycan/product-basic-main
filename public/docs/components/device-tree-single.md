# 设备树.单选 需求说明

## 一、组件定位
- 组件标识：device-tree-single
- 源码路径：src/components/设备树.单选.vue
- 底层组件：DeviceTreePanel + DeviceFetchTag
- 适用范围：单设备过滤。
- 不适用范围：多设备并集过滤。

## 二、文案与按钮（必须完整）
- 按钮：继承 DeviceTreePanel 全部按钮与菜单。
- 菜单项：继承 DeviceTreePanel（仅父组右键菜单）。
- 弹窗标题：继承 DeviceTreePanel。
- 提示文案：title 默认"设备"。

## 三、数值与默认值（必须完整）
- 默认值：selectedId 默认 null，title 默认"设备"。
- 长度限制：继承 DeviceTreePanel（组名 32、设备名 64）。
- 宽高/尺寸：继承 DeviceTreePanel（宽 260）。
- 延迟/时间：继承 DeviceTreePanel。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：mode 固定 single。
- 路由/键名：v-model:selectedId。
- 动态标识生成规则：全部继承 DeviceTreePanel + DeviceFetchTag。

## 五、交互说明（动作 -> 结果）
1. 动作：单击设备节点。
结果：右侧过滤为该设备。
2. 动作：再次点击同设备。
结果：取消选中，右侧恢复展示全部设备。
3. 动作：右键父组。
结果：打开父组右键菜单（添加设备/添加组/编辑组/删除组）。
4. 动作：点击设备标签。
结果：弹出标签操作菜单（继承 DeviceFetchTag 行为）。
5. 动作：标签操作菜单中点击"更新配置"。
结果：打开更新配置弹窗（继承 DeviceTreePanel 行为）。

## 六、状态与边界
- 默认态：selectedId=null，表示不过滤；各设备右侧显示配置更新时间标签。
- 空态：无设备时空树。
- 禁用态：默认组操作禁用。
- 错误态：操作失败展示 message。
- 标签超期态：lastConfigUpdatedAt 距今 >7 天 → 标签变红。
