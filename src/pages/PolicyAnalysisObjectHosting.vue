<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download, Plus, RefreshRight } from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';

type SyncStatus = 'unsynced' | 'syncing' | 'synced' | 'error';
type AddressType = 'host' | 'cidr' | 'range';
type GroupSource = 'manual' | 'device';

interface DeviceOption {
  id: string;
  name: string;
  ip: string;
}

interface AddressItem {
  id: string;
  type: AddressType;
  value: string;
  comment: string;
  updatedAt: string;
}

interface ObjectGroupItem {
  id: string;
  name: string;
  source: GroupSource;
  deviceId: string;
  deviceName: string;
  status: SyncStatus;
  version: number;
  relatedPolicyCount: number;
  syncFailCount: number;
  syncMessage: string;
  lastSyncAt: string;
  addresses: AddressItem[];
}

interface PullCandidate {
  id: string;
  name: string;
  addressCount: number;
  isHosted: boolean;
}

const deviceOptions: DeviceOption[] = [
  { id: 'fw-01', name: '北京边界防火墙-01', ip: '10.12.1.10' },
  { id: 'fw-02', name: '上海核心防火墙-02', ip: '10.21.2.18' },
  { id: 'fw-03', name: '广州互联网防火墙-03', ip: '10.31.3.22' },
];

const groupList = ref<ObjectGroupItem[]>([
  {
    id: 'og-1001',
    name: '办公网对象组',
    source: 'manual',
    deviceId: 'fw-01',
    deviceName: '北京边界防火墙-01',
    status: 'synced',
    version: 3,
    relatedPolicyCount: 12,
    syncFailCount: 0,
    syncMessage: '最近一次同步成功',
    lastSyncAt: '2026-04-28 11:32:11',
    addresses: [
      { id: 'a-1', type: 'cidr', value: '172.16.20.0/24', comment: '办公VLAN20', updatedAt: '2026-04-28 11:20:00' },
      { id: 'a-2', type: 'host', value: '172.16.20.35', comment: 'OA服务器', updatedAt: '2026-04-28 11:20:00' },
    ],
  },
  {
    id: 'og-1002',
    name: '堡垒机来源对象组',
    source: 'device',
    deviceId: 'fw-02',
    deviceName: '上海核心防火墙-02',
    status: 'error',
    version: 5,
    relatedPolicyCount: 9,
    syncFailCount: 2,
    syncMessage: '2条策略回写失败，可重试失败项',
    lastSyncAt: '2026-04-28 10:51:40',
    addresses: [
      { id: 'a-3', type: 'host', value: '192.168.90.10', comment: '堡垒机主', updatedAt: '2026-04-28 10:49:00' },
      { id: 'a-4', type: 'range', value: '192.168.90.20-192.168.90.40', comment: '临时维护区', updatedAt: '2026-04-28 10:49:00' },
    ],
  },
]);

const keyword = ref('');
const statusFilter = ref<'all' | SyncStatus>('all');
const selectedGroupId = ref(groupList.value[0]?.id ?? '');

const statusMeta: Record<SyncStatus, { label: string; type: 'success' | 'warning' | 'info' | 'danger' }> = {
  unsynced: { label: '未同步', type: 'warning' },
  syncing: { label: '同步中', type: 'info' },
  synced: { label: '已同步', type: 'success' },
  error: { label: '同步异常', type: 'danger' },
};

const sourceMeta: Record<GroupSource, string> = {
  manual: '平台新建',
  device: '设备拉取',
};

const filteredGroups = computed(() =>
  groupList.value.filter((item) => {
    const keywordHit =
      !keyword.value.trim() ||
      item.name.includes(keyword.value.trim()) ||
      item.deviceName.includes(keyword.value.trim());
    const statusHit = statusFilter.value === 'all' || item.status === statusFilter.value;
    return keywordHit && statusHit;
  })
);

const selectedGroup = computed(() =>
  groupList.value.find((item) => item.id === selectedGroupId.value) ?? null
);

watch(
  filteredGroups,
  (items) => {
    if (!items.length) {
      selectedGroupId.value = '';
      return;
    }
    if (!items.some((item) => item.id === selectedGroupId.value)) {
      selectedGroupId.value = items[0]?.id ?? '';
    }
  },
  { immediate: true }
);

const createDialogVisible = ref(false);
const createForm = reactive({
  name: '',
  deviceId: '',
  comment: '',
});

const pullDialogVisible = ref(false);
const pullDeviceId = ref('');
const pullLoading = ref(false);
const pullCandidates = ref<PullCandidate[]>([]);
const pullSelectedIds = ref<string[]>([]);

