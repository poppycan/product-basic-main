<script setup lang="ts">
/**
 * 告警表选择器 — 弹出面板，大类/子类两级勾选
 * 大类默认全选；支持独立勾选子类；大类半选态
 */
import { computed, ref } from 'vue';
import { ElPopover, ElCheckbox, ElButton, ElIcon, ElInput } from 'element-plus';
import { ArrowDown, Search } from '@element-plus/icons-vue';
import { ALARM_CATEGORIES } from '@/api/mock/alarm-center';
import type { AlarmCategory, AlarmCategoryKey, AlarmSubCategoryKey, AlarmTableSelection } from '@/types/alarm-center';

defineOptions({ name: 'AlarmTableSelector' });

const emit = defineEmits<{
  'update:modelValue': [value: AlarmTableSelection];
}>();

const ALL_CATEGORY_KEYS: AlarmCategoryKey[] = ALARM_CATEGORIES.map((c) => c.key);

// ---- 子类搜索 ----
const subSearchText = ref('');

// ---- 选中状态 ----
const selectedCategories = ref<AlarmCategoryKey[]>([...ALL_CATEGORY_KEYS]);
const selectedSubCategories = ref<AlarmSubCategoryKey[]>([]);

// ---- 过滤后的子类 ----
function filteredSubCategories(cat: AlarmCategory) {
  const kw = subSearchText.value.trim().toLowerCase();
  if (!kw) return cat.children;
  return cat.children.filter((s) => s.label.toLowerCase().includes(kw));
}

// ---- 计算展示文本 ----
const displayText = computed(() => {
  const totalCats = ALARM_CATEGORIES.length;
  const selCats = selectedCategories.value.length;

  if (selCats === 0 && selectedSubCategories.value.length === 0) return '未选择查询表';
  if (selCats === totalCats && selectedSubCategories.value.length === 0) return '全部告警表';
  if (selectedSubCategories.value.length > 0) {
    const names = selectedSubCategories.value
      .map((k) => ALARM_CATEGORIES.flatMap((c) => c.children).find((s) => s.key === k)?.label)
      .filter(Boolean);
    return names.slice(0, 3).join('、') + (names.length > 3 ? ` 等${names.length}项` : '');
  }
  const catNames = selectedCategories.value
    .map((k) => ALARM_CATEGORIES.find((c) => c.key === k)?.label)
    .filter(Boolean);
  return catNames.slice(0, 3).join('、') + (catNames.length > 3 ? ` 等${catNames.length}项` : '');
});

// ---- 大类 checkbox 状态 ----
function isCategoryChecked(cat: AlarmCategory): boolean {
  return selectedCategories.value.includes(cat.key);
}

function isCategoryIndeterminate(cat: AlarmCategory): boolean {
  const allSubKeys = cat.children.map((s) => s.key);
  const selSubs = selectedSubCategories.value.filter((k) => allSubKeys.includes(k));
  if (selectedCategories.value.includes(cat.key)) {
    return selSubs.length > 0 && selSubs.length < allSubKeys.length;
  }
  return selSubs.length > 0;
}

// ---- 大类勾选/取消 ----
function toggleCategory(cat: AlarmCategory, checked: boolean) {
  const subKeys = cat.children.map((s) => s.key);
  if (checked) {
    selectedCategories.value = [...new Set([...selectedCategories.value, cat.key])];
    // 清除该类下单独勾选的子类
    selectedSubCategories.value = selectedSubCategories.value.filter((k) => !subKeys.includes(k));
  } else {
    selectedCategories.value = selectedCategories.value.filter((k) => k !== cat.key);
    selectedSubCategories.value = selectedSubCategories.value.filter((k) => !subKeys.includes(k));
  }
  emitSelection();
}

// ---- 子类勾选/取消 ----
function toggleSubCategory(cat: AlarmCategory, subKey: AlarmSubCategoryKey, checked: boolean) {
  if (checked) {
    selectedSubCategories.value = [...new Set([...selectedSubCategories.value, subKey])];
  } else {
    selectedSubCategories.value = selectedSubCategories.value.filter((k) => k !== subKey);
  }
  // 如果该大类下所有子类都被单独勾选，自动勾选大类并清除子类选择
  const catSubKeys = cat.children.map((s) => s.key);
  const allSubsSelected = catSubKeys.every((k) => selectedSubCategories.value.includes(k));
  if (allSubsSelected) {
    selectedCategories.value = [...new Set([...selectedCategories.value, cat.key])];
    selectedSubCategories.value = selectedSubCategories.value.filter((k) => !catSubKeys.includes(k));
  } else {
    // 有子类单独勾选时，取消大类勾选
    selectedCategories.value = selectedCategories.value.filter((k) => k !== cat.key);
  }
  emitSelection();
}

