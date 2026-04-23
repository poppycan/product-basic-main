<script setup lang="ts">
/**
 * 设备树面板：单选/复选共用；右键菜单、默认组规则、添加设备/组、属性等均在组件内完成。
 */
import { computed, ref, watch } from 'vue';
import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElSelect,
  ElTooltip,
  ElTree,
} from 'element-plus';
import { CirclePlus } from '@element-plus/icons-vue';
import { mockDeviceTree } from '@/api/mock/security-policy';
import SelectDialogPicker from '@/components/选择弹窗.vue';
import { useScopedContextMenu } from '@/composables/useScopedContextMenu';
import type { DeviceGroup, FirewallDevice } from '@/types/security-policy';
import {
  addDeviceToGroup,
  addGroup as addGroupOp,
  cloneGroups,
  DEFAULT_GROUP_ID,
  deleteGroupAndMergeToDefault,
  removeDevice,
  updateGroup,
} from '@/utils/device-tree-ops';

type TreeNode = {
  id: string;
  label: string;
  isGroup: boolean;
  isDefault?: boolean;
  groupId?: string;
  groupLabel?: string;
  device?: FirewallDevice;
  children?: TreeNode[];
};

const props = withDefaults(
  defineProps<{
    groups?: DeviceGroup[];
    title?: string;
    mode: 'single' | 'multiple';
  }>(),
  { title: '设备' },
);

const emit = defineEmits<{
  (e: 'add-device'): void;
  (e: 'update:groups', groups: DeviceGroup[]): void;
}>();

const selectedId = defineModel<string | null>('selectedId', { default: null });
const selectedIds = defineModel<string[]>('selectedIds', { default: () => [] });

const treeGroups = ref<DeviceGroup[]>(cloneGroups(props.groups ?? mockDeviceTree));

watch(
  () => props.groups,
  (g) => {
    if (g !== undefined) treeGroups.value = cloneGroups(g);
  },
  { deep: true },
);

function emitGroups() {
  emit('update:groups', cloneGroups(treeGroups.value));
}

const deviceKeyword = ref('');
const deviceCount = computed(() =>
  treeGroups.value.reduce((sum, g) => sum + (g.children?.length ?? 0), 0),
);

const baseTreeData = computed<TreeNode[]>(() =>
  treeGroups.value.map((g: DeviceGroup) => ({
    id: g.id,
    label: g.name,
    isGroup: true,
    isDefault: g.isDefault === true,
    children: g.children.map((d: FirewallDevice) => ({
      id: d.id,
      label: d.name,
      isGroup: false,
      groupId: g.id,
      groupLabel: g.name,
      device: d,
    })),
  })),
);

const treeData = computed(() => {
  const kw = deviceKeyword.value.trim().toLowerCase();
  if (!kw) return baseTreeData.value;
  return baseTreeData.value
    .map((g) => {
      const children = (g.children ?? []).filter((c) => {
        const name = c.device?.name?.toLowerCase?.() ?? '';
        const ip = c.device?.ip?.toLowerCase?.() ?? '';
        return name.includes(kw) || ip.includes(kw);
      });
      return { ...g, children };
    })
    .filter((g) => (g.children?.length ?? 0) > 0);
});

const defaultProps = { children: 'children', label: 'label' };
const treeRef = ref<{ setCurrentKey: (k?: string) => void } | null>(null);

const getNodeIcon = (data: { isGroup?: boolean; device?: FirewallDevice }) => {
  if (data.isGroup) return null;
  return data.device?.enabled ? '🟢' : '🔴';
};

function clearHighlight() {
  treeRef.value?.setCurrentKey(undefined);
}

watch(
  selectedId,
  (id) => {
    if (props.mode !== 'single') return;
    if (id) treeRef.value?.setCurrentKey(id);
    else clearHighlight();
  },
  { flush: 'post' },
);

function onNodeClick(data: TreeNode) {
  if (props.mode !== 'single') return;
  if (data.isGroup) return;
  const id = data.id ? String(data.id) : null;
  if (!id) return;
  if (selectedId.value === id) {
    selectedId.value = null;
    clearHighlight();
    return;
  }
  selectedId.value = id;
  treeRef.value?.setCurrentKey(id);
}

