<script setup lang="ts">
/**
 * 优化加白名单管理弹窗
 * 查看、移除、删除加白记录
 */
import { computed, ref } from 'vue';
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElIcon,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElPagination,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';
import { Download, Delete, Search } from '@element-plus/icons-vue';
import { whitelistRecords, removeWhitelistRecord, deleteWhitelistRecord } from '@/stores/optimizeWhitelist';
import type { WhitelistRecord } from '@/stores/optimizeWhitelist';

const props = defineProps<{ visible: boolean }>();
const emit = defineEmits<{ (e: 'update:visible', v: boolean): void }>();

// ── 检索过滤 ──
const searchKeyword = ref('');
const filteredRecords = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase();
  if (!kw) return whitelistRecords.value;
  return whitelistRecords.value.filter((r) =>
    r.policyName.toLowerCase().includes(kw) ||
    r.policyId.toLowerCase().includes(kw) ||
    r.deviceName.toLowerCase().includes(kw) ||
    r.whitelistTypes.some((t) => t.includes(kw))
  );
});

// ── 分页 ──
const currentPage = ref(1);
const pageSize = ref(20);
const paginatedRecords = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRecords.value.slice(start, start + pageSize.value);
});

// ── 选中 ──
const selectedIds = ref<string[]>([]);
const selectedRecords = computed(() =>
  whitelistRecords.value.filter((r) => selectedIds.value.includes(r.id))
);

function onSelectionChange(rows: WhitelistRecord[]) {
  selectedIds.value = rows.map((r) => r.id);
}

