<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElOption,
  ElPagination,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
  ElUpload,
  ElMessageBox,
} from 'element-plus';
import type { UploadUserFile } from 'element-plus';
import {
  Download,
  InfoFilled,
  Plus,
  Refresh,
  Search,
  Upload,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import DeviceTreeMultiple from '@/components/设备树.复选.vue';
import DeviceManagementHeaderActions from '@/components/DeviceManagementHeaderActions.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import TableColumnSettingPopover from '@/components/TableColumnSettingPopover.vue';
import { useTableColumnSettings } from '@/composables/useTableColumnSettings';
import {
  mockInterfaceRoutes,
  type InterfaceRouteRow,
  type RouteSource,
  type RouteType,
} from '@/api/mock/device-interface-route';
import type { DeviceGroup } from '@/types/security-policy';
import type { ColumnDef } from '@/types/table-column-setting';
import '@/styles/table-list.css';

const columnDefs: ColumnDef[] = [
  { key: 'deviceName', label: '设备', visible: true, fixed: false, order: 0 },
  { key: 'interfaceName', label: '接口', visible: true, fixed: false, order: 1 },
  { key: 'targetNetwork', label: '目标网络', visible: true, fixed: false, order: 2 },
  { key: 'nextHop', label: '下一条', visible: true, fixed: false, order: 3 },
  { key: 'outboundIp', label: '出接口IP', visible: true, fixed: false, order: 4 },
  { key: 'routeType', label: '类型', visible: true, fixed: false, order: 5 },
  { key: 'zone', label: '区域', visible: true, fixed: false, order: 6 },
  { key: 'source', label: '来源', visible: true, fixed: false, order: 7 },
  { key: 'updatedAt', label: '更新时间', visible: true, fixed: false, order: 8 },
  { key: 'operation', label: '操作', visible: true, fixed: 'right', order: 9 },
];

const columnSettings = reactive(
  useTableColumnSettings(columnDefs, {
    templatesKey: 'deviceInterfaceRoute.columnTemplates',
    defaultOverrideKey: 'deviceInterfaceRoute.columnDefaultOverride',
  }),
);

const deviceGroups = ref<DeviceGroup[]>([
  {
    id: 'group-east',
    name: '华东区',
    children: [
      {
        id: 'fw-1',
        name: 'FG-101C',
        ip: '10.0.1.101',
        enabled: true,
        policyTotal: 152,
        problemCount: 2,
      },
      {
        id: 'fw-2',
        name: 'FG-102A',
        ip: '10.0.1.102',
        enabled: true,
        policyTotal: 98,
        problemCount: 1,
      },
    ],
  },
  {
    id: 'group-north',
    name: '华北区',
    children: [
      {
        id: 'fw-3',
        name: '网间-亚信',
        ip: '192.168.10.15',
        enabled: true,
        policyTotal: 221,
        problemCount: 5,
      },
    ],
  },
]);

const allRows = ref<InterfaceRouteRow[]>(mockInterfaceRoutes.map((row) => ({ ...row })));

const selectedDeviceIds = ref<string[]>([]);
const selectedRows = ref<InterfaceRouteRow[]>([]);
const currentPage = ref(1);
const pageSize = ref(10);
const exportLoading = ref(false);
const pageDocVisible = ref(false);

const importDialogVisible = ref(false);
const customDialogVisible = ref(false);
const customEditingId = ref('');
const importFiles = ref<UploadUserFile[]>([]);

const query = reactive({
  keyword: '',
  interfaceName: '',
  targetNetwork: '',
  nextHop: '',
  routeType: '' as '' | RouteType,
  zone: '',
  source: '' as '' | RouteSource,
});

const customForm = reactive({
  deviceId: '',
  interfaceName: '',
  targetNetwork: '',
  nextHop: '',
  outboundIp: '',
  routeType: 'l3' as RouteType,
  zone: '',
});

const filteredRows = computed(() =>
  allRows.value.filter((row) => {
    if (selectedDeviceIds.value.length && !selectedDeviceIds.value.includes(row.deviceId)) return false;
    if (query.keyword.trim()) {
      const keyword = query.keyword.trim().toLowerCase();
      const hit =
        row.deviceName.toLowerCase().includes(keyword)
        || row.interfaceName.toLowerCase().includes(keyword)
        || row.targetNetwork.toLowerCase().includes(keyword)
        || row.nextHop.toLowerCase().includes(keyword)
        || row.outboundIp.toLowerCase().includes(keyword)
        || row.zone.toLowerCase().includes(keyword);
      if (!hit) return false;
    }
    if (query.interfaceName.trim() && !row.interfaceName.toLowerCase().includes(query.interfaceName.trim().toLowerCase())) return false;
    if (query.targetNetwork.trim() && !row.targetNetwork.toLowerCase().includes(query.targetNetwork.trim().toLowerCase())) return false;
    if (query.nextHop.trim() && !row.nextHop.toLowerCase().includes(query.nextHop.trim().toLowerCase())) return false;
    if (query.routeType && row.routeType !== query.routeType) return false;
    if (query.zone.trim() && !row.zone.toLowerCase().includes(query.zone.trim().toLowerCase())) return false;
    if (query.source && row.source !== query.source) return false;
    return true;
  }),
);

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

const deviceOptions = computed(() =>
  deviceGroups.value.flatMap((group) =>
    group.children.map((device) => ({
      value: device.id,
      label: device.name,
    })),
  ),
);

function applyQuery() {
  currentPage.value = 1;
}

function resetQuery() {
  query.keyword = '';
  query.interfaceName = '';
  query.targetNetwork = '';
  query.nextHop = '';
  query.routeType = '';
  query.zone = '';
  query.source = '';
  currentPage.value = 1;
}

function handleSelectionChange(rows: InterfaceRouteRow[]) {
  selectedRows.value = rows;
}

function handleRefresh() {
  ElMessage.success('刷新成功');
}

function openImportDialog() {
  importFiles.value = [];
  importDialogVisible.value = true;
}

function submitImport() {
  if (!importFiles.value.length) {
    ElMessage.warning('请先选择导入文件');
    return;
  }
  importDialogVisible.value = false;
  ElMessage.success('导入任务已提交');
}

function handleExport(command: 'selected' | 'all' | 'page') {
  if (command === 'selected' && !selectedRows.value.length) {
    ElMessage.warning('请先勾选要导出的记录');
    return;
  }

  exportLoading.value = true;
  window.setTimeout(() => {
    exportLoading.value = false;
    if (command === 'selected') {
      ElMessage.success(`已提交选中导出，共 ${selectedRows.value.length} 条`);
      return;
    }
    if (command === 'page') {
      ElMessage.success(`已提交当前页导出，共 ${pagedRows.value.length} 条`);
      return;
    }
    ElMessage.success(`已提交全部导出，共 ${filteredRows.value.length} 条`);
  }, 400);
}

function openCustomDialog(row?: InterfaceRouteRow) {
  if (row) {
    customEditingId.value = row.id;
    customForm.deviceId = row.deviceId;
    customForm.interfaceName = row.interfaceName;
    customForm.targetNetwork = row.targetNetwork;
    customForm.nextHop = row.nextHop;
    customForm.outboundIp = row.outboundIp;
    customForm.routeType = row.routeType;
    customForm.zone = row.zone;
  } else {
    customEditingId.value = '';
    customForm.deviceId = '';
    customForm.interfaceName = '';
    customForm.targetNetwork = '';
    customForm.nextHop = '';
    customForm.outboundIp = '';
    customForm.routeType = 'l3';
    customForm.zone = '';
  }
  customDialogVisible.value = true;
}

function submitCustomRoute() {
  if (
    !customForm.deviceId
    || !customForm.interfaceName.trim()
    || !customForm.targetNetwork.trim()
    || !customForm.nextHop.trim()
    || !customForm.outboundIp.trim()
    || !customForm.zone.trim()
  ) {
    ElMessage.warning('请完整填写自定义路由信息');
    return;
  }

  const deviceName =
    deviceOptions.value.find((item) => item.value === customForm.deviceId)?.label ?? customForm.deviceId;

  if (customEditingId.value) {
    const target = allRows.value.find((item) => item.id === customEditingId.value);
    if (target) {
      target.deviceId = customForm.deviceId;
      target.deviceName = deviceName;
      target.interfaceName = customForm.interfaceName.trim();
      target.targetNetwork = customForm.targetNetwork.trim();
      target.nextHop = customForm.nextHop.trim();
      target.outboundIp = customForm.outboundIp.trim();
      target.routeType = customForm.routeType;
      target.zone = customForm.zone.trim();
      target.source = 'custom';
      target.updatedAt = '2026-04-21 12:00';
    }
    ElMessage.success('自定义路由已更新');
  } else {
    allRows.value.unshift({
      id: `custom-${Date.now()}`,
      deviceId: customForm.deviceId,
      deviceName,
      interfaceName: customForm.interfaceName.trim(),
      targetNetwork: customForm.targetNetwork.trim(),
      nextHop: customForm.nextHop.trim(),
      outboundIp: customForm.outboundIp.trim(),
      routeType: customForm.routeType,
      zone: customForm.zone.trim(),
      source: 'custom',
      updatedAt: '2026-04-21 12:00',
    });
    ElMessage.success('自定义路由已新增');
  }

  customDialogVisible.value = false;
  currentPage.value = 1;
}

function removeCustomRoute(row: InterfaceRouteRow) {
  if (row.source !== 'custom') {
    ElMessage.warning('配置路由不支持在页面删除');
    return;
  }
  ElMessageBox.confirm('删除后不可恢复。确认删除该自定义路由？', '确认删除', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
    .then(() => {
      allRows.value = allRows.value.filter((item) => item.id !== row.id);
      ElMessage.success('自定义路由已删除');
    })
    .catch(() => {});
}

function getSourceTagType(source: RouteSource) {
  return source === 'custom' ? 'warning' : 'success';
}

function getSourceText(source: RouteSource) {
  return source === 'custom' ? '自定义' : '配置';
}
</script>

<template>
  <section class="device-interface-route-page">
    <PageHeader title="设备接口路由" subtitle="设备接口路由管理与无路由策略联动" variant="simple">
      <template #actions>
        <div class="device-interface-route-page__header-actions">
          <DeviceManagementHeaderActions />
          <ElButton size="small" :icon="Refresh" @click="handleRefresh">刷新</ElButton>
          <ElButton size="small" :icon="InfoFilled" @click="pageDocVisible = true">页面说明</ElButton>
        </div>
      </template>
    </PageHeader>

    <PageContent class="device-interface-route-page__content">
      <DeviceTreeLayoutShell
        class="device-interface-route-page__layout-root"
        storage-key="device-interface-route.tree-shell"
        :tree-width="280"
      >
        <template #tree>
          <DeviceTreeMultiple
            v-model:selected-ids="selectedDeviceIds"
            :groups="deviceGroups"
            title="设备"
          />
        </template>

        <div class="device-interface-route-page__main">
          <div class="device-interface-route-page__filters">
            <ElInput
              v-model="query.keyword"
              placeholder="设备/接口/目标网络/下一条/出接口IP"
              clearable
              class="device-interface-route-page__filter-item device-interface-route-page__filter-item--wide"
            />
            <ElInput v-model="query.interfaceName" placeholder="接口" clearable class="device-interface-route-page__filter-item" />
            <ElInput v-model="query.targetNetwork" placeholder="目标网络" clearable class="device-interface-route-page__filter-item" />
            <ElInput v-model="query.nextHop" placeholder="下一条" clearable class="device-interface-route-page__filter-item" />
            <ElSelect v-model="query.routeType" placeholder="类型" clearable class="device-interface-route-page__filter-item">
              <ElOption label="L2" value="l2" />
              <ElOption label="L3" value="l3" />
            </ElSelect>
            <ElInput v-model="query.zone" placeholder="区域" clearable class="device-interface-route-page__filter-item" />
            <ElSelect v-model="query.source" placeholder="来源" clearable class="device-interface-route-page__filter-item">
              <ElOption label="配置" value="config" />
              <ElOption label="自定义" value="custom" />
            </ElSelect>
            <ElButton :icon="Search" @click="applyQuery">查询</ElButton>
            <ElButton @click="resetQuery">重置</ElButton>
          </div>

          <div class="table-toolbar">
            <ElButton type="primary" :icon="Upload" @click="openImportDialog">导入</ElButton>
            <ElDropdown @command="handleExport">
              <ElButton type="primary" :icon="Download" :loading="exportLoading">导出</ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="selected">选中</ElDropdownItem>
                  <ElDropdownItem command="all">全部</ElDropdownItem>
                  <ElDropdownItem command="page">当前页</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
            <ElButton type="primary" :icon="Plus" @click="openCustomDialog()">自定义路由</ElButton>

            <div class="table-toolbar__right">
              <TableColumnSettingPopover :api="columnSettings" />
            </div>
          </div>

          <div class="policy-table-container">
            <ElTable :data="pagedRows" border height="100%" @selection-change="handleSelectionChange">
              <ElTableColumn type="selection" width="44" />

              <template v-for="col in columnSettings.sortedColumnDefsForRender" :key="col.key">
                <ElTableColumn
                  v-if="col.key === 'deviceName'"
                  :label="col.label"
                  min-width="140"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.deviceName }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'interfaceName'"
                  :label="col.label"
                  min-width="140"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.interfaceName }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'targetNetwork'"
                  :label="col.label"
                  min-width="180"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.targetNetwork }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'nextHop'"
                  :label="col.label"
                  min-width="140"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.nextHop }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'outboundIp'"
                  :label="col.label"
                  min-width="140"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.outboundIp }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'routeType'"
                  :label="col.label"
                  width="90"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <ElTag effect="plain">{{ row.routeType.toUpperCase() }}</ElTag>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'zone'"
                  :label="col.label"
                  min-width="120"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.zone }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'source'"
                  :label="col.label"
                  width="110"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <ElTag :type="getSourceTagType(row.source)" effect="plain">
                      {{ getSourceText(row.source) }}
                    </ElTag>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'updatedAt'"
                  :label="col.label"
                  min-width="160"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <span class="cell-line cell-ellipsis">{{ row.updatedAt }}</span>
                  </template>
                </ElTableColumn>

                <ElTableColumn
                  v-else-if="col.key === 'operation'"
                  class-name="op-column"
                  :label="col.label"
                  width="150"
                  :fixed="columnSettings.columnFixedProp(col)"
                >
                  <template #default="{ row }">
                    <div class="op-cell">
                      <ElButton v-if="row.source === 'custom'" link type="primary" @click="openCustomDialog(row)">
                        编辑
                      </ElButton>
                      <ElButton v-if="row.source === 'custom'" link type="danger" @click="removeCustomRoute(row)">
                        删除
                      </ElButton>
                      <span v-if="row.source === 'config'" class="device-interface-route-page__readonly-tip">
                        配置同步
                      </span>
                    </div>
                  </template>
                </ElTableColumn>
              </template>
            </ElTable>
          </div>

          <div class="table-pagination">
            <ElPagination
              v-model:current-page="currentPage"
              v-model:page-size="pageSize"
              layout="total, sizes, prev, pager, next, jumper"
              :page-sizes="[10, 20, 50, 100]"
              :total="filteredRows.length"
            />
          </div>
        </div>
      </DeviceTreeLayoutShell>
    </PageContent>

    <ElDialog v-model="pageDocVisible" title="页面说明" width="640px" class="page-doc-dialog">
      <div class="page-doc-body">
        <pre class="page-doc-markdown">设备接口路由页面用于维护参与“无路由”策略判定的设备接口目标网络。