const handleTreeCheck = (_data: unknown, checkedInfo: { checkedNodes?: unknown[] }) => {
  if (props.mode !== 'multiple') return;
  const nodes = checkedInfo?.checkedNodes ?? [];
  const ids = new Set<string>();
  for (const n of nodes as TreeNode[]) {
    if (n?.isGroup) {
      for (const c of n?.children ?? []) {
        const cNode = c as TreeNode;
        if (cNode?.id && !cNode?.isGroup) ids.add(String(cNode.id));
      }
    } else if (n?.id) {
      ids.add(String(n.id));
    }
  }
  selectedIds.value = Array.from(ids);
};

const contextMenuVisible = ref(false);
const contextMenuKind = ref<'device' | 'group' | null>(null);
const contextMenuDevice = ref<FirewallDevice | null>(null);
const contextMenuGroupId = ref<string | null>(null);
const contextMenuGroupDefault = ref(false);
const panelRootRef = ref<HTMLElement | null>(null);
const deviceMenuRef = ref<HTMLElement | null>(null);
const groupMenuRef = ref<HTMLElement | null>(null);
const { menuPosition: contextMenuPosition, openAtClientPoint } = useScopedContextMenu({
  rootRef: panelRootRef,
  getMenuEl: () => (contextMenuKind.value === 'device' ? deviceMenuRef.value : groupMenuRef.value),
  isOpen: () => contextMenuVisible.value && !!contextMenuKind.value,
});

function onTreeContextMenu(evt: Event, data: TreeNode) {
  evt.preventDefault();
  const e = evt as MouseEvent;
  if (data.isGroup) {
    contextMenuKind.value = 'group';
    contextMenuDevice.value = null;
    contextMenuGroupId.value = data.id;
    contextMenuGroupDefault.value = data.isDefault === true;
  } else {
    contextMenuKind.value = 'device';
    contextMenuDevice.value = data.device ?? null;
    contextMenuGroupId.value = data.groupId ?? null;
    contextMenuGroupDefault.value = false;
  }

  // 先显示菜单，再基于真实渲染尺寸进行边界约束定位。
  contextMenuVisible.value = true;
  openAtClientPoint(e.clientX, e.clientY);
}

function closeContextMenu() {
  contextMenuVisible.value = false;
  contextMenuKind.value = null;
  contextMenuDevice.value = null;
  contextMenuGroupId.value = null;
  contextMenuGroupDefault.value = false;
}

function webLoginUrl(device: FirewallDevice | null): string {
  if (!device) return 'about:blank';
  const ip = device.ip?.trim();
  if (ip) return `https://${ip}/`;
  return 'about:blank';
}

function handleWebLogin() {
  const d = contextMenuDevice.value;
  const url = webLoginUrl(d);
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    /* ignore */
  }
  ElMessage.info('已尝试打开 Web 管理（占位 URL，可对接设备真实管理地址）');
  closeContextMenu();
}

const handleDeviceManage = () => {
  ElMessage.info('设备管理（URL / 路由占位）');
  closeContextMenu();
};
const handleDeviceDetail = () => {
  ElMessage.info('设备详情弹窗（占位）');
  closeContextMenu();
};
const handleConfigUpdate = () => {
  ElMessage.info('配置更新弹窗（占位）');
  closeContextMenu();
};
const handleConfigDownload = () => {
  ElMessage.success('配置下载（占位）');
  closeContextMenu();
};

const devicePropsVisible = ref(false);
const devicePropsDevice = ref<FirewallDevice | null>(null);
const devicePropsGroupLabel = ref('-');

function openDeviceProps(device: FirewallDevice, groupLabel?: string) {
  devicePropsDevice.value = device;
  devicePropsGroupLabel.value = groupLabel ?? '-';
  devicePropsVisible.value = true;
  closeContextMenu();
}

function openDevicePropsFromMenu() {
  const d = contextMenuDevice.value;
  if (!d) return;
  const gl = treeGroups.value.find((g) => g.id === contextMenuGroupId.value)?.name;
  openDeviceProps(d, gl);
}

