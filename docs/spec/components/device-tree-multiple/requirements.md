# 设备树.复选 需求说明

## 一、组件定位
- 组件标识：device-tree-multiple
- 源码路径：src/components/设备树.复选.vue
- 底层组件：DeviceTreePanel + DeviceFetchTag
- 适用范围：多设备批量过滤。
- 不适用范围：严格单选过滤。

## 二、文案与按钮（必须完整）
- 按钮：继承 DeviceTreePanel 全部按钮。
- 菜单项：继承 DeviceTreePanel（仅父组右键菜单，右键仅作用当前节点）。
- 弹窗标题：继承 DeviceTreePanel。
- 提示文案：title 默认"设备"。

## 三、数值与默认值（必须完整）
- 默认值：selectedIds 默认 []。
- 长度限制：继承 DeviceTreePanel。
- 宽高/尺寸：继承 DeviceTreePanel。
- 延迟/时间：继承 DeviceTreePanel。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：mode 固定 multiple。
- 路由/键名：v-model:selectedIds。
- 动态标识生成规则：全部继承 DeviceTreePanel + DeviceFetchTag。

## 五、交互说明（动作 -> 结果）
1. 动作：勾选设备。
结果：selectedIds 收集全部勾选设备。
2. 动作：取消全部勾选。
结果：右侧恢复全量展示。
3. 动作：右键父组。
结果：仅作用于右键目标节点，不对全部勾选批量执行。
4. 动作：点击设备标签。
结果：弹出标签操作菜单（继承 DeviceFetchTag 行为）。
5. 动作：标签操作菜单中点击"更新配置"。
结果：打开更新配置弹窗（继承 DeviceTreePanel 行为）。

## 六、状态与边界
- 默认态：selectedIds=[] 表示不过滤；各设备右侧显示配置更新时间标签。
- 空态：空树可渲染。
- 禁用态：默认组编辑/删除禁用。
- 错误态：校验失败提示并中断。
- 标签超期态：lastConfigUpdatedAt 距今 >7 天 → 标签变红。