const addressDialogVisible = ref(false);
const addressDialogMode = ref<'add' | 'edit'>('add');
const editingAddressId = ref('');
const addressForm = reactive({
  type: 'host' as AddressType,
  value: '',
  comment: '',
});

const pullSourceMap: Record<string, PullCandidate[]> = {
  'fw-01': [
    { id: 'pull-1', name: '总部办公对象组', addressCount: 4, isHosted: false },
    { id: 'pull-2', name: 'ERP服务对象组', addressCount: 3, isHosted: false },
  ],
  'fw-02': [
    { id: 'pull-3', name: '堡垒机来源对象组', addressCount: 2, isHosted: true },
    { id: 'pull-4', name: '运维出口对象组', addressCount: 5, isHosted: false },
  ],
  'fw-03': [{ id: 'pull-5', name: '公网白名单组', addressCount: 6, isHosted: false }],
};

function nowString() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function openCreateDialog() {
  createForm.name = '';
  createForm.deviceId = '';
  createForm.comment = '';
  createDialogVisible.value = true;
}

function submitCreateGroup() {
  if (!createForm.name.trim()) {
    ElMessage.warning('请输入对象组名称');
    return;
  }
  if (!createForm.deviceId) {
    ElMessage.warning('请选择所属设备');
    return;
  }
  const device = deviceOptions.find((d) => d.id === createForm.deviceId);
  if (!device) return;

  const duplicated = groupList.value.some(
    (item) => item.deviceId === createForm.deviceId && item.name === createForm.name.trim()
  );
  if (duplicated) {
    ElMessage.warning('同设备下对象组名称已存在');
    return;
  }

  const next: ObjectGroupItem = {
    id: `og-${Date.now()}`,
    name: createForm.name.trim(),
    source: 'manual',
    deviceId: createForm.deviceId,
    deviceName: device.name,
    status: 'unsynced',
    version: 1,
    relatedPolicyCount: 0,
    syncFailCount: 0,
    syncMessage: '对象组已创建，请维护地址后同步策略',
    lastSyncAt: '-',
    addresses: [],
  };
  groupList.value.unshift(next);
  selectedGroupId.value = next.id;
  createDialogVisible.value = false;
  ElMessage.success('对象组创建成功');
}

function openPullDialog() {
  pullDeviceId.value = '';
  pullCandidates.value = [];
  pullSelectedIds.value = [];
  pullDialogVisible.value = true;
}

function pullFromDevice() {
  if (!pullDeviceId.value) {
    ElMessage.warning('请选择设备后再拉取');
    return;
  }
  pullLoading.value = true;
  pullCandidates.value = [];
  pullSelectedIds.value = [];
  setTimeout(() => {
    pullLoading.value = false;
    pullCandidates.value = pullSourceMap[pullDeviceId.value] ?? [];
    if (!pullCandidates.value.length) {
      ElMessage.warning('设备暂无可托管对象组');
      return;
    }
    ElMessage.success('对象组拉取完成');
  }, 500);
}

function submitPullHosting() {
  if (!pullDeviceId.value) {
    ElMessage.warning('请选择设备');
    return;
  }
  if (!pullSelectedIds.value.length) {
    ElMessage.warning('请勾选需要托管的对象组');
    return;
  }
  const device = deviceOptions.find((d) => d.id === pullDeviceId.value);
  if (!device) return;

  const selectedCandidates = pullCandidates.value.filter((item) => pullSelectedIds.value.includes(item.id));
  const created: ObjectGroupItem[] = [];
  for (const item of selectedCandidates) {
    const duplicated = groupList.value.some(
      (group) => group.deviceId === pullDeviceId.value && group.name === item.name
    );
    if (duplicated) continue;

    created.push({
      id: `og-${Date.now()}-${item.id}`,
      name: item.name,
      source: 'device',
      deviceId: device.id,
      deviceName: device.name,
      status: 'unsynced',
      version: 1,
      relatedPolicyCount: 0,
      syncFailCount: 0,
      syncMessage: '托管完成，请确认地址后同步策略',
      lastSyncAt: '-',
      addresses: [
        {
          id: `a-${item.id}-1`,
          type: 'host',
          value: '10.10.10.10',
          comment: '设备拉取默认地址',
          updatedAt: nowString(),
        },
      ],
    });
  }

  if (!created.length) {
    ElMessage.warning('所选对象组已托管，无新增数据');
    return;
  }

  groupList.value = [...created, ...groupList.value];
  selectedGroupId.value = created[0]?.id ?? selectedGroupId.value;
  pullDialogVisible.value = false;
  ElMessage.success(`托管成功：${created.length} 个对象组`);
}

