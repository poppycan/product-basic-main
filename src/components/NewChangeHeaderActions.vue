<script setup lang="ts">
/**
 * 新变更 - 页头功能入口组件
 *
 * 展示新变更域的快速导航入口按钮，默认选中"开通分析"
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElButton, ElDropdown, ElDropdownMenu, ElDropdownItem } from 'element-plus'

type HeaderActionEntry = {
  label: string
  path: string
}

const route = useRoute()
const router = useRouter()

const entries: HeaderActionEntry[] = [
  { label: '开通分析', path: '/new-change/open' },
  { label: '开通记录', path: '/new-change/open-records' },
  { label: '变更历史', path: '/new-change/change-history' },
  { label: '工单审批', path: '/new-change/open-approval' },
  { label: 'NAT下发', path: '/new-change/nat-open' },
]

const MAX_VISIBLE = 5

const activePath = computed(() => {
  const p = route.path
  return entries.some((e) => e.path === p) ? p : ''
})

const visibleEntries = computed<HeaderActionEntry[]>(() => {
  if (entries.length <= MAX_VISIBLE) return entries
  const activeIndex = entries.findIndex((entry) => entry.path === activePath.value)
  if (activeIndex < 0 || activeIndex < MAX_VISIBLE) return entries.slice(0, MAX_VISIBLE)
  const activeEntry = entries[activeIndex]
  if (!activeEntry) return entries.slice(0, MAX_VISIBLE)
  return [...entries.slice(0, MAX_VISIBLE - 1), activeEntry]
})

const overflowEntries = computed<HeaderActionEntry[]>(() =>
  entries.filter((entry) => !visibleEntries.value.some((visibleEntry) => visibleEntry.path === entry.path))
)

const isOverflowActive = computed(() => overflowEntries.value.some((entry) => entry.path === activePath.value))

function go(path: string) {
  void router.push(path)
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
