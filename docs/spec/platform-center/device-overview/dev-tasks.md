# 平台中心-网络设备概览 研发任务清单

## 1. 前端任务

### 1.1 类型定义 (`src/types/device-overview.ts`)
- 定义 `DeviceLocation` 类型：`'internet-boundary' | 'intranet-edge' | 'intranet-inner'`
- 定义 `DeviceOverview` 接口：设备ID、名称、IP、类型、组ID、组名、位置、启用状态、采集状态（normal/abnormal/stopped）、功能开关（analysis/compliance/backup/performance/hitAnalysis）、策略总数及问题数/异常数、对象总数及引用数、命中率及零命中/低命中策略数、接口数及路由条目数/直连/间接连接数、命中周趋势数组（最近7天命中次数）、告警周趋势数组（最近7天告警次数）、告警周总数、告警待处理数、综合评分及各维度得分明细
- 定义 `GlobalOverview` 接口：总设备数、覆盖设备数、综合评分和等级、各维度汇总数据
- 定义 `ScoreDimension` 类型：维度键、名称、权重、得分、等级
- 定义 `ScoreSettings` 接口：各维度权重配置（百分比，总和100%）、各等级阈值

### 1.2 Mock 数据 (`src/api/mock/device-overview.ts`)
- 基于 `mockDeviceTree`、`mockPolicies`、`mockPolicyHitAnalysisRows`、`mockInterfaceRoutes`、`mockAlarmEvents` 等现有 Mock 源，聚合生成每台设备的 `DeviceOverview` 数据
- 实现设备名称映射（告警数据中的设备名 → 概览设备名）
- 实现 `generateMockDeviceOverviews()` — 返回 `DeviceOverview[]`
- 实现 `getScoreSettings()` / `saveScoreSettings()` — localStorage 持久化
- 评分设置默认值（各维度权重、等级阈值）

### 1.3 评分引擎 (`src/composables/useDeviceOverviewScore.ts`)
- 实现设备级评分：`calcDeviceScore(device, settings): { score, level, breakdown }`
- 各维度得分规则：
  - **采集分析**（默认20%）：采集正常100分，异常30分，未采集0分
  - **策略健康度**（默认20%）：`(1 - 问题策略/策略总数) × 100`，总数为0得0分
  - **对象覆盖率**（默认10%）：`min(引用数/托管数, 1) × 100`，托管数为0得50分
  - **命中有效率**（默认15%）：`命中率 × (1 - 零命中率/2) × 100`，零命中率=零命中数/策略总数
  - **路由完整性**（默认10%）：`min(接口数/3, 1) × 30 + min(路由条数/10, 1) × 70`
  - **设备可用率**（默认10%）：启用100分，停用0分
  - **告警健康度**（默认15%）：无告警100分，仅低级别80分，有中级别60分，有高级别40分
- 实现全局评分：`calcGlobalOverview(devices, settings): GlobalOverview`
- 暴露响应式状态：`devices`, `globalOverview`, `settings`, `loading`
- 评分设置弹窗相关：权重校验（总和100%）、等级阈值校验

### 1.4 数据聚合 (`src/composables/useDeviceOverviewAggregation.ts`)
- 从多个 Mock 源按设备 ID 汇总全维度数据
- 告警数据按设备名称映射聚合，计算7日趋势和统计
- 命中趋势从 `HitAnalysisData.trend` 取最近7天 `count` 字段
- 响应式数据暴露：`allDevices`, `loading`, `error`

### 1.5 组件实现

#### `src/components/DeviceOverviewTrendSpark.vue`
- 纯 SVG 迷你趋势图，无外部依赖
- Props: `values: number[]`, `width`, `height`, `color`
- 折线 + 面积填充，显示日均值文字
- 无坐标轴、无图例、无网格线
- Tooltip：hover 显示每天数值

#### `src/components/DeviceOverviewScoreCard.vue`
- 展示全局评分、等级、覆盖率、各维度进度条
- 点击展开评分明细弹窗（ECharts 雷达图 + 得分明细表）

#### `src/components/DeviceOverviewFilterBar.vue`
- 设备组下拉选择器
- 设备类型多选标签
- 设备状态单选、位置多选、采集状态单选、评分等级多选、告警状态单选
- 关键词输入框
- 已激活条件计数显示（N/5），超限阻断
- 时间范围默认最近5分钟（当前往前5分钟 ~ 当前）
- 时间框后自动刷新下拉：5秒/10秒/30秒/1分钟刷新1次/不刷新，默认1分钟刷新1次；定时触发 `refresh` 事件，组件卸载时清理定时器

#### `src/components/DeviceOverviewCard.vue`
- 设备信息卡片，包含头区/状态区/数据区/趋势区/操作区
- 趋势区嵌入 `DeviceOverviewTrendSpark` × 2（命中+告警）
- 位置展示为彩色 Tag
- 标题行告警标签：仅高/中/低（不展示总数，折算逻辑不变）
- Emit `detail` 事件

#### `src/components/DeviceOverviewDetailPanel.vue`
- 侧面板/弹窗展示设备详细数据
- ECharts 雷达图展示各维度得分
- 原始数据摘要表
- 快速跳转按钮（策略分析/路由详情/告警中心/设备管理）

#### `src/components/AlarmPanel.vue`（右侧告警面板）
- 顶部过滤标签行：🔔总数 + 高/中/低 + 待处理/已处理（无时间前缀回显）
- 告警列表：等级标签 → 时间（原类型占位）→ 内容 → 状态；等级与状态标签复用顶部过滤标签样式；状态固定右侧、占位内左对齐；告警类型不单独展示

#### `src/components/DeviceDetailDialog.vue`（明细弹窗告警表）
- 表格列：等级 | 时间 | 告警内容 | 状态；等级与状态标签样式与过滤标签一致；状态列左对齐

### 1.6 主页面 (`src/pages/DeviceOverview.vue`)
- 布局：全宽，无设备树
- 自上而下：PageHeader → ScoreCard → FilterBar → CardGrid
- 卡片网格 CSS Grid 响应式（默认3列，≥1200px 4列，≤900px 2列，≤600px 1列）
- 使用 `useDeviceOverviewAggregation` + `useDeviceOverviewScore`
- watchEffect 监听过滤条件变化自动刷新
- 页头右上角：页面切换、页面管理（评分设置）、页面说明 icon
- 评分设置弹窗：权重滑块 + 等级阈值输入

### 1.7 路由与菜单配置
- `src/config/menu.ts`：菜单名「硬件监控」（原「设备概览」）
- `src/router/index.ts`：新增 `/device-overview` 路由
- `docs/spec/mapping.json`：新增路由映射

## 2. 联调任务
- 对接设备概览聚合接口（返回 `DeviceOverview[]` 和 `GlobalOverview`）
- 对接评分设置保存/读取接口（如后端存储则替换 localStorage 方案）
- 校验过滤条件、评分结果、卡片展示三者联动一致性

## 3. 测试任务
- 验证多维度过滤条各条件组合生效及 5 条件上限阻断
- 验证评分设置保存/取消/校验失败各分支
- 验证命中趋势图仅在命中分析已启用的设备上展示
- 验证告警趋势数据正确聚合展示
- 验证空态、加载失败等异常路径
- 验证卡片网格响应式布局适配

## 4. 风险与依赖
- 依赖设备管理、策略分析、命中分析、告警中心等现有 Mock 数据源
- 依赖 ECharts 库（实现雷达图）
- 评分权重默认值需产品确认后定稿
- 依赖文档映射与 public 文档副本持续同步
