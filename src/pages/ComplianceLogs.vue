<script setup lang="ts">
import { computed, ref } from 'vue';
import { InfoFilled } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import ComplianceReportDialog from '@/components/ComplianceReportDialog.vue';
import { mockComplianceRunLogs } from '@/api/mock/compliance-analysis';
import type { ComplianceRunLog, ComplianceTrigger } from '@/types/compliance-analysis';

const qTask = ref('');
const qDevice = ref('');
const qTrigger = ref<'' | ComplianceTrigger>('');
const qStatus = ref<'' | 'success' | 'failed'>('');

const TRIGGER_LABEL: Record<ComplianceTrigger, string> = {
  manual: '手动',
  change: '变更触发',
  scheduled: '定时',
};

function triggerLabel(trigger: string): string {
  return (TRIGGER_LABEL as Record<string, string>)[trigger] ?? trigger;
}

const filteredAll = computed<ComplianceRunLog[]>(() =>
  mockComplianceRunLogs.filter((row) => {
    if (qTask.value.trim() && !row.taskName.includes(qTask.value.trim())) return false;
    if (qDevice.value.trim() && !row.device.includes(qDevice.value.trim())) return false;
    if (qTrigger.value && row.trigger !== qTrigger.value) return false;
    if (qStatus.value && row.status !== qStatus.value) return false;
    return true;
  }),
);

const currentPage = ref(1);
const pageSize = ref(20);
const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredAll.value.slice(start, start + pageSize.value);
});

function applyQuery() {
  currentPage.value = 1;
}
function resetQuery() {
  qTask.value = '';
  qDevice.value = '';
  qTrigger.value = '';
  qStatus.value = '';
  currentPage.value = 1;
}

const detailVisible = ref(false);
const detailLog = ref<ComplianceRunLog | null>(null);

function openDetail(row: ComplianceRunLog) {
  detailLog.value = row;
  detailVisible.value = true;
}

function viewReport() {
  if (!detailLog.value) return;
  reportDevice.value = { deviceName: detailLog.value.device };
  reportVisible.value = true;
}

const reportVisible = ref(false);
const reportDevice = ref<{ deviceName: string }>({ deviceName: '' });
</script>

<template>
  <section class="compliance-log-page">
    <PageHeader title="合规分析日志" subtitle="合规分析执行记录" variant="simple">
      <template #actions>
        <DialogPrototypeDoc
          doc-url="/docs/pages/compliance-analysis/logs.md"
          business-short-name="合规分析日志"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent class="cl-page-content">
      <!-- 查询栏 -->
      <div class="cl-filters">
        <ElInput v-model="qTask" placeholder="任务名" clearable style="width: 180px" />
        <ElInput v-model="qDevice" placeholder="设备" clearable style="width: 160px" />
        <ElSelect v-model="qTrigger" placeholder="触发方式" clearable style="width: 130px">
          <ElOption value="" label="全部" />
          <ElOption value="manual" label="手动" />
          <ElOption value="change" label="变更触发" />
          <ElOption value="scheduled" label="定时" />
        </ElSelect>
        <ElSelect v-model="qStatus" placeholder="状态" clearable style="width: 120px">
          <ElOption value="" label="全部" />
          <ElOption value="success" label="成功" />
          <ElOption value="failed" label="失败" />
        </ElSelect>
        <ElButton type="primary" @click="applyQuery">查询</ElButton>
        <ElButton @click="resetQuery">重置</ElButton>
      </div>

      <!-- 表格 -->
      <div class="policy-table-container">
        <ElTable :data="pagedRows" border height="100%">
          <ElTableColumn prop="time" label="时间" width="170" />
          <ElTableColumn prop="taskName" label="任务" min-width="160" show-overflow-tooltip />
          <ElTableColumn label="触发方式" width="100" align="center">
            <template #default="{ row }">{{ triggerLabel(row.trigger) }}</template>
          </ElTableColumn>
          <ElTableColumn prop="device" label="设备" width="120" />
          <ElTableColumn prop="policyTotal" label="策略数" width="90" align="center" />
          <ElTableColumn prop="violationCount" label="违规数" width="90" align="center" />
          <ElTableColumn label="状态" width="90" align="center">
            <template #default="{ row }">
              <ElTag
                :type="row.status === 'success' ? 'success' : 'danger'"
                size="small"
                effect="light"
              >
                {{ row.status === 'success' ? '成功' : '失败' }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="duration" label="耗时" width="90" align="center" />
          <ElTableColumn label="操作" width="80" class-name="op-column" fixed="right">
            <template #default="{ row }">
              <div class="op-cell">
                <ElButton link type="primary" size="small" @click="openDetail(row)">详情</ElButton>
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
          :total="filteredAll.length"
        />
      </div>
    </PageContent>

    <!-- 详情弹窗 -->
    <ElDialog v-model="detailVisible" title="日志详情" width="520px">
      <div v-if="detailLog" class="cl-detail">
        <div class="cl-detail__row">
          <span class="cl-detail__label">任务</span>{{ detailLog.taskName }}
        </div>
        <div class="cl-detail__row">
          <span class="cl-detail__label">设备</span>{{ detailLog.device }}
        </div>
        <div class="cl-detail__row">
          <span class="cl-detail__label">触发方式</span>{{ TRIGGER_LABEL[detailLog.trigger] }}
        </div>
        <div class="cl-detail__row">
          <span class="cl-detail__label">执行耗时</span>{{ detailLog.duration }}
        </div>
        <div class="cl-detail__row">
          <span class="cl-detail__label">策略数</span>{{ detailLog.policyTotal }}
        </div>
        <div class="cl-detail__row">
          <span class="cl-detail__label">违规数</span>{{ detailLog.violationCount }}
        </div>
        <div v-if="detailLog.failReason" class="cl-detail__row">
          <span class="cl-detail__label">失败原因</span>
          <span class="cl-detail__fail">{{ detailLog.failReason }}</span>
        </div>
      </div>
      <template #footer>
        <ElButton @click="detailVisible = false">关闭</ElButton>
        <ElButton v-if="detailLog?.status === 'success'" type="primary" @click="viewReport"
          >查看报告</ElButton
        >
      </template>
    </ElDialog>

    <ComplianceReportDialog v-model="reportVisible" :device="reportDevice" />
  </section>
</template>

<style scoped>
.compliance-log-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.cl-page-content {
  padding: 16px;
}

.cl-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.cl-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cl-detail__row {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.cl-detail__label {
  display: inline-block;
  width: 80px;
  color: var(--el-text-color-secondary);
}

.cl-detail__fail {
  color: var(--el-color-danger);
}
</style>
