<script setup lang="ts">
/**
 * 新变更 - 开通记录查看弹窗
 *
 * 复刻旧版策略开通列表「查看」弹窗结构（代码独立实现，不依赖旧版页面）：
 * 上半「开通信息」表单 + 下半「开通目标设备」表；
 * 支持调整（仅分析/下发失败）：表单可编辑并「保存并分析」；其余状态只读；
 * 工具栏：下发配置命令 / 回撤（按状态禁用，无「调整目标设备」）；
 * 底部：手动结束 / 关闭窗口。
 */
import { computed, reactive, watch } from 'vue'
import {
  ElDialog,
  ElButton,
  ElForm,
  ElFormItem,
  ElInput,
  ElSelect,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElDatePicker,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
  ElMessage,
} from 'element-plus'
import {
  useNewChangeOpenManageStore,
  type OpenManageRecord,
  type OpenManageStatus,
} from '@/stores/newChangeOpenManage'

const props = defineProps<{
  modelValue: boolean
  record: OpenManageRecord | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** 下发配置命令（交回页面走既有下发弹窗） */
  'issuance': [record: OpenManageRecord]
  /** 回撤（交回页面走既有回撤工单流程） */
  'rollback': [record: OpenManageRecord]
  /** 手动结束 */
  'manual-end': [record: OpenManageRecord]
}>()

const store = useNewChangeOpenManageStore()

/** 支持调整的状态：仅分析 / 下发失败（查看弹窗内容可编辑） */
const editable = computed(() => {
  const s = props.record?.status
  return s === 'analyzed' || s === 'deploy_failed'
})

// ── 开通信息表单（可编辑态双向绑定，只读态禁用） ──
type ProtocolFormValue = 'tcpudp' | 'tcp' | 'udp' | 'icmp'

const form = reactive({
  policyName: '',
  srcIp: '',
  dstIp: '',
  protocol: 'tcpudp' as ProtocolFormValue,
  port: '',
  action: '允许' as '允许' | '拒绝',
  validUntil: 'permanent' as 'permanent' | 'custom',
  validEndDate: '',
  domain: '',
  logEnabled: false,
  remark: '',
  srcOwner: '',
  dstOwner: '',
})

function protocolToFormValue(value: string): ProtocolFormValue {
  const map: Record<string, ProtocolFormValue> = {
    'TCP/UDP': 'tcpudp',
    TCP: 'tcp',
    UDP: 'udp',
    ICMP: 'icmp',
  }
  return map[value] ?? 'tcpudp'
}

/** 从记录回填表单 */
function syncForm() {
  const record = props.record
  const dev = record?.targetDevices[0]
  const v = (dev?.validUntil ?? '').trim()
  form.policyName = dev?.policyName ?? ''
  form.srcIp = record?.session.sourceIp ?? ''
  form.dstIp = record?.session.destIp ?? ''
  form.protocol = protocolToFormValue(record?.session.protocol ?? 'TCP')
  form.port = record?.session.port ?? ''
  form.action = dev?.action === '拒绝' ? '拒绝' : '允许'
  form.validUntil = !v || v === '永久有效' || v === '无期限' ? 'permanent' : 'custom'
  form.validEndDate = form.validUntil === 'custom' ? v : ''
  form.domain = record?.domain ?? ''
  form.logEnabled = record?.logEnabled ?? false
  form.remark = record?.remark ?? ''
  form.srcOwner = record?.srcOwner ?? ''
  form.dstOwner = record?.dstOwner ?? ''
}

watch(
  () => [props.modelValue, props.record?.id],
  ([open]) => {
    if (open) syncForm()
  },
)

