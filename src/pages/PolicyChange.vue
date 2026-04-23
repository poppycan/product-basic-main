<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import PolicyChangeHeaderActions from '@/components/PolicyChangeHeaderActions.vue';
import { InfoFilled } from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
</script>

<template>
  <section class="policy-page">
    <PageHeader title="策略变更" subtitle="在此快速进入常用策略操作" variant="simple">
      <template #actions>
        <PolicyChangeHeaderActions />
        <DialogPrototypeDoc
          doc-url="/docs/pages/policy-change.md"
          business-short-name="策略变更"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent>
      <section class="policy-page__placeholder">
        <ElResult title="策略变更" sub-title="请选择上方功能入口进入具体页面。" />
      </section>
    </PageContent>
  </section>
</template>

<style scoped>
.policy-page {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.policy-page__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  background-color: var(--color-background-soft);
  border: 1px dashed var(--color-border);
  border-radius: 16px;
}
</style>

