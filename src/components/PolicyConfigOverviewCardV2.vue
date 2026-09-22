<script setup lang="ts">
/**
 * 策略分析-配置概览 — 设备卡片（备选样式 V2）
 * 与 V1 差异仅在于「对象」展示：大块对象数 + 双圈饼图（外圈空/引用/未引用，内圈过期/未过期）+ 右侧图例 + hover 明细
 * 其余（头区/安全策略/横排/采集解析时间）与 V1 完全一致。
 */
import { computed, ref } from 'vue';
import { ElDropdown, ElDropdownItem, ElDropdownMenu, ElIcon, ElTag, ElTooltip } from 'element-plus';
import { Connection, Download, Monitor, MoreFilled, Sort, Switch, View, WarningFilled } from '@element-plus/icons-vue';
import type { ComplianceResult } from '@/types/device-overview';
import type { DeviceConfigOverview, ObjectStatusDistribution } from '@/types/config-overview';
import { getRelativeTimeInfo } from '@/api/mock/config-overview';
import ConfigCompareDialog from './ConfigCompareDialog.vue';
import ConfigPreviewDialog from './ConfigPreviewDialog.vue';
import { downloadTextFile } from '@/utils/download';

const props = defineProps<{ device: DeviceConfigOverview }>();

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

const COMPLIANCE_META: Record<ComplianceResult, { label: string; type: 'success' | 'danger' | 'info' | 'warning' }> = {
  compliant: { label: '合规', type: 'success' },
  violation: { label: '违规', type: 'danger' },
  unanalyzed: { label: '未分析', type: 'info' },
  abnormal: { label: '异常', type: 'warning' },
};

const DONUT_GREEN = 'var(--el-color-success)';
const DONUT_RED = 'var(--el-color-danger)';
const DONUT_ORANGE = 'var(--el-color-warning)';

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

const complianceTag = computed(() => {
  if (props.device.deviceType !== 'firewall') return null;
  if (props.device.complianceEnabled === false) {
    return { label: '停用合规分析', type: 'info' as const };
  }
  if (!props.device.complianceStatus) return null;
  return COMPLIANCE_META[props.device.complianceStatus];
});

const securityPolicySegments = computed(() => {
  const sp = props.device.securityPolicyStatus;
  if (!sp || !sp.total) return [];
  const optimizePct = (sp.optimize / sp.total) * 100;
  const noHitPct = (sp.noHit / sp.total) * 100;
  const normalCount = Math.max(0, sp.total - sp.optimize - sp.noHit);
  const normalPct = Math.max(0, 100 - optimizePct - noHitPct);
  return [
    { color: DONUT_GREEN, width: normalPct, label: '正常', value: normalCount },
    { color: DONUT_RED, width: optimizePct, label: '待优化', value: sp.optimize },
    { color: DONUT_ORANGE, width: noHitPct, label: '周期未命中', value: sp.noHit },
  ];
});

const securityPolicyTotal = computed(() => props.device.securityPolicyStatus?.total ?? 0);

const configRowItems = computed(() => {
  const d = props.device;
  const t = d.deviceType;
  const items: Array<{ label: string; value: number; tab: string }> = [];
  if (t === 'firewall') items.push({ label: '区域', value: d.objects.zone, tab: 'zone' });
  if (t !== 'other') {
    items.push({ label: '接口', value: d.objects.interface, tab: 'interface' });
    items.push({ label: '路由', value: d.objects.route, tab: 'interface-route' });
    items.push({ label: 'NAT', value: d.objects.nat, tab: 'nat' });
  }
  if (t === 'firewall' || t === 'router-switch') items.push({ label: 'ACL', value: d.policies.acl, tab: 'acl' });
  if (t === 'load-balancer') {
    items.push({ label: 'Pool', value: d.policies.pool, tab: 'pool' });
    items.push({ label: 'VS', value: d.policies.vs, tab: 'vs' });
  }
  return items;
});

/* ==================== 对象：大块对象数 + 双圈饼图 ==================== */

