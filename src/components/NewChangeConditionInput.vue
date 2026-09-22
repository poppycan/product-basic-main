<script setup lang="ts">
/**
 * 新变更 - 开通条件输入区域组件
 *
 * 分段式输入框（源IP / 目的IP / 目的端口 / 协议），样式对齐策略变更-网络路径检索区。
 * 对外仍以「源IP>目的IP:协议端口」字符串双向绑定，父组件逻辑零改动；
 * 右侧三个圆形按钮（开通列表/历史检索/更多信息）保持不变。
 */
import { computed, ref, watch } from 'vue'
import {
  ElInput,
  ElButton,
  ElSelect,
  ElOption,
  ElTooltip,
  ElTag,
  ElIcon,
  ElMessage,
} from 'element-plus'
import {
  List,
  Clock,
  Search,
  CirclePlus,
  Close,
  WarningFilled,
  CircleCloseFilled,
} from '@element-plus/icons-vue'
import type { AnalysisSummary, ProtocolType } from '@/types/new-change-open'
import { parseSimpleInput } from '@/composables/useNewChangeAnalysis'

const props = defineProps<{
  modelValue: string
  isAnalyzing: boolean
  /** 分析摘要；有值时提示区切换为摘要内容展示 */
  summary: AnalysisSummary | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'analyze': []
  'clear': []
  'openPolicyList': []
  'openHistory': []
  'openMoreInfo': []
  'natMissing': [deviceName: string, missingType: string]
}>()

// ── 分段字段 ──
const srcIp = ref('')
const dstIp = ref('')
const port = ref('')
const protocol = ref<ProtocolType>('TCP')

/** 分段字段 → 「源IP>目的IP:协议端口」拼接串 */
const composedText = computed(() => {
  const src = srcIp.value.trim()
  const dst = dstIp.value.trim()
  const portText = port.value.trim()
  if (!src && !dst && !portText) return ''
  const base = `${src}>${dst}`
  if (!portText) return protocol.value === 'TCP' ? base : `${base}:${protocol.value}`
  return `${base}:${protocol.value}${portText}`
})

const hasContent = computed(() => composedText.value !== '')

// 分段字段变化 → 同步拼接串给父组件
watch(composedText, val => {
  if (val !== props.modelValue) emit('update:modelValue', val)
}, { flush: 'sync' })

// 外部回填（开通列表/历史检索/更多信息）→ 解析回分段字段
watch(() => props.modelValue, val => {
  if (val === composedText.value) return
  const parsed = parseSimpleInput(val)
  if (!parsed.valid) {
    srcIp.value = ''
    dstIp.value = ''
    port.value = ''
    protocol.value = 'TCP'
    return
  }
  srcIp.value = parsed.srcIps.join(',')
  dstIp.value = parsed.dstIps.join(',')
  port.value = parsed.ports.length === 1 && parsed.ports[0] === 'any' ? '' : parsed.ports.join(',')
  protocol.value = parsed.protocol
})

function onClear() {
  srcIp.value = ''
  dstIp.value = ''
  port.value = ''
  protocol.value = 'TCP'
  emit('clear')
}

function onAnalyze() {
  const parsed = parseSimpleInput(composedText.value)
  if (!parsed.valid) {
    ElMessage.warning(parsed.errorMessage ?? '输入格式错误')
    return
  }
  emit('analyze')
}

function onKeydown(e: Event | KeyboardEvent) {
  if (!(e instanceof KeyboardEvent)) return
  if (e.key === 'Enter' && !props.isAnalyzing) {
    e.preventDefault()
    onAnalyze()
  }
}
</script>