// ── 操作 ──
function handleRemove(record: WhitelistRecord) {
  ElMessageBox.confirm(
    `确定将策略「${record.policyName}」从加白名单移除？移除后将正常分析命中类型。`,
    '确认移除',
    { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
  ).then(() => {
    removeWhitelistRecord(record.id);
    ElMessage.success('已移除');
  }).catch(() => {});
}

function handleDelete(record: WhitelistRecord) {
  ElMessageBox.confirm(
    `确定永久删除策略「${record.policyName}」的加白记录？`,
    '确认删除',
    { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
  ).then(() => {
    deleteWhitelistRecord(record.id);
    ElMessage.success('已删除');
  }).catch(() => {});
}

function handleBatchRemove() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请至少选择一条记录');
    return;
  }
  ElMessageBox.confirm(
    `确定将选中的 ${selectedIds.value.length} 条记录从加白名单移除？`,
    '批量移除',
    { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
  ).then(() => {
    selectedIds.value.forEach((id) => removeWhitelistRecord(id));
    selectedIds.value = [];
    ElMessage.success('批量移除成功');
  }).catch(() => {});
}

function handleExport(type: 'all' | 'selected' | 'current') {
  let data: WhitelistRecord[];
  if (type === 'selected') {
    data = selectedRecords.value;
    if (!data.length) { ElMessage.warning('请至少选择一条记录'); return; }
  } else if (type === 'current') {
    data = paginatedRecords.value;
  } else {
    data = whitelistRecords.value;
  }
  const header = '策略名称,策略ID,设备名称,设备IP,源区域,源IP,目的区域,目的IP,服务,动作,状态,优先级,加白备注,加白类型,加白时间,加白人,移除时间,移除人';
  const rows = data.map((r) => {
    const vals = [
      r.policyName, r.policyId, r.deviceName, r.deviceIp || '',
      r.srcZone, (r.srcIp || []).join(';'), r.dstZone, (r.dstIp || []).join(';'),
      (r.service || []).join(';'), r.action === 'allow' ? '允许' : '拒绝',
      r.enabled ? '启用' : '停用', String(r.priority),
      r.remark, r.whitelistTypes.join(','), r.whitelistTime, r.whitelistUser,
      r.removeTime || '', r.removeUser || '',
    ];
    return vals.map((v) => `"${(v || '').replace(/"/g, '""')}"`).join(',');
  });
  const csv = '\uFEFF' + header + '\n' + rows.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `优化加白名单_${new Date().toLocaleDateString('zh-CN')}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  ElMessage.success(`已导出 ${data.length} 条记录`);
}

function formatArchive(record: WhitelistRecord): string {
  return record.archive || '-';
}
</script>

<template>
  <ElDialog
    :model-value="props.visible"
    @update:model-value="emit('update:visible', $event)"
    title="优化加白名单"
    width="95vw"
    top="2vh"
    fullscreen
    class="whitelist-dialog"
  >
    <!-- 查询区 -->
    <div class="whitelist-filter">
      <ElInput
        v-model="searchKeyword"
        placeholder="搜索策略名称/ID/设备名/加白类型"
        clearable
        size="small"
        :prefix-icon="Search"
      />
    </div>

    <!-- 操作栏 -->
    <div class="whitelist-toolbar">
      <ElTooltip content="导出" placement="top">
        <ElDropdown trigger="click" @command="handleExport">
          <ElButton type="primary" size="small">
            <ElIcon><Download /></ElIcon>
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="all">全部</ElDropdownItem>
              <ElDropdownItem command="selected">选中</ElDropdownItem>
              <ElDropdownItem command="current">当前页</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
      </ElTooltip>
      <ElTooltip content="移除" placement="top">
        <ElButton
          type="danger"
          size="small"
          :disabled="selectedIds.length === 0"
          @click="handleBatchRemove"
        >
          <ElIcon><Delete /></ElIcon>
        </ElButton>
      </ElTooltip>
    </div>

    <!-- 表格 -->
    <ElTable
      :data="paginatedRecords"
      border
      size="small"
      height="calc(100vh - 310px)"
      style="width: 100%"
      @selection-change="onSelectionChange"
    >
      <ElTableColumn type="selection" width="44" fixed />
      <ElTableColumn label="设备" min-width="140" fixed>
        <template #default="{ row }">
          <div class="cell-line">{{ row.deviceName }}</div>
          <div v-if="row.deviceIp" class="cell-sub">{{ row.deviceIp }}</div>
        </template>
      </ElTableColumn>
      <ElTableColumn label="策略信息" min-width="140" fixed>
        <template #default="{ row }">
          <div class="cell-line">{{ row.policyName }}</div>
          <div class="cell-sub">{{ row.policyId }}</div>
        </template>
      </ElTableColumn>
      <ElTableColumn label="源" min-width="160">
        <template #default="{ row }">
          <div class="cell-line">{{ row.srcZone || '-' }}</div>
          <div class="cell-sub">{{ (row.srcIp || []).join('，') || '-' }}</div>
        </template>
      </ElTableColumn>
      <ElTableColumn label="目的" min-width="160">
        <template #default="{ row }">
          <div class="cell-line">{{ row.dstZone || '-' }}</div>
          <div class="cell-sub">{{ (row.dstIp || []).join('，') || '-' }}</div>
        </template>
      </ElTableColumn>
      <ElTableColumn label="服务" min-width="120">
        <template #default="{ row }">
          {{ (row.service || []).join('，') || '-' }}
        </template>
      </ElTableColumn>
      <ElTableColumn label="动作" width="70">
        <template #default="{ row }">
          <ElTag :type="row.action === 'allow' ? 'success' : 'danger'" size="small">
            {{ row.action === 'allow' ? '允许' : '拒绝' }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="状态/优先级" min-width="105">
        <template #default="{ row }">
          <ElTag :type="row.enabled ? 'success' : 'danger'" size="small" style="margin-right:4px;">
            {{ row.enabled ? '启用' : '停用' }}
          </ElTag>
          <span class="priority-val">{{ row.priority }}</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="档案" min-width="120">
        <template #default="{ row }">
          <ElTooltip :content="formatArchive(row)" placement="top">
            <span class="cell-ellipsis">{{ formatArchive(row) }}</span>
          </ElTooltip>
        </template>
      </ElTableColumn>
      <ElTableColumn label="加白备注" min-width="120">
        <template #default="{ row }">
          <ElTooltip :content="row.remark" placement="top">
            <span class="cell-ellipsis">{{ row.remark }}</span>
          </ElTooltip>
        </template>
      </ElTableColumn>
      <ElTableColumn label="加白类型" min-width="140">
        <template #default="{ row }">
          <span class="whitelist-types-cell">
            <ElTag
              v-for="t in row.whitelistTypes"
              :key="t"
              size="small"
              type="primary"
              effect="plain"
              style="margin:1px 2px"
            >{{ t }}</ElTag>
          </span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="加白时间" width="150">
        <template #default="{ row }">{{ row.whitelistTime }}</template>
      </ElTableColumn>
      <ElTableColumn label="加白人" width="100">
        <template #default="{ row }">{{ row.whitelistUser }}</template>
      </ElTableColumn>
      <ElTableColumn label="移除时间" width="150">
        <template #default="{ row }">{{ row.removeTime || '-' }}</template>
      </ElTableColumn>
      <ElTableColumn label="移除人" width="100">
        <template #default="{ row }">{{ row.removeUser || '-' }}</template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="120" fixed="right">
        <template #default="{ row }">
          <ElTooltip v-if="!row.removed" content="移除" placement="top">
            <ElButton link type="danger" size="small" @click="handleRemove(row)">
              <ElIcon><Delete /></ElIcon>
            </ElButton>
          </ElTooltip>
          <ElTooltip v-if="row.removed" content="删除" placement="top">
            <ElButton link type="danger" size="small" @click="handleDelete(row)">
              <ElIcon><Delete /></ElIcon>
            </ElButton>
          </ElTooltip>
        </template>
      </ElTableColumn>
    </ElTable>

    <!-- 分页 -->
    <div class="whitelist-pagination">
      <ElPagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :total="filteredRecords.length"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        size="small"
      />
    </div>

    <template #footer>
      <ElButton @click="emit('update:visible', false)">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.whitelist-dialog {
  --whitelist-filter-mb: 12px;
}
.whitelist-filter {
  margin-bottom: var(--whitelist-filter-mb);
}
.whitelist-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: var(--whitelist-filter-mb);
}
.whitelist-types-cell {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
}
.whitelist-pagination {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
.cell-line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cell-sub {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cell-ellipsis {
  display: inline-block;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.priority-val {
  font-size: 12px;
  color: var(--el-text-color-regular);
}
</style>
