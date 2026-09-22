<script setup lang="ts">
/**
 * 设备树（复选）：封装见 DeviceTreePanel；勾选为批量过滤，右键仍只作用于当前节点。
 */
import DeviceTreePanel from './DeviceTreePanel.vue';
import type { DeviceGroup } from '@/types/security-policy';

const props = withDefaults(
  defineProps<{
    groups?: DeviceGroup[];
    title?: string;
    visibleTypes?: import('@/types/security-policy').DeviceType[];
    ungroupedDevices?: import('@/types/security-policy').FirewallDevice[];
  }>(),
  { title: '设备' },
);

const emit = defineEmits<{
  (e: 'add-device'): void;
  (e: 'update:groups', groups: DeviceGroup[]): void;
}>();

const selectedIds = defineModel<string[]>('selectedIds', { default: () => [] });
</script>

<template>
  <DeviceTreePanel
    mode="multiple"
    v-model:selected-ids="selectedIds"
    :groups="props.groups"
    :title="props.title"
    :visible-types="props.visibleTypes"
    :ungrouped-devices="props.ungroupedDevices"
    @add-device="emit('add-device')"
    @update:groups="emit('update:groups', $event)"
  >
    <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps" />
    </template>
  </DeviceTreePanel>
</template>
