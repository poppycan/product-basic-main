<script setup lang="ts">
import { ref, computed, watch, reactive, provide, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Document, InfoFilled, Setting } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PolicyAnalysisHeaderActions from '@/components/PolicyAnalysisHeaderActions.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PageHeaderDocIcon from '@/components/PageHeaderDocIcon.vue';
import {
  getDefaultSecurityPolicyScoreSettings,
  getSecurityPolicyScoreSettings,
  setSecurityPolicyScoreSettings,
} from '@/api/mock/security-policy';
import type { SecurityPolicyScoreDimensionKey, SecurityPolicyScoreSettings } from '@/types/security-policy';

const route = useRoute();
const router = useRouter();
const pageDocVisible = ref(false);
const pageDocContent = ref('');
const pageDocLoading = ref(false);

const docPath = computed(() => {
  const path = route.path.replace(/^\//, '') || 'policy-analysis';
  return `/docs/pages/${path}.md`;
});

const isSecurityPolicy = computed(() => route.path === '/policy-analysis/security-policy');
const scoreSettingsVisible = ref(false);
const scoreSeverityVisible = ref(false);
const scoreSettingsVersion = ref(0);
const scoreSettingsDraft = reactive<SecurityPolicyScoreSettings>(getSecurityPolicyScoreSettings());
const severitySettingsDraft = reactive<SecurityPolicyScoreSettings>(getSecurityPolicyScoreSettings());
const scoreLevelSliderRef = ref<HTMLElement>();
const draggingThresholdKey = ref<'low' | 'medium' | null>(null);

provide('securityPolicyScoreSettingsVersion', scoreSettingsVersion);

const componentDocEntries = computed(() => {
  if (!isSecurityPolicy.value) return [];
  return [
    {
      key: 'security-policy-device-tree',
      label: '设备树（公共组件）',
      docUrl: '/docs/components/security-policy-device-tree.md',
    },
  ];
});

// 页头操作（仅安全策略页显示）
const addDeviceVisible = ref(false);
const uploadConfigVisible = ref(false);
function goOptimizeLog() {
  void router.push('/policy-analysis/optimize-log');
}
function goTagManage() {
  void router.push('/tag-manage');
}

const scoreDimensionTypeOptions = {
  quality: [
    { value: 'redundant', label: '冗余' },
    { value: 'noRoute', label: '无路由' },
    { value: 'conflict', label: '冲突' },
    { value: 'hidden', label: '隐藏' },
    { value: 'duplicate', label: '重复' },
    { value: 'emptyZone', label: '空区域' },
    { value: 'emptyObject', label: '空对象' },
    { value: 'mergeable', label: '可合并' },
  ],
  effectiveness: [
    { value: 'disabled', label: '已停用' },
    { value: 'expired', label: '已过期' },
  ],
  risk: [
    { value: 'matrixViolation', label: '矩阵访问违规' },
    { value: 'highRiskPort', label: '高危端口' },
    { value: 'broadPolicy', label: '宽泛策略' },
    { value: 'containsAny', label: '含any策略' },
    { value: 'remarkEmpty', label: '备注为空' },
    { value: 'logDisabled', label: '日志未启用' },
  ],
} as const;

const scoreSeveritySections = [
  { key: 'quality', label: '策略质量', items: scoreDimensionTypeOptions.quality },
  { key: 'effectiveness', label: '有效性', items: scoreDimensionTypeOptions.effectiveness },
  { key: 'risk', label: '风险与合规', items: scoreDimensionTypeOptions.risk },
  { key: 'lowHit', label: '低命中', items: [{ value: 'lowHit', label: '低命中策略' }] },
] as const satisfies ReadonlyArray<{
  key: SecurityPolicyScoreDimensionKey;
  label: string;
  items: readonly { value: string; label: string }[];
}>;

const scoreDimensionLabels: Record<SecurityPolicyScoreDimensionKey, string> = {
  quality: '策略质量',
  effectiveness: '有效性',
  risk: '风险与合规',
  lowHit: '低命中',
};

const scoreLevelThresholdMeta = [
  { key: 'low', segmentLabel: '低' },
  { key: 'medium', segmentLabel: '中' },
] as const;

const scoreWeightTotal = computed(() => {
  const dims = ['quality', 'effectiveness', 'risk', 'lowHit'] as const;
  return dims.reduce((sum, key) => sum + (scoreSettingsDraft[key].enabled ? Number(scoreSettingsDraft[key].weight || 0) : 0), 0);
});

const scoreLevelThresholds = computed(() => scoreSettingsDraft.scoreLevelThresholds);

const scoreLevelSegments = computed(() => {
  const { low, medium } = scoreLevelThresholds.value;
  return {
    low,
    medium,
    lowStyle: { left: '0%', width: `${low}%` },
    mediumStyle: { left: `${low}%`, width: `${Math.max(0, medium - low)}%` },
    highStyle: { left: `${medium}%`, width: `${Math.max(0, 100 - medium)}%` },
  };
});

function copyScoreSettings(target: SecurityPolicyScoreSettings, source: SecurityPolicyScoreSettings) {
  target.quality.enabled = source.quality.enabled;
  target.quality.weight = source.quality.weight;
  target.quality.selectedTypes = [...source.quality.selectedTypes];
  target.quality.severities = { ...source.quality.severities };
  target.effectiveness.enabled = source.effectiveness.enabled;
  target.effectiveness.weight = source.effectiveness.weight;
  target.effectiveness.selectedTypes = [...source.effectiveness.selectedTypes];
  target.effectiveness.severities = { ...source.effectiveness.severities };
  target.risk.enabled = source.risk.enabled;
  target.risk.weight = source.risk.weight;
  target.risk.selectedTypes = [...source.risk.selectedTypes];
  target.risk.severities = { ...source.risk.severities };
  target.lowHit.enabled = source.lowHit.enabled;
  target.lowHit.weight = source.lowHit.weight;
  target.lowHit.selectedTypes = ['lowHit'];
  target.lowHit.severities = { ...source.lowHit.severities };
  target.scoreLevelThresholds = { ...source.scoreLevelThresholds };
}

function copySeveritySettings(target: SecurityPolicyScoreSettings, source: SecurityPolicyScoreSettings) {
  target.quality.severities = { ...source.quality.severities };
  target.effectiveness.severities = { ...source.effectiveness.severities };
  target.risk.severities = { ...source.risk.severities };
  target.lowHit.severities = { ...source.lowHit.severities };
}

function normalizeSeverity(value: number | null | undefined) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(Number(value))));
}

function formatScoreNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function normalizeScoreThresholdValue(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(Number(value))));
}

function getSeverityValue(settings: SecurityPolicyScoreSettings, dimensionKey: SecurityPolicyScoreDimensionKey, typeKey: string) {
  return settings[dimensionKey].severities[typeKey] ?? 0;
}

function updateSeverityValue(dimensionKey: SecurityPolicyScoreDimensionKey, typeKey: string, value: number | undefined) {
  severitySettingsDraft[dimensionKey].severities[typeKey] = normalizeSeverity(value);
}

function validateSeveritySettings(settings: SecurityPolicyScoreSettings) {
  for (const section of scoreSeveritySections) {
    for (const item of section.items) {
      const severity = settings[section.key].severities[item.value] ?? NaN;
      if (!Number.isInteger(severity) || severity < 0 || severity > 100) {
        return `${scoreDimensionLabels[section.key]}-${item.label} 的严重度仅支持0到100的整数`;
      }
    }
  }
  return '';
}

const riskFormulaExample = computed(() => {
  const highRiskPort = getSeverityValue(scoreSettingsDraft, 'risk', 'highRiskPort');
  const broadPolicy = getSeverityValue(scoreSettingsDraft, 'risk', 'broadPolicy');
  const penalty = Math.min(100, Math.max(highRiskPort, broadPolicy) + 5);
  const weight = Number(scoreSettingsDraft.risk.weight || 0);
  const weightedPenalty = (weight / 100) * penalty;
  return {
    highRiskPort,
    broadPolicy,
    penalty,
    weight,
    weightedPenalty,
    weightedPenaltyText: formatScoreNumber(weightedPenalty),
  };
});

