# 平台中心-设备管理-设备概览 研发任务清单

> 本清单始终展示**最新迭代**的研发任务。
> 当前最新迭代：设备管理-设备概览页面（卡片总览 + 统计横排折叠 + 跳转联动 + 设备维护弹窗）。

## 1. 前端任务

### 1.1 类型定义（`src/types/config-overview.ts`）
- 复用 `DeviceConfigOverview` 接口：设备基础信息、8 类对象计数、4 类策略计数、`tabCounts`（设备配置页各 Tab 条目计数）、对象状态分布、安全策略状态、采集/解析时间、备份/合规。

### 1.2 Mock 数据（`src/api/mock/config-overview.ts`）
- 复用 `getConfigOverviewDevices(settings)` 聚合设备卡片数据，按设备类型聚合对象/策略计数与 `tabCounts`。
- `CONFIG_TAB_ORDER` 定义各设备类型统计横排的 Tab 展示顺序（重要参数在前）。
- `CONFIG_TAB_META` 定义各 Tab 展示文案与跳转方式（安全策略跳安全策略页，其余跳设备配置对应 Tab）。
- 复用 `SECURITY_POLICY_DEVICE_ID_MAP` / `BACKUP_DEVICE_ID_MAP` 完成跨页设备 ID 映射。

### 1.3 页面（`src/pages/DeviceManagementDeviceOverview.vue`）
- `PageHeader`（variant=simple）+ `PageContent` 布局；页头右侧平铺「设备概览 / 设备列表 / 设备配置」页面切换。
- 过滤条：状态统计标签（总设备/正常设备/异常设备/停用备份/启用备份）、关键字输入框、统计全展示开关、重新采集、排序设置。
- 卡片网格：`PolicyConfigOverviewCard` 按过滤与排序结果渲染；空态「没有匹配的设备」。
- 设备维护弹窗：编辑设备、更新配置；设备明细复用 `ConfigOverviewDetailDialog`。

### 1.4 卡片（`src/components/PolicyConfigOverviewCard.vue`）
- 头区：设备类型图标、名称、主备标签、备份标签（可点击跳设备备份页）、操作区（下载配置/配置对比/配置预览/更多下拉）。
- 统计横排：5 列网格，按 `CONFIG_TAB_ORDER` 平铺，数据为 0 的统计项不展示，默认 3 行，超出折叠到「更多」；`showAllStats` 为 true 时展示全部统计块。
- 统计项点击：安全策略跳安全策略页，其余跳设备配置页对应 Tab。
- 底部：采集/解析相对时间（失败态「—」+ 感叹号）、文件大小｜行数。

### 1.5 跳转联动
- 卡片主体点击 → 设备配置页 `?deviceId=<id>`。
- 统计项 → 安全策略页 `?deviceId=<映射ID>` 或设备配置页 `?deviceId=<id>&tab=<key>`。
- 备份标签 → 设备备份页 `?deviceId=<映射ID>`。

## 2. 数据层任务
- 复用 `src/types/config-overview.ts`、`src/api/mock/config-overview.ts` 数据源，不新增独立数据层。

## 3. 联调任务
- 对齐跳转 query 参数名与目标页读取逻辑（deviceId/tab）。
- 对齐 Tab key 字典：卡片统计项 → 设备配置页 `TAB_DEFS.key` 一一对应。

## 4. 测试任务
- 功能测试：统计标签/关键字/排序设置/统计全展示联合生效、统计横排 3 行折叠与展开、统计项与备份标签跳转、重新采集阻断提示。
- 弹窗测试：编辑设备、更新配置（配置导入禁用切换）、设备明细、删除确认。
- 回归测试：设备配置页/安全策略页/设备备份页新增 query 初始化后，原默认选中逻辑不受影响。

## 5. 依赖与风险
- 依赖：设备配置页 `TAB_DEFS` 结构稳定、安全策略页优化类型与命中数据可用。
- 风险：统计横排 3 行折叠与统计全展示开关的状态一致性。
- 缓解：切换统计全展示开关时重置单卡「更多/收起」状态，补充单测覆盖。

## 6. 里程碑
- M1 页面骨架 + 卡片静态渲染（统计横排 3 行折叠）。
- M2 过滤/排序/跳转联动 + 设备维护弹窗。
- M3 全量验收。

## 7. 完成定义（DoD）
- 页面卡片显隐、跳转联动与 PRD 一致。
- 类型检查零错误、全量单测通过。
- 页面说明（requirements）与 PRD 文档同步一致。
