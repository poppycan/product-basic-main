<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ArrowDown, ArrowUp, InfoFilled } from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';

const visible = ref(false);
const content = ref('');
const loading = ref(false);
const expandedMap = ref<Record<string, boolean>>({});

const topActions = [
  {
    key: 'prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/policy-change/network-path-prd.md',
    subDialogTitle: 'PRD查看',
  },
  {
    key: 'dev-tasks',
    label: '研发任务清单',
    docUrl: '/docs/pages/policy-change/network-path-dev-tasks.md',
    subDialogTitle: '研发任务清单',
  },
] as const;

interface PageDocSection {
  key: string;
  title: string;
  content: string;
}

function parseSections(markdown: string): PageDocSection[] {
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

const sections = computed(() => parseSections(content.value));

async function loadDoc() {
  content.value = '';
  loading.value = true;
  try {
    const res = await fetch('/docs/pages/policy-change/network-path.md');
    content.value = res.ok ? await res.text() : '文档建设中';
  } catch {
    content.value = '文档建设中';
  } finally {
    loading.value = false;
  }
}

function open() {
  expandedMap.value = {};
  visible.value = true;
}

function toggleSection(key: string) {
  expandedMap.value = {
    ...expandedMap.value,
    [key]: !expandedMap.value[key],
  };
}

watch(visible, (value) => {
  if (value) void loadDoc();
});

watch(sections, (value) => {
  if (!value.length) return;
  const nextMap: Record<string, boolean> = {};
  for (const section of value) {
    nextMap[section.key] = expandedMap.value[section.key] ?? true;
  }
  expandedMap.value = nextMap;
});
</script>

<template>
  <span class="policy-change-network-path-prototype-doc">
    <ElTooltip content="页面说明" placement="bottom">
      <ElButton size="small" :icon="InfoFilled" circle aria-label="页面说明" @click="open" />
    </ElTooltip>
    <ElDialog v-model="visible" title="页面说明" width="640px" class="page-doc-dialog" append-to-body>
      <div class="page-doc-top-actions">
        <DialogPrototypeDoc
          v-for="entry in topActions"
          :key="entry.key"
          :doc-url="entry.docUrl"
          :button-text="entry.label"
          :circle="false"
          :tooltip-text="entry.label"
          business-short-name="网络路径"
          :sub-dialog-title="entry.subDialogTitle"
        />
      </div>
      <div v-loading="loading" class="page-doc-body">
        <template v-if="sections.length">
          <section v-for="section in sections" :key="section.key" class="page-doc-section">
            <button type="button" class="page-doc-section__header" @click="toggleSection(section.key)">
              <span class="page-doc-section__title">{{ section.title }}</span>
              <ElIcon class="page-doc-section__arrow">
                <ArrowUp v-if="expandedMap[section.key]" />
                <ArrowDown v-else />
              </ElIcon>
            </button>
            <pre v-show="expandedMap[section.key]" class="page-doc-section__content">{{ section.content }}</pre>
          </section>
        </template>
        <pre v-else class="page-doc-markdown">{{ content }}</pre>
      </div>
    </ElDialog>
  </span>
</template>

<style scoped>
.policy-change-network-path-prototype-doc {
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
}
.page-doc-dialog .page-doc-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.page-doc-dialog .page-doc-section {
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.page-doc-dialog .page-doc-section:last-child {
  border-bottom: none;
}
.page-doc-dialog .page-doc-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 10px 12px;
  border: none;
  background: none;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  transition: background-color 0.15s;
}
.page-doc-dialog .page-doc-section__header:hover {
  background-color: var(--el-fill-color-light);
}
.page-doc-dialog .page-doc-section__title {
  text-align: left;
}
.page-doc-dialog .page-doc-section__arrow {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}
.page-doc-dialog .page-doc-section__content {
  margin: 0;
  padding: 0 12px 10px;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--el-font-family);
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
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