const formulaTooltipContent = computed(() => {
  const example = riskFormulaExample.value;
  return [
    '总分满分 100 分，仅对已启用维度参与计算。',
    '总分 = 100 - Σ(维度占比 × 维度扣分)。',
    '其中，维度扣分 = min(100, 最高严重度 + 5 × 同维度额外命中数)。',
    `示例：若同时命中高危端口 ${example.highRiskPort} 和宽泛策略 ${example.broadPolicy}，则该维度扣分为 ${example.penalty}；当风险与合规占比为 ${formatScoreNumber(example.weight)}% 时，该维度最终扣减 ${example.weightedPenaltyText} 分。`,
    `当总评分小于等于低分点 ${scoreLevelThresholds.value.low} 时，记为低评分策略。`,
  ].join('\n');
});

function updateScoreLevelThreshold(key: 'low' | 'medium', value: number) {
  const nextValue = normalizeScoreThresholdValue(value);
  const current = scoreSettingsDraft.scoreLevelThresholds;
  if (key === 'low') {
    current.low = Math.min(nextValue, current.medium - 1);
    return;
  }
  current.medium = Math.max(nextValue, current.low + 1);
}

function getSliderScoreByPointer(clientX: number) {
  const rect = scoreLevelSliderRef.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0) return 0;
  const percent = ((clientX - rect.left) / rect.width) * 100;
  return normalizeScoreThresholdValue(percent);
}

function onScoreThresholdPointerMove(event: MouseEvent) {
  if (!draggingThresholdKey.value) return;
  updateScoreLevelThreshold(draggingThresholdKey.value, getSliderScoreByPointer(event.clientX));
}

function stopScoreThresholdDrag() {
  draggingThresholdKey.value = null;
  window.removeEventListener('mousemove', onScoreThresholdPointerMove);
  window.removeEventListener('mouseup', stopScoreThresholdDrag);
}

function startScoreThresholdDrag(key: 'low' | 'medium', event: MouseEvent) {
  draggingThresholdKey.value = key;
  updateScoreLevelThreshold(key, getSliderScoreByPointer(event.clientX));
  window.addEventListener('mousemove', onScoreThresholdPointerMove);
  window.addEventListener('mouseup', stopScoreThresholdDrag);
}

onBeforeUnmount(() => {
  stopScoreThresholdDrag();
});

function syncScoreSettingsDraft() {
  copyScoreSettings(scoreSettingsDraft, getSecurityPolicyScoreSettings());
}

function openScoreSettings() {
  syncScoreSettingsDraft();
  scoreSettingsVisible.value = true;
}

function restoreDefaultScoreSettings() {
  copyScoreSettings(scoreSettingsDraft, getDefaultSecurityPolicyScoreSettings());
}

function openSeveritySettings() {
  copyScoreSettings(severitySettingsDraft, scoreSettingsDraft);
  scoreSeverityVisible.value = true;
}

function restoreDefaultSeveritySettings() {
  copySeveritySettings(severitySettingsDraft, getDefaultSecurityPolicyScoreSettings());
}

function saveSeveritySettings() {
  const error = validateSeveritySettings(severitySettingsDraft);
  if (error) {
    ElMessage.warning(error);
    return;
  }
  copySeveritySettings(scoreSettingsDraft, severitySettingsDraft);
  scoreSeverityVisible.value = false;
  ElMessage.success('严重度设置已应用到当前评分草稿');
}

function validateScoreSettings() {
  const dimensions = [
    { key: 'quality', label: '策略质量' },
    { key: 'effectiveness', label: '有效性' },
    { key: 'risk', label: '风险与合规' },
    { key: 'lowHit', label: '低命中' },
  ] as const;
  const enabledDimensions = dimensions.filter(({ key }) => scoreSettingsDraft[key].enabled);
  if (!enabledDimensions.length) return '请至少启用一个评分维度';
  if (scoreWeightTotal.value !== 100) return '已启用维度占比总和必须等于100';
  for (const { key, label } of enabledDimensions) {
    if (Number(scoreSettingsDraft[key].weight) <= 0) return `${label}占比必须大于0`;
    if (key !== 'lowHit' && !scoreSettingsDraft[key].selectedTypes.length) return `请选择${label}的统计类型`;
  }
  const { low, medium, high } = scoreSettingsDraft.scoreLevelThresholds;
  if (![low, medium, high].every((value) => Number.isInteger(value) && value >= 0 && value <= 100)) {
    return '评分等级阈值仅支持0到100的整数';
  }
  if (!(low < medium)) {
    return '评分等级阈值必须满足 低 < 中';
  }
  const severityError = validateSeveritySettings(scoreSettingsDraft);
  if (severityError) return severityError;
  return '';
}

function saveScoreSettings() {
  const error = validateScoreSettings();
  if (error) {
    ElMessage.warning(error);
    return;
  }
  setSecurityPolicyScoreSettings({
    quality: { ...scoreSettingsDraft.quality, selectedTypes: [...scoreSettingsDraft.quality.selectedTypes], severities: { ...scoreSettingsDraft.quality.severities } },
    effectiveness: { ...scoreSettingsDraft.effectiveness, selectedTypes: [...scoreSettingsDraft.effectiveness.selectedTypes], severities: { ...scoreSettingsDraft.effectiveness.severities } },
    risk: { ...scoreSettingsDraft.risk, selectedTypes: [...scoreSettingsDraft.risk.selectedTypes], severities: { ...scoreSettingsDraft.risk.severities } },
    lowHit: { ...scoreSettingsDraft.lowHit, selectedTypes: ['lowHit'], severities: { ...scoreSettingsDraft.lowHit.severities } },
    scoreLevelThresholds: { ...scoreSettingsDraft.scoreLevelThresholds },
  });
  scoreSettingsVersion.value += 1;
  scoreSettingsVisible.value = false;
  ElMessage.success('评分设置已生效');
}

function handlePageConfigCommand(command: string | number | object) {
  if (command === 'score-settings') openScoreSettings();
  if (command === 'tag-manage') goTagManage();
}

async function loadPageDoc() {
  pageDocContent.value = '';
  pageDocLoading.value = true;
  try {
    const res = await fetch(docPath.value);
    pageDocContent.value = res.ok ? await res.text() : '# 暂无说明\n当前页面暂无说明文档。';
  } catch {
    pageDocContent.value = '# 暂无说明\n当前页面暂无说明文档。';
  } finally {
    pageDocLoading.value = false;
  }
}

function openPageDoc() {
  pageDocVisible.value = true;
}

watch(pageDocVisible, (visible) => {
  if (visible) loadPageDoc();
});
watch(docPath, () => {
  if (pageDocVisible.value) loadPageDoc();
});
</script>

<template>
  <section class="policy-analysis">
    <PageHeader title="策略分析" subtitle="基于防火墙策略的统计与筛查" variant="simple">
      <template #actions>
        <PolicyAnalysisHeaderActions />
        <div v-if="isSecurityPolicy" class="policy-analysis__header-ops">
          <ElButton size="small" :icon="Document" @click="goOptimizeLog">优化日志</ElButton>
          <ElDropdown trigger="click" @command="handlePageConfigCommand">
            <ElButton size="small">页面配置</ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem command="tag-manage">标签管理</ElDropdownItem>
                <ElDropdownItem command="score-settings">评分设置</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
        <PageHeaderDocIcon @click="openPageDoc" />
      </template>
    </PageHeader>
    <ElDialog
      v-model="pageDocVisible"
      title="页面说明"
      width="640px"
      class="page-doc-dialog"
    >
      <div v-if="componentDocEntries.length" class="page-doc-component-bar">
        <div class="page-doc-component-title">公共组件说明</div>
        <div class="page-doc-component-list">
          <div
            v-for="entry in componentDocEntries"
            :key="entry.key"
            class="page-doc-component-item"
          >
            <span class="page-doc-component-label">{{ entry.label }}</span>
            <DialogPrototypeDoc
              :doc-url="entry.docUrl"
              business-short-name="安全策略"
              sub-dialog-title="公共组件说明"
            />
          </div>
        </div>
      </div>
      <div v-loading="pageDocLoading" class="page-doc-body">
        <pre class="page-doc-markdown">{{ pageDocContent }}</pre>
      </div>
    </ElDialog>

    <PageContent class="policy-analysis__content">
      <router-view />
    </PageContent>
  </section>

  <ElDialog v-model="scoreSettingsVisible" width="640px">
    <template #header="{ titleId, titleClass }">
      <div class="dialog-title-with-doc">
        <span :id="titleId" :class="titleClass">评分设置</span>
        <DialogPrototypeDoc doc-key="policy-analysis-security-policy-score-settings" business-short-name="安全策略" />
      </div>
    </template>
    <div class="score-settings-dialog">
      <div class="score-settings-summary">
        <div class="score-settings-summary__item">
          <span>维度占比总和</span>
          <ElTag :type="scoreWeightTotal === 100 ? 'success' : 'danger'">{{ scoreWeightTotal }}%</ElTag>
        </div>
        <div class="score-settings-summary__item score-settings-summary__item--formula">
          <ElTooltip
            :content="formulaTooltipContent"
            placement="top"
            popper-class="score-settings-formula-tooltip"
          >
            <ElIcon class="score-settings-tip"><InfoFilled /></ElIcon>
          </ElTooltip>
          <ElTooltip content="严重度设置" placement="top">
            <ElIcon class="score-settings-tip" @click="openSeveritySettings"><Setting /></ElIcon>
          </ElTooltip>
        </div>
      </div>

      <div class="score-settings-card">
        <div class="score-settings-card__header">
          <ElCheckbox v-model="scoreSettingsDraft.quality.enabled">策略质量</ElCheckbox>
          <div class="score-settings-card__weight">
            <span>占比</span>
            <ElInputNumber v-model="scoreSettingsDraft.quality.weight" :min="0" :max="100" :disabled="!scoreSettingsDraft.quality.enabled" />
            <span>%</span>
          </div>
        </div>
        <ElCheckboxGroup v-model="scoreSettingsDraft.quality.selectedTypes" :disabled="!scoreSettingsDraft.quality.enabled" class="score-settings-types">
          <ElCheckbox v-for="item in scoreDimensionTypeOptions.quality" :key="item.value" :label="item.value">{{ item.label }}</ElCheckbox>
        </ElCheckboxGroup>
      </div>

      <div class="score-settings-card">
        <div class="score-settings-card__header">
          <ElCheckbox v-model="scoreSettingsDraft.effectiveness.enabled">有效性</ElCheckbox>
          <div class="score-settings-card__weight">
            <span>占比</span>
            <ElInputNumber v-model="scoreSettingsDraft.effectiveness.weight" :min="0" :max="100" :disabled="!scoreSettingsDraft.effectiveness.enabled" />
            <span>%</span>
          </div>
        </div>
        <ElCheckboxGroup v-model="scoreSettingsDraft.effectiveness.selectedTypes" :disabled="!scoreSettingsDraft.effectiveness.enabled" class="score-settings-types">
          <ElCheckbox v-for="item in scoreDimensionTypeOptions.effectiveness" :key="item.value" :label="item.value">{{ item.label }}</ElCheckbox>
        </ElCheckboxGroup>
      </div>

      <div class="score-settings-card">
        <div class="score-settings-card__header">
          <ElCheckbox v-model="scoreSettingsDraft.risk.enabled">风险与合规</ElCheckbox>
          <div class="score-settings-card__weight">
            <span>占比</span>
            <ElInputNumber v-model="scoreSettingsDraft.risk.weight" :min="0" :max="100" :disabled="!scoreSettingsDraft.risk.enabled" />
            <span>%</span>
          </div>
        </div>
        <ElCheckboxGroup v-model="scoreSettingsDraft.risk.selectedTypes" :disabled="!scoreSettingsDraft.risk.enabled" class="score-settings-types">
          <ElCheckbox v-for="item in scoreDimensionTypeOptions.risk" :key="item.value" :label="item.value">{{ item.label }}</ElCheckbox>
        </ElCheckboxGroup>
      </div>

      <div class="score-settings-card">
        <div class="score-settings-card__header">
          <ElCheckbox v-model="scoreSettingsDraft.lowHit.enabled">低命中</ElCheckbox>
          <div class="score-settings-card__weight">
            <span>占比</span>
            <ElInputNumber v-model="scoreSettingsDraft.lowHit.weight" :min="0" :max="100" :disabled="!scoreSettingsDraft.lowHit.enabled" />
            <span>%</span>
          </div>
        </div>
      </div>

      <div class="score-settings-threshold">
        <span class="score-settings-threshold__label">评分等级</span>
        <div class="score-level-slider" ref="scoreLevelSliderRef">
          <div class="score-level-slider__rail"></div>
          <div class="score-level-slider__segment score-level-slider__segment--low" :style="scoreLevelSegments.lowStyle">
            <span class="score-level-slider__segment-text">低</span>
          </div>
          <div class="score-level-slider__segment score-level-slider__segment--medium" :style="scoreLevelSegments.mediumStyle">
            <span class="score-level-slider__segment-text">中</span>
          </div>
          <div class="score-level-slider__segment score-level-slider__segment--high" :style="scoreLevelSegments.highStyle">
            <span class="score-level-slider__segment-text">高</span>
          </div>
          <button
            v-for="item in scoreLevelThresholdMeta"
            :key="item.key"
            type="button"
            class="score-level-slider__thumb"
            :class="`score-level-slider__thumb--${item.key}`"
            :style="{ left: `${scoreSettingsDraft.scoreLevelThresholds[item.key]}%` }"
            @mousedown.prevent="startScoreThresholdDrag(item.key, $event)"
          >
            <span class="score-level-slider__thumb-label">{{ scoreSettingsDraft.scoreLevelThresholds[item.key] }}</span>
          </button>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="score-settings-footer">
        <ElButton @click="restoreDefaultScoreSettings">恢复默认</ElButton>
        <ElButton @click="scoreSettingsVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveScoreSettings">保存</ElButton>
      </div>
    </template>
  </ElDialog>

  <ElDialog v-model="scoreSeverityVisible" width="640px" append-to-body>
    <template #header="{ titleId, titleClass }">
      <div class="dialog-title-with-doc">
        <span :id="titleId" :class="titleClass">严重度设置</span>
        <DialogPrototypeDoc
          doc-key="policy-analysis-security-policy-severity-settings"
          business-short-name="安全策略"
          sub-dialog-title="严重度设置说明"
        />
      </div>
    </template>
    <div class="score-severity-dialog">
      <div v-for="section in scoreSeveritySections" :key="section.key" class="score-severity-card">
        <div class="score-severity-card__title">{{ section.label }}</div>
        <div class="score-severity-grid">
          <div v-for="item in section.items" :key="`${section.key}-${item.value}`" class="score-severity-row">
            <span class="score-severity-row__label">{{ item.label }}</span>
            <div class="score-severity-row__control">
              <ElInputNumber
                :model-value="getSeverityValue(severitySettingsDraft, section.key, item.value)"
                :min="0"
                :max="100"
                @update:model-value="updateSeverityValue(section.key, item.value, $event)"
              />
              <span>分</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="score-settings-footer">
        <ElButton @click="restoreDefaultSeveritySettings">恢复默认</ElButton>
        <ElButton @click="scoreSeverityVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveSeveritySettings">保存</ElButton>
      </div>
    </template>
  </ElDialog>

  <ElDialog v-model="addDeviceVisible" title="添加设备" width="520px">
    <div style="min-height: 120px; color: var(--el-text-color-secondary);">
      添加设备弹窗内容待补充（占位）。
    </div>
  </ElDialog>

  <ElDialog v-model="uploadConfigVisible" title="上传配置" width="520px">
    <div style="min-height: 120px; color: var(--el-text-color-secondary);">
      上传配置弹窗内容待补充（占位）。
    </div>
  </ElDialog>
