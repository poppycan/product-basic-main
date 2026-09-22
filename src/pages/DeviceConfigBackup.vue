<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ElButton,
  ElDatePicker,
  ElDialog,
  ElIcon,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElPagination,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';
import {
  InfoFilled,
  View,
  List,
  WarningFilled,
  Refresh,
} from '@element-plus/icons-vue';
import {
  Monitor,
  Connection,
  Sort,
  MoreFilled,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceTreeLayoutShell from '@/components/DeviceTreeLayoutShell.vue';
import SecurityPolicyDeviceTree from '@/components/SecurityPolicyDeviceTree.vue';
import BackupStatCards from '@/components/BackupStatCards.vue';
import ExecutionLogTimeline from '@/components/ExecutionLogTimeline.vue';
import ConfigPreviewDialog from '@/components/ConfigPreviewDialog.vue';
import ConfigDetailDialog from '@/components/ConfigDetailDialog.vue';
import { mockBackupRows, mockExecutionLogs, mockCollectLogs } from '@/api/mock/device-config-backup';
import firewallIconUrl from '@/assets/icons/防火墙@2x.png';
import type { DeviceBackupRow, BackupStats } from '@/types/device-config-backup';
import type { FirewallDevice } from '@/types/security-policy';

const router = useRouter();
const route = useRoute();

/* 设备树多选 */
const selectedDeviceIds = ref<string[]>(
  typeof route.query.deviceId === 'string' && route.query.deviceId ? [route.query.deviceId] : [],
);

function onSelectedDevicesChange(_devices: FirewallDevice[]) {
  // 选中设备变化时 filteredRows + stats 自动重新计算
}

/* 查询条件 */
const query = ref({
  keyword: '',
  ip: '',
  collectTimeRange: null as [Date, Date] | null,
  fetchTimeRange: null as [Date, Date] | null,
});

/* 过滤 */
const filteredRows = computed<DeviceBackupRow[]>(() => {
  let rows = mockBackupRows;

  if (selectedDeviceIds.value.length > 0) {
    rows = rows.filter((r) => selectedDeviceIds.value.includes(r.deviceId));
  }

  if (query.value.keyword.trim()) {
    const kw = query.value.keyword.trim().toLowerCase();
    rows = rows.filter((r) => r.deviceName.toLowerCase().includes(kw) || r.ip.includes(kw));
  }
  if (query.value.ip.trim()) {
    rows = rows.filter((r) => r.ip.includes(query.value.ip.trim()));
  }

  return rows;
});

/* 统计卡片 — 根据选中设备动态计算 */
const stats = computed<BackupStats>(() => {
  const rows = filteredRows.value;
  const totalDevices = rows.length;
  const successCount = rows.filter((r) => r.collectStatus === 'success').length;
  const failedCount = rows.filter((r) => r.collectStatus === 'failed').length;
  const overWeekCount = rows.filter((r) => !r.recentCollected).length;
  return { totalDevices, successCount, failedCount, overWeekCount };
});

/* 分页 */
const currentPage = ref(1);
const pageSize = ref(10);

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredRows.value.slice(start, start + pageSize.value);
});

watch(() => query.value, () => { currentPage.value = 1; }, { deep: true });
watch(selectedDeviceIds, () => { currentPage.value = 1; });

function resetQuery() {
  query.value = { keyword: '', ip: '', collectTimeRange: null, fetchTimeRange: null };
}

/* 执行记录 — 右侧面板 */
const logPanelCollapsed = ref(false);
const executionLogs = computed(() => {
  if (selectedDeviceIds.value.length === 0) return mockExecutionLogs;
  return mockExecutionLogs.filter((l) => selectedDeviceIds.value.includes(l.deviceId));
});

/* 设备类型图标映射 */
const deviceTypeIconMap: Record<string, any> = {
  firewall: Monitor,
  'router-switch': Connection,
  'load-balance': Sort,
  other: MoreFilled,
};

function getDeviceTypeIcon(type: string) {
  return deviceTypeIconMap[type] ?? Monitor;
}

/* 根据设备类型获取策略总数字段标签 */
function getPolicyLabel(row: DeviceBackupRow): string {
  switch (row.deviceType) {
    case 'firewall': return '安全策略';
    case 'router-switch': return 'ACL';
    case 'load-balance': return 'VS/Pool';
    default: return '策略';
  }
}