function openAddAddress() {
  if (!selectedGroup.value) return;
  addressDialogMode.value = 'add';
  editingAddressId.value = '';
  addressForm.type = 'host';
  addressForm.value = '';
  addressForm.comment = '';
  addressDialogVisible.value = true;
}

function openEditAddress(row: AddressItem) {
  addressDialogMode.value = 'edit';
  editingAddressId.value = row.id;
  addressForm.type = row.type;
  addressForm.value = row.value;
  addressForm.comment = row.comment;
  addressDialogVisible.value = true;
}

function validateAddressValue(type: AddressType, value: string) {
  const text = value.trim();
  if (!text) return false;
  if (type === 'host') return /^(\d{1,3}\.){3}\d{1,3}$/.test(text);
  if (type === 'cidr') return /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(text);
  return /^(\d{1,3}\.){3}\d{1,3}-(\d{1,3}\.){3}\d{1,3}$/.test(text);
}

function submitAddress() {
  const current = selectedGroup.value;
  if (!current) return;
  if (!validateAddressValue(addressForm.type, addressForm.value)) {
    ElMessage.warning('地址格式不合法，请检查地址类型与地址值');
    return;
  }

  const duplicated = current.addresses.some(
    (item) => item.value === addressForm.value.trim() && item.id !== editingAddressId.value
  );
  if (duplicated) {
    ElMessage.warning('当前对象组内地址重复');
    return;
  }

  if (addressDialogMode.value === 'add') {
    current.addresses.unshift({
      id: `a-${Date.now()}`,
      type: addressForm.type,
      value: addressForm.value.trim(),
      comment: addressForm.comment.trim(),
      updatedAt: nowString(),
    });
  } else {
    const target = current.addresses.find((item) => item.id === editingAddressId.value);
    if (target) {
      target.type = addressForm.type;
      target.value = addressForm.value.trim();
      target.comment = addressForm.comment.trim();
      target.updatedAt = nowString();
    }
  }

  current.status = 'unsynced';
  current.version += 1;
  current.syncMessage = '地址变更已保存，待同步关联策略';
  addressDialogVisible.value = false;
  ElMessage.success('地址已保存');
}

async function removeAddress(row: AddressItem) {
  const current = selectedGroup.value;
  if (!current) return;
  await ElMessageBox.confirm('删除该地址后将影响关联策略，确认删除？', '删除确认', {
    type: 'warning',
  });
  current.addresses = current.addresses.filter((item) => item.id !== row.id);
  current.status = 'unsynced';
  current.version += 1;
  current.syncMessage = '地址已删除，待同步关联策略';
  ElMessage.success('地址已删除');
}

function saveAndSync() {
  const current = selectedGroup.value;
  if (!current) return;
  if (!current.addresses.length) {
    ElMessage.warning('请至少维护一条地址后再同步');
    return;
  }

  current.status = 'syncing';
  current.syncMessage = '正在同步关联策略...';
  current.relatedPolicyCount = Math.max(1, current.addresses.length * 3);

  setTimeout(() => {
    const failed = current.addresses.length > 3 ? 1 : 0;
    if (failed) {
      current.status = 'error';
      current.syncFailCount = failed;
      current.syncMessage = `${failed} 条策略同步失败，可重试失败项`;
    } else {
      current.status = 'synced';
      current.syncFailCount = 0;
      current.syncMessage = '关联策略已实时同步更新';
    }
    current.lastSyncAt = nowString();
    ElMessage.success('同步任务已完成');
  }, 800);
}

function retryFailedSync() {
  const current = selectedGroup.value;
  if (!current || current.status !== 'error') return;
  current.status = 'syncing';
  current.syncMessage = '正在重试失败策略...';
  setTimeout(() => {
    current.status = 'synced';
    current.syncFailCount = 0;
    current.syncMessage = '失败策略已重试成功，状态已恢复';
    current.lastSyncAt = nowString();
    ElMessage.success('重试同步成功');
  }, 600);
}

function onGroupCurrentChange(row?: ObjectGroupItem) {
  selectedGroupId.value = row?.id ?? '';
}

function groupSourceLabel(row: ObjectGroupItem) {
  return sourceMeta[row.source];
}

function groupStatusType(row: ObjectGroupItem) {
  return statusMeta[row.status].type;
}

function groupStatusLabel(row: ObjectGroupItem) {
  return statusMeta[row.status].label;
}

