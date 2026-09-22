<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  ArrowDown,
  ArrowUp,
  Bottom,
  DArrowLeft,
  DArrowRight,
  Hide,
  Rank,
  Search,
  SetUp,
  Top,
  View,
} from '@element-plus/icons-vue';
import { ElButton, ElCheckbox, ElDialog, ElIcon, ElInput, ElOption, ElSelect, ElSwitch, ElTooltip } from 'element-plus';
import type { TableColumnSettingsApi } from '@/composables/useTableColumnSettings';
import type { ColumnDef } from '@/types/table-column-setting';
import { deepCloneCols } from '@/types/table-column-setting';

const props = defineProps<{
  api: TableColumnSettingsApi;
}>();

/* ── 草稿态：弹窗内修改不立即同步表格，保存后才生效 ── */
const draftDefs = ref<ColumnDef[]>([]);

watch(() => props.api.columnSettingVisible, (visible) => {
  if (visible) {
    draftDefs.value = deepCloneCols(props.api.columnDefs);
  }
});

const draftFilteredDefs = computed(() => {
  const kw = props.api.columnSettingKeyword.trim().toLowerCase();
  const list = [...draftDefs.value].sort((a, b) => a.order - b.order);
  if (!kw) return list;
  return list.filter((c) => {
    if (c.label.toLowerCase().includes(kw)) return true;
    return c.fields?.some((f) => f.label.toLowerCase().includes(kw)) ?? false;
  });
});

function draftColumnVisibleChange(col: ColumnDef, val: boolean) {
  col.visible = val;
  if (val && col.fields?.length) {
    col.fields.forEach((f) => { f.visible = true; });
  }
}

function draftColumnTemplateChange(id: string) {
  const t = props.api.columnTemplates.find((x) => x.id === id);
  if (!t) return;
  const templateMap = new Map(t.columns.map((c) => [c.key, c]));
  draftDefs.value = draftDefs.value.map((d) => {
    const tc = templateMap.get(d.key);
    if (!tc) return d;
    return { ...d, visible: tc.visible, fixed: tc.fixed, order: tc.order,
      fields: tc.fields ? tc.fields.map((f) => ({ ...f })) : d.fields };
  });
}

function draftReset() {
  draftDefs.value = deepCloneCols(props.api.columnDefs);
  props.api.columnSettingTemplate = 'default';
}

function draftBatchOp(op: 'hide' | 'show' | 'pinTop' | 'pinBottom' | 'moveUp' | 'moveDown') {
  const checked = draftDefs.value.filter((c) => c.checked);
  if (!checked.length) {
    // 直接委托 api 显示提示（仅 toast）
    props.api.batchColumnOp(op);
    return;
  }
  const sorted = [...draftDefs.value].sort((a, b) => a.order - b.order);
  const keys = new Set(checked.map((c) => c.key));
  if (op === 'hide') {
    checked.forEach((c) => (c.visible = false));
  } else if (op === 'show') {
    checked.forEach((c) => {
      c.visible = true;
      if (c.fields?.length) c.fields.forEach((f) => { f.visible = true; });
    });
  } else if (op === 'pinTop') {
    let minOrder = Math.min(...sorted.map((c) => c.order));
    checked.forEach((c) => { c.fixed = 'left'; c.order = --minOrder; });
  } else if (op === 'pinBottom') {
    let maxOrder = Math.max(...sorted.map((c) => c.order));
    checked.forEach((c) => { c.fixed = 'right'; c.order = ++maxOrder; });
  } else if (op === 'moveUp') {
    checked.forEach((c) => {
      const idx = sorted.findIndex((x) => x.key === c.key);
      if (idx > 0) {
        const prev = sorted[idx - 1];
        if (prev && !keys.has(prev.key)) [c.order, prev.order] = [prev.order, c.order];
      }
    });
  } else if (op === 'moveDown') {
    checked.forEach((c) => {
      const idx = sorted.findIndex((x) => x.key === c.key);
      if (idx >= 0 && idx < sorted.length - 1) {
        const next = sorted[idx + 1];
        if (next && !keys.has(next.key)) [c.order, next.order] = [next.order, c.order];
      }
    });
  }
}