/** 对象清单（地址/服务/时间/应用，按设备类型显隐） */
const objectTypes = computed(() => {
  const os = props.device.objectStatus;
  const abnormalOf = (s: ObjectStatusDistribution) =>
    s.empty + s.unreferenced + (s.expired !== undefined ? (s.expired ?? 0) : 0);
  const list: Array<{ label: string; tab: string; s: ObjectStatusDistribution; abnormal: number }> = [
    { label: '地址对象', tab: 'address-object', s: os.addressObject, abnormal: abnormalOf(os.addressObject) },
    { label: '服务对象', tab: 'service-object', s: os.serviceObject, abnormal: abnormalOf(os.serviceObject) },
  ];
  if (os.timeObject) {
    list.push({ label: '时间对象', tab: 'time-object', s: os.timeObject, abnormal: abnormalOf(os.timeObject) });
  }
  if (os.appObject) {
    list.push({ label: '应用对象', tab: 'app-object', s: os.appObject, abnormal: abnormalOf(os.appObject) });
  }
  return list;
});

interface Slice {
  key: string;
  label: string;
  color: string;
  value: number;
  path: string;
  detail: Array<{ label: string; value: number }>;
}

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, rOuter: number, rInner: number, start: number, end: number): string {
  if (end - start >= 359.9) {
    // 单扇区占满 100%：起点终点重合无法用单段 arc 绘制，拆成两个半圆拼成完整环
    const pt = polarToXY(cx, cy, rOuter, 0);
    const pb = polarToXY(cx, cy, rOuter, 180);
    const it = polarToXY(cx, cy, rInner, 0);
    const ib = polarToXY(cx, cy, rInner, 180);
    return [
      `M ${pt.x} ${pt.y}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${pb.x} ${pb.y}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${pt.x} ${pt.y}`,
      'Z',
      `M ${it.x} ${it.y}`,
      `A ${rInner} ${rInner} 0 1 0 ${ib.x} ${ib.y}`,
      `A ${rInner} ${rInner} 0 1 0 ${it.x} ${it.y}`,
      'Z',
    ].join(' ');
  }
  const p1 = polarToXY(cx, cy, rOuter, start);
  const p2 = polarToXY(cx, cy, rOuter, end);
  const p3 = polarToXY(cx, cy, rInner, end);
  const p4 = polarToXY(cx, cy, rInner, start);
  const largeArc = end - start > 180 ? 1 : 0;
  return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x} ${p4.y} Z`;
}

type StatusField = 'empty' | 'referenced' | 'unreferenced' | 'expired' | 'unexpired';

function buildSlices(
  defs: Array<{ key: string; label: string; color: string; field: StatusField }>,
  types: Array<{ label: string; s: ObjectStatusDistribution }>,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
): Slice[] {
  const total = defs.reduce((acc, d) => acc + types.reduce((s, t) => s + (t.s[d.field] ?? 0), 0), 0);
  if (!total) return [];
  const slices: Slice[] = [];
  let acc = 0;
  for (const def of defs) {
    const value = types.reduce((s, t) => s + (t.s[def.field] ?? 0), 0);
    if (value <= 0) continue;
    const start = (acc / total) * 360;
    const end = ((acc + value) / total) * 360;
    acc += value;
    slices.push({
      key: def.key,
      label: def.label,
      color: def.color,
      value,
      path: slicePath(cx, cy, rOuter, rInner, start, end),
      detail: types.map((t) => ({ label: t.label, value: t.s[def.field] ?? 0 })),
    });
  }
  return slices;
}

const chart = computed(() => {
  const types = objectTypes.value;
  const outerSegs = buildSlices(
    [
      { key: 'empty', label: '空对象', color: DONUT_RED, field: 'empty' },
      { key: 'referenced', label: '已引用', color: DONUT_GREEN, field: 'referenced' },
      { key: 'unreferenced', label: '未引用', color: DONUT_ORANGE, field: 'unreferenced' },
    ],
    types,
    50,
    50,
    48,
    38,
  );
  const innerSegs = buildSlices(
    [
      { key: 'expired', label: '已过期', color: DONUT_RED, field: 'expired' },
      { key: 'unexpired', label: '未过期', color: DONUT_GREEN, field: 'unexpired' },
    ],
    types,
    50,
    50,
    30,
    20,
  );
  return { outerSegs, innerSegs };
});

const hoveredSlice = ref<Slice | null>(null);

function goObjectTab(tab: string) {
  emit('navigate-object', { deviceId: props.device.deviceId, tab });
}

function goSecurityPolicy() {
  emit('navigate-security-policy', props.device.deviceId);
}

function goBackup() {
  if (props.device.backupEnabled) emit('navigate-backup', props.device.deviceId);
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
        <ElTag v-if="complianceTag" size="small" :type="complianceTag.type" effect="light">
          {{ complianceTag.label }}
        </ElTag>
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
      <!-- 安全策略堆叠条（仅防火墙） -->
      <button
        v-if="securityPolicySegments.length"
        type="button"
        class="pco-policy-bar"
        @click.stop="goSecurityPolicy"
      >
        <div class="pco-policy-bar__head">
          <span class="pco-policy-bar__title">安全策略</span>
          <span class="pco-policy-bar__total">{{ securityPolicyTotal }}</span>
          <span class="pco-policy-bar__legend">
            <span v-for="seg in securityPolicySegments" :key="seg.label">
              <i class="pco-dot" :style="{ background: seg.color }"></i>{{ seg.label }}{{ seg.value }}
            </span>
          </span>
        </div>
        <div class="pco-policy-bar__track">
          <span
            v-for="seg in securityPolicySegments"
            :key="seg.label"
            class="pco-policy-bar__seg"
            :style="{ width: seg.width + '%', background: seg.color }"
          />
        </div>
      </button>

      <!-- 对象（左侧总数 + 右侧双圈饼图，一个背景块） -->
      <div class="pco-objects-v2">
        <div class="pco-objects-v2__counts">
          <button
            v-for="t in objectTypes"
            :key="t.tab"
            type="button"
            class="pco-objects-v2__count"
            @click.stop="goObjectTab(t.tab)"
          >
            <span class="pco-objects-v2__count-label">{{ t.label }}</span>
            <span class="pco-objects-v2__count-value"
              ><template v-if="t.abnormal > 0"
                ><span class="pco-objects-v2__abnormal-num">{{ t.abnormal }}</span
                >/<b>{{ t.s.total }}</b></template
              ><b v-else>{{ t.s.total }}</b></span
            >
          </button>
        </div>

        <div class="pco-objects-v2__chart">
          <svg viewBox="0 0 100 100" class="pco-dual-donut">
            <g>
              <path
                v-for="seg in chart.outerSegs"
                :key="seg.key"
                :d="seg.path"
                :fill="seg.color"
                class="pco-dual-donut__slice"
                @mouseenter="hoveredSlice = seg"
                @mouseleave="hoveredSlice = null"
              />
            </g>
            <g v-if="chart.innerSegs.length">
              <path
                v-for="seg in chart.innerSegs"
                :key="seg.key"
                :d="seg.path"
                :fill="seg.color"
                class="pco-dual-donut__slice"
                @mouseenter="hoveredSlice = seg"
                @mouseleave="hoveredSlice = null"
              />
            </g>
          </svg>

          <div class="pco-dual-donut__legend">
            <div v-if="chart.outerSegs.length" class="pco-dual-donut__legend-group">
              <div class="pco-dual-donut__legend-title">外圈</div>
              <div v-for="seg in chart.outerSegs" :key="seg.key" class="pco-dual-donut__legend-item">
                <i class="pco-dot" :style="{ background: seg.color }"></i>{{ seg.label }}{{ seg.value }}
              </div>
            </div>
            <div v-if="chart.innerSegs.length" class="pco-dual-donut__legend-group">
              <div class="pco-dual-donut__legend-title">内圈</div>
              <div v-for="seg in chart.innerSegs" :key="seg.key" class="pco-dual-donut__legend-item">
                <i class="pco-dot" :style="{ background: seg.color }"></i>{{ seg.label }}{{ seg.value }}
              </div>
            </div>
          </div>

          <!-- hover 明细 -->
          <div v-if="hoveredSlice" class="pco-dual-donut__tooltip">
            <div class="pco-dual-donut__tooltip-title">{{ hoveredSlice.label }}</div>
            <div v-for="d in hoveredSlice.detail" :key="d.label" class="pco-dual-donut__tooltip-row">
              ·{{ d.label }}{{ d.value }}
            </div>
          </div>
        </div>
      </div>

      <!-- 中下部横排 -->
      <div class="pco-config-row">
        <button
          v-for="item in configRowItems"
          :key="item.tab"
          type="button"
          class="pco-config-row__item"
          @click.stop="goObjectTab(item.tab)"
        >
          {{ item.label }}<b>{{ item.value }}</b>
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

/* ── 安全策略堆叠条 ── */
.pco-policy-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  color: inherit;
  text-align: left;
}
.pco-policy-bar:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}
.pco-policy-bar__head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.pco-policy-bar__title {
  font-size: 12px;
  color: var(--el-text-color-primary);
  font-weight: 500;
}
.pco-policy-bar__total {
  font-size: 12px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}
.pco-policy-bar__track {
  display: flex;
  height: 5px;
  border-radius: 3px;
  overflow: hidden;
  background: var(--el-fill-color);
}
.pco-policy-bar__seg {
  display: block;
  height: 100%;
}
.pco-policy-bar__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

/* ── 对象：左侧总数 + 右侧双圈饼图 ── */
.pco-objects-v2 {
  display: flex;
  align-items: center;
  gap: 14px;
  position: relative;
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.pco-objects-v2__counts {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px 0;
  flex: 1;
  min-width: 0;
}
.pco-objects-v2__count {
  padding: 4px 6px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.pco-objects-v2__count-label {
  color: var(--el-text-color-regular);
}
.pco-objects-v2__count-value {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.pco-objects-v2__count:hover {
  color: var(--el-color-primary);
}
.pco-objects-v2__count b {
  color: var(--el-text-color-primary);
}
.pco-objects-v2__abnormal-num {
  color: var(--el-color-danger);
  font-weight: 700;
}

.pco-objects-v2__chart {
  display: flex;
  align-items: center;
  gap: 14px;
  position: relative;
  flex-shrink: 0;
}
.pco-dual-donut {
  width: 110px;
  height: 110px;
  flex-shrink: 0;
}
.pco-dual-donut__slice {
  cursor: pointer;
  opacity: 0.9;
  transition: opacity 0.15s;
}
.pco-dual-donut__slice:hover {
  opacity: 1;
}
.pco-dual-donut__legend {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pco-dual-donut__legend-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.pco-dual-donut__legend-title {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.pco-dual-donut__legend-item {
  font-size: 11px;
  color: var(--el-text-color-regular);
}
.pco-dual-donut__tooltip {
  position: absolute;
  left: 132px;
  top: 8px;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  box-shadow: var(--el-box-shadow-light);
  padding: 8px 10px;
  font-size: 11px;
  z-index: 10;
  white-space: nowrap;
  min-width: 140px;
}
.pco-dual-donut__tooltip-title {
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 4px;
}
.pco-dual-donut__tooltip-row {
  color: var(--el-text-color-secondary);
  line-height: 1.6;
  white-space: nowrap;
}

/* ── 中下部横排 ── */
.pco-config-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  overflow: hidden;
}
.pco-config-row__item {
  flex: 1;
  min-width: 60px;
  padding: 8px 10px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}
.pco-config-row__item + .pco-config-row__item {
  border-left: 1px solid var(--el-border-color-lighter);
}
.pco-config-row__item:hover {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.pco-config-row__item b {
  color: var(--el-text-color-primary);
  margin-left: 4px;
}

/* ── 下部时间行 ── */
.pco-card__meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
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

.pco-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-right: 3px;
  vertical-align: middle;
}
</style>
