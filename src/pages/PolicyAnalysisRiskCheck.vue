<script setup lang="ts">
import { ref, computed, watchEffect } from 'vue';
import {
  ElButton,
  ElInput,
  ElSelect,
  ElOption,
  ElTable,
  ElTableColumn,
  ElPagination,
  ElTag,
  ElSwitch,
  ElMessage,
  ElMessageBox,
} from 'element-plus';
import { mockRiskCheckItems, batchUpdateRiskCheckStatus } from '@/api/mock/risk-check';
import { RISK_LEVEL_META } from '@/types/risk-check';
import type { RiskCheckItem } from '@/types/risk-check';

// ── 查询过滤条件（与策略开通页面一致：独立 ref + applyQuery/clearQuery 模式） ──
const qName = ref('');
const qDescription = ref('');
const qStatus = ref<'' | 'enabled' | 'disabled'>('');
const qLevel = ref<'' | 'high' | 'medium' | 'low'>('');

// ── 表格数据 ──
const tableData = ref<RiskCheckItem[]>([]);
const total = ref(0);
const currentPage = ref(1);
const pageSize = ref(20);
const selectedIds = ref<string[]>([]);

// ── 状态选项 ──
const STATUS_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'enabled', label: '启用' },
  { value: 'disabled', label: '停用' },
];

// ── 等级选项 ──
const LEVEL_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'high', label: '高' },
  { value: 'medium', label: '中' },
  { value: 'low', label: '低' },
];

// ── 匹配查询（与策略开通页面 matchQuery 风格一致） ──
function matchQuery(row: RiskCheckItem): boolean {
  const name = qName.value.trim();
  if (name && !row.name.includes(name)) return false;
  const desc = qDescription.value.trim();
  if (desc && !row.description.includes(desc)) return false;
  const st = qStatus.value;
  if (st === 'enabled' && !row.enabled) return false;
  if (st === 'disabled' && row.enabled) return false;
  const lv = qLevel.value;
  if (lv && row.level !== lv) return false;
  return true;
}

// ── 筛选后的全部数据（分页前；computed 响应式自动过滤） ──
const filteredAll = computed(() =>
  mockRiskCheckItems.filter((row) => matchQuery(row)),
);

total.value = filteredAll.value.length;

// ── 当前页数据 ──
const pagedData = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredAll.value.slice(start, start + pageSize.value);
});

// 响应式更新 tableData 和 total
watchEffect(() => {
  tableData.value = pagedData.value;
  total.value = filteredAll.value.length;
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value));
  if (currentPage.value > maxPage) currentPage.value = 1;
});

// ── 查询 ──
function applyQuery() {
  currentPage.value = 1;
}

// ── 重置查询条件 ──
function clearQuery() {
  qName.value = '';
  qDescription.value = '';
  qStatus.value = '';
  qLevel.value = '';
  currentPage.value = 1;
  selectedIds.value = [];
}

// ── 批量启用 ──
async function batchEnable() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请先选择要启用的规则');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定启用选中的 ${selectedIds.value.length} 条规则？`, '提示', {
      type: 'info',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    });
    batchUpdateRiskCheckStatus(selectedIds.value, true);
    ElMessage.success('启用成功');
    selectedIds.value = [];
  } catch {
    // 取消操作
  }
}

// ── 批量停用 ──
async function batchDisable() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请先选择要停用的规则');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定停用选中的 ${selectedIds.value.length} 条规则？`, '提示', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    });
    batchUpdateRiskCheckStatus(selectedIds.value, false);
    ElMessage.success('停用成功');
    selectedIds.value = [];
  } catch {
    // 取消操作
  }
}

// ── 重置状态 ──
async function resetStatus() {
  try {
    await ElMessageBox.confirm('确定将选中的规则状态恢复为默认？', '提示', {
      type: 'info',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    });
    const ids = selectedIds.value.length ? selectedIds.value : mockRiskCheckItems.map((i) => i.id);
    batchUpdateRiskCheckStatus(ids, true);
    ElMessage.success('重置成功');
    selectedIds.value = [];
  } catch {
    // 取消操作
  }
}

// ── 行内编辑 ──
function editItem(row: RiskCheckItem) {
  ElMessage.info(`编辑规则：${row.name}（功能待实现）`);
}

// ── 分页 ──
function onPageChange(page: number) {
  currentPage.value = page;
}

