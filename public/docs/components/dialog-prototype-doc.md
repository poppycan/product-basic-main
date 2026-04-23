# 原型说明按钮 需求说明（公共组件）

## 一、组件定位
- 组件标识：dialog-prototype-doc
- 源码路径：src/components/DialogPrototypeDoc.vue
- 适用范围：功能页面与弹窗页面的原型说明入口。

## 二、关键参数
- docKey：读取 dialogs 目录下说明文档。
- docUrl：读取指定 public 文档路径。
- businessShortName：业务简称。
- subDialogTitle：说明弹窗标题。

## 三、页面联动
- 点击按钮后在页面内弹出说明文档。
- 文档缺失时展示统一占位文案“文档建设中”。