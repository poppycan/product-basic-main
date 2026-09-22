# 策略分析-配置概览 研发任务清单

> 本清单始终展示**最新迭代**的研发任务。
> 当前最新迭代：配置概览页面初版（卡片总览 + 评分 + 跳转联动 + 明细弹窗）。

## 1. 前端任务

### 1.1 入口与路由
- 在 `src/components/PolicyAnalysisHeaderActions.vue` 的 `entries` 中于「安全策略」后插入「配置概览」，路径 `/policy-analysis/config-overview`。
- 在 `src/router/index.ts` 的 `policy-analysis.children` 中新增 `config-overview` 路由，组件 `@/pages/PolicyAnalysisConfigOverview.vue`。
- 在 `src/pages/PolicyAnalysis.vue` 中注册 `config-overview` 面包屑（`BREADCRUMB_MAP`）、副标题与页面说明入口（`pageDocTopActions`）。

### 1.2 页面与卡片
- 新建 `src/pages/PolicyAnalysisConfigOverview.vue`：过滤条（设备组/设备类型/评分等级/搜索）+ 卡片网格，布局对齐硬件监控页（`DeviceOverview.vue`）。
- 新建 `src/components/PolicyConfigOverviewCard.vue`：四段式卡片（头区/meta/对象区/策略区/保障区），视觉对齐 `DeviceOverviewCard.vue`。
- 对象区 8 类对象块、策略区安全策略/ACL/Pool/VS 块按设备类型显隐；异常对象块红色状态。
- 「其它」类型设备渲染解析失败态卡片（复用 `failReason` 文案）。

### 1.3 跳转联动
- 对象区 8 类字段 → 设备配置页对应 Tab（`zone/interface/interface-route/nat/address-object/service-object/time-object/app-object`）。
- 安全策略 → 策略分析-安全策略页。
- ACL/Pool/VS → 设备配置页对应 Tab（`acl/pool/vs`）。
- 备份数量 → 设备备份页。
- 统一 `?deviceId=<id>&tab=<key>` query 约定。

### 1.4 目标页路由参数联动改造（前置依赖）
- `src/pages/DeviceConfig.vue`：读 `route.query.deviceId` 初始化 `selectedDeviceId`，读 `route.query.tab` 初始化 `activeTab`。
- `src/pages/PolicyAnalysisSecurityPolicy.vue`：读 `route.query.deviceId` 初始化 `selectedDeviceIds`。
- `src/pages/DeviceConfigBackup.vue`：读 `route.query.deviceId` 初始化 `selectedDeviceIds`。

### 1.5 保障区
- 最近采集时间 / 最近解析时间：失败态显示"—" + 前置感叹号，hover 展示失败原因（`collectionFailReason` / `failReason`），交互复用 `DeviceOverviewCard` 采集失败警示 icon。
- 备份：启用显示「✅ 启用 · N 份」（数量可点击），未启用显示「❌ 未启用」。
- 最近合规分析（仅防火墙）：四态标签（合规/违规/未分析/异常），对齐 `ComplianceAnalysis.vue` 映射。

### 1.6 评分与设置
- 卡片头区渲染评分徽标（得分 + 等级 + 颜色）。
- 新建「评分设置」弹窗：扣分值/启用开关、占比档位分、等级阈值，含恢复默认与实时预览。
- 入口：页面右上角「页面管理」下拉 →「评分设置」。

### 1.7 明细弹窗
- 新建设备明细弹窗：顶部设备基础信息（名称/IP/类型/品牌/型号/设备组），主体复用设备配置页右侧完整信息（配置摘要 + 按类型显隐的配置 Tab）。

## 2. 数据层任务
- 新建 `src/types/config-overview.ts`：`DeviceConfigOverview`、对象/策略计数结构、`ConfigScoreSettings`、`ConfigScoreLevel` 等类型。
- 新建 `src/api/mock/config-overview.ts`：按设备类型聚合对象/策略计数、采集/解析/备份/合规字段，复用 `device-config.ts`、`device-overview.ts`、`security-policy.ts` 数据源。
- 补齐 mock 摘要「接口」计数（现 `mockDeviceConfigSummaries` 缺接口项）。
- 评分计算函数：100 分扣分制，按设备类型取通用项 + 防火墙专属项子集；待优化/僵尸按占比分档；输出得分与等级。

## 3. 联调任务
- 对齐跳转 query 参数名与三个目标页读取逻辑（deviceId/tab）。
- 对齐 Tab key 字典（卡片块 → `TAB_DEFS.key` 一一对应）。
- 对齐评分口径：扣分项、单类上限、占比分档、等级阈值与 PRD 第 5 节一致。

## 4. 测试任务
- 功能测试：三类设备显隐、其它类型失败态、8 类对象/ACL/Pool/VS/备份跳转联动、采集/解析失败态 hover、明细弹窗。
- 评分测试：8 项扣分（4 通用 + 4 防火墙专属）默认值与上限、占比分档边界（10%/30%）、等级阈值边界（90/75/60）、不评分项（长期未解析、ACL/Pool/VS）。
- 回归测试：设备配置页/安全策略页/设备备份页新增 query 初始化后，原默认选中逻辑不受影响。

## 5. 依赖与风险
- 依赖：设备配置页 `TAB_DEFS` 结构稳定、安全策略页优化类型与命中数据可用。
- 风险：三目标页 query 联动改造影响原有默认选中行为。
- 缓解：query 缺省时回退原默认逻辑，补充单测覆盖。

## 6. 里程碑
- M1 入口/路由/页面骨架 + 卡片静态渲染。
- M2 三目标页 query 联动 + 跳转 + 明细弹窗。
- M3 评分计算 + 评分设置弹窗 + 全量验收。

## 7. 完成定义（DoD）
- 配置概览页面卡片显隐、跳转联动、评分计算与 PRD 一致。
- 类型检查零错误、全量单测通过。
- 页面说明（requirements）与 PRD 文档同步一致。
