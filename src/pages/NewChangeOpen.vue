<script setup lang="ts">
/**
 * 新变更 - 开通分析 核心页面
 *
 * 布局：左+右结构
 * 左侧：开通条件输入 → 网络拓扑 → 路径分析 → 开通目标设备
 * 右侧：设备匹配详情面板
 *
 * 引导式流程：分析完成 → 摘要弹窗 → 查看详情/一键展开全部
 */
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  ElButton,
  ElIcon,
  ElMessage,
  ElMessageBox,
  ElTable,
  ElTableColumn,
  ElTag,
  ElDialog,
  ElCheckbox,
  ElInput,
  ElNotification,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElOption,
} from 'element-plus'
import {
  Plus,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  DArrowLeft,
  DArrowRight,
  InfoFilled,
} from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import PageContent from '@/components/PageContent.vue'
import NewChangeHeaderActions from '@/components/NewChangeHeaderActions.vue'
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue'
import NewChangeConditionInput from '@/components/NewChangeConditionInput.vue'
import NewChangePathDisplay from '@/components/NewChangePathDisplay.vue'
import NewChangeMoreInfoDialog from '@/components/NewChangeMoreInfoDialog.vue'
import NewChangePolicyListDialog from '@/components/NewChangePolicyListDialog.vue'
import NewChangeHistoryDialog from '@/components/NewChangeHistoryDialog.vue'
import NetworkTopologyCanvas from '@/components/NetworkTopologyCanvas.vue'
import PolicyChangeAdjustDialog from '@/components/PolicyChangeAdjustDialog.vue'
import {
  useNewChangeAnalysis,
  checkDeployCondition,
  buildLegacyOpenTargetDeviceRows,
  parseSimpleInput,
} from '@/composables/useNewChangeAnalysis'
import { useNewChangeOpenManageStore } from '@/stores/newChangeOpenManage'
import { DEVICE_CATALOG } from '@/api/mock/network-topology-catalog'
import type {
  OpenTargetDevice,
  PolicyListItem,
  SearchHistoryItem,
  NewChangeMoreInfoPayload,
} from '@/types/new-change-open'
import type { CanvasDevice, CanvasConnection, CanvasSecurityZoneNode } from '@/components/NetworkTopologyCanvas.vue'
import type { AdjustDialogDeviceRow, AdjustSavePayload } from '@/types/policy-change-adjust'
import firewallIconUrl from '@/assets/icons/防火墙@2x.png'

// ── 分析引擎 ──
const {
  inputText,
  isAnalyzing,
  analysisResult,
  showFullDetail,
  selectedPathId,
  hasSinglePath,
  allTargetDevices,
  analyze,
  selectPath,
  collapseDetail,
  addManualDevice,
  removeDevice,
} = useNewChangeAnalysis()

// ── 拓扑展开/收起 ──
const topologyExpanded = ref(true)

// ── 右侧面板展开/收起 ──
const detailPanelExpanded = ref(true)

// ── 弹窗控制 ──
const policyListVisible = ref(false)
const historyVisible = ref(false)
const historyRef = ref<InstanceType<typeof NewChangeHistoryDialog> | null>(null)

// ── 更多信息弹窗 ──
const moreInfoVisible = ref(false)
const moreInfoInitial = ref<{ srcIp: string; dstIp: string; protocol: string; port: string } | null>(null)
const moreInfoExtras = ref<{ domain?: string; logEnabled?: boolean; srcOwner?: string; dstOwner?: string }>({})

// ── 开通管理 store ──
const manageStore = useNewChangeOpenManageStore()

// ── 下发配置弹窗 ──
const issuanceVisible = ref(false)
const issuanceNeedApproval = ref<'required' | 'none'>('required')
const issuanceExpectedTime = ref('')
const issuanceFlowId = ref('')
/** 无需审批时的执行方式：立即下发 / 定时下发 */
const issuanceMode = ref<'immediate' | 'scheduled'>('immediate')
/** 定时下发时间（无需审批） */
const issuanceScheduleTime = ref('')
const currentIssuanceDevice = ref<OpenTargetDevice | null>(null)

// ── 调整弹窗 ──
const adjustVisible = ref(false)
const adjustDeviceRow = ref<AdjustDialogDeviceRow | null>(null)

