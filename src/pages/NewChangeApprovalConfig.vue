<script setup lang="ts">
/**
 * 新变更 - 审批流程配置 页面
 *
 * 从变更审批页"配置管理"下拉进入。
 * 支持：过滤、CRUD、多步骤配置（人工审批/自动审批/通知）、默认标记、停用删除保护。
 */
import { ref, computed, reactive, watch, onMounted, onUnmounted } from 'vue'
import {
  ElButton, ElDialog, ElForm, ElFormItem, ElInput, ElSelect, ElOption,
  ElTable, ElTableColumn, ElTag, ElMessage, ElMessageBox,
  ElPopover, ElSwitch, ElInputNumber, ElTooltip, ElIcon, ElPagination,
} from 'element-plus'
import { Plus, Delete, Edit, Filter, Search, RefreshRight, InfoFilled } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import PageContent from '@/components/PageContent.vue'
import PageDocDialog from '@/components/PageDocDialog.vue'
import { useNewChangeOpenManageStore, ALL_APPROVAL_SOURCES, INACTIVE_SOURCES, MOCK_USERS, MOCK_ROLES, type ApprovalStep, type ApprovalFlowConfig, type ApprovalSource, type NodeType, type ApproveMode } from '@/stores/newChangeOpenManage'

const store = useNewChangeOpenManageStore()

// ── 页面说明（样式结构参考安全策略页面说明） ──
const pageDocTopActions = [
  {
    key: 'workbench-approval-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/workbench-approval-prd.md',
    subDialogTitle: 'PRD查看',
  },
];

// ── 过滤 ──
const filterName = ref('')
const filterSource = ref('')
const filterStatus = ref('')
const filterCreator = ref('')
const moreFilters = reactive({ keyword: '', remark: '' })
const moreFilterVisible = ref(false)

const filteredList = computed(() => {
  return store.flowConfigs.filter(c => {
    if (filterName.value && !c.name.includes(filterName.value)) return false
    if (filterSource.value && c.source !== filterSource.value) return false
    if (filterStatus.value && c.status !== filterStatus.value) return false
    if (filterCreator.value && !c.createdBy.includes(filterCreator.value)) return false
    if (moreFilters.keyword && !c.name.includes(moreFilters.keyword) && !c.remark.includes(moreFilters.keyword)) return false
    if (moreFilters.remark && !c.remark.includes(moreFilters.remark)) return false
    return true
  })
})

function resetFilters() {
  filterName.value = ''
  filterSource.value = ''
  filterStatus.value = ''
  filterCreator.value = ''
  moreFilters.keyword = ''
  moreFilters.remark = ''
}

/** 查询按钮：回到第一页（过滤条件均为响应式） */
function applyQuery() {
  page.value = 1
}

// ── 分页与表格高度 ──
const page = ref(1)
const pageSize = ref(10)
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]
const paginatedList = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

watch([filterName, filterSource, filterStatus, filterCreator, pageSize], () => {
  page.value = 1
})

const policyTableContainerRef = ref<HTMLElement | null>(null)
const tableMaxHeight = ref<number | string>(400)
let tableResizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (policyTableContainerRef.value) {
    tableResizeObserver = new ResizeObserver((entries) => {
      const ent = entries[0]
      if (ent?.contentRect?.height) tableMaxHeight.value = Math.floor(ent.contentRect.height)
    })
    tableResizeObserver.observe(policyTableContainerRef.value)
  }
})
onUnmounted(() => {
  if (tableResizeObserver) tableResizeObserver.disconnect()
})

function isInactiveSource(s: string): boolean {
  return INACTIVE_SOURCES.includes(s as ApprovalSource)
}

// ── 配置弹窗 ──
const dialogVisible = ref(false)
const dialogTitle = ref('添加配置')
const editingId = ref<string | null>(null)
const configSaving = ref(false)

const form = reactive({
  name: '',
  source: '策略开通（新）' as ApprovalSource,
  status: '启用' as '启用' | '停用',
  remark: '',
  steps: [] as ApprovalStep[],
  isDefault: false,
})

