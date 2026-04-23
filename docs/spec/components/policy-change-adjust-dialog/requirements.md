# PolicyChangeAdjustDialog 需求说明

## 一、组件定位
- 组件标识：policy-change-adjust-dialog
- 源码路径：src/components/PolicyChangeAdjustDialog.vue
- 适用范围：策略调整编辑弹窗。
- 不适用范围：只读详情面板。

## 二、文案与按钮（必须完整）
- 按钮：保存、关闭、更新命令、编辑、复制、下载、翻译（占位）、选择可合并策略、选择置顶策略。
- 菜单项：无。
- 弹窗标题：主弹窗标题；子弹窗“选择可合并策略”“选择置顶策略”。
- 提示文案：
问题处理：新建策略/可合并策略；
策略 ID：系统分配/自定义；
部署位置：置顶/可合并策略之前/插入指定策略之前/插入置顶策略之后；
有效期：永久/自定义；
动作：允许/拒绝；
只读原因提示“当前为下发成功、回撤成功或回撤失败，仅可查看配置与命令”。

## 三、数值与默认值（必须完整）
- 默认值：issueMode='new'，policyIdMode='system'，deployPosition='top'，validityMode='permanent'，actionAllow=true。
- 长度限制：策略名称 32；对象名称 32；备注 512。
- 宽高/尺寸：双栏阈值 960px；内容区高度 min(70vh,720px)；命令编辑器 minRows=18,maxRows=28。
- 延迟/时间：有效期使用 daterange；命令同步区块标签固定。

## 四、关键标识（必须完整）
- 常量：REF_OPTIONS、ZONE_OPTIONS、ZONE_TOOLTIP。
- 枚举值：issueMode(new/merge)、policyIdMode(system/custom)、deployPosition(top/before_merge/insert_before_top/insert_after_top)、validityMode(permanent/custom)、serviceProtocol(tcpudp/tcp/udp/icmp)。
- 路由/键名：无固定路由。
- 动态标识生成规则：命令同步块使用 ---FORM_SYNC--- 与 ---END--- 包裹。

## 五、交互说明（动作 -> 结果）
1. 动作：切换 issueMode。
结果：联动部署位置可选项与合并策略选择区显示。
2. 动作：点击“更新命令”。
结果：根据当前表单生成命令文本。
3. 动作：点击“编辑命令”并保存。
结果：解析命令并回写表单字段。
4. 动作：点击“保存”。
结果：先校验必填和有效期，校验通过 emit save。

## 六、状态与边界
- 默认态：按 deviceRow 初始化。
- 空态：deviceRow 为空时显示默认空值。
- 禁用态：非待下发/下发失败状态只读。
- 错误态：校验失败阻断保存并提示。
