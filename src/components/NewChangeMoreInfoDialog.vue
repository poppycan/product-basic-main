<script setup lang="ts">
/**
 * 新变更 - 更多信息弹窗（开通信息表单）
 *
 * 与旧版策略开通新建弹窗「开通信息」一致：策略名称、源IP、目的IP、协议、端口、
 * 有效期、域名、开启日志、策略备注、源/目的IP负责人。
 * 保存并分析：组装检索条件并交回页面触发分析（不依赖旧版页面）。
 */
import { ref, watch } from 'vue'
import {
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElSelect,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElDatePicker,
  ElSwitch,
  ElButton,
  ElMessage,
  ElTooltip,
  ElIcon,
} from 'element-plus'
import { QuestionFilled } from '@element-plus/icons-vue'
import type { NewChangeMoreInfoPayload } from '@/types/new-change-open'

export interface MoreInfoInitial {
  srcIp: string
  dstIp: string
  protocol: string
  port: string
}

const props = defineProps<{
  modelValue: boolean
  /** 打开时的回填值（由页面解析 inputText 提供） */
  initial: MoreInfoInitial | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'save-analyze': [payload: NewChangeMoreInfoPayload]
}>()

const SYSTEM_USERS = [
  { id: 'u1', name: '张三' },
  { id: 'u2', name: '李四' },
  { id: 'u3', name: '王xx' },
  { id: 'u4', name: '赵六' },
]

const IP_TOOLTIP = 'IPv4/IPv6，支持范围与掩码；不填为 any\n支持通配符输入，如192.168.1.0/0.0.0.255'
const DOMAIN_TOOLTIP = '域名与目的地址（除any）不可同时配置，若都配置优先下发域名，多个域名英文逗号隔开'
const PORT_TOOLTIP = '支持端口，端口1-端口2，多个用逗号分隔；\n若为ICMP则格式为前type后code逗号隔开，如15,0不填为any'
const REMARK_TOOLTIP = [
  '格式：【业务系统】|【目的/用途】|【申请人】|【工单号】|【有效期 | 配置人/日期】',
  '示例：财务系统 ,允许办公网访问数据库3306 , 李xx , INC-240201 , 长期有效 , 王xx',
  '2024/2/20',
].join('\n')

// ── 表单状态 ──
const policyName = ref('')
const srcIp = ref('')
const dstIp = ref('')
const protocol = ref<'tcpudp' | 'tcp' | 'udp' | 'icmp'>('tcpudp')
const port = ref('')
const validUntil = ref<'permanent' | 'custom'>('permanent')
const validEndDate = ref('')
const domain = ref('')
const logEnabled = ref(false)
const remark = ref('')
const srcOwner = ref('')
const dstOwner = ref('')

function protocolToFormValue(value: string): 'tcpudp' | 'tcp' | 'udp' | 'icmp' {
  const map: Record<string, 'tcpudp' | 'tcp' | 'udp' | 'icmp'> = {
    'TCP/UDP': 'tcpudp',
    TCP: 'tcp',
    UDP: 'udp',
    ICMP: 'icmp',
  }
  return map[value] ?? 'tcpudp'
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    policyName.value = ''
    srcIp.value = props.initial?.srcIp ?? ''
    dstIp.value = props.initial?.dstIp ?? ''
    protocol.value = protocolToFormValue(props.initial?.protocol ?? 'tcpudp')
    port.value = props.initial?.port === 'any' ? '' : (props.initial?.port ?? '')
    validUntil.value = 'permanent'
    validEndDate.value = ''
    domain.value = ''
    logEnabled.value = false
    remark.value = ''
    srcOwner.value = ''
    dstOwner.value = ''
  },
)

function close() {
  emit('update:modelValue', false)
}

