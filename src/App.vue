<script setup lang="ts">
import { watch, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '@/stores/app';
import { useAssetInventoryStore } from '@/stores/assetInventory';
import AssetDetailDrawer from '@/components/AssetDetailDrawer.vue';
import UiSpecInspectorPanel from '@/components/UiSpecInspectorPanel.vue';

const { locale } = useI18n();
const appStore = useAppStore();
const assetStore = useAssetInventoryStore();

watch(
  () => appStore.language,
  (lang) => {
    locale.value = lang;
  },
  { immediate: true },
);

onMounted(() => {
  // 异步加载资产数据（不阻塞首屏渲染）
  assetStore.loadAssetList().then(() => {
    assetStore.startPolling();
  });
});
</script>

<template>
  <RouterView />
  <!-- 全局资产明细弹窗（单例） -->
  <AssetDetailDrawer />  <!-- 全局 UI 规范校验(Inspector)浮层与详情弹窗 -->
  <UiSpecInspectorPanel /></template>
