<script setup lang="ts">
/**
 * 策略开通页头「原型说明」：整页说明走 docUrl（历史路径），与弹窗级 dialogs/ 区分。
 */
import { InfoFilled } from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
</script>

<template>
  <DialogPrototypeDoc
    doc-url="/docs/pages/policy-change-open.md"
    business-short-name="策略开通"
    sub-dialog-title="页面说明"
    tooltip-text="页面说明"
    aria-label="页面说明"
    :trigger-icon="InfoFilled"
  />
</template>