function onPullSelectionChange(rows: PullCandidate[]) {
  pullSelectedIds.value = rows.map((row) => row.id);
}

function pullRowSelectable(row: PullCandidate) {
  return !row.isHosted;
}
</script>

<template>
  <section class="object-hosting-page">
    <ElCard shadow="never" class="toolbar-card">
      <div class="toolbar-row">
        <div class="toolbar-row__left">
          <ElButton type="primary" :icon="Plus" @click="openCreateDialog">新建对象组</ElButton>
          <ElButton :icon="Download" @click="openPullDialog">从设备拉取并托管</ElButton>
          <ElButton :icon="RefreshRight" @click="saveAndSync" :disabled="!selectedGroup">保存并同步</ElButton>
          <ElButton v-if="selectedGroup?.status === 'error'" type="warning" plain @click="retryFailedSync">重试失败项</ElButton>
        </div>
        <div class="toolbar-row__right">
          <span class="toolbar-tip">变更后需点击“保存并同步”才会回写关联策略</span>
        </div>
      </div>
    </ElCard>

    <div class="content-layout">
      <ElCard shadow="never" class="left-panel">
        <template #header>
          <div class="panel-header">对象组列表</div>
        </template>

        <div class="list-filters">
          <ElInput v-model="keyword" clearable placeholder="搜索对象组/设备" />
          <ElSelect v-model="statusFilter" style="width: 150px">
            <ElOption label="全部状态" value="all" />
            <ElOption label="未同步" value="unsynced" />
            <ElOption label="同步中" value="syncing" />
            <ElOption label="已同步" value="synced" />
            <ElOption label="同步异常" value="error" />
          </ElSelect>
        </div>

        <ElTable
          :data="filteredGroups"
          row-key="id"
          highlight-current-row
          :current-row-key="selectedGroupId"
          height="calc(100vh - 340px)"
          @current-change="onGroupCurrentChange"
        >
          <ElTableColumn prop="name" label="对象组" min-width="150" show-overflow-tooltip />
          <ElTableColumn label="来源" width="92">
            <template #default="{ row }">{{ groupSourceLabel(row) }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="100">
            <template #default="{ row }">
              <ElTag size="small" :type="groupStatusType(row)">{{ groupStatusLabel(row) }}</ElTag>
            </template>
          </ElTableColumn>
        </ElTable>
      </ElCard>

      <ElCard shadow="never" class="right-panel">
        <template #header>
          <div class="panel-header panel-header--between">
            <span>对象组详情</span>
            <span v-if="selectedGroup" class="sub-head">版本 v{{ selectedGroup.version }}</span>
          </div>
        </template>

        <div v-if="selectedGroup" class="group-detail">
          <div class="base-grid">
            <div class="base-item"><span class="label">对象组名称</span><span class="value">{{ selectedGroup.name }}</span></div>
            <div class="base-item"><span class="label">所属设备</span><span class="value">{{ selectedGroup.deviceName }}</span></div>
            <div class="base-item"><span class="label">来源</span><span class="value">{{ sourceMeta[selectedGroup.source] }}</span></div>
            <div class="base-item">
              <span class="label">同步状态</span>
              <span class="value"><ElTag size="small" :type="statusMeta[selectedGroup.status].type">{{ statusMeta[selectedGroup.status].label }}</ElTag></span>
            </div>
          </div>

          <ElAlert type="info" :closable="false" show-icon class="sync-alert">
            <template #title>
              <span>{{ selectedGroup.syncMessage }}</span>
              <span class="sync-meta">影响策略 {{ selectedGroup.relatedPolicyCount }} 条，最后同步：{{ selectedGroup.lastSyncAt }}</span>
            </template>
          </ElAlert>

          <div class="address-toolbar">
            <span class="address-title">组内地址</span>
            <ElButton size="small" type="primary" plain @click="openAddAddress">新增地址</ElButton>
          </div>

          <ElTable :data="selectedGroup.addresses" height="calc(100vh - 460px)">
            <ElTableColumn label="地址类型" width="110">
              <template #default="{ row }">
                {{ row.type === 'host' ? '主机IP' : row.type === 'cidr' ? '网段CIDR' : '地址范围' }}
              </template>
            </ElTableColumn>
            <ElTableColumn prop="value" label="地址值" min-width="220" show-overflow-tooltip />
            <ElTableColumn prop="comment" label="备注" min-width="160" show-overflow-tooltip />
            <ElTableColumn prop="updatedAt" label="最后修改时间" width="180" />
            <ElTableColumn label="操作" width="130" fixed="right">
              <template #default="{ row }">
                <ElButton link type="primary" @click="openEditAddress(row)">编辑</ElButton>
                <ElButton link type="danger" @click="removeAddress(row)">删除</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
        </div>

        <ElEmpty v-else description="暂无对象组，请先新建或托管" />
      </ElCard>
    </div>

    <ElDialog v-model="createDialogVisible" width="560px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">新建对象组</span>
          <DialogPrototypeDoc doc-key="policy-analysis-object-hosting-create" business-short-name="对象托管" />
        </div>
      </template>
      <ElForm label-width="90px">
        <ElFormItem label="对象组名称" required>
          <ElInput v-model="createForm.name" maxlength="64" placeholder="请输入对象组名称" />
        </ElFormItem>
        <ElFormItem label="所属设备" required>
          <ElSelect v-model="createForm.deviceId" placeholder="请选择设备" style="width: 100%">
            <ElOption v-for="device in deviceOptions" :key="device.id" :label="`${device.name} (${device.ip})`" :value="device.id" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="createForm.comment" maxlength="120" show-word-limit type="textarea" :rows="3" placeholder="选填" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="createDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitCreateGroup">确定</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="pullDialogVisible" width="760px">
      <template #header="{ titleId, titleClass }">
        <div class="dialog-title-with-doc">
          <span :id="titleId" :class="titleClass">从设备拉取并托管</span>
          <DialogPrototypeDoc doc-key="policy-analysis-object-hosting-pull" business-short-name="对象托管" />
        </div>
      </template>
      <div class="pull-head">
        <ElSelect v-model="pullDeviceId" placeholder="请选择设备" style="width: 340px">
          <ElOption v-for="device in deviceOptions" :key="device.id" :label="`${device.name} (${device.ip})`" :value="device.id" />
        </ElSelect>
        <ElButton :loading="pullLoading" @click="pullFromDevice">拉取对象组</ElButton>
      </div>
      <ElTable v-loading="pullLoading" :data="pullCandidates" @selection-change="onPullSelectionChange">
        <ElTableColumn type="selection" width="48" :selectable="pullRowSelectable" />
        <ElTableColumn prop="name" label="对象组名称" min-width="220" />
        <ElTableColumn prop="addressCount" label="地址数" width="100" />
        <ElTableColumn label="托管状态" width="120">
          <template #default="{ row }">
            <ElTag size="small" :type="row.isHosted ? 'info' : 'success'">{{ row.isHosted ? '已托管' : '可托管' }}</ElTag>
          </template>
        </ElTableColumn>
      </ElTable>
      <template #footer>
        <ElButton @click="pullDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitPullHosting">确认托管</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="addressDialogVisible" :title="addressDialogMode === 'add' ? '新增地址' : '编辑地址'" width="560px">
      <ElForm label-width="80px">
        <ElFormItem label="地址类型" required>
          <ElSelect v-model="addressForm.type" style="width: 100%">
            <ElOption label="主机IP" value="host" />
            <ElOption label="网段CIDR" value="cidr" />
            <ElOption label="地址范围" value="range" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="地址值" required>
          <ElInput v-model="addressForm.value" placeholder="示例：10.1.1.1 / 10.1.1.0/24 / 10.1.1.1-10.1.1.10" />
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="addressForm.comment" maxlength="80" show-word-limit placeholder="选填" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="addressDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitAddress">保存</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.object-hosting-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  height: 100%;
}

.toolbar-card {
  border-radius: 8px;
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.toolbar-row__left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.content-layout {
  display: grid;
  grid-template-columns: 360px 1fr;
  gap: 10px;
  flex: 1;
  min-height: 0;
}

.left-panel,
.right-panel {
  min-height: 0;
}

.panel-header {
  font-size: 14px;
  font-weight: 600;
}

.panel-header--between {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.sub-head {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.list-filters {
  display: grid;
  grid-template-columns: 1fr 150px;
  gap: 8px;
  margin-bottom: 10px;
}

.group-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.base-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(240px, 1fr));
  gap: 8px;
}

.base-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 30px;
}

.label {
  width: 76px;
  color: var(--el-text-color-secondary);
}

.value {
  flex: 1;
  color: var(--el-text-color-primary);
}

.sync-alert {
  margin: 2px 0;
}

.sync-meta {
  margin-left: 10px;
  color: var(--el-text-color-secondary);
}

.address-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.address-title {
  font-size: 13px;
  font-weight: 600;
}

.pull-head {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

@media (max-width: 1200px) {
  .content-layout {
    grid-template-columns: 1fr;
  }

  .base-grid {
    grid-template-columns: 1fr;
  }
}
</style>
