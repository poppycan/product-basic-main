# 公共组件文档总索引

## 1. 说明
- 本分支用于沉淀 `src/components` 下公共组件的功能说明文档。
- 组件文档负责组件本体能力说明，页面文档仅保留组件概述与联动说明。

## 2. 映射文件
- 组件映射: docs/spec/components/mapping.json

## 3. 写作规范
- 组件需求文档必须使用模板: docs/spec/templates/component-requirements-template.md
- 每个组件至少包含一份 requirements.md。
- 交互点台账必须覆盖组件内部全部可交互控件。

## 4. 目录约定
- docs/spec/components/{component-key}/requirements.md
- 其中 component-key 使用 kebab-case。

## 5. 当前组件补充
- device-group-panel: 设备组公共面板组件，源码位于 src/components/DeviceGroupPanel.vue