/* 跳转采集日志 */
function goToCollectLog(row: DeviceBackupRow) {
  router.push({
    name: 'device-collect-log',
    query: { deviceId: row.deviceId, deviceName: row.deviceName },
  });
}

/* 配置更新弹窗（占位） */
function openFetchUpdate(row: DeviceBackupRow) {
  ElMessage.info(`配置更新弹窗 - ${row.deviceName}（占位）`);
}

/* 配置预览 */
const previewVisible = ref(false);
const previewDevice = ref({ name: '', ip: '', time: '', config: '' });

function openConfigPreview(row: DeviceBackupRow) {
  const log = mockCollectLogs.find((l) => l.deviceId === row.deviceId && l.rawConfig);
  previewDevice.value = {
    name: row.deviceName,
    ip: row.ip,
    time: log?.collectTime ?? row.lastConfigUpdateTime,
    config: log?.rawConfig ?? '',
  };
  previewVisible.value = true;
}

/* 变更明细 */
const detailVisible = ref(false);
const detailDevice = ref({ id: '', name: '', ip: '' });

function openConfigDetail(row: DeviceBackupRow) {
  detailDevice.value = { id: row.deviceId, name: row.deviceName, ip: row.ip };
  detailVisible.value = true;
}

function onDetailPreviewConfig(deviceId: string) {
  const row = mockBackupRows.find((r) => r.deviceId === deviceId);
  if (row) openConfigPreview(row);
}

/* 删除配置 */
function handleDeleteConfig(row: DeviceBackupRow) {
  ElMessageBox.confirm(
    `确定删除设备「${row.deviceName}」的配置备份记录吗？`,
    '删除配置',
    { confirmButtonText: '确定删除', cancelButtonText: '取消', type: 'warning' },
  )
    .then(() => {
      ElMessage.success(`已删除「${row.deviceName}」配置备份（占位）`);
    })
    .catch(() => {});
}

/* 采集警告信息 */
function getCollectWarning(row: DeviceBackupRow): string {
  if (row.collectStatus === 'none') return '无配置信息，请及时上传配置文件';
  if (row.collectStatus === 'failed') return `采集失败：${row.collectFailReason || '未知原因'}`;
  if (!row.recentCollected) return '超7天未进行采集备份';
  return '';
}

function getCollectStatusColor(row: DeviceBackupRow): string {
  if (row.collectStatus === 'failed' || row.collectStatus === 'none') return '#FA3F3F';
  if (!row.recentCollected) return '#FF8B37';
  return '#4DC274';
}

/* 执行记录中的操作事件 */
function onLogPreviewConfig(log: { deviceId: string; deviceName: string }) {
  const row = mockBackupRows.find((r) => r.deviceId === log.deviceId);
  if (row) openConfigPreview(row);
}
function onLogChangeDetail(log: { deviceId: string; deviceName: string }) {
  const row = mockBackupRows.find((r) => r.deviceId === log.deviceId);
  if (row) openConfigDetail(row);
}
function onLogDeleteConfig(log: { deviceId: string; deviceName: string }) {
  const row = mockBackupRows.find((r) => r.deviceId === log.deviceId);
  if (row) handleDeleteConfig(row);
}

/* 页面说明 */
const pageDocVisible = ref(false);
function openPageDoc() { pageDocVisible.value = true; }
</script>

