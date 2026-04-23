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
  }>(),
  { title: '设备' },
);

const emit = defineEmits<{
  (e: 'add-device'): void;
  (e: 'update:groups', groups: DeviceGroup[]): void;
}>();

const selectedId = defineModel<string | null>('selectedId', { default: null });
</script>

<template>
  <DeviceTreePanel
    mode="single"
    v-model:selected-id="selectedId"
    :groups="props.groups"
    :title="props.title"
    @add-device="emit('add-device')"
    @update:groups="emit('update:groups', $event)"
  />
</template>