function afterRemoveDevice(deviceId: string) {
  if (props.mode === 'single' && selectedId.value === deviceId) {
    selectedId.value = null;
    clearHighlight();
  }
  if (props.mode === 'multiple') {
    selectedIds.value = selectedIds.value.filter((id) => id !== deviceId);
  }
}

const handleDeviceDelete = () => {
  const d = contextMenuDevice.value;
  if (!d) {
    closeContextMenu();
    return;
  }
  closeContextMenu();
  ElMessageBox.confirm(
    '删除后，该设备在平台中心的信息将全部清除，历史记录不予保留，且不可恢复。确定删除吗？',
    '删除设备',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    },
  )
    .then(() => {
      treeGroups.value = removeDevice(treeGroups.value, d.id);
      emitGroups();
      afterRemoveDevice(d.id);
      ElMessage.success('已删除（本地占位，可对接接口）');
    })
    .catch(() => {});
};

const addDeviceDialogVisible = ref(false);
const addDeviceForm = ref({
  deviceType: 'firewall',
  name: '',
  targetGroupId: DEFAULT_GROUP_ID,
  backupDeviceId: '' as string,
});
const usedAsBackupIds = computed(() => {
  const set = new Set<string>();
  for (const g of treeGroups.value) {
    for (const d of g.children ?? []) {
      if (d.backupDeviceId) set.add(d.backupDeviceId);
    }
  }
  return set;
});
const backupDeviceCandidates = computed(() => {
  const used = usedAsBackupIds.value;
  const out: FirewallDevice[] = [];
  for (const g of treeGroups.value) {
    for (const d of g.children ?? []) {
      // 已被选为备用的设备不可选
      if (used.has(d.id)) continue;
      // 已经配置了备用设备的主设备，不可再作为别人的备用
      if (d.backupDeviceId) continue;
      out.push(d);
    }
  }
  return out;
});
function clearBackupDevice() {
  addDeviceForm.value.backupDeviceId = '';
}

const addGroupDialogVisible = ref(false);
const addGroupForm = ref({ name: '', remark: '' });

const editGroupDialogVisible = ref(false);
const editGroupForm = ref({ id: '', name: '', remark: '' });

function openAddDeviceDialog(groupId?: string) {
  addDeviceForm.value = {
    deviceType: 'firewall',
    name: '',
    targetGroupId: groupId ?? DEFAULT_GROUP_ID,
    backupDeviceId: '',
  };
  addDeviceDialogVisible.value = true;
  closeContextMenu();
}

function submitAddDevice() {
  const name = addDeviceForm.value.name.trim();
  if (!name) {
    ElMessage.warning('请输入设备名称');
    return;
  }
  const gid = addDeviceForm.value.targetGroupId;
  const exists = treeGroups.value.some((g) => g.id === gid);
  if (!exists) {
    ElMessage.error('目标组不存在');
    return;
  }
  const device: FirewallDevice = {
    id: `fw-${Date.now()}`,
    name,
    ip: '',
    enabled: true,
    policyTotal: 0,
    problemCount: 0,
    model: addDeviceForm.value.deviceType === 'firewall' ? '防火墙（占位）' : '其他（占位）',
    backupDeviceId: addDeviceForm.value.backupDeviceId || undefined,
  };
  treeGroups.value = addDeviceToGroup(treeGroups.value, gid, device);
  emitGroups();
  addDeviceDialogVisible.value = false;
  ElMessage.success('已添加设备（本地占位）');
  emit('add-device');
}

function openAddGroupDialog() {
  addGroupForm.value = { name: '', remark: '' };
  addGroupDialogVisible.value = true;
  closeContextMenu();
}

function submitAddGroup() {
  const name = addGroupForm.value.name.trim();
  if (!name) {
    ElMessage.warning('请输入组名称');
    return;
  }
  if (name.length > 32) {
    ElMessage.warning('组名称不超过 32 字');
    return;
  }
  treeGroups.value = addGroupOp(treeGroups.value, name, addGroupForm.value.remark?.trim());
  emitGroups();
  addGroupDialogVisible.value = false;
  ElMessage.success('已添加组（本地占位）');
}

