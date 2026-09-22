<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElButton, ElDialog, ElIcon, ElInput, ElTable, ElTableColumn } from 'element-plus';
import { Close, Search } from '@element-plus/icons-vue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;
export type PickerColumn = {
  prop: string;
  label: string;
  minWidth?: number | string;
  width?: number | string;
};

const props = withDefaults(
  defineProps<{
    /** 当前选中 key（单选 string，多选 string[]） */
    modelValue?: string | string[];
    /** 是否多选 */
    multiple?: boolean;
    /** 触发区占位符 */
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
    /** 表格列配置 */
    columns?: PickerColumn[];
    /** 搜索占位符 */
    searchPlaceholder?: string;
    /** 表格最大高度（超出滚动） */
    tableMaxHeight?: string | number;
    /** 禁用项 key 列表 */
    disabledRowKeys?: string[];
  }>(),
  {
    modelValue: '',
    multiple: false,
    placeholder: '点击选择',
    title: '选择',
    disabled: false,
    clearable: true,
    rowKey: 'id',
    nameKey: 'name',
    columns: undefined,
    searchPlaceholder: '输入名称搜索',
    tableMaxHeight: undefined,
    disabledRowKeys: () => [],
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', v: string | string[]): void;
  (e: 'confirm', v: string | string[]): void;
  (e: 'clear'): void;
}>();

const visible = ref(false);
const keyword = ref('');
const draftSelectedKeys = ref<string[]>([]);

function normalizeValue(v: string | string[] | undefined): string[] {
  if (props.multiple) return Array.isArray(v) ? [...v] : [];
  return v ? [String(v)] : [];
}

watch(visible, (v) => {
  if (v) {
    keyword.value = '';
    draftSelectedKeys.value = normalizeValue(props.modelValue);
  }
});

const hasSelection = computed(() =>
  props.multiple
    ? Array.isArray(props.modelValue) && props.modelValue.length > 0
    : !!props.modelValue,
);
const showClear = computed(() => props.clearable && !props.disabled && hasSelection.value);

const columnsForTable = computed<PickerColumn[]>(() => {
  if (props.columns?.length) return props.columns;
  return [{ prop: props.nameKey, label: '名称', minWidth: 160 }];
});

const filteredItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return props.items;
  return props.items.filter((it) =>
    String(it?.[props.nameKey] ?? '')
      .toLowerCase()
      .includes(kw),
  );
});

const selectedName = computed(() => {
  const raw = props.modelValue;
  if (props.multiple) {
    const keys = Array.isArray(raw) ? raw : [];
    return keys
      .map((k) => props.items.find((it) => String(it?.[props.rowKey]) === String(k)))
      .filter(Boolean)
      .map((it) => String(it?.[props.nameKey] ?? ''))
      .filter(Boolean)
      .join(', ');
  }
  const key = typeof raw === 'string' ? raw : '';
  if (!key) return '';
  const hit = props.items.find((it) => String(it?.[props.rowKey]) === String(key));
  return String(hit?.[props.nameKey] ?? '');
});

function isSelected(key: string): boolean {
  return draftSelectedKeys.value.includes(key);
}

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
  const key = String(row?.[props.rowKey] ?? '');
  if (props.multiple) {
    const idx = draftSelectedKeys.value.indexOf(key);
    if (idx >= 0) draftSelectedKeys.value.splice(idx, 1);
    else draftSelectedKeys.value.push(key);
  } else {
    draftSelectedKeys.value = [key];
  }
}
function confirm() {
  const value: string | string[] = props.multiple
    ? [...draftSelectedKeys.value]
    : (draftSelectedKeys.value[0] ?? '');
  emit('update:modelValue', value);
  emit('confirm', value);
  visible.value = false;
}
function clear(e: MouseEvent) {
  e.stopPropagation();
  emit('update:modelValue', props.multiple ? [] : '');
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
      <ElInput v-model="keyword" :placeholder="searchPlaceholder" clearable :prefix-icon="Search" />
    </div>
    <ElTable
      :data="filteredItems"
      :max-height="tableMaxHeight"
      :row-class-name="({ row }) => (isRowDisabled(row) ? 'is-disabled-row' : '')"
      highlight-current-row
      style="width: 100%"
      @row-click="onRowClick"
    >
      <ElTableColumn label="" width="56">
        <template #default="{ row }">
          <span
            class="picker-dialog__radio"
            :class="{
              'is-on': isSelected(String(row?.[rowKey])),
              'is-checkbox': multiple,
            }"
          />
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
      <ElButton type="primary" :disabled="!draftSelectedKeys.length" @click="confirm"
        >确定</ElButton
      >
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
.picker-dialog__radio.is-checkbox {
  border-radius: 2px;
}
.picker-dialog__radio.is-checkbox.is-on {
  box-shadow: inset 0 0 0 2px var(--el-color-primary);
}
:deep(.el-table .is-disabled-row) {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
