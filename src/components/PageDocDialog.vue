<script setup lang="ts">
/**
 * 页面说明弹窗（样式结构参考安全策略页面说明）：
 * - 顶部按钮行（PRD查看 / 研发任务清单等，DialogPrototypeDoc 子级弹窗）
 * - 版本 Tab（按一级标题 `# ` 拆分，多个时显示）
 * - 章节折叠区（按二级标题 `## ` 拆分，默认展开、点击收起）
 * 触发方式：自带图标按钮（triggerIcon/buttonText），或 hideTrigger + 外部 v-model。
 */
import { computed, ref, watch, type Component } from 'vue';
import { ArrowDown, ArrowUp, Document } from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';

export interface PageDocTopAction {
  key: string;
  label: string;
  docUrl: string;
  subDialogTitle: string;
}

const props = withDefaults(
  defineProps<{
    /** 主说明文档地址（public 下路径） */
    docUrl: string;
    /** 顶部按钮行（PRD查看 / 研发任务清单等） */
    topActions?: PageDocTopAction[];
    /** 业务简称（子级弹窗标题「说明 — xxx」） */
    businessShortName: string;
    /** 弹窗标题 */
    dialogTitle?: string;
    /** 触发按钮 tooltip 文案 */
    tooltipText?: string;
    /** 触发按钮 aria-label */
    ariaLabel?: string;
    /** 触发按钮文本；为空时仅显示图标 */
    buttonText?: string;
    /** 触发按钮图标 */
    triggerIcon?: Component;
    /** 是否使用圆形按钮 */
    circle?: boolean;
    /** 隐藏触发按钮（由外部 v-model 控制） */
    hideTrigger?: boolean;
  }>(),
  {
    topActions: () => [],
    dialogTitle: '页面说明',
    tooltipText: '页面说明',
    ariaLabel: '',
    buttonText: '',
    triggerIcon: Document,
    circle: true,
    hideTrigger: false,
  },
);

const modelValue = defineModel<boolean>({ default: false });

const visible = ref(false);
const content = ref('');
const loading = ref(false);
const expandedMap = ref<Record<string, boolean>>({});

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

/** 版本 Tab：按一级标题拆分（Tab1 完整功能说明 / Tab2+ 迭代说明） */
interface PageDocVersion {
  title: string;
  content: string;
}

function parsePageDocVersions(markdown: string): PageDocVersion[] {
  const lines = markdown.split(/\r?\n/);
  const versions: PageDocVersion[] = [];
  let currentTitle = '';
  let currentContent: string[] = [];
  for (const line of lines) {
    if (line.startsWith('# ') && !line.startsWith('## ')) {
      if (currentTitle) {
        versions.push({ title: currentTitle, content: currentContent.join('\n').trim() });
      }
      currentTitle = line.replace(/^#\s+/, '').trim();
      currentContent = [];
    } else if (currentTitle) {
      currentContent.push(line);
    }
  }
  if (currentTitle) {
    versions.push({ title: currentTitle, content: currentContent.join('\n').trim() });
  }
  return versions;
}

const versions = computed(() => parsePageDocVersions(content.value));
const activeVersion = ref(0);
const activeVersionContent = computed(() =>
  versions.value.length
    ? versions.value[activeVersion.value]?.content ?? ''
    : content.value,
);
const sections = computed(() => parsePageDocSections(activeVersionContent.value));

watch(versions, (list) => {
  if (list.length && activeVersion.value >= list.length) {
    activeVersion.value = 0;
  }
});

watch(sections, (list) => {
  if (!list.length) return;
  const nextMap: Record<string, boolean> = {};
  for (const section of list) {
    nextMap[section.key] = expandedMap.value[section.key] ?? true;
  }
  expandedMap.value = nextMap;
});

function togglePageDocSection(key: string) {
  expandedMap.value = {
    ...expandedMap.value,
    [key]: !expandedMap.value[key],
  };
}

async function loadDoc() {
  content.value = '';
  loading.value = true;
  try {
    const res = await fetch(props.docUrl);
    content.value = res.ok ? await res.text() : '# 暂无说明\n当前页面暂无说明文档。';
  } catch {
    content.value = '# 暂无说明\n当前页面暂无说明文档。';
  } finally {
    loading.value = false;
  }
}

function open() {
  expandedMap.value = {};
  activeVersion.value = 0;
  visible.value = true;
}

watch(visible, (v) => {
  modelValue.value = v;
  if (v) void loadDoc();
});

watch(modelValue, (v) => {
  visible.value = v;
});
</script>

<template>
  <span v-if="!hideTrigger" class="page-doc-dialog-trigger">
    <ElTooltip :content="tooltipText" placement="bottom">
      <ElButton
        size="small"
        :icon="triggerIcon"
        :circle="circle"
        :aria-label="ariaLabel || tooltipText"
        @click="open"
      >
        <template v-if="buttonText">{{ buttonText }}</template>
      </ElButton>
    </ElTooltip>
  </span>
  <ElDialog v-model="visible" :title="dialogTitle" width="640px" class="page-doc-dialog">
    <div v-if="topActions.length" class="page-doc-top-actions">
      <DialogPrototypeDoc
        v-for="entry in topActions"
        :key="entry.key"
        :doc-url="entry.docUrl"
        :button-text="entry.label"
        :circle="false"
        :tooltip-text="entry.label"
        :business-short-name="businessShortName"
        :sub-dialog-title="entry.subDialogTitle"
      />
    </div>
    <div v-loading="loading" class="page-doc-body">
      <div v-if="versions.length > 1" class="page-doc-version-tabs">
        <ElButton
          v-for="(v, i) in versions"
          :key="v.title"
          size="small"
          :type="activeVersion === i ? 'primary' : 'default'"
          @click="activeVersion = i"
        >{{ v.title }}</ElButton>
      </div>
      <template v-if="sections.length">
        <section
          v-for="section in sections"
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
              <ArrowUp v-if="expandedMap[section.key]" />
              <ArrowDown v-else />
            </ElIcon>
          </button>
          <pre v-show="expandedMap[section.key]" class="page-doc-section__content">{{ section.content }}</pre>
        </section>
      </template>
      <pre v-else class="page-doc-markdown">{{ activeVersionContent }}</pre>
    </div>
  </ElDialog>
</template>

<style scoped>
.page-doc-dialog-trigger {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
</style>

<style>
.page-doc-dialog .page-doc-body {
  min-height: 120px;
  max-height: 70vh;
  overflow: auto;
  color: var(--el-text-color-primary);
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
  color: var(--el-text-color-primary);
}
.page-doc-dialog .page-doc-version-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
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
  color: var(--el-text-color-primary);
}
.page-doc-dialog .page-doc-markdown {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
}
</style>
