<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMessageBox,
  ElTooltip,
} from 'element-plus';
import { CirclePlus, Management, RefreshRight } from '@element-plus/icons-vue';
import { useScopedContextMenu } from '@/composables/useScopedContextMenu';

export interface DeviceGroupMeta {
  id: string;
  name: string;
  remark?: string;
  isDefault?: boolean;
  createdAt: number;
}

const props = withDefaults(
  defineProps<{
    groups: DeviceGroupMeta[];
    modelValue: string | null;
    countByGroup: Record<string, number>;
    title?: string;
  }>(),
  {
    title: '设备组',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | null): void;
  (e: 'add-group', payload: { name: string; remark: string }): void;
  (e: 'edit-group', payload: { id: string; name: string; remark: string }): void;
  (e: 'delete-group', groupId: string): void;
  (e: 'add-device', groupId: string): void;
  (e: 'manage-groups'): void;
  (e: 'refresh'): void;
}>();

const keyword = ref('');
const panelRef = ref<HTMLElement | null>(null);
const contextMenuRef = ref<HTMLElement | null>(null);

const sortedGroups = computed(() => {
  const custom = props.groups
    .filter((g) => !g.isDefault)
    .sort((a, b) => b.createdAt - a.createdAt);
  const defaults = props.groups.filter((g) => g.isDefault);
  return [...custom, ...defaults];
});

const displayedGroups = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return sortedGroups.value;
  return sortedGroups.value.filter((g) => g.name.toLowerCase().includes(kw));
});

function onClickGroup(groupId: string) {
  if (props.modelValue === groupId) {
    emit('update:modelValue', null);
    return;
  }
  emit('update:modelValue', groupId);
}

const contextVisible = ref(false);
const contextGroupId = ref<string | null>(null);
const contextGroupDefault = ref(false);
const { menuPosition: contextPos, openAtClientPoint } = useScopedContextMenu({
  rootRef: panelRef,
  getMenuEl: () => contextMenuRef.value,
  isOpen: () => contextVisible.value,
});

function openContextMenu(evt: MouseEvent, g: DeviceGroupMeta) {
  evt.preventDefault();
  evt.stopPropagation();
  contextGroupId.value = g.id;
  contextGroupDefault.value = !!g.isDefault;
  contextVisible.value = true;
  openAtClientPoint(evt.clientX, evt.clientY);
}

function closeContextMenu() {
  contextVisible.value = false;
  contextGroupId.value = null;
  contextGroupDefault.value = false;
}

function handleWindowClick() {
  closeContextMenu();
}

onMounted(() => {
  window.addEventListener('click', handleWindowClick);
});

onUnmounted(() => {
  window.removeEventListener('click', handleWindowClick);
});

const addVisible = ref(false);
const addForm = ref({ name: '', remark: '' });

function openAddGroupDialog() {
  addForm.value = { name: '', remark: '' };
  addVisible.value = true;
}

function submitAddGroup() {
  const name = addForm.value.name.trim();
  if (!name) return;
  emit('add-group', { name, remark: addForm.value.remark.trim() });
  addVisible.value = false;
}

const editVisible = ref(false);
const editForm = ref({ id: '', name: '', remark: '' });

function openEditGroupDialog() {
  if (!contextGroupId.value || contextGroupDefault.value) return;
  const g = props.groups.find((x) => x.id === contextGroupId.value);
  if (!g) return;
  editForm.value = {
    id: g.id,
    name: g.name,
    remark: g.remark ?? '',
  };
  editVisible.value = true;
  closeContextMenu();
}

function submitEditGroup() {
  const name = editForm.value.name.trim();
  if (!name) return;
  emit('edit-group', {
    id: editForm.value.id,
    name,
    remark: editForm.value.remark.trim(),
  });
  editVisible.value = false;
}

function handleDeleteGroup() {
  if (!contextGroupId.value || contextGroupDefault.value) return;
  const groupId = contextGroupId.value;
  closeContextMenu();
  void ElMessageBox.confirm(
    '删除后，该组设备将不再属于任何组，且不可恢复，确定删除吗？',
    '删除设备组',
    {
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
      type: 'warning',
    },
  )
    .then(() => {
      emit('delete-group', groupId);
    })
    .catch(() => {});
}

function handleAddDeviceToGroup() {
  if (!contextGroupId.value) return;
  emit('add-device', contextGroupId.value);
  closeContextMenu();
}
</script>

