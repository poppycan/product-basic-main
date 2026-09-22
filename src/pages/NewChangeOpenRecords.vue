<script setup lang="ts">
/**
 * 新变更 - 开通记录 页面（增强版）
 *
 * - 数据源：开通管理记录（仅分析触发），无新建、无导入
 * - 新增"设备来源"列
 * - 新增"下发NAT>"快捷操作
 * - 操作矩阵按状态：仅分析(查看/下发/删除，调整在查看弹窗内) | 待审批(撤销审批)
 *   | 审批拒绝(重新提交/删除) | 待下发(执行下发/取消执行) | 已撤销(重新提交/删除)
 *   | 下发失败(重试) | 下发成功(回撤) | 已取消(删除)
 */
import { ref, computed, reactive, onMounted, onUnmounted } from 'vue'
import {
  ElButton, ElInput, ElSelect, ElOption, ElTable, ElTableColumn,
  ElTag, ElMessage, ElMessageBox, ElPopover, ElDialog, ElRadio, ElRadioGroup,
} from 'element-plus'
import { Search, RefreshRight, Filter, InfoFilled } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import PageContent from '@/components/PageContent.vue'
import NewChangeHeaderActions from '@/components/NewChangeHeaderActions.vue'
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue'
import NewChangeOpenViewDialog from '@/components/NewChangeOpenViewDialog.vue'
import {
  useNewChangeOpenManageStore,
  OPEN_STATUS_LABELS,
  type OpenManageRecord,
  type OpenManageStatus,
} from '@/stores/newChangeOpenManage'

const store = useNewChangeOpenManageStore()

// ── 状态统计 ──
type StatFilter = 'all' | OpenManageStatus
const statFilter = ref<StatFilter>('all')

const statCounts = computed(() => {
  const all = store.openRecords.length
  const byStatus = (s: OpenManageStatus) => store.openRecords.filter(r => r.status === s).length
  return {
    all,
    analyzed: byStatus('analyzed'),
    pending_approval: byStatus('pending_approval'),
    approval_agreed: byStatus('approval_agreed'),
    deploy_failed: byStatus('deploy_failed'),
    deployed: byStatus('deployed'),
  }
})

// ── 过滤 ──
const qDeviceName = ref('')
const qPolicyName = ref('')
const qSrcIp = ref('')
const qKeyword = ref('')
const more = reactive({ dstIp: '', service: '', remark: '' })
const moreFilterVisible = ref(false)

const filteredRows = computed(() => {
  return store.openRecords.filter(row => {
    if (statFilter.value !== 'all' && row.status !== statFilter.value) return false
    if (qDeviceName.value && !row.targetDevices.some(d => d.deviceName.includes(qDeviceName.value))) return false
    if (qPolicyName.value && !row.targetDevices.some(d => d.policyName.includes(qPolicyName.value))) return false
    if (qSrcIp.value && !row.targetDevices.some(d => d.srcIp.includes(qSrcIp.value))) return false
    if (qKeyword.value && !row.inputText.includes(qKeyword.value)) return false
    if (more.dstIp && !row.targetDevices.some(d => d.dstIp.includes(more.dstIp))) return false
    if (more.service && !row.targetDevices.some(d => d.service.includes(more.service))) return false
    return true
  })
})

function resetFilters() {
  qDeviceName.value = ''
  qPolicyName.value = ''
  qSrcIp.value = ''
  qKeyword.value = ''
  more.dstIp = ''
  more.service = ''
  more.remark = ''
}

// ═════════ 操作 ═════════

// ── 下发弹窗 ──
const issuanceVisible = ref(false)
const issuanceTarget = ref<OpenManageRecord | null>(null)
const issuanceNeedApproval = ref<'required' | 'none'>('required')
const issuanceExpectedTime = ref('')
const issuanceFlowId = ref('')
/** 无需审批时的执行方式：立即下发 / 定时下发 */
const issuanceMode = ref<'immediate' | 'scheduled'>('immediate')
/** 定时下发时间（无需审批） */
const issuanceScheduleTime = ref('')

function openIssuance(row: OpenManageRecord) {
  issuanceTarget.value = row
  issuanceNeedApproval.value = 'required'
  issuanceExpectedTime.value = ''
  issuanceMode.value = 'immediate'
  issuanceScheduleTime.value = ''
  const defaultFlow = store.getDefaultFlow('策略开通（新）')
  issuanceFlowId.value = defaultFlow?.id ?? ''
  if (!defaultFlow) {
    ElMessage.warning('当前来源无启用中的审批流程，请先在"配置管理"中配置')
    return
  }
  issuanceVisible.value = true
}

