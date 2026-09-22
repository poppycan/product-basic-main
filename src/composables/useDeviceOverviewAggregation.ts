/**
 * 网络设备概览 - 数据聚合
 *
 * 从多个 Mock 数据源聚合生成设备概览所需的完整数据集。
 * 负责调用评分引擎完成评分计算，并暴露过滤后的设备列表。
 */

import { ref, computed, type Ref } from 'vue';
import { generateMockDeviceOverviews, computeGlobalOverview } from '@/api/mock/device-overview';
import type { DeviceOverview, FilterState, ScoreLevel } from '@/types/device-overview';
import { useDeviceOverviewScore } from '@/composables/useDeviceOverviewScore';

/** 从 localStorage 读取告警阈值 */
function getAlarmThresholds() {
  const defaults = { cpu: 85, memory: 88, disk: 85, temperature: 68 };
  try {
    const raw = localStorage.getItem('deviceOverview.alarmSettings');
    if (raw) {
      const s = JSON.parse(raw);
      if (typeof s.cpuThreshold === 'number') defaults.cpu = s.cpuThreshold;
      if (typeof s.memoryThreshold === 'number') defaults.memory = s.memoryThreshold;
      if (typeof s.diskThreshold === 'number') defaults.disk = s.diskThreshold;
      if (typeof s.temperatureThreshold === 'number') defaults.temperature = s.temperatureThreshold;
    }
  } catch { /* ignore */ }
  return defaults;
}

/**
 * 数据聚合 composable
 * @param filterState 响应式过滤状态
 * @returns 设备列表、加载状态、过滤后的设备列表
 */
