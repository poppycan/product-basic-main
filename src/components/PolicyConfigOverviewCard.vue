<script setup lang="ts">
/**
 * 策略分析-配置概览 — 设备卡片
 * 头区（主备/状态/备份/合规标签） / meta / 对象环形图 / 安全策略堆叠条 / 配置横排 / 采集解析时间
 */
import { computed, ref, watch } from 'vue';
import { ElDropdown, ElDropdownItem, ElDropdownMenu, ElIcon, ElTag, ElTooltip } from 'element-plus';
import { Connection, Download, Monitor, MoreFilled, Sort, Switch, View, WarningFilled } from '@element-plus/icons-vue';
import type { DeviceConfigOverview } from '@/types/config-overview';
import { CONFIG_TAB_META, CONFIG_TAB_ORDER, getRelativeTimeInfo } from '@/api/mock/config-overview';
import ConfigCompareDialog from './ConfigCompareDialog.vue';
import ConfigPreviewDialog from './ConfigPreviewDialog.vue';
import { downloadTextFile } from '@/utils/download';

const props = defineProps<{
  device: DeviceConfigOverview;
  /** 统计全展示：true 时每张卡片展示全部统计块，忽略「更多/收起」折叠 */
  showAllStats?: boolean;
}>();

const emit = defineEmits<{
  'navigate-object': [payload: { deviceId: string; tab: string }];
  'navigate-security-policy': [deviceId: string];
  'navigate-policy': [payload: { deviceId: string; tab: string }];
  'navigate-backup': [deviceId: string];
  'navigate-config': [deviceId: string];
  edit: [device: DeviceConfigOverview];
  detail: [device: DeviceConfigOverview];
  update: [device: DeviceConfigOverview];
  delete: [device: DeviceConfigOverview];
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

const typeIcon = computed(() => DEVICE_TYPE_ICON[props.device.deviceType] ?? Monitor);
const typeLabel = computed(() => DEVICE_TYPE_LABEL[props.device.deviceType] ?? '其它');
const isParseFailed = computed(() => props.device.deviceType === 'other');
const collectTimeInfo = computed(() => getRelativeTimeInfo(props.device.lastCollectTime));
const parseTimeInfo = computed(() => getRelativeTimeInfo(props.device.lastParseTime));

/** 文件大小/行数信息（去空格：22.85 KB → 22.85KB） */
const fileInfo = computed(() => {
  const size = props.device.configSize?.replace(/\s+/g, '') ?? '';
  const lines = props.device.configLines?.replace(/\s+/g, '') ?? '';
  return size && lines ? `文件${size}｜${lines}` : '';
});

/* ── 统计横排：重要参数在前，5 列最多 3 行，超出折叠 ── */

interface StatItem {
  key: string;
  label: string;
  value: number;
  nav: 'object' | 'security';
  tab: string;
}

const ROW1_COUNT = 5;
/** 收起（默认）时第 1 行之后再展示 9 个：第 2 行 5 个 + 第 3 行 4 个，第 3 行末位留给「更多」 */
const COLLAPSED_REST_COUNT = 9;

/** 各设备类型统计项（顺序即展示顺序：重要参数在前） */
const statItems = computed<StatItem[]>(() => {
  const order = CONFIG_TAB_ORDER[props.device.deviceType] ?? [];
  const counts = props.device.tabCounts;
  const items: StatItem[] = [];
  for (const key of order) {
    const meta = CONFIG_TAB_META[key];
    if (!meta) continue;
    items.push({ key, label: meta.label, value: counts[key] ?? 0, nav: meta.nav, tab: key });
  }
  return items;
});

const row1Items = computed(() => statItems.value.slice(0, ROW1_COUNT));
/** 第 2 行起候选（第 6 个起） */
const restItems = computed(() => statItems.value.slice(ROW1_COUNT));
/** 收起（默认）展示 3 行后仍有余量时折叠：超过第 3 行末位（前 9 个）进「更多」 */
const hasMore = computed(() => restItems.value.length > COLLAPSED_REST_COUNT);
const hiddenItems = computed(() => (hasMore.value ? restItems.value.slice(COLLAPSED_REST_COUNT) : []));
const showAll = ref(false);
const displayItems = computed(() => {
  if (props.showAllStats || showAll.value || !hasMore.value) return [...row1Items.value, ...restItems.value];
  return [...row1Items.value, ...restItems.value.slice(0, COLLAPSED_REST_COUNT)];
});

// 切换全展示开关时重置单卡「更多/收起」状态，避免关闭后仍残留展开
watch(
  () => props.showAllStats,
  () => {
    showAll.value = false;
  },
);

function handleStatClick(item: StatItem) {
  if (item.nav === 'security') {
    emit('navigate-security-policy', props.device.deviceId);
  } else {
    emit('navigate-object', { deviceId: props.device.deviceId, tab: item.tab });
  }
}

const previewVisible = ref(false);
const compareVisible = ref(false);

function handleDownloadConfig() {
  downloadTextFile(`${props.device.deviceName}-config.txt`, props.device.rawConfig);
}

function handlePreview() {
  previewVisible.value = true;
}

function handleCompare() {
  compareVisible.value = true;
}

function goBackup() {
  if (props.device.backupEnabled) emit('navigate-backup', props.device.deviceId);
}

function handleMore(command: string | number | object) {
  if (command === 'edit') emit('edit', props.device);
  else if (command === 'detail') emit('detail', props.device);
  else if (command === 'update') emit('update', props.device);
  else if (command === 'delete') emit('delete', props.device);
}
</script>

<template>
  <div class="pco-card" @click="emit('navigate-config', device.deviceId)">
    <!-- 头区 -->
    <div class="pco-card__header">
      <div class="pco-card__title-row">
        <ElIcon class="pco-card__type-icon" :size="18"><component :is="typeIcon" /></ElIcon>
        <span class="pco-card__name">{{ device.deviceName }}</span>
        <ElTag
          size="small"
          :type="device.deviceRole === 'master' ? 'primary' : 'info'"
          effect="light"
          :class="{ 'pco-tag--standby': device.deviceRole !== 'master' }"
        >
          {{ device.deviceRole === 'master' ? '主' : '备' }}
        </ElTag>
        <ElTag
          v-if="device.backupEnabled"
          size="small"
          type="primary"
          effect="light"
          class="pco-tag--click"
          @click.stop="goBackup"
        >
          {{ device.backupCount }}份配置文件
        </ElTag>
        <ElTag v-else size="small" type="info" effect="light">停用备份</ElTag>
        <span class="pco-card__actions">
          <ElTooltip content="下载配置" placement="top">
            <span class="pco-card__icon-btn" @click.stop="handleDownloadConfig">
              <ElIcon :size="16"><Download /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="配置对比" placement="top">
            <span class="pco-card__icon-btn" @click.stop="handleCompare">
              <ElIcon :size="16"><Switch /></ElIcon>
            </span>
          </ElTooltip>
          <ElTooltip content="配置预览" placement="top">
            <span class="pco-card__icon-btn" @click.stop="handlePreview">
              <ElIcon :size="16"><View /></ElIcon>
            </span>
          </ElTooltip>
          <ElDropdown trigger="click" @command="handleMore">
            <span class="pco-card__more-btn" @click.stop>
              <ElIcon :size="16"><MoreFilled /></ElIcon>
            </span>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem command="edit">编辑</ElDropdownItem>
                <ElDropdownItem command="detail">明细</ElDropdownItem>
                <ElDropdownItem command="update">更新</ElDropdownItem>
                <ElDropdownItem command="delete" divided>删除</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </span>
      </div>
      <div class="pco-card__meta">
        {{ device.deviceIp }} · {{ typeLabel }} · {{ device.groupName }}
      </div>
    </div>

    <!-- 其它类型：解析失败态 -->
    <div v-if="isParseFailed" class="pco-card__fail">
      {{ device.parseFailReason || '配置解析失败：无法识别的设备类型，或配置文件格式不兼容，请检查解析配置。' }}
    </div>

    <template v-else>
      <!-- 统计横排（重要参数在前，5 列最多 3 行，超出折叠到「更多」） -->
      <div v-if="statItems.length" class="pco-stat-grid">
        <button
          v-for="item in displayItems"
          :key="item.key"
          type="button"
          class="pco-stat-chip"
          @click.stop="handleStatClick(item)"
        >
          <span class="pco-stat-chip__label">{{ item.label }}</span>
          <b class="pco-stat-chip__value">{{ item.value }}</b>
        </button>
        <button
          v-if="hasMore && !showAllStats"
          type="button"
          class="pco-stat-chip pco-stat-chip--more"
          @click.stop="showAll = !showAll"
        >
          {{ showAll ? '收起' : `更多 ${hiddenItems.length}` }}
        </button>
      </div>

    </template>

    <!-- 底部：采集/解析时间 + 文件信息（右对齐） -->
    <div class="pco-card__meta-row">
      <span class="pco-meta-group">
        <ElTooltip v-if="device.collectFailReason" :content="device.collectFailReason" placement="top">
          <span class="pco-meta-item pco-meta-item--warn">
            <ElIcon :size="12"><WarningFilled /></ElIcon>—采集
          </span>
        </ElTooltip>
        <span v-else class="pco-meta-item"><span :class="{ 'pco-meta-item__hot': collectTimeInfo.over7Days }">{{ collectTimeInfo.text }}</span>采集</span>

        <span class="pco-meta-sep">｜</span>

        <ElTooltip v-if="device.parseFailReason" :content="device.parseFailReason" placement="top">
          <span class="pco-meta-item pco-meta-item--warn">
            <ElIcon :size="12"><WarningFilled /></ElIcon>—解析
          </span>
        </ElTooltip>
        <span v-else class="pco-meta-item"><span :class="{ 'pco-meta-item__hot': parseTimeInfo.over7Days }">{{ parseTimeInfo.text }}</span>解析</span>
      </span>

      <span v-if="fileInfo" class="pco-meta-item pco-card__file">{{ fileInfo }}</span>
    </div>
  </div>

  <ConfigPreviewDialog
    :visible="previewVisible"
    :device-name="device.deviceName"
    :device-ip="device.deviceIp"
    :collect-time="device.lastCollectTime"
    :raw-config="device.rawConfig"
    @update:visible="previewVisible = $event"
  />
  <ConfigCompareDialog v-model:visible="compareVisible" :device="device" />
</template>

<style scoped>
.pco-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  padding: 14px 16px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: box-shadow 0.2s;
}
.pco-card:hover {
  box-shadow: var(--el-box-shadow-light);
}

