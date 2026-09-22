<script setup lang="ts">
/**
 * 列设置 - 单行表
 *
 * 适用于「一列一个字段」的表格列设置（即每列只对应一个数据字段，无子字段）。
 * 封装了 useTableColumnSettings + TableColumnSettingPopover，
 * 通过 defineExpose 将 columnSettings 暴露给父组件使用。
 *
 * 用法：
 *   <SingleRowTableColumnSetting
 *     ref="columnSettingRef"
 *     :column-defs="defaultColumnDefs"
 *     storage-key="my-feature"
 *   />
 *   <!-- 表格中通过 columnSettingRef.columnSettings.sortedColumnDefsForRender 渲染 -->
 */
import { reactive } from 'vue';
import { useTableColumnSettings } from '@/composables/useTableColumnSettings';
import TableColumnSettingPopover from './TableColumnSettingPopover.vue';
import type { ColumnDef } from '@/types/table-column-setting';

const props = defineProps<{
  /** 默认列定义（参考 ColumnDef[] 格式） */
  columnDefs: ColumnDef[];
  /** localStorage 存储键名前缀，用于隔离不同功能的列设置 */
  storageKey: string;
}>();

const columnSettings = reactive(useTableColumnSettings(props.columnDefs, {
  templatesKey: `${props.storageKey}-column-templates`,
  defaultOverrideKey: `${props.storageKey}-column-defaults`,
}));

defineExpose({ columnSettings });
</script>

<template>
  <div class="single-row-column-setting">
    <TableColumnSettingPopover :api="columnSettings" />
  </div>
</template>

<style scoped>
.single-row-column-setting {
  display: inline-flex;
  align-items: center;
}
</style>
