# 策略分析-命中分析 需求清单（细颗粒标准版）

## 1. 页面目标与边界
- 目标：提供命中统计视角下的策略检索、筛选、批量操作与阈值配置能力。
- 边界：本页聚焦分析与筛选，不承载真实下发执行流程；导出/收敛等当前为 Mock 占位行为。

## 2. 页面结构
- 左侧区域: 单选设备树（DeviceTreePanel single 模式，支持右键菜单）。
- 右侧顶部: 命中统计标签 + 时间筛选 + 设置入口。
- 右侧中部: 查询条件区（主筛选 + 更多条件）。
- 右侧工具栏: 导出、策略回收、策略收敛、更多、关键字、刷新、列设置。
- 右侧主体: 表格（固定每页 10 行，空行补齐）+ 分页。
- 弹窗: 命中分析设置弹窗。

## 3. 交互点总表（逐项）

| interactionId | area | controlName | controlType | trigger | precondition | selectMode | editableState | validationRules | validationTiming | validationMessage | successResult | failureResult | sideEffects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PA-HA-TREE-001 | 左侧设备树 | 设备节点选择 | tree-node | click | 节点为设备 | 单选，可取消 | 可编辑 | 无 | 点击时 | 无 | selectedDeviceId 更新，列表按设备过滤 | 无 | currentPage 重置为 1 |
| PA-HA-TREE-002 | 左侧设备树 | 设备节点右键菜单 | context-menu | right-click | 命中设备节点 | 不适用 | 可操作 | 无 | 点击菜单项时 | 设备管理/详情等占位提示 | 执行对应占位动作 | 无 | 关闭右键菜单 |
| PA-HA-TREE-003 | 左侧设备树 | 组节点右键菜单 | context-menu | right-click | 命中组节点 | 不适用 | 可操作（默认组部分禁用） | 默认组禁删禁编 | 点击菜单项时 | 禁用项不可点 | 可添加设备/组 | 违规操作被禁用 | 组更新后树重渲染 |
| PA-HA-TOP-001 | 顶部统计 | 标签筛选（总数） | tag | click | 无 | 单选组（与其它标签互斥） | 可编辑 | 无 | 点击时 | 无 | statFilter=total，过滤结果刷新 | 无 | currentPage 重置为 1 |
| PA-HA-TOP-002 | 顶部统计 | 标签筛选（超7天） | tag | click | 无 | 单选组 | 可编辑 | 无 | 点击时 | 无 | statFilter=noHit7，过滤结果刷新 | 无 | currentPage 重置为 1 |
| PA-HA-TOP-003 | 顶部统计 | 标签筛选（超30天） | tag | click | 无 | 单选组 | 可编辑 | 无 | 点击时 | 无 | statFilter=noHit30，过滤结果刷新 | 无 | currentPage 重置为 1 |
| PA-HA-TOP-004 | 顶部统计 | 标签筛选（超半年） | tag | click | 无 | 单选组 | 可编辑 | 无 | 点击时 | 无 | statFilter=noHitHalfYear | 无 | currentPage 重置为 1 |
| PA-HA-TOP-005 | 顶部统计 | 标签筛选（低命中） | tag | click | 无 | 单选组 | 可编辑 | 无 | 点击时 | 无 | statFilter=lowHit | 无 | currentPage 重置为 1 |
| PA-HA-TOP-006 | 顶部统计 | 标签筛选（高命中） | tag | click | 无 | 单选组 | 可编辑 | 无 | 点击时 | 无 | statFilter=highHit | 无 | currentPage 重置为 1 |
| PA-HA-TOP-007 | 顶部统计 | 时间筛选 | date-range | change | 无 | 单选范围 | 可编辑 | 时间组件内建校验 | 选择时间时 | 组件默认提示 | baseRows 按时间范围过滤 | 非法输入不生效 | currentPage 重置为 1，queryDay 更新 |
| PA-HA-TOP-008 | 顶部统计 | 设置按钮 | icon-button | click | 无 | 不适用 | 可编辑 | 无 | 点击时 | 无 | 打开 settingsVisible 弹窗 | 无 | 无 |
| PA-HA-FLT-001 | 查询区 | 名称/ID 输入 | input | input | 无 | 不适用 | 可编辑 | 无 | 查询按钮触发时生效 | 无 | 作为过滤条件参与 matchQuery | 无 | 无 |
| PA-HA-FLT-002 | 查询区 | IP 输入 | input | input | 无 | 不适用 | 可编辑 | 无 | 查询按钮触发时生效 | 无 | 作为过滤条件参与 matchQuery | 无 | 无 |
| PA-HA-FLT-003 | 查询区 | 源IP 输入 | input | input | 无 | 不适用 | 可编辑 | 无 | 查询按钮触发时生效 | 无 | 作为过滤条件参与 matchQuery | 无 | 无 |
| PA-HA-FLT-004 | 查询区 | 目的IP 输入 | input | input | 无 | 不适用 | 可编辑 | 无 | 查询按钮触发时生效 | 无 | 作为过滤条件参与 matchQuery | 无 | 无 |
| PA-HA-FLT-005 | 查询区 | 更多筛选按钮 | popover-button | click | 无 | 不适用 | 可编辑 | 无 | 点击时 | 无 | 打开更多筛选 popover | 无 | moreFilterVisible 切换 |
| PA-HA-FLT-006 | 查询区 | 查询按钮 | button | click | 无 | 不适用 | 可编辑 | 无硬校验 | 点击时 | 无 | currentPage=1，按当前条件过滤 | 无 | 结果列表刷新 |
| PA-HA-FLT-007 | 查询区 | 重置按钮 | button | click | 无 | 不适用 | 可编辑 | 无 | 点击时 | 无 | 清空查询条件 | 无 | 不自动刷新，待用户点查询 |
| PA-HA-TB-001 | 工具栏 | 导出 | button | click | 无 | 不适用 | 可编辑 | 无 | 点击时 | 导出任务已提交（Mock） | 提示成功 | 无 | 无 |
| PA-HA-TB-002 | 工具栏 | 策略回收 | button | click | 已勾选至少1行 | 多选行 | 可编辑 | selectedRows.length > 0 | 点击时 | 未勾选提示“请先勾选策略” | 提示“策略回收已提交（Mock）” | 阻断提交 | 无 |
| PA-HA-TB-003 | 工具栏 | 策略收敛 | button | click | 无 | 不适用 | 可编辑 | 无 | 点击时 | 策略收敛（Mock） | 提示信息 | 无 | 无 |
| PA-HA-TB-004 | 工具栏 | 更多下拉 | dropdown | click/command | 无 | 单命令 | 可编辑 | 无 | 点击命令时 | {cmd}（Mock） | 提示信息 | 无 | 无 |
| PA-HA-TB-005 | 工具栏 | 关键字搜索 | input | input | 无 | 不适用 | 可编辑 | 无 | 实时计算时 | 无 | 过滤 filteredRows | 无 | 与主筛选叠加 |
| PA-HA-TB-006 | 工具栏 | 刷新 | icon-button | click | 无 | 不适用 | 可编辑 | 无 | 点击时 | 已刷新（Mock） | 清空关键字并回到第一页 | 无 | currentPage=1 |
| PA-HA-TB-007 | 工具栏 | 列设置 | popover | click/change | 无 | 多选列配置 | 可编辑 | 子字段至少保留1项（由公共组件保证） | 配置时 | 组件内提示 | 表格列即时更新 | 非法配置阻断 | 列配置写本地存储 |
| PA-HA-TBL-001 | 表格 | 行勾选 | checkbox | click | 行非空行 | 多选 | 可编辑 | 空行不可勾选 | 勾选时 | 无 | selectedRows 更新 | 空行不可选 | 用于策略回收前置判断 |
| PA-HA-TBL-002 | 表格 | 分页切换 | pagination | click pager | filteredRows 有数据 | 单选页 | 可编辑 | 页码范围校验 | 切页时 | 组件默认 | currentPage 更新 | 越界自动回收 | 渲染当前页数据 |
| PA-HA-DLG-001 | 设置弹窗 | 命中率范围滑块 | slider-range | drag/change | settingsVisible=true | 双值范围 | 可编辑 | 0-100，左<=右 | 保存时生效 | 组件默认 | 更新 hitRateRange | 非法值不生效 | 影响低/高命中判定 |
| PA-HA-DLG-002 | 设置弹窗 | 命中统计周期 | input-number | change | settingsVisible=true | 单值 | 可编辑 | 1-365 | 实时校验 | 组件默认 | 更新 statPeriodDays | 超范围被限制 | 保存后持久化 |
| PA-HA-DLG-003 | 设置弹窗 | 更新频率下拉 | select | change | settingsVisible=true | 单选 | 可编辑 | 仅允许配置项 | 选择时 | 组件默认 | 更新 refreshInterval | 非法值不可选 | 保存后持久化 |
| PA-HA-DLG-004 | 设置弹窗 | 保存 | button | click | settingsVisible=true | 不适用 | 可编辑 | 无额外阻断 | 点击时 | 设置已保存 | 写入 localStorage 并关闭弹窗 | 无 | 后续刷新恢复配置 |

