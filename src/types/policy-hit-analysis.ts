/**
 * 策略分析 - 命中分析列表（Mock / 后续可对接 API）
 */

export type HitStatFilter =
  | 'total'
  | 'noHit7'
  | 'noHit30'
  | 'noHitHalfYear'
  | 'lowHit'
  | 'highHit';

export interface PolicyHitAnalysisRow {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  policyName: string;
  policyId: string;
  srcLine: string;
  srcRatio: number;
  srcRatioDetail: string;
  dstLine: string;
  dstRatio: number;
  dstRatioDetail: string;
  service: string;
  serviceRatio: number;
  hitCount: number;
  /** 命中率分母：命中率 = hitCount / theoreticalMax */
  theoreticalMax: number;
  lastHitAt: Date | null;
  /** 兼容旧列，可与命中率一致展示 */
  hitLevelPct: number;
  /** 逗号分隔，表格内展示 */
  hitSrcIps: string;
}

/** 命中率档位分界（与设置弹窗滑块一致，0–100） */
export interface HitRateThresholds {
  /** 低于该值为「低命中」 */
  lowBelowPct: number;
  /** 高于该值为「高命中」 */
  highAbovePct: number;
}