页面结构包括：左侧设备树（复选）、右侧查询区、列表工具栏、路由列表。
操作包括：导入、导出、自定义路由。</pre>
      </div>
    </ElDialog>

    <ElDialog v-model="importDialogVisible" title="导入接口路由" width="560px">
      <div class="device-interface-route-page__dialog-head">
        <span>支持按设备批量导入接口路由，用于“无路由”策略判定。</span>
        <DialogPrototypeDoc business-short-name="设备接口路由" sub-dialog-title="说明 — 导入接口路由" />
      </div>
      <ElUpload v-model:file-list="importFiles" drag action="#" :auto-upload="false" :limit="1">
        <div class="el-upload__text">拖拽文件到此处，或点击上传</div>
        <div class="el-upload__tip">建议使用 Excel 或 CSV 模板</div>
      </ElUpload>
      <template #footer>
        <ElButton @click="importDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitImport">确认导入</ElButton>
      </template>
    </ElDialog>

    <ElDialog
      v-model="customDialogVisible"
      :title="customEditingId ? '编辑自定义路由' : '新增自定义路由'"
      width="680px"
    >
      <div class="device-interface-route-page__dialog-head">
        <span>自定义路由会参与安全策略“无路由”判定。</span>
        <DialogPrototypeDoc business-short-name="设备接口路由" sub-dialog-title="说明 — 自定义路由" />
      </div>

      <ElForm label-width="100px" class="device-interface-route-page__custom-form">
        <ElFormItem label="设备">
          <ElSelect v-model="customForm.deviceId" placeholder="选择设备" filterable clearable>
            <ElOption v-for="item in deviceOptions" :key="item.value" :label="item.label" :value="item.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="接口">
          <ElInput v-model="customForm.interfaceName" placeholder="例如 GE0/0/1" />
        </ElFormItem>
        <ElFormItem label="目标网络">
          <ElInput v-model="customForm.targetNetwork" placeholder="例如 192.168.10.0/24" />
        </ElFormItem>
        <ElFormItem label="下一条">
          <ElInput v-model="customForm.nextHop" placeholder="例如 10.0.1.1" />
        </ElFormItem>
        <ElFormItem label="出接口IP">
          <ElInput v-model="customForm.outboundIp" placeholder="例如 10.0.1.101" />
        </ElFormItem>
        <ElFormItem label="类型">
          <ElSelect v-model="customForm.routeType">
            <ElOption label="L2" value="l2" />
            <ElOption label="L3" value="l3" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="区域">
          <ElInput v-model="customForm.zone" placeholder="例如 trust / dmz" />
        </ElFormItem>
      </ElForm>

      <template #footer>
        <ElButton @click="customDialogVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitCustomRoute">保存</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.device-interface-route-page {
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.device-interface-route-page__content {
  flex: 1;
  min-height: 0;
}

.device-interface-route-page__layout-root {
  height: 100%;
  min-height: 0;
}

.device-interface-route-page__main {
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 14px;
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.device-interface-route-page__header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.device-interface-route-page__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.device-interface-route-page__filter-item {
  width: 180px;
}

.device-interface-route-page__filter-item--wide {
  width: 300px;
}

.device-interface-route-page__readonly-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.device-interface-route-page__dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.device-interface-route-page__custom-form :deep(.el-select),
.device-interface-route-page__custom-form :deep(.el-input) {
  width: 100%;
}

@media (max-width: 1366px) {
  .device-interface-route-page__filter-item {
    width: 160px;
  }

  .device-interface-route-page__filter-item--wide {
    width: 260px;
  }
}

@media (max-width: 900px) {
  .device-interface-route-page__main {
    padding: 12px;
  }

  .device-interface-route-page__filters {
    flex-direction: column;
  }

  .device-interface-route-page__filter-item,
  .device-interface-route-page__filter-item--wide {
    width: 100%;
  }

  .device-interface-route-page__dialog-head {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>