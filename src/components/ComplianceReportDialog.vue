<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Download } from '@element-plus/icons-vue';
import { createComplianceReport, mockIgnoreRules } from '@/api/mock/compliance-analysis';
import type {
  ComplianceReport,
  ComplianceReportGroupKey,
  ComplianceReportPolicyItem,
} from '@/types/compliance-analysis';

const props = defineProps<{
  modelValue: boolean;
  device: { deviceId?: string; deviceName: string; deviceIp?: string; model?: string };
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void;
}>();

const report = ref<ComplianceReport | null>(null);

watch(
  () => props.modelValue,
  (v) => {
    if (v) {
      report.value = createComplianceReport(
        props.device.deviceName,
        props.device.deviceIp,
        props.device.model,
      );
    }
  },
  { immediate: true },
);

const violationGroups: ComplianceReportGroupKey[] = ['highRiskPort', 'riskPolicy'];

function isViolationGroup(key: ComplianceReportGroupKey): boolean {
  return violationGroups.includes(key);
}

function policyLabel(row: ComplianceReportPolicyItem): string {
  const name = row.policyName;
  const id = row.policyId;
  if (name && id && name !== id) return `${name}（${id}）`;
  return name || id || '';
}

function levelType(level: string): 'danger' | 'warning' | 'info' {
  if (level === '高') return 'danger';
  if (level === '中') return 'warning';
  return 'info';
}

const violationMax = computed(() =>
  Math.max(1, ...(report.value?.violationDistribution ?? []).map((d) => d.count)),
);
const riskMax = computed(() =>
  Math.max(1, ...(report.value?.riskDistribution ?? []).map((d) => d.count)),
);

function ignorePolicy(item: ComplianceReportPolicyItem) {
  mockIgnoreRules.push({
    id: `ir-${Date.now()}`,
    type: 'policy',
    firewallId: props.device.deviceId,
    firewallName: props.device.deviceName,
    policies: [{ id: item.policyId, name: item.policyName }],
    remark: '',
    createdAt: new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-'),
  });
  ElMessage.success('已加入违规忽略');
}

