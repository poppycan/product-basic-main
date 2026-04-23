# NAT开通-新增弹窗 需求清单

## 1. 弹窗信息
- 所属功能: /policy-change/nat-open
- dialogKey: policy-change-nat-open-add
- 触发入口: NAT开通页新增操作

## 2. 布局分区
- NAT基础配置区。
- 匹配条件区。
- 命令预览与提交区。

## 3. 字段与校验
- 原地址/转换地址校验。
- 协议与端口校验。
- 对象选择与格式校验。

## 4. 交互与状态流
- 输入配置后实时校验。
- 确认提交后触发下发流程。

## 5. 命令/接口交互
- 生成NAT配置命令。
- 支持直接下发与工单下发。

## 6. 异常与边界处理
- 地址非法与冲突提示。
- 下发失败提示与恢复建议。

## 7. 验收点
- NAT规则校验准确。
- 命令与提交结果一致。

## 8. 接口草案
- POST /api/policy-change/nat-open/create: NAT新增提交。
- POST /api/policy-change/nat-open/preview: NAT命令预览。
- POST /api/policy-change/nat-open/validate: NAT预校验。

## 9. 验收用例（首版）
- 用例1: NAT 地址冲突时显示冲突对象并阻断提交。
- 用例2: 协议与端口非法组合时给出明确提示。
- 用例3: 预览命令与实际提交设备范围一致。