<template>
  <section class="condition-input">
    <div class="condition-input__row">
      <div class="condition-input__segmented">

        <div class="condition-input__field">
          <span class="condition-input__field-label">源IP</span>
          <ElInput
            v-model="srcIp"
            placeholder="IP, IP1-IP2, IP/24, 多个用逗号"
            clearable
            class="condition-input__field-input"
            :disabled="isAnalyzing"
            @keydown="onKeydown"
          />
        </div>
        <span class="condition-input__divider" />

        <div class="condition-input__field">
          <span class="condition-input__field-label">目的IP</span>
          <ElInput
            v-model="dstIp"
            placeholder="IP, IP1-IP2, IP/24, 多个用逗号"
            clearable
            class="condition-input__field-input"
            :disabled="isAnalyzing"
            @keydown="onKeydown"
          />
        </div>
        <span class="condition-input__divider" />

        <div class="condition-input__field">
          <span class="condition-input__field-label">目的端口</span>
          <ElInput
            v-model="port"
            placeholder="端口, 端口1-端口2"
            clearable
            class="condition-input__field-input"
            :disabled="isAnalyzing"
            @keydown="onKeydown"
          />
        </div>
        <span class="condition-input__divider" />

        <div class="condition-input__field condition-input__field--protocol">
          <span class="condition-input__field-label">协议</span>
          <ElSelect v-model="protocol" class="condition-input__field-select" :disabled="isAnalyzing">
            <ElOption label="TCP" value="TCP" />
            <ElOption label="TCP/UDP" value="TCP/UDP" />
            <ElOption label="UDP" value="UDP" />
            <ElOption label="ICMP" value="ICMP" />
          </ElSelect>
        </div>

        <div class="condition-input__suffix">
          <ElTooltip content="清空输入" placement="bottom">
            <ElButton
              :icon="Close"
              link
              size="small"
              class="condition-input__suffix-btn"
              :disabled="isAnalyzing || !hasContent"
              @click="onClear"
            />
          </ElTooltip>
          <ElTooltip content="开始分析" placement="bottom">
            <ElButton
              type="success"
              :icon="Search"
              size="small"
              :loading="isAnalyzing"
              :disabled="isAnalyzing"
              class="condition-input__analyze-btn"
              @click="onAnalyze"
            >
              分析
            </ElButton>
          </ElTooltip>
        </div>
      </div>

      <div class="condition-input__actions">
        <ElTooltip content="开通列表" placement="bottom">
          <ElButton
            :icon="List"
            circle
            size="small"
            :disabled="isAnalyzing"
            @click="emit('openPolicyList')"
          />
        </ElTooltip>

        <ElTooltip content="历史检索" placement="bottom">
          <ElButton
            :icon="Clock"
            circle
            size="small"
            :disabled="isAnalyzing"
            @click="emit('openHistory')"
          />
        </ElTooltip>

        <ElTooltip content="添加更多信息" placement="bottom">
          <ElButton
            :icon="CirclePlus"
            circle
            size="small"
            :disabled="isAnalyzing"
            @click="emit('openMoreInfo')"
          />
        </ElTooltip>
      </div>
    </div>

    <div v-if="summary" class="condition-input__hint condition-input__hint--summary">
      <p class="condition-input__summary-stat">
          📊 共点亮 <strong>{{ summary.litDeviceCount }}</strong> 台设备，
          发现 <strong>{{ summary.totalPathCount }}</strong> 条路径
        </p>
        <template v-for="device in summary.natMissingDevices" :key="device.deviceName">
          <span class="condition-input__summary-sep">｜</span>
          <span class="condition-input__summary-issue">
            <ElTag type="danger" size="small">{{ device.missingType }}</ElTag>
            <span>{{ device.deviceName }}</span>
            <ElButton
              type="primary"
              link
              size="small"
              @click="emit('natMissing', device.deviceName, device.missingType ?? '')"
            >
              一键补建
            </ElButton>
          </span>
        </template>
        <template v-if="summary.hasRouteIssue && !summary.hasNatMissing">
          <span class="condition-input__summary-sep">｜</span>
          <span class="condition-input__summary-issue">
            <ElIcon :size="14" color="var(--el-color-danger)"><CircleCloseFilled /></ElIcon>
            <span>部分设备路由不通，建议检查网络配置</span>
          </span>
        </template>
        <template v-if="summary.hasSameZone">
          <span class="condition-input__summary-sep">｜</span>
          <span class="condition-input__summary-issue">
            <ElIcon :size="14" color="var(--el-color-warning)"><WarningFilled /></ElIcon>
            <span>部分设备源目同区域，标注"无需开通"，可调整区域后下发</span>
          </span>
        </template>
        <template v-if="summary.manualConnectionCount > 0">
          <span class="condition-input__summary-sep">｜</span>
          <span class="condition-input__summary-issue">
            ⚠️ 以下路径包含 {{ summary.manualConnectionCount }} 条手动连线，建议验证
          </span>
        </template>
        <template v-if="summary.fullyBlockedPathCount === summary.totalPathCount && summary.totalPathCount > 0">
          <span class="condition-input__summary-sep">｜</span>
          <span class="condition-input__summary-issue">❌ 所有路径均不通，请检查网络配置</span>
        </template>
    </div>
  </section>