function exportReport() {
  ElMessage.info('导出报告（占位）');
}
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    width="94%"
    top="3vh"
    class="compliance-report-dialog"
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <template #header>
      <div v-if="report" class="cr-header">
        <div class="cr-header__title">
          {{ report.deviceName }}{{ report.deviceIp ? ` ${report.deviceIp}` : '' }} 合规分析报告
        </div>
        <div class="cr-header__meta">
          / {{ report.model }} / 合规分析时间: {{ report.analyzeTime }}
        </div>
      </div>
    </template>

    <div v-if="report" class="cr-body">
      <div class="cr-toolbar">
        <div class="cr-summary">
          总策略{{ report.totalPolicies }}　|　拒绝策略{{ report.denyPolicies }}　|　允许策略{{
            report.allowPolicies
          }}
        </div>
        <ElButton size="small" @click="exportReport">
          <ElIcon><Download /></ElIcon>
          导出报告
        </ElButton>
      </div>

      <div class="cr-cards">
        <div class="cr-card cr-card--danger">
          <div class="cr-card__num">{{ report.stats.violation }}</div>
          <div class="cr-card__label">违规策略</div>
          <div class="cr-card__rate">{{ report.stats.violationRate }}</div>
        </div>
        <div class="cr-card cr-card--success">
          <div class="cr-card__num">{{ report.stats.compliant }}</div>
          <div class="cr-card__label">合规策略</div>
          <div class="cr-card__rate">{{ report.stats.compliantRate }}</div>
        </div>
        <div class="cr-card cr-card--warning">
          <div class="cr-card__num">{{ report.stats.noMatrix }}</div>
          <div class="cr-card__label">未找到矩阵规则策略</div>
          <div class="cr-card__rate">{{ report.stats.noMatrixRate }}</div>
        </div>
        <div class="cr-card cr-card--info">
          <div class="cr-card__num">{{ report.stats.ignored }}</div>
          <div class="cr-card__label">违规忽略策略</div>
          <div class="cr-card__rate">{{ report.stats.ignoredRate }}</div>
        </div>
      </div>

      <div class="cr-charts">
        <div class="cr-chart">
          <div class="cr-chart__title">违规分布</div>
          <div v-for="d in report.violationDistribution" :key="d.label" class="cr-bar-row">
            <span class="cr-bar-row__label">{{ d.label }}</span>
            <span class="cr-bar-row__track">
              <span
                class="cr-bar-row__fill"
                :style="{ width: `${(d.count / violationMax) * 100}%` }"
              />
            </span>
            <span class="cr-bar-row__num">{{ d.count }}</span>
          </div>
        </div>
        <div class="cr-chart">
          <div class="cr-chart__title">风险分布</div>
          <div v-for="d in report.riskDistribution" :key="d.label" class="cr-bar-row">
            <span class="cr-bar-row__label">{{ d.label }}</span>
            <span class="cr-bar-row__track">
              <span
                class="cr-bar-row__fill cr-bar-row__fill--warning"
                :style="{ width: `${(d.count / riskMax) * 100}%` }"
              />
            </span>
            <span class="cr-bar-row__num">{{ d.count }}</span>
          </div>
        </div>
        <div class="cr-chart">
          <div class="cr-chart__title">等级分布</div>
          <div class="cr-level">
            <ElTag type="danger" size="small">高：{{ report.levelDistribution.high }}</ElTag>
            <ElTag type="warning" size="small">中：{{ report.levelDistribution.medium }}</ElTag>
            <ElTag type="info" size="small">低：{{ report.levelDistribution.low }}</ElTag>
          </div>
        </div>
      </div>

      <div v-for="group in report.groups" :key="group.key" class="cr-section">
        <div class="cr-section__head">
          <span class="cr-section__title">{{ group.title }}</span>
          <span class="cr-section__count">（{{ group.count }}）</span>
        </div>
        <ElTable :data="group.items" border size="small">
          <ElTableColumn type="index" label="序号" width="60" align="center" />
          <ElTableColumn label="策略名称/ID" min-width="190" show-overflow-tooltip>
            <template #default="{ row }">{{ policyLabel(row) }}</template>
          </ElTableColumn>
          <ElTableColumn prop="srcIp" label="源IP" min-width="140" show-overflow-tooltip />
          <ElTableColumn prop="snat" label="SNAT" min-width="110" show-overflow-tooltip />
          <ElTableColumn prop="dstIp" label="目的IP" min-width="140" show-overflow-tooltip />
          <ElTableColumn prop="dnat" label="DNAT" min-width="110" show-overflow-tooltip />
          <ElTableColumn prop="service" label="服务" min-width="150" show-overflow-tooltip />
          <ElTableColumn prop="action" label="动作" width="80" align="center" />
          <template v-if="isViolationGroup(group.key)">
            <ElTableColumn label="违规等级" width="90" align="center">
              <template #default="{ row }">
                <ElTag v-if="row.level" :type="levelType(row.level)" size="small">
                  {{ row.level }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn prop="content" label="违规内容" min-width="220" show-overflow-tooltip />
            <ElTableColumn label="操作" width="100" align="center" fixed="right">
              <template #default="{ row }">
                <ElButton link type="primary" size="small" @click="ignorePolicy(row)">
                  违规忽略
                </ElButton>
              </template>
            </ElTableColumn>
          </template>
          <template v-else-if="group.key === 'compliant'">
            <ElTableColumn prop="content" label="备注" min-width="160" show-overflow-tooltip />
          </template>
        </ElTable>
      </div>
    </div>

    <template #footer>
      <ElButton @click="emit('update:modelValue', false)">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.cr-header__title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.cr-header__meta {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.cr-body {
  max-height: 76vh;
  overflow-y: auto;
  padding-right: 4px;
}
.cr-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.cr-summary {
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.cr-cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 16px;
}
.cr-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 14px 16px;
}
.cr-card__num {
  font-size: 24px;
  font-weight: 600;
}
.cr-card__label {
  margin-top: 4px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.cr-card__rate {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.cr-card--danger .cr-card__num {
  color: var(--el-color-danger);
}
.cr-card--success .cr-card__num {
  color: var(--el-color-success);
}
.cr-card--warning .cr-card__num {
  color: var(--el-color-warning);
}
.cr-card--info .cr-card__num {
  color: var(--el-text-color-secondary);
}
.cr-charts {
  display: grid;
  grid-template-columns: 1.2fr 1.2fr 0.8fr;
  gap: 16px;
  margin-bottom: 16px;
}
.cr-chart__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}
.cr-bar-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.cr-bar-row__label {
  width: 150px;
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.cr-bar-row__track {
  flex: 1;
  height: 10px;
  border-radius: 5px;
  background: var(--el-fill-color-light);
  overflow: hidden;
}
.cr-bar-row__fill {
  display: block;
  height: 100%;
  border-radius: 5px;
  background: var(--el-color-danger);
}
.cr-bar-row__fill--warning {
  background: var(--el-color-warning);
}
.cr-bar-row__num {
  width: 28px;
  text-align: right;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.cr-level {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.cr-section {
  margin-bottom: 18px;
}
.cr-section__head {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin-bottom: 8px;
}
.cr-section__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.cr-section__count {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
