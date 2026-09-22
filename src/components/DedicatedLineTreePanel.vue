<script setup lang="ts">
/**
 * 专线组树面板：用于专线管理页面的左侧树过滤。
 */
import { computed, ref } from 'vue';
import {
  ElButton, ElDialog, ElForm, ElFormItem, ElIcon, ElInput, ElMessage, ElMessageBox, ElTooltip, ElTree,
} from 'element-plus';
import { CirclePlus, Delete, Edit, Search } from '@element-plus/icons-vue';
import type { LineGroupTreeNode } from '@/types/dedicated-line';

const props = defineProps<{
  groups: LineGroupTreeNode[];
}>();

const emit = defineEmits<{
  (e: 'add-group', name: string): void;
  (e: 'edit-group', id: string, name: string): void;
  (e: 'delete-group', id: string): void;
}>();

const selectedGroupId = defineModel<string | null>('selectedGroupId', { default: null });

const treeRef = ref<InstanceType<typeof ElTree>>();
const filterKeyword = ref('');

const contextMenuVisible = ref(false);
const contextMenuGroup = ref<LineGroupTreeNode | null>(null);
const contextMenuStyle = ref<Record<string, string>>({});

const groupDialogVisible = ref(false);
const groupDialogMode = ref<'add' | 'edit'>('add');
const groupDialogId = ref('');
const groupDialogName = ref('');

const treeData = computed(() => props.groups);

const filterNode = (value: string, data: LineGroupTreeNode): boolean => {
  if (!value) return true;
  return data.label.toLowerCase().includes(value.toLowerCase());
};

function handleKeywordChange(val: string) { treeRef.value?.filter(val); }

function handleNodeClick(data: LineGroupTreeNode) {
  if (data.isGroup) {
    selectedGroupId.value = selectedGroupId.value === data.id ? null : data.id;
  }
}

function handleNodeContextMenu(event: MouseEvent, data: LineGroupTreeNode) {
  if (!data.isGroup) return;
  event.preventDefault();
  contextMenuGroup.value = data;
  contextMenuStyle.value = { left: `${event.clientX}px`, top: `${event.clientY}px` };
  contextMenuVisible.value = true;
}

function closeContextMenu() { contextMenuVisible.value = false; }

function onEditGroup() {
  if (!contextMenuGroup.value) return;
  groupDialogMode.value = 'edit';
  groupDialogId.value = contextMenuGroup.value.id;
  groupDialogName.value = contextMenuGroup.value.label;
  groupDialogVisible.value = true;
  contextMenuVisible.value = false;
}

async function onDeleteGroup() {
  if (!contextMenuGroup.value) return;
  const g = contextMenuGroup.value;
  await ElMessageBox.confirm(`确定删除专线组「${g.label}」？删除后该组下的专线不会被删除。`, '确认删除', {
    confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning',
  });
  emit('delete-group', g.id);
  if (selectedGroupId.value === g.id) selectedGroupId.value = null;
  contextMenuVisible.value = false;
}

function openAddGroupDialog() {
  groupDialogMode.value = 'add'; groupDialogId.value = ''; groupDialogName.value = '';
  groupDialogVisible.value = true;
}

function saveGroup() {
  if (!groupDialogName.value.trim()) { ElMessage.warning('请输入专线组名称'); return; }
  if (groupDialogMode.value === 'add') { emit('add-group', groupDialogName.value.trim()); }
  else { emit('edit-group', groupDialogId.value, groupDialogName.value.trim()); }
  groupDialogVisible.value = false;
}

function formatCount(count: number): string {
  if (count >= 100000) return '10w+';
  if (count >= 10000) return `${Math.floor(count / 10000)}w+`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return String(count);
}

const defaultExpandAll = true;
</script>

<template>
  <div class="line-tree-panel" @click="closeContextMenu">
    <div class="line-tree-panel__header">
      <span class="line-tree-panel__title">专线组</span>
      <ElTooltip content="添加专线组" placement="top">
        <ElButton :icon="CirclePlus" text size="small" @click.stop="openAddGroupDialog" />
      </ElTooltip>
    </div>
    <div class="line-tree-panel__search">
      <ElInput v-model="filterKeyword" placeholder="搜索专线组" :prefix-icon="Search" size="small" clearable @input="handleKeywordChange" />
    </div>
    <div class="line-tree-panel__tree">
      <ElTree
        ref="treeRef" :data="treeData" :filter-node-method="filterNode as any"
        :default-expand-all="defaultExpandAll" :expand-on-click-node="true"
        :highlight-current="true" node-key="id"
        :props="{ children: 'children', label: 'label' }"
        @node-click="handleNodeClick"
      >
        <template #default="{ node, data }">
          <span
            class="line-tree-node"
            :class="{ 'line-tree-node--active': data.isGroup && selectedGroupId === data.id }"
            @contextmenu="(e: MouseEvent) => handleNodeContextMenu(e, data)"
          >
            <span class="line-tree-node__label">{{ node.label }}</span>
            <span v-if="data.isGroup && data.count !== undefined" class="line-tree-node__count">{{ formatCount(data.count) }}</span>
          </span>
        </template>
      </ElTree>
    </div>

    <Teleport to="body">
      <div v-if="contextMenuVisible" class="line-tree-context-menu" :style="contextMenuStyle" @click.stop>
        <div class="line-tree-context-menu__item" @click="onEditGroup"><ElIcon><Edit /></ElIcon>编辑</div>
        <div class="line-tree-context-menu__item line-tree-context-menu__item--danger" @click="onDeleteGroup"><ElIcon><Delete /></ElIcon>删除</div>
      </div>
    </Teleport>

    <ElDialog v-model="groupDialogVisible" :title="groupDialogMode === 'add' ? '添加专线组' : '编辑专线组'" width="400px" :close-on-click-modal="false" append-to-body>
      <ElForm label-width="80px">
        <ElFormItem label="组名称"><ElInput v-model="groupDialogName" placeholder="请输入专线组名称" /></ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="groupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveGroup">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.line-tree-panel { display: flex; flex-direction: column; height: 100%; }
.line-tree-panel__header { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 8px; }
.line-tree-panel__title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }
.line-tree-panel__search { padding: 0 12px 8px; }
.line-tree-panel__tree { flex: 1; overflow-y: auto; padding: 0 4px; }
.line-tree-panel__tree :deep(.el-tree-node__content) { height: 32px; }
.line-tree-node { display: flex; align-items: center; flex: 1; font-size: 13px; cursor: pointer; user-select: none; }
.line-tree-node__label { color: var(--color-text-primary); flex: 1; }
.line-tree-node__count { font-size: 11px; color: var(--el-text-color-secondary); margin-left: 8px; flex-shrink: 0; }
.line-tree-node--active .line-tree-node__label { color: var(--el-color-primary); font-weight: 600; }
.line-tree-context-menu { position: fixed; z-index: 9999; background: var(--el-bg-color); border: 1px solid var(--el-border-color-light); border-radius: 6px; box-shadow: 0 2px 12px rgba(0,0,0,.1); padding: 4px 0; min-width: 120px; }
.line-tree-context-menu__item { display: flex; align-items: center; gap: 8px; padding: 6px 16px; font-size: 13px; cursor: pointer; color: var(--el-text-color-primary); }
.line-tree-context-menu__item:hover { background: var(--el-fill-color-light); }
.line-tree-context-menu__item--danger { color: var(--el-color-danger); }
</style>
