<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  ElButton,
  ElDatePicker,
  ElDialog,
  ElIcon,
  ElInput,
  ElMessage,
  ElOption,
  ElPagination,
  ElSelect,
  ElTable,
  ElTableColumn,
} from 'element-plus';
import { Search } from '@element-plus/icons-vue';
import type { ConfigChangeItem, ChangeType, InspectObject } from '@/types/device-config-backup';
import { mockConfigChanges } from '@/api/mock/device-config-backup';

const props = defineProps<{
  visible: boolean;
  deviceId: string;
  deviceName: string;
  deviceIp: string;
}>();

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void;
  (e: 'preview-config', deviceId: string): void;
}>();

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
});

/* 筛选条件 */
const dateRange = ref<[Date, Date] | null>(null);
const changeTypeFilter = ref<ChangeType | ''>('');
const objectTypeFilter = ref<InspectObject | ''>('');
const keyword = ref('');

/* 分页 */
const policyPage = ref(1);
const objectPage = ref(1);
const routePage = ref(1);
const pageSize = ref(5);

/* 数据 */
const allChanges = ref<ConfigChangeItem[]>(
  mockConfigChanges.filter((c) => c.deviceId === props.deviceId),
);

watch(
  () => props.deviceId,
  (id) => {
    allChanges.value = mockConfigChanges.filter((c) => c.deviceId === id);
    policyPage.value = 1;
    objectPage.value = 1;
    routePage.value = 1;
  },
);

function matchItem(item: ConfigChangeItem): boolean {
  if (changeTypeFilter.value && item.changeType !== changeTypeFilter.value) return false;
  if (objectTypeFilter.value && item.objectType !== objectTypeFilter.value) return false;
  if (keyword.value.trim()) {
    const kw = keyword.value.trim().toLowerCase();
    if (!item.name.toLowerCase().includes(kw)) return false;
  }
  return true;
}

const policyChanges = computed(() => allChanges.value.filter((c) => c.objectType === 'policy' && matchItem(c)));
const objectChanges = computed(() => allChanges.value.filter((c) => c.objectType === 'policy-object' && matchItem(c)));
const routeChanges = computed(() => allChanges.value.filter((c) => c.objectType === 'route' && matchItem(c)));

const policyStats = computed(() => ({
  new: policyChanges.value.filter((c) => c.changeType === 'new').length,
  edit: policyChanges.value.filter((c) => c.changeType === 'edit').length,
  delete: policyChanges.value.filter((c) => c.changeType === 'delete').length,
}));
const objectStats = computed(() => ({
  new: objectChanges.value.filter((c) => c.changeType === 'new').length,
  edit: objectChanges.value.filter((c) => c.changeType === 'edit').length,
  delete: objectChanges.value.filter((c) => c.changeType === 'delete').length,
}));
const routeStats = computed(() => ({
  new: routeChanges.value.filter((c) => c.changeType === 'new').length,
  edit: routeChanges.value.filter((c) => c.changeType === 'edit').length,
  delete: routeChanges.value.filter((c) => c.changeType === 'delete').length,
}));

const changeTypeLabel: Record<ChangeType, string> = { new: '新增', edit: '编辑', delete: '删除' };

function handleCompare() {
  ElMessage.info('配置对比功能（占位）');
}

function handleDownloadLatest() {
  ElMessage.info('下载最新配置（占位）');
}

function handlePreviewLatest() {
  emit('preview-config', props.deviceId);
}
</script>

