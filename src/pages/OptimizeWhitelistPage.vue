<script setup lang="ts">
/**
 * 优化加白名单页面
 * 查看、移除、删除加白记录
 * 查询区样式对齐「策略开通」页面（PolicyChangeOpen.vue）
 */
import { computed, ref } from 'vue';
import {
  ElButton,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElIcon,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElPagination,
  ElPopover,
  ElSelect,
  ElOption,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';
import { Download, Delete, Filter } from '@element-plus/icons-vue';
import { SECURITY_POLICY_SCORE_TYPE_META } from '@/api/mock/security-policy';
import { whitelistRecords, removeWhitelistRecord, deleteWhitelistRecord } from '@/stores/optimizeWhitelist';
import type { WhitelistRecord } from '@/stores/optimizeWhitelist';
import PageContent from '@/components/PageContent.vue';
import SelectDialogPicker from '@/components/选择弹窗.vue';

// ── 设备选择 ──
const allDeviceOptions = computed(() => {
  const map = new Map<string, { id: string; name: string; ip: string }>();
  for (const r of whitelistRecords.value) {
    const key = r.deviceId;
    if (!map.has(key)) {
      map.set(key, { id: r.deviceId, name: r.deviceName, ip: r.deviceIp || '' });
    }
  }
  return Array.from(map.values());
});

const qDeviceId = ref('');

// ── 查询条件 ──
const qNameOrId = ref('');
const qRemark = ref('');
const qOptimizeType = ref<string>('');
const qStatus = ref<string>('');
const qSrcIp = ref('');
const qDstIp = ref('');
const qSrcZone = ref('');
const qDstZone = ref('');
const qService = ref('');
const qAction = ref<string>('');
const moreFilterVisible = ref(false);

const OPTIMIZE_TYPE_OPTIONS = computed(() =>
  Object.entries(SECURITY_POLICY_SCORE_TYPE_META)
    .filter(([key]) => !['lowHit', 'noHit', 'abnormal'].includes(key))
    .map(([, m]) => ({ value: m.label, label: m.label }))
);

const STATUS_OPTIONS = [
  { label: '全部', value: '' },
  { label: '已加白', value: 'active' },
  { label: '已移除', value: 'removed' },
];

function applyQuery() {
  moreFilterVisible.value = false;
}
function clearQuery() {
  qDeviceId.value = '';
  qNameOrId.value = '';
  qRemark.value = '';
  qOptimizeType.value = '';
  qStatus.value = '';
  qSrcIp.value = '';
  qDstIp.value = '';
  qSrcZone.value = '';
  qDstZone.value = '';
  qService.value = '';
  qAction.value = '';
  moreFilterVisible.value = false;
}

const filteredRecords = computed(() => {
  return whitelistRecords.value.filter((r) => {
    if (qStatus.value === 'active' && r.removed) return false;
    if (qStatus.value === 'removed' && !r.removed) return false;
    if (qDeviceId.value) {
      if (r.deviceId !== qDeviceId.value) return false;
    }
    if (qNameOrId.value) {
      const kw = qNameOrId.value.toLowerCase();
      if (!r.policyName.toLowerCase().includes(kw) && !r.policyId.toLowerCase().includes(kw)) return false;
    }
    if (qRemark.value) {
      if (!r.remark.includes(qRemark.value)) return false;
    }
    if (qOptimizeType.value) {
      if (!r.whitelistTypes.includes(qOptimizeType.value)) return false;
    }
    if (qSrcIp.value) {
      if (!(r.srcIp || []).some((ip) => ip.includes(qSrcIp.value))) return false;
    }
    if (qDstIp.value) {
      if (!(r.dstIp || []).some((ip) => ip.includes(qDstIp.value))) return false;
    }
    if (qSrcZone.value) {
      if (!r.srcZone.includes(qSrcZone.value)) return false;
    }
    if (qDstZone.value) {
      if (!r.dstZone.includes(qDstZone.value)) return false;
    }
    if (qService.value) {
      if (!(r.service || []).some((s) => s.includes(qService.value))) return false;
    }
    if (qAction.value) {
      if (r.action !== qAction.value) return false;
    }
    return true;
  });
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
  <PageContent class="whitelist-page">
    <!-- 查询区（对齐策略开通查询样式） -->
    <div class="whitelist-page__filters" @submit.prevent="applyQuery">
      <div style="width:160px;flex-shrink:0;">
        <SelectDialogPicker
          v-model="qDeviceId"
          :items="allDeviceOptions"
          row-key="id"
          name-key="name"
          placeholder="设备"
          title="选择设备"
          :columns="[
            { prop: 'name', label: '设备名称', minWidth: 120 },
            { prop: 'ip', label: '设备IP', minWidth: 120 },
          ]"
        />
      </div>
      <ElInput
        v-model="qNameOrId"
        clearable
        class="whitelist-page__filter-input"
        placeholder="策略名称/ID"
      />
      <ElInput
        v-model="qRemark"
        clearable
        class="whitelist-page__filter-input"
        placeholder="加白备注"
      />
      <ElSelect
        v-model="qOptimizeType"
        clearable
        class="whitelist-page__filter-select"
        placeholder="加白类型"
      >
        <ElOption
          v-for="o in OPTIMIZE_TYPE_OPTIONS"
          :key="o.value || 'all'"
          :label="o.label"
          :value="o.value"
        />
      </ElSelect>
      <ElPopover
        v-model:visible="moreFilterVisible"
        placement="bottom-start"
        :width="360"
        trigger="click"
      >
        <template #reference>
          <ElButton class="whitelist-page__filter-icon" :icon="Filter" circle title="更多条件" />
        </template>
        <div class="whitelist-page__more-pop">
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">状态</span>
            <ElSelect v-model="qStatus" clearable placeholder="状态" style="width:100%">
              <ElOption
                v-for="o in STATUS_OPTIONS"
                :key="o.value || 'all'"
                :label="o.label"
                :value="o.value"
              />
            </ElSelect>
          </div>
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">源IP</span>
            <ElInput v-model="qSrcIp" clearable placeholder="源IP" />
          </div>
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">目的IP</span>
            <ElInput v-model="qDstIp" clearable placeholder="目的IP" />
          </div>
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">源区域</span>
            <ElInput v-model="qSrcZone" clearable placeholder="源区域" />
          </div>
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">目的区域</span>
            <ElInput v-model="qDstZone" clearable placeholder="目的区域" />
          </div>
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">服务</span>
            <ElInput v-model="qService" clearable placeholder="服务" />
          </div>
          <div class="whitelist-page__more-row">
            <span class="whitelist-page__more-label">动作</span>
            <ElSelect v-model="qAction" clearable placeholder="动作" style="width:100%">
              <ElOption label="允许" value="allow" />
              <ElOption label="拒绝" value="deny" />
            </ElSelect>
          </div>
        </div>
      </ElPopover>
      <ElButton class="whitelist-page__btn-primary" @click="applyQuery">查询</ElButton>
      <ElButton class="whitelist-page__btn-reset" @click="clearQuery">重置</ElButton>
    </div>

    <!-- 操作栏 -->
    <div class="table-toolbar whitelist-page__table-toolbar">
      <div class="whitelist-page__toolbar-btns">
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
    </div>

    <!-- 表格 -->
    <div class="whitelist-page__table-wrap">
      <ElTable
        :data="paginatedRecords"
        border
        size="small"
        height="100%"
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
            <span class="wl-types-cell">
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
    </div>

    <!-- 分页 -->
    <div class="whitelist-page__pagination">
      <ElPagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :total="filteredRecords.length"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        size="small"
      />
    </div>
  </PageContent>
</template>

<style scoped>
/* ── 查询区：对齐「策略开通」页面样式 ── */
.whitelist-page__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: var(--el-fill-color-light);
  border-radius: 8px;
  margin-bottom: 12px;
}
.whitelist-page__filter-input,
.whitelist-page__filter-select {
  width: 160px;
}
.whitelist-page__filter-icon {
  flex-shrink: 0;
}
.whitelist-page__btn-primary {
  flex-shrink: 0;
}
.whitelist-page__btn-reset {
  flex-shrink: 0;
}
.whitelist-page__more-pop {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.whitelist-page__more-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.whitelist-page__more-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* ── 工具栏 ── */
.whitelist-page__table-toolbar {
  margin-bottom: 10px;
}
.whitelist-page__toolbar-btns {
  display: flex;
  gap: 8px;
}

/* ── 表格区域 ── */
.whitelist-page__table-wrap {
  flex: 1;
  min-height: 200px;
  overflow: hidden;
}

/* ── 分页 ── */
.whitelist-page__pagination {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}

/* ── 通用单元格样式 ── */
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
.wl-types-cell {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
}
</style>
