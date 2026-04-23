# 设备组收起展开外壳 需求说明（公共组件）

## 一、组件定位
- 组件标识：device-tree-layout-shell
- 源码路径：src/components/DeviceTreeLayoutShell.vue
- 适用范围：需要左侧树区或面板区支持统一收起/展开的页面。

## 二、关键参数
- storageKey：记录展开收起状态。
- treeWidth：左侧区域宽度。

## 三、页面联动
- 左侧区域收起后，右侧主内容区自动扩展。
- 不影响页面查询区、工具栏和列表布局。
