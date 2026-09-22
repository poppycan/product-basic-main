<script setup lang="ts">
/**
 * 调整目标设备 — 右侧设备分析详情面板
 *
 * 展示选中设备的开通分析信息：
 * - 设备基本信息 + 开通标签
 * - NAT 匹配信息
 * - 相关策略列表
 * - 去向/回向路由分析
 * - 分析结论
 */
import { computed } from 'vue'
import { ElTag, ElTooltip, ElIcon } from 'element-plus'
import { WarningFilled, CircleCheckFilled, CircleCloseFilled, InfoFilled } from '@element-plus/icons-vue'
import type { DeviceAnalysisDetail, MatchedPolicy } from '@/types/policy-change-adjust-target-device'

const props = defineProps<{
  detail: DeviceAnalysisDetail | null
}>()

const hasDetail = computed(() => props.detail !== null)

const needOpenTagType = computed(() =>
  props.detail?.needOpen ? 'danger' : 'success',
)

const needOpenText = computed(() =>
  props.detail?.needOpen ? '需要开通' : '无需开通',
)

function routeStatusIcon(matched: boolean) {
  return matched ? CircleCheckFilled : CircleCloseFilled
}

function routeStatusColor(matched: boolean) {
  return matched ? 'var(--el-color-success)' : 'var(--el-color-danger)'
}

function policyMatchTagType(matchType: MatchedPolicy['matchType']): 'danger' | 'success' | 'warning' | 'info' {
  if (matchType === 'deny' || matchType === 'no_match') return 'danger'
  if (matchType === 'allow_contain' || matchType === 'same_zone_no_need') return 'success'
  return 'info'
}

function policyMatchLabel(matchType: MatchedPolicy['matchType']): string {
  if (matchType === 'allow_contain' || matchType === 'same_zone_no_need') return '通（匹配到相关允许策略）'
  if (matchType === 'deny') return '不通（匹配到阻拦策略）'
  if (matchType === 'no_match') return '不通（未匹配到策略）'
  return matchType
}
</script>

