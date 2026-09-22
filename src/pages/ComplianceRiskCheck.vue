<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { InfoFilled, Search, RefreshRight, Filter, Edit } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import { mockComplianceRiskChecks } from '@/api/mock/compliance-analysis';
import type { ComplianceRiskCheckItem } from '@/types/compliance-analysis';

const qName = ref('');
const qDescription = ref('');
const qStatus = ref<'' | 'enabled' | 'disabled'>('');
const qLevel = ref<'' | 'high' | 'medium' | 'low'>('');
const qThreshold = ref('');
const moreVisible = ref(false);

const LEVEL_META: Record<string, { label: string; type: 'danger' | 'warning' | 'info' }> = {
  high: { label: '高', type: 'danger' },
  medium: { label: '中', type: 'warning' },
  low: { label: '低', type: 'info' },
};

function levelMeta(level: string) {
  return LEVEL_META[level] ?? { label: '-', type: 'info' as const };
}

function matchQuery(row: ComplianceRiskCheckItem): boolean {
  if (qName.value.trim() && !row.name.includes(qName.value.trim())) return false;
  if (qDescription.value.trim() && !row.description.includes(qDescription.value.trim())) return false;
  if (qStatus.value === 'enabled' && !row.enabled) return false;
  if (qStatus.value === 'disabled' && row.enabled) return false;
  if (qLevel.value && row.level !== qLevel.value) return false;
  if (qThreshold.value.trim() && (row.threshold == null || !String(row.threshold).includes(qThreshold.value.trim()))) return false;
  return true;
}

const filteredAll = computed(() => mockComplianceRiskChecks.filter((row) => matchQuery(row)));

const currentPage = ref(1);
const pageSize = ref(20);
const selectedIds = ref<string[]>([]);

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredAll.value.slice(start, start + pageSize.value);
});

watch([qName, qDescription, qStatus, qLevel, qThreshold], () => {
  currentPage.value = 1;
});

function applyQuery() {
  currentPage.value = 1;
}
function resetQuery() {
  qName.value = '';
  qDescription.value = '';
  qStatus.value = '';
  qLevel.value = '';
  qThreshold.value = '';
  currentPage.value = 1;
  selectedIds.value = [];
}

function onSelectionChange(rows: ComplianceRiskCheckItem[]) {
  selectedIds.value = rows.map((r) => r.id);
}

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
    mockComplianceRiskChecks.forEach((r) => {
      if (selectedIds.value.includes(r.id)) r.enabled = true;
    });
    ElMessage.success('启用成功');
    selectedIds.value = [];
  } catch {
    // 取消
  }
}

async function batchDisable() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请先选择要停用的规则');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定停用选中的 ${selectedIds.value.length} 条规则？停用项将跳过分析。`, '提示', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    });
    mockComplianceRiskChecks.forEach((r) => {
      if (selectedIds.value.includes(r.id)) r.enabled = false;
    });
    ElMessage.success('停用成功');
    selectedIds.value = [];
  } catch {
    // 取消
  }
}

function onStatusChange(row: ComplianceRiskCheckItem) {
  ElMessage.success(`${row.name} 已${row.enabled ? '启用' : '停用'}`);
}

/* ── 编辑阈值 ── */
const editVisible = ref(false);
const editForm = reactive<{ id: string; name: string; thresholdLabel: string; threshold: number }>({
  id: '',
  name: '',
  thresholdLabel: '',
  threshold: 0,
});

function editItem(row: ComplianceRiskCheckItem) {
  editForm.id = row.id;
  editForm.name = row.name;
  editForm.thresholdLabel = row.thresholdLabel ?? '阈值';
  editForm.threshold = row.threshold ?? 0;
  editVisible.value = true;
}

function saveEdit() {
  const row = mockComplianceRiskChecks.find((r) => r.id === editForm.id);
  if (row) row.threshold = editForm.threshold;
  editVisible.value = false;
  ElMessage.success('已保存阈值');
}
</script>

