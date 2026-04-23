<script setup lang="ts">
import { InfoFilled } from '@element-plus/icons-vue';

defineEmits<{
  click: [];
}>();
</script>

<template>
  <span class="page-header-doc-icon">
    <ElTooltip content="页面说明" placement="bottom">
      <ElButton
        size="small"
        :icon="InfoFilled"
        circle
        aria-label="页面说明"
        @click="$emit('click')"
      />
    </ElTooltip>
  </span>
</template>

<style scoped>
.page-header-doc-icon {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
</style>