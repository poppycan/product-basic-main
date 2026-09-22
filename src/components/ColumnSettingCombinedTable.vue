<script setup lang="ts">
/**
 * 列设置组合表 - 适用于「组合表」场景
 *
 * 组合表定义：存在至少一个多字段列（fields.length > 1）的表格，
 * 即列内包含多个子字段。
 *
 * 使用方式：父组件通过 useTableColumnSettings 创建 columnApi，
 * 传入本组件作为列设置弹层的触发入口。
 */
import TableColumnSettingPopover from './TableColumnSettingPopover.vue';
import type { TableColumnSettingsApi } from '@/composables/useTableColumnSettings';

defineProps<{
  /** 列设置 API，由父组件通过 reactive(useTableColumnSettings(...)) 创建 */
  api: TableColumnSettingsApi;
}>();
</script>

<template>
  <TableColumnSettingPopover :api="api" />
</template>
