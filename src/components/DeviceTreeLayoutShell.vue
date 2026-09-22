<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElIcon } from 'element-plus';
import { ArrowLeftBold, ArrowRightBold } from '@element-plus/icons-vue';

const props = withDefaults(
  defineProps<{
    treeWidth?: number;
    defaultCollapsed?: boolean;
    rememberState?: boolean;
    storageKey?: string;
    collapseLabel?: string;
    expandLabel?: string;
  }>(),
  {
    treeWidth: 260,
    defaultCollapsed: false,
    rememberState: true,
    storageKey: 'device-tree-layout-shell',
    collapseLabel: '收起设备树',
    expandLabel: '展开设备树',
  }
);

const route = useRoute();
const collapsed = ref(!!props.defaultCollapsed);
const panelId = `device-tree-layout-${Math.random().toString(36).slice(2, 10)}`;

const persistKey = computed(() => `${props.storageKey}:${route.path}`);
const shellStyle = computed(() => ({
  '--device-tree-shell-width': `${props.treeWidth}px`,
  '--device-tree-shell-motion': '180ms',
}));

function restoreCollapsedState() {
  if (!props.rememberState) return;
  try {
    const raw = localStorage.getItem(persistKey.value);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { collapsed?: boolean };
    if (typeof parsed?.collapsed === 'boolean') collapsed.value = parsed.collapsed;
  } catch {
    // ignore malformed cache
  }
}

function persistCollapsedState() {
  if (!props.rememberState) return;
  try {
    localStorage.setItem(persistKey.value, JSON.stringify({ collapsed: collapsed.value }));
  } catch {
    // ignore storage failures
  }
}

function collapseTree() {
  collapsed.value = true;
}

function expandTree() {
  collapsed.value = false;
}

restoreCollapsedState();

watch(collapsed, () => {
  persistCollapsedState();
});

watch(
  () => route.path,
  () => {
    restoreCollapsedState();
  }
);
</script>

<template>
  <div
    class="device-tree-layout-shell"
    :class="{ 'is-collapsed': collapsed }"
    :style="shellStyle"
  >
    <aside
      :id="panelId"
      class="device-tree-layout-shell__aside"
      :aria-hidden="collapsed"
    >
      <div class="device-tree-layout-shell__tree-wrap">
        <slot name="tree" />
      </div>
      <button
        v-if="!collapsed"
        type="button"
        class="device-tree-layout-shell__handle device-tree-layout-shell__handle--collapse"
        :aria-controls="panelId"
        :aria-label="collapseLabel"
        aria-expanded="true"
        @click="collapseTree"
      >
        <span class="device-tree-layout-shell__handle-hitbox" aria-hidden="true" />
        <ElIcon><ArrowLeftBold /></ElIcon>
      </button>
    </aside>

    <button
      v-if="collapsed"
      type="button"
      class="device-tree-layout-shell__handle device-tree-layout-shell__handle--expand"
      :aria-controls="panelId"
      :aria-label="expandLabel"
      aria-expanded="false"
      @click="expandTree"
    >
      <span class="device-tree-layout-shell__handle-hitbox" aria-hidden="true" />
      <ElIcon><ArrowRightBold /></ElIcon>
    </button>

    <div class="device-tree-layout-shell__main">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.device-tree-layout-shell {
  --device-tree-shell-width: 260px;
  --device-tree-shell-effective-width: var(--device-tree-shell-width);
  --device-tree-shell-motion: 180ms;
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  gap: 12px;
}

.device-tree-layout-shell__aside {
  position: relative;
  flex: 0 0 auto;
  width: var(--device-tree-shell-effective-width);
  min-width: 0;
  min-height: 0;
  transition: width var(--device-tree-shell-motion) ease;
  z-index: 2;
}

.device-tree-layout-shell__tree-wrap {
  width: var(--device-tree-shell-effective-width);
  height: 100%;
  min-height: 0;
  overflow: hidden;
  transition: transform var(--device-tree-shell-motion) ease;
  will-change: transform;
}

.device-tree-layout-shell__tree-wrap :deep(.security-policy-device-tree) {
  width: 100% !important;
  max-width: 100%;
  min-width: 0;
  height: 100%;
}

.device-tree-layout-shell__main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.device-tree-layout-shell.is-collapsed {
  gap: 0;
}

.device-tree-layout-shell.is-collapsed .device-tree-layout-shell__aside {
  width: 0;
}

.device-tree-layout-shell.is-collapsed .device-tree-layout-shell__tree-wrap {
  transform: translateX(calc(-1 * var(--device-tree-shell-effective-width)));
  pointer-events: none;
}

.device-tree-layout-shell__handle {
  position: absolute;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color-overlay);
  color: var(--el-text-color-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease,
    transform 0.2s ease;
}

.device-tree-layout-shell__handle:hover {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
}

.device-tree-layout-shell__handle:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.device-tree-layout-shell__handle:active {
  transform: scale(0.96);
}

.device-tree-layout-shell__handle-hitbox {
  position: absolute;
  inset: -8px;
}

.device-tree-layout-shell__handle :deep(svg) {
  width: 10px;
  height: 10px;
}

.device-tree-layout-shell__handle--collapse {
  top: 50%;
  right: -7px;
  width: 14px;
  height: 42px;
  border-radius: 999px;
  transform: translateY(-50%);
  z-index: 4;
}

.device-tree-layout-shell__handle--collapse:active {
  transform: translateY(-50%) scale(0.96);
}

.device-tree-layout-shell__handle--expand {
  top: 50%;
  left: 0;
  width: 14px;
  height: 42px;
  border-radius: 999px;
  transform: translate(-50%, -50%);
  z-index: 6;
}

.device-tree-layout-shell__handle--expand:active {
  transform: translate(-50%, -50%) scale(0.96);
}

@media (max-width: 1366px) {
  .device-tree-layout-shell {
    --device-tree-shell-effective-width: min(var(--device-tree-shell-width), 240px);
  }
}

@media (max-width: 1024px) {
  .device-tree-layout-shell {
    --device-tree-shell-effective-width: min(var(--device-tree-shell-width), 220px);
  }

  .device-tree-layout-shell__handle--expand {
    top: 50%;
    left: 0;
    transform: translate(-50%, -50%);
  }
}

@media (max-width: 768px) {
  .device-tree-layout-shell {
    --device-tree-shell-effective-width: min(var(--device-tree-shell-width), 200px);
  }
}

@media (max-width: 640px) {
  .device-tree-layout-shell {
    --device-tree-shell-effective-width: min(var(--device-tree-shell-width), 180px);
  }
}
</style>
