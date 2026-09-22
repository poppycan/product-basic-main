<script setup lang="ts">
/**
 * 设备树（单选）：封装见 DeviceTreePanel。
 */
import DeviceTreePanel from './DeviceTreePanel.vue';
import type { DeviceGroup } from '@/types/security-policy';

const props = withDefaults(
  defineProps<{
    groups?: DeviceGroup[];
    title?: string;
    visibleTypes?: import('@/types/security-policy').DeviceType[];
    clearable?: boolean;
    ungroupedDevices?: import('@/types/security-policy').FirewallDevice[];
  }>(),
  { title: '设备', clearable: true },
);

const emit = defineEmits<{
  (e: 'add-device'): void;
  (e: 'update:groups', groups: DeviceGroup[]): void;
}>();

const selectedId = defineModel<string | null>('selectedId', { default: null });
</script>

<template>
  <DeviceTreePanel
    v-model:selected-id="selectedId"
    mode="single"
    :groups="props.groups"
    :title="props.title"
    :visible-types="props.visibleTypes"
    :clearable="props.clearable"
    :ungrouped-devices="props.ungroupedDevices"
    @add-device="emit('add-device')"
    @update:groups="emit('update:groups', $event)"
  >
    <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps" />
    </template>
  </DeviceTreePanel>
</template>