// ── 手动添加设备 ──
const addDeviceVisible = ref(false)
const addDeviceKeyword = ref('')
const addDeviceSelectedIds = ref<string[]>([])

const candidateDevices = computed(() => {
  const keyword = addDeviceKeyword.value.trim().toLowerCase()
  const existingIds = new Set(allTargetDevices.value.map(d => d.id))
  return DEVICE_CATALOG.filter(d => {
    if (existingIds.has(d.id)) return false
    if (!keyword) return true
    return d.name.toLowerCase().includes(keyword) || d.ip.toLowerCase().includes(keyword)
  })
})

function openAddDevice() {
  addDeviceKeyword.value = ''
  addDeviceSelectedIds.value = []
  addDeviceVisible.value = true
}

function confirmAddDevices() {
  for (const deviceId of addDeviceSelectedIds.value) {
    const device = DEVICE_CATALOG.find(d => d.id === deviceId)
    if (!device) continue
    const newDevice: OpenTargetDevice = {
      id: device.id,
      source: '手动添加',
      deviceName: device.name,
      deviceIp: device.ip,
      kind: device.kind as 'firewall' | 'router' | 'load-balancer',
      needOpen: true,
      policyName: `手动-${device.name}`,
      srcIp: analysisResult.value?.session?.sourceIp ?? '',
      dstIp: analysisResult.value?.session?.destIp ?? '',
      service: 'TCP_any',
      action: '允许',
      validUntil: '永久有效',
      openMethod: '手动添加',
      abnormal: '',
      execStatusTag: '待下发',
      execStatusTime: '',
      verifyNeedManual: false,
      verifyManualOk: true,
      verifyBlockIssuance: false,
      verifyHint: '',
      errorInfo: '',
      pathIds: [],
    }
    addManualDevice(newDevice)
  }
  addDeviceVisible.value = false
  ElMessage.success(`已添加 ${addDeviceSelectedIds.value.length} 台设备`)
}

// ── 清空输入 ──
function handleClear() {
  inputText.value = ''
  moreInfoExtras.value = {}
}

// ── 开通列表回填 ──
function handlePolicyListSelect(item: PolicyListItem) {
  inputText.value = `${item.srcIp}>${item.dstIp}:${item.protocol}${item.dstPort}`
  ElMessage.success('已回填到输入框')
}

// ── 历史检索回填 ──
function handleHistorySelect(item: SearchHistoryItem) {
  inputText.value = item.searchText
  ElMessage.success('已回填到输入框')
}

// ── 分析后落库（检索历史 + 开通管理记录） ──
function persistAnalysisRecord() {
  if (!analysisResult.value?.analyzed) return
  const historyItem: SearchHistoryItem = {
    id: `sh-${Date.now()}`,
    searchText: inputText.value,
    searchedAt: new Date().toLocaleString('zh-CN'),
    recordId: `record-${Date.now()}`,
  }
  historyRef.value?.addHistoryItem(historyItem)

  // 写入开通管理（同条件覆盖"仅分析"记录）
  manageStore.addOrUpdateAnalysisRecord(
    inputText.value,
    {
      sourceIp: analysisResult.value.session.sourceIp,
      destIp: analysisResult.value.session.destIp,
      port: String(analysisResult.value.session.destPort || ''),
      protocol: analysisResult.value.session.protocol,
    },
    allTargetDevices.value.map(d => ({ ...d })),
    moreInfoExtras.value,
  )
}

// ── 触发分析 ──
function handleAnalyze() {
  analyze()
  persistAnalysisRecord()
}

// ── 更多信息弹窗 ──
function openMoreInfo() {
  const parsed = parseSimpleInput(inputText.value)
  const protocolMap: Record<string, string> = { 'TCP/UDP': 'tcpudp', TCP: 'tcp', UDP: 'udp', ICMP: 'icmp' }
  moreInfoInitial.value = parsed.valid
    ? {
        srcIp: parsed.srcIps.join(','),
        dstIp: parsed.dstIps.join(','),
        protocol: protocolMap[parsed.protocol] ?? 'tcpudp',
        port: parsed.ports.length === 1 && parsed.ports[0] === 'any' ? '' : parsed.ports.join(','),
      }
    : { srcIp: '', dstIp: '', protocol: 'tcpudp', port: '' }
  moreInfoVisible.value = true
}

