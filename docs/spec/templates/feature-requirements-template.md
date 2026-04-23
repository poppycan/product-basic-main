# {模块}-{功能} 需求清单（功能页模板）

## 1. 页面信息
- routePath:
- routeName:
- module:
- feature:
- pageComponent:
- 文档版本:

## 2. 页面结构
- 区域划分:
- 固定区/滚动区:
- 关联组件:

## 3. 交互点总表（必须逐项填写）

| interactionId | area | controlName | controlType | trigger | precondition | selectMode | editableState | validationRules | validationTiming | validationMessage | successResult | failureResult | sideEffects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  | 单选/多选/可清空/不适用 | 可编辑/只读/禁用 |  | 输入时/失焦/提交时 |  |  |  | 刷新列表/重置分页/更新统计/写缓存 |

## 4. 检索与过滤规则
- 普通检索:
- 高级检索:
- 匹配模式:
- 组合逻辑（AND/OR）:
- 自动触发检索条件:

## 5. 列表与分页规则
- 数据来源:
- 排序规则:
- 分页规则:
- 空行规则:
- 批量操作规则:

## 6. 弹窗与跳转入口
- 入口名称:
- 前置条件:
- 触发动作:
- 结果与回写:

## 7. 校验规则字典

| ruleId | ruleName | ruleExpr | timing | blockSubmit | message |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  | 是/否 |  |

## 8. 提示文案字典

| sceneId | scene | level | message | triggerPoint |
| --- | --- | --- | --- | --- |
|  | 成功/失败/警告/空态/确认 | info/warning/error/success |  |  |

## 9. 异常与边界
- 无数据:
- 无权限:
- 接口超时:
- 并发冲突:
- 网络异常:

## 10. 验收用例矩阵

| caseId | interactionId | caseType | precondition | step | expectedResult |
| --- | --- | --- | --- | --- | --- |
|  |  | 正向/异常 |  |  |  |