function saveDraft() {
  props.api.columnDefs = deepCloneCols(draftDefs.value);
  props.api.columnSettingVisible = false;
}
</script>

<template>
  <div class="table-column-setting-wrap">
    <span class="column-setting-icon" title="列设置" @click="api.columnSettingVisible = true">
      <ElIcon :size="18"><SetUp /></ElIcon>
    </span>

    <ElDialog
      v-model="api.columnSettingVisible"
      title="列设置"
      width="560px"
      :close-on-click-modal="false"
    >
      <div class="column-setting-panel">
        <div class="column-setting-header">
          <ElInput
            v-model="api.columnSettingKeyword"
            placeholder="输入关键字"
            size="small"
            clearable
            class="column-setting-search"
            @keydown.enter="api.filterColumnList"
          >
            <template #prefix>
              <ElIcon><Search /></ElIcon>
            </template>
          </ElInput>
          <div class="column-setting-tpl">
            <ElSelect
              v-model="api.columnSettingTemplate"
              size="small"
              placeholder="列表样式"
              class="column-setting-select"
              @change="draftColumnTemplateChange"
            >
              <ElOption v-for="t in api.columnTemplates" :key="t.id" :label="t.name" :value="t.id" />
            </ElSelect>
          </div>
        </div>
        <div class="column-setting-batch">
          <ElTooltip content="隐藏" placement="top">
            <span class="column-setting-batch-icon" @click="draftBatchOp('hide')">
              <ElIcon :size="18"><Hide /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="显示" placement="top">
            <span class="column-setting-batch-icon" @click="draftBatchOp('show')">
              <ElIcon :size="18"><View /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="置顶" placement="top">
            <span class="column-setting-batch-icon" @click="draftBatchOp('pinTop')">
              <ElIcon :size="18"><Top /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="置底" placement="top">
            <span class="column-setting-batch-icon" @click="draftBatchOp('pinBottom')">
              <ElIcon :size="18"><Bottom /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="上移" placement="top">
            <span class="column-setting-batch-icon" @click="draftBatchOp('moveUp')">
              <ElIcon :size="18"><ArrowUp /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="下移" placement="top">
            <span class="column-setting-batch-icon" @click="draftBatchOp('moveDown')">
              <ElIcon :size="18"><ArrowDown /></ElIcon>
            </span>
          </ElTooltip>
        </div>
        <div class="column-setting-list">
          <div class="column-setting-list-header">
            <span class="col-check">序号</span>
            <span class="col-num">#</span>
            <span class="col-name">表头名称</span>
            <span class="col-vis">隐藏/显示</span>
            <span class="col-fix">固定位置</span>
          </div>
          <template v-for="(col, idx) in draftFilteredDefs" :key="col.key">
            <div class="column-setting-row">
              <span class="col-check">
                <ElCheckbox v-model="col.checked" />
              </span>
              <span class="col-num">{{ idx + 1 }}</span>
              <span class="col-name">{{ col.label }}</span>
              <span class="col-vis">
                <ElSwitch
                  :model-value="col.visible"
                  size="small"
                  @update:model-value="(v) => draftColumnVisibleChange(col, !!v)"
                />
              </span>
              <span class="col-fix">
                <span class="column-fix-seg">
                  <ElTooltip content="左固定" placement="top">
                    <span
                      class="column-fix-seg__btn"
                      :class="{ 'is-active': col.fixed === 'left' }"
                      @click="col.fixed = 'left'"
                    >
                      <ElIcon :size="16"><DArrowLeft /></ElIcon>
                    </span>
                  </ElTooltip>
                  <ElTooltip content="不固定" placement="top">
                    <span
                      class="column-fix-seg__btn"
                      :class="{ 'is-active': col.fixed === false || col.fixed === '' }"
                      @click="col.fixed = false"
                    >
                      <ElIcon :size="16"><Rank /></ElIcon>
                    </span>
                  </ElTooltip>
                  <ElTooltip content="右固定" placement="top">
                    <span
                      class="column-fix-seg__btn"
                      :class="{ 'is-active': col.fixed === 'right' }"
                      @click="col.fixed = 'right'"
                    >
                      <ElIcon :size="16"><DArrowRight /></ElIcon>
                    </span>
                  </ElTooltip>
                </span>
              </span>
            </div>
            <!-- 子字段控制暂隐藏 -->
            <!-- <template v-if="api.isMultiFieldColumnDef(col)">
              <div v-for="f in col.fields" :key="col.key + '-' + f.key" class="column-setting-subrow">
                <span class="col-check" />
                <span class="col-num" />
                <span class="col-name col-name--sub">{{ f.label }}</span>
                <span class="col-vis">
                  <ElSwitch
                    :model-value="f.visible"
                    size="small"
                    @update:model-value="(v) => api.onFieldVisibleChange(col, f.key, !!v)"
                  />
                </span>
                <span class="col-fix" />
              </div>
            </template> -->
          </template>
        </div>
      </div>

      <template #footer>
        <div class="column-setting-dialog-footer">
          <ElButton @click="api.openSaveColumnTemplate">另存为</ElButton>
          <ElButton @click="draftReset">重置</ElButton>
          <ElButton type="primary" @click="saveDraft">保存</ElButton>
        </div>
      </template>
    </ElDialog>

    <ElDialog v-model="api.saveTemplateVisible" title="另存为列设置模版" width="400px">
      <ElInput v-model="api.saveTemplateName" placeholder="输入模版名称" clearable @keydown.enter="api.saveColumnTemplate" />
      <template #footer>
        <ElButton @click="api.saveTemplateVisible = false">取消</ElButton>
        <ElButton type="primary" @click="api.saveColumnTemplate">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.table-column-setting-wrap {
  display: inline-flex;
  align-items: center;
}

