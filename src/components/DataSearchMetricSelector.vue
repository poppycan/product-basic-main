<script setup lang="ts">
/**
 * 数据检索 — 统计指标维度选择器
 * 弹出面板，大类/子类两级，支持关键字搜索，仅支持单选子类
 */
import { computed, ref, watch } from 'vue';
import { ElPopover, ElButton, ElIcon, ElInput, ElScrollbar } from 'element-plus';
import { ArrowDown, Search } from '@element-plus/icons-vue';
import { METRIC_CATEGORIES } from '@/api/mock/data-search';
import type { MetricCategory, MetricSelection } from '@/types/data-search';

defineOptions({ name: 'DataSearchMetricSelector' });

const modelValue = defineModel<MetricSelection>({
  default: { categoryId: '', itemId: '', itemLabel: '' },
});

// ---- 搜索 ----
const searchText = ref('');

// ---- 当前选中的大类 ----
const activeCategoryId = ref<string>('packet_stat');

// ---- 过滤 ----
const filteredCategories = computed(() => {
  const kw = searchText.value.trim().toLowerCase();
  if (!kw) return METRIC_CATEGORIES;
  return METRIC_CATEGORIES.map((cat) => {
    const catMatch = cat.label.toLowerCase().includes(kw);
    const matchedChildren = cat.children.filter((item) =>
      item.label.toLowerCase().includes(kw),
    );
    if (catMatch) return { ...cat, children: cat.children };
    if (matchedChildren.length > 0) return { ...cat, children: matchedChildren };
    return null;
  }).filter(Boolean) as MetricCategory[];
});

// 搜索时自动切换到匹配的第一个大类
watch(searchText, (val) => {
  if (val.trim()) {
    const cats = filteredCategories.value;
    const firstCat = cats[0];
    if (firstCat && firstCat.id !== activeCategoryId.value) {
      activeCategoryId.value = firstCat.id;
    }
  }
});

// ---- 当前选中大类的子项 ----
const activeCategory = computed(() => {
  return filteredCategories.value.find((c) => c.id === activeCategoryId.value);
});

const activeItems = computed(() => {
  return activeCategory.value?.children ?? [];
});

// ---- 展示文本 ----
const displayText = computed(() => {
  return modelValue.value.itemLabel || '选择统计维度';
});

// ---- 选中指标 ----
function selectMetric(categoryId: string, itemId: string, itemLabel: string) {
  modelValue.value = { categoryId, itemId, itemLabel };
}

function isSelected(itemId: string): boolean {
  return modelValue.value.itemId === itemId;
}
</script>

<template>
  <ElPopover
    placement="bottom-start"
    :width="440"
    trigger="click"
    :show-arrow="false"
    popper-class="data-search-metric-selector-popper"
  >
    <template #reference>
      <ElButton class="data-search-metric-selector__trigger" size="small">
        <span class="data-search-metric-selector__text">{{ displayText }}</span>
        <ElIcon class="data-search-metric-selector__arrow"><ArrowDown /></ElIcon>
      </ElButton>
    </template>

    <div class="data-search-metric-selector__panel">
      <div class="data-search-metric-selector__header">
        <span class="data-search-metric-selector__title">选择统计维度</span>
      </div>

      <!-- 搜索框 -->
      <div class="data-search-metric-selector__search">
        <ElInput
          v-model="searchText"
          size="small"
          placeholder="搜索指标..."
          clearable
          :prefix-icon="Search"
        />
      </div>

      <!-- 左右分栏：左侧大类列表 + 右侧子项网格 -->
      <div class="data-search-metric-selector__split">
        <!-- 左侧大类列表 -->
        <ElScrollbar max-height="380px" class="data-search-metric-selector__cat-sidebar">
          <div class="data-search-metric-selector__cat-list">
            <div
              v-for="cat in filteredCategories"
              :key="cat.id"
              class="data-search-metric-selector__cat-item"
              :class="{ 'is-active': activeCategoryId === cat.id }"
              @click="activeCategoryId = cat.id"
            >
              <span class="data-search-metric-selector__cat-name">{{ cat.label }}</span>
              <span class="data-search-metric-selector__cat-count">{{ cat.children.length }}</span>
            </div>
          </div>
        </ElScrollbar>

        <!-- 右侧子项网格 -->
        <div class="data-search-metric-selector__item-panel">
          <div v-if="activeCategory" class="data-search-metric-selector__item-header">
            {{ activeCategory.label }}
          </div>
          <ElScrollbar max-height="350px">
            <div class="data-search-metric-selector__item-grid">
              <div
                v-for="item in activeItems"
                :key="item.id"
                class="data-search-metric-selector__item"
                :class="{ 'is-selected': isSelected(item.id) }"
                @click="selectMetric(activeCategoryId, item.id, item.label)"
              >
                {{ item.label }}
              </div>
              <div v-if="activeItems.length === 0" class="data-search-metric-selector__empty">
                无匹配指标
              </div>
            </div>
          </ElScrollbar>
        </div>
      </div>
    </div>
  </ElPopover>