function handleMoreInfoSave(payload: NewChangeMoreInfoPayload) {
  moreInfoExtras.value = {
    domain: payload.domain,
    logEnabled: payload.logEnabled,
    srcOwner: payload.srcOwner,
    dstOwner: payload.dstOwner,
  }
  inputText.value = payload.inputText
  analyze({ policyName: payload.policyName })
  persistAnalysisRecord()
}

// ── NAT 缺失一键补建 ──
function handleNatMissing(_deviceName: string, missingType: string) {
  // 构建 NAT 开通页面 URL
  const params = new URLSearchParams()
  if (analysisResult.value) {
    params.set('srcIp', analysisResult.value.session.sourceIp)
    params.set('dstIp', analysisResult.value.session.destIp)
    params.set('natType', missingType.includes('SNAT') ? 'SNAT' : 'DNAT')
  }
  const url = `/new-change/nat-open?${params.toString()}`
  window.open(url, '_blank')
  ElMessage.info(`已在新标签页打开 NAT 开通页面（${missingType}）`)
}

// ── 下发操作 ──
const availableFlows = computed(() => manageStore.getEnabledFlows('策略开通（新）'))

const currentFlow = computed(() => availableFlows.value.find(f => f.id === issuanceFlowId.value) ?? null)

/** 人工审批步骤数（审批节点不再卡时间，仅展示流程步骤数） */
const estimatedHours = computed(() => {
  if (!currentFlow.value) return 0
  return currentFlow.value.steps.filter(s => s.nodeType === '人工审批').length
})

const estimatedWarning = computed(() => '')

function openIssuance(device: OpenTargetDevice) {
  // 下发条件检查
  const check = checkDeployCondition(device)
  if (!check.canDeploy) {
    ElMessage.warning(`不满足下发条件：${check.blockReasons.join('；')}`)
    return
  }
  currentIssuanceDevice.value = device
  issuanceNeedApproval.value = 'required'
  issuanceExpectedTime.value = ''
  issuanceMode.value = 'immediate'
  issuanceScheduleTime.value = ''
  const defaultFlow = manageStore.getDefaultFlow('策略开通（新）')
  issuanceFlowId.value = defaultFlow?.id ?? ''
  issuanceVisible.value = true
}

function confirmIssuance() {
  if (!currentIssuanceDevice.value) return
  const record = manageStore.openRecords.find(r =>
    r.inputText === inputText.value && r.status === 'analyzed'
  )

  if (issuanceNeedApproval.value === 'required') {
    if (!issuanceExpectedTime.value.trim()) {
      ElMessage.warning('请选择期望下发时间')
      return
    }
    if (!issuanceFlowId.value) {
      ElMessage.warning('请选择审批流程')
      return
    }
    if (!record) {
      ElMessage.warning('未找到对应的开通记录，请重新分析')
      return
    }
    manageStore.submitForApproval(record.id, issuanceFlowId.value, issuanceExpectedTime.value)
    issuanceVisible.value = false
    ElMessage.success('下发申请已提交，等待审批')
  } else {
    if (!record) {
      ElMessage.warning('未找到对应的开通记录，请重新分析')
      return
    }
    if (issuanceMode.value === 'scheduled') {
      if (!issuanceScheduleTime.value.trim()) {
        ElMessage.warning('请选择定时下发时间')
        return
      }
      const result = manageStore.scheduleDirectDeploy(record.id, issuanceScheduleTime.value.trim())
      if (!result.ok) {
        ElMessage.warning(result.reason)
        return
      }
      issuanceVisible.value = false
      currentIssuanceDevice.value = null
      ElNotification({
        title: '已创建定时下发',
        message: `将于 ${issuanceScheduleTime.value} 自动执行下发至 ${deviceNameOf(record)}`,
        type: 'success',
        duration: 3000,
      })
      return
    }
    manageStore.directDeploy(record.id, true)
    issuanceVisible.value = false
    ElNotification({
      title: '下发成功',
      message: `策略已下发至 ${currentIssuanceDevice.value.deviceName}`,
      type: 'success',
      duration: 3000,
    })
  }
  currentIssuanceDevice.value = null
}

/** 记录设备名（定时下发通知文案） */
function deviceNameOf(record: { targetDevices: Array<{ deviceName: string }> }): string {
  return record.targetDevices[0]?.deviceName ?? ''
}

