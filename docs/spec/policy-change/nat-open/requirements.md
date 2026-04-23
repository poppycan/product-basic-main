# 策略变更-NAT开通 需求清单

## 1. 页面目标与边界
- 目标: 提供 NAT 开通策略的配置、校验与提交流程。
- 边界: 不包含设备底层语法解释，仅展示业务可配置项。

## 2. 页面结构与展示逻辑
- 左侧: 设备树筛选。
- 右侧: 统计标签、查询筛选、列表与操作。

## 3. NAT字段与校验规则
- 关键字段: 原地址、转换地址、端口、协议、匹配条件。
- 校验规则: IP/CIDR/对象名格式、必填项、冲突检查。

## 4. 业务操作流程
- 新增 NAT 开通。
- 编辑与预览。
- 提交与状态反馈。

## 5. 弹窗清单与入口关系
- NAT 开通新增弹窗。

## 6. 异常与边界处理
- 地址格式非法提示。
- 规则冲突提示。

## 7. 验收标准
- NAT 配置校验可用。
- 提交流程与状态展示完整。
- 原型说明 icon 可读取文档。

## 8. 接口草案
- GET /api/policy-change/nat-open/list: NAT开通列表。
- POST /api/policy-change/nat-open/create: NAT新增提交。
- POST /api/policy-change/nat-open/validate: NAT规则预校验。

## 9. 字段口径草案
- sourceIp/targetIp: 支持 IP、CIDR、对象名。
- protocol: tcp/udp/ip。
- portRange: 单端口或区间格式。

## 10. 验收用例（首版）
- 用例1: 非法 IP 输入时表单阻断提交并定位字段。
- 用例2: 规则冲突时返回明确冲突对象。
- 用例3: 提交成功后可在明细页检索到下发记录。

## 11. 页面信息（审查附录）
- 路由: /policy-change/nat-open
- 模块: policy-change
- 功能: nat-open
- 文档版本: v0.1
