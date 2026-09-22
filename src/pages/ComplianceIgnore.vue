<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  InfoFilled,
  Plus,
  Upload,
  Download,
  Delete,
  Edit,
  QuestionFilled,
} from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import SelectDialogPicker from '@/components/选择弹窗.vue';
import { mockComplianceDevices, mockIgnoreRules } from '@/api/mock/compliance-analysis';
import { mockPolicies } from '@/api/mock/security-policy';
import type { IgnoreRule } from '@/types/compliance-analysis';

const ruleList = ref<IgnoreRule[]>(mockIgnoreRules);

const TYPE_HINT =
  '<div>· 符合匹配条件的策略合规分析时直接跳过，源 IP、目的 IP、端口至少填写一项，可同时配置 1~3 项，同时配置取「且」关系</div><div>· 指定策略仅针对指定策略进行忽略</div>';

function policyDisplayName(ref: { id: string; name: string }): string {
  if (ref.name && ref.id && ref.name !== ref.id) return `${ref.name}（${ref.id}）`;
  return ref.name || ref.id || '';
}

function formatPolicyList(row: IgnoreRule): string {
  return (row.policies ?? []).map(policyDisplayName).join(', ');
}

async function removeRule(row: IgnoreRule) {
  try {
    await ElMessageBox.confirm('删除后下次合规分析将重新分析该策略，确定删除？', '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
    const idx = ruleList.value.findIndex((r) => r.id === row.id);
    if (idx >= 0) ruleList.value.splice(idx, 1);
    ElMessage.success('已删除');
  } catch {
    // 取消
  }
}

/* 多选与批量删除/导出 */
const selectedRows = ref<IgnoreRule[]>([]);

function onSelectionChange(rows: IgnoreRule[]) {
  selectedRows.value = rows;
}

async function batchRemove() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先选择要删除的数据');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedRows.value.length} 条规则？`, '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
    const ids = new Set(selectedRows.value.map((r) => r.id));
    for (let i = ruleList.value.length - 1; i >= 0; i--) {
      if (ids.has(ruleList.value[i]!.id)) ruleList.value.splice(i, 1);
    }
    selectedRows.value = [];
    ElMessage.success('已删除');
  } catch {
    // 取消
  }
}

function exportAll() {
  ElMessage.info('导出忽略名单（占位）');
}

/* 防火墙与策略选择器数据源 */
type PolicyPickerItem = {
  id: string;
  name: string;
  src: string;
  dst: string;
  service: string;
};

const firewallOptions = computed(() =>
  mockComplianceDevices.map((d) => ({ id: d.deviceId, name: `${d.deviceName}（${d.ip}）` })),
);

const policyPickerItems = computed<PolicyPickerItem[]>(() =>
  mockPolicies
    .filter((p) => !addForm.firewallId || p.deviceId === addForm.firewallId)
    .map((p) => ({
      id: p.id,
      name: p.name,
      src: (p.srcIp ?? []).join(', '),
      dst: (p.dstIp ?? []).join(', '),
      service: (p.service ?? []).join(', '),
    })),
);

const policyPickerColumns = [
  { prop: 'id', label: '策略ID', width: 150 },
  { prop: 'name', label: '名称', minWidth: 160 },
  { prop: 'src', label: '源', minWidth: 130 },
  { prop: 'dst', label: '目的', minWidth: 130 },
  { prop: 'service', label: '端口', minWidth: 180 },
];

/* 新增/编辑 */
const addVisible = ref(false);
const editMode = ref<'add' | 'edit'>('add');
const editId = ref('');
const addForm = reactive<{
  type: 'feature' | 'policy';
  srcIp: string;
  dstIp: string;
  port: string;
  firewallId: string;
  policyIds: string[];
  remark: string;
}>({
  type: 'feature',
  srcIp: '',
  dstIp: '',
  port: '',
  firewallId: '',
  policyIds: [],
  remark: '',
});

function onTypeChange() {
  if (addForm.type === 'feature') {
    addForm.firewallId = '';
    addForm.policyIds = [];
  } else {
    addForm.srcIp = '';
    addForm.dstIp = '';
    addForm.port = '';
  }
}

function onFirewallChange() {
  addForm.policyIds = [];
}

function openAdd() {
  editMode.value = 'add';
  editId.value = '';
  addForm.type = 'feature';
  addForm.srcIp = '';
  addForm.dstIp = '';
  addForm.port = '';
  addForm.firewallId = '';
  addForm.policyIds = [];
  addForm.remark = '';
  addVisible.value = true;
}

function openEdit(row: IgnoreRule) {
  editMode.value = 'edit';
  editId.value = row.id;
  addForm.type = row.type;
  addForm.srcIp = row.srcIp ?? '';
  addForm.dstIp = row.dstIp ?? '';
  addForm.port = row.port ?? '';
  addForm.firewallId = row.firewallId ?? '';
  addForm.policyIds = (row.policies ?? []).map((p) => p.id);
  addForm.remark = row.remark ?? '';
  addVisible.value = true;
}

function saveAdd() {
  const remark = addForm.remark.trim();
  if (addForm.type === 'feature') {
    const srcIp = addForm.srcIp.trim();
    const dstIp = addForm.dstIp.trim();
    const port = addForm.port.trim();
    if (!srcIp && !dstIp && !port) {
      ElMessage.warning('源 IP、目的 IP、端口至少填写一项');
      return;
    }
    if (editMode.value === 'edit') {
      const row = ruleList.value.find((r) => r.id === editId.value);
      if (row) {
        row.type = 'feature';
        row.srcIp = srcIp || undefined;
        row.dstIp = dstIp || undefined;
        row.port = port || undefined;
        row.firewallId = undefined;
        row.firewallName = undefined;
        row.policies = undefined;
        row.remark = remark;
      }
    } else {
      ruleList.value.push({
        id: `ir-${Date.now()}`,
        type: 'feature',
        srcIp: srcIp || undefined,
        dstIp: dstIp || undefined,
        port: port || undefined,
        remark,
        createdAt: new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-'),
      });
    }
  } else {
    if (!addForm.firewallId) {
      ElMessage.warning('请先选择防火墙');
      return;
    }
    if (!addForm.policyIds.length) {
      ElMessage.warning('请选择需要忽略的策略');
      return;
    }
    const firewall = mockComplianceDevices.find((d) => d.deviceId === addForm.firewallId);
    const policies = addForm.policyIds.flatMap((id) => {
      const p = mockPolicies.find((x) => x.id === id);
      return p ? [{ id: p.id, name: p.name }] : [];
    });
    if (editMode.value === 'edit') {
      const row = ruleList.value.find((r) => r.id === editId.value);
      if (row) {
        row.type = 'policy';
        row.firewallId = firewall?.deviceId;
        row.firewallName = firewall?.deviceName;
        row.policies = policies;
        row.srcIp = undefined;
        row.dstIp = undefined;
        row.port = undefined;
        row.remark = remark;
      }
    } else {
      ruleList.value.push({
        id: `ir-${Date.now()}`,
        type: 'policy',
        firewallId: firewall?.deviceId,
        firewallName: firewall?.deviceName,
        policies,
        remark,
        createdAt: new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-'),
      });
    }
  }
  addVisible.value = false;
  ElMessage.success(editMode.value === 'edit' ? '已保存' : '已新增忽略规则');
}

function batchImport() {
  ElMessage.info('批量导入忽略名单（占位）');
}
</script>