</template>

<style scoped>
.data-search-metric-selector__trigger {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  font-size: 12px;
}

.data-search-metric-selector__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  text-align: right;
}

.data-search-metric-selector :deep(.el-popover__reference-wrapper) {
  display: flex;
}

.data-search-metric-selector__arrow {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.data-search-metric-selector__split {
  display: flex;
  gap: 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  overflow: hidden;
  min-height: 200px;
}

.data-search-metric-selector__cat-sidebar {
  width: 120px;
  flex-shrink: 0;
  border-right: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-lighter);
}

.data-search-metric-selector__cat-list {
  display: flex;
  flex-direction: column;
}

.data-search-metric-selector__cat-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  cursor: pointer;
  font-size: 12px;
  color: var(--el-text-color-primary);
  transition: background-color 0.15s;
  border-bottom: 1px solid var(--el-border-color-light);
}

.data-search-metric-selector__cat-item:hover {
  background-color: var(--el-color-primary-light-9);
}

.data-search-metric-selector__cat-item.is-active {
  background-color: var(--el-color-primary);
  color: #fff;
  font-weight: 600;
}

.data-search-metric-selector__cat-item.is-active .data-search-metric-selector__cat-count {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}

.data-search-metric-selector__cat-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
}

.data-search-metric-selector__cat-count {
  flex-shrink: 0;
  margin-left: 4px;
  font-size: 11px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  padding: 1px 5px;
  border-radius: 8px;
  line-height: 1.4;
}

.data-search-metric-selector__item-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 8px;
}

.data-search-metric-selector__item-header {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-light);
  margin-bottom: 8px;
  flex-shrink: 0;
}

.data-search-metric-selector__item-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.data-search-metric-selector__item {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 6px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 12px;
  text-align: center;
}

.data-search-metric-selector__item:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.data-search-metric-selector__item.is-selected {
  border-color: var(--el-color-primary);
  color: #fff;
  background: var(--el-color-primary);
}

.data-search-metric-selector__empty {
  grid-column: 1 / -1;
  text-align: center;
  padding: 20px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.data-search-metric-selector__panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.data-search-metric-selector__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.data-search-metric-selector__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.data-search-metric-selector__search {
  width: 100%;
}

.data-search-metric-selector__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.data-search-metric-selector__category {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.data-search-metric-selector__cat-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-color-primary);
  padding: 2px 0;
  border-bottom: 1px solid var(--el-border-color-light);
}

.data-search-metric-selector__item-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.data-search-metric-selector__item {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5px 6px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 12px;
  text-align: center;
}

.data-search-metric-selector__item:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.data-search-metric-selector__item.is-selected {
  border-color: var(--el-color-primary);
  color: #fff;
  background: var(--el-color-primary);
}
</style>