function onSaveAnalyze() {
  const src = srcIp.value.trim()
  const dstRaw = dstIp.value.trim()
  const portText = port.value.trim()
  if (!src && !dstRaw && !portText) {
    ElMessage.warning('源IP、目的IP、端口不能同时为空，请至少填写其中一项')
    return
  }
  if (validUntil.value === 'custom' && !validEndDate.value?.trim()) {
    ElMessage.warning('请选择结束时间')
    return
  }
  let dst = dstRaw
  if (domain.value.trim() && dst && dst.toLowerCase() !== 'any') {
    ElMessage.info('域名与目的地址（除any）不可同时配置，已按域名优先将目的IP按any处理')
    dst = 'any'
  }
  const srcFinal = src || 'any'
  const dstFinal = dst || 'any'
  const protoMap: Record<string, string> = { tcpudp: 'TCP/UDP', tcp: 'TCP', udp: 'UDP', icmp: 'ICMP' }
  const proto = protoMap[protocol.value] ?? 'TCP'
  const inputText = portText
    ? `${srcFinal}>${dstFinal}:${proto}${portText}`
    : `${srcFinal}>${dstFinal}:${proto}`

  emit('save-analyze', {
    inputText,
    policyName: policyName.value.trim(),
    domain: domain.value.trim(),
    logEnabled: logEnabled.value,
    remark: remark.value.trim(),
    srcOwner: srcOwner.value,
    dstOwner: dstOwner.value,
  })
  close()
}
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    title="更多信息"
    width="640px"
    align-center
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <ElForm label-width="108px" label-position="right" size="small" class="more-info-form">
      <ElFormItem label="策略名称">
        <ElInput v-model="policyName" maxlength="32" show-word-limit />
      </ElFormItem>
      <div class="more-info-two-cols">
        <ElFormItem class="more-info-grow">
          <template #label>
            <span class="more-info-label-with-help">
              源IP
              <ElTooltip :content="IP_TOOLTIP" placement="top" :show-after="200">
                <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElInput
            v-model="srcIp"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 3 }"
            maxlength="528"
            show-word-limit
          />
        </ElFormItem>
        <ElFormItem class="more-info-grow">
          <template #label>
            <span class="more-info-label-with-help">
              目的IP
              <ElTooltip :content="IP_TOOLTIP" placement="top" :show-after="200">
                <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElInput
            v-model="dstIp"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 3 }"
            maxlength="528"
            show-word-limit
          />
        </ElFormItem>
      </div>
      <div class="more-info-proto-port">
        <ElFormItem required class="more-info-proto">
          <template #label>协议</template>
          <ElSelect v-model="protocol" style="width: 100%">
            <ElOption label="TCP/UDP" value="tcpudp" />
            <ElOption label="TCP" value="tcp" />
            <ElOption label="UDP" value="udp" />
            <ElOption label="ICMP" value="icmp" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem class="more-info-port">
          <template #label>
            <span class="more-info-label-with-help">
              端口
              <ElTooltip placement="top-start" :show-after="200">
                <template #content>
                  <div class="more-info-tip-multiline">{{ PORT_TOOLTIP }}</div>
                </template>
                <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElInput v-model="port" maxlength="512" show-word-limit />
        </ElFormItem>
      </div>
      <ElFormItem required>
        <template #label>有效期</template>
        <div class="more-info-validity-row">
          <ElRadioGroup v-model="validUntil">
            <ElRadio label="permanent">永久</ElRadio>
            <ElRadio label="custom">自定义</ElRadio>
          </ElRadioGroup>
          <div v-if="validUntil === 'custom'" class="more-info-validity-end">
            <span class="more-info-validity-end-label">结束时间</span>
            <ElDatePicker
              v-model="validEndDate"
              type="datetime"
              placeholder="选择结束时间"
              format="YYYY-MM-DD HH:mm:ss"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 220px"
            />
          </div>
        </div>
      </ElFormItem>
      <ElFormItem>
        <template #label>
          <span class="more-info-label-with-help">
            域名
            <ElTooltip :content="DOMAIN_TOOLTIP" placement="top" :show-after="200">
              <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
            </ElTooltip>
          </span>
        </template>
        <ElInput
          v-model="domain"
          maxlength="255"
          show-word-limit
          placeholder="多个域名请用英文逗号分隔"
        />
      </ElFormItem>
      <ElFormItem label="开启日志">
        <ElSwitch v-model="logEnabled" inline-prompt active-text="开" inactive-text="关" />
      </ElFormItem>
      <ElFormItem>
        <template #label>
          <span class="more-info-label-with-help">
            策略备注
            <ElTooltip placement="top-start" :show-after="200">
              <template #content>
                <div class="more-info-tip-multiline">{{ REMARK_TOOLTIP }}</div>
              </template>
              <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
            </ElTooltip>
          </span>
        </template>
        <ElInput v-model="remark" maxlength="255" show-word-limit />
      </ElFormItem>
      <div class="more-info-owner-row">
        <ElFormItem class="more-info-grow">
          <template #label>
            <span class="more-info-label-with-help">
              源IP负责人
              <ElTooltip content="源IP资产负责人" placement="top" :show-after="200">
                <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElSelect v-model="srcOwner" placeholder="请选择" clearable style="width: 100%">
            <ElOption v-for="u in SYSTEM_USERS" :key="u.id" :label="u.name" :value="u.name" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem class="more-info-grow">
          <template #label>
            <span class="more-info-label-with-help">
              目的IP负责人
              <ElTooltip content="目的IP资产负责人" placement="top" :show-after="200">
                <ElIcon class="more-info-help-icon"><QuestionFilled /></ElIcon>
              </ElTooltip>
            </span>
          </template>
          <ElSelect v-model="dstOwner" placeholder="请选择" clearable style="width: 100%">
            <ElOption v-for="u in SYSTEM_USERS" :key="u.id" :label="u.name" :value="u.name" />
          </ElSelect>
        </ElFormItem>
      </div>
    </ElForm>
    <template #footer>
      <ElButton size="small" @click="close">取消</ElButton>
      <ElButton type="primary" size="small" @click="onSaveAnalyze">保存并分析</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.more-info-two-cols {
  display: flex;
  gap: 12px;
}

.more-info-grow {
  flex: 1;
}

.more-info-proto-port {
  display: flex;
  gap: 12px;
}

.more-info-proto {
  width: 200px;
  flex-shrink: 0;
}

.more-info-port {
  flex: 1;
}

.more-info-label-with-help {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.more-info-help-icon {
  color: var(--color-text-soft);
  font-size: 14px;
  cursor: pointer;
}

.more-info-tip-multiline {
  white-space: pre-line;
  font-size: 12px;
  line-height: 1.6;
}

.more-info-validity-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.more-info-validity-end {
  display: flex;
  align-items: center;
  gap: 8px;
}

.more-info-validity-end-label {
  font-size: 13px;
  color: var(--color-text-soft);
}

.more-info-owner-row {
  display: flex;
  gap: 12px;
}
</style>