.pco-card__title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  overflow: hidden;
}
.pco-card__title-row .el-tag {
  flex-shrink: 0;
}
.pco-card__actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.pco-card__more-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
}
.pco-card__more-btn:hover {
  color: var(--el-color-primary);
}
.pco-card__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
}
.pco-card__icon-btn:hover {
  color: var(--el-color-primary);
}
.pco-card__title-row .el-tag {
  --el-tag-font-size: 12px;
}
.pco-tag--standby {
  --el-tag-bg-color: var(--dov-status-info-bg);
  --el-tag-border-color: var(--dov-status-info-bg);
  --el-tag-text-color: var(--dov-status-info-text);
}
.pco-card__type-icon {
  color: var(--el-color-primary);
  flex-shrink: 0;
}
.pco-card__name {
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.pco-tag--click {
  cursor: pointer;
}
.pco-card__meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 2px;
}

/* ── 统计横排 ── */
.pco-stat-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.pco-stat-chip {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 4px;
  padding: 6px 8px;
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
.pco-stat-chip:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}
.pco-stat-chip__label {
  color: var(--el-text-color-secondary);
}
.pco-stat-chip__value {
  color: var(--el-text-color-primary);
  font-weight: 700;
}
.pco-stat-chip--more {
  color: var(--el-color-primary);
}

/* ── 深色主题：统计块底色改用中性灰，避免蓝色观感 ── */
html[data-theme='dark'] .pco-stat-chip {
  background: var(--el-fill-color-extra-light);
}
html[data-theme='dark'] .pco-stat-chip:hover {
  background: #2b3449;
  border-color: var(--el-color-primary-light-5);
}

/* ── 下部时间行 ── */
.pco-card__meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.pco-meta-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.pco-meta-sep {
  color: var(--el-border-color);
}
.pco-card__file {
  flex-shrink: 0;
}
.pco-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.pco-meta-item--warn {
  color: var(--el-color-danger);
}
.pco-meta-item__hot {
  color: #ff8b37;
}

.pco-card__fail {
  padding: 12px;
  border-radius: 6px;
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
  font-size: 13px;
}
</style>
