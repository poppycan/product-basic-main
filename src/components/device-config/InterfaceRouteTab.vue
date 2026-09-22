<script setup lang="ts">
/**
 * 设备配置 — 接口路由 Tab
 * 复用原「设备接口路由」页面的表单与交互，改为按当前设备过滤展示。
 */
import { computed, reactive, ref, watch } from 'vue';
import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElPagination,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
  ElUpload,
} from 'element-plus';
import type { UploadUserFile } from 'element-plus';
import { CircleCheck, Delete, Download, Edit, Plus, Upload } from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import TableColumnSettingPopover from '@/components/TableColumnSettingPopover.vue';
import { useTableColumnSettings } from '@/composables/useTableColumnSettings';
import {
  type InterfaceRouteRow,
  type RouteSource,
  type RouteType,
} from '@/api/mock/device-interface-route';
import type { ColumnDef } from '@/types/table-column-setting';
import '@/styles/table-list.css';

const props = defineProps<{
  deviceId: string;
  rows: InterfaceRouteRow[];
}>();

const columnDefs: ColumnDef[] = [
  { key: 'interfaceName', label: '接口', visible: true, fixed: false, order: 0 },
  { key: 'targetNetwork', label: '目标网络', visible: true, fixed: false, order: 1 },
  { key: 'nextHop', label: '下一条', visible: true, fixed: false, order: 2 },
  { key: 'outboundIp', label: '出接口IP', visible: true, fixed: false, order: 3 },
  { key: 'routeType', label: '类型', visible: true, fixed: false, order: 4 },
  { key: 'zone', label: '区域', visible: true, fixed: false, order: 5 },
  { key: 'source', label: '来源', visible: true, fixed: false, order: 6 },
  { key: 'updatedAt', label: '更新时间', visible: true, fixed: false, order: 7 },
  { key: 'operation', label: '操作', visible: true, fixed: 'right', order: 8 },
];

const columnSettings = reactive(
  useTableColumnSettings(columnDefs, {
    templatesKey: 'deviceConfig.interfaceRoute.columnTemplates',
    defaultOverrideKey: 'deviceConfig.interfaceRoute.columnDefaultOverride',
  }),
);

const keyword = ref('');

const customForm = reactive({
  deviceId: '',
  interfaceName: '',
  targetNetwork: '',
  nextHop: '',
  outboundIp: '',
  routeType: 'l3' as RouteType,
  zone: '',
});

const allRows = ref<InterfaceRouteRow[]>(props.rows.map((row) => ({ ...row })));
const selectedRows = ref<InterfaceRouteRow[]>([]);
const currentPage = ref(1);
const pageSize = ref(10);
const exportLoading = ref(false);

const importDialogVisible = ref(false);
const customDialogVisible = ref(false);
const customEditingId = ref('');
const importFiles = ref<UploadUserFile[]>([]);

watch(
  () => props.rows,
  (rows) => {
    allRows.value = rows.map((row) => ({ ...row }));
  },
);

const deviceRows = computed(() => allRows.value.filter((row) => row.deviceId === props.deviceId));

const filteredRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return deviceRows.value;
  return deviceRows.value.filter(
    (row) =>
      row.interfaceName.toLowerCase().includes(kw) ||
      row.targetNetwork.toLowerCase().includes(kw) ||
      row.nextHop.toLowerCase().includes(kw) ||
      row.outboundIp.toLowerCase().includes(kw) ||
      row.zone.toLowerCase().includes(kw),
  );
});

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

watch(keyword, () => {
  currentPage.value = 1;
});

watch(
  () => props.deviceId,
  () => {
    currentPage.value = 1;
  },
);

