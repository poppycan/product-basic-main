/**
 * 优化加白名单 Store
 * 存储策略加白记录，加白后的策略不再命中对应的优化类型
 */
import { ref, watch } from 'vue';
import type { PolicyRow } from '@/types/security-policy';

const STORAGE_KEY = 'securityPolicy.optimizeWhitelist';

export interface WhitelistRecord {
  id: string;
  /** 策略完整信息（快照，展现实时取自安全策略列表） */
  policyId: string;
  policyName: string;
  deviceId: string;
  deviceName: string;
  deviceIp?: string;
  srcZone: string;
  srcIp: string[];
  dstZone: string;
  dstIp: string[];
  service: string[];
  action: 'allow' | 'deny';
  enabled: boolean;
  priority: number;
  archive?: string;
  /** 加白备注 */
  remark: string;
  /** 加白的优化类型（多个逗号隔开） */
  whitelistTypes: string[];
  /** 加白时间 */
  whitelistTime: string;
  /** 加白人 */
  whitelistUser: string;
  /** 移除时间 */
  removeTime?: string;
  /** 移除人 */
  removeUser?: string;
  /** 是否已移除 */
  removed: boolean;
}

function loadFromStorage(): WhitelistRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return [];
}

function saveToStorage(list: WhitelistRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export const whitelistRecords = ref<WhitelistRecord[]>(loadFromStorage());

watch(whitelistRecords, (list) => {
  saveToStorage(list);
}, { deep: true });

/** 添加加白记录 */
export function addWhitelistRecord(
  row: PolicyRow,
  remark: string,
  whitelistTypes: string[],
) {
  const record: WhitelistRecord = {
    id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    policyId: row.id,
    policyName: row.name,
    deviceId: row.deviceId,
    deviceName: row.deviceName,
    deviceIp: row.deviceIp,
    srcZone: row.srcZone,
    srcIp: row.srcIp,
    dstZone: row.dstZone,
    dstIp: row.dstIp,
    service: row.service,
    action: row.action,
    enabled: row.enabled,
    priority: row.priority,
    archive: row.archive,
    remark,
    whitelistTypes: [...whitelistTypes],
    whitelistTime: new Date().toLocaleString('zh-CN'),
    whitelistUser: '当前用户',
    removed: false,
  };
  whitelistRecords.value.unshift(record);
}

/** 从加白名单移除（软删除） */
export function removeWhitelistRecord(id: string) {
  const record = whitelistRecords.value.find((r) => r.id === id);
  if (record) {
    record.removed = true;
    record.removeTime = new Date().toLocaleString('zh-CN');
    record.removeUser = '当前用户';
  }
}

/** 永久删除已移除的记录 */
export function deleteWhitelistRecord(id: string) {
  const idx = whitelistRecords.value.findIndex((r) => r.id === id);
  if (idx >= 0) {
    whitelistRecords.value.splice(idx, 1);
  }
}

/** 获取当前策略已加白的优化类型集合（用于过滤不命中这些类型） */
export function getWhitelistedTypesForPolicy(policyId: string): Set<string> {
  const records = whitelistRecords.value.filter(
    (r) => r.policyId === policyId && !r.removed
  );
  const types = new Set<string>();
  for (const r of records) {
    for (const t of r.whitelistTypes) types.add(t);
  }
  return types;
}
