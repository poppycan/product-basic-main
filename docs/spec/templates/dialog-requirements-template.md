# {模块}-{功能}-{弹窗} 需求清单（弹窗模板）

## 1. 弹窗信息
- dialogKey:
- 所属 routePath:
- 触发入口:
- 打开前置条件:
- 关闭条件:

## 2. 布局分区
- 顶部区:
- 内容区:
- 底部按钮区:

## 3. 交互点总表（必须逐项填写）

| interactionId | area | controlName | controlType | trigger | precondition | selectMode | editableState | validationRules | validationTiming | validationMessage | successResult | failureResult | sideEffects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  | 单选/多选/可清空/不适用 | 可编辑/只读/禁用 |  | 输入时/失焦/提交时 |  |  |  | 回写主页面/关闭弹窗/刷新列表 |

## 4. 字段编辑性与选择规则
- 可编辑字段:
- 只读字段:
- 禁用字段及原因:
- 单选/多选字段:
- 可清空字段:

## 5. 提交流程
- 提交前校验:
- 提交中状态:
- 提交成功结果:
- 提交失败结果:

## 6. 校验规则字典

| ruleId | ruleName | ruleExpr | timing | blockSubmit | message |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  | 是/否 |  |

## 7. 提示文案字典

| sceneId | scene | level | message | triggerPoint |
| --- | --- | --- | --- | --- |
|  | 成功/失败/警告/空态/确认 | info/warning/error/success |  |  |

## 8. 异常与边界
- 字段校验失败:
- 接口失败:
- 权限不足:
- 并发冲突:
- 超时/取消:

## 9. 验收用例矩阵

| caseId | interactionId | caseType | precondition | step | expectedResult |
| --- | --- | --- | --- | --- | --- |
|  |  | 正向/异常 |  |  |  |
