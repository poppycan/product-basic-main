<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { InfoFilled, Plus, Upload, Download, Search, RefreshRight, Filter, Edit, Delete } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import { mockHighRiskPorts } from '@/api/mock/compliance-analysis';
import type { HighRiskPortItem, HighRiskPortLocation } from '@/types/compliance-analysis';

const route = useRoute();

const activeTab = ref<HighRiskPortLocation>(
  route.query.tab === 'internet' ? 'internet' : 'intranet',
);

const qPort = ref('');
const qStatus = ref<'' | 'enabled' | 'disabled'>('');
const qProtocol = ref('');
const moreVisible = ref(false);

const LEVEL_META: Record<string, { label: string; type: 'danger' | 'warning' | 'info' }> = {
  high: { label: '高', type: 'danger' },
  medium: { label: '中', type: 'warning' },
};

function levelMeta(level: string) {
  return LEVEL_META[level] ?? { label: '-', type: 'info' as const };
}

const filteredAll = computed<HighRiskPortItem[]>(() =>
  mockHighRiskPorts.filter((item) => {
    if (item.location !== activeTab.value) return false;
    if (qPort.value.trim() && !item.port.includes(qPort.value.trim())) return false;
    if (qProtocol.value && item.protocol !== qProtocol.value) return false;
    if (qStatus.value === 'enabled' && !item.enabled) return false;
    if (qStatus.value === 'disabled' && item.enabled) return false;
    return true;
  }),
);

const currentPage = ref(1);
const pageSize = ref(10);
const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredAll.value.slice(start, start + pageSize.value);
});

function applyQuery() {
  currentPage.value = 1;
}
function resetQuery() {
  qPort.value = '';
  qStatus.value = '';
  qProtocol.value = '';
  currentPage.value = 1;
}
function addPort() {
  ElMessage.info('新增高危端口（占位）');
}
function batchImport() {
  ElMessage.info('批量导入高危端口（占位）');
}
function exportList() {
  ElMessage.info('导出高危端口列表（占位）');
}

const selectedRows = ref<HighRiskPortItem[]>([]);

function onSelectionChange(rows: HighRiskPortItem[]) {
  selectedRows.value = rows;
}

async function batchDelete() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先选择要删除的高危端口');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedRows.value.length} 条高危端口？`, '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
    const ids = new Set(selectedRows.value.map((r) => r.id));
    for (let i = mockHighRiskPorts.length - 1; i >= 0; i--) {
      if (ids.has(mockHighRiskPorts[i]!.id)) mockHighRiskPorts.splice(i, 1);
    }
    selectedRows.value = [];
    ElMessage.success('已删除');
  } catch {
    // 取消
  }
}

async function deleteRow(row: HighRiskPortItem) {
  try {
    await ElMessageBox.confirm(`确定删除高危端口「${row.port}」？`, '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
    const idx = mockHighRiskPorts.findIndex((r) => r.id === row.id);
    if (idx >= 0) mockHighRiskPorts.splice(idx, 1);
    ElMessage.success('已删除');
  } catch {
    // 取消
  }
}

function onStatusChange(row: HighRiskPortItem) {
  row.enabled = !row.enabled;
  ElMessage.success(`${row.port} 已${row.enabled ? '启用' : '停用'}，停用项将跳过验证`);
}
function editPort(row: HighRiskPortItem) {
  ElMessage.info(`编辑高危端口 - ${row.port}（占位）`);
}
</script>

<template>
  <section class="compliance-port-page">
    <PageHeader title="高危端口" subtitle="内网与互联网高危端口清单" variant="simple">
      <template #actions>
        <DialogPrototypeDoc
          doc-url="/docs/pages/compliance-analysis/high-risk-port.md"
          business-short-name="高危端口"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent class="cp-page-content">
      <ElTabs v-model="activeTab" class="cp-tabs">
        <ElTabPane label="内网高危端口" name="intranet" />
        <ElTabPane label="互联网高危端口" name="internet" />
      </ElTabs>

      <p class="cp-tip">按防火墙「位置属性」判断走内网还是互联网校验；停用项在合规分析时跳过不验证。</p>

      <!-- 查询区 -->
      <div class="query-filters">
        <ElInput v-model="qPort" class="query-filters__input" placeholder="端口" clearable />
        <ElSelect v-model="qStatus" class="query-filters__select" placeholder="状态" clearable>
          <ElOption value="enabled" label="启用" />
          <ElOption value="disabled" label="停用" />
        </ElSelect>
        <ElPopover v-model:visible="moreVisible" placement="bottom-start" :width="320" trigger="click">
          <template #reference>
            <ElButton class="query-filters__more" :icon="Filter" circle title="更多条件" />
          </template>
          <div class="query-more-pop">
            <div class="query-more-pop__row">
              <span class="query-more-pop__label">协议</span>
              <ElSelect v-model="qProtocol" clearable placeholder="协议" style="width: 100%">
                <ElOption value="TCP" label="TCP" />
                <ElOption value="UDP" label="UDP" />
              </ElSelect>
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
        <ElTooltip content="新增" placement="top">
          <ElButton type="primary" size="small" @click="addPort"><ElIcon><Plus /></ElIcon></ElButton>
        </ElTooltip>
        <ElTooltip content="批量导入" placement="top">
          <ElButton type="primary" size="small" @click="batchImport"><ElIcon><Upload /></ElIcon></ElButton>
        </ElTooltip>
        <ElTooltip content="导出" placement="top">
          <ElButton type="primary" size="small" @click="exportList"><ElIcon><Download /></ElIcon></ElButton>
        </ElTooltip>
        <ElTooltip content="删除" placement="top">
          <ElButton type="danger" size="small" :disabled="!selectedRows.length" @click="batchDelete"><ElIcon><Delete /></ElIcon></ElButton>
        </ElTooltip>
      </div>

      <!-- 表格 -->
      <div class="policy-table-container">
        <ElTable :data="pagedRows" border height="100%" @selection-change="onSelectionChange">
          <ElTableColumn type="selection" width="46" />
          <ElTableColumn prop="port" label="端口/段" width="120" />
          <ElTableColumn prop="protocol" label="协议" width="80" align="center" />
          <ElTableColumn label="等级" width="80" align="center">
            <template #default="{ row }">
              <ElTag :type="levelMeta(row.level).type" size="small" effect="light">
                {{ levelMeta(row.level).label }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="description" label="说明" min-width="200" show-overflow-tooltip />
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
                <ElTooltip content="编辑" placement="top">
                  <ElButton link type="primary" size="small" @click="editPort(row)"><ElIcon><Edit /></ElIcon></ElButton>
                </ElTooltip>
                <ElTooltip content="删除" placement="top">
                  <ElButton link type="danger" size="small" @click="deleteRow(row)"><ElIcon><Delete /></ElIcon></ElButton>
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
          :page-sizes="[10, 20, 50]"
          :total="filteredAll.length"
        />
      </div>
    </PageContent>
  </section>
</template>

<style scoped>
.compliance-port-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.cp-page-content {
  padding: 16px;
}

.cp-tabs {
  margin-bottom: 8px;
}

.cp-tip {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
