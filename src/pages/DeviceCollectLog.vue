<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ElButton,
  ElDatePicker,
  ElMessage,
  ElOption,
  ElPagination,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';
import { InfoFilled, ArrowLeft } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageDocDialog from '@/components/PageDocDialog.vue';
import PageContent from '@/components/PageContent.vue';
import ConfigPreviewDialog from '@/components/ConfigPreviewDialog.vue';
import { mockCollectLogs } from '@/api/mock/device-config-backup';
import type { CollectLog } from '@/types/device-config-backup';

const route = useRoute();
const router = useRouter();

const deviceId = (route.query.deviceId as string) || '';
const deviceName = (route.query.deviceName as string) || '';

/* 查询条件 */
const query = ref({
  timeRange: null as [Date, Date] | null,
  status: '' as '' | 'success' | 'failed',
});

/* 数据 */
const allLogs = computed<CollectLog[]>(() => {
  if (!deviceId) return mockCollectLogs;
  return mockCollectLogs.filter((l) => l.deviceId === deviceId);
});

const filteredLogs = computed(() => {
  let list = allLogs.value;

  if (query.value.status) {
    list = list.filter((l) => l.status === query.value.status);
  }

  return list;
});

const currentPage = ref(1);
const pageSize = ref(10);

const pagedLogs = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredLogs.value.slice(start, start + pageSize.value);
});

function resetQuery() {
  query.value = { timeRange: null, status: '' };
  currentPage.value = 1;
}

function goBack() {
  router.push({ name: 'device-config-backup' });
}

/* 配置预览 */
const previewVisible = ref(false);
const previewData = ref({ name: '', ip: '', time: '', config: '' });

function openPreview(log: CollectLog) {
  previewData.value = {
    name: log.deviceName,
    ip: '',
    time: log.collectTime,
    config: log.rawConfig ?? '',
  };
  previewVisible.value = true;
}

function downloadLog(log: CollectLog) {
  if (!log.rawConfig) {
    ElMessage.warning('该记录无配置内容');
    return;
  }
  const blob = new Blob([log.rawConfig], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${log.deviceName}_${log.collectTime.replace(/[:\s]/g, '_')}.txt`;
  link.click();
  URL.revokeObjectURL(url);
  ElMessage.success('下载中');
}
</script>

<template>
  <section class="device-collect-log-page">
    <PageHeader title="采集日志" variant="simple">
      <template #actions>
        <ElButton size="small" :icon="ArrowLeft" @click="goBack">返回备份管理</ElButton>
        <PageDocDialog
          doc-url="/docs/pages/device-collect-log.md"
          business-short-name="采集日志"
          tooltip-text="页面说明"
          button-text="页面说明"
          :circle="false"
          :trigger-icon="InfoFilled"
          aria-label="页面说明"
        />
      </template>
    </PageHeader>

    <PageContent class="device-collect-log-page__content">
      <!-- 设备信息 -->
      <div class="dcl-device-banner" v-if="deviceName">
        <span class="dcl-device-label">当前设备：</span>
        <span class="dcl-device-name">{{ deviceName }}</span>
        <span class="dcl-device-id">（{{ deviceId }}）</span>
      </div>

      <!-- 筛选 -->
      <div class="dcl-filters">
        <ElDatePicker
          v-model="query.timeRange"
          type="daterange"
          range-separator="~"
          start-placeholder="采集时间-开始"
          end-placeholder="采集时间-结束"
          style="width: 260px"
          value-format="YYYY-MM-DD"
        />
        <ElSelect v-model="query.status" placeholder="状态" clearable style="width: 120px">
          <ElOption label="成功" value="success" />
          <ElOption label="失败" value="failed" />
        </ElSelect>
        <ElButton type="primary">查询</ElButton>
        <ElButton @click="resetQuery">重置</ElButton>
      </div>

      <!-- 表格 -->
      <div class="dcl-table-area">
        <div class="policy-table-container">
          <ElTable :data="pagedLogs" border height="100%">
            <ElTableColumn label="采集时间" prop="collectTime" min-width="170" />
            <ElTableColumn label="来源" width="80">
              <template #default="{ row }">
                <ElTag :type="row.source === 'auto' ? 'info' : 'warning'" effect="plain" size="small">
                  {{ row.source === 'auto' ? '自动' : '手动' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="80">
              <template #default="{ row }">
                <ElTag :type="row.status === 'success' ? 'success' : 'danger'" effect="plain" size="small">
                  {{ row.status === 'success' ? '成功' : '失败' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="文件大小" prop="fileSize" width="100" />
            <ElTableColumn label="配置变化" width="100">
              <template #default="{ row }">
                <span v-if="row.source === 'manual'" style="color: var(--color-text-tertiary, #94a3b8)">强制存储</span>
                <ElTag v-else :type="row.hasChanged ? 'success' : 'info'" effect="plain" size="small">
                  {{ row.hasChanged ? '有变化' : '无变化' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="140" class-name="op-column">
              <template #default="{ row }">
                <div class="op-cell">
                  <ElButton link type="primary" size="small" @click="openPreview(row)">查看</ElButton>
                  <ElButton link type="primary" size="small" @click="downloadLog(row)">下载</ElButton>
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
            :total="filteredLogs.length"
          />
        </div>
      </div>
    </PageContent>

    <!-- 配置预览 -->
    <ConfigPreviewDialog
      v-model:visible="previewVisible"
      :device-name="previewData.name"
      :device-ip="previewData.ip"
      :collect-time="previewData.time"
      :raw-config="previewData.config"
    />
  </section>
</template>

<style scoped>
.device-collect-log-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.device-collect-log-page__content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.dcl-device-banner {
  padding: 8px 12px;
  background: var(--color-surface-secondary, #f8fafc);
  border-radius: 6px;
  margin-bottom: 12px;
  font-size: 13px;
  flex-shrink: 0;
}

.dcl-device-label {
  color: var(--color-text-secondary, #64748b);
}

.dcl-device-name {
  font-weight: 600;
  color: var(--color-text-primary, #1e293b);
}

.dcl-device-id {
  color: var(--color-text-tertiary, #94a3b8);
  font-size: 12px;
}

.dcl-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  flex-shrink: 0;
}

.dcl-table-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