</template>

<style scoped>
.condition-input {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.condition-input__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ── 分段式外壳（对齐策略变更-网络路径检索区） ── */
.condition-input__segmented {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0;
  padding: 0 4px 0 8px;
  min-height: 32px;
  background: var(--el-bg-color);
  border-radius: 4px;
  box-shadow: 0 0 0 1px var(--el-input-border-color, var(--el-border-color)) inset;
  transition: box-shadow 0.2s;
}

.condition-input__segmented:hover {
  box-shadow: 0 0 0 1px var(--el-input-hover-border-color) inset;
}

.condition-input__segmented:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

.condition-input__field {
  display: flex;
  align-items: center;
  gap: 3px;
  flex: 1;
  min-width: 0;
  height: 100%;
}

.condition-input__field--protocol {
  flex: 0 0 96px;
  min-width: 96px;
}

.condition-input__field-label {
  font-size: 12px;
  color: #606266;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  user-select: none;
}

.condition-input__field-input {
  flex: 1;
  min-width: 50px;
}

.condition-input__field-input :deep(.el-input__wrapper) {
  background: transparent !important;
  box-shadow: none !important;
  border: none !important;
  padding: 0 2px;
  height: 28px;
}

.condition-input__field-input :deep(.el-input__inner) {
  background: transparent;
  font-size: 12px;
  height: 26px;
  padding: 0;
}

.condition-input__field-input :deep(.el-input__inner::placeholder) {
  color: #bfc6d4;
  font-size: 12px;
}

.condition-input__field-input :deep(.el-input__clear) {
  font-size: 12px;
  color: #bfc6d4;
}

.condition-input__field-select {
  flex: 1;
  min-width: 0;
}

.condition-input__field-select :deep(.el-select__wrapper) {
  background: transparent !important;
  box-shadow: none !important;
  border: none !important;
  padding: 0 2px;
  min-height: 28px;
}

.condition-input__field-select :deep(.el-select__selected-item) {
  font-size: 12px;
  padding: 0;
}

.condition-input__field-select :deep(.el-select__caret) {
  font-size: 12px;
  color: #bfc6d4;
}

.condition-input__divider {
  display: inline-block;
  width: 0;
  height: 20px;
  border-left: 1px solid var(--el-border-color);
  flex-shrink: 0;
  margin: 0 2px;
}

.condition-input__suffix {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  margin-left: 4px;
  padding-left: 4px;
  height: 100%;
}

.condition-input__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

/* 输入框内部的后缀按钮 */
.condition-input__suffix-btn {
  padding: 0 !important;
  width: 20px;
  height: 20px;
  color: var(--color-text-soft);
  opacity: 0.6;
}

.condition-input__suffix-btn:hover {
  opacity: 1;
  color: var(--el-color-danger);
}

/* 提示/摘要展示区：浅色背景 */
.condition-input__hint {
  margin: 0;
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--color-background-soft);
  color: var(--color-text-soft);
  font-size: 13px;
  line-height: 1.6;
}

.condition-input__hint--summary {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  white-space: nowrap;
  color: var(--color-text);
}

.condition-input__summary-stat {
  margin: 0;
  font-size: 14px;
}

.condition-input__summary-stat strong {
  color: var(--el-color-primary);
  margin: 0 2px;
}

.condition-input__summary-sep {
  color: var(--color-text-soft);
  flex-shrink: 0;
}

.condition-input__summary-issue {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  flex-shrink: 0;
}

.condition-input__analyze-btn {
  font-weight: 600;
  height: 26px;
  padding: 0 12px;
  font-size: 12px;
}

.condition-input__hint {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-soft);
  line-height: 1.4;
}
</style>