function openEditGroupDialog() {
  if (contextMenuGroupDefault.value) return;
  const gid = contextMenuGroupId.value;
  if (!gid) {
    closeContextMenu();
    return;
  }
  const g = treeGroups.value.find((x) => x.id === gid);
  if (!g) {
    closeContextMenu();
    return;
  }
  editGroupForm.value = { id: gid, name: g.name, remark: g.remark ?? '' };
  editGroupDialogVisible.value = true;
  closeContextMenu();
}

function submitEditGroup() {
  const name = editGroupForm.value.name.trim();
  if (!name) {
    ElMessage.warning('请输入组名称');
    return;
  }
  if (name.length > 32) {
    ElMessage.warning('组名称不超过 32 字');
    return;
  }
  treeGroups.value = updateGroup(
    treeGroups.value,
    editGroupForm.value.id,
    name,
    editGroupForm.value.remark?.trim(),
  );
  emitGroups();
  editGroupDialogVisible.value = false;
  ElMessage.success('已保存（本地占位）');
}

function handleDeleteGroup() {
  const gid = contextMenuGroupId.value;
  if (!gid || contextMenuGroupDefault.value) {
    closeContextMenu();
    return;
  }
  const g = treeGroups.value.find((x) => x.id === gid);
  const n = g?.children?.length ?? 0;
  closeContextMenu();
  ElMessageBox.confirm(
    `删除后，该组内 ${n} 台设备将移入「默认组」，且不可恢复。确定删除吗？`,
    '删除设备组',
    {
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
      type: 'warning',
    },
  )
    .then(() => {
      treeGroups.value = deleteGroupAndMergeToDefault(treeGroups.value, gid);
      emitGroups();
      if (props.mode === 'single' && selectedId.value) {
        const still = treeGroups.value.some((gr) =>
          gr.children.some((d) => d.id === selectedId.value),
        );
        if (!still) {
          selectedId.value = null;
          clearHighlight();
        }
      }
      if (props.mode === 'multiple') {
        const idSet = new Set(
          treeGroups.value.flatMap((gr) => gr.children.map((d) => d.id)),
        );
        selectedIds.value = selectedIds.value.filter((id) => idSet.has(id));
      }
      ElMessage.success('已删除组，设备已归入默认组（本地占位）');
    })
    .catch(() => {});
}

function onToolbarAddDevice() {
  emit('add-device');
  openAddDeviceDialog(DEFAULT_GROUP_ID);
}

const addDeviceGroupLabel = computed(() => {
  const g = treeGroups.value.find((x) => x.id === addDeviceForm.value.targetGroupId);
  return g?.name ?? '默认组';
});
</script>

