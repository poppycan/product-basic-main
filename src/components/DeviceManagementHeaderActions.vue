<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();

const entries = [
  { label: '设备概览', path: '/device-management/device-overview' },
  { label: '设备列表', path: '/device-management' },
  { label: '设备配置', path: '/device-management/device-config' },
];

const activePath = computed(() => {
  const path = route.path;
  return entries.some((entry) => entry.path === path) ? path : '/device-management';
});

function go(path: string) {
  if (route.path === path) return;
  void router.push(path);
}
</script>

<template>
  <ElButton
    v-for="entry in entries"
    :key="entry.path"
    size="small"
    :type="activePath === entry.path ? 'primary' : ''"
    :plain="activePath !== entry.path"
    @click="go(entry.path)"
  >
    {{ entry.label }}
  </ElButton>
</template>