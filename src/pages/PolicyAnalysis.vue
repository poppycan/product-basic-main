<script setup lang="ts">
import { ref, computed, watch, reactive, provide } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowDown, ArrowUp } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PolicyAnalysisHeaderActions from '@/components/PolicyAnalysisHeaderActions.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import PageHeaderDocIcon from '@/components/PageHeaderDocIcon.vue';
import {
  getDefaultSecurityPolicyScoreSettings,
  getSecurityPolicyScoreSettings,
  setSecurityPolicyScoreSettings,
  SECURITY_POLICY_SCORE_LEVEL_META,
  SECURITY_POLICY_SCORE_TYPE_META,
} from '@/api/mock/security-policy';
import type {
  SecurityPolicyScoreLevelKey,
  SecurityPolicyScoreSettings,
  SecurityPolicyScoreTypeKey,
} from '@/types/security-policy';

const route = useRoute();
const router = useRouter();
const pageDocVisible = ref(false);
const pageDocContent = ref('');
const pageDocLoading = ref(false);
const pageDocExpandedMap = ref<Record<string, boolean>>({});

const docPath = computed(() => {
  const path = route.path.replace(/^\//, '') || 'policy-analysis';
  return `/docs/pages/${path}.md`;
});

const isSecurityPolicy = computed(() => route.path === '/policy-analysis/security-policy');
const scoreSettingsVisible = ref(false);
const scoreSettingsVersion = ref(0);
const scoreSettingsDraft = reactive<SecurityPolicyScoreSettings>(getSecurityPolicyScoreSettings());

provide('securityPolicyScoreSettingsVersion', scoreSettingsVersion);

const editableScoreLevels = ['veryBad', 'bad', 'normal'] as const satisfies ReadonlyArray<
  Exclude<SecurityPolicyScoreLevelKey, 'excellent'>
>;
const scoreTypeOrder: SecurityPolicyScoreTypeKey[] = [
  'redundant',
  'noRoute',
  'conflict',
  'hidden',
  'duplicate',
  'emptyZone',
  'emptyObject',
  'disabled',
  'expired',
  'matrixViolation',
  'highRiskPort',
  'broadPolicy',
  'containsAny',
  'remarkEmpty',
  'logDisabled',
  'lowHit',
  'noHit',
  'mergeable',
];

const pageDocTopActions = computed(() => {
  if (!isSecurityPolicy.value) return [];
  return [
    {
      key: 'security-policy-device-tree',
      label: '公共组件',
      docUrl: '/docs/components/security-policy-device-tree.md',
      subDialogTitle: '公共组件',
    },
    {
      key: 'security-policy-prd',
      label: 'PRD查看',
      docUrl: '/docs/pages/policy-analysis/security-policy-prd.md',
      subDialogTitle: 'PRD查看',
    },
    {
      key: 'security-policy-dev-tasks',
      label: '研发任务清单',
      docUrl: '/docs/pages/policy-analysis/security-policy-dev-tasks.md',
      subDialogTitle: '研发任务清单',
    },
  ];
});

interface PageDocSection {
  key: string;
  title: string;
  content: string;
}

function parsePageDocSections(markdown: string): PageDocSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: PageDocSection[] = [];
  let currentTitle = '';
  let currentContent: string[] = [];

  const pushSection = () => {
    if (!currentTitle) return;
    sections.push({
      key: currentTitle,
      title: currentTitle,
      content: currentContent.join('\n').trim(),
    });
  };

  for (const line of lines) {
    if (line.startsWith('## ')) {
      pushSection();
      currentTitle = line.replace(/^##\s+/, '').trim();
      currentContent = [];
      continue;
    }
    if (!currentTitle && line.startsWith('# ')) continue;
    if (currentTitle) currentContent.push(line);
  }

  pushSection();
  return sections;
}

const pageDocSections = computed(() => parsePageDocSections(pageDocContent.value));

function togglePageDocSection(key: string) {
  pageDocExpandedMap.value = {
    ...pageDocExpandedMap.value,
    [key]: !pageDocExpandedMap.value[key],
  };
}

// 页头操作（仅安全策略页显示）
const addDeviceVisible = ref(false);
const uploadConfigVisible = ref(false);
function goOptimizeLog() {
  void router.push('/policy-analysis/optimize-log');
}
function goCloseLog() {
  void router.push('/policy-analysis/close-log');
}
function goWhitelist() {
  void router.push('/policy-analysis/optimize-whitelist');
}
function goTagManage() {
  void router.push('/tag-manage');
}

const scoreLevelCards = computed(() =>
  editableScoreLevels.map((key) => ({
    key,
    label: SECURITY_POLICY_SCORE_LEVEL_META[key].label,
    score: SECURITY_POLICY_SCORE_LEVEL_META[key].score,
    description: SECURITY_POLICY_SCORE_LEVEL_META[key].description,
    selectedTypes: scoreSettingsDraft[key].selectedTypes,
  }))
);

const scoreMatrixDescriptionMap: Record<SecurityPolicyScoreTypeKey, string> = {
  matrixViolation: '构成合规违规',
  highRiskPort: '暴露高风险',
  conflict: '条件冲突',
  broadPolicy: '范围过大',
  containsAny: '授权边界不清',
  expired: '时间失效',
  noRoute: '路径异常',
  hidden: '被上位覆盖',
  emptyZone: '区域缺失',
  emptyObject: '对象为空',
  logDisabled: '审计缺失',
  noHit: '长期无使用',
  redundant: '可清理',
  duplicate: '可合并治理',
  disabled: '需确认价值',
  remarkEmpty: '审计信息缺失',
  lowHit: '低价值',
  mergeable: '治理优化项',
};

const scoreMatrixRows = computed(() =>
  scoreTypeOrder.map((typeKey) => ({
    typeKey,
    label: SECURITY_POLICY_SCORE_TYPE_META[typeKey].label,
    description: scoreMatrixDescriptionMap[typeKey],
    selectedLevel:
      editableScoreLevels.find((levelKey) => scoreSettingsDraft[levelKey].selectedTypes.includes(typeKey)) ?? null,
  }))
);

const excellentLevelMeta = computed(() => SECURITY_POLICY_SCORE_LEVEL_META.excellent);

function copyScoreSettings(target: SecurityPolicyScoreSettings, source: SecurityPolicyScoreSettings) {
  const seen = new Set<SecurityPolicyScoreTypeKey>();
  for (const key of editableScoreLevels) {
    const nextSelected = source[key].selectedTypes.filter((typeKey) => {
      if (seen.has(typeKey)) return false;
      seen.add(typeKey);
      return true;
    });
    target[key].key = source[key].key;
    target[key].label = source[key].label;
    target[key].score = source[key].score;
    target[key].description = source[key].description;
    target[key].selectedTypes = [...nextSelected];
  }
}

function isTypeLocked(levelKey: Exclude<SecurityPolicyScoreLevelKey, 'excellent'>, typeKey: SecurityPolicyScoreTypeKey) {
  return editableScoreLevels.some(
    (candidate) => candidate !== levelKey && scoreSettingsDraft[candidate].selectedTypes.includes(typeKey)
  );
}

function toggleTypeLevel(typeKey: SecurityPolicyScoreTypeKey, levelKey: Exclude<SecurityPolicyScoreLevelKey, 'excellent'>) {
  const currentLevel = editableScoreLevels.find((candidate) =>
    scoreSettingsDraft[candidate].selectedTypes.includes(typeKey)
  );

  for (const candidate of editableScoreLevels) {
    scoreSettingsDraft[candidate].selectedTypes = scoreSettingsDraft[candidate].selectedTypes.filter(
      (selectedTypeKey) => selectedTypeKey !== typeKey
    );
  }

  if (currentLevel === levelKey) {
    return;
  }

  scoreSettingsDraft[levelKey].selectedTypes = [...scoreSettingsDraft[levelKey].selectedTypes, typeKey];
}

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

function validateScoreSettings() {
  const duplicate = editableScoreLevels.flatMap((levelKey) =>
    scoreSettingsDraft[levelKey].selectedTypes.filter((typeKey) => isTypeLocked(levelKey, typeKey))
  )[0];
  if (duplicate) return `${SECURITY_POLICY_SCORE_TYPE_META[duplicate].label} 已分配到其它等级，请调整后再保存`;
  return '';
}

function saveScoreSettings() {
  const error = validateScoreSettings();
  if (error) {
    ElMessage.warning(error);
    return;
  }
  setSecurityPolicyScoreSettings({
    veryBad: { ...scoreSettingsDraft.veryBad, selectedTypes: [...scoreSettingsDraft.veryBad.selectedTypes] },
    bad: { ...scoreSettingsDraft.bad, selectedTypes: [...scoreSettingsDraft.bad.selectedTypes] },
    normal: { ...scoreSettingsDraft.normal, selectedTypes: [...scoreSettingsDraft.normal.selectedTypes] },
  });
  scoreSettingsVersion.value += 1;
  scoreSettingsVisible.value = false;
  ElMessage.success('评分设置已生效');
}

function handlePageManageCommand(command: string | number | object) {
  if (command === 'optimize-log') goOptimizeLog();
  if (command === 'close-log') goCloseLog();
  if (command === 'optimize-whitelist') goWhitelist();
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
  pageDocExpandedMap.value = {};
  pageDocVisible.value = true;
}

watch(pageDocVisible, (visible) => {
  if (visible) loadPageDoc();
});
watch(docPath, () => {
  if (pageDocVisible.value) loadPageDoc();
});
watch(pageDocSections, (sections) => {
  if (!sections.length) return;
  const nextMap: Record<string, boolean> = {};
  for (const section of sections) {
    nextMap[section.key] = pageDocExpandedMap.value[section.key] ?? true;
  }
  pageDocExpandedMap.value = nextMap;
});
</script>

<template>
  <section class="policy-analysis">
    <PageHeader title="策略分析" subtitle="基于防火墙策略的统计与筛查" variant="simple">
      <template #actions>
        <PolicyAnalysisHeaderActions />
        <div v-if="isSecurityPolicy" class="policy-analysis__header-ops">
          <ElDropdown trigger="click" @command="handlePageManageCommand">
            <ElButton size="small">页面管理</ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem command="optimize-log">优化日志</ElDropdownItem>
                <ElDropdownItem command="close-log">关闭日志</ElDropdownItem>
                <ElDropdownItem command="optimize-whitelist">优化加白名单</ElDropdownItem>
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
      <div v-if="pageDocTopActions.length" class="page-doc-top-actions">
        <DialogPrototypeDoc
          v-for="entry in pageDocTopActions"
          :key="entry.key"
          :doc-url="entry.docUrl"
          :button-text="entry.label"
          :circle="false"
          :tooltip-text="entry.label"
          business-short-name="安全策略"
          :sub-dialog-title="entry.subDialogTitle"
        />
      </div>
      <div v-loading="pageDocLoading" class="page-doc-body">
        <template v-if="pageDocSections.length">
          <section
            v-for="section in pageDocSections"
            :key="section.key"
            class="page-doc-section"
          >
            <button
              type="button"
              class="page-doc-section__header"
              @click="togglePageDocSection(section.key)"
            >
              <span class="page-doc-section__title">{{ section.title }}</span>
              <ElIcon class="page-doc-section__arrow">
                <ArrowUp v-if="pageDocExpandedMap[section.key]" />
                <ArrowDown v-else />
              </ElIcon>
            </button>
            <pre v-show="pageDocExpandedMap[section.key]" class="page-doc-section__content">{{ section.content }}</pre>
          </section>
        </template>
        <pre v-else class="page-doc-markdown">{{ pageDocContent }}</pre>
      </div>
    </ElDialog>

    <PageContent class="policy-analysis__content">
      <router-view />
    </PageContent>
  </section>

  <ElDialog v-model="scoreSettingsVisible" width="860px">
    <template #header="{ titleId, titleClass }">
      <div class="dialog-title-with-doc">
        <span :id="titleId" :class="titleClass">评分设置</span>
        <DialogPrototypeDoc doc-key="policy-analysis-security-policy-score-settings" business-short-name="安全策略" />
      </div>
    </template>
    <div class="score-settings-dialog">
      <div class="score-settings-matrix">
        <div class="score-settings-matrix__header score-settings-matrix__row">
          <span class="score-settings-matrix__type">类型</span>
          <span
            v-for="card in scoreLevelCards"
            :key="`header-${card.key}`"
            class="score-settings-matrix__level"
          >
            <span class="score-settings-matrix__level-title">{{ card.label }}</span>
            <ElTag :type="SECURITY_POLICY_SCORE_LEVEL_META[card.key].color" size="small">{{ card.score }}分</ElTag>
          </span>
          <span class="score-settings-matrix__desc">说明/建议</span>
        </div>

        <div class="score-settings-matrix__body">
          <div
            v-for="row in scoreMatrixRows"
            :key="row.typeKey"
            class="score-settings-matrix__row"
          >
            <span class="score-settings-matrix__type">{{ row.label }}</span>
            <span
              v-for="card in scoreLevelCards"
              :key="`${row.typeKey}-${card.key}`"
              class="score-settings-matrix__level"
            >
              <button
                type="button"
                class="score-settings-matrix__cell-btn"
                :class="{ 'is-active': row.selectedLevel === card.key }"
                @click="toggleTypeLevel(row.typeKey, card.key)"
              >
                <span class="score-settings-matrix__dot" />
              </button>
            </span>
            <span class="score-settings-matrix__desc">{{ row.description }}</span>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="score-settings-footer">
        <div class="score-settings-footer__note">
          {{ excellentLevelMeta.label }} {{ excellentLevelMeta.score }}分为系统自动兜底；未命中任何已定义问题项，或暂未纳入分级的类型，默认回显为{{ excellentLevelMeta.label }}。
        </div>
        <div class="score-settings-footer__actions">
          <ElButton size="small" @click="restoreDefaultScoreSettings">恢复默认</ElButton>
          <ElButton size="small" @click="scoreSettingsVisible = false">取消</ElButton>
          <ElButton size="small" type="primary" @click="saveScoreSettings">保存</ElButton>
        </div>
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
  gap: 10px;
}

.score-settings-matrix {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
}

.score-settings-matrix__header {
  background: var(--el-fill-color-extra-light);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.score-settings-matrix__body {
  overflow: visible;
}

.score-settings-matrix__row {
  display: grid;
  grid-template-columns: minmax(92px, 1fr) repeat(3, 72px) minmax(120px, 1fr);
  gap: 8px;
  align-items: center;
  padding: 8px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.score-settings-matrix__body .score-settings-matrix__row:last-child {
  border-bottom: none;
}

.score-settings-matrix__type {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.score-settings-matrix__level {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.score-settings-matrix__level-title {
  font-size: 12px;
  white-space: nowrap;
}

.score-settings-matrix__cell-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
}

.score-settings-matrix__cell-btn:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.score-settings-matrix__cell-btn.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.score-settings-matrix__dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  border: 1px solid var(--el-border-color);
  background: transparent;
}

.score-settings-matrix__cell-btn.is-active .score-settings-matrix__dot {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
}

.score-settings-matrix__desc {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

@media (max-width: 640px) {
  .score-settings-matrix__row {
    grid-template-columns: minmax(76px, 1fr) repeat(3, 52px) minmax(100px, 1fr);
    gap: 6px;
    padding: 8px 6px;
  }
}

.score-settings-footer {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.score-settings-footer__note {
  flex: 1;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  text-align: left;
}

.score-settings-footer__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.score-settings-footer__actions :deep(.el-button) {
  min-height: 28px;
  padding: 5px 12px;
}

.dialog-title-with-doc {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>

<style>
.page-doc-dialog .page-doc-body {
  min-height: 120px;
  max-height: 70vh;
  overflow: auto;
}
.page-doc-dialog .page-doc-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-extra-light);
}
.page-doc-dialog .page-doc-section {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
}
.page-doc-dialog .page-doc-section + .page-doc-section {
  margin-top: 10px;
}
.page-doc-dialog .page-doc-section__header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 0;
  background: var(--el-fill-color-extra-light);
  color: var(--el-text-color-primary);
  cursor: pointer;
  text-align: left;
}
.page-doc-dialog .page-doc-section__title {
  font-size: 14px;
  font-weight: 600;
}
.page-doc-dialog .page-doc-section__arrow {
  flex-shrink: 0;
}
.page-doc-dialog .page-doc-section__content {
  margin: 0;
  padding: 12px 14px;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.7;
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

