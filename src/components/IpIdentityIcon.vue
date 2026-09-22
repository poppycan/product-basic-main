<template>
  <span
    v-if="hasIps"
    class="identity-icon-wrap identity-icon-wrap--clickable"
    title="查看 IP 画像"
    @click.stop="handleClick()"
  >
    <span class="identity-icon">
      <ElIcon :size="14"><Connection /></ElIcon>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ElIcon } from 'element-plus';
import { Connection } from '@element-plus/icons-vue';
import { useAssetInventoryStore } from '@/stores/assetInventory';

defineOptions({ name: 'IpIdentityIcon' });

const props = defineProps<{
  ips: string[];
}>();

const store = useAssetInventoryStore();

/** IP 前面的 icon 常显示（该侧有 IP 内容即显示），固定主题色、无置灰态 */
const hasIps = computed(() => props.ips.some((ip) => !!ip && String(ip).trim() !== ''));

function handleClick(): void {
  void store.openProfile(props.ips);
}
</script>

<style scoped>
.identity-icon-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.identity-icon-wrap--clickable {
  cursor: pointer;
}
.identity-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  vertical-align: middle;
  color: var(--primary-color, #00ab79);
  transition: color 0.15s;
}
.identity-icon-wrap--clickable:hover .identity-icon {
  color: #008f64;
}
</style>
