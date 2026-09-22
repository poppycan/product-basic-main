# 优化类型弹窗 - 对比策略展示差异说明

## 核心设计原则

**优化弹窗不在需求中硬编码每个优化类型的操作和建议，而是由代码配置矩阵（OPTIMIZE_ACTION_MATRIX）动态提供**，实现配置与展示分离，便于后续灵活调整。

---

## 有对比策略 vs 无对比策略 - 关键差异表

| 维度 | 有对比策略的优化类型 | 无对比策略的优化类型 |
|------|-------------------|------------------|
| **典型类型** | 可合并、重复、冗余有效、冗余无效、隐藏拒绝、冲突 | 空对象、空区域、无路由、宽泛、含any、过期、高危端口、矩阵访问违规、停用、日志未启用、备注为空 |
| **对比表格左列** | 展示当前策略字段值 | 展示当前策略字段值 |
| **对比表格右列（相关策略）** | 显示匹配到的相关策略字段值，支持下拉切换查看不同相关策略；无数据时显示"当前命中类型暂无相关策略" | 始终为空/空态，显示"该优化类型按定义无对比策略" |
| **操作按钮个数** | 3 个：当前原始配置、对比原始配置、配置对比 | 2 个：当前原始配置、配置对比（无"对比原始配置"） |
| **对比原始配置按钮** | 显示（且有相关策略时可点击） | 不显示 |
| **删除按钮** | ElDropdown 下拉菜单，可选「删除{当前策略名称}」「删除{相关策略名称}」 | 普通按钮，仅删除当前策略 |
| **合并操作** | 优先级低的合并到优先级高的策略里 | 不支持合并 |
| **加白操作** | 支持批量多选命中优化类型加白 | 支持批量多选命中优化类型加白 |
| **数据获取逻辑** | 查询相关策略表，支持切换 | 不查询相关策略 |
| **使用场景** | 帮助用户对比两条策略的差异，决定合并/删除等 | 帮助用户了解单个策略的问题，决定删除/修改等 |

---

## 代码配置映射

### 有对比策略的优化类型集合

位置：`src/pages/PolicyAnalysisSecurityPolicy.vue`

```javascript
const OPTIMIZE_TYPES_WITH_COMPARE = new Set([
  '可合并',
  '重复',
  '冗余有效',
  '冗余无效',
  '隐藏拒绝',
  '冲突',
]);
```

**展示逻辑**：
- 选中该集合中的类型后，`optimizeTypeSupportsCompare` 返回 `true`
- 弹窗加载相关策略数据并展示在对比表格右列
- 相关策略区增加下拉选择器，支持切换查看不同相关策略
- 三个操作按钮全部显示
- 删除按钮为 ElDropdown 下拉菜单

### 无对比策略的优化类型集合

位置：`src/pages/PolicyAnalysisSecurityPolicy.vue`

```javascript
const OPTIMIZE_TYPES_WITHOUT_COMPARE = new Set([
  '空对象',
  '空区域',
  '无路由',
  '宽泛',
  '含any',
  '过期',
  '高危端口',
  '矩阵访问违规',
  '停用',
  '日志未启用',
  '备注为空',
]);
```

**展示逻辑**：
- 选中该集合中的类型后，`optimizeTypeSupportsCompare` 返回 `false`
- 弹窗不加载相关策略数据
- 对比表格右列显示空态文案 "该优化类型按定义无对比策略"
- 仅显示两个操作按钮（不含"对比原始配置"）
- 删除按钮为普通按钮（非下拉）

---

## 对比字段与标红规则

- 字段清单（12 项）：名称/ID、源区域、目的区域、源IP、源对象、目的IP、目的对象、端口、服务对象、动作、状态、优先级。
- 拆分依据：`srcIpObjectIps` / `dstIpObjectIps` 的 key 视为「对象」，其余视为「IP」；`serviceObjectDetails` 的 key 视为「服务对象」，其余视为「端口」。
- 标红规则：相关策略为空（含两种空态）→ 全部不标红；相关策略存在 → 仅不同项标红。

## 前端实现关键点

### 1. 根据类型加载对应数据