<template>
  <ElDialog
    v-model="dialogVisible"
    :title="`明细 - ${deviceName} (${deviceIp})`"
    width="860px"
    top="3vh"
    append-to-body
    class="config-detail-dialog"
  >
    <!-- 筛选行 -->
    <div class="cdd-filters">
      <div class="cdd-filter-row">
        <ElDatePicker
          v-model="dateRange"
          type="daterange"
          range-separator="~"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          size="small"
          style="width: 240px"
          value-format="YYYY-MM-DD"
        />
        <ElSelect v-model="changeTypeFilter" placeholder="变更类型" clearable size="small" style="width: 120px">
          <ElOption label="新增" value="new" />
          <ElOption label="编辑" value="edit" />
          <ElOption label="删除" value="delete" />
        </ElSelect>
        <ElSelect v-model="objectTypeFilter" placeholder="巡检对象" clearable size="small" style="width: 120px">
          <ElOption label="策略" value="policy" />
          <ElOption label="策略对象" value="policy-object" />
          <ElOption label="路由" value="route" />
        </ElSelect>
        <ElInput
          v-model="keyword"
          placeholder="关键字"
          clearable
          size="small"
          style="width: 160px"
        >
          <template #prefix>
            <ElIcon><Search /></ElIcon>
          </template>
        </ElInput>
      </div>
      <div class="cdd-action-btns">
        <ElButton size="small" @click="handleCompare">配置对比</ElButton>
        <ElButton size="small" type="primary" @click="handleDownloadLatest">下载最新配置</ElButton>
        <ElButton size="small" type="primary" @click="handlePreviewLatest">预览最新配置</ElButton>
      </div>
    </div>

    <div class="cdd-divider" />

    <!-- 策略变更 -->
    <div class="cdd-section">
      <div class="cdd-section-header">
        <span class="cdd-section-title">
          策略：新增 {{ policyStats.new }} / 编辑 {{ policyStats.edit }} / 删除 {{ policyStats.delete }}
        </span>
      </div>
      <ElTable :data="policyChanges.slice((policyPage - 1) * pageSize, policyPage * pageSize)" size="small" border>
        <ElTableColumn label="序号" type="index" width="60" :index="(i) => (policyPage - 1) * pageSize + i + 1" />
        <ElTableColumn label="策略名称" prop="name" min-width="140" />
        <ElTableColumn label="变更类型" width="100">
          <template #default="{ row }">
            <span class="cdd-change-tag" :class="`cdd-change-tag--${row.changeType}`">
              {{ changeTypeLabel[row.changeType as ChangeType] }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="变更时间" prop="changeTime" width="170" />
        <ElTableColumn label="操作" width="120">
          <template #default>
            <ElButton link type="primary" size="small">查看</ElButton>
            <ElButton link type="primary" size="small">对比</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div v-if="policyChanges.length > pageSize" class="cdd-pagination">
        <ElPagination
          v-model:current-page="policyPage"
          :page-size="pageSize"
          layout="prev, pager, next"
          :total="policyChanges.length"
          size="small"
        />
      </div>
      <div v-if="!policyChanges.length" class="cdd-empty-table">暂无数据</div>
    </div>

    <div class="cdd-divider" />

    <!-- 策略对象变更 -->
    <div class="cdd-section">
      <div class="cdd-section-header">
        <span class="cdd-section-title">
          策略对象：新增 {{ objectStats.new }} / 编辑 {{ objectStats.edit }} / 删除 {{ objectStats.delete }}
        </span>
      </div>
      <ElTable :data="objectChanges.slice((objectPage - 1) * pageSize, objectPage * pageSize)" size="small" border>
        <ElTableColumn label="序号" type="index" width="60" :index="(i) => (objectPage - 1) * pageSize + i + 1" />
        <ElTableColumn label="对象名称" prop="name" min-width="140" />
        <ElTableColumn label="变更类型" width="100">
          <template #default="{ row }">
            <span class="cdd-change-tag" :class="`cdd-change-tag--${row.changeType}`">
              {{ changeTypeLabel[row.changeType as ChangeType] }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="变更时间" prop="changeTime" width="170" />
        <ElTableColumn label="操作" width="120">
          <template #default>
            <ElButton link type="primary" size="small">查看</ElButton>
            <ElButton link type="primary" size="small">对比</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div v-if="objectChanges.length > pageSize" class="cdd-pagination">
        <ElPagination
          v-model:current-page="objectPage"
          :page-size="pageSize"
          layout="prev, pager, next"
          :total="objectChanges.length"
          size="small"
        />
      </div>
      <div v-if="!objectChanges.length" class="cdd-empty-table">暂无数据</div>
    </div>

    <div class="cdd-divider" />

    <!-- 路由变更 -->
    <div class="cdd-section">
      <div class="cdd-section-header">
        <span class="cdd-section-title">
          路由：新增 {{ routeStats.new }} / 编辑 {{ routeStats.edit }} / 删除 {{ routeStats.delete }}
        </span>
      </div>
      <ElTable :data="routeChanges.slice((routePage - 1) * pageSize, routePage * pageSize)" size="small" border>
        <ElTableColumn label="序号" type="index" width="60" :index="(i) => (routePage - 1) * pageSize + i + 1" />
        <ElTableColumn label="路由名称" prop="name" min-width="140" />
        <ElTableColumn label="变更类型" width="100">
          <template #default="{ row }">
            <span class="cdd-change-tag" :class="`cdd-change-tag--${row.changeType}`">
              {{ changeTypeLabel[row.changeType as ChangeType] }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="变更时间" prop="changeTime" width="170" />
        <ElTableColumn label="操作" width="120">
          <template #default>
            <ElButton link type="primary" size="small">查看</ElButton>
            <ElButton link type="primary" size="small">对比</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div v-if="routeChanges.length > pageSize" class="cdd-pagination">
        <ElPagination
          v-model:current-page="routePage"
          :page-size="pageSize"
          layout="prev, pager, next"
          :total="routeChanges.length"
          size="small"
        />
      </div>
      <div v-if="!routeChanges.length" class="cdd-empty-table">暂无数据</div>
    </div>

    <template #footer>
      <ElButton @click="dialogVisible = false">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.cdd-filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cdd-filter-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.cdd-action-btns {
  display: flex;
  gap: 8px;
}

.cdd-divider {
  height: 1px;
  background: var(--color-border, rgba(148, 163, 184, 0.28));
  margin: 12px 0;
}

.cdd-section {
  margin-bottom: 4px;
}

.cdd-section-header {
  margin-bottom: 8px;
}

.cdd-section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary, #1e293b);
}

.cdd-change-tag {
  font-size: 12px;
  padding: 1px 8px;
  border-radius: 4px;
  display: inline-block;
}

.cdd-change-tag--new {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
}

.cdd-change-tag--edit {
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning);
}

.cdd-change-tag--delete {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}

.cdd-pagination {
  display: flex;
  justify-content: flex-end;
  padding-top: 6px;
}

.cdd-empty-table {
  text-align: center;
  color: var(--color-text-tertiary, #94a3b8);
  padding: 24px 0;
  font-size: 13px;
}
</style>
