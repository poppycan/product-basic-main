<script setup lang="ts">
/**
 * 数据检索 — 链路选择器
 * 弹出面板，大类（网卡）/子类（链路）两级选择
 * 大类默认全选；支持关键字搜索过滤
 */
import { computed, ref } from 'vue';
import { ElPopover, ElCheckbox, ElButton, ElIcon, ElInput, ElScrollbar } from 'element-plus';
import { ArrowDown, Search } from '@element-plus/icons-vue';
import { MOCK_NICS } from '@/api/mock/data-search';
import type { NicNode, LinkSelection } from '@/types/data-search';

defineOptions({ name: 'DataSearchLinkSelector' });

const modelValue = defineModel<LinkSelection>({ default: { nicIds: [], linkIds: [] } });

// ---- 搜索 ----
const searchText = ref('');

// ---- 选中状态 ----
const selectedNicIds = ref<string[]>(MOCK_NICS.map((n) => n.id));
const selectedLinkIds = ref<string[]>([]);

// ---- 过滤后的网卡 ----
const filteredNics = computed(() => {
  const kw = searchText.value.trim().toLowerCase();
  if (!kw) return MOCK_NICS;
  return MOCK_NICS.filter((nic) => {
    const nicMatch = nic.name.toLowerCase().includes(kw);
    const childMatch = nic.children.some((link) => link.name.toLowerCase().includes(kw));
    return nicMatch || childMatch;
  });
});

// ---- 计算展示文本 ----
const displayText = computed(() => {
  const totalNics = MOCK_NICS.length;
  const selNics = selectedNicIds.value.length;

  if (selNics === 0 && selectedLinkIds.value.length === 0) return '未选择链路';
  if (selNics === totalNics && selectedLinkIds.value.length === 0) return '全部链路';
  if (selectedLinkIds.value.length > 0) {
    const names = selectedLinkIds.value
      .map((k) => MOCK_NICS.flatMap((n) => n.children).find((l) => l.id === k)?.name)
      .filter(Boolean);
    return names.slice(0, 3).join('、') + (names.length > 3 ? ` 等${names.length}项` : '');
  }
  const nicNames = selectedNicIds.value
    .map((k) => MOCK_NICS.find((n) => n.id === k)?.name)
    .filter(Boolean);
  return nicNames.slice(0, 3).join('、') + (nicNames.length > 3 ? ` 等${nicNames.length}项` : '');
});

// ---- 网卡 checkbox 状态 ----
function isNicChecked(nic: NicNode): boolean {
  return selectedNicIds.value.includes(nic.id);
}

function isNicIndeterminate(nic: NicNode): boolean {
  const allLinkIds = nic.children.map((l) => l.id);
  const selLinks = selectedLinkIds.value.filter((k) => allLinkIds.includes(k));
  if (selectedNicIds.value.includes(nic.id)) {
    return selLinks.length > 0 && selLinks.length < allLinkIds.length;
  }
  return selLinks.length > 0;
}

// ---- 网卡勾选/取消 ----
function toggleNic(nic: NicNode, checked: boolean) {
  const linkIds = nic.children.map((l) => l.id);
  if (checked) {
    selectedNicIds.value = [...new Set([...selectedNicIds.value, nic.id])];
    selectedLinkIds.value = selectedLinkIds.value.filter((k) => !linkIds.includes(k));
  } else {
    selectedNicIds.value = selectedNicIds.value.filter((k) => k !== nic.id);
    selectedLinkIds.value = selectedLinkIds.value.filter((k) => !linkIds.includes(k));
  }
  emitSelection();
}

// ---- 链路勾选/取消 ----
function toggleLink(nic: NicNode, linkId: string, checked: boolean) {
  if (checked) {
    selectedLinkIds.value = [...new Set([...selectedLinkIds.value, linkId])];
  } else {
    selectedLinkIds.value = selectedLinkIds.value.filter((k) => k !== linkId);
  }
  const nicLinkIds = nic.children.map((l) => l.id);
  const allSubsSelected = nicLinkIds.every((k) => selectedLinkIds.value.includes(k));
  if (allSubsSelected) {
    selectedNicIds.value = [...new Set([...selectedNicIds.value, nic.id])];
    selectedLinkIds.value = selectedLinkIds.value.filter((k) => !nicLinkIds.includes(k));
  } else {
    selectedNicIds.value = selectedNicIds.value.filter((k) => k !== nic.id);
  }
  emitSelection();
}

