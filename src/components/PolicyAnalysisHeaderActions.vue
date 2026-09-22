<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

type HeaderActionEntry = {
  label: string;
  path: string;
};

const route = useRoute();
const router = useRouter();

const entries: HeaderActionEntry[] = [
  { label: '安全策略', path: '/policy-analysis/security-policy' },
  { label: '配置概览', path: '/policy-analysis/config-overview' },
  { label: '对象托管', path: '/policy-analysis/object-hosting' },
];
const MAX_VISIBLE = 4;

const activePath = computed(() => {
  const p = route.path;
  return entries.some((e) => e.path === p) ? p : '';
});

const visibleEntries = computed<HeaderActionEntry[]>(() => {
  if (entries.length <= MAX_VISIBLE) return entries;
  const activeIndex = entries.findIndex((entry) => entry.path === activePath.value);
  if (activeIndex < 0 || activeIndex < MAX_VISIBLE) return entries.slice(0, MAX_VISIBLE);
  const activeEntry = entries[activeIndex];
  if (!activeEntry) return entries.slice(0, MAX_VISIBLE);
  return [...entries.slice(0, MAX_VISIBLE - 1), activeEntry];
});

const overflowEntries = computed<HeaderActionEntry[]>(() =>
  entries.filter((entry) => !visibleEntries.value.some((visibleEntry) => visibleEntry.path === entry.path))
);

const isOverflowActive = computed(() => overflowEntries.value.some((entry) => entry.path === activePath.value));

function go(path: string) {
  void router.push(path);
}
</script>

<template>
  <ElButton
    v-for="e in visibleEntries"
    :key="e.path"
    size="small"
    :type="activePath === e.path ? 'primary' : ''"
    :plain="activePath !== e.path"
    @click="go(e.path)"
  >
    {{ e.label }}
  </ElButton>
  <ElDropdown v-if="overflowEntries.length" trigger="click" @command="go">
    <ElButton size="small" :type="isOverflowActive ? 'primary' : ''" :plain="!isOverflowActive">更多</ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem v-for="e in overflowEntries" :key="e.path" :command="e.path">{{ e.label }}</ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