.column-setting-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--el-text-color-regular);
  padding: 4px;
  border-radius: 4px;
}

.column-setting-icon:hover {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}

.column-setting-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: min(70vh, 520px);
}

.column-setting-header {
  display: flex;
  gap: 8px;
  align-items: center;
}

.column-setting-search {
  flex: 1;
  min-width: 0;
}

.column-setting-tpl {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.column-setting-select {
  width: 120px;
}

.column-setting-batch {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.column-setting-batch-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-blank);
  transition: color 0.2s, background 0.2s, border-color 0.2s;
}

.column-setting-batch-icon:hover {
  color: #fff;
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
}

.column-fix-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.column-fix-seg__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  color: var(--el-text-color-secondary);
}

.column-fix-seg__btn:hover {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}

.column-fix-seg__btn.is-active {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.column-setting-subrow {
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 0 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.column-name--sub {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.column-setting-list {
  overflow: auto;
  flex: 1;
  min-height: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.column-setting-list-header {
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 0 8px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  color: var(--el-text-color-secondary);
  position: sticky;
  top: 0;
  z-index: 1;
}

.column-setting-row {
  display: flex;
  align-items: center;
  min-height: 36px;
  padding: 0 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.column-setting-row:last-child {
  border-bottom: none;
}

.column-setting-list-header .col-check,
.column-setting-row .col-check {
  width: 36px;
  flex-shrink: 0;
}

.column-setting-list-header .col-num,
.column-setting-row .col-num {
  width: 40px;
  flex-shrink: 0;
}

.column-setting-list-header .col-name,
.column-setting-row .col-name {
  flex: 1;
  min-width: 0;
}

.column-setting-list-header .col-vis,
.column-setting-row .col-vis {
  width: 80px;
  flex-shrink: 0;
}

.column-setting-list-header .col-fix,
.column-setting-row .col-fix {
  width: 132px;
  flex-shrink: 0;
}

.column-setting-subrow .col-check {
  width: 36px;
  flex-shrink: 0;
}

.column-setting-subrow .col-num {
  width: 40px;
  flex-shrink: 0;
}

.column-setting-subrow .col-name {
  flex: 1;
  min-width: 0;
}

.column-setting-subrow .col-vis {
  width: 80px;
  flex-shrink: 0;
}

.column-setting-subrow .col-fix {
  width: 132px;
  flex-shrink: 0;
}

.column-setting-dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