<template>
  <section class="device-config-backup-page">
    <PageHeader title="设备配置备份" subtitle="备份管理" variant="simple">
      <template #actions>
        <ElButton size="small" :icon="InfoFilled" @click="openPageDoc">页面说明</ElButton>
      </template>
    </PageHeader>

    <ElDialog v-model="pageDocVisible" title="页面说明" width="640px">
      <pre class="page-doc-markdown">文档建设中</pre>
    </ElDialog>

    <PageContent class="dcb-page-content">
      <DeviceTreeLayoutShell
        class="dcb-layout-root"
        storage-key="device-config-backup.tree-shell"
        :tree-width="260"
      >
        <template #tree>
          <SecurityPolicyDeviceTree
            v-model:selected-ids="selectedDeviceIds"
            title="设备"
            @selected-devices-change="onSelectedDevicesChange"
          />
        </template>

        <!-- 主内容区 + 右侧执行记录面板 -->
        <div class="dcb-body">
          <!-- 左侧内容 -->
          <div class="dcb-left">
            <!-- 统计卡片 -->
            <BackupStatCards :stats="stats" />

            <!-- 查询栏 -->
            <div class="dcb-filters">
              <ElInput v-model="query.keyword" placeholder="名称" clearable style="width: 150px" />
              <ElInput v-model="query.ip" placeholder="IP" clearable style="width: 150px" />
              <ElDatePicker
                v-model="query.collectTimeRange"
                type="daterange"
                range-separator="~"
                start-placeholder="采集时间"
                end-placeholder=""
                style="width: 230px"
                value-format="YYYY-MM-DD"
              />
              <ElDatePicker
                v-model="query.fetchTimeRange"
                type="daterange"
                range-separator="~"
                start-placeholder="配置获取时间"
                end-placeholder=""
                style="width: 230px"
                value-format="YYYY-MM-DD"
              />
              <ElButton type="primary" @click="() => {}">查询</ElButton>
              <ElButton @click="resetQuery">重置</ElButton>
            </div>

            <!-- 表格 -->
            <div class="dcb-table-area">
              <div class="policy-table-container">
                <ElTable :data="pagedRows" border height="100%">
                  <!-- 设备（名称 + IP） -->
                  <ElTableColumn label="设备" min-width="200">
                    <template #default="{ row }">
                      <div class="dcb-device-cell">
                        <div class="dcb-device-name-row">
                          <img v-if="row.deviceType === 'firewall'" :src="firewallIconUrl" class="dcb-device-logo" />
                          <ElIcon v-else class="dcb-device-icon" :size="16">
                            <component :is="getDeviceTypeIcon(row.deviceType)" />
                          </ElIcon>
                          <span class="dcb-device-name">{{ row.deviceName }}</span>
                        </div>
                        <span class="dcb-device-ip">{{ row.ip }}</span>
                      </div>
                    </template>
                  </ElTableColumn>

                  <!-- 最后采集信息 -->
                  <ElTableColumn label="最后采集信息" width="200">
                    <template #default="{ row }">
                      <div class="dcb-collect-info">
                        <ElTag
                          size="small"
                          class="dcb-fetch-tag"
                          :class="row.fetchMethod === '配置导入' ? 'dcb-fetch-tag--import' : 'dcb-fetch-tag--other'"
                          @click="openFetchUpdate(row)"
                        >
                          <span>{{ row.fetchMethod }}</span>
                          <ElIcon :size="12" class="dcb-fetch-refresh"><Refresh /></ElIcon>
                        </ElTag>
                        <div class="dcb-collect-time-row">
                          <ElTooltip
                            v-if="getCollectWarning(row)"
                            :content="getCollectWarning(row)"
                            placement="top"
                          >
                            <span class="dcb-collect-warn" :style="{ color: getCollectStatusColor(row) }">
                              <ElIcon :size="14"><WarningFilled /></ElIcon>
                            </span>
                          </ElTooltip>
                          <span v-else class="dcb-collect-ok" :style="{ color: getCollectStatusColor(row) }">●</span>
                          <span class="dcb-collect-time">{{ row.lastCollectTime || '-' }}</span>
                        </div>
                      </div>
                    </template>
                  </ElTableColumn>

                  <!-- 配置变更信息 -->
                  <ElTableColumn label="配置变更信息" width="160">
                    <template #default="{ row }">
                      <div class="dcb-change-info">
                        <ElButton link type="primary" size="small" @click="goToCollectLog(row)">
                          文件 {{ row.configFileCount }}
                        </ElButton>
                        <div class="dcb-update-row">
                          <span class="dcb-update-time">{{ row.lastConfigUpdateTime || '-' }}</span>
                          <ElButton link type="primary" size="small" class="dcb-preview-icon" title="配置预览" @click="openConfigPreview(row)">
                            <ElIcon :size="14"><View /></ElIcon>
                          </ElButton>
                        </div>
                      </div>
                    </template>
                  </ElTableColumn>

                  <!-- 采集周期 -->
                  <ElTableColumn label="采集周期" width="100">
                    <template #default="{ row }">
                      <span class="cell-line">{{ row.collectCycle }}</span>
                    </template>
                  </ElTableColumn>

                  <!-- 策略变更 -->
                  <ElTableColumn label="策略" width="140" align="center">
                    <template #default="{ row }">
                      <template v-if="row.canParse === false">
                        <span class="dcb-change-empty">-</span>
                      </template>
                      <template v-else>
                        <div class="dcb-change-total">{{ getPolicyLabel(row) }}{{ row.policyChanges.new + row.policyChanges.edit + row.policyChanges.delete }}</div>
                        <div class="dcb-change-row dcb-change-row--light">
                          <span class="dcb-change-label">新增</span><span class="dcb-change-num dcb-change-num--new" :class="{ 'dcb-change-num--zero': row.policyChanges.new === 0 }">{{ row.policyChanges.new }}</span>
                          <span class="dcb-change-label">编辑</span><span class="dcb-change-num dcb-change-num--edit" :class="{ 'dcb-change-num--zero': row.policyChanges.edit === 0 }">{{ row.policyChanges.edit }}</span>
                          <span class="dcb-change-label">删除</span><span class="dcb-change-num dcb-change-num--delete" :class="{ 'dcb-change-num--zero': row.policyChanges.delete === 0 }">{{ row.policyChanges.delete }}</span>
                        </div>
                      </template>
                    </template>
                  </ElTableColumn>

                  <!-- 策略对象变更 -->
                  <ElTableColumn label="策略对象" width="140" align="center">
                    <template #default="{ row }">
                      <template v-if="row.canParse === false">
                        <span class="dcb-change-empty">-</span>
                      </template>
                      <template v-else>
                        <div class="dcb-change-total">对象{{ row.objectChanges.new + row.objectChanges.edit + row.objectChanges.delete }}</div>
                        <div class="dcb-change-row dcb-change-row--light">
                          <span class="dcb-change-label">新增</span><span class="dcb-change-num dcb-change-num--new" :class="{ 'dcb-change-num--zero': row.objectChanges.new === 0 }">{{ row.objectChanges.new }}</span>
                          <span class="dcb-change-label">编辑</span><span class="dcb-change-num dcb-change-num--edit" :class="{ 'dcb-change-num--zero': row.objectChanges.edit === 0 }">{{ row.objectChanges.edit }}</span>
                          <span class="dcb-change-label">删除</span><span class="dcb-change-num dcb-change-num--delete" :class="{ 'dcb-change-num--zero': row.objectChanges.delete === 0 }">{{ row.objectChanges.delete }}</span>
                        </div>
                      </template>
                    </template>
                  </ElTableColumn>

                  <!-- 路由变更 -->
                  <ElTableColumn label="路由" width="140" align="center">
                    <template #default="{ row }">
                      <template v-if="row.canParse === false">
                        <span class="dcb-change-empty">-</span>
                      </template>
                      <template v-else>
                        <div class="dcb-change-total">路由{{ row.routeChanges.new + row.routeChanges.edit + row.routeChanges.delete }}</div>
                        <div class="dcb-change-row dcb-change-row--light">
                          <span class="dcb-change-label">新增</span><span class="dcb-change-num dcb-change-num--new" :class="{ 'dcb-change-num--zero': row.routeChanges.new === 0 }">{{ row.routeChanges.new }}</span>
                          <span class="dcb-change-label">编辑</span><span class="dcb-change-num dcb-change-num--edit" :class="{ 'dcb-change-num--zero': row.routeChanges.edit === 0 }">{{ row.routeChanges.edit }}</span>
                          <span class="dcb-change-label">删除</span><span class="dcb-change-num dcb-change-num--delete" :class="{ 'dcb-change-num--zero': row.routeChanges.delete === 0 }">{{ row.routeChanges.delete }}</span>
                        </div>
                      </template>
                    </template>
                  </ElTableColumn>

                  <!-- 操作 -->
                  <ElTableColumn label="操作" width="80" class-name="op-column" fixed="right">
                    <template #default="{ row }">
                      <div class="op-cell">
                        <ElButton link type="primary" size="small" title="明细" @click="openConfigDetail(row)">
                          <ElIcon :size="15"><List /></ElIcon>
                        </ElButton>
                      </div>
                    </template>
                  </ElTableColumn>
                </ElTable>
              </div>

              <div class="table-pagination">
                <ElPagination
                  v-model:current-page="currentPage"
                  v-model:page-size="pageSize"
                  background
                  layout="total, prev, pager, next, sizes"
                  :page-sizes="[10, 20, 50]"
                  :total="filteredRows.length"
                />
              </div>
            </div>
          </div>

          <!-- 右侧执行记录（可收起/展开） -->
          <ExecutionLogTimeline
            :logs="executionLogs"
            :collapsed="logPanelCollapsed"
            @update:collapsed="logPanelCollapsed = $event"
            @preview-config="onLogPreviewConfig"
            @change-detail="onLogChangeDetail"
            @delete-config="onLogDeleteConfig"
          />
        </div>
      </DeviceTreeLayoutShell>
    </PageContent>

    <!-- 配置预览弹窗 -->
    <ConfigPreviewDialog
      v-model:visible="previewVisible"
      :device-name="previewDevice.name"
      :device-ip="previewDevice.ip"
      :collect-time="previewDevice.time"
      :raw-config="previewDevice.config"
    />

    <!-- 配置明细弹窗 -->
    <ConfigDetailDialog
      v-model:visible="detailVisible"
      :device-id="detailDevice.id"
      :device-name="detailDevice.name"
      :device-ip="detailDevice.ip"
      @preview-config="onDetailPreviewConfig"
    />
  </section>