// ── 调整 ──
function openAdjust(device: OpenTargetDevice) {
  adjustDeviceRow.value = {
    id: device.id,
    policyName: device.policyName,
    src: device.srcIp,
    dst: device.dstIp,
    service: device.service,
    action: device.action,
    validUntil: device.validUntil,
    remark: '',
    execStatusTag: '待下发',
    execStatusTime: '',
    firewall: device.deviceName,
  }
  adjustVisible.value = true
}

function onAdjustSave(payload: AdjustSavePayload) {
  const device = allTargetDevices.value.find(d => d.id === adjustDeviceRow.value?.id)
  if (device) {
    device.execStatusTag = payload.execStatusTag
    device.execStatusTime = payload.execStatusTime
  }
  adjustVisible.value = false
  ElMessage.success('调整已保存')
}

// ── 删除设备 ──
function handleRemoveDevice(deviceId: string) {
  ElMessageBox.confirm('移除后目标设备将不再参与本次开通分析。确认移除该设备？', '移除设备', { confirmButtonText: '移除', cancelButtonText: '取消', type: 'warning' })
    .then(() => {
      removeDevice(deviceId)
      ElMessage.success('已移除设备')
    })
    .catch(() => {})
}

// ── 拓扑图设备（全部点亮设备，不受路径切换影响） ──
const legacyTargetDeviceRows = computed(() => buildLegacyOpenTargetDeviceRows(allTargetDevices.value))

const topologyDevices = computed<CanvasDevice[]>(() => {
  if (!analysisResult.value?.litDevices) return []
  return analysisResult.value.litDevices.map(d => ({
    id: d.deviceId,
    name: d.deviceName,
    kind: d.kind,
    ip: d.deviceIp,
    x: Math.random() * 70 + 10,
    y: Math.random() * 50 + 20,
  }))
})

const topologyZones = computed<CanvasSecurityZoneNode[]>(() => [])

const topologyConnections = computed<CanvasConnection[]>(() => {
  // 展示选中路径的连线
  if (!selectedPathId.value || !analysisResult.value) return []
  const path = analysisResult.value.paths.find(p => p.id === selectedPathId.value)
  if (!path) return []
  const connections: CanvasConnection[] = []
  for (let i = 0; i < path.nodes.length - 1; i++) {
    const src = path.nodes[i]!
    const tgt = path.nodes[i + 1]!
    const srcPos = topologyDevices.value.find(d => d.id === src.deviceId)
    const tgtPos = topologyDevices.value.find(d => d.id === tgt.deviceId)
    if (srcPos && tgtPos) {
      connections.push({
        id: `conn-${src.deviceId}-${tgt.deviceId}`,
        path: `M ${srcPos.x} ${srcPos.y} L ${tgtPos.x} ${tgtPos.y}`,
      })
    }
  }
  return connections
})

// ── 右侧面板选中设备 ──
const selectedDetailDeviceId = ref<string | null>(null)

function onTopologyDeviceClick(deviceId: string) {
  selectedDetailDeviceId.value = deviceId
}

// ── 获取状态标签类型 ──
function execStatusTagType(tag: string): 'success' | 'warning' | 'info' | 'danger' {
  const map: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
    '待下发': 'info',
    '下发成功': 'success',
    '下发失败': 'danger',
    '回撤成功': 'success',
    '回撤失败': 'warning',
    '待审批': 'warning',
  }
  return map[tag] ?? 'info'
}

function approvalTagType(tag: string): 'success' | 'warning' | 'info' | 'danger' {
  const map: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
    '待审批': 'warning',
    '同意': 'success',
    '拒绝': 'danger',
    '已超时': 'warning',
  }
  return map[tag] ?? 'info'
}

// ── 页面加载 ──
let deployTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  // 初始化状态
  manageStore.checkScheduledDeploys()
  manageStore.checkTimeouts()
  deployTimer = setInterval(() => {
    manageStore.checkScheduledDeploys()
    manageStore.checkTimeouts()
  }, 60 * 1000)
})

onUnmounted(() => {
  if (deployTimer) clearInterval(deployTimer)
})
</script>

