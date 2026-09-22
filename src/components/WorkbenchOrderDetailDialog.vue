<script setup lang="ts">
/**
 * 工作台 - 工单详情弹窗
 *
 * 布局：左栏（上=工单基础信息，下=工单详情/策略信息表格，占大部分宽度）
 *       右栏（窄栏：工单流时间线 + 底部操作按钮回显）
 * 工单流节点样式（参考图）：左侧竖向线 + 圆形图标（完成=绿圆白勾、进行中=绿时钟、
 * 未开始=灰勾），节点内容为浅蓝卡片（人名加粗 + 备注框），右上角时间戳。
 */
import { computed } from 'vue'
import {
  ElDialog, ElDescriptions, ElDescriptionsItem, ElTable, ElTableColumn, ElButton, ElIcon, ElTag,
} from 'element-plus'
import {
  CircleCheckFilled, CircleCloseFilled, WarningFilled, Clock, CircleCheck,
} from '@element-plus/icons-vue'
import {
  useNewChangeOpenManageStore,
  OPEN_STATUS_LABELS,
  EXPECT_IMPENDING_MINUTES,
  parseDateTime,
  type OpenManageRecord,
  type WorkflowEventType,
} from '@/stores/newChangeOpenManage'

const props = defineProps<{
  modelValue: boolean
  record: OpenManageRecord | null
  /** 底部回显的操作按钮（来自列表操作列） */
  actions?: Array<{ label: string; type: 'primary' | 'warning' | 'danger' | 'success'; run: () => void }>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const store = useNewChangeOpenManageStore()

type NodeState = 'done' | 'active' | 'wait'
type NodeVariant = 'success' | 'danger' | 'warning'

interface FlowNode {
  key: string
  /** 阶段名：提交/安全审批/审批同意/待下发/下发成功… */
  stage: string
  time?: string
  actor?: string
  remark?: string
  state: NodeState
  variant: NodeVariant
}

function eventVariant(type: WorkflowEventType): NodeVariant {
  switch (type) {
    case 'reject':
    case 'return':
    case 'fail':
      return 'danger'
    case 'withdraw':
    case 'resubmit':
    case 'cancel-exec':
      return 'warning'
    default:
      return 'success'
  }
}

/** 事件 action 如 "安全审批 — 通过" → 阶段名 "安全审批" */
function stageOf(action: string): string {
  return action.split(' — ')[0] ?? action
}

const statusText = computed(() => {
  const r = props.record
  if (!r) return '—'
  return (OPEN_STATUS_LABELS as Record<string, string>)[r.status] ?? r.status
})

/** 工单状态标签颜色 */
const statusTagType = computed<'warning' | 'success' | 'danger' | 'info'>(() => {
  const r = props.record
  if (!r) return 'info'
  const map: Record<string, 'warning' | 'success' | 'danger' | 'info'> = {
    analyzed: 'info',
    pending_approval: 'warning',
    approval_rejected: 'danger',
    approval_agreed: 'success',
    pending_deploy: 'warning',
    executing: 'warning',
    deployed: 'success',
    deploy_failed: 'danger',
    cancelled: 'info',
    withdrawn: 'info',
  }
  return map[r.status] ?? 'info'
})

const currentStepText = computed(() => {
  const r = props.record
  if (!r) return '—'
  const flow = r.flowConfigId ? store.flowConfigs.find(f => f.id === r.flowConfigId) : undefined
  const progress = r.approvalProgress
  if (!flow || !progress) return '—'
  const total = flow.steps.length
  const idx = progress.currentStepIndex
  if (idx >= total) return `已完成（${total} 步）`
  const step = flow.steps[idx]
  if (!step) return `已完成（${total} 步）`
  return `步骤 ${idx + 1}/${total}：${step.name}`
})

const portProtocol = computed(() => {
  const s = props.record?.session
  if (!s) return '—'
  return `${s.protocol}_${s.port}`
})

/** 服务字段：服务对象 + 协议端口（逗号隔开，如 https，TCP_443） */
function serviceText(row: OpenManageRecord['targetDevices'][number]): string {
  return [row.serviceObject, portProtocol.value === '—' ? '' : portProtocol.value].filter(Boolean).join('，')
}

/** 时间短格式拆分为日期/时间两行：08-20 12:04 → { d: '08-20', t: '12:04' } */
function timeParts(text: string): { d: string; t: string } | null {
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/)
  if (!m) return null
  return { d: `${m[2]}-${m[3]}`, t: `${m[4]}:${m[5]}` }
}

