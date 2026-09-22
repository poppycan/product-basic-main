<script setup lang="ts">
/**
 * 新变更 - 开通列表弹窗
 *
 * 支持导入/导出/删除/编辑/单选回显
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
import { Delete, Download, Upload, Edit, Plus } from '@element-plus/icons-vue'
import type { PolicyListItem } from '@/types/new-change-open'

defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'select': [item: PolicyListItem]
}>()

const policyList = ref<PolicyListItem[]>([
  { id: 'pl1', srcIp: '192.168.1.100', dstIp: '10.0.0.50', protocol: 'TCP', dstPort: '8080', editable: true },
  { id: 'pl2', srcIp: '10.0.0.0/24', dstIp: '172.16.0.0/16', protocol: 'UDP', dstPort: '53', editable: true },
  { id: 'pl3', srcIp: '192.168.1.1-192.168.1.254', dstIp: 'any', protocol: 'TCP', dstPort: '80,443', editable: true },
])

const editDialogVisible = ref(false)
const editItem = ref<PolicyListItem | null>(null)
const editForm = ref({ srcIp: '', dstIp: '', protocol: 'TCP', dstPort: '' })

function onSelect(row: PolicyListItem) {
  emit('select', row)
  emit('update:visible', false)
}

function onEdit(row: PolicyListItem) {
  editItem.value = row
  editForm.value = { srcIp: row.srcIp, dstIp: row.dstIp, protocol: row.protocol, dstPort: row.dstPort }
  editDialogVisible.value = true
}

function saveEdit() {
  if (editItem.value) {
    const item = policyList.value.find(i => i.id === editItem.value!.id)
    if (item) {
      item.srcIp = editForm.value.srcIp
      item.dstIp = editForm.value.dstIp
      item.protocol = editForm.value.protocol
      item.dstPort = editForm.value.dstPort
    }
  }
  editDialogVisible.value = false
  ElMessage.success('已更新')
}

function onDelete(row: PolicyListItem) {
  ElMessageBox.confirm(`确定删除该策略？`, '提示', { type: 'warning' })
    .then(() => {
      policyList.value = policyList.value.filter(i => i.id !== row.id)
      ElMessage.success('已删除')
    })
    .catch(() => {})
}

function onExport() {
  const data = policyList.value.map(i => `${i.srcIp}>${i.dstIp}:${i.protocol}${i.dstPort}`).join('\n')
  const blob = new Blob([data], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `策略开通列表-${Date.now()}.txt`
  a.click()
  URL.revokeObjectURL(url)
  ElMessage.success('已导出')
}

function onImport() {
  ElMessage.info('导入功能：选择 Excel 文件导入')
}

function onAdd() {
  const newItem: PolicyListItem = {
    id: `pl-${Date.now()}`,
    srcIp: '',
    dstIp: '',
    protocol: 'TCP',
    dstPort: '',
    editable: true,
  }
  policyList.value.unshift(newItem)
}
</script>

<template>
  <ElDialog
    :model-value="visible"
    title="开通列表"
    width="720px"
    @update:model-value="emit('update:visible', $event)"
  >
    <div class="policy-list-actions">
      <ElButton :icon="Plus" size="small" @click="onAdd">新增</ElButton>
      <ElButton :icon="Upload" size="small" @click="onImport">导入</ElButton>
      <ElButton :icon="Download" size="small" @click="onExport">导出</ElButton>
    </div>

    <ElTable :data="policyList" size="small" class="policy-list-table">
      <ElTableColumn prop="srcIp" label="源IP" min-width="160" />
      <ElTableColumn prop="dstIp" label="目的IP" min-width="160" />
      <ElTableColumn prop="protocol" label="协议" width="80" />
      <ElTableColumn prop="dstPort" label="目的端口" min-width="120" />
      <ElTableColumn label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <ElButton link size="small" type="primary" @click="onSelect(row)">选择</ElButton>
          <ElButton link size="small" :icon="Edit" @click="onEdit(row)">编辑</ElButton>
          <ElButton link size="small" :icon="Delete" type="danger" @click="onDelete(row)">删除</ElButton>
        </template>
      </ElTableColumn>
    </ElTable>

    <!-- 编辑弹窗 -->
    <ElDialog
      v-model="editDialogVisible"
      title="编辑策略"
      width="400px"
      append-to-body
    >
      <div class="edit-form">
        <label>源IP：<input v-model="editForm.srcIp" class="edit-input" /></label>
        <label>目的IP：<input v-model="editForm.dstIp" class="edit-input" /></label>
        <label>协议：<input v-model="editForm.protocol" class="edit-input" /></label>
        <label>目的端口：<input v-model="editForm.dstPort" class="edit-input" /></label>
      </div>
      <template #footer>
        <ElButton size="small" @click="editDialogVisible = false">取消</ElButton>
        <ElButton size="small" type="primary" @click="saveEdit">保存</ElButton>
      </template>
    </ElDialog>
  </ElDialog>
</template>

<style scoped>
.policy-list-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.policy-list-table {
  width: 100%;
}

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.edit-form label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.edit-input {
  flex: 1;
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  font-size: 13px;
}
</style>