<template>
  <section class="new-change-open">
    <PageHeader title="开通分析" subtitle="输入条件→分析→确认→下发，一站式策略开通" variant="simple">
      <template #actions>
        <NewChangeHeaderActions />
        <DialogPrototypeDoc
          doc-key="new-change-open"
          business-short-name="新变更"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent>
      <!-- ====== 顶部：条件输入 ====== -->
      <div class="new-change-top">
        <NewChangeConditionInput
          v-model="inputText"
          :is-analyzing="isAnalyzing"
          :summary="analysisResult?.summary ?? null"
          @analyze="handleAnalyze"
          @clear="handleClear"
          @open-policy-list="policyListVisible = true"
          @open-history="historyVisible = true"
          @open-more-info="openMoreInfo"
          @nat-missing="handleNatMissing"
        />
      </div>

      <!-- ====== 下方：左 + 右 ====== -->
      <div class="new-change-layout">
        <!-- 左侧 -->
        <div class="new-change-layout__left">
          <!-- 网络拓扑 -->
          <div v-if="showFullDetail" class="new-change-section">
            <div class="section-header">
              <h3 class="section-title">网络拓扑</h3>
              <ElButton link size="small" @click="topologyExpanded = !topologyExpanded">
                <ElIcon :size="14"><ArrowDown v-if="topologyExpanded" /><ArrowRight v-else /></ElIcon>
              </ElButton>
            </div>
            <div v-show="topologyExpanded" class="topology-area">
              <NetworkTopologyCanvas
                v-if="topologyDevices.length > 0"
                :devices="topologyDevices"
                :auto-connections="topologyConnections"
                :manual-connections="[]"
                :security-zone-nodes="topologyZones"
                :interactive="false"
                :show-legend="false"
                :show-toolbar="false"
                @select-device="onTopologyDeviceClick"
              />
              <div v-else class="topology-empty">
                <p>暂无网络拓扑数据</p>
                <p class="topology-empty__hint">分析完成后将展示设备拓扑关系</p>
              </div>
            </div>
          </div>

          <!-- 路径分析 -->
          <div v-if="showFullDetail" class="new-change-section">
            <div class="section-header">
              <h3 class="section-title">路径分析</h3>
              <ElButton v-if="showFullDetail" link size="small" @click="collapseDetail">
                <ElIcon :size="14"><ArrowUp /></ElIcon>
              </ElButton>
            </div>
            <NewChangePathDisplay
              v-if="analysisResult"
              :session="analysisResult.session"
              :paths="analysisResult.paths"
              :selected-path-id="selectedPathId"
              :has-single-path="hasSinglePath"
              :route-statuses="analysisResult.routeStatuses"
              :nat-matches="analysisResult.natMatches"
              :segment-colors="analysisResult.segmentColors"
              @select-path="selectPath"
              @edit-session="ElMessage.info('会话编辑弹窗（按最大IP/最小IP/自定义）')"
            />
            <div v-else class="path-empty">
              <p>暂无路径数据，请先输入条件并点击分析</p>
            </div>
          </div>

          <!-- 开通目标设备 -->
          <div v-if="showFullDetail" class="new-change-section new-change-section--flex">
            <div class="section-header">
              <h3 class="section-title">开通目标设备</h3>
              <ElButton :icon="Plus" size="small" @click="openAddDevice">
                添加设备
              </ElButton>
            </div>

            <ElTable :data="legacyTargetDeviceRows" size="small" class="device-table">
              <ElTableColumn label="目标防火墙" min-width="140">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.firewall }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="策略名称" min-width="140">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.policyName }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="源" min-width="120">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.src }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="目的" min-width="120">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.dst }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="服务" min-width="100">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.service }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="动作" width="80" align="center">
                <template #default="{ row }">
                  <span class="cell-line">{{ row.action }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="有效期" min-width="100">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.validUntil }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="分析结果" width="100" align="center">
                <template #default="{ row }">
                  <ElTag :type="row.analysisResult === 'need' ? 'warning' : 'success'" size="small">
                    {{ row.analysisResult === 'need' ? '需开通' : '无需开通' }}
                  </ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn label="开通方式" min-width="120">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.openMethod }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="分析异常项" min-width="160">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.abnormal || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="状态" width="100" align="center">
                <template #default="{ row }">
                  <template v-if="row.approvalStatus && row.approvalStatus !== '未提交'">
                    <ElTag size="small" :type="approvalTagType(row.approvalStatus)">
                      {{ row.approvalStatus }}
                    </ElTag>
                  </template>
                  <ElTag v-else size="small" effect="plain" :type="execStatusTagType(row.execStatusTag)">
                    {{ row.execStatusTag }}
                  </ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn label="审批备注" min-width="120">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.approvalRemark || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="审批提交时间" min-width="150">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.approvalSubmitTime || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="审批时间" min-width="150">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.approvalTime || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="备注" min-width="90">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.remark || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="验证提示" min-width="160">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.verifyHint || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="错误信息" min-width="140">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.errorInfo || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="创建时间" min-width="150">
                <template #default="{ row }">
                  <div class="legacy-device-name">{{ row.createdAt || '-' }}</div>
                </template>
              </ElTableColumn>
              <ElTableColumn label="操作" width="220" fixed="right">
                <template #default="{ row }">
                  <div class="device-actions">
                    <ElButton link size="small" type="primary" @click="openAdjust(allTargetDevices.find(d => d.id === row.id)!)">调整</ElButton>
                    <ElButton
                      link
                      size="small"
                      type="success"
                      :disabled="row.execStatusTag === '下发成功'"
                      @click="openIssuance(allTargetDevices.find(d => d.id === row.id)!)"
                    >
                      下发
                    </ElButton>
                    <ElButton link size="small" type="danger" @click="handleRemoveDevice(row.id)">删除</ElButton>
                  </div>
                </template>
              </ElTableColumn>
            </ElTable>

            <div v-if="allTargetDevices.length === 0 && showFullDetail" class="device-empty">
              <p>暂无开通目标设备</p>
            </div>
          </div>
        </div>

        <!-- ====== 右侧：设备匹配详情（可收起） ====== -->
        <div v-if="showFullDetail" class="new-change-layout__right" :class="{ 'new-change-layout__right--collapsed': !detailPanelExpanded }">
          <template v-if="detailPanelExpanded">
            <div class="right-panel">
              <div class="right-panel__header">
                <h3 class="right-panel__title">设备匹配详情</h3>
                <span class="right-panel__collapse-btn" title="收起面板" @click="detailPanelExpanded = false">
                  <ElIcon :size="16"><DArrowRight /></ElIcon>
                </span>
              </div>
              <div class="right-panel__body">
                <template v-if="analysisResult">
                  <div
                    v-for="path of (analysisResult.paths.filter(p => p.id === selectedPathId))"
                    :key="'path-' + path.id"
                  >
                    <div
                      v-for="node in path.nodes"
                      :key="node.deviceId"
                      class="device-detail-card"
                      :class="{ 'device-detail-card--selected': node.deviceId === selectedDetailDeviceId }"
                      @click="selectedDetailDeviceId = node.deviceId"
                    >
                      <div class="card-header">
                        <img :src="firewallIconUrl" alt="" class="card-device-icon" />
                        <div class="card-device-info">
                          <span class="card-device-name">{{ node.deviceName }}</span>
                          <span class="card-device-ip">{{ node.deviceIp }}</span>
                        </div>
                        <ElTag
                          :type="analysisResult.routeStatuses[node.deviceId]?.overallOk ? 'success' : 'danger'"
                          size="small"
                        >
                          {{ analysisResult.routeStatuses[node.deviceId]?.overallOk ? '通' : '不通' }}
                        </ElTag>
                      </div>
                      <div class="card-body">
                        <div class="card-row">
                          <span class="card-label">路由：</span>
                          <span :class="analysisResult.routeStatuses[node.deviceId]?.overallOk ? 'text-success' : 'text-danger'">
                            {{ analysisResult.routeStatuses[node.deviceId]?.forwardDetail ?? '—' }}
                          </span>
                        </div>
                        <div class="card-row">
                          <span class="card-label">NAT：</span>
                          <template v-if="analysisResult.natMatches[node.deviceId]?.matched">
                            <span class="text-success">
                              {{ analysisResult.natMatches[node.deviceId]!.beforeIp }}
                              →
                              {{ analysisResult.natMatches[node.deviceId]!.afterIp }}
                              （{{ analysisResult.natMatches[node.deviceId]!.transformCondition }}）
                            </span>
                          </template>
                          <template v-else-if="analysisResult.natMatches[node.deviceId]?.isMissing">
                            <ElTag type="danger" size="small">
                              {{ analysisResult.natMatches[node.deviceId]!.missingType }}
                            </ElTag>
                            <ElButton link size="small" type="warning"
                              @click="handleNatMissing(node.deviceName, analysisResult.natMatches[node.deviceId]!.missingType ?? '')">
                              下发NAT&gt;
                            </ElButton>
                          </template>
                          <span v-else class="text-soft">正常</span>
                        </div>
                        <div class="card-row">
                          <span class="card-label">区域：</span>
                          <template v-if="analysisResult.zoneMatches[node.deviceId]">
                            <span>
                              源「{{ analysisResult.zoneMatches[node.deviceId]!.srcZone || '—' }}」
                              → 目「{{ analysisResult.zoneMatches[node.deviceId]!.dstZone || '—' }}」
                            </span>
                            <ElTag v-if="analysisResult.zoneMatches[node.deviceId]!.isSameZone" type="warning" size="small">
                              无需开通
                            </ElTag>
                          </template>
                          <span v-else class="text-soft">—</span>
                        </div>
                        <div class="card-row card-conclusion">
                          <span class="card-label">结论：</span>
                          <span :class="analysisResult.routeStatuses[node.deviceId]?.overallOk ? 'text-success' : 'text-danger'" style="font-weight:600;">
                            {{ analysisResult.routeStatuses[node.deviceId]?.overallOk ? '通路可达' : '需要开通' }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
                <div v-else class="right-panel__empty">
                  <p>暂无设备匹配数据</p>
                </div>
              </div>
            </div>
          </template>

          <div v-else class="right-panel__collapsed-bar">
            <span class="right-panel__toggle-btn" title="展开面板" @click="detailPanelExpanded = true">
              <ElIcon :size="16"><DArrowLeft /></ElIcon>
            </span>
            <span class="right-panel__collapsed-label">设备匹配详情</span>
          </div>
        </div>
      </div>
    </PageContent>

    <!-- ====== 弹窗 ====== -->

    <!-- 开通列表弹窗 -->
    <NewChangePolicyListDialog
      v-model:visible="policyListVisible"
      @select="handlePolicyListSelect"
    />

    <!-- 检索历史弹窗 -->
    <NewChangeHistoryDialog
      ref="historyRef"
      v-model:visible="historyVisible"
      @select="handleHistorySelect"
    />

    <!-- 下发配置弹窗 -->
    <ElDialog v-model="issuanceVisible" title="下发配置" width="480px">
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
            <ElSelect v-model="issuanceFlowId" style="width:280px" size="small">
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

    <!-- 调整弹窗（复用现有） -->
    <PolicyChangeAdjustDialog
      v-if="adjustDeviceRow"
      v-model="adjustVisible"
      :device-row="adjustDeviceRow"
      @save="onAdjustSave"
    />

    <!-- 手动添加设备弹窗 -->
    <ElDialog v-model="addDeviceVisible" title="添加防火墙设备" width="480px">
      <ElInput
        v-model="addDeviceKeyword"
        placeholder="搜索设备名称或 IP..."
        clearable
        class="add-device-search"
      />
      <ElCheckbox-group v-model="addDeviceSelectedIds" class="add-device-list">
        <div v-for="device in candidateDevices" :key="device.id" class="add-device-item">
          <ElCheckbox :value="device.id">
            <span class="add-device-name">{{ device.name }}</span>
            <span class="add-device-ip">{{ device.ip }}</span>
          </ElCheckbox>
        </div>
      </ElCheckbox-group>
      <div v-if="candidateDevices.length === 0" class="add-device-empty">
        <p>暂无可添加的设备</p>
      </div>
      <template #footer>
        <ElButton size="small" @click="addDeviceVisible = false">取消</ElButton>
        <ElButton size="small" type="primary" :disabled="addDeviceSelectedIds.length === 0" @click="confirmAddDevices">
          添加（{{ addDeviceSelectedIds.length }}）
        </ElButton>
      </template>
    </ElDialog>

    <!-- 更多信息弹窗（开通信息表单，同旧版新建弹窗） -->
    <NewChangeMoreInfoDialog
      v-model="moreInfoVisible"
      :initial="moreInfoInitial"
      @save-analyze="handleMoreInfoSave"
    />
  </section>
</template>

<style scoped>
.new-change-open {
  display: flex;
  flex-direction: column;
  gap: 0;
  height: 100%;
}

/* 顶部条件输入 */
.new-change-top {
  padding: 0 0 12px;
}

/* 左+右布局 */
.new-change-layout {
  display: flex;
  gap: 12px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.new-change-layout__left {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 4px;
  min-width: 0;
}

.new-change-layout__right {
  width: 360px;
  flex-shrink: 0;
  position: relative;
  transition: width 0.25s ease;
  display: flex;
  flex-direction: column;
}

.new-change-layout__right--collapsed {
  width: 48px;
}

/* 收起态 */
.right-panel__collapsed-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
  height: 100%;
}

.right-panel__toggle-btn {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-soft);
}