function onSizeChange(size: number) {
  pageSize.value = size;
  currentPage.value = 1;
}

// ── 选择变化 ──
function onSelectionChange(rows: RiskCheckItem[]) {
  selectedIds.value = rows.map((r) => r.id);
}

// ── 单条状态切换 ──
function onStatusChange(row: RiskCheckItem) {
  batchUpdateRiskCheckStatus([row.id], row.enabled);
}
</script>

<template>
  <section class="risk-check-page">
    <!-- 查询过滤区（与策略开通页面风格一致） -->
    <div class="risk-check__filters" @submit.prevent="applyQuery">
      <ElInput
        v-model="qName"
        clearable
        class="risk-check__filter-input"
        placeholder="名称"
      />
      <ElInput
        v-model="qDescription"
        clearable
        class="risk-check__filter-input"
        placeholder="说明"
      />
      <ElSelect
        v-model="qStatus"
        clearable
        class="risk-check__filter-select"
        placeholder="状态"
      >
        <ElOption
          v-for="o in STATUS_OPTIONS"
          :key="o.value || 'all'"
          :label="o.label"
          :value="o.value"
        />
      </ElSelect>
      <ElSelect
        v-model="qLevel"
        clearable
        class="risk-check__filter-select"
        placeholder="等级"
      >
        <ElOption
          v-for="o in LEVEL_OPTIONS"
          :key="o.value || 'all'"
          :label="o.label"
          :value="o.value"
        />
      </ElSelect>
      <ElButton class="risk-check__btn-primary" @click="applyQuery">查询</ElButton>
      <ElButton class="risk-check__btn-reset" @click="clearQuery">重置</ElButton>
    </div>

    <!-- 操作栏 -->
    <div class="risk-check__toolbar-btns">
      <ElButton type="primary" size="small" class="risk-check__btn-primary" @click="batchEnable">启用</ElButton>
      <ElButton type="danger" size="small" @click="batchDisable">停用</ElButton>
      <ElButton size="small" @click="resetStatus">重置</ElButton>
    </div>

    <!-- 表格 -->
    <div class="risk-check__table-wrap">
      <ElTable
        :data="tableData"
        border
        stripe
        style="width: 100%"
        size="small"
        @selection-change="onSelectionChange"
      >
        <ElTableColumn type="selection" width="44" />
        <ElTableColumn type="index" label="序号" width="60" />
        <ElTableColumn prop="name" label="名称" min-width="200" show-overflow-tooltip />
        <ElTableColumn prop="description" label="说明" min-width="300" show-overflow-tooltip />
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElSwitch
              v-model="row.enabled"
              active-text="启用"
              inactive-text="停用"
              inline-prompt
              @change="onStatusChange(row)"
            />
          </template>
        </ElTableColumn>
        <ElTableColumn label="等级" width="80">
          <template #default="{ row }">
            <ElTag
              :type="RISK_LEVEL_META[row.level]?.color as any"
              size="small"
              effect="plain"
            >
              {{ row.levelLabel }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="updatedBy" label="修改人" width="100" />
        <ElTableColumn prop="updatedAt" label="修改时间" width="170" />
        <ElTableColumn label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <ElButton
              v-if="row.editable"
              link
              type="primary"
              size="small"
              @click="editItem(row)"
            >编辑</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </div>

    <!-- 分页 -->
    <div class="risk-check__pagination">
      <ElPagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </div>
  </section>
</template>

<style scoped>
.risk-check-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
}

/* ── 查询过滤区（与策略开通页面 .policy-open__filters 一致） ── */
.risk-check__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 12px 14px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border-radius: 8px;
  flex-shrink: 0;
}

.risk-check__filter-input {
  width: 160px;
}

.risk-check__filter-select {
  width: 140px;
}

.risk-check__btn-primary {
  --el-button-bg-color: var(--el-color-primary);
  --el-button-border-color: var(--el-color-primary);
}

.risk-check__btn-reset {
  background: var(--el-bg-color);
  border-color: var(--el-border-color);
  color: var(--el-text-color-primary);
}

/* ── 操作栏（与策略开通页面 .policy-open__toolbar-btns 一致） ── */
.risk-check__toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  flex-shrink: 0;
}

.risk-check__table-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.risk-check__pagination {
  display: flex;
  justify-content: flex-end;
  padding: 4px 0;
}
</style>