function openAdd() {
  dialogTitle.value = '添加配置'
  editingId.value = null
  form.name = ''
  form.source = '策略开通（新）'
  form.status = '启用'
  form.remark = ''
  form.steps = []
  form.isDefault = false
  dialogVisible.value = true
}

function openEdit(config: ApprovalFlowConfig) {
  dialogTitle.value = '编辑配置'
  editingId.value = config.id
  form.name = config.name
  form.source = config.source
  form.status = config.status
  form.remark = config.remark
  form.steps = config.steps.map(s => ({ ...s, users: [...s.users], roles: [...s.roles] }))
  form.isDefault = config.isDefault
  dialogVisible.value = true
}

function validateSteps(): string | null {
  if (form.steps.length === 0) return '请至少添加一个审批步骤'
  const orders = form.steps.map(s => s.order).sort((a, b) => a - b)
  for (let i = 0; i < orders.length; i++) {
    if (orders[i] !== i + 1) return '节点顺序必须从 1 开始连续不重复'
  }
  for (const s of form.steps) {
    if (!s.name.trim()) return '存在未命名的步骤'
    if (s.nodeType !== '自动审批' && s.users.length === 0 && s.roles.length === 0) {
      return `步骤「${s.name}」需至少选择用户或角色之一`
    }
  }
  return null
}

function saveConfig() {
  if (!form.name.trim()) { ElMessage.warning('请输入配置名称'); return }
  const stepErr = validateSteps()
  if (stepErr) { ElMessage.warning(stepErr); return }

  const payload = {
    name: form.name.trim(),
    source: form.source,
    status: form.status,
    remark: form.remark,
    steps: form.steps.map(s => ({ ...s })),
    isDefault: form.isDefault,
  }

  configSaving.value = true
  try {
    if (editingId.value) {
      store.updateFlow(editingId.value, payload)
      ElMessage.success('已更新')
    } else {
      store.addFlow(payload)
      ElMessage.success('已添加')
    }
    dialogVisible.value = false
  } finally {
    configSaving.value = false
  }
}

function removeConfig(config: ApprovalFlowConfig) {
  ElMessageBox.confirm(`确定删除配置「${config.name}」？`, '提示', { type: 'warning' })
    .then(() => {
      const result = store.removeFlow(config.id)
      if (result.ok) ElMessage.success('已删除')
      else ElMessage.warning(result.reason)
    })
    .catch(() => {})
}