<template>
  <section class="compliance-ignore-page">
    <PageHeader title="违规忽略" subtitle="条件匹配预忽略与已忽略策略管理" variant="simple">
      <template #actions>
        <DialogPrototypeDoc
          doc-url="/docs/pages/compliance-analysis/ignore.md"
          business-short-name="违规忽略"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent class="ci-page-content">
      <div class="table-toolbar">
        <ElTooltip content="新增" placement="top">
          <ElButton type="primary" size="small" @click="openAdd"
            ><ElIcon><Plus /></ElIcon
          ></ElButton>
        </ElTooltip>
        <ElTooltip content="批量导入" placement="top">
          <ElButton type="primary" size="small" @click="batchImport"
            ><ElIcon><Upload /></ElIcon
          ></ElButton>
        </ElTooltip>
        <ElTooltip content="导出" placement="top">
          <ElButton type="primary" size="small" @click="exportAll"
            ><ElIcon><Download /></ElIcon
          ></ElButton>
        </ElTooltip>
        <ElTooltip content="删除" placement="top">
          <ElButton type="danger" size="small" :disabled="!selectedRows.length" @click="batchRemove"
            ><ElIcon><Delete /></ElIcon
          ></ElButton>
        </ElTooltip>
      </div>

      <div class="policy-table-container">
        <ElTable :data="ruleList" border height="100%" @selection-change="onSelectionChange">
          <ElTableColumn type="selection" width="46" />
          <ElTableColumn label="类型" width="100" align="center">
            <template #default="{ row }">
              <ElTag
                :type="row.type === 'feature' ? 'info' : 'warning'"
                size="small"
                effect="light"
              >
                {{ row.type === 'feature' ? '条件匹配' : '指定策略' }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="源IP" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.srcIp || '' }}</template>
          </ElTableColumn>
          <ElTableColumn label="目的IP" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.dstIp || '' }}</template>
          </ElTableColumn>
          <ElTableColumn label="端口" width="100" align="center">
            <template #default="{ row }">{{ row.port || '' }}</template>
          </ElTableColumn>
          <ElTableColumn label="策略" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">{{ formatPolicyList(row) }}</template>
          </ElTableColumn>
          <ElTableColumn prop="remark" label="备注" min-width="160" show-overflow-tooltip />
          <ElTableColumn prop="createdAt" label="创建时间" width="180" />
          <ElTableColumn label="操作" min-width="100" class-name="op-column" fixed="right">
            <template #default="{ row }">
              <div class="op-cell">
                <ElTooltip v-if="row.type === 'feature'" content="编辑" placement="top">
                  <ElButton link type="primary" size="small" @click="openEdit(row)"
                    ><ElIcon><Edit /></ElIcon
                  ></ElButton>
                </ElTooltip>
                <ElTooltip content="删除" placement="top">
                  <ElButton link type="danger" size="small" @click="removeRule(row)"
                    ><ElIcon><Delete /></ElIcon
                  ></ElButton>
                </ElTooltip>
              </div>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </PageContent>

    <!-- 新增/编辑弹窗 -->
    <ElDialog
      v-model="addVisible"
      :title="editMode === 'add' ? '新增忽略' : '编辑忽略规则'"
      width="520px"
      :close-on-click-modal="false"
    >
      <div class="ci-add">
        <div class="ci-add__field">
          <span class="ci-add__label">
            类型
            <ElTooltip :content="TYPE_HINT" raw-content placement="top">
              <ElIcon class="ci-add__hint"><QuestionFilled /></ElIcon>
            </ElTooltip>
          </span>
          <ElRadioGroup v-model="addForm.type" @change="onTypeChange">
            <ElRadio value="feature">条件匹配</ElRadio>
            <ElRadio value="policy">指定策略</ElRadio>
          </ElRadioGroup>
        </div>

        <template v-if="addForm.type === 'feature'">
          <div class="ci-add__field">
            <span class="ci-add__label">源 IP</span>
            <ElInput
              v-model="addForm.srcIp"
              placeholder="精确匹配，如 192.168.1.10"
              style="flex: 1"
            />
          </div>
          <div class="ci-add__field">
            <span class="ci-add__label">目的 IP</span>
            <ElInput v-model="addForm.dstIp" placeholder="精确匹配，如 10.9.9.9" style="flex: 1" />
          </div>
          <div class="ci-add__field">
            <span class="ci-add__label">端口</span>
            <ElInput v-model="addForm.port" placeholder="精确匹配，如 445" style="flex: 1" />
          </div>
          <div class="ci-add__field">
            <span class="ci-add__label">备注</span>
            <ElInput v-model="addForm.remark" placeholder="选填" style="flex: 1" />
          </div>
          <p class="ci-add__tip">
            源 IP、目的 IP、端口至少填写一项，可同时配置 1~3
            项；同时配置取「且」关系，均精确匹配后忽略。
          </p>
        </template>

        <template v-else>
          <div class="ci-add__field">
            <span class="ci-add__label">防火墙</span>
            <ElSelect
              v-model="addForm.firewallId"
              placeholder="请选择防火墙"
              clearable
              style="flex: 1"
              @change="onFirewallChange"
            >
              <ElOption v-for="f in firewallOptions" :key="f.id" :label="f.name" :value="f.id" />
            </ElSelect>
          </div>
          <div class="ci-add__field">
            <span class="ci-add__label">策略</span>
            <div style="flex: 1">
              <SelectDialogPicker
                v-model="addForm.policyIds"
                multiple
                :disabled="!addForm.firewallId"
                :items="policyPickerItems"
                row-key="id"
                name-key="name"
                title="选择策略"
                placeholder="请先选择防火墙"
                search-placeholder="输入策略名称搜索"
                :columns="policyPickerColumns"
                :table-max-height="440"
              />
            </div>
          </div>
          <div class="ci-add__field">
            <span class="ci-add__label">备注</span>
            <ElInput v-model="addForm.remark" placeholder="选填" style="flex: 1" />
          </div>
        </template>
      </div>
      <template #footer>
        <ElButton @click="addVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveAdd">保存</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.compliance-ignore-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.ci-page-content {
  padding: 16px;
}

.ci-tabs {
  margin-bottom: 8px;
}

.ci-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.ci-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ci-add {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ci-add__field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ci-add__label {
  min-width: 72px;
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 400;
  color: var(--el-text-color-primary);
  line-height: 32px;
}

.ci-add__tip {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ci-add__hint {
  margin-left: 4px;
  color: var(--el-text-color-secondary);
  cursor: help;
}
</style>
