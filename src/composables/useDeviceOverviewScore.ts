/**
 * 网络设备概览 - 评分引擎
 *
 * 提供设备级评分计算和全局概览聚合。
 * 评分维度可配置权重，支持自定义评分设置。
 */

import { computed, reactive, ref } from 'vue';
import type {
  DeviceOverview,
  ScoreSettings,
  ScoreLevel,
  ScoreBreakdown,
  GlobalOverview,
} from '@/types/device-overview';
import {
  getScoreSettings,
  saveScoreSettings,
  computeGlobalOverview,
} from '@/api/mock/device-overview';

/** 默认评分设置（与 mock 中一致） */
import { DEFAULT_SCORE_SETTINGS } from '@/api/mock/device-overview';

/**
 * 计算单台设备的各维度得分
 */
export function calcDeviceScore(
  device: DeviceOverview,
  settings: ScoreSettings,
): { score: number; level: ScoreLevel; breakdown: ScoreBreakdown } {
  const { weights, levels } = settings;

  // 各维度原始分（0-100），系统内置子规则
  const raw = {
    // 采集：正常=100，异常=20，停用=0
    collection:
      device.collectionStatus === 'normal' ? 100
      : device.collectionStatus === 'abnormal' ? 20
      : 0,

    // 告警：无告警=100，仅低危=70，含中危=40，含高危=10
    alarm: (() => {
      if (device.alarmWeeklyTotal === 0) return 100;
      if (device.alarmLevelBreakdown.high > 0) return 10;
      if (device.alarmLevelBreakdown.medium > 0) return 40;
      return 70;
    })(),

    // 配置健康：策略无待优化 50 + 对象无待优化 50
    configHealth: (() => {
      let score = 0;
      if (device.policyProblemCount === 0) score += 50;
      if (device.objectProblemCount === 0) score += 50;
      return score;
    })(),

    // 硬件：0异常=100，1异常=70，2+异常=30
    hardware: (() => {
      const n = device.hardwareAbnormalCount ?? 0;
      if (n === 0) return 100;
      if (n === 1) return 70;
      return 30;
    })(),
  };

  // 加权综合分
  const totalWeight = weights.collection + weights.alarm + weights.configHealth + weights.hardware;
  const weightedSum =
    raw.collection * weights.collection +
    raw.alarm * weights.alarm +
    raw.configHealth * weights.configHealth +
    raw.hardware * weights.hardware;

  const score = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

  const level: ScoreLevel =
    score >= levels.goodExcellent ? 'excellent'
    : score >= levels.fairGood ? 'good'
    : score >= levels.poorFair ? 'fair'
    : 'poor';

  const breakdown: ScoreBreakdown = {
    collection: raw.collection,
    alarm: raw.alarm,
    configHealth: raw.configHealth,
    hardware: raw.hardware,
  };

  return { score, level, breakdown };
}

/**
 * 批量计算所有设备的评分
 */
export function calcAllDeviceScores(
  devices: DeviceOverview[],
  settings: ScoreSettings,
): DeviceOverview[] {
  return devices.map((d) => {
    const { score, level, breakdown } = calcDeviceScore(d, settings);
    return { ...d, overallScore: score, scoreLevel: level, scoreBreakdown: breakdown };
  });
}

/**
 * 评分引擎 composable
 * 管理设备列表、评分计算、评分设置的状态
 */
export function useDeviceOverviewScore() {
  const scoreSettings = reactive<ScoreSettings>(getScoreSettings());
  const settingsVersion = ref(0);

  /** 已计算评分的设备列表 */
  const scoredDevices = ref<DeviceOverview[]>([]);

  /** 全局概览（基于 scoredDevices 计算） */
  const globalOverview = computed<GlobalOverview>(() => {
    return computeGlobalOverview(scoredDevices.value);
  });

  /**
   * 对设备列表执行评分计算
   */
  function applyScore(devices: DeviceOverview[]): DeviceOverview[] {
    const scored = calcAllDeviceScores(devices, scoreSettings);
    scoredDevices.value = scored;
    return scored;
  }

  /**
   * 更新评分设置并重算
   */
  function updateScoreSettings(
    newSettings: ScoreSettings,
  ): { valid: boolean; message?: string } {
    // 校验等级区间：很差 < 一般 < 良好 < 优秀
    if (
      newSettings.levels.poorFair >= newSettings.levels.fairGood ||
      newSettings.levels.fairGood >= newSettings.levels.goodExcellent
    ) {
      return {
        valid: false,
        message: '等级区间必须满足：很差 < 一般 < 良好 < 优秀',
      };
    }

    // 保存设置
    Object.assign(scoreSettings, newSettings);
    saveScoreSettings(newSettings);
    settingsVersion.value++;

    // 重算评分
    if (scoredDevices.value.length > 0) {
      applyScore(scoredDevices.value);
    }

    return { valid: true };
  }

  /**
   * 重置为默认评分设置
   */
  function resetScoreSettings() {
    const defaults = { ...DEFAULT_SCORE_SETTINGS, weights: { ...DEFAULT_SCORE_SETTINGS.weights } };
    updateScoreSettings(defaults);
  }

  return {
    scoreSettings,
    settingsVersion,
    scoredDevices,
    globalOverview,
    applyScore,
    updateScoreSettings,
    resetScoreSettings,
  };
}