<template>
  <div class="detail-panel">
    <!-- 空态 -->
    <div v-if="!hasDetail" class="detail-panel__empty">
      <ElIcon :size="28" color="var(--el-text-color-placeholder)">
        <InfoFilled />
      </ElIcon>
      <span>请选择左侧设备卡片查看分析详情</span>
    </div>

    <!-- 详情内容 -->
    <template v-else>
      <!-- 设备基本信息 -->
      <div class="detail-panel__section">
        <div class="detail-panel__device-header">
          <div class="detail-panel__device-name">
            <span>{{ detail!.deviceName }}</span>
            <span class="detail-panel__device-ip">（{{ detail!.deviceIp }}）</span>
          </div>
          <ElTag :type="needOpenTagType" size="small" effect="light">
            {{ needOpenText }}
          </ElTag>
        </div>
      </div>

      <!-- 开通策略摘要 -->
      <div class="detail-panel__section">
        <div class="detail-panel__section-title">开通策略</div>
        <div class="detail-panel__policy-summary">
          {{ detail!.policySummary }}
        </div>
      </div>

      <!-- NAT 策略信息 -->
      <div v-if="detail!.natInfo" class="detail-panel__section">
        <div class="detail-panel__section-title">NAT 策略信息</div>
        <div class="detail-panel__policy-summary">
          <ElTag size="small" type="warning" class="detail-panel__nat-tag">{{ detail!.natInfo.natType }}</ElTag>
          {{ detail!.natInfo.beforeNatIp }}转{{ detail!.natInfo.afterNatIp }}
          （trust,any→untrust,{{ detail!.natInfo.afterNatIp }}:TCP_80）
        </div>
      </div>

      <!-- 相关策略（仅一条：拒绝→需开通 / 允许包含→无需开通） -->
      <div class="detail-panel__section">
        <div class="detail-panel__section-title">
          相关策略
          <span class="detail-panel__count">（{{ detail!.matchedPolicies.length }} 条）</span>
        </div>

        <div
          v-if="detail!.matchedPolicies.length === 0"
          class="detail-panel__hint"
        >
          未找到相关策略
        </div>

        <div
          v-for="p in detail!.matchedPolicies"
          :key="p.id"
          class="detail-panel__policy-item"
        >
          <div class="detail-panel__policy-head">
            <span class="detail-panel__policy-name">{{ p.name }}</span>
            <ElTag size="small" :type="policyMatchTagType(p.matchType)">
              {{ policyMatchLabel(p.matchType) }}
            </ElTag>
          </div>
          <div class="detail-panel__policy-meta">
            <span>优先级: {{ p.priority }}</span>
            <span>动作: <span :class="p.action === 'allow' ? 'detail-panel__action-allow' : 'detail-panel__action-deny'">{{ p.action === 'allow' ? '允许' : '拒绝' }}</span></span>
          </div>
          <div class="detail-panel__policy-ips">
            <span>源: {{ p.srcZone }} / {{ p.srcIp || 'any' }}</span>
            <span>目的: {{ p.dstZone }} / {{ p.dstIp || 'any' }}</span>
            <span>服务: {{ p.service || 'any' }}</span>
          </div>
          <ElTooltip :content="p.matchDetail" placement="top">
            <div class="detail-panel__policy-match-detail">
              {{ p.matchDetail }}
            </div>
          </ElTooltip>
        </div>
      </div>

      <!-- 路由分析 -->
      <div class="detail-panel__section">
        <div class="detail-panel__section-title">路由分析</div>

        <!-- 去向路由 -->
        <div v-if="detail!.forwardRoute" class="detail-panel__route-item">
          <div class="detail-panel__route-head">
            <ElIcon :size="14" :color="routeStatusColor(detail!.forwardRoute.matched)">
              <component :is="routeStatusIcon(detail!.forwardRoute.matched)" />
            </ElIcon>
            <span class="detail-panel__route-label">去向路由</span>
            <ElTag
              size="small"
              :type="detail!.forwardRoute.matched ? 'success' : 'danger'"
            >
              {{ detail!.forwardRoute.matched ? '通' : '不通' }}
            </ElTag>
          </div>
          <template v-if="detail!.forwardRoute.matched">
            <div class="detail-panel__route-detail">
              接口: {{ detail!.forwardRoute.interfaceName }}，
              目标网段: {{ detail!.forwardRoute.targetSegment }}，
              下一跳: {{ detail!.forwardRoute.nextHop }}
            </div>
          </template>
        </div>

        <!-- 回向路由 -->
        <div v-if="detail!.returnRoute" class="detail-panel__route-item">
          <div class="detail-panel__route-head">
            <ElIcon :size="14" :color="routeStatusColor(detail!.returnRoute.matched)">
              <component :is="routeStatusIcon(detail!.returnRoute.matched)" />
            </ElIcon>
            <span class="detail-panel__route-label">回向路由</span>
            <ElTag
              size="small"
              :type="detail!.returnRoute.matched ? 'success' : 'danger'"
            >
              {{ detail!.returnRoute.matched ? '通' : '不通' }}
            </ElTag>
          </div>
          <template v-if="detail!.returnRoute.matched">
            <div class="detail-panel__route-detail">
              接口: {{ detail!.returnRoute.interfaceName }}，
              目标网段: {{ detail!.returnRoute.targetSegment }}，
              下一跳: {{ detail!.returnRoute.nextHop }}
            </div>
          </template>
        </div>

        <div
          v-if="!detail!.forwardRoute && !detail!.returnRoute"
          class="detail-panel__hint"
        >
          无路由数据
        </div>
      </div>

      <!-- 分析结论 -->
      <div
        class="detail-panel__section detail-panel__section--conclusion"
        :class="{
          'detail-panel__section--conclusion-ok': !detail!.conclusion.needOpenPolicy && detail!.conclusion.pathOk,
          'detail-panel__section--conclusion-warn': detail!.conclusion.needOpenPolicy || !detail!.conclusion.pathOk,
        }"
      >
        <div class="detail-panel__section-title">分析结论</div>

        <div class="detail-panel__conclusion-item">
          <ElIcon :size="14">
            <component
              :is="detail!.conclusion.needOpenPolicy ? WarningFilled : CircleCheckFilled"
            />
          </ElIcon>
          <span>{{ detail!.conclusion.policyConclusionText }}</span>
        </div>

        <div class="detail-panel__conclusion-item">
          <ElIcon :size="14">
            <component
              :is="detail!.conclusion.pathOk ? CircleCheckFilled : CircleCloseFilled"
            />
          </ElIcon>
          <span>{{ detail!.conclusion.pathConclusionText }}</span>
        </div>

        <div class="detail-panel__conclusion-suggestion">
          {{ detail!.conclusion.suggestion }}
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.detail-panel {
  display: flex;
  flex-direction: column;
  gap: 0;
  height: 100%;
  overflow-y: auto;
  padding: 8px 10px;
  font-size: 12px;
}

