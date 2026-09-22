<script setup lang="ts">
/**
 * 全局统一图标组件（iconfont Symbol 方案）。
 * 使用前提：main.ts 已引入 iconfont「微澈」项目导出的 Symbol 脚本
 * （建议置于 src/assets/icons/iconfont/iconfont.js）。
 * 用法：<AppIcon name="download" :size="14" />
 * 颜色继承当前文字色，适配浅色/深色主题。
 */
defineProps<{ name: string; size?: number | string }>()
</script>

<template>
  <svg
    class="app-icon"
    :style="{ width: size ?? '1em', height: size ?? '1em' }"
    aria-hidden="true"
  >
    <use :xlink:href="`#icon-${name}`" />
  </svg>
</template>

<style scoped>
.app-icon {
  display: inline-block;
  vertical-align: middle;
  fill: currentColor;
  overflow: hidden;
}
</style>