</template>

<style scoped>
.device-config-backup-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.dcb-page-content {
  flex: 1;
  min-height: 0;
}

.dcb-layout-root {
  height: 100%;
}

/* 主内容区 + 右侧面板 */
.dcb-body {
  display: flex;
  height: 100%;
  min-width: 0;
  gap: 0;
}

.dcb-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.dcb-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  flex-shrink: 0;
}

.dcb-table-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* 设备列 */
.dcb-device-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dcb-device-name-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.dcb-device-logo {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.dcb-device-icon {
  flex-shrink: 0;
  color: var(--color-text-secondary, #64748b);
}

.dcb-device-name {
  color: var(--color-text-primary, #1e293b);
}

.dcb-device-ip {
  font-size: 12px;
  color: var(--color-text-tertiary, #94a3b8);
  padding-left: 22px;
}

.dcb-fail-reason {
  display: inline-flex;
  align-items: center;
  color: #FA3F3F;
  cursor: help;
  margin-left: 4px;
}

/* 最后采集信息列 */
.dcb-collect-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dcb-fetch-tag {
  cursor: pointer;
  align-self: flex-start;
}
.dcb-fetch-tag--import {
  --el-tag-bg-color: rgba(147, 141, 183, 0.14);
  --el-tag-border-color: rgba(147, 141, 183, 0.35);
  --el-tag-text-color: #938DB7;
}
.dcb-fetch-tag--other {
  --el-tag-bg-color: rgba(97, 188, 254, 0.14);
  --el-tag-border-color: rgba(97, 188, 254, 0.35);
  --el-tag-text-color: #61BCFE;
}
.dcb-fetch-tag :deep(.el-tag__content) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
}
.dcb-fetch-refresh {
  cursor: pointer;
}

.dcb-collect-time-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.dcb-collect-warn {
  display: flex;
  align-items: center;
  cursor: help;
}

.dcb-collect-ok {
  font-size: 8px;
  line-height: 1;
}

.dcb-collect-time {
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

/* 配置变更信息 */
.dcb-change-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
}

.dcb-update-time {
  font-size: 12px;
  color: var(--color-text-tertiary, #94a3b8);
}

.dcb-update-row {
  display: flex;
  align-items: center;
  gap: 2px;
}

.dcb-preview-icon {
  padding: 0 !important;
  min-height: auto;
  line-height: 1;
}

/* 变更数字 */
.dcb-change-total {
  font-size: 12px;
  color: var(--color-text-primary, #1e293b);
  margin-bottom: 2px;
  text-align: left;
}

.dcb-change-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 0;
  white-space: nowrap;
}

.dcb-change-row--light .dcb-change-label {
  color: var(--color-text-tertiary, #94a3b8);
}

.dcb-change-label {
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

.dcb-change-num {
  font-size: 12px;
  margin-right: 6px;
}

.dcb-change-num--new { color: #4DC274; }
.dcb-change-num--edit { color: #FF8B37; }
.dcb-change-num--delete { color: #FA3F3F; }

.dcb-change-num--zero {
  color: #c0c4cc !important;
}

.dcb-change-empty {
  color: var(--color-text-tertiary, #94a3b8);
}

/* 文档弹窗 */
.page-doc-markdown {
  white-space: pre-wrap;
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-text-secondary, #64748b);
  margin: 0;
}
</style>