## 4. 检索与过滤规则

### 4.1 过滤顺序
- 第1层: 设备过滤（selectedDeviceId）。
- 第2层: 时间范围过滤（dateRange，命中时间 lastHitAt 必须在范围内）。
- 第3层: 状态标签过滤（statFilter + 命中率阈值）。
- 第4层: 查询条件过滤（名称/ID、IP、源IP、目的IP、端口、用户角色、设备名、设备IP）。
- 第5层: 列表关键字过滤（listKeyword 全文模糊匹配）。

### 4.2 状态标签口径
- total: 全部。
- noHit7: 无命中或距离 queryDay 超过 7 天。
- noHit30: 无命中或距离 queryDay 超过 30 天。
- noHitHalfYear: 无命中或距离 queryDay 超过 6 个自然月。
- lowHit: hitRatePercent(row) < lowBelowPct。
- highHit: hitRatePercent(row) > highAbovePct。

### 4.3 queryDay 定义
- 若选择时间范围: 取结束日的日历日零点。
- 未选择时间范围: 取今日日历日零点。

## 5. 列表与分页规则
- PAGE_SIZE 固定为 10。
- 当前页数据不足 10 条时，补齐空行对象（__empty=true）。
- 空行行为:
	- 不可勾选。
	- 不显示业务字段内容。