/** 保存并分析（仅可调整状态） */
function onSaveAnalyze() {
  const record = props.record
  if (!record) return
  if (!form.srcIp.trim() && !form.dstIp.trim() && !form.port.trim()) {
    ElMessage.warning('源IP、目的IP、端口不能同时为空，请至少填写其中一项')
    return
  }
  if (form.validUntil === 'custom' && !form.validEndDate.trim()) {
    ElMessage.warning('请选择结束时间')
    return
  }
  let dst = form.dstIp.trim()
  if (form.domain.trim() && dst && dst.toLowerCase() !== 'any') {
    ElMessage.info('域名与目的地址（除any）不可同时配置，已按域名优先将目的IP按any处理')
    dst = 'any'
  }
  const protoMap: Record<ProtocolFormValue, string> = { tcpudp: 'TCP/UDP', tcp: 'TCP', udp: 'UDP', icmp: 'ICMP' }
  const result = store.updateAnalyzedRecord(record.id, {
    policyName: form.policyName.trim(),
    srcIp: form.srcIp.trim(),
    dstIp: dst,
    protocol: protoMap[form.protocol] ?? 'TCP',
    port: form.port.trim(),
    action: form.action,
    validUntil: form.validUntil === 'permanent' ? '永久有效' : form.validEndDate.trim(),
    domain: form.domain.trim(),
    logEnabled: form.logEnabled,
    remark: form.remark.trim(),
    srcOwner: form.srcOwner,
    dstOwner: form.dstOwner,
  })
  if (result.ok) {
    ElMessage.success('已保存并分析')
    syncForm()
  } else {
    ElMessage.warning(result.reason)
  }
}

// ── 工具栏可用性 ──
/** 可发起下发/重新提交的状态 */
const issuanceEnabled = computed(() => {
  const s = props.record?.status
  return s === 'analyzed' || s === 'approval_rejected' || s === 'withdrawn' || s === 'timeout_returned' || s === 'deploy_failed'
})

/** 仅下发成功可回撤 */
const rollbackEnabled = computed(() => props.record?.status === 'deployed')

/** 手动结束：已取消/已下发不可结束 */
const manualEndEnabled = computed(() => {
  const s = props.record?.status
  return s !== 'cancelled' && s !== 'deployed'
})

