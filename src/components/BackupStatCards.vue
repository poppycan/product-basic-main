<script setup lang="ts">
import type { BackupStats } from '@/types/device-config-backup';

const props = defineProps<{
  stats: BackupStats;
}>();

const cards = [
  { key: 'totalDevices' as const, label: '设备总数', value: props.stats.totalDevices, color: '#409EFF', bg: '#ecf5ff' },
  { key: 'successCount' as const, label: '备份成功', value: props.stats.successCount, color: 'var(--el-color-success)', bg: 'var(--el-color-success-light-9)' },
  { key: 'failedCount' as const, label: '备份失败', value: props.stats.failedCount, color: 'var(--el-color-danger)', bg: 'var(--el-color-danger-light-9)' },
  { key: 'overWeekCount' as const, label: '超一周未采集', value: props.stats.overWeekCount, color: 'var(--el-color-warning)', bg: 'var(--el-color-warning-light-9)' },
];
</script>

<template>
  <div class="backup-stat-cards">
    <div
      v-for="card in cards"
      :key="card.key"
      class="backup-stat-card"
    >
      <span class="backup-stat-card__value" :style="{ color: card.color }">
        {{ card.value }}
      </span>
      <span class="backup-stat-card__label">{{ card.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.backup-stat-cards {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.backup-stat-card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 14px 8px;
  border-radius: 8px;
  background: var(--color-surface-secondary, #f8fafc);
  border: 1px solid var(--color-border, rgba(148, 163, 184, 0.28));
  transition: box-shadow 0.2s;
}

.backup-stat-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.backup-stat-card__value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
}

.backup-stat-card__label {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}
</style>