- 统计总数显示 filteredRows.length（不含空行）。

## 6. 字段编辑性与选择规则
- 设备树: 单选设备，可取消选中。
- 查询输入框: 全部可编辑、可清空。
- 状态标签: 单选互斥。
- 表格勾选: 多选，仅真实行可选。
- 设置弹窗字段: 全部可编辑，按组件约束校验。

## 7. 校验规则字典

| ruleId | ruleName | ruleExpr | timing | blockSubmit | message |
| --- | --- | --- | --- | --- | --- |
| PA-HA-RULE-001 | 策略回收必须勾选 | selectedRows.length > 0 | 点击“策略回收”时 | 是 | 请先勾选策略 |
| PA-HA-RULE-002 | 命中率范围合法 | 0 <= left <= right <= 100 | 滑块调整/保存时 | 否（组件限制） | 组件默认提示 |
| PA-HA-RULE-003 | 统计周期范围合法 | 1 <= statPeriodDays <= 365 | 输入时 | 否（组件限制） | 组件默认提示 |

## 8. 提示文案字典

| sceneId | scene | level | message | triggerPoint |
| --- | --- | --- | --- | --- |
| PA-HA-MSG-001 | 导出提交 | success | 导出任务已提交（Mock） | 点击“导出” |
| PA-HA-MSG-002 | 回收阻断 | warning | 请先勾选策略 | 点击“策略回收”且未勾选 |
| PA-HA-MSG-003 | 回收提交 | success | 策略回收已提交（Mock），共 {n} 条 | 点击“策略回收”且已勾选 |
| PA-HA-MSG-004 | 收敛占位 | info | 策略收敛（Mock） | 点击“策略收敛” |
| PA-HA-MSG-005 | 更多命令占位 | info | {cmd}（Mock） | 选择更多下拉命令 |
| PA-HA-MSG-006 | 刷新完成 | success | 已刷新（Mock） | 点击刷新按钮 |
| PA-HA-MSG-007 | 设置保存 | success | 设置已保存 | 设置弹窗点击保存 |

## 9. 异常与边界
- 无数据: 表格显示空行补齐，分页总数为 0。
- 空行保护: 空行不可选，防止误触批量操作。
- 时间范围不选: 默认全量时间，不阻断检索。
- lastHitAt 为空: 视为“未命中”，参与 noHit7/noHit30/noHitHalfYear。
- Mock 占位行为: 导出、收敛、更多命令当前仅提示，不执行真实后端动作。

## 10. 接口草案
- GET /api/policy-analysis/hit-analysis/list
- GET /api/policy-analysis/hit-analysis/stats
- POST /api/policy-analysis/hit-analysis/export
- POST /api/policy-analysis/hit-analysis/recycle

## 11. 验收用例矩阵

| caseId | interactionId | caseType | precondition | step | expectedResult |
| --- | --- | --- | --- | --- | --- |
| PA-HA-CASE-001 | PA-HA-TREE-001 | 正向 | 页面已加载 | 选择设备 A | 仅展示 deviceId=A 的策略 |
| PA-HA-CASE-002 | PA-HA-TOP-002 | 正向 | 有超过 7 天无命中数据 | 点击“超7天无命中” | 列表仅剩 noHit7 数据，页码归 1 |
| PA-HA-CASE-003 | PA-HA-FLT-006 | 正向 | 已输入名称关键字 | 点击查询 | 列表按条件过滤 |
| PA-HA-CASE-004 | PA-HA-TB-002 | 异常 | 未勾选任何行 | 点击策略回收 | 阻断并提示“请先勾选策略” |
| PA-HA-CASE-005 | PA-HA-TB-002 | 正向 | 已勾选 2 行 | 点击策略回收 | 提示提交成功，条数为 2 |
| PA-HA-CASE-006 | PA-HA-DLG-004 | 正向 | 打开设置弹窗并修改参数 | 点击保存 | 提示保存成功，弹窗关闭并持久化 |
| PA-HA-CASE-007 | PA-HA-TBL-001 | 异常 | 当前页存在空行 | 尝试勾选空行 | 空行不可被勾选 |

## 12. 页面信息（审查附录）
- routePath: /policy-analysis/hit-analysis
- routeName: policy-analysis-hit-analysis
- module: policy-analysis
- feature: hit-analysis
- pageComponent: src/pages/PolicyAnalysisHitAnalysis.vue
- deviceTreeComponent: src/components/设备树.单选.vue
- 文档版本: v1.0