function statusLabel(status: OpenManageStatus): string {
  const map: Record<OpenManageStatus, string> = {
    analyzed: '仅分析',
    pending_approval: '待审批',
    approval_rejected: '审批拒绝',
    approval_agreed: '待下发',
    pending_deploy: '定时下发中',
    executing: '执行中',
    deployed: '下发成功',
    deploy_failed: '下发失败',
    cancelled: '已取消',
    withdrawn: '已撤销',
    timeout_returned: '已退回',
  }
  return map[status] ?? status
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

function execTagType(tag: string): 'warning' | 'success' | 'danger' | 'info' {
  const map: Record<string, 'warning' | 'success' | 'danger' | 'info'> = {
    待下发: 'info',
    下发成功: 'success',
    下发失败: 'danger',
    回撤成功: 'success',
    回撤失败: 'warning',
    待审批: 'warning',
  }
  return map[tag] ?? 'info'
}

/** 开通目标设备行（含合并后的状态语义） */
const deviceRows = computed(() =>
  (props.record?.targetDevices ?? []).map(d => ({
    firewall: d.deviceName,
    policyName: d.policyName,
    src: d.srcIp,
    dst: d.dstIp,
    service: d.service,
    action: d.action,
    validUntil: d.validUntil,
    analysisResult: d.needOpen ? 'need' : 'none',
    openMethod: d.openMethod,
    abnormal: d.abnormal,
    execStatusTag: d.execStatusTag,
    remark: d.remark ?? '',
    errorInfo: d.errorInfo,
  })),
)

/** 有效期回显：永久 or 自定义 */
/** 有效期回显：永久 or 自定义 */
function close() {
  emit('update:modelValue', false)
}

// ── 校验是否在查看弹窗内存在记录（供工具栏提示） ──
const noRecordTip = '未找到对应记录'
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    width="960px"
    class="new-change-view-dialog"
    align-center
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header="{ titleId, titleClass }">
      <div class="new-change-view-dialog__header">
        <span :id="titleId" :class="titleClass">策略开通</span>
        <ElTag v-if="record" :type="statusTagType(record.status)" size="small">
          {{ statusLabel(record.status) }}
        </ElTag>
      </div>
    </template>

    <div v-if="record" class="new-change-view__body">
      <!-- 上半：开通信息（支持调整的状态可编辑） -->
      <div class="new-change-view__panel">
        <div class="new-change-view__panel-head new-change-view__panel-head--row">
          <span class="new-change-view__section-title">开通信息</span>
          <ElButton v-if="editable" type="primary" size="small" @click="onSaveAnalyze">保存并分析</ElButton>
        </div>
        <ElForm label-width="108px" label-position="right" size="small" class="new-change-view__form">
          <ElFormItem label="策略名称">
            <ElInput v-model="form.policyName" :disabled="!editable" maxlength="32" show-word-limit />
          </ElFormItem>
          <div class="new-change-view__two-cols">
            <ElFormItem class="new-change-view__form-item-grow">
              <template #label>源IP</template>
              <ElInput v-model="form.srcIp" :disabled="!editable" />
            </ElFormItem>
            <ElFormItem class="new-change-view__form-item-grow">
              <template #label>目的IP</template>
              <ElInput v-model="form.dstIp" :disabled="!editable" />
            </ElFormItem>
          </div>
          <div class="new-change-view__proto-port">
            <ElFormItem class="new-change-view__proto">
              <template #label>协议</template>
              <ElSelect v-model="form.protocol" :disabled="!editable" style="width: 100%">
                <ElOption label="TCP/UDP" value="tcpudp" />
                <ElOption label="TCP" value="tcp" />
                <ElOption label="UDP" value="udp" />
                <ElOption label="ICMP" value="icmp" />
              </ElSelect>
            </ElFormItem>
            <ElFormItem class="new-change-view__port">
              <template #label>端口</template>
              <ElInput v-model="form.port" :disabled="!editable" />
            </ElFormItem>
          </div>
          <ElFormItem>
            <template #label>动作</template>
            <ElSelect v-model="form.action" :disabled="!editable" style="width: 100%">
              <ElOption label="允许" value="允许" />
              <ElOption label="拒绝" value="拒绝" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem>
            <template #label>有效期</template>
            <div class="new-change-view__validity-row">
              <ElRadioGroup v-model="form.validUntil" :disabled="!editable">
                <ElRadio label="permanent">永久</ElRadio>
                <ElRadio label="custom">自定义</ElRadio>
              </ElRadioGroup>
              <ElDatePicker
                v-if="form.validUntil === 'custom'"
                v-model="form.validEndDate"
                type="datetime"
                placeholder="选择结束时间"
                format="YYYY-MM-DD HH:mm:ss"
                value-format="YYYY-MM-DD HH:mm:ss"
                :disabled="!editable"
                style="width: 220px"
              />
            </div>
          </ElFormItem>
          <ElFormItem label="域名">
            <ElInput v-model="form.domain" :disabled="!editable" />
          </ElFormItem>
          <ElFormItem label="开启日志">
            <ElSwitch v-model="form.logEnabled" :disabled="!editable" inline-prompt active-text="开" inactive-text="关" />
          </ElFormItem>
          <ElFormItem label="策略备注">
            <ElInput v-model="form.remark" :disabled="!editable" />
          </ElFormItem>
          <div class="new-change-view__owner-row">
            <ElFormItem class="new-change-view__form-item-grow">
              <template #label>源IP负责人</template>
              <ElInput v-model="form.srcOwner" :disabled="!editable" />
            </ElFormItem>
            <ElFormItem class="new-change-view__form-item-grow">
              <template #label>目的IP负责人</template>
              <ElInput v-model="form.dstOwner" :disabled="!editable" />
            </ElFormItem>
          </div>
        </ElForm>
      </div>

      <!-- 下半：开通目标设备 -->
      <div class="new-change-view__panel new-change-view__panel--devices">
        <div class="new-change-view__panel-head">
          <span class="new-change-view__section-title">开通目标设备</span>
        </div>
        <div class="table-toolbar new-change-view__device-toolbar">
          <ElButton type="primary" size="small" :disabled="!issuanceEnabled" @click="record && emit('issuance', record)">
            下发配置命令
          </ElButton>
          <ElButton type="warning" size="small" :disabled="!rollbackEnabled" @click="record && emit('rollback', record)">
            回撤
          </ElButton>
        </div>
        <div class="policy-table-container new-change-view__table-wrap">
          <ElTable :data="deviceRows" border stripe max-height="420" size="small" class="new-change-view__device-table">
            <ElTableColumn type="index" label="序号" width="56" />
            <ElTableColumn label="目标防火墙" min-width="130">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.firewall }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="策略名称" min-width="120">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.policyName }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="源" min-width="100">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.src }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="目的" min-width="100">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.dst }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="服务" min-width="90">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.service }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="动作" width="72" align="center">
              <template #default="{ row }">
                <span class="cell-line">{{ row.action }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="有效期" min-width="96">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.validUntil }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="分析结果" width="100" align="center">
              <template #default="{ row }">
                <ElTag :type="row.analysisResult === 'none' ? 'info' : 'danger'" size="small" effect="light">
                  {{ row.analysisResult === 'none' ? '无需开通' : '需要开通' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="开通方式" min-width="100">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.openMethod }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="分析异常项" min-width="120">
              <template #default="{ row }">
                <div class="new-change-view__cell new-change-view__abnormal">{{ row.abnormal }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="100" align="center">
              <template #default="{ row }">
                <ElTag size="small" effect="plain" :type="execTagType(row.execStatusTag)">
                  {{ row.execStatusTag }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="备注" min-width="90">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.remark }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="错误信息" min-width="140">
              <template #default="{ row }">
                <div class="new-change-view__cell">{{ row.errorInfo }}</div>
              </template>
            </ElTableColumn>
          </ElTable>
        </div>
      </div>
    </div>

    <p v-else class="new-change-view__empty">{{ noRecordTip }}</p>

    <template #footer>
      <div class="new-change-view__footer">
        <ElButton type="danger" plain size="small" :disabled="!record || !manualEndEnabled" @click="record && emit('manual-end', record)">
          手动结束
        </ElButton>
        <ElButton size="small" @click="close">关闭窗口</ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
.new-change-view-dialog__header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.new-change-view__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.new-change-view__panel {
  padding: 12px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.new-change-view__panel--devices {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.new-change-view__panel-head {
  margin-bottom: 10px;
}

.new-change-view__panel-head--row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.new-change-view__section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

.new-change-view__two-cols {
  display: flex;
  gap: 12px;
}

.new-change-view__form-item-grow {
  flex: 1;
}

.new-change-view__proto-port {
  display: flex;
  gap: 12px;
}

.new-change-view__proto {
  width: 200px;
  flex-shrink: 0;
}

.new-change-view__port {
  flex: 1;
}

.new-change-view__validity-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.new-change-view__validity-end {
  font-size: 13px;
  color: var(--color-text-soft);
}

.new-change-view__owner-row {
  display: flex;
  gap: 12px;
}

.new-change-view__cell {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-change-view__abnormal {
  color: var(--el-color-warning);
}

.new-change-view__device-toolbar {
  display: flex;
  gap: 8px;
}

.new-change-view__table-wrap {
  width: 100%;
}

.new-change-view__footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.new-change-view__empty {
  text-align: center;
  padding: 32px 0;
  color: var(--color-text-soft);
  font-size: 13px;
  margin: 0;
}
</style>