export function useDeviceOverviewAggregation(
  filterState: Ref<FilterState>,
) {
  const loading = ref(true);
  const error = ref<string | null>(null);

  // 评分引擎
  const {
    scoreSettings,
    settingsVersion,
    scoredDevices: _scoredDevices,
    globalOverview,
    applyScore,
    updateScoreSettings,
    resetScoreSettings,
  } = useDeviceOverviewScore();

  /** 原始全量设备数据（已评分） */
  const allDevices = ref<DeviceOverview[]>([]);

  /** 初始化加载数据 */
  function loadData() {
    loading.value = true;
    error.value = null;

    try {
      // 生成 Mock 数据
      const rawDevices = generateMockDeviceOverviews();

      // 执行评分计算
      const scored = applyScore(rawDevices);
      allDevices.value = scored;
    } catch (e) {
      error.value = e instanceof Error ? e.message : '数据加载失败';
    } finally {
      loading.value = false;
    }
  }

  /** 刷新数据 */
  function refresh() {
    loadData();
  }

  /** 按过滤条件筛选设备 */
  const filteredDevices = computed<DeviceOverview[]>(() => {
    const devices = allDevices.value;
    const filter = filterState.value;

    return devices.filter((d) => {
      // 设备组过滤
      if (filter.groupId && d.groupId !== filter.groupId) return false;

      // 设备类型过滤（多选 OR）
      if (filter.deviceTypes.length > 0 && !filter.deviceTypes.includes(d.deviceType)) return false;

      // 设备状态
      if (filter.status === 'enabled' && !d.enabled) return false;
      if (filter.status === 'disabled' && d.enabled) return false;

      // 设备位置（多选 OR）
      if (filter.location.length > 0) {
        if (!d.location || !filter.location.includes(d.location)) return false;
      }

      // 采集状态
      if (filter.collectionStatus && d.collectionStatus !== filter.collectionStatus) return false;

      // 评分等级（多选 OR）
      if (filter.scoreLevel.length > 0 && !filter.scoreLevel.includes(d.scoreLevel)) return false;

      // 设备异常状态（任一条件满足即为异常：
      // 硬件指标达阈值 / 有告警 / 采集失败）
      if (filter.alarmStatus === 'device-abnormal') {
        const t = getAlarmThresholds();
        const hasHardwareAbnormal =
          d.interfaceDownCount > 0 ||
          (d.hardwareStatus && !d.hardwareStatus.fanNormal) ||
          (d.hardwareStatus && !d.hardwareStatus.powerNormal) ||
          d.temperature >= t.temperature ||
          (d.hardwareStatus && !d.hardwareStatus.temperatureNormal) ||
          d.memoryUsage >= t.memory ||
          (d.hardwareStatus && !d.hardwareStatus.memoryNormal) ||
          d.cpuUsage >= t.cpu ||
          (d.hardwareStatus && !d.hardwareStatus.cpuNormal) ||
          d.diskUsage >= t.disk ||
          (d.hardwareStatus && !d.hardwareStatus.diskNormal);

        const hasAlarm = d.alarmWeeklyTotal > 0;

        const isCollectFailed = d.lastCollectionSuccess === false;

        const isAbnormal = hasHardwareAbnormal || hasAlarm || isCollectFailed;
        if (!isAbnormal) return false;
      }
      if (filter.alarmStatus === 'device-normal') {
        const t = getAlarmThresholds();
        const hasHardwareNormal =
          d.interfaceDownCount <= 0 &&
          (d.hardwareStatus ? d.hardwareStatus.fanNormal : true) &&
          (d.hardwareStatus ? d.hardwareStatus.powerNormal : true) &&
          d.temperature < t.temperature &&
          (d.hardwareStatus ? d.hardwareStatus.temperatureNormal : true) &&
          d.memoryUsage < t.memory &&
          (d.hardwareStatus ? d.hardwareStatus.memoryNormal : true) &&
          d.cpuUsage < t.cpu &&
          (d.hardwareStatus ? d.hardwareStatus.cpuNormal : true) &&
          d.diskUsage < t.disk &&
          (d.hardwareStatus ? d.hardwareStatus.diskNormal : true);

        const hasNoAlarm = d.alarmWeeklyTotal <= 0;

        const isCollectSuccess = d.lastCollectionSuccess !== false;

        const isNormal = hasHardwareNormal && hasNoAlarm && isCollectSuccess;
        if (!isNormal) return false;
      }

      // 在线状态
      if (filter.onlineStatus && d.onlineStatus !== filter.onlineStatus) return false;

      // 硬件异常
      if (filter.hardwareAbnormal === 'none' && d.hardwareAbnormalCount > 0) return false;
      if (filter.hardwareAbnormal === 'one' && d.hardwareAbnormalCount !== 1) return false;
      if (filter.hardwareAbnormal === 'multiple' && d.hardwareAbnormalCount < 2) return false;

      // 关键词模糊匹配（设备名称）
      if (filter.keyword.trim()) {
        const kw = filter.keyword.trim().toLowerCase();
        if (!d.deviceName.toLowerCase().includes(kw)) {
          return false;
        }
      }

      // 设备IP模糊匹配
      if (filter.deviceIp && filter.deviceIp.trim()) {
        const ip = filter.deviceIp.trim().toLowerCase();
        if (!d.deviceIp.toLowerCase().includes(ip)) {
          return false;
        }
      }

      // 告警类型（多选 OR）—— 匹配硬件状态异常
      if (filter.alarmTypes && filter.alarmTypes.length > 0) {
        const hasMatch = filter.alarmTypes.some((at) => {
          switch (at) {
            case 'cpu': return !d.hardwareStatus.cpuNormal;
            case 'memory': return !d.hardwareStatus.memoryNormal;
            case 'temperature': return !d.hardwareStatus.temperatureNormal;
            case 'fan': return !d.hardwareStatus.fanNormal;
            case 'power': return !d.hardwareStatus.powerNormal;
            case 'disk': return !d.hardwareStatus.diskNormal;
            case 'interface': return d.interfaceDownCount > 0;
            default: return false;
          }
        });
        if (!hasMatch) return false;
      }

      // 更新时间过滤
      if (filter.updateTime) {
        const sevenDays = 7 * 24 * 60 * 60 * 1000;
        const updatedAt = d.lastConfigUpdatedAt ? new Date(d.lastConfigUpdatedAt).getTime() : 0;
        const isOver7Days = Date.now() - updatedAt > sevenDays;
        if (filter.updateTime === 'over7days' && !isOver7Days) return false;
        if (filter.updateTime === 'within7days' && isOver7Days) return false;
      }

      return true;
    });
  });

  /** 过滤后的全局概览（基于 filteredDevices 重算） */
  const filteredGlobalOverview = computed(() => {
    // 当过滤后的设备列表变化时，使用评分引擎重新计算全局概览
    if (filteredDevices.value.length === 0) {
      return {
        totalDevices: 0,
        overallScore: 0,
        scoreLevel: 'fair' as ScoreLevel,
        summary: {
          collectionNormal: 0,
          analysisEnabled: 0,
          totalPolicies: 0,
          totalProblems: 0,
          totalObjects: 0,
          avgHitRate: 0,
          totalRoutes: 0,
          alarmWeeklyTotal: 0,
          alarmPendingTotal: 0,
        },
        dimensionAverages: {
          collection: 0,
          alarm: 0,
          configHealth: 0,
          hardware: 0,
        },
      };
    }

    // 基于过滤后的已评分设备重新计算全局概览
    return computeGlobalOverview(filteredDevices.value);
  });

  // 初始化加载
  loadData();

  return {
    loading,
    error,
    allDevices,
    filteredDevices,
    filteredGlobalOverview,
    globalOverview,
    scoreSettings,
    settingsVersion,
    updateScoreSettings,
    resetScoreSettings,
    refresh,
  };
}
