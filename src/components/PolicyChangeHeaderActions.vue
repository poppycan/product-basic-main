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
  { label: '策略开通', path: '/policy-change/open' },
  { label: '下发审批', path: '/policy-change/open-approval' },
  { label: '策略继承', path: '/policy-change/inheritance' },
  { label: '网络路径', path: '/policy-change/network-path' },
  { label: '网络拓扑', path: '/policy-change/network-topology' },
  { label: 'NAT开通', path: '/policy-change/nat-open' },
  { label: '专线管理', path: '/policy-change/dedicated-line' },
  { label: '策略开通明细', path: '/policy-change/open-detail' },
  { label: '策略回收', path: '/policy-change/recycle' },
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