// ---- 全选 / 清空 ----
function selectAll() {
  selectedNicIds.value = MOCK_NICS.map((n) => n.id);
  selectedLinkIds.value = [];
  emitSelection();
}

function clearAll() {
  selectedNicIds.value = [];
  selectedLinkIds.value = [];
  emitSelection();
}

function emitSelection() {
  modelValue.value = {
    nicIds: [...selectedNicIds.value],
    linkIds: [...selectedLinkIds.value],
  };
}
</script>

<template>
  <ElPopover
    placement="bottom-start"
    :width="520"
    trigger="click"
    :show-arrow="false"
    popper-class="data-search-link-selector-popper"
  >
    <template #reference>
      <ElButton class="data-search-link-selector__trigger">
        <span class="data-search-link-selector__text">{{ displayText }}</span>
        <ElIcon class="data-search-link-selector__arrow"><ArrowDown /></ElIcon>
      </ElButton>
    </template>

    <div class="data-search-link-selector__panel">
      <div class="data-search-link-selector__header">
        <span class="data-search-link-selector__title">选择链路</span>
      </div>
      <div class="data-search-link-selector__actions">
        <ElButton size="small" text type="primary" @click="selectAll">全选</ElButton>
        <ElButton size="small" text type="primary" @click="clearAll">清空</ElButton>
      </div>

      <!-- 搜索框 -->
      <div class="data-search-link-selector__search">
        <ElInput
          v-model="searchText"
          size="small"
          placeholder="搜索网卡或链路..."
          clearable
          :prefix-icon="Search"
        />
      </div>

      <ElScrollbar max-height="360px">
        <div class="data-search-link-selector__list">
          <div
            v-for="nic in filteredNics"
            :key="nic.id"
            class="data-search-link-selector__nic-group"
          >
            <!-- 网卡行 -->
            <div class="data-search-link-selector__nic-row">
              <ElCheckbox
                :model-value="isNicChecked(nic)"
                :indeterminate="isNicIndeterminate(nic)"
                @change="(checked: any) => toggleNic(nic, !!checked)"
              >
                <span class="data-search-link-selector__nic-label">{{ nic.name }}</span>
                <span class="data-search-link-selector__nic-count">({{ nic.children.length }})</span>
              </ElCheckbox>
            </div>

            <!-- 链路列表 -->
            <div class="data-search-link-selector__link-list">
              <div
                v-for="link in nic.children"
                :key="link.id"
                class="data-search-link-selector__link-item"
              >
                <ElCheckbox
                  :model-value="
                    selectedNicIds.includes(nic.id) ||
                    selectedLinkIds.includes(link.id)
                  "
                  @change="(checked: any) => toggleLink(nic, link.id, !!checked)"
                >
                  {{ link.name }}
                </ElCheckbox>
              </div>
            </div>
          </div>
        </div>
      </ElScrollbar>
    </div>
  </ElPopover>
</template>

<style scoped>
.data-search-link-selector__trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  border-radius: 6px 0 0 6px;
  border: 1px solid var(--el-border-color);
  border-right: none;
  background: var(--el-bg-color);
  font-size: 13px;
}

.data-search-link-selector__text {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.data-search-link-selector__arrow {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.data-search-link-selector__panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.data-search-link-selector__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.data-search-link-selector__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.data-search-link-selector__actions {
  display: flex;
  gap: 8px;
}

.data-search-link-selector__search {
  width: 100%;
}

.data-search-link-selector__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.data-search-link-selector__nic-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-light);
}

.data-search-link-selector__nic-group:last-child {
  border-bottom: none;
}

.data-search-link-selector__nic-row {
  display: flex;
  align-items: center;
  padding: 2px 0;
}

.data-search-link-selector__nic-label {
  font-weight: 500;
  font-size: 13px;
}

.data-search-link-selector__nic-count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: 4px;
}

.data-search-link-selector__link-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-left: 28px;
}

.data-search-link-selector__link-item {
  display: flex;
  align-items: center;
  padding: 2px 4px;
  font-size: 13px;
}
</style>