const availableFlows = computed(() => store.getEnabledFlows('策略开通（新）'))

const currentFlow = computed(() => availableFlows.value.find(f => f.id === issuanceFlowId.value) ?? null)

/** 人工审批步骤数（审批节点不再卡时间，仅展示流程步骤数） */
const estimatedHours = computed(() => {
  if (!currentFlow.value) return 0
  return currentFlow.value.steps.filter(s => s.nodeType === '人工审批').length
})

const estimatedWarning = computed(() => '')

function confirmIssuance() {
  if (!issuanceTarget.value) return
  if (issuanceNeedApproval.value === 'required') {
    if (!issuanceExpectedTime.value.trim()) {
      ElMessage.warning('请选择期望下发时间')
      return
    }
    if (!issuanceFlowId.value) {
      ElMessage.warning('请选择审批流程')
      return
    }
    store.submitForApproval(issuanceTarget.value.id, issuanceFlowId.value, issuanceExpectedTime.value)
    ElMessage.success('已提交审批')
  } else {
    // 无需审批：立即下发 / 定时下发（到期自动执行），均进入变更历史
    if (issuanceMode.value === 'scheduled') {
      if (!issuanceScheduleTime.value.trim()) {
        ElMessage.warning('请选择定时下发时间')
        return
      }
      const result = store.scheduleDirectDeploy(issuanceTarget.value.id, issuanceScheduleTime.value.trim())
      if (!result.ok) {
        ElMessage.warning(result.reason)
        return
      }
      ElMessage.success(`已创建定时下发，将于 ${issuanceScheduleTime.value} 自动执行`)
    } else {
      store.directDeploy(issuanceTarget.value.id, true)
      ElMessage.success('已下发')
    }
  }
  issuanceVisible.value = false
  issuanceTarget.value = null
}

// ── 撤销审批（撤回/取消统一） ──
function withdrawRow(row: OpenManageRecord) {
  void ElMessageBox.confirm('撤销后审批人的待办中将不再显示该工单，可重新提交。确认撤销审批？', '撤销审批', {
    type: 'warning',
    confirmButtonText: '确认撤销',
    cancelButtonText: '再想想',
  }).then(() => {
    const result = store.withdrawApproval(row.id)
    if (result.ok) ElMessage.success('已撤销，工单状态变为已撤销')
    else ElMessage.warning(result.reason)
  }).catch(() => {})
}

// ── 取消执行 ──
function cancelExecution(row: OpenManageRecord) {
  void ElMessageBox.confirm('取消执行后该工单将回到"仅分析"状态，已产生的变更历史记录将被清理。确认取消执行？', '取消执行', {
    type: 'warning',
    confirmButtonText: '确认取消',
    cancelButtonText: '再想想',
  }).then(() => {
    const result = store.cancelExecution(row.id)
    if (result.ok) ElMessage.success('已取消执行')
    else ElMessage.warning(result.reason)
  }).catch(() => {})
}

