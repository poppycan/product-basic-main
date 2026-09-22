<script setup lang="ts">
/**
 * 新变更 - 变更历史 页面
 *
 * 只读列表：
 * - 审批结果：审批同意（走审批）或 无需审批（直接下发）；执行状态独立字段
 * - 动作二级分类：大类·小类
 * - 操作：导出、查看详情（三段式弹窗）
 */
import { ref, computed, reactive } from 'vue'
import {
  ElButton, ElInput, ElSelect, ElOption, ElTable, ElTableColumn,
  ElTag, ElMessage, ElPopover, ElDialog,
} from 'element-plus'
import { Search, RefreshRight, Filter, Download, View, InfoFilled } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import PageContent from '@/components/PageContent.vue'
import NewChangeHeaderActions from '@/components/NewChangeHeaderActions.vue'
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue'
import {
  useNewChangeOpenManageStore,
  ALL_APPROVAL_SOURCES,
  INACTIVE_SOURCES,
  EXEC_STATUS_LABELS,
  type ChangeHistoryRecord,
  type ApprovalSource,
  type ChangeActionBig,
  type ChangeActionSmall,
} from '@/stores/newChangeOpenManage'

const store = useNewChangeOpenManageStore()

// ── 过滤：4固定字段 ──
const qSubmitTime = ref('')
const qApprovalTime = ref('')
const qNumber = ref('')
const qWorkOrderName = ref('')

// ── 更多过滤 ──
const more = reactive({
  source: '' as ApprovalSource | '',
  actionBig: '' as ChangeActionBig | '',
  actionSmall: '' as ChangeActionSmall | '',
  policyName: '',
  workOrderRemark: '',
  approvalRemark: '',
  execStatus: '' as string,
  approvalFlow: '',
})
const moreFilterVisible = ref(false)

const ACTION_BIGS: ChangeActionBig[] = ['新增', '编辑', '删除']

const ACTION_SMALLS: Record<ChangeActionBig, Array<{ value: string; label: string }>> = {
  新增: [
    { value: '策略下发（开通）', label: '策略下发（开通）' },
    { value: '策略下发（封禁）', label: '策略下发（封禁）' },
    { value: '收敛策略新增', label: '收敛策略新增' },
  ],
  编辑: [
    { value: '内容编辑', label: '内容编辑' },
    { value: '停用', label: '停用' },
    { value: '启用', label: '启用' },
    { value: '移动', label: '移动' },
    { value: '策略回收', label: '策略回收' },
  ],
  删除: [
    { value: '策略删除', label: '策略删除' },
  ],
}

function isInactiveSource(s: string): boolean {
  return INACTIVE_SOURCES.includes(s as ApprovalSource)
}

const filteredRows = computed(() => {
  return store.historyRecords.filter(r => {
    if (qSubmitTime.value && !r.submitTime.includes(qSubmitTime.value)) return false
    if (qApprovalTime.value && !r.approvalTime.includes(qApprovalTime.value)) return false
    if (qNumber.value && !r.number.includes(qNumber.value)) return false
    if (qWorkOrderName.value && !r.workOrderName.includes(qWorkOrderName.value)) return false
    if (more.source && r.source !== more.source) return false
    if (more.actionBig && r.actionBig !== more.actionBig) return false
    if (more.actionSmall && r.actionSmall !== more.actionSmall) return false
    if (more.policyName && !r.policyName.includes(more.policyName)) return false
    if (more.workOrderRemark && !r.workOrderRemark.includes(more.workOrderRemark)) return false
    if (more.approvalRemark && !r.approvalRemark.includes(more.approvalRemark)) return false
    if (more.execStatus && r.execStatus !== more.execStatus) return false
    if (more.approvalFlow && r.flowConfigName !== more.approvalFlow) return false
    return true
  })
})

const flowNameOptions = computed(() => [...new Set(store.historyRecords.map(r => r.flowConfigName).filter(Boolean))])

function resetFilters() {
  qSubmitTime.value = ''
  qApprovalTime.value = ''
  qNumber.value = ''
  qWorkOrderName.value = ''
  Object.assign(more, {
    source: '', actionBig: '', actionSmall: '', policyName: '',
    workOrderRemark: '', approvalRemark: '', execStatus: '', approvalFlow: '',
  })
}

