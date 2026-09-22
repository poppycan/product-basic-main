# 平台中心-设备配置 研发任务清单

## 前端任务
- 新增设备配置页 `src/pages/DeviceConfig.vue`：左侧设备树（单选必选）+ 右侧配置摘要卡 + 按设备类型显隐的配置 Tab。
- 新增数据驱动通用列表组件 `src/components/device-config/DeviceConfigTable.vue`：列渲染（text/tag/status）、对象统计过滤标签、关键字过滤、导出/删除/查看命令。
- 新增接口路由 Tab 组件 `src/components/device-config/InterfaceRouteTab.vue`：复用原设备接口路由表单，改为按当前设备过滤。
- 新增类型定义 `src/types/device-config.ts` 与 Mock `src/api/mock/device-config.ts`（覆盖四类设备与各 Tab 示例数据）。
- 设备树单选支持 `clearable=false`（`DeviceTreePanel.vue`、`设备树.单选.vue`）。
- 更新路由 `src/router/index.ts` 与设备管理头部入口 `DeviceManagementHeaderActions.vue`（设备接口路由 → 设备配置）。
- 页面说明接入统一说明弹窗 `PageDocDialog`，读取 `/docs/pages/device-config.md`。

## 后端任务
- 本期为原型阶段，配置摘要与各 Tab 数据使用 Mock；后续对接设备配置解析接口与删除命令下发接口。

## 联调任务
- 对接设备配置解析结果查询接口（配置大小、行数、解析/保存耗时、解析结果分类）。
- 对接删除命令生成与直接下发接口，联调工单下发入口。

## 测试任务
- 设备类型切换与 Tab 显隐校验（防火墙/路由交换/负载均衡/其它）。
- 对象统计过滤标签联动与数量口径校验。
- 关键字过滤与分页归 1 校验。
- 删除命令弹窗（工单下发置灰、直接下发二次确认）与查看命令复制校验。
- 接口路由 Tab 导入/导出/自定义路由与配置同步图标校验。
- 浅色/深色主题适配校验。

## 依赖与风险
- 依赖公共组件：DeviceTreeLayoutShell、设备树.单选、TableColumnSettingPopover、DialogPrototypeDoc、PageDocDialog。
- 依赖设备配置解析与命令下发的后端接口定义，接口未就绪前使用 Mock。
- 注意设备类型枚举一致性：`types/security-policy.ts` 的 DeviceType 使用 `load-balancer`。