function handleSelectionChange(rows: InterfaceRouteRow[]) {
  selectedRows.value = rows;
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
    customForm.deviceId = props.deviceId;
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
    !customForm.deviceId ||
    !customForm.interfaceName.trim() ||
    !customForm.targetNetwork.trim() ||
    !customForm.nextHop.trim() ||
    !customForm.outboundIp.trim() ||
    !customForm.zone.trim()
  ) {
    ElMessage.warning('请完整填写自定义路由信息');
    return;
  }

  const deviceName =
    props.rows.find((r) => r.deviceId === customForm.deviceId)?.deviceName ?? customForm.deviceId;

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
      target.updatedAt = '2026-09-08 12:00';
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
      updatedAt: '2026-09-08 12:00',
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
  ElMessageBox.confirm('删除后不可恢复。确认删除该自定义路由？', '确认删除', {
    confirmButtonText: '删除',
    cancelButtonText: '取消',
    type: 'warning',
  })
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
  <div class="ir-tab">
    <div class="table-toolbar ir-tab__toolbar">
      <div class="ir-tab__toolbar-btns">
        <ElTooltip content="导入" placement="top">
          <ElButton type="primary" size="small" :icon="Upload" @click="openImportDialog" />
        </ElTooltip>
        <ElDropdown @command="handleExport">
          <ElTooltip content="导出" placement="top">
            <ElButton type="primary" size="small" :icon="Download" :loading="exportLoading" />
          </ElTooltip>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem command="selected">选中</ElDropdownItem>
              <ElDropdownItem command="all">全部</ElDropdownItem>
              <ElDropdownItem command="page">当前页</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <ElTooltip content="自定义路由" placement="top">
          <ElButton type="primary" size="small" :icon="Plus" @click="openCustomDialog()" />
        </ElTooltip>
      </div>
      <div class="table-toolbar__right">
        <ElInput
          v-model="keyword"
          placeholder="输入关键字查询"
          clearable
          size="small"
          class="ir-tab__keyword"
        />
        <TableColumnSettingPopover :api="columnSettings" />
      </div>
    </div>

    <div class="policy-table-container">
      <ElTable :data="pagedRows" border height="100%" @selection-change="handleSelectionChange">
        <ElTableColumn type="selection" width="44" />

        <template v-for="col in columnSettings.sortedColumnDefsForRender" :key="col.key">
          <ElTableColumn
            v-if="col.key === 'interfaceName'"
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
              <ElTag size="small" effect="light" type="info">{{
                row.routeType.toUpperCase()
              }}</ElTag>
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
              <ElTag :type="getSourceTagType(row.source)" size="small" effect="light">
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
            width="110"
            :fixed="columnSettings.columnFixedProp(col)"
          >
            <template #default="{ row }">
              <div class="op-cell">
                <template v-if="row.source === 'custom'">
                  <ElTooltip content="编辑" placement="top">
                    <ElButton type="primary" text size="small" @click="openCustomDialog(row)">
                      <ElIcon><Edit /></ElIcon>
                    </ElButton>
                  </ElTooltip>
                  <ElTooltip content="删除" placement="top">
                    <ElButton type="danger" text size="small" @click="removeCustomRoute(row)">
                      <ElIcon><Delete /></ElIcon>
                    </ElButton>
                  </ElTooltip>
                </template>
                <ElTooltip v-else content="配置同步" placement="top">
                  <ElIcon class="ir-tab__sync-icon"><CircleCheck /></ElIcon>
                </ElTooltip>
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

    <ElDialog v-model="importDialogVisible" title="导入接口路由" width="560px">
      <div class="ir-tab__dialog-head">
        <span>支持按设备批量导入接口路由，用于“无路由”策略判定。</span>
        <DialogPrototypeDoc business-short-name="设备配置" sub-dialog-title="说明 — 导入接口路由" />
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
      <div class="ir-tab__dialog-head">
        <span>自定义路由会参与安全策略“无路由”判定。</span>
        <DialogPrototypeDoc business-short-name="设备配置" sub-dialog-title="说明 — 自定义路由" />
      </div>

      <ElForm label-width="100px" class="ir-tab__custom-form">
        <ElFormItem label="设备">
          <ElInput :model-value="props.deviceId" disabled />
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
  </div>
</template>

<style scoped>
.ir-tab {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}

.ir-tab__toolbar {
  flex-shrink: 0;
}

.ir-tab__toolbar-btns {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ir-tab__sync-icon {
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.ir-tab__keyword {
  width: 240px;
}

.ir-tab__dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.ir-tab__custom-form :deep(.el-select),
.ir-tab__custom-form :deep(.el-input) {
  width: 100%;
}
</style>