<template>
  <section class="compliance-risk-page">
    <PageHeader title="风险策略检查" subtitle="合规风险检查基线配置" variant="simple">
      <template #actions>
        <DialogPrototypeDoc
          doc-url="/docs/pages/compliance-analysis/risk-check.md"
          business-short-name="风险策略检查"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent class="cr-page-content">
      <!-- 查询区 -->
      <div class="query-filters">
        <ElInput v-model="qName" class="query-filters__input" placeholder="名称" clearable />
        <ElInput v-model="qDescription" class="query-filters__input" placeholder="说明" clearable />
        <ElSelect v-model="qStatus" class="query-filters__select" placeholder="状态" clearable>
          <ElOption value="enabled" label="启用" />
          <ElOption value="disabled" label="停用" />
        </ElSelect>
        <ElSelect v-model="qLevel" class="query-filters__select" placeholder="等级" clearable>
          <ElOption value="high" label="高" />
          <ElOption value="medium" label="中" />
          <ElOption value="low" label="低" />
        </ElSelect>
        <ElPopover v-model:visible="moreVisible" placement="bottom-start" :width="320" trigger="click">
          <template #reference>
            <ElButton class="query-filters__more" :icon="Filter" circle title="更多条件" />
          </template>
          <div class="query-more-pop">
            <div class="query-more-pop__row">
              <span class="query-more-pop__label">阈值</span>
              <ElInput v-model="qThreshold" clearable placeholder="阈值（模糊匹配）" />
            </div>
          </div>
        </ElPopover>
        <ElTooltip content="查询" placement="top">
          <ElButton type="primary" size="small" :icon="Search" aria-label="查询" @click="applyQuery" />
        </ElTooltip>
        <ElTooltip content="重置" placement="top">
          <ElButton size="small" :icon="RefreshRight" aria-label="重置" @click="resetQuery" />
        </ElTooltip>
      </div>

      <!-- 工具栏 -->
      <div class="table-toolbar">
        <ElButton type="primary" size="small" @click="batchEnable">启用</ElButton>
        <ElButton type="danger" size="small" @click="batchDisable">停用</ElButton>
      </div>

      <!-- 表格 -->
      <div class="policy-table-container">
        <ElTable :data="pagedRows" border height="100%" @selection-change="onSelectionChange">
          <ElTableColumn type="selection" width="44" />
          <ElTableColumn type="index" label="序号" width="60" align="center" />
          <ElTableColumn prop="name" label="名称" min-width="200" show-overflow-tooltip />
          <ElTableColumn prop="description" label="说明" min-width="260" show-overflow-tooltip />
          <ElTableColumn label="等级" width="80" align="center">
            <template #default="{ row }">
              <ElTag :type="levelMeta(row.level).type" size="small" effect="light">
                {{ levelMeta(row.level).label }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="阈值" width="120" align="center">
            <template #default="{ row }">
              <span v-if="row.editable" class="cr-threshold">> {{ row.threshold }}</span>
              <span v-else>-</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="110" align="center">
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
          <ElTableColumn label="操作" min-width="100" class-name="op-column" fixed="right">
            <template #default="{ row }">
              <div class="op-cell">
                <ElTooltip v-if="row.editable" content="编辑" placement="top">
                  <ElButton link type="primary" size="small" @click="editItem(row)"><ElIcon><Edit /></ElIcon></ElButton>
                </ElTooltip>
              </div>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>

      <div class="table-pagination">
        <ElPagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          background
          layout="total, prev, pager, next, sizes"
          :page-sizes="[10, 20, 50, 100]"
          :total="filteredAll.length"
        />
      </div>
    </PageContent>

    <!-- 编辑阈值弹窗 -->
    <ElDialog v-model="editVisible" title="编辑阈值" width="480px" :close-on-click-modal="false">
      <div class="cr-edit">
        <div class="cr-edit__name">{{ editForm.name }}</div>
        <div class="cr-edit__field">
          <span class="cr-edit__label">{{ editForm.thresholdLabel }}</span>
          <ElInputNumber v-model="editForm.threshold" :min="0" :step="1" controls-position="right" style="width: 160px" />
          <span class="cr-edit__desc">超过该值视为宽泛策略</span>
        </div>
      </div>
      <template #footer>
        <ElButton @click="editVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveEdit">保存</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.compliance-risk-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.cr-page-content {
  padding: 16px;
}

.cr-threshold {
  color: var(--el-color-primary);
  font-weight: 500;
}

.cr-edit {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cr-edit__name {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.cr-edit__field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cr-edit__label {
  font-size: 14px;
  font-weight: 400;
  color: var(--el-text-color-primary);
}

.cr-edit__desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