/** 参与期望时间判定的状态：未成功完结且未取消 */
const EXPECT_STATUSES = ['pending_approval', 'approval_agreed', 'pending_deploy', 'executing', 'deploy_failed']

/** 当前节点超时标签（距期望下发时间口径） */
function expectTag(r: OpenManageRecord): { type: 'danger' | 'warning'; text: string } | null {
  if (!r.expectedIssueAt || !EXPECT_STATUSES.includes(r.status)) return null
  const deadline = parseDateTime(r.expectedIssueAt)
  if (Number.isNaN(deadline)) return null
  const diffMs = Date.now() - deadline
  if (diffMs > 0) return { type: 'danger', text: `已超时（${Math.max(1, Math.ceil(diffMs / 60000))}分钟）` }
  const leftMs = -diffMs
  if (leftMs <= EXPECT_IMPENDING_MINUTES * 60000) {
    return { type: 'warning', text: `即将超时（${Math.max(1, Math.ceil(leftMs / 60000))}分钟）` }
  }
  return null
}

/** 工单流节点：已发生事件 + 进行中节点 + 后续未开始节点（审批拒绝/已撤销终止流程，无后续节点） */
const flowNodes = computed<FlowNode[]>(() => {
  const r = props.record
  if (!r) return []
  const nodes: FlowNode[] = []
  for (const e of r.events ?? []) {
    // 不产生"审批结束"节点：审批同意后直接进入待下发（兼容旧数据）
    if (e.action.startsWith('审批结束')) continue
    const stage = e.type === 'submit' ? '提交' : stageOf(e.action)
    nodes.push({
      key: `ev-${e.time}-${nodes.length}`,
      stage,
      time: e.time,
      actor: e.actor,
      remark: e.remark,
      state: 'done',
      variant: eventVariant(e.type),
    })
  }
  const flow = r.flowConfigId ? store.flowConfigs.find(f => f.id === r.flowConfigId) : undefined
  const progress = r.approvalProgress
  if (flow && progress) {
    flow.steps.forEach((s, i) => {
      const sr = progress.stepResults[i]
      if (!sr || sr.result !== '进行中') return
      if (r.status === 'pending_approval' && i === progress.currentStepIndex) {
        nodes.push({ key: `cur-${i}`, stage: s.name, state: 'active', variant: 'success' })
      } else if (r.status === 'pending_approval') {
        nodes.push({ key: `wait-${i}`, stage: s.name, state: 'wait', variant: 'success' })
      }
    })
  }
  switch (r.status) {
    case 'approval_agreed':
    case 'pending_deploy':
      nodes.push({ key: 'wait-exec', stage: '待下发', state: 'active', variant: 'success' })
      nodes.push({ key: 'wait-done', stage: '下发成功', state: 'wait', variant: 'success' })
      break
    case 'executing':
      nodes.push({ key: 'cur-exec', stage: '执行中', state: 'active', variant: 'success' })
      break
    case 'deploy_failed':
      nodes.push({ key: 'wait-retry', stage: '重试下发', state: 'wait', variant: 'success' })
      break
    default:
      // approval_rejected / withdrawn / cancelled：订单流程终止，无后续节点
      break
  }
  return nodes
})
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    title="工单详情"
    fullscreen
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="record" class="order-detail">
      <div class="order-detail__left">
        <div class="detail-block">
          <h4 class="detail-block__title">工单基础信息</h4>
          <ElDescriptions :column="2" size="small" border>
            <ElDescriptionsItem label="编号">{{ record.orderNumber ?? '—' }}</ElDescriptionsItem>
            <ElDescriptionsItem label="工单名称">{{ record.inputText }}</ElDescriptionsItem>
            <ElDescriptionsItem label="来源">{{ record.source ?? '—' }}</ElDescriptionsItem>
            <ElDescriptionsItem label="审批流程">{{ record.flowConfigName ?? '—' }}</ElDescriptionsItem>
            <ElDescriptionsItem label="发起人">{{ record.initiator ?? '—' }}</ElDescriptionsItem>
            <ElDescriptionsItem label="提交时间">{{ record.submittedAt ?? record.analyzedAt }}</ElDescriptionsItem>
            <ElDescriptionsItem label="当前步骤">{{ currentStepText }}</ElDescriptionsItem>
            <ElDescriptionsItem label="工单状态">
              <ElTag :type="statusTagType" size="small">{{ statusText }}</ElTag>
            </ElDescriptionsItem>
            <ElDescriptionsItem label="期望下发时间">{{ record.expectedIssueAt ?? '—' }}</ElDescriptionsItem>
            <ElDescriptionsItem label="下发时间">{{ record.deployedAt ?? '—' }}</ElDescriptionsItem>
            <ElDescriptionsItem label="下发失败原因">{{ record.deployFailReason || '—' }}</ElDescriptionsItem>
          </ElDescriptions>
        </div>
        <div class="detail-block">
          <h4 class="detail-block__title">工单详情</h4>
          <!-- 策略对象工单：明细为对象列表（名称 / 成员），一个对象一行 -->
          <ElTable v-if="record.objectMembers && record.objectMembers.length > 0" :data="record.objectMembers" size="small" border>
            <ElTableColumn prop="name" label="名称" min-width="160" />
            <ElTableColumn prop="member" label="成员" min-width="200">
              <template #default="{ row }">
                <div class="cell-tag-box">{{ row.member }}</div>
              </template>
            </ElTableColumn>
          </ElTable>
          <ElTable v-else :data="record.targetDevices" size="small" border>
            <ElTableColumn prop="deviceName" label="目标设备" width="100" />
            <ElTableColumn label="策略信息" min-width="170">
              <template #default="{ row }">
                <div class="cell-lines">
                  <span v-if="row.policyName">名称：{{ row.policyName }}</span>
                  <span v-if="row.policyId">ID：{{ row.policyId }}</span>
                  <span v-if="!row.policyName && !row.policyId" class="text-soft">—</span>
                </div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="源" min-width="150">
              <template #default="{ row }">
                <div class="cell-tag-box">{{ [row.srcObject, row.srcIp].filter(Boolean).join('，') }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="目的" min-width="150">
              <template #default="{ row }">
                <div class="cell-tag-box">{{ [row.dstObject, row.dstIp].filter(Boolean).join('，') }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="服务" min-width="150">
              <template #default="{ row }">
                <div class="cell-tag-box">{{ serviceText(row) }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="备注" min-width="120">
              <template #default="{ row }">{{ row.remark ?? '' }}</template>
            </ElTableColumn>
            <ElTableColumn prop="action" label="动作" width="70" />
          </ElTable>
        </div>
      </div>
      <div class="order-detail__right">
        <div class="detail-block detail-block--timeline">
          <h4 class="detail-block__title">工单流</h4>
          <div class="flow">
            <div
              v-for="(n, i) in flowNodes"
              :key="n.key"
              class="flow-item"
              :class="{
                'flow-item--dashed': flowNodes[i + 1]?.state === 'wait',
                'flow-item--wait': n.state === 'wait',
                'flow-item--line-danger':
                  flowNodes[i + 1]?.state === 'done'
                  && (flowNodes[i + 1]?.variant === 'danger' || flowNodes[i + 1]?.variant === 'warning'),
              }"
            >
              <div class="flow-item__time">
                <template v-if="n.time && timeParts(n.time)">
                  <span class="flow-item__time-d">{{ timeParts(n.time)!.d }}</span>
                  <span class="flow-item__time-t">{{ timeParts(n.time)!.t }}</span>
                </template>
              </div>
              <span class="flow-item__icon" :class="`flow-item__icon--${n.variant}`">
                <ElIcon v-if="n.state === 'done' && n.variant === 'success'"><CircleCheckFilled /></ElIcon>
                <ElIcon v-else-if="n.state === 'done' && n.variant === 'danger'"><CircleCloseFilled /></ElIcon>
                <ElIcon v-else-if="n.state === 'done' && n.variant === 'warning'"><WarningFilled /></ElIcon>
                <ElIcon v-else-if="n.state === 'active'"><Clock /></ElIcon>
                <ElIcon v-else class="flow-item__icon--wait"><CircleCheck /></ElIcon>
              </span>
              <div class="flow-item__body">
                <div class="flow-item__head">
                  <span class="flow-item__stage">
                    {{ n.stage }}
                    <template v-if="n.actor"><span class="flow-item__actor">{{ n.actor }}</span></template>
                    <ElTag
                      v-if="n.state === 'active' && expectTag(record)"
                      :type="expectTag(record)!.type"
                      size="small"
                      class="flow-item__expect"
                    >
                      {{ expectTag(record)!.text }}
                    </ElTag>
                  </span>
                </div>
                <div v-if="n.remark" class="flow-item__card">{{ n.remark }}</div>
              </div>
            </div>
          </div>
          <div v-if="actions && actions.length" class="flow-actions">
            <ElButton
              v-for="(a, i) in actions"
              :key="i"
              :type="a.type"
              size="small"
              round
              @click="a.run()"
            >{{ a.label }}</ElButton>
          </div>
        </div>
      </div>
    </div>
  </ElDialog>
</template>

<style scoped>
.order-detail {
  display: flex;
  gap: 16px;
  height: calc(100vh - 150px);
  overflow: hidden;
}

.order-detail__left {
  flex: 1 1 66%;
  min-width: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.order-detail__right {
  flex: 1 1 34%;
  min-width: 300px;
  max-width: 380px;
  overflow-y: auto;
  border-left: 1px solid var(--el-border-color-lighter, #ebeef5);
  padding-left: 16px;
  display: flex;
  flex-direction: column;
}

.detail-block {
  flex-shrink: 0;
}

.detail-block--timeline {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.detail-block__title {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text, #111d29);
  display: flex;
  align-items: center;
}

/* 分类名称前缀：主题色小竖线 */
.detail-block__title::before {
  content: '';
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--el-color-primary);
  margin-right: 8px;
}

/* 策略信息两行 / 源·目的·服务浅框 */
.cell-lines {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.5;
  font-size: 12px;
}

.cell-tag-box {
  display: inline-block;
  max-width: 100%;
  font-size: 12px;
  line-height: 1.4;
  word-break: break-all;
}

.text-soft {
  color: var(--color-text-soft, #6b7a90);
}

/* ── 工单流（参考图：竖线 + 圆形图标 + 浅蓝卡片）── */
.flow {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.flow-item {
  position: relative;
  display: flex;
  gap: 10px;
  padding-bottom: 24px;
}

.flow-item:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 69px;
  top: 22px;
  bottom: -2px;
  width: 2px;
  background: var(--el-color-success);
}

/* 连接到未开始节点的线段为深灰虚线 */
.flow-item.flow-item--dashed::before {
  background: #909399;
  background-image: repeating-linear-gradient(
    to bottom,
    #909399 0,
    #909399 5px,
    transparent 5px,
    transparent 9px
  );
}

/* 连接到拒绝/撤销节点的线段为红色实线 */
.flow-item.flow-item--line-danger::before {
  background: var(--el-color-danger);
  background-image: none;
}

/* 时间列（最前，日期/时间两行，右对齐） */
.flow-item__time {
  flex-shrink: 0;
  width: 50px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding-top: 2px;
  font-size: 12px;
  line-height: 1.2;
  color: var(--color-text-soft, #6b7a90);
}

.flow-item__time-d {
  white-space: nowrap;
}

.flow-item__time-t {
  white-space: nowrap;
}

.flow-item__icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  z-index: 1;
  background: #fff;
}

.flow-item__icon--success {
  color: var(--el-color-success);
}

.flow-item__icon--danger {
  color: var(--el-color-danger);
}

.flow-item__icon--warning {
  color: var(--el-color-warning);
}

.flow-item__icon--wait {
  color: #c0c4cc;
}

.flow-item__body {
  flex: 1;
  min-width: 0;
}

.flow-item__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

/* ── 底部操作按钮回显：圆角 5，绿色按钮用主题色绿 ── */
.flow-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  padding-top: 14px;
  border-top: 1px dashed var(--el-border-color-lighter, #ebeef5);
}

.flow-actions :deep(.el-button) {
  border-radius: 5px;
}

.flow-actions :deep(.el-button--success) {
  --el-button-bg-color: var(--el-color-primary);
  --el-button-border-color: var(--el-color-primary);
  --el-button-hover-bg-color: var(--el-color-primary-dark-2);
  --el-button-hover-border-color: var(--el-color-primary-dark-2);
}

.flow-item__stage {
  font-size: 13px;
  font-weight: 700;
  color: #000;
}

.flow-item__actor {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 400;
  color: var(--color-text-soft, #6b7a90);
}

/* 未开始节点文字浅灰 */
.flow-item--wait .flow-item__stage {
  color: #c0c4cc;
}

.flow-item__expect {
  margin-left: 8px;
}

/* 备注浅蓝圆角框（参考图：直接承载文字） */
.flow-item__card {
  margin-top: 4px;
  background: #eef4ff;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  color: #555;
  line-height: 1.6;
}
</style>