<template>
  <div
    ref="panelRootRef"
    class="security-policy-device-tree"
    :class="{ 'security-policy-device-tree--single': mode === 'single' }"
  >
    <div class="left-panel">
      <div class="panel-title-row">
        <span class="panel-title">{{ title }}（{{ deviceCount }}）</span>
        <ElTooltip content="添加设备（未指定组时归入默认组）">
          <span class="device-add-icon" @click="onToolbarAddDevice">
            <ElIcon :size="20"><CirclePlus /></ElIcon>
          </span>
        </ElTooltip>
      </div>
      <ElInput
        v-model="deviceKeyword"
        size="small"
        class="device-search"
        placeholder="输入关键字"
        clearable
        @keydown.enter.prevent
      />
      <div class="tree-wrap">
        <ElTree
          v-if="mode === 'single'"
          ref="treeRef"
          :data="treeData"
          :props="defaultProps"
          node-key="id"
          highlight-current
          :default-expand-all="true"
          @node-click="onNodeClick"
          @node-contextmenu="onTreeContextMenu"
        >
          <template #default="{ node, data }">
            <span class="tree-node">
              <span v-if="!data.isGroup" class="node-icon">{{ getNodeIcon(data) }}</span>
              <span class="node-label">{{ node.label }}</span>
              <span
                v-if="!data.isGroup && data.device?.id && usedAsBackupIds.has(data.device.id)"
                class="node-badge node-badge--backup"
                title="备用设备"
              >
                备用
              </span>
            </span>
          </template>
        </ElTree>
        <ElTree
          v-else
          :data="treeData"
          :props="defaultProps"
          show-checkbox
          node-key="id"
          :default-expand-all="true"
          @check="handleTreeCheck"
          @node-contextmenu="onTreeContextMenu"
        >
          <template #default="{ node, data }">
            <span class="tree-node">
              <span v-if="!data.isGroup" class="node-icon">{{ getNodeIcon(data) }}</span>
              <span class="node-label">{{ node.label }}</span>
              <span
                v-if="!data.isGroup && data.device?.id && usedAsBackupIds.has(data.device.id)"
                class="node-badge node-badge--backup"
                title="备用设备"
              >
                备用
              </span>
            </span>
          </template>
        </ElTree>
      </div>
    </div>

    <div
      v-show="contextMenuVisible && contextMenuKind === 'device'"
      ref="deviceMenuRef"
      class="context-menu"
      :style="{ left: contextMenuPosition.x + 'px', top: contextMenuPosition.y + 'px' }"
      @click.stop
    >
      <div class="context-item" @click="handleDeviceManage">设备管理</div>
      <div class="context-item" @click="handleDeviceDetail">设备详情</div>
      <div class="context-item" @click="handleConfigUpdate">配置更新</div>
      <div class="context-item" @click="handleConfigDownload">配置下载</div>
      <div class="context-item" @click="handleWebLogin">Web 登录</div>
      <div v-if="contextMenuDevice" class="context-item" @click="openDevicePropsFromMenu">属性</div>
      <div class="context-item danger" @click="handleDeviceDelete">删除设备</div>
    </div>

    <div
      v-show="contextMenuVisible && contextMenuKind === 'group'"
      ref="groupMenuRef"
      class="context-menu"
      :style="{ left: contextMenuPosition.x + 'px', top: contextMenuPosition.y + 'px' }"
      @click.stop
    >
      <div class="context-item" @click="openAddDeviceDialog(contextMenuGroupId ?? undefined)">
        添加设备
      </div>
      <div class="context-item" @click="openAddGroupDialog">添加组</div>
      <div
        class="context-item"
        :class="{ disabled: contextMenuGroupDefault }"
        @click="openEditGroupDialog"
      >
        编辑组
      </div>
      <div
        class="context-item danger"
        :class="{ disabled: contextMenuGroupDefault }"
        @click="handleDeleteGroup"
      >
        删除组
      </div>
    </div>

    <div v-show="contextMenuVisible" class="context-menu-mask" @click="closeContextMenu" />

    <ElDialog v-model="devicePropsVisible" title="属性" width="640px">
      <div class="device-props">
        <div class="device-props__row">
          <span class="k">名称</span><span class="v">{{ devicePropsDevice?.name || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">IP</span><span class="v">{{ devicePropsDevice?.ip || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">型号</span><span class="v">{{ devicePropsDevice?.model || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">状态</span
          ><span class="v">{{ devicePropsDevice?.enabled ? '启用' : '停用' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">获取方式</span
          ><span class="v">{{ devicePropsDevice?.fetchMode || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">采集周期</span
          ><span class="v">{{ devicePropsDevice?.collectCycle || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">位置</span><span class="v">{{ devicePropsDevice?.location || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">设备组</span><span class="v">{{ devicePropsGroupLabel }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">DNAT匹配方式</span
          ><span class="v">{{ devicePropsDevice?.dnatMatchMode || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">web管理访问</span
          ><span class="v">{{ devicePropsDevice?.webManage || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">合规分析</span
          ><span class="v">{{ devicePropsDevice?.complianceEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">配置备份</span
          ><span class="v">{{ devicePropsDevice?.backupEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">策略分析</span
          ><span class="v">{{ devicePropsDevice?.policyAnalysisEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">设备性能分析</span
          ><span class="v">{{ devicePropsDevice?.performanceEnabled ? '启用' : '停用' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">硬件版本</span
          ><span class="v">{{ devicePropsDevice?.hardwareVersion || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">备注</span><span class="v">{{ devicePropsDevice?.remark || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">最近更新时间</span
          ><span class="v">{{ devicePropsDevice?.updatedAt || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">创建时间</span
          ><span class="v">{{ devicePropsDevice?.createdAt || '-' }}</span>
        </div>
        <div class="device-props__row">
          <span class="k">创建人</span
          ><span class="v">{{ devicePropsDevice?.createdBy || '-' }}</span>
        </div>
      </div>
    </ElDialog>

    <ElDialog v-model="addDeviceDialogVisible" title="添加设备" width="480px">
      <ElForm label-width="100px" @submit.prevent>
        <ElFormItem label="设备类型" required>
          <ElSelect v-model="addDeviceForm.deviceType" placeholder="请选择" style="width: 100%">
            <ElOption label="防火墙" value="firewall" />
            <ElOption label="其他" value="other" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="设备名称" required>
          <ElInput v-model="addDeviceForm.name" placeholder="请输入设备名称" maxlength="64" show-word-limit />
        </ElFormItem>
        <ElFormItem label="当前组">
          <ElInput :model-value="addDeviceGroupLabel" readonly />
        </ElFormItem>
        <ElFormItem label="备用设备">
          <SelectDialogPicker
            v-model="addDeviceForm.backupDeviceId"
            title="选择备用设备"
            placeholder="点击选择备用设备"
            :items="backupDeviceCandidates"
            row-key="id"
            name-key="name"
            :disabled-row-keys="[]"
            clearable
            @clear="clearBackupDevice"
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="addDeviceDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitAddDevice">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 备用设备选择弹窗改由 SelectDialogPicker 内部承载 -->

    <ElDialog v-model="addGroupDialogVisible" title="添加设备组" width="480px">
      <ElForm label-width="88px" @submit.prevent>
        <ElFormItem label="组名称" required>
          <ElInput
            v-model="addGroupForm.name"
            placeholder="必填，不超过 32 字"
            maxlength="32"
            show-word-limit
          />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="addGroupForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="addGroupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitAddGroup">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="editGroupDialogVisible" title="编辑设备组" width="480px">
      <ElForm label-width="88px" @submit.prevent>
        <ElFormItem label="组名称" required>
          <ElInput
            v-model="editGroupForm.name"
            placeholder="必填，不超过 32 字"
            maxlength="32"
            show-word-limit
          />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="editGroupForm.remark" type="textarea" :rows="3" placeholder="可选" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="editGroupDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitEditGroup">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.security-policy-device-tree {
  width: 260px;
  flex-shrink: 0;
  position: relative;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-self: stretch;
  height: 100%;
}
.left-panel {
  flex: 1;
  min-height: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.panel-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  flex-shrink: 0;
}
.panel-title {
  font-weight: 500;
  font-size: 13px;
  flex-shrink: 0;
}
.device-add-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--el-color-primary) 0%, var(--el-color-primary-light-3) 100%);
  color: #fff;
  cursor: pointer;
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}
.device-add-icon:hover {
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(var(--el-color-primary-rgb), 0.4);
}
.device-search {
  margin-bottom: 8px;
  flex-shrink: 0;
}
.tree-wrap {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 4px;
}
.tree-node {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}
.node-icon {
  font-size: 10px;
}
.node-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.node-badge {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}
.node-badge--backup {
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning);
  border: 1px solid var(--el-color-warning-light-5);
}
.device-props__row {
  display: flex;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}
.device-props__row .k {
  width: 120px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}
.device-props__row .v {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}
.context-menu {
  position: absolute;
  z-index: 9999;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  box-shadow: var(--el-box-shadow-light);
  padding: 4px 0;
  min-width: 140px;
}
.context-item {
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
}
.context-item:hover:not(.disabled) {
  background: var(--el-fill-color);
}
.context-item.disabled {
  cursor: not-allowed;
  opacity: 0.45;
  pointer-events: none;
}
.context-item.danger {
  color: var(--el-color-danger);
}
.context-menu-mask {
  position: fixed;
  inset: 0;
  z-index: 9998;
}
</style>