```javascript
const optimizeRelatedRows = computed(() => {
  const base = optimizeDialogRow.value;
  const typ = optimizeSelectedType.value;
  if (!base || !typ) return [] as PolicyRow[];
  if (!optimizeTypeSupportsCompare.value) return [] as PolicyRow[];  // 无对比时返回空
  // 查询相关策略（同设备、同优化类型、排除自身）
  const source = tableData.value.filter((x) => x.id && x.id !== base.id);
  return source
    .filter((x) => rowOptimizeLabels(x).includes(typ))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 3);
});
```

### 2. 对比策略切换（新增）

```javascript
const optimizeSelectedPeerIdx = ref(0); // 选中的相关策略索引
const optimizeSelectedPeerRow = computed(() => {
  const peers = optimizeRelatedRows.value;
  return peers[optimizeSelectedPeerIdx.value] ?? null;
});
```

### 3. 条件渲染对比按钮

```vue
<!-- 对比原始配置按钮 - 仅在有对比策略时显示 -->
<ElButton
  v-if="optimizeTypeSupportsCompare && optimizeRelatedRows.length"
  size="small"
  @click="showOriginalConfig(optimizeSelectedPeerRow, '对比策略')"
>
  对比原始配置
</ElButton>
```

### 4. 删除下拉（新增）

```vue
<!-- 有对比类型时删除按钮为下拉 -->
<ElDropdown v-if="optimizeTypeSupportsCompare && optimizeRelatedRows.length" @command="onDeleteTargetChange">
  <ElButton size="small">删除<ElIcon><ArrowDown /></ElIcon></ElButton>
  <template #dropdown>
    <ElDropdownMenu>
      <ElDropdownItem :command="'current'">删除{{ optimizeDialogRow?.name }}</ElDropdownItem>
      <ElDropdownItem v-for="peer in optimizeRelatedRows" :key="peer.id" :command="peer.id">
        删除{{ peer.name }}
      </ElDropdownItem>
    </ElDropdownMenu>
  </template>
</ElDropdown>
<!-- 无对比类型时删除为普通按钮 -->
<ElButton v-else size="small">删除</ElButton>
```

### 5. 合并方向控制（新增）

```javascript
// 合并方向：将低优先级策略合并到高优先级策略
function getMergeTarget(selectedPeer: PolicyRow, currentRow: PolicyRow): { from: PolicyRow; to: PolicyRow } {
  if (selectedPeer.priority > currentRow.priority) {
    // 相关策略优先级更低，合并进当前策略
    return { from: selectedPeer, to: currentRow };
  } else {
    // 当前策略优先级更低，合并进相关策略
    return { from: currentRow, to: selectedPeer };
  }
}
```

### 6. 加白批量选择（新增）

```javascript
const optimizeWhitelistBatchTypes = ref<string[]>([]);

// 点击加白时，初始化批量选择为当前已选类型
watch(optimizeSelectedAction, (act) => {
  if (act === '加白') {
    optimizeWhitelistBatchTypes.value = [optimizeSelectedType.value];
  }
});
```

### 7. 空态文案计算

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
2. 弹窗显示全部命中类型，选中"可合并"
3. 建议区显示："合并同类规则减少维护成本"
4. 操作区显示可选操作：合并、加白、删除
5. 对比表格展示：当前策略 vs 相关策略，支持下拉切换不同相关策略
6. 删除按钮为下拉菜单：「删除策略A」「删除策略B」
7. 合并操作自动将低优先级策略合并到高优先级策略
8. 用户可点击"对比原始配置"查看对方的完整配置
9. 用户决定选择"合并"、"加白"或"删除"

### 无对比策略场景示例：选中"停用"

1. 用户看到"停用"标签，点击打开弹窗
2. 弹窗显示全部命中类型，选中"停用"
3. 建议区显示："恢复业务可启用；无业务可删除"
4. 操作区显示可选操作：启用、加白、删除
5. 对比表格展示：仅当前策略的字段值
6. 相关策略列显示："该优化类型按定义无对比策略"
7. 没有"对比原始配置"按钮（因为无对比对象）
8. 删除按钮为普通按钮（非下拉）
9. 用户决定选择"启用"、"加白"或"删除"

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