// ── 删除（仅"仅分析"/"已取消"） ──
function removeRecord(row: OpenManageRecord) {
  ElMessageBox.confirm('删除后记录不可恢复。确认删除？', '确认删除', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
    .then(() => {
      const result = store.removeAnalyzedRecord(row.id)
      if (result.ok) ElMessage.success('已删除')
      else ElMessage.warning(result.reason)
    })
    .catch(() => {})
}

// ── 执行下发 ──
function executeDeploy(row: OpenManageRecord, success: boolean) {
  const result = store.executeDeploy(row.id, success, success ? '' : '模拟失败：设备连接超时')
  if (result.ok) ElMessage.success(success ? '下发成功' : '下发失败，可重试')
  else ElMessage.warning(result.reason)
}

// ── 回撤（走工单：生成 删除·策略开通回撤 审批工单，执行完成后原记录置“已取消”）──
function rollback(row: OpenManageRecord) {
  void ElMessageBox.confirm(
    '回撤将生成一条「删除·策略开通回撤」审批工单，审批通过并执行后原策略显示为已取消。确认发起回撤？',
    '回撤策略',
    { type: 'warning', confirmButtonText: '确认回撤', cancelButtonText: '取消' },
  ).then(() => {
    const result = store.createRollbackWorkOrder(row.id)
    if (result.ok) ElMessage.success('已生成回撤审批工单，可前往变更审批处理')
    else ElMessage.warning(result.reason)
  }).catch(() => {})
}

// ── 下发NAT> ──
function goNatOpen(row: OpenManageRecord) {
  const device = row.targetDevices.find(d => d.natMissing)
  if (!device) return
  const params = new URLSearchParams()
  params.set('srcIp', row.session.sourceIp)
  params.set('destIp', row.session.destIp)
  params.set('natType', device.natMissing?.includes('SNAT') ? 'SNAT' : 'DNAT')
  window.open(`/new-change/nat-open?${params.toString()}`, '_blank')
}

function statusLabel(status: OpenManageStatus): string {
  return OPEN_STATUS_LABELS[status] ?? status
}

function statusTagType(status: OpenManageStatus): 'warning' | 'success' | 'danger' | 'info' {
  const map: Record<OpenManageStatus, 'warning' | 'success' | 'danger' | 'info'> = {
    analyzed: 'info',
    pending_approval: 'warning',
    approval_rejected: 'danger',
    approval_agreed: 'success',
    pending_deploy: 'info',
    executing: 'warning',
    deployed: 'success',
    deploy_failed: 'danger',
    cancelled: 'info',
    withdrawn: 'info',
    timeout_returned: 'info',
  }
  return map[status] ?? 'info'
}

// ── 查看弹窗 ──
const viewVisible = ref(false)
const viewRecord = ref<OpenManageRecord | null>(null)

function openViewRecord(row: OpenManageRecord) {
  viewRecord.value = row
  viewVisible.value = true
}

// ── 来源（同变更审批口径：记录字段优先，回退流程来源） ──
function rowSource(row: OpenManageRecord): string {
  const flow = row.flowConfigId ? store.flowConfigs.find(f => f.id === row.flowConfigId) : undefined
  return row.source ?? flow?.source ?? ''
}

// ── 手动结束 ──
function manualEndRecord(row: OpenManageRecord) {
  if (row.status === 'cancelled') {
    ElMessage.info('该记录已结束')
    return
  }
  void ElMessageBox.confirm('确定手动结束当前策略？', '手动结束', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消',
  }).then(() => {
    store.updateRecordStatus(row.id, 'cancelled')
    ElMessage.success('已手动结束')
  }).catch(() => {})
}

// ── 已退回（审批超时）：重新提交审批 ──
function resubmitRow(row: OpenManageRecord) {
  const result = store.resubmitForApproval(row.id)
  if (result.ok) ElMessage.success('已重新提交审批')
  else ElMessage.warning(result.reason)
}

// ── 生命周期：定时下发/审批超时巡检 ──
let scheduledTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  store.checkScheduledDeploys()
  store.checkTimeouts()
  scheduledTimer = setInterval(() => {
    store.checkScheduledDeploys()
    store.checkTimeouts()
  }, 60 * 1000)
})

onUnmounted(() => {
  if (scheduledTimer) clearInterval(scheduledTimer)
})
</script>