.right-panel__toggle-btn:hover {
  background: var(--color-background-soft);
  color: var(--el-color-primary);
}

.right-panel__collapsed-label {
  font-size: 12px;
  color: var(--color-text-soft);
  writing-mode: vertical-rl;
  letter-spacing: 2px;
}

/* 区域样式 */
.new-change-section {
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  padding: 12px 16px;
}

.new-change-section--flex {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 200px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

/* 拓扑区 */
.topology-area {
  min-height: 180px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--color-background-soft);
}

.topology-empty {
  text-align: center;
  padding: 40px 16px;
  color: var(--color-text-soft);
  font-size: 13px;
}

.topology-empty__hint {
  font-size: 12px;
  opacity: 0.6;
}

/* 路径空态 */
.path-empty {
  text-align: center;
  padding: 24px;
  color: var(--color-text-soft);
  font-size: 13px;
}

/* 设备表格 */
.device-table {
  width: 100%;
  margin-top: 8px;
  flex: 1;
}

.manual-tag {
  margin-left: 4px;
}

.device-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.device-empty {
  text-align: center;
  padding: 24px;
  color: var(--color-text-soft);
  font-size: 13px;
}

.legacy-device-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.legacy-exec-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.legacy-exec-time {
  color: var(--color-text-soft);
  font-size: 12px;
}

