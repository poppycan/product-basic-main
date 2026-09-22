<script setup lang="ts">
/**
 * 设备配置 — 通用配置列表（数据驱动）
 * - 列渲染：text / tag / status（点 + 文本）
 * - 对象类 Tab 支持统计过滤标签（过期/未过期一组，空/未引用/已引用一组，互斥单选、组间可叠加）
 * - 右上角关键字过滤输入框
 * - 统一操作：导出 / 删除（生成删除命令由父级处理）/ 查看命令
 */
import { computed, ref, watch } from 'vue';
import {
  ElButton,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElIcon,
  ElInput,
  ElPagination,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';
import { Delete, Download, View } from '@element-plus/icons-vue';
import type {
  DeviceConfigColumn,
  DeviceConfigRow,
  ObjectStatFilter,
  DeviceConfigTagType,
} from '@/types/device-config';

const props = withDefaults(
  defineProps<{
    columns: DeviceConfigColumn[];
    rows: DeviceConfigRow[];
    /** 对象类 Tab 的统计过滤标签（过期/未过期/空/未引用/已引用） */
    objectStatFilters?: ObjectStatFilter[];
    keywordPlaceholder?: string;
  }>(),
  { objectStatFilters: () => [], keywordPlaceholder: '输入关键字查询' },
);

const emit = defineEmits<{
  (e: 'export', cmd: 'selected' | 'all' | 'page'): void;
  (e: 'delete', rows: DeviceConfigRow[]): void;
  (e: 'view-command', row: DeviceConfigRow): void;
}>();

function asString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  return JSON.stringify(v) ?? '';
}

const keyword = ref('');
const activeExpiry = ref<string>('');
const activeRef = ref<string>('');
const selectedRows = ref<DeviceConfigRow[]>([]);
const currentPage = ref(1);
const pageSize = ref(10);

const expiryOptions = computed(() =>
  props.objectStatFilters.filter((f) => f.key === 'expired' || f.key === 'unexpired'),
);
const refOptions = computed(() =>
  props.objectStatFilters.filter(
    (f) => f.key === 'empty' || f.key === 'unreferenced' || f.key === 'referenced',
  ),
);

function countFor(key: string): number {
  const k = key as ObjectStatFilter['key'];
  if (k === 'expired') return props.rows.filter((r) => r.expired === true).length;
  if (k === 'unexpired') return props.rows.filter((r) => r.expired === false).length;
  if (k === 'empty') return props.rows.filter((r) => r.isEmpty === true).length;
  if (k === 'unreferenced') return props.rows.filter((r) => Number(r.refCount) === 0).length;
  if (k === 'referenced') return props.rows.filter((r) => Number(r.refCount) > 0).length;
  return 0;
}

const filteredRows = computed<DeviceConfigRow[]>(() => {
  return props.rows.filter((row) => {
    if (keyword.value.trim()) {
      const kw = keyword.value.trim().toLowerCase();
      const hit = props.columns.some((col) => asString(row[col.key]).toLowerCase().includes(kw));
      if (!hit) return false;
    }
    if (activeExpiry.value === 'expired' && row.expired !== true) return false;
    if (activeExpiry.value === 'unexpired' && row.expired !== false) return false;
    if (activeRef.value === 'empty' && row.isEmpty !== true) return false;
    if (activeRef.value === 'unreferenced' && Number(row.refCount) !== 0) return false;
    if (activeRef.value === 'referenced' && Number(row.refCount) <= 0) return false;
    return true;
  });
});

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

watch([keyword, activeExpiry, activeRef], () => {
  currentPage.value = 1;
});

watch(
  () => props.rows,
  () => {
    currentPage.value = 1;
    keyword.value = '';
    activeExpiry.value = '';
    activeRef.value = '';
    selectedRows.value = [];
  },
);

function onSelectionChange(rows: DeviceConfigRow[]) {
  selectedRows.value = rows;
}

function onExport(cmd: 'selected' | 'all' | 'page') {
  if (cmd === 'selected' && !selectedRows.value.length) {
    return;
  }
  emit('export', cmd);
}

function onDelete() {
  emit('delete', selectedRows.value);
}

function tagType(col: DeviceConfigColumn, row: DeviceConfigRow): DeviceConfigTagType {
  return col.tagTypeFn ? col.tagTypeFn(row) : 'info';
}

function tagText(col: DeviceConfigColumn, row: DeviceConfigRow): string {
  return col.tagTextFn ? col.tagTextFn(row) : asString(row[col.key]);
}

function cellText(col: DeviceConfigColumn, row: DeviceConfigRow): string {
  return asString(row[col.key]);
}

function statusColor(col: DeviceConfigColumn, row: DeviceConfigRow): string {
  return col.statusColorFn ? col.statusColorFn(row) : 'var(--el-color-success)';
}