</template>

<style scoped>
.policy-analysis {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  gap: 0;
}

.policy-analysis__content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding-top: 0;
  display: flex;
  flex-direction: column;
}

.policy-analysis__header-ops {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-right: 8px;
}

.score-settings-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.score-settings-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-extra-light);
}

.score-settings-summary__item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.score-settings-summary__item--formula {
  margin-left: auto;
}

.score-settings-tip {
  color: var(--el-color-info);
  cursor: pointer;
}

.score-settings-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.score-settings-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.score-settings-card__weight {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.score-settings-types {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.score-settings-types :deep(.el-checkbox) {
  width: calc(25% - 9px);
  margin-right: 0;
}

.score-settings-threshold {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.score-settings-threshold__label {
  flex: 0 0 auto;
  min-width: 52px;
  line-height: 32px;
  white-space: nowrap;
}

.score-level-slider {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 26px 4px 6px;
}

.score-level-slider__rail {
  position: relative;
  height: 8px;
  border-radius: 999px;
  background: var(--el-fill-color-dark);
}

.score-level-slider__segment {
  position: absolute;
  top: 26px;
  height: 8px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.score-level-slider__segment--low {
  background: #ef4444;
}

.score-level-slider__segment--medium {
  background: #f59e0b;
}

.score-level-slider__segment--high {
  background: #22c55e;
}

.score-level-slider__segment-text {
  font-size: 12px;
  line-height: 1;
  color: rgb(255 255 255 / 0.95);
  pointer-events: none;
  user-select: none;
}

.score-level-slider__thumb {
  position: absolute;
  top: 30px;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 2px solid #fff;
  border-radius: 999px;
  box-shadow: 0 0 0 1px var(--el-border-color), 0 4px 10px rgb(15 23 42 / 0.12);
  transform: translate(-50%, -50%);
  cursor: grab;
}

.score-level-slider__thumb--low {
  background: #ef4444;
}

.score-level-slider__thumb--medium {
  background: #f59e0b;
}

.score-level-slider__thumb:active {
  cursor: grabbing;
}

.score-level-slider__thumb-label {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px);
  transform: translateX(-50%);
  min-width: 44px;
  padding: 2px 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .score-settings-threshold {
    align-items: stretch;
    flex-direction: column;
  }

  .score-settings-threshold__label {
    min-width: auto;
    line-height: 1.5;
  }

  .score-level-slider {
    width: 100%;
  }
}

.score-settings-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.score-severity-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.score-severity-card {
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.score-severity-card__title {
  margin-bottom: 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.score-severity-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}

.score-severity-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.score-severity-row__label {
  flex: 0 0 4em;
  font-size: 13px;
  line-height: 1.4;
  color: var(--el-text-color-primary);
  text-align: right;
  white-space: normal;
  word-break: break-all;
}

.score-severity-row__control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.dialog-title-with-doc {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>

<style>
.score-settings-formula-tooltip {
  max-width: min(320px, calc(100vw - 48px));
  white-space: pre-line;
  word-break: break-word;
  line-height: 1.6;
}

.page-doc-dialog .page-doc-body {
  min-height: 120px;
  max-height: 70vh;
  overflow: auto;
}
.page-doc-dialog .page-doc-component-bar {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-extra-light);
}
.page-doc-dialog .page-doc-component-title {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.page-doc-dialog .page-doc-component-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.page-doc-dialog .page-doc-component-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.page-doc-dialog .page-doc-component-label {
  font-size: 13px;
  color: var(--el-text-color-primary);
}
.page-doc-dialog .page-doc-markdown {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.6;
}
</style>

