<script setup lang="ts">
/**
 * 配置对比弹窗 — 左侧最新配置、右侧上一次配置，差异行突出显示
 */
import { computed } from 'vue';
import { ElButton, ElDialog } from 'element-plus';
import type { DeviceConfigOverview } from '@/types/config-overview';

const props = defineProps<{ visible: boolean; device: DeviceConfigOverview | null }>();
const emit = defineEmits<{ (e: 'update:visible', v: boolean): void }>();

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
});

interface DiffRow {
  left: string;
  right: string;
  changed: boolean;
}

/** 行级 LCS diff：返回左右对齐的行列表 */
function diffLines(a: string[], b: string[]): DiffRow[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      rows.push({ left: a[i]!, right: b[j]!, changed: false });
      i++;
      j++;
    } else if (j < m && (i >= n || dp[i]![j + 1]! >= dp[i + 1]![j]!)) {
      rows.push({ left: '', right: b[j]!, changed: true });
      j++;
    } else {
      rows.push({ left: a[i]!, right: '', changed: true });
      i++;
    }
  }
  return rows;
}

const rows = computed(() => {
  const latest = (props.device?.rawConfig ?? '').split('\n');
  const previous = (props.device?.previousConfig ?? '').split('\n');
  return diffLines(latest, previous);
});
</script>

<template>
  <ElDialog v-model="dialogVisible" title="配置对比" width="900px" top="5vh" append-to-body>
    <div class="cfg-compare">
      <div class="cfg-compare__col">
        <div class="cfg-compare__head">最新配置</div>
        <pre class="cfg-compare__body"><code
          v-for="(r, idx) in rows"
          :key="idx"
          class="cfg-compare__line"
          :class="{ 'is-changed': r.changed }"
        >{{ r.left || ' ' }}</code></pre>
      </div>
      <div class="cfg-compare__col">
        <div class="cfg-compare__head">上一次配置</div>
        <pre class="cfg-compare__body"><code
          v-for="(r, idx) in rows"
          :key="idx"
          class="cfg-compare__line"
          :class="{ 'is-changed': r.changed }"
        >{{ r.right || ' ' }}</code></pre>
      </div>
    </div>
    <template #footer>
      <ElButton @click="dialogVisible = false">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.cfg-compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  background: var(--el-border-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
}
.cfg-compare__col {
  background: var(--el-bg-color);
  min-width: 0;
}
.cfg-compare__head {
  padding: 8px 12px;
  font-weight: 600;
  font-size: 13px;
  color: var(--el-text-color-primary);
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
}
.cfg-compare__body {
  margin: 0;
  font-family: monospace;
  font-size: 12px;
  line-height: 1.7;
  max-height: 60vh;
  overflow: auto;
}
.cfg-compare__line {
  display: block;
  padding: 0 12px;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--el-text-color-regular);
}
.cfg-compare__line.is-changed {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}
</style>
