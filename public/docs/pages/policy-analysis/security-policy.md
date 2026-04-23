# 策略分析-安全策略 

## 1. 页面目标与边界
- 目标: 提供按设备维度的安全策略检索、标签统计、明细查看与优化入口。
- 边界:
	- 本页负责前台筛选、展示、统计、跳转。
	- 本页不直接下发设备配置，设备相关右键操作当前为占位行为（提示/本地演示）。

## 2. 页面布局与分区
- 左区: 设备树面板（可收起/展开，支持右键菜单）。
- 右区:
	- 检索区（普通/高级两种模式）
	- 常用检索区（本地收藏）
	- 标签统计区（生命周期/质量/风险/业务标签，可折叠）
	- 列表区（支持列设置、批量选择、分页、空行补齐）

## 3. 设备树规则（重点）

### 3.1 页面侧规则（概述）
- 本页只定义“设备过滤如何影响右侧策略列表”的页面行为，不展开公共组件内部实现细节。
- 设备树属于公共组件，详细交互（右键菜单、新增编辑删除、默认组约束、校验规则、提示文案）请点击页面说明弹窗顶部“公共组件说明”中的设备树 icon 查看。

### 3.2 本页与公共组件的职责边界
- 页面职责：接收 selectedDeviceIds 并用于检索过滤；未选设备时表示不过滤。
- 组件职责：设备树展示、搜索、右键菜单、弹窗交互、组与设备维护。

## 4. 检索模式与逻辑（重点）

### 4.1 普通检索（normal）
- 目标字段支持:
	- IP、 dstip_dstport、src_dst_dstport、id、name、desc、 optimizeType、 srcZone、 dstZone、action、 status、priority
- 分段输入:
	- ip_port: 2 段（IP + 端口）
	- dstip_dstport: 2 段（目的IP + 目的端口）
	- src_dst_dstport: 3 段（源IP + 目的IP + 目的端口）
	- 其余目标: 1 段

### 4.2 普通检索匹配模式
- partial: 任一条件命中即通过（默认）
- fullInclude: 所有输入条件都命中
- exclude: 全部输入条件同时命中则排除
- equal: 严格等值（名称/ID 等严格匹配语义）

### 4.3 普通检索比较运算符
- 仅以下目标启用比较运算符: ip_port、dstip_dstport、src_dst_dstport、id、priority。
- 运算符支持: >、<、=、>=、<=。

### 4.4 普通检索输入校验
- 若未输入任何普通检索条件且非强制搜索场景，点击搜索提示“请输入检索条件”。
- Enter 在普通检索输入框中触发 doSearch。

### 4.5 高级检索（advanced）
- 采用命令式构建器（字段/操作符/值/连接词/括号）。
- 支持 / 命令面板选择字段、操作符、连接词。
- 值支持逗号多值，支持部分类型范围输入。
- 枚举字段（如协议/动作）支持候选值选择。

### 5.6 高级检索校验
- 未完成条件（仅选字段未选值等）禁止检索并提示“请先完成当前条件”。
- 空表达式按规则提示，不允许误触空检索。

### 5.7 any 策略过滤
- anyMode=include: 仅保留 containsAny=true 的策略。
- anyMode=exclude: 仅保留 containsAny=false 的策略。
- anyMode 为空: 不按 any 过滤。

### 4.8 自动触发检索
- selectedDeviceIds 或 tagFilters 变化时自动检索（skipEmptyCheck=true）。
- resetSearch 后自动检索全量结果（skipEmptyCheck=true）。

## 5. 常用检索（本地存储）
- 存储 key: securityPolicy.commonSearches。
- 上限: 5 条（超出截断）。
- 收藏前置条件:
	- 普通模式: 至少有一个输入条件。
	- 高级模式: 表达式非空。
- 应用收藏后恢复:
	- searchMode
	- normal/advanced 具体条件
	- anyMode、matchMode
	- tagFilters

## 7. 标签统计与过滤逻辑

### 6.1 标签大类
- lifecycle（状态/属性）
- quality（质量）
- risk（风险）
- business（业务）

### 6.2 标签开关
- 支持大类开关与子项显隐。
- 大类未启用时，该类子项不参与展示。

### 6.3 标签点击过滤
- 点击子标签切换选中态，写入 tagFilters。
- tagFilters 为 OR 逻辑（任一命中即保留）。
- 过滤后触发 doSearch(skipEmptyCheck=true)。

### 6.4 标签口径一致性
- 列表过滤口径与统计口径保持一致。
- 统计基于当前过滤结果重算。

## 7. 业务标签管理
- 支持新增业务标签（本地内存模拟）。
- 支持重命名业务标签:
	- 同步修改 tagStats.business 键
	- 同步更新已选 tagFilters
- 支持删除业务标签（确认弹窗后执行）。

## 8. 列表与分页规则（重点）

### 8.1 列表数据来源
- tableData 为检索结果。
- tableDataForPagination 在 tableData 基础上叠加“条件分布二次过滤”。

### 8.2 固定每页行数
- 默认 pageSize=10。
- 当当前页真实数据不足 pageSize 时，补齐空行（createEmptyRow）。
- 空行不显示业务内容与操作，保证高度稳定。

### 8.3 分页行为
- 切换页码更新 currentPage。
- 切换 pageSize 重置到第一页。
- displayTotal 变化后自动修正 currentPage，避免越界。

### 8.4 列表操作列
- 当前保留操作: 详情、回收。
- 详情: 打开策略明细弹窗。
- 回收: 跳转 /work-order（占位路径）。

## 9. 列设置规则
- 列定义包含 visible、order、fixed、fields。
- 多字段列要求至少保留 1 个子字段可见。
- 设置项支持批量操作: 隐藏/显示/置顶/置底/上移/下移/左固定/右固定/取消固定。
- 默认列表支持本地覆盖存储:
	- securityPolicy.columnDefaultOverride
	- securityPolicy.columnTemplates

## 10. 明细与优化弹窗
- rowDetailVisible: 策略明细弹窗。
- optimizeVisible: 优化相关弹窗入口（由优化类型触发）。
- 页面说明弹窗由上级路由页头统一承载。

## 11. 接口草案（联调目标）
- GET /api/policy-analysis/security-policy/list
- GET /api/policy-analysis/security-policy/stats
- GET /api/policy-analysis/security-policy/detail/{id}

## 12. 异常与边界
- 空检索阻断: 普通检索无条件时提示。
- 高级检索未完成条件阻断。
- 设备或标签变更触发检索时不再重复提示空检索。
- 无数据时展示空态并保持分页与布局稳定。

## 13. 验收标准（细化）
- 设备树为复选模式，勾选组可正确折算设备集合。
- 设备/组右键菜单项与权限禁用规则符合文档。
- 普通检索的四种 matchMode 语义与结果一致。
- any include/exclude 与 containsAny 字段联动正确。
- 标签过滤为 OR 逻辑且统计口径与列表一致。
- 每页固定行数（含空行补齐）始终成立。
- 常用检索可保存、回显、删除，并遵循上限 5 条。

## 14. 关键验收用例
- 用例1: 仅勾选某设备后，结果只包含该 deviceId。
- 用例2: 右键默认组时“编辑组/删除组”禁用。
- 用例3: normal + fullInclude 模式下，多条件必须全部命中。
- 用例4: normal + exclude 模式下，全部条件命中的记录被排除。
- 用例5: 标签多选后，只要命中任一标签即保留。
- 用例6: 当前页不足 10 条时补空行，操作列空白。

## 15. 页面信息
- 路由: /policy-analysis/security-policy
- 模块: policy-analysis
- 功能: security-policy
- 页面组件: src/pages/PolicyAnalysisSecurityPolicy.vue
- 设备树组件: src/components/SecurityPolicyDeviceTree.vue
- 文档版本: v1.0
