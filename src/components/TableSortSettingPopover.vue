<script setup lang="ts">
/**
 * 排序设置弹窗
 *
 * 在列表工具栏右上角展示排序 icon，点击弹出排序设置面板。
 * 排序 icon 在左、列设置 icon 在右，并列布局。
 *
 * 弹窗内操作为草稿态，点击"确定"后排序生效，"取消"或关闭弹窗则丢弃。
 *
 * 用法：父组件通过 reactive(useTableSortSettings(...)) 创建 api，
 * 传入本组件作为排序设置的触发入口。
 */
import { computed, ref, watch } from 'vue';
import { Search, Sort } from '@element-plus/icons-vue';
import { ElButton, ElIcon, ElInput, ElPopover } from 'element-plus';
import type { TableSortSettingsApi } from '@/composables/useTableSortSettings';

const props = defineProps<{
  /** 排序设置 API，由父组件通过 reactive(useTableSortSettings(...)) 创建 */
  api: TableSortSettingsApi;
}>();

/** 弹窗内草稿态：排序字段 */
const draftSortField = ref<string | null>(null);
/** 弹窗内草稿态：排序方式 */
const draftSortOrder = ref<'asc' | 'desc'>('desc');
/** 排序字段搜索关键字 */
const sortFieldKeyword = ref('');

/** 根据关键字过滤后的排序字段列表 */
const filteredSortFields = computed(() => {
  const kw = sortFieldKeyword.value.trim().toLowerCase();
  if (!kw) return props.api.sortFields;
  return props.api.sortFields.filter((f) =>
    f.label.toLowerCase().includes(kw),
  );
});

/** 弹窗打开时，从当前 api 同步草稿 */
watch(
  () => props.api.sortPopoverVisible,
  (visible) => {
    if (visible) {
      draftSortField.value = props.api.sortField;
      draftSortOrder.value = props.api.sortOrder;
    }
  },
);

/** 是否有草稿态选中字段（用于控制排序方式区域是否可操作） */
function draftHasField(): boolean {
  return draftSortField.value !== null;
}

/** 切换草稿排序字段（点击已选中则取消） */
function toggleDraftField(key: string) {
  draftSortField.value = draftSortField.value === key ? null : key;
}

/** 确定：提交草稿到 api 并关闭弹窗 */
function confirm() {
  props.api.commitSortField(draftSortField.value);
  props.api.setSortOrder(draftSortOrder.value);
  props.api.sortPopoverVisible = false;
}

/** 取消：丢弃草稿，关闭弹窗 */
function cancel() {
  props.api.sortPopoverVisible = false;
}
</script>

<template>
  <div class="table-sort-setting-wrap">
    <ElPopover
      v-model:visible="api.sortPopoverVisible"
      placement="bottom-end"
      :width="360"
      trigger="click"
      :hide-after="0"
      popper-class="sort-setting-popper"
    >
      <template #reference>
        <span
          class="sort-setting-icon"
          :class="{ 'is-active': api.hasActiveSort }"
          title="排序设置"
        >
          <ElIcon :size="18"><Sort /></ElIcon>
        </span>
      </template>

      <div class="sort-setting-panel">
        <!-- 排序字段 -->
        <div class="sort-section">
          <div class="sort-section__title">排序字段</div>
          <ElInput
            v-model="sortFieldKeyword"
            placeholder="搜索排序字段…"
            size="small"
            clearable
            class="sort-field-search"
            :prefix-icon="Search"
          />
          <div class="sort-tag-grid">
            <span
              v-for="field in filteredSortFields"
              :key="field.key"
              class="sort-tag"
              :class="{ 'is-selected': draftSortField === field.key }"
              @click="toggleDraftField(field.key)"
            >
              {{ field.label }}
            </span>
          </div>
          <div v-if="filteredSortFields.length === 0 && sortFieldKeyword" class="sort-empty">
            未匹配到排序字段
          </div>
          <div v-else-if="api.sortFields.length === 0" class="sort-empty">
            暂无可排序字段
          </div>
        </div>

        <!-- 排序方式 -->
        <div class="sort-section" :class="{ 'is-disabled': !draftHasField() }">
          <div class="sort-section__title">
            排序方式
            <span v-if="!draftHasField()" class="sort-section__hint">（请先选择排序字段）</span>
          </div>
          <div class="sort-tag-grid sort-tag-grid--order">
            <span
              class="sort-tag"
              :class="{ 'is-selected': draftSortOrder === 'asc' }"
              @click="draftHasField() && (draftSortOrder = 'asc')"
            >
              升序
            </span>
            <span
              class="sort-tag"
              :class="{ 'is-selected': draftSortOrder === 'desc' }"
              @click="draftHasField() && (draftSortOrder = 'desc')"
            >
              降序
            </span>
          </div>
        </div>

        <!-- 操作按钮 -->
        <div class="sort-setting-footer">
          <ElButton size="small" @click="cancel">取消</ElButton>
          <ElButton type="primary" size="small" @click="confirm">确定</ElButton>
        </div>
      </div>
    </ElPopover>
  </div>
</template>

<style scoped>
.table-sort-setting-wrap {
  display: inline-flex;
  align-items: center;
}

.sort-setting-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--el-text-color-regular);
  padding: 4px;
  border-radius: 4px;
  transition: color 0.2s, background-color 0.2s;
}

.sort-setting-icon:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.sort-setting-icon.is-active {
  color: var(--el-color-primary);
}

.sort-setting-panel {
  padding: 4px 0;
}

.sort-section {
  margin-bottom: 16px;
}

.sort-section.is-disabled {
  opacity: 0.5;
  pointer-events: none;
}

.sort-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}

.sort-section__hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-placeholder);
}

.sort-field-search {
  margin-bottom: 10px;
}

/* 横排标签网格：每行最多 3 个 */
.sort-tag-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-height: 200px;
  overflow-y: auto;
  padding: 2px 0;
}

.sort-tag-grid--order {
  max-height: none;
  overflow-y: visible;
}

.sort-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  padding: 4px 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: transparent;
  border: 1.5px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  user-select: none;
  text-align: center;
  transition: border-color 0.2s, color 0.2s, background-color 0.2s;
  box-sizing: border-box;
}

.sort-tag:hover {
  border-color: var(--el-color-primary-light-3);
  color: var(--el-color-primary);
}

.sort-tag.is-selected {
  color: #fff;
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  font-weight: 600;
}

.sort-empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  padding: 8px 0;
}

/* 底部按钮 */
.sort-setting-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
