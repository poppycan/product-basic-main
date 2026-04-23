<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElButton, ElDialog, ElIcon, ElInput, ElTable, ElTableColumn } from 'element-plus';
import { Close, Search } from '@element-plus/icons-vue';

type AnyRecord = Record<string, any>;
export type PickerColumn = { prop: string; label: string; minWidth?: number | string; width?: number | string };

const props = withDefaults(
  defineProps<{
    /** 当前选中 key（单选） */
    modelValue?: string;
    /** 触发区占位符：建议「点击选择xxx」 */
    placeholder?: string;
    /** 弹窗标题 */
    title?: string;
    /** 是否禁用 */
    disabled?: boolean;
    /** 是否可清空 */
    clearable?: boolean;
    /** 候选数据 */
    items: AnyRecord[];
    /** 唯一键字段 */
    rowKey?: string;
    /** 名称字段（用于回显与搜索） */
    nameKey?: string;
    /** 表格列配置（不传则默认仅展示 nameKey 一列） */
    columns?: PickerColumn[];
    /** 搜索占位符 */
    searchPlaceholder?: string;
    /** 禁用项 key 列表 */
    disabledRowKeys?: string[];
  }>(),
  {
    modelValue: '',
    placeholder: '点击选择',
    title: '选择',
    disabled: false,
    clearable: true,
    rowKey: 'id',
    nameKey: 'name',
    columns: undefined,
    searchPlaceholder: '输入名称搜索',
    disabledRowKeys: () => [],
  }
);

const emit = defineEmits<{
  (e: 'update:modelValue', v: string): void;
  (e: 'confirm', v: string): void;
  (e: 'clear'): void;
}>();

const visible = ref(false);
const keyword = ref('');
const draftSelectedKey = ref<string>('');

watch(visible, (v) => {
  if (v) {
    keyword.value = '';
    draftSelectedKey.value = props.modelValue ?? '';
  }
});

const showClear = computed(() => props.clearable && !props.disabled && !!(props.modelValue ?? ''));
const columnsForTable = computed<PickerColumn[]>(() => {
  if (props.columns?.length) return props.columns;
  return [{ prop: props.nameKey, label: '名称', minWidth: 160 }];
});

const filteredItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return props.items;
  return props.items.filter((it) => String(it?.[props.nameKey] ?? '').toLowerCase().includes(kw));
});

const selectedName = computed(() => {
  const key = props.modelValue ?? '';
  if (!key) return '';
  const hit = props.items.find((it) => String(it?.[props.rowKey]) === String(key));
  return String(hit?.[props.nameKey] ?? '');
});

function open() {
  if (props.disabled) return;
  visible.value = true;
}
function close() {
  visible.value = false;
}
function isRowDisabled(row: AnyRecord): boolean {
  const k = String(row?.[props.rowKey] ?? '');
  return props.disabledRowKeys.includes(k);
}
function onRowClick(row: AnyRecord) {
  if (isRowDisabled(row)) return;
  draftSelectedKey.value = String(row?.[props.rowKey] ?? '');
}
function confirm() {
  emit('update:modelValue', draftSelectedKey.value || '');
  emit('confirm', draftSelectedKey.value || '');
  visible.value = false;
}
function clear(e: MouseEvent) {
  e.stopPropagation();
  emit('update:modelValue', '');
  emit('clear');
}
function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    open();
  }
}
</script>

<template>
  <div
    class="readonly-picker-input"
    :class="{ 'is-disabled': disabled }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    @click="open"
    @keydown="onKeydown"
  >
    <ElInput
      class="readonly-picker-input__input"
      :model-value="selectedName"
      :placeholder="placeholder"
      readonly
      :disabled="disabled"
    />
    <span v-if="showClear" class="readonly-picker-input__clear" title="清空" @click="clear">
      <ElIcon><Close /></ElIcon>
    </span>
  </div>

  <ElDialog v-model="visible" :title="title" width="640px">
    <div class="picker-dialog__search">
      <ElInput
        v-model="keyword"
        :placeholder="searchPlaceholder"
        clearable
        :prefix-icon="Search"
      />
    </div>
    <ElTable
      :data="filteredItems"
      :row-class-name="({ row }) => (isRowDisabled(row) ? 'is-disabled-row' : '')"
      highlight-current-row
      style="width: 100%"
      @row-click="onRowClick"
    >
      <ElTableColumn label="" width="56">
        <template #default="{ row }">
          <span class="picker-dialog__radio" :class="{ 'is-on': String(row?.[rowKey]) === String(draftSelectedKey) }" />
        </template>
      </ElTableColumn>
      <ElTableColumn
        v-for="c in columnsForTable"
        :key="c.prop"
        :prop="c.prop"
        :label="c.label"
        :width="c.width"
        :min-width="c.minWidth"
        show-overflow-tooltip
      />
    </ElTable>
    <template #footer>
      <ElButton @click="close">关闭</ElButton>
      <ElButton type="primary" :disabled="!draftSelectedKey" @click="confirm">确定</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.readonly-picker-input {
  position: relative;
  width: 100%;
  cursor: pointer;
}
.readonly-picker-input.is-disabled {
  cursor: not-allowed;
}
.readonly-picker-input :deep(.el-input__wrapper) {
  cursor: inherit;
}
.readonly-picker-input :deep(.el-input__inner) {
  cursor: inherit;
}
.readonly-picker-input__clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  color: var(--el-text-color-secondary);
}
.readonly-picker-input__clear:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
}

.picker-dialog__search {
  margin-bottom: 10px;
}
.picker-dialog__radio {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 1px solid var(--el-border-color);
  display: inline-block;
}
.picker-dialog__radio.is-on {
  border-color: var(--el-color-primary);
  box-shadow: inset 0 0 0 4px var(--el-color-primary);
}
:deep(.el-table .is-disabled-row) {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>