// ---- 全选 / 清空 ----
function selectAll() {
  selectedCategories.value = [...ALL_CATEGORY_KEYS];
  selectedSubCategories.value = [];
  emitSelection();
}

function clearAll() {
  selectedCategories.value = [];
  selectedSubCategories.value = [];
  emitSelection();
}

function emitSelection() {
  emit('update:modelValue', {
    categories: [...selectedCategories.value],
    subCategories: [...selectedSubCategories.value],
  });
}
</script>

<template>
  <ElPopover
    placement="bottom-start"
    :width="480"
    trigger="click"
    :show-arrow="false"
    popper-class="alarm-table-selector-popper"
  >
    <template #reference>
      <ElButton class="alarm-table-selector__trigger">
        <span class="alarm-table-selector__text">{{ displayText }}</span>
        <ElIcon class="alarm-table-selector__arrow"><ArrowDown /></ElIcon>
      </ElButton>
    </template>

    <div class="alarm-table-selector__panel">
      <div class="alarm-table-selector__actions">
        <ElButton size="small" text type="primary" @click="selectAll">全选</ElButton>
        <ElButton size="small" text type="primary" @click="clearAll">清空</ElButton>
      </div>

      <!-- 子类搜索框 -->
      <div class="alarm-table-selector__search">
        <ElInput
          v-model="subSearchText"
          size="small"
          placeholder="搜索子类名称..."
          clearable
          :prefix-icon="Search"
        />
      </div>

      <div class="alarm-table-selector__list">
        <div
          v-for="cat in ALARM_CATEGORIES"
          :key="cat.key"
          class="alarm-table-selector__category"
        >
          <!-- 大类行 -->
          <div class="alarm-table-selector__cat-row">
            <ElCheckbox
              :model-value="isCategoryChecked(cat)"
              :indeterminate="isCategoryIndeterminate(cat)"
                @change="(checked: any) => toggleCategory(cat, !!checked)"
            >
              <span class="alarm-table-selector__cat-label">{{ cat.label }}</span>
              <span class="alarm-table-selector__cat-count">({{ cat.children.length }})</span>
            </ElCheckbox>
          </div>

          <!-- 子类网格（一行4-5个） -->
          <div class="alarm-table-selector__sub-grid">
            <div
              v-for="sub in filteredSubCategories(cat)"
              :key="sub.key"
              class="alarm-table-selector__sub-cell"
            >
              <ElCheckbox
                :model-value="
                  selectedCategories.includes(cat.key) ||
                  selectedSubCategories.includes(sub.key)
                "
                @change="(checked: any) => toggleSubCategory(cat, sub.key, !!checked)"
              >
                {{ sub.label }}
              </ElCheckbox>
            </div>
          </div>
        </div>
      </div>
    </div>
  </ElPopover>
</template>

<style scoped>
.alarm-table-selector__trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 320px;
  height: 36px;
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-5);
}

.alarm-table-selector__trigger:hover {
  background: var(--el-color-primary-light-8);
  border-color: var(--el-color-primary);
}

.alarm-table-selector__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
  font-size: 13px;
}

.alarm-table-selector__arrow {
  font-size: 12px;
  flex-shrink: 0;
}

.alarm-table-selector__panel {
  padding: 4px 0;
}

.alarm-table-selector__actions {
  display: flex;
  gap: 4px;
  padding: 0 12px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.alarm-table-selector__list {
  max-height: 400px;
  overflow-y: auto;
  padding: 0 12px;
}

.alarm-table-selector__category {
  border-bottom: 1px solid var(--el-border-color-extra-light);
  padding: 6px 0;
}

.alarm-table-selector__category:last-child {
  border-bottom: none;
}

.alarm-table-selector__cat-row {
  padding: 2px 0;
}

.alarm-table-selector__cat-label {
  font-weight: 600;
  font-size: 13px;
}

.alarm-table-selector__cat-count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: 2px;
}

.alarm-table-selector__search {
  padding: 8px 12px 4px;
}

.alarm-table-selector__sub-grid {
  padding-left: 24px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px 8px;
}

.alarm-table-selector__sub-cell {
  padding: 1px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.alarm-table-selector__sub-cell :deep(.el-checkbox) {
  display: inline-flex;
  max-width: 100%;
}

.alarm-table-selector__sub-cell :deep(.el-checkbox__label) {
  white-space: nowrap;
  font-size: 12px;
}
</style>
