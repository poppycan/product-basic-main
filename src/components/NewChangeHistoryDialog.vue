<script setup lang="ts">
/**
 * 新变更 - 检索历史弹窗
 *
 * 展示近期检索历史（来源于开通管理记录），支持选择回填和删除。
 */
import { ref } from 'vue'
import {
  ElDialog,
  ElTable,
  ElTableColumn,
  ElButton,
  ElMessage,
  ElMessageBox,
} from 'element-plus'
import { Delete } from '@element-plus/icons-vue'
import type { SearchHistoryItem } from '@/types/new-change-open'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'select': [item: SearchHistoryItem]
}>()

const STORAGE_KEY = 'newChangeOpen.searchHistory'

function loadHistory(): SearchHistoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveHistory(items: SearchHistoryItem[]) {
  // 上限 100 条
  const trimmed = items.slice(0, 100)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
}

const historyList = ref<SearchHistoryItem[]>(loadHistory())

function onSelect(row: SearchHistoryItem) {
  emit('select', row)
  emit('update:visible', false)
}

function onDelete(row: SearchHistoryItem) {
  ElMessageBox.confirm('确定删除该历史记录？', '提示', { type: 'warning' })
    .then(() => {
      historyList.value = historyList.value.filter(i => i.id !== row.id)
      saveHistory(historyList.value)
      ElMessage.success('已删除')
    })
    .catch(() => {})
}

/** 新增历史记录（外部调用） */
function addHistoryItem(item: SearchHistoryItem) {
  historyList.value.unshift(item)
  saveHistory(historyList.value)
}

defineExpose({ addHistoryItem, historyList })
</script>

<template>
  <ElDialog
    :model-value="visible"
    title="检索历史"
    width="600px"
    @update:model-value="emit('update:visible', $event)"
  >
    <ElTable :data="historyList" size="small" class="history-table" v-if="historyList.length > 0">
      <ElTableColumn prop="searchText" label="检索内容" min-width="280">
        <template #default="{ row }">
          <code class="history-search-text">{{ row.searchText }}</code>
        </template>
      </ElTableColumn>
      <ElTableColumn prop="searchedAt" label="检索时间" width="180" />
      <ElTableColumn label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <ElButton link size="small" type="primary" @click="onSelect(row)">选择</ElButton>
          <ElButton link size="small" :icon="Delete" type="danger" @click="onDelete(row)">删除</ElButton>
        </template>
      </ElTableColumn>
    </ElTable>

    <div v-else class="history-empty">
      <p>暂无检索历史</p>
    </div>
  </ElDialog>
</template>

<style scoped>
.history-table {
  width: 100%;
}

.history-search-text {
  font-family: monospace;
  font-size: 12px;
  color: var(--el-color-primary);
  background: var(--color-background-soft);
  padding: 2px 6px;
  border-radius: 3px;
}

.history-empty {
  text-align: center;
  padding: 32px 0;
  color: var(--color-text-soft);
  font-size: 13px;
}
</style>