<template>
  <aside ref="panelRef" class="device-group-panel">
    <div class="device-group-panel__title-row">
      <span class="device-group-panel__title">{{ title }}</span>
      <div class="device-group-panel__icons">
        <ElTooltip content="添加组" placement="top">
          <span class="device-group-panel__icon" @click="openAddGroupDialog">
            <ElIcon><CirclePlus /></ElIcon>
          </span>
        </ElTooltip>
        <ElTooltip content="设备组管理" placement="top">
          <span class="device-group-panel__icon" @click="emit('manage-groups')">
            <ElIcon><Management /></ElIcon>
          </span>
        </ElTooltip>
        <ElTooltip content="刷新设备组" placement="top">
          <span class="device-group-panel__icon" @click="emit('refresh')">
            <ElIcon><RefreshRight /></ElIcon>
          </span>
        </ElTooltip>
      </div>
    </div>

    <ElInput
      v-model="keyword"
      size="small"
      clearable
      class="device-group-panel__search"
      placeholder="输入设备组名称"
    />

    <div class="device-group-panel__list">
      <button
        v-for="g in displayedGroups"
        :key="g.id"
        type="button"
        class="device-group-panel__item"
        :class="{ 'is-active': modelValue === g.id }"
        @click="onClickGroup(g.id)"
        @contextmenu="openContextMenu($event, g)"
      >
        <span class="device-group-panel__item-name">{{ g.name }}</span>
        <span class="device-group-panel__item-count">{{ countByGroup[g.id] ?? 0 }}</span>
      </button>
      <div v-if="displayedGroups.length === 0" class="device-group-panel__empty">暂无设备组</div>
    </div>

    <div
      ref="contextMenuRef"
      v-show="contextVisible"
      class="device-group-panel__context"
      :style="{ left: `${contextPos.x}px`, top: `${contextPos.y}px` }"
      @click.stop
    >
      <div class="device-group-panel__context-item" @click="handleAddDeviceToGroup">添加设备</div>
      <div
        class="device-group-panel__context-item"
        :class="{ 'is-disabled': contextGroupDefault }"
        @click="openEditGroupDialog"
      >
        编辑组
      </div>
      <div
        class="device-group-panel__context-item is-danger"
        :class="{ 'is-disabled': contextGroupDefault }"
        @click="handleDeleteGroup"
      >
        删除组
      </div>
    </div>

    <ElDialog v-model="addVisible" title="添加设备组" width="480px">
      <ElForm label-width="88px" @submit.prevent>
        <ElFormItem label="组名称" required>
          <ElInput v-model="addForm.name" maxlength="32" show-word-limit placeholder="必填，不超过32字" />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="addForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="addVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitAddGroup">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="editVisible" title="编辑设备组" width="480px">
      <ElForm label-width="88px" @submit.prevent>
        <ElFormItem label="组名称" required>
          <ElInput v-model="editForm.name" maxlength="32" show-word-limit placeholder="必填，不超过32字" />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="editForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="editVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitEditGroup">保存</ElButton>
      </template>
    </ElDialog>
  </aside>
</template>

<style scoped>
.device-group-panel {
  width: 100%;
  max-width: 100%;
  height: 100%;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  position: relative;
  min-height: 0;
  box-sizing: border-box;
  background: var(--el-bg-color-overlay);
  overflow: hidden;
}

.device-group-panel__title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.device-group-panel__title {
  font-size: 13px;
  font-weight: 600;
}

.device-group-panel__icons {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.device-group-panel__icon {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--el-text-color-secondary);
}

.device-group-panel__icon:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.device-group-panel__search {
  margin-bottom: 8px;
}

.device-group-panel__list {
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.device-group-panel__item {
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular);
  padding: 6px 8px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.device-group-panel__item:hover {
  background: var(--el-fill-color-light);
}

.device-group-panel__item.is-active {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.device-group-panel__item-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin-right: 8px;
}

.device-group-panel__item-count {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

.device-group-panel__empty {
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  padding: 10px 0;
}

.device-group-panel__context {
  position: absolute;
  min-width: 140px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-bg-color-overlay);
  box-shadow: var(--el-box-shadow-light);
  padding: 4px 0;
  z-index: 9999;
}

.device-group-panel__context-item {
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
}

.device-group-panel__context-item:hover:not(.is-disabled) {
  background: var(--el-fill-color-light);
}

.device-group-panel__context-item.is-danger {
  color: var(--el-color-danger);
}

.device-group-panel__context-item.is-disabled {
  opacity: 0.45;
  pointer-events: none;
}
</style>