function execStatusLabel(status: string): string {
  return (EXEC_STATUS_LABELS as Record<string, string>)[status] ?? status
}

function execTagType(status: string): 'warning' | 'success' | 'danger' {
  if (status === 'exec_success') return 'success'
  if (status === 'exec_failed') return 'danger'
  return 'warning'
}

function onExport(row: ChangeHistoryRecord) {
  ElMessage.success(`导出 ${row.number}（原型占位）`)
}

// ── 查看详情 ──
const detailVisible = ref(false)
const detailRow = ref<ChangeHistoryRecord | null>(null)

function openDetail(row: ChangeHistoryRecord) {
  detailRow.value = row
  detailVisible.value = true
}
</script>

<template>
  <section class="new-change-page">
    <PageHeader title="变更历史" subtitle="安全策略变更记录（只读）" variant="simple">
      <template #actions>
        <NewChangeHeaderActions />
        <DialogPrototypeDoc
          doc-key="new-change-change-history"
          business-short-name="新变更"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent>
      <!-- 过滤区 -->
      <div class="filter-bar">
        <ElInput v-model="qSubmitTime" placeholder="提交时间" clearable style="width:150px" size="small" />
        <ElInput v-model="qApprovalTime" placeholder="审批时间" clearable style="width:150px" size="small" />
        <ElInput v-model="qNumber" placeholder="编号" clearable style="width:160px" size="small" />
        <ElInput v-model="qWorkOrderName" placeholder="工单名称" clearable style="width:140px" size="small" />

        <ElPopover v-model:visible="moreFilterVisible" placement="bottom-start" :width="380" trigger="click">
          <template #reference>
            <ElButton :icon="Filter" circle size="small" />
          </template>
          <div class="more-filters">
            <div class="more-row">
              <label>来源</label>
              <ElSelect v-model="more.source" clearable size="small" style="flex:1">
                <ElOption v-for="s in ALL_APPROVAL_SOURCES" :key="s" :label="isInactiveSource(s) ? `${s}（暂未接入）` : s" :value="s" :disabled="isInactiveSource(s)" />
              </ElSelect>
            </div>
            <div class="more-row">
              <label>动作</label>
              <div class="action-selects">
                <ElSelect v-model="more.actionBig" clearable placeholder="大类" size="small" style="width:100px">
                  <ElOption v-for="a in ACTION_BIGS" :key="a" :label="a" :value="a" />
                </ElSelect>
                <ElSelect v-model="more.actionSmall" clearable placeholder="小类" size="small" style="width:160px" :disabled="!more.actionBig">
                  <ElOption v-for="o in (more.actionBig ? ACTION_SMALLS[more.actionBig] : [])" :key="o.value" :label="o.label" :value="o.value" />
                </ElSelect>
              </div>
            </div>
            <div class="more-row"><label>策略名称</label><ElInput v-model="more.policyName" size="small" style="flex:1" /></div>
            <div class="more-row"><label>工单备注</label><ElInput v-model="more.workOrderRemark" size="small" style="flex:1" /></div>
            <div class="more-row"><label>审批备注</label><ElInput v-model="more.approvalRemark" size="small" style="flex:1" /></div>
            <div class="more-row">
              <label>执行状态</label>
              <ElSelect v-model="more.execStatus" clearable size="small" style="flex:1">
                <ElOption v-for="(label, key) in EXEC_STATUS_LABELS" :key="key" :label="label" :value="key" />
              </ElSelect>
            </div>
            <div class="more-row">
              <label>审批流程</label>
              <ElSelect v-model="more.approvalFlow" clearable size="small" style="flex:1">
                <ElOption v-for="f in flowNameOptions" :key="f" :label="f" :value="f" />
              </ElSelect>
            </div>
          </div>
        </ElPopover>

        <ElButton :icon="Search" size="small" type="primary">查询</ElButton>
        <ElButton :icon="RefreshRight" size="small" @click="resetFilters">重置</ElButton>
      </div>

      <!-- 列表（只读） -->
      <ElTable :data="filteredRows" size="small" class="history-table" border stripe>
        <ElTableColumn prop="number" label="编号" width="170" />
        <ElTableColumn prop="workOrderName" label="工单名称" min-width="150" />
        <ElTableColumn prop="policyName" label="策略名称" min-width="220" />
        <ElTableColumn prop="source" label="来源" width="150" />
        <ElTableColumn label="动作" width="170">
          <template #default="{ row }">{{ row.actionBig }}·{{ row.actionSmall }}</template>
        </ElTableColumn>
        <ElTableColumn prop="workOrderRemark" label="工单备注" min-width="120" />
        <ElTableColumn prop="approvalResult" label="审批结果" width="100">
          <template #default="{ row }">
            <ElTag :type="row.approvalResult === '审批同意' ? 'success' : 'info'" size="small">{{ row.approvalResult }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="执行状态" width="100">
          <template #default="{ row }">
            <ElTag :type="execTagType(row.execStatus)" size="small">{{ execStatusLabel(row.execStatus) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="approvalRemark" label="审批备注" min-width="120" />
        <ElTableColumn prop="flowConfigName" label="审批流程" min-width="160" />
        <ElTableColumn prop="submitTime" label="提交时间" width="160" />
        <ElTableColumn prop="approvalTime" label="审批时间" width="160" />
        <ElTableColumn label="操作" width="130" fixed="right">
          <template #default="{ row }">
            <ElButton link size="small" :icon="Download" @click="onExport(row)">导出</ElButton>
            <ElButton link size="small" :icon="View" type="primary" @click="openDetail(row)">查看详情</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>

      <div v-if="filteredRows.length === 0" class="empty-state">
        <p>暂无变更记录</p>
      </div>
    </PageContent>

    <!-- 查看详情弹窗（三段式） -->
    <ElDialog v-model="detailVisible" title="变更详情" width="640px">
      <div v-if="detailRow" class="detail-body">
        <div class="detail-section">
          <h4>① 审批链路时间线</h4>
          <p class="detail-line">审批流程：{{ detailRow.flowConfigName }}</p>
          <p class="detail-line">审批链路：{{ detailRow.approvalChain }}</p>
          <p class="detail-line">提交时间：{{ detailRow.submitTime }}</p>
          <p class="detail-line">审批时间：{{ detailRow.approvalTime }}</p>
          <p class="detail-line">审批备注：{{ detailRow.approvalRemark || '—' }}</p>
        </div>
        <div class="detail-section">
          <h4>② 策略开通参数</h4>
          <p class="detail-line">策略名称：{{ detailRow.policyName || '—' }}</p>
          <p class="detail-line">来源：{{ detailRow.source }}</p>
          <p class="detail-line">动作：{{ detailRow.actionBig }}·{{ detailRow.actionSmall }}</p>
          <p class="detail-line">执行状态：{{ execStatusLabel(detailRow.execStatus) }}</p>
        </div>
        <div class="detail-section">
          <h4>③ 关联信息</h4>
          <p class="detail-line">编号：{{ detailRow.number }}</p>
          <p class="detail-line">工单备注：{{ detailRow.workOrderRemark || '—' }}</p>
          <p class="detail-line">设备清单：</p>
          <div class="device-list">
            <ElTag v-for="d in detailRow.deviceList" :key="d.name" size="small" :type="d.source === '路径计算' ? 'success' : 'info'">
              {{ d.name }}（{{ d.source }}）
            </ElTag>
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton size="small" @click="detailVisible = false">关闭</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.new-change-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.more-filters {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.more-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.more-row label {
  width: 70px;
  font-size: 13px;
  flex-shrink: 0;
}

.action-selects {
  display: flex;
  gap: 6px;
  flex: 1;
}

.history-table {
  width: 100%;
}

.empty-state {
  text-align: center;
  padding: 32px;
  color: var(--color-text-soft);
  font-size: 13px;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-section h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: var(--el-color-primary);
}

.detail-line {
  margin: 4px 0;
  font-size: 13px;
  line-height: 1.6;
}

.device-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}
</style>
