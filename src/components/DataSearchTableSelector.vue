<script setup lang="ts">
/**
 * 数据检索 — 数据表选择器
 * 弹出面板，分类展示数据表，支持"全部"/"常用"切换，支持关键字过滤
 * 仅支持单选
 * 分钟桶和秒桶分类展示
 */
import { computed, ref } from 'vue';
import { ElPopover, ElButton, ElIcon, ElInput, ElScrollbar } from 'element-plus';
import { ArrowDown, Search } from '@element-plus/icons-vue';
import { getTablesByMode } from '@/api/mock/data-search';
import type { DataTable, DataTableSelection, TableDisplayMode, TableCategory } from '@/types/data-search';

defineOptions({ name: 'DataSearchTableSelector' });

const modelValue = defineModel<DataTableSelection>({
  default: { tableId: '', tableLabel: '' },
});

// ---- 展示模式：全部 / 常用 ----
const displayMode = ref<TableDisplayMode>('all');

// ---- 搜索 ----
const searchText = ref('');

// ---- 分类 Tab ----
const activeCategory = ref<TableCategory>('event_log');

const categoryTabs: Array<{ key: TableCategory; label: string }> = [
  { key: 'event_log', label: '事件日志' },
  { key: 'traffic_stat', label: '流量统计' },
];

// ---- 当前展示的数据表 ----
const currentTables = computed(() => {
  const tables = getTablesByMode(displayMode.value);
  return tables[activeCategory.value === 'event_log' ? 'eventLog' : 'trafficStat'];
});

// ---- 过滤后的数据表 ----
const filteredTables = computed(() => {
  const kw = searchText.value.trim().toLowerCase();
  if (!kw) return currentTables.value;
  return currentTables.value.filter((t) => t.label.toLowerCase().includes(kw));
});

// ---- 分类后的表（分钟桶/秒桶/普通） ----
const categorizedTables = computed(() => {
  const minBucket: DataTable[] = [];
  const secBucket: DataTable[] = [];
  const normal: DataTable[] = [];

  for (const t of filteredTables.value) {
    if (t.bucketType === 'min') minBucket.push(t);
    else if (t.bucketType === 'sec') secBucket.push(t);
    else normal.push(t);
  }

  const result: Array<{ label: string; tables: DataTable[] }> = [];
  if (normal.length > 0) result.push({ label: '', tables: normal });
  if (minBucket.length > 0) result.push({ label: '分钟桶', tables: minBucket });
  if (secBucket.length > 0) result.push({ label: '秒桶', tables: secBucket });
  return result;
});

// ---- 计算展示文本 ----
const displayText = computed(() => {
  if (!modelValue.value.tableId) return '选择数据表';
  return modelValue.value.tableLabel || '选择数据表';
});

// ---- 选中表 ----
function selectTable(table: DataTable) {
  modelValue.value = { tableId: table.id, tableLabel: table.label };
}

function isSelected(tableId: string): boolean {
  return modelValue.value.tableId === tableId;
}

// ---- 切换展示模式 ----
function switchMode(mode: TableDisplayMode) {
  displayMode.value = mode;
  searchText.value = '';
}
</script>

<template>
  <ElPopover
    placement="bottom-start"
    :width="560"
    trigger="click"
    :show-arrow="false"
    popper-class="data-search-table-selector-popper"
  >
    <template #reference>
      <ElButton class="data-search-table-selector__trigger">
        <span class="data-search-table-selector__text">{{ displayText }}</span>
        <ElIcon class="data-search-table-selector__arrow"><ArrowDown /></ElIcon>
      </ElButton>
    </template>

    <div class="data-search-table-selector__panel">
      <div class="data-search-table-selector__header">
        <span class="data-search-table-selector__title">选择数据表</span>
      </div>

      <!-- 全部/常用切换 + 搜索框（同行） -->
      <div class="data-search-table-selector__mode-row">
        <div class="data-search-table-selector__mode-switch">
          <span
            class="data-search-table-selector__mode-btn"
            :class="{ 'is-active': displayMode === 'all' }"
            @click="switchMode('all')"
          >全部</span>
          <span class="data-search-table-selector__mode-sep">|</span>
          <span
            class="data-search-table-selector__mode-btn"
            :class="{ 'is-active': displayMode === 'frequent' }"
            @click="switchMode('frequent')"
          >常用</span>
        </div>
        <div class="data-search-table-selector__search">
          <ElInput
            v-model="searchText"
            size="small"
            placeholder="搜索数据表..."
            clearable
            :prefix-icon="Search"
          />
        </div>
      </div>

      <!-- 分类 Tab -->
      <div class="data-search-table-selector__tabs">
        <ElButton
          v-for="tab in categoryTabs"
          :key="tab.key"
          size="small"
          :type="activeCategory === tab.key ? 'primary' : 'default'"
          @click="activeCategory = tab.key"
        >
          {{ tab.label }}
        </ElButton>
      </div>

      <ElScrollbar max-height="400px">
        <div class="data-search-table-selector__list">
          <template v-if="categorizedTables.length > 0">
            <div
              v-for="(group, gIdx) in categorizedTables"
              :key="gIdx"
              class="data-search-table-selector__bucket-group"
            >
              <div v-if="group.label" class="data-search-table-selector__bucket-label">
                {{ group.label }}
              </div>
              <div class="data-search-table-selector__table-grid">
                <div
                  v-for="table in group.tables"
                  :key="table.id"
                  class="data-search-table-selector__table-item"
                  :class="{ 'is-selected': isSelected(table.id) }"
                  @click="selectTable(table)"
                >
                  <span class="data-search-table-selector__table-label">{{ table.label }}</span>
                </div>
              </div>
            </div>
          </template>
          <div v-else class="data-search-table-selector__empty">
            无匹配数据表
          </div>
        </div>
      </ElScrollbar>
    </div>
  </ElPopover>
</template>

<style scoped>
.data-search-table-selector__trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  border-radius: 0;
  border: 1px solid var(--el-border-color);
  border-left: none;
  background: var(--el-bg-color);
  font-size: 13px;
}

.data-search-table-selector__text {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.data-search-table-selector__arrow {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.data-search-table-selector__panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.data-search-table-selector__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.data-search-table-selector__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.data-search-table-selector__mode-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.data-search-table-selector__mode-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.data-search-table-selector__mode-btn {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  user-select: none;
  padding: 2px 0;
  transition: color 0.2s;
}

.data-search-table-selector__mode-btn:hover {
  color: var(--el-color-primary);
}

.data-search-table-selector__mode-btn.is-active {
  color: var(--el-color-primary);
  font-weight: 600;
  border-bottom: 2px solid var(--el-color-primary);
}

.data-search-table-selector__mode-sep {
  color: var(--el-border-color);
  font-size: 12px;
}

.data-search-table-selector__search {
  flex: 1;
  min-width: 0;
}

.data-search-table-selector__tabs {
  display: flex;
  gap: 8px;
}

.data-search-table-selector__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.data-search-table-selector__bucket-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.data-search-table-selector__bucket-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  padding: 2px 4px;
  background: var(--el-color-primary-light-9);
  border-radius: 4px;
  display: inline-block;
  width: fit-content;
}

.data-search-table-selector__table-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.data-search-table-selector__table-item {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
  text-align: center;
}

.data-search-table-selector__table-item:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.data-search-table-selector__table-item.is-selected {
  border-color: var(--el-color-primary);
  color: #fff;
  background: var(--el-color-primary);
}

.data-search-table-selector__empty {
  text-align: center;
  padding: 20px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
</style>