function isActive(key: string, value: string): boolean {
  return key === value;
}

function resetStatFilters() {
  activeExpiry.value = '';
  activeRef.value = '';
}
</script>

<template>
  <div class="dc-table">
    <div v-if="expiryOptions.length || refOptions.length" class="dc-table__stats">
      <ElTag
        class="stat-chip"
        :class="{ 'stat-chip--active': !activeExpiry && !activeRef }"
        :type="!activeExpiry && !activeRef ? 'primary' : 'info'"
        :effect="!activeExpiry && !activeRef ? 'dark' : 'plain'"
        @click="resetStatFilters"
      >
        全部({{ props.rows.length }})
      </ElTag>
      <template v-if="expiryOptions.length">
        <ElTag
          v-for="opt in expiryOptions"
          :key="opt.key"
          class="stat-chip"
          :class="{ 'stat-chip--active': isActive(activeExpiry, opt.key) }"
          :type="isActive(activeExpiry, opt.key) ? opt.type : 'info'"
          :effect="isActive(activeExpiry, opt.key) ? 'dark' : 'plain'"
          @click="activeExpiry = opt.key"
        >
          {{ opt.label }}({{ countFor(opt.key) }})
        </ElTag>
      </template>
      <template v-if="refOptions.length">
        <ElTag
          v-for="opt in refOptions"
          :key="opt.key"
          class="stat-chip"
          :class="{ 'stat-chip--active': isActive(activeRef, opt.key) }"
          :type="isActive(activeRef, opt.key) ? opt.type : 'info'"
          :effect="isActive(activeRef, opt.key) ? 'dark' : 'plain'"
          @click="activeRef = opt.key"
        >
          {{ opt.label }}({{ countFor(opt.key) }})
        </ElTag>
      </template>
    </div>

    <div class="table-toolbar dc-table__toolbar">
      <div class="dc-table__toolbar-btns">
        <ElDropdown @command="onExport">
          <ElTooltip content="导出" placement="top">
            <ElButton type="primary" size="small" :icon="Download" />
          </ElTooltip>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="selected">选中</ElDropdownItem>
              <ElDropdownItem command="all">全部</ElDropdownItem>
              <ElDropdownItem command="page">当前页</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <ElTooltip content="删除" placement="top">
          <span class="dc-table__tooltip-wrap">
            <ElButton
              type="danger"
              size="small"
              :icon="Delete"
              :disabled="!selectedRows.length"
              @click="onDelete"
            />
          </span>
        </ElTooltip>
      </div>
      <div class="table-toolbar__right">
        <ElInput
          v-model="keyword"
          :placeholder="keywordPlaceholder"
          clearable
          size="small"
          class="dc-table__keyword"
        />
      </div>
    </div>

    <div class="policy-table-container">
      <ElTable :data="pagedRows" border height="100%" @selection-change="onSelectionChange">
        <ElTableColumn type="selection" width="44" />
        <ElTableColumn
          v-for="col in columns"
          :key="col.key"
          :label="col.label"
          :width="col.width"
          :min-width="col.minWidth"
        >
          <template #default="{ row }">
            <ElTag v-if="col.kind === 'tag'" size="small" effect="light" :type="tagType(col, row)">
              {{ tagText(col, row) }}
            </ElTag>
            <span v-else-if="col.kind === 'status'" class="dc-table__status">
              <i class="dc-table__dot" :style="{ background: statusColor(col, row) }" />
              <span>{{ cellText(col, row) }}</span>
            </span>
            <span v-else class="cell-line cell-ellipsis">{{ cellText(col, row) }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="110" fixed="right" class-name="op-column">
          <template #default="{ row }">
            <div class="op-cell">
              <ElTooltip content="查看命令" placement="top">
                <ElButton type="primary" text size="small" @click="emit('view-command', row)">
                  <ElIcon><View /></ElIcon>
                </ElButton>
              </ElTooltip>
              <ElTooltip content="删除" placement="top">
                <ElButton type="danger" text size="small" @click="emit('delete', [row])">
                  <ElIcon><Delete /></ElIcon>
                </ElButton>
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
        layout="total, sizes, prev, pager, next, jumper"
        :page-sizes="[10, 20, 50, 100]"
        :total="filteredRows.length"
      />
    </div>
  </div>
</template>

<style scoped>
.dc-table {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}

.dc-table__stats {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 10px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
}

.stat-chip {
  cursor: pointer;
}

.dc-table__tooltip-wrap {
  display: inline-flex;
}

.dc-table__toolbar {
  flex-shrink: 0;
}

.dc-table__toolbar-btns {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.dc-table__keyword {
  width: 220px;
}

.dc-table__status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.dc-table__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}
</style>
