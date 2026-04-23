# PageHeader 需求说明

## 一、组件定位
- 组件标识：page-header
- 源码路径：src/components/PageHeader.vue
- 适用范围：页面头部标准化展示。
- 不适用范围：弹窗头。

## 二、文案与按钮（必须完整）
- 按钮：返回按钮（showBack）；首页面包屑入口。
- 菜单项：无。
- 弹窗标题：无。
- 提示文案：默认面包屑“首页”；标题、副标题、标签由 props 给出。

## 三、数值与默认值（必须完整）
- 默认值：title=''，subtitle=''，tag=''，showBack=false，showEmptyIcon=false，size='medium'，variant='default'。
- 长度限制：无。
- 宽高/尺寸：由样式系统控制。
- 延迟/时间：无。

## 四、关键标识（必须完整）
- 常量：无。
- 枚举值：variant='default'|'simple'。
- 路由/键名：无固定路由。
- 动态标识生成规则：variant 决定单行或双行头布局。

## 五、交互说明（动作 -> 结果）
1. 动作：点击返回。
结果：触发 back。
2. 动作：点击首页。
结果：触发 home。
3. 动作：插槽注入 breadcrumb/actions/extra/icon/title-append。
结果：对应区域替换默认内容。

## 六、状态与边界
- 默认态：按 variant 渲染。
- 空态：title 为空仍保留结构。
- 禁用态：无。
- 错误态：无。
