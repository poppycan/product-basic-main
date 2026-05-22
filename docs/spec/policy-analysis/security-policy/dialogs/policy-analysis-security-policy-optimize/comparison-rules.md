# 优化类型弹窗 - 对比策略展示差异说明

## 核心设计原则

**优化弹窗不在需求中硬编码每个优化类型的操作和建议，而是由代码配置矩阵（OPTIMIZE_ACTION_MATRIX）动态提供**，实现配置与展示分离，便于后续灵活调整。

---

## 有对比策略 vs 无对比策略 - 关键差异表

| 维度 | 有对比策略的优化类型 | 无对比策略的优化类型 |
|------|-------------------|------------------|
| **典型类型** | 可合并、冗余、冲突、隐藏、重复 | 已停用、已过期、低命中、高风险、无路由、含any、空区域、空对象等 |
| **对比表格左列** | 展示当前策略字段值 | 展示当前策略字段值 |
| **对比表格右列（相关策略）** | 显示匹配到的相关策略字段值，有数据时展示，无数据时显示"当前命中类型暂无相关策略" | 始终为空/空态，显示"该优化类型按定义无对比策略" |
| **操作按钮个数** | 3 个：当前原始配置、对比原始配置、配置对比 | 2 个：当前原始配置、配置对比（无"对比原始配置"） |
| **对比原始配置按钮** | 显示（且有相关策略时可点击） | 不显示 |
| **数据获取逻辑** | 查询相关策略表 | 不查询相关策略 |
| **使用场景** | 帮助用户对比两条策略的差异，决定合并/删除等 | 帮助用户了解单个策略的问题，决定删除/修改等 |

---

## 代码配置映射

### 有对比策略的优化类型集合

位置：`src/pages/PolicyAnalysisSecurityPolicy.vue`

```javascript
const OPTIMIZE_TYPES_WITH_COMPARE = new Set([
  '可合并策略', '可合并',
  '冗余策略', '冗余',
  '冲突策略', '冲突',
  '隐藏拒绝', '隐藏',
  '重复策略', '重复',
]);
```

**展示逻辑**：
- 选中该集合中的类型后，`optimizeTypeSupportsCompare` 返回 `true`
- 弹窗加载相关策略数据并展示在对比表格右列
- 三个操作按钮全部显示

### 无对比策略的优化类型集合

位置：`src/pages/PolicyAnalysisSecurityPolicy.vue`

```javascript
const OPTIMIZE_TYPES_WITHOUT_COMPARE = new Set([
  '已停用', '已过期',
  '低命中', '评分高风险', '高风险',
  '无路由',
  '含any策略', '含any',
  '空区域', '空对象',
  '备注为空', '日志未启用',
  '矩阵访问违规', '高危端口违规', '高危端口',
  '宽泛策略', '宽泛',
]);
```

**展示逻辑**：
- 选中该集合中的类型后，`optimizeTypeSupportsCompare` 返回 `false`
- 弹窗不加载相关策略数据
- 对比表格右列显示空态文案 "该优化类型按定义无对比策略"
- 仅显示两个操作按钮（不含"对比原始配置"）

---

## 前端实现关键点

### 1. 根据类型加载对应数据

```javascript
const optimizeRelatedRows = computed(() => {
  const base = optimizeDialogRow.value;
  const typ = optimizeSelectedType.value;
  if (!base || !typ) return [] as PolicyRow[];
  if (!optimizeTypeSupportsCompare.value) return [] as PolicyRow[];  // 无对比时返回空
  // 查询相关策略...
  return source.filter(...).slice(0, 3);
});
```

### 2. 条件渲染对比按钮

```vue
<!-- 对比原始配置按钮 - 仅在有对比策略时显示 -->
<ElButton
  v-if="optimizeTypeSupportsCompare && optimizeRelatedRows.length"
  size="small"
  @click="showOriginalConfig(optimizeRelatedRows[0], '对比策略')"
>
  对比原始配置
</ElButton>
```

### 3. 对比表格右列空态处理

```vue
<!-- 右列数据或空态 -->
<div
  v-for="peer in optimizeTypeSupportsCompare && optimizeRelatedRows.length ? optimizeRelatedRows : [null]"
  :key="peer?.id || 'empty-peer'"
  class="optimize-compare__block"
>
  <!-- 当 peer 为 null 时显示当前策略的对比值，或展示空态文案 -->
</div>
```

### 4. 空态文案计算

```javascript
const optimizeCompareEmptyText = computed(() => {
  if (!optimizeSelectedType.value) return '请选择命中优化类型。';
  if (!optimizeTypeSupportsCompare.value) return '该优化类型按定义无对比策略。';
  return '当前命中类型暂无相关策略。';
});
```

---

## 产品使用场景说明

### 有对比策略场景示例：选中"可合并"

1. 用户看到"可合并"标签，点击打开弹窗
2. 自动选中"可合并"类型
3. 建议区显示："合并同类规则减少维护成本"
4. 操作区显示可选操作：合并、加白、删除
5. 对比表格展示：
   - 当前策略 vs 相关策略（可能是另一条完全相同的策略）
   - 用户一眼看出两条策略的差异
6. 用户可点击"对比原始配置"查看对方的完整配置
7. 用户决定选择"合并"或"删除"其中一条

### 无对比策略场景示例：选中"已停用"

1. 用户看到"已停用"标签，点击打开弹窗
2. 自动选中"已停用"类型
3. 建议区显示："恢复业务可启用；无业务可删除"
4. 操作区显示可选操作：启用、删除
5. 对比表格展示：
   - 仅当前策略的字段值
   - 相关策略列显示："该优化类型按定义无对比策略"（表示没有其它已停用策略需要对比）
6. 没有"对比原始配置"按钮（因为无对比对象）
7. 用户决定选择"启用"或"删除"

---

## 后续调整指南

### 新增优化类型时

1. 在 `OPTIMIZE_ACTION_MATRIX` 中新增该类型的操作和建议
2. 根据是否支持对比，加入 `OPTIMIZE_TYPES_WITH_COMPARE` 或 `OPTIMIZE_TYPES_WITHOUT_COMPARE`
3. **无需修改需求文档**（因为文档不硬编码类型清单）

### 修改某个类型的支持操作时

1. 在 `OPTIMIZE_ACTION_MATRIX` 中修改对应类型的 `actions` 数组
2. **无需修改需求文档**

### 新增对比策略类型时

1. 将类型加入 `OPTIMIZE_TYPES_WITH_COMPARE`
2. 确保后端能查询到相关策略数据
3. **无需修改需求文档**

---

## 与需求文档的关系

- **需求文档** (`requirements.md`)：定义弹窗的整体布局、交互规则、空态处理逻辑，**不硬编码类型清单和操作**
- **本补充文档**：说明有对比和无对比优化类型的**核心展示差异**，便于理解设计意图
- **代码配置**：OPTIMIZE_ACTION_MATRIX、OPTIMIZE_TYPES_WITH_COMPARE、OPTIMIZE_TYPES_WITHOUT_COMPARE 是数据的单一真实来源

这样的分层设计，使得后续的功能迭代可以：
- ✅ 快速调整优化类型和操作（只改配置，无需改需求和页面）
- ✅ 保持需求文档的稳定性和通用性
- ✅ 避免文档与实现的不同步问题

