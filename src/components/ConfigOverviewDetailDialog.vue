<script setup lang="ts">
/**
 * 策略分析-配置概览 — 设备明细弹窗
 * 顶部设备基础信息（复用设备配置页右侧摘要区样式）+ 解析结果 + 对象/策略下钻
 */
import { computed } from 'vue';
import { ElDialog, ElIcon, ElTag } from 'element-plus';
import { Clock, Connection, Monitor, MoreFilled, Sort } from '@element-plus/icons-vue';
import type { DeviceConfigOverview } from '@/types/config-overview';
import { mockDeviceConfigSummaries } from '@/api/mock/device-config';
import { OBJECT_META, OBJECT_VISIBLE_TYPES, POLICY_META, POLICY_VISIBLE_TYPES } from '@/api/mock/config-overview';
import type { ConfigObjectKey, ConfigPolicyKey } from '@/types/config-overview';

const props = defineProps<{ visible: boolean; device: DeviceConfigOverview | null }>();

const emit = defineEmits<{
  close: [];
  'navigate-object': [payload: { deviceId: string; tab: string }];
  'navigate-security-policy': [deviceId: string];
  'navigate-policy': [payload: { deviceId: string; tab: string }];
  'navigate-backup': [deviceId: string];
}>();

const DEVICE_TYPE_ICON: Record<string, unknown> = {
  firewall: Monitor,
  'router-switch': Connection,
  'load-balancer': Sort,
  other: MoreFilled,
};

const DEVICE_TYPE_LABEL: Record<string, string> = {
  firewall: '防火墙',
  'router-switch': '路由交换',
  'load-balancer': '负载均衡',
  other: '其它',
};

const DEVICE_TYPE_TAG: Record<string, 'success' | 'warning' | 'primary' | 'info'> = {
  firewall: 'success',
  'router-switch': 'warning',
  'load-balancer': 'primary',
  other: 'info',
};

const summary = computed(() => (props.device ? mockDeviceConfigSummaries[props.device.deviceId] : null));

const visibleObjectKeys = computed<ConfigObjectKey[]>(() => {
  if (!props.device) return [];
  return (Object.keys(OBJECT_META) as ConfigObjectKey[]).filter((k) =>
    OBJECT_VISIBLE_TYPES[k].includes(props.device!.deviceType),
  );
});

const visiblePolicyKeys = computed<ConfigPolicyKey[]>(() => {
  if (!props.device) return [];
  return (Object.keys(POLICY_META) as ConfigPolicyKey[]).filter((k) =>
    POLICY_VISIBLE_TYPES[k].includes(props.device!.deviceType),
  );
});

function goObject(key: ConfigObjectKey) {
  if (props.device) emit('navigate-object', { deviceId: props.device.deviceId, tab: OBJECT_META[key].tab });
}

function goPolicy(key: ConfigPolicyKey) {
  if (!props.device) return;
  if (key === 'securityPolicy') emit('navigate-security-policy', props.device.deviceId);
  else emit('navigate-policy', { deviceId: props.device.deviceId, tab: POLICY_META[key].tab });
}

function goBackup() {
  if (props.device) emit('navigate-backup', props.device.deviceId);
}
</script>

<template>
  <ElDialog
    :model-value="visible"
    title="设备配置明细"
    width="760px"
    class="pco-detail-dialog"
    @close="emit('close')"
  >
    <div v-if="device" class="pco-detail">
      <!-- 顶部设备基础信息 -->
      <div class="pco-detail__head">
        <ElIcon class="pco-detail__icon" :size="28">
          <component :is="DEVICE_TYPE_ICON[device.deviceType] ?? Monitor" />
        </ElIcon>
        <div class="pco-detail__title-group">
          <div class="pco-detail__name-row">
            <span class="pco-detail__name">{{ device.deviceName }}</span>
            <ElTag size="small" effect="light" type="info">{{ device.deviceIp }}</ElTag>
            <ElTag size="small" effect="light" :type="DEVICE_TYPE_TAG[device.deviceType] ?? 'info'">
              {{ DEVICE_TYPE_LABEL[device.deviceType] }}
            </ElTag>
          </div>
          <div class="pco-detail__meta">
            <span>设备组：{{ device.groupName }}</span>
            <span>品牌：{{ device.brand }}</span>
            <span>型号：{{ device.model }}</span>
          </div>
          <div class="pco-detail__meta">
            <span>最近采集时间：{{ device.lastCollectTime }}</span>
            <span>最近解析时间：{{ device.lastParseTime }}</span>
          </div>
        </div>
      </div>

      <!-- 最后解析结果 -->
      <div v-if="summary" class="pco-detail__parse">
        <template v-if="summary.parseSuccess">
          <div class="pco-detail__parse-title">
            <ElIcon :size="14"><Clock /></ElIcon>
            <span>最后解析结果</span>
            <ElTag size="small" effect="light" type="info">{{ summary.configSize }}</ElTag>
            <ElTag size="small" effect="light" type="info">{{ summary.configLines }}</ElTag>
          </div>
          <div class="pco-detail__parse-items">
            <ElTag v-for="item in summary.parseItems" :key="item.key" size="small" effect="plain" class="pco-detail__parse-chip">
              {{ item.key }} {{ item.value }}
            </ElTag>
          </div>
        </template>
        <div v-else class="pco-detail__parse-fail">解析失败：{{ summary.failReason }}</div>
      </div>

      <!-- 对象/策略下钻 -->
      <div v-if="device.deviceType !== 'other'" class="pco-detail__sections">
        <div class="pco-detail__section">
          <div class="pco-detail__section-title">对象</div>
          <div class="pco-detail__chips">
            <button v-for="key in visibleObjectKeys" :key="key" type="button" class="pco-detail__chip" @click="goObject(key)">
              {{ OBJECT_META[key].label }} {{ device.objects[key] }}
            </button>
          </div>
        </div>
        <div class="pco-detail__section">
          <div class="pco-detail__section-title">策略</div>
          <div class="pco-detail__chips">
            <button v-for="key in visiblePolicyKeys" :key="key" type="button" class="pco-detail__chip" @click="goPolicy(key)">
              {{ POLICY_META[key].label }} {{ device.policies[key] }}
            </button>
          </div>
        </div>
        <div class="pco-detail__section">
          <div class="pco-detail__section-title">备份</div>
          <div class="pco-detail__chips">
            <button v-if="device.backupEnabled" type="button" class="pco-detail__chip" @click="goBackup">
              备份总数 {{ device.backupCount }} 份
            </button>
            <span v-else class="pco-detail__text">未启用</span>
          </div>
        </div>
      </div>
    </div>
  </ElDialog>
</template>

<style scoped>
.pco-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pco-detail__head {
  display: flex;
  gap: 12px;
}
.pco-detail__icon {
  color: var(--el-color-primary);
  flex-shrink: 0;
}
.pco-detail__name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pco-detail__name {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.pco-detail__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 4px;
}
.pco-detail__parse-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}
.pco-detail__parse-items {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pco-detail__parse-fail {
  color: var(--el-color-danger);
  font-size: 13px;
}
.pco-detail__section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 6px;
}
.pco-detail__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pco-detail__chip {
  padding: 4px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 14px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  cursor: pointer;
}
.pco-detail__chip:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.pco-detail__text {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.pco-detail__section {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 10px;
}
</style>