/* 右侧面板 */
.right-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  overflow: hidden;
}

.right-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  border-bottom: 1px solid var(--color-border);
}

.right-panel__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.right-panel__collapse-btn {
  cursor: pointer;
  color: var(--color-text-soft);
  display: flex;
  align-items: center;
  transition: color 0.2s;
}

.right-panel__collapse-btn:hover {
  color: var(--el-color-primary);
}

.right-panel__body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.right-panel__empty {
  text-align: center;
  padding: 32px;
  color: var(--color-text-soft);
  font-size: 13px;
}

/* 设备匹配详情卡片 */
.device-detail-card {
  background: var(--color-background-soft);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.2s;
}

.device-detail-card:hover {
  border-color: var(--el-color-primary);
}

.device-detail-card--selected {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px var(--el-color-primary-light-5);
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.card-device-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.card-device-info {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.card-device-name {
  font-size: 13px;
  font-weight: 600;
}

.card-device-ip {
  font-size: 11px;
  color: var(--color-text-soft);
  font-family: monospace;
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.card-row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  flex-wrap: wrap;
}

.card-label {
  color: var(--color-text-soft);
  flex-shrink: 0;
}

.card-conclusion {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--color-border);
}

.text-success {
  color: var(--el-color-success);
}

.text-danger {
  color: var(--el-color-danger);
}

.text-soft {
  color: var(--color-text-soft);
}

/* 下发弹窗 */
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
  width: 100px;
}

.issuance-warning {
  font-size: 12px;
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
  padding: 6px 10px;
  border-radius: 6px;
}

/* 手动添加设备 */
.add-device-search {
  margin-bottom: 12px;
}

.add-device-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 300px;
  overflow-y: auto;
}

.add-device-item {
  padding: 6px 8px;
  border-radius: 4px;
}

.add-device-item:hover {
  background: var(--color-background-soft);
}

.add-device-name {
  font-size: 13px;
  font-weight: 500;
}

.add-device-ip {
  font-size: 11px;
  color: var(--color-text-soft);
  font-family: monospace;
  margin-left: 8px;
}

.add-device-empty {
  text-align: center;
  padding: 24px;
  color: var(--color-text-soft);
  font-size: 13px;
}
</style>