.detail-panel__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

/* Section */
.detail-panel__section {
  padding: 8px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.detail-panel__section:last-child {
  border-bottom: none;
}

.detail-panel__section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 6px;
}

.detail-panel__count {
  font-weight: 400;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

/* Device header */
.detail-panel__device-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.detail-panel__device-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.detail-panel__device-ip {
  font-weight: 400;
  color: var(--el-text-color-secondary);
  font-family: 'SF Mono', 'Menlo', monospace;
  font-size: 11px;
}

/* Policy summary */
.detail-panel__policy-summary {
  font-size: 11px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  padding: 6px 8px;
  border-radius: 4px;
  word-break: break-all;
  font-family: 'SF Mono', 'Menlo', monospace;
  line-height: 1.4;
}

.detail-panel__nat-tag {
  margin-right: 4px;
  vertical-align: middle;
}

/* Info grid */
.detail-panel__info-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 8px;
}

.detail-panel__info-item {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
}

.detail-panel__info-label {
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.detail-panel__code {
  font-family: 'SF Mono', 'Menlo', monospace;
  font-size: 10px;
  background: var(--el-fill-color-light);
  padding: 1px 3px;
  border-radius: 2px;
}

/* Policy items — 紧凑列表 */
.detail-panel__policy-item {
  padding: 6px 8px;
  margin-bottom: 4px;
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  border: 1px solid var(--el-border-color-lighter);
}

.detail-panel__policy-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  margin-bottom: 2px;
}

.detail-panel__policy-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-panel__policy-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 10px;
  color: var(--el-text-color-secondary);
  margin-bottom: 2px;
}

.detail-panel__policy-ips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 10px;
  color: var(--el-text-color-regular);
  margin-bottom: 2px;
}

.detail-panel__policy-match-detail {
  font-size: 10px;
  color: var(--el-text-color-secondary);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-panel__action-allow {
  color: #16a34a;
  font-weight: 500;
}

.detail-panel__action-deny {
  color: #dc2626;
  font-weight: 500;
}

/* Route items */
.detail-panel__route-item {
  padding: 4px 0;
}

.detail-panel__route-item + .detail-panel__route-item {
  border-top: 1px dashed var(--el-border-color-lighter);
}

.detail-panel__route-head {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 2px;
}

.detail-panel__route-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.detail-panel__route-detail {
  font-size: 10px;
  color: var(--el-text-color-secondary);
  margin-left: 18px;
  line-height: 1.4;
}

.detail-panel__route-match-detail {
  font-size: 10px;
  color: var(--el-text-color-placeholder);
  margin-left: 18px;
  line-height: 1.3;
}

/* Hint */
.detail-panel__hint {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  font-style: italic;
}

/* Conclusion */
.detail-panel__section--conclusion {
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
  padding: 8px 10px;
  margin-top: 4px;
}

.detail-panel__section--conclusion-ok {
  border-left: 3px solid var(--el-color-success);
}

.detail-panel__section--conclusion-warn {
  border-left: 3px solid var(--el-color-warning);
}

.detail-panel__conclusion-item {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  font-size: 11px;
  color: var(--el-text-color-regular);
  margin-bottom: 3px;
  line-height: 1.4;
}

.detail-panel__conclusion-suggestion {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px dashed var(--el-border-color-lighter);
  font-size: 11px;
  font-weight: 500;
  color: var(--el-color-warning-dark-2);
  line-height: 1.4;
}
</style>