function toggleStatus(config: ApprovalFlowConfig) {
  const next = config.status === '启用' ? '停用' : '启用'
  ElMessageBox.confirm(`确认${next}审批流程「${config.name}」？`, '提示', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' })
    .then(() => {
      const result = store.toggleFlowStatus(config.id, next)
      if (result.ok) ElMessage.success(`已${next}`)
      else ElMessage.warning(result.reason)
    })
    .catch(() => {})
}

function setDefault(config: ApprovalFlowConfig) {
  if (config.isDefault) return
  ElMessageBox.confirm(`将「${config.name}」设为该来源的默认审批流程？`, '提示', { type: 'info' })
    .then(() => {
      store.updateFlow(config.id, { isDefault: true })
      ElMessage.success('已设为默认')
    })
    .catch(() => {})
}

// ── 步骤弹窗 ──
const stepDialogVisible = ref(false)
const stepEditingId = ref<string | null>(null)
const stepForm = reactive({
  name: '',
  nodeType: '人工审批' as NodeType,
  users: [] as string[],
  roles: [] as string[],
  order: 1,
  approveMode: 'or' as ApproveMode,
})

const nodeTypeOptions: NodeType[] = ['人工审批', '自动审批', '通知']

function openAddStep() {
  stepEditingId.value = null
  stepForm.name = ''
  stepForm.nodeType = '人工审批'
  stepForm.users = []
  stepForm.roles = []
  stepForm.order = form.steps.length + 1
  stepForm.approveMode = 'or'
  stepDialogVisible.value = true
}

function openEditStep(step: ApprovalStep) {
  stepEditingId.value = step.id
  stepForm.name = step.name
  stepForm.nodeType = step.nodeType
  stepForm.users = [...step.users]
  stepForm.roles = [...step.roles]
  stepForm.order = step.order
  stepForm.approveMode = step.approveMode
  stepDialogVisible.value = true
}

function saveStep() {
  if (!stepForm.name.trim()) { ElMessage.warning('请输入步骤名称'); return }
  if (stepForm.nodeType !== '自动审批' && stepForm.users.length === 0 && stepForm.roles.length === 0) {
    ElMessage.warning('人工审批/通知需至少选择用户或角色之一')
    return
  }
  const data: ApprovalStep = {
    id: stepEditingId.value || `step_${Date.now()}`,
    name: stepForm.name.trim(),
    nodeType: stepForm.nodeType,
    users: [...stepForm.users],
    roles: [...stepForm.roles],
    order: stepForm.order,
    approveMode: stepForm.approveMode,
  }
  if (stepEditingId.value) {
    const idx = form.steps.findIndex(s => s.id === stepEditingId.value)
    if (idx >= 0) form.steps[idx] = data
  } else {
    form.steps.push(data)
  }
  form.steps.sort((a, b) => a.order - b.order)
  stepDialogVisible.value = false
}

function removeStep(stepId: string) {
  ElMessageBox.confirm('确认删除该审批步骤？', '提示', { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' })
    .then(() => { form.steps = form.steps.filter(s => s.id !== stepId) })
    .catch(() => {})
}

function stepTypeTag(type: NodeType): 'warning' | 'success' | 'info' {
  if (type === '人工审批') return 'warning'
  if (type === '自动审批') return 'success'
  return 'info'
}
</script>

<template>
  <section class="new-change-page">
    <PageHeader title="审批流程配置" subtitle="配置各来源的审批流程与步骤" variant="simple">
      <template #actions>
        <PageDocDialog
          doc-url="/docs/pages/dialogs/new-change-approval-config.md"
          business-short-name="新变更"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
          :top-actions="pageDocTopActions"
        />
      </template>
    </PageHeader>

    <PageContent>
      <!-- 查询过滤区（分区样式对齐变更审批页） -->
      <div class="query-filters">
        <ElInput v-model="filterName" placeholder="配置名称" clearable style="width:160px" size="small" />
        <ElSelect v-model="filterSource" placeholder="来源" clearable style="width:170px" size="small">
          <ElOption v-for="s in ALL_APPROVAL_SOURCES" :key="s" :label="isInactiveSource(s) ? `${s}（暂未启用）` : s" :value="s" :disabled="isInactiveSource(s)" />
        </ElSelect>
        <ElSelect v-model="filterStatus" placeholder="状态" clearable style="width:100px" size="small">
          <ElOption label="启用" value="启用" />
          <ElOption label="停用" value="停用" />
        </ElSelect>
        <ElInput v-model="filterCreator" placeholder="创建人" clearable style="width:130px" size="small" />

        <ElPopover v-model:visible="moreFilterVisible" placement="bottom-start" :width="300" trigger="click">
          <template #reference>
            <ElButton :icon="Filter" circle size="small" />
          </template>
          <div class="more-filters">
            <div class="more-row"><label>关键字</label><ElInput v-model="moreFilters.keyword" size="small" /></div>
            <div class="more-row"><label>备注</label><ElInput v-model="moreFilters.remark" size="small" /></div>
          </div>
        </ElPopover>

        <ElButton size="small" :icon="Search" @click="applyQuery">查询</ElButton>
        <ElButton size="small" :icon="RefreshRight" @click="resetFilters">重置</ElButton>
      </div>

      <!-- 列表操作区（图标按钮样式对齐变更审批页） -->
      <div class="table-toolbar">
        <div class="policy-open__toolbar-btns">
          <ElTooltip content="新建" placement="top">
            <ElButton type="primary" size="small" @click="openAdd"><ElIcon><Plus /></ElIcon></ElButton>
          </ElTooltip>
        </div>
        <div class="table-toolbar__right"></div>
      </div>

      <!-- 配置列表（列表样式对齐变更审批页） -->
      <div ref="policyTableContainerRef" class="policy-table-container">
        <ElTable :data="paginatedList" :max-height="tableMaxHeight" border stripe size="small">
          <ElTableColumn prop="name" label="配置名称" min-width="160" />
        <ElTableColumn prop="source" label="来源" width="150">
          <template #default="{ row }">
            <span :class="{ 'text-soft': isInactiveSource(row.source) }">
              {{ row.source }}{{ isInactiveSource(row.source) ? '（暂未启用）' : '' }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="80">
          <template #default="{ row }">
            <ElTag :type="row.status === '启用' ? 'success' : 'info'" size="small">{{ row.status }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="默认" width="70">
          <template #default="{ row }">
            <ElTag v-if="row.isDefault" type="primary" size="small">默认</ElTag>
            <span v-else class="text-soft">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="步骤数" width="70">
          <template #default="{ row }">{{ row.steps.length }}</template>
        </ElTableColumn>
        <ElTableColumn label="步骤概要" min-width="220">
          <template #default="{ row }">
            <div class="step-summary">
              <ElTooltip
                v-for="s in row.steps"
                :key="s.id"
                :content="`${s.order}.${s.name}(${s.nodeType}${s.nodeType === '人工审批' ? `·${s.approveMode === 'or' ? '或签' : '会签'}` : ''})`"
              >
                <ElTag :type="stepTypeTag(s.nodeType)" size="small" style="margin:1px">
                  {{ s.order }}.{{ s.name }}
                </ElTag>
              </ElTooltip>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="remark" label="备注" min-width="100" />
        <ElTableColumn prop="createdAt" label="创建时间" width="160" />
        <ElTableColumn prop="createdBy" label="创建人" width="80" />
        <ElTableColumn prop="updatedAt" label="修改时间" width="160" />
        <ElTableColumn prop="updatedBy" label="修改人" width="80" />
        <ElTableColumn label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <div class="op-cell">
              <ElButton link size="small" :icon="Edit" @click="openEdit(row)">编辑</ElButton>
              <ElButton link size="small" @click="setDefault(row)">设为默认</ElButton>
              <ElButton link size="small" @click="toggleStatus(row)">{{ row.status === '启用' ? '停用' : '启用' }}</ElButton>
              <ElButton link size="small" :icon="Delete" type="danger" @click="removeConfig(row)">删除</ElButton>
            </div>
          </template>
        </ElTableColumn>
        </ElTable>
      </div>

      <div class="table-pagination">
        <ElPagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="PAGE_SIZE_OPTIONS"
          :total="filteredList.length"
          layout="total, sizes, prev, pager, next"
          background
          size="small"
        />
      </div>
    </PageContent>

    <!-- 配置弹窗 -->
    <ElDialog v-model="dialogVisible" :title="dialogTitle" width="800px" destroy-on-close>
      <ElForm label-width="80px" size="small">
        <ElFormItem label="名称" required>
          <ElInput v-model="form.name" maxlength="64" />
        </ElFormItem>
        <ElFormItem label="来源" required>
          <ElSelect v-model="form.source" style="width:220px">
            <ElOption v-for="s in ALL_APPROVAL_SOURCES" :key="s" :label="isInactiveSource(s) ? `${s}（暂未启用）` : s" :value="s" :disabled="isInactiveSource(s)" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="状态">
          <ElSwitch v-model="form.status" active-value="启用" inactive-value="停用" />
        </ElFormItem>
        <ElFormItem label="默认流程">
          <ElSwitch v-model="form.isDefault" />
          <span class="form-hint">同一来源仅一套默认</span>
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="form.remark" type="textarea" :rows="2" maxlength="255" />
        </ElFormItem>

        <ElFormItem label="审批步骤">
          <div class="steps-section">
            <ElButton :icon="Plus" size="small" type="primary" style="margin-bottom:8px" @click="openAddStep">添加步骤</ElButton>
            <ElTable :data="form.steps" size="small" class="steps-table">
              <ElTableColumn prop="order" label="顺序" width="60" />
              <ElTableColumn prop="name" label="步骤名称" min-width="110" />
              <ElTableColumn label="节点类型" width="90">
                <template #default="{ row: s }">
                  <ElTag :type="stepTypeTag(s.nodeType)" size="small">{{ s.nodeType }}</ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn label="审批方式" width="80">
                <template #default="{ row: s }">
                  <span v-if="s.nodeType === '人工审批'">{{ s.approveMode === 'or' ? '或签' : '会签' }}</span>
                  <span v-else class="text-soft">—</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="用户/角色" min-width="150">
                <template #default="{ row: s }">
                  <span v-if="s.nodeType === '自动审批'" class="text-soft">—</span>
                  <span v-else>{{ [...s.users, ...s.roles].join('、') || '未指定' }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="操作" width="100">
                <template #default="{ row: s }">
                  <ElButton link size="small" :icon="Edit" @click="openEditStep(s)">编辑</ElButton>
                  <ElButton link size="small" :icon="Delete" type="danger" @click="removeStep(s.id)">删除</ElButton>
                </template>
              </ElTableColumn>
            </ElTable>
          </div>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton size="small" @click="dialogVisible = false">取消</ElButton>
        <ElButton size="small" type="primary" :loading="configSaving" @click="saveConfig">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 步骤编辑弹窗 -->
    <ElDialog v-model="stepDialogVisible" :title="stepEditingId ? '编辑步骤' : '添加步骤'" width="520px" destroy-on-close>
      <ElForm label-width="90px" size="small">
        <ElFormItem label="步骤名称" required>
          <ElInput v-model="stepForm.name" maxlength="32" />
        </ElFormItem>
        <ElFormItem label="节点类型" required>
          <ElSelect v-model="stepForm.nodeType" style="width:200px">
            <ElOption v-for="t in nodeTypeOptions" :key="t" :label="t" :value="t" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="节点顺序" required>
          <ElInputNumber v-model="stepForm.order" :min="1" :max="5" />
          <span class="form-hint">1-5，连续不重复</span>
        </ElFormItem>

        <template v-if="stepForm.nodeType !== '自动审批'">
          <ElFormItem label="系统用户">
            <ElSelect v-model="stepForm.users" multiple placeholder="选择用户" style="width:100%">
              <ElOption v-for="u in MOCK_USERS" :key="u" :label="u" :value="u" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem label="系统角色">
            <ElSelect v-model="stepForm.roles" multiple placeholder="选择角色" style="width:100%">
              <ElOption v-for="r in MOCK_ROLES" :key="r" :label="r" :value="r" />
            </ElSelect>
          </ElFormItem>
        </template>

        <!-- 仅人工审批可配 -->
        <template v-if="stepForm.nodeType === '人工审批'">
          <ElFormItem label="审批方式">
            <ElSelect v-model="stepForm.approveMode" style="width:200px">
              <ElOption label="或签（任一通过即通过）" value="or" />
              <ElOption label="会签（全部通过才通过）" value="and" />
            </ElSelect>
          </ElFormItem>
        </template>
      </ElForm>
      <template #footer>
        <ElButton size="small" @click="stepDialogVisible = false">取消</ElButton>
        <ElButton size="small" type="primary" @click="saveStep">确定</ElButton>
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

/* 页面内容区受限高：列表区域铺满，表格内部滚动，翻页器固定底部（对齐变更审批页） */
.new-change-page :deep(.page-content) {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden !important;
}

/* 查询过滤区（分区样式对齐变更审批页） */
.query-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0 0 12px;
  padding: 12px 14px;
  background: var(--color-background-soft, rgba(148, 163, 184, 0.08));
  border-radius: 8px;
  flex-shrink: 0;
}

/* 列表操作按钮组（对齐变更审批页工具栏） */
.policy-open__toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  flex-shrink: 0;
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

.step-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}

.steps-table {
  width: 100%;
}

.steps-section {
  width: 100%;
}

.text-soft {
  color: var(--color-text-soft);
}

.form-hint {
  margin-left: 8px;
  font-size: 12px;
  color: var(--color-text-soft);
}
</style>