<template>
  <section class="new-change-page">
    <PageHeader title="开通记录" subtitle="新变更策略开通记录管理" variant="simple">
      <template #actions>
        <NewChangeHeaderActions />
        <DialogPrototypeDoc
          doc-key="new-change-open-records"
          business-short-name="新变更"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent>
      <!-- 状态统计 -->
      <div class="stat-bar">
        <ElTag :type="statFilter === 'all' ? 'primary' : 'info'" :effect="statFilter === 'all' ? 'dark' : 'plain'" size="large" class="stat-tag" @click="statFilter = 'all'">
          全部({{ statCounts.all }})
        </ElTag>
        <ElTag :type="statFilter === 'analyzed' ? 'info' : 'info'" :effect="statFilter === 'analyzed' ? 'dark' : 'plain'" size="large" class="stat-tag" @click="statFilter = 'analyzed'">
          仅分析({{ statCounts.analyzed }})
        </ElTag>
        <ElTag :type="statFilter === 'pending_approval' ? 'warning' : 'info'" :effect="statFilter === 'pending_approval' ? 'dark' : 'plain'" size="large" class="stat-tag" @click="statFilter = 'pending_approval'">
          待审批({{ statCounts.pending_approval }})
        </ElTag>
        <ElTag :type="statFilter === 'approval_agreed' ? 'success' : 'info'" :effect="statFilter === 'approval_agreed' ? 'dark' : 'plain'" size="large" class="stat-tag" @click="statFilter = 'approval_agreed'">
          待执行({{ statCounts.approval_agreed }})
        </ElTag>
        <ElTag :type="statFilter === 'deploy_failed' ? 'danger' : 'info'" :effect="statFilter === 'deploy_failed' ? 'dark' : 'plain'" size="large" class="stat-tag" @click="statFilter = 'deploy_failed'">
          下发失败({{ statCounts.deploy_failed }})
        </ElTag>
        <ElTag :type="statFilter === 'deployed' ? 'success' : 'info'" :effect="statFilter === 'deployed' ? 'dark' : 'plain'" size="large" class="stat-tag" @click="statFilter = 'deployed'">
          下发成功({{ statCounts.deployed }})
        </ElTag>
      </div>

      <!-- 过滤区 -->
      <div class="filter-bar">
        <ElInput v-model="qDeviceName" placeholder="设备名称" clearable style="width:140px" size="small" />
        <ElInput v-model="qPolicyName" placeholder="策略名称" clearable style="width:160px" size="small" />
        <ElInput v-model="qSrcIp" placeholder="源IP" clearable style="width:130px" size="small" />
        <ElInput v-model="qKeyword" placeholder="关键字" clearable style="width:120px" size="small" />

        <ElPopover v-model:visible="moreFilterVisible" placement="bottom-start" :width="300" trigger="click">
          <template #reference>
            <ElButton :icon="Filter" circle size="small" />
          </template>
          <div class="more-filters">
            <div class="more-row"><label>目的IP</label><ElInput v-model="more.dstIp" size="small" /></div>
            <div class="more-row"><label>服务</label><ElInput v-model="more.service" size="small" /></div>
            <div class="more-row"><label>备注</label><ElInput v-model="more.remark" size="small" /></div>
          </div>
        </ElPopover>

        <ElButton :icon="Search" size="small" type="primary">查询</ElButton>
        <ElButton :icon="RefreshRight" size="small" @click="resetFilters">重置</ElButton>
      </div>

      <!-- 列表 -->
      <ElTable :data="filteredRows" size="small" class="records-table" border stripe>
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag
              :type="statusTagType(row.status)"
              size="small"
              :class="{ 'status-tag--timeout-returned': row.status === 'timeout_returned' }"
            >{{ statusLabel(row.status) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="策略名称" min-width="200">
          <template #default="{ row }">{{ row.targetDevices[0]?.policyName ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="来源" width="140">
          <template #default="{ row }">{{ rowSource(row) }}</template>
        </ElTableColumn>
        <ElTableColumn label="源" min-width="110">
          <template #default="{ row }">{{ row.targetDevices[0]?.srcIp ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="目的" min-width="110">
          <template #default="{ row }">{{ row.targetDevices[0]?.dstIp ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="服务" min-width="90">
          <template #default="{ row }">{{ row.targetDevices[0]?.service ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn prop="orderNumber" label="工单" width="150" />
        <ElTableColumn label="审批时间" width="160">
          <template #default="{ row }">{{ row.lastApprovedAt ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="下发时间" width="160">
          <template #default="{ row }">{{ row.deployedAt ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="回撤时间" width="160">
          <template #default="{ row }">{{ row.rollbackAt ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn prop="analyzedAt" label="分析时间" width="160" />
        <ElTableColumn label="审批流程" width="160">
          <template #default="{ row }">{{ row.flowConfigName ?? '' }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <div class="op-cell">
              <ElButton link size="small" @click="openViewRecord(row)">查看</ElButton>
              <!-- 仅分析 -->
              <template v-if="row.status === 'analyzed'">
                <ElButton link size="small" type="primary" @click="openIssuance(row)">下发</ElButton>
                <ElButton link size="small" type="danger" @click="removeRecord(row)">删除</ElButton>
                <ElButton v-if="row.targetDevices.some((d: { natMissing?: string | null }) => d.natMissing)" link size="small" type="warning" @click="goNatOpen(row)">
                  下发NAT&gt;
                </ElButton>
              </template>
              <!-- 待审批 -->
              <template v-else-if="row.status === 'pending_approval'">
                <ElButton link size="small" type="warning" @click="withdrawRow(row)">撤销审批</ElButton>
              </template>
              <!-- 审批拒绝 -->
              <template v-else-if="row.status === 'approval_rejected'">
                <ElButton link size="small" type="primary" @click="openIssuance(row)">重新提交</ElButton>
                <ElButton link size="small" type="danger" @click="removeRecord(row)">删除</ElButton>
              </template>
              <!-- 待执行 -->
              <template v-else-if="row.status === 'approval_agreed' || row.status === 'pending_deploy'">
                <ElButton link size="small" type="success" @click="executeDeploy(row, true)">执行下发</ElButton>
                <ElButton link size="small" type="warning" @click="cancelExecution(row)">取消执行</ElButton>
              </template>
              <!-- 下发失败 -->
              <template v-else-if="row.status === 'deploy_failed'">
                <ElButton link size="small" type="success" @click="executeDeploy(row, true)">重试下发</ElButton>
              </template>
              <!-- 下发成功 -->
              <template v-else-if="row.status === 'deployed'">
                <ElButton link size="small" type="warning" @click="rollback(row)">回撤</ElButton>
              </template>
              <!-- 已取消 -->
              <template v-else-if="row.status === 'cancelled'">
                <ElButton link size="small" type="danger" @click="removeRecord(row)">删除</ElButton>
              </template>
              <!-- 已撤销 -->
              <template v-else-if="row.status === 'withdrawn'">
                <ElButton link size="small" type="primary" @click="openIssuance(row)">重新提交</ElButton>
                <ElButton link size="small" type="danger" @click="removeRecord(row)">删除</ElButton>
              </template>
              <!-- 已退回（审批超时系统退回） -->
              <template v-else-if="row.status === 'timeout_returned'">
                <ElButton link size="small" type="primary" @click="resubmitRow(row)">重新提交</ElButton>
                <ElButton link size="small" type="danger" @click="removeRecord(row)">删除</ElButton>
              </template>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>

      <div v-if="filteredRows.length === 0" class="empty-state">
        <p>暂无开通记录（分析触发后自动生成）</p>
      </div>
    </PageContent>

    <!-- 下发配置弹窗 -->
    <ElDialog v-model="issuanceVisible" title="下发配置" width="520px">
      <div class="issuance-form">
        <div class="issuance-row">
          <label>下发方式：</label>
          <ElRadioGroup v-model="issuanceNeedApproval">
            <ElRadio value="required">需审批</ElRadio>
            <ElRadio value="none">无需审批</ElRadio>
          </ElRadioGroup>
        </div>

        <template v-if="issuanceNeedApproval === 'required'">
          <div class="issuance-row">
            <label>审批流程：</label>
            <ElSelect v-model="issuanceFlowId" style="width:260px" size="small">
              <ElOption v-for="f in availableFlows" :key="f.id" :label="f.isDefault ? `${f.name}（默认）` : f.name" :value="f.id" />
            </ElSelect>
          </div>
          <div class="issuance-row">
            <label>期望下发时间：</label>
            <ElInput v-model="issuanceExpectedTime" type="datetime-local" style="width:220px" size="small" />
          </div>
          <div v-if="estimatedHours > 0" class="issuance-row">
            <label>审批步骤：</label>
            <span class="text-soft">共 {{ estimatedHours }} 个人工审批步骤</span>
          </div>
          <div v-if="estimatedWarning" class="issuance-warning">
            ⚠️ {{ estimatedWarning }}
          </div>
        </template>

        <template v-else>
          <div class="issuance-row">
            <label>执行方式：</label>
            <ElRadioGroup v-model="issuanceMode">
              <ElRadio value="immediate">立即下发</ElRadio>
              <ElRadio value="scheduled">定时下发</ElRadio>
            </ElRadioGroup>
          </div>
          <div v-if="issuanceMode === 'scheduled'" class="issuance-row">
            <label>定时下发时间：</label>
            <ElInput v-model="issuanceScheduleTime" type="datetime-local" style="width:220px" size="small" />
          </div>
          <div v-else class="issuance-row">
            <label></label>
            <span class="text-soft">立即下发（无需审批，进入变更历史）</span>
          </div>
        </template>
      </div>
      <template #footer>
        <ElButton size="small" @click="issuanceVisible = false">取消</ElButton>
        <ElButton size="small" type="primary" @click="confirmIssuance">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 查看弹窗（复刻旧版策略开通「查看」逻辑） -->
    <NewChangeOpenViewDialog
      v-model="viewVisible"
      :record="viewRecord"
      @issuance="openIssuance"
      @rollback="rollback"
      @manual-end="manualEndRecord"
    />
  </section>
</template>

<style scoped>
.new-change-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.stat-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.stat-tag {
  cursor: pointer;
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
  width: 60px;
  font-size: 13px;
  flex-shrink: 0;
}

.records-table {
  width: 100%;
}

.device-source-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}

.op-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}

.empty-state {
  text-align: center;
  padding: 32px;
  color: var(--color-text-soft);
  font-size: 13px;
}

.issuance-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.issuance-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.issuance-row label {
  font-size: 13px;
  font-weight: 500;
  flex-shrink: 0;
  width: 110px;
}

.issuance-warning {
  font-size: 12px;
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
  padding: 6px 10px;
  border-radius: 6px;
}

.text-soft {
  color: var(--color-text-soft);
}
</style>
