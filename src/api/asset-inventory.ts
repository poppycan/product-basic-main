/**
 * 资产 API 封装
 * Phase 1~3 使用 Mock，Phase 4 切换真实 API
 */
import {
  fetchAssetList as mockFetchAssetList,
  fetchIpEnrichments as mockFetchIpEnrichments,
  fetchAssetDetail as mockFetchAssetDetail,
} from './mock/asset-inventory';
import type { AssetRecord, AssetDetail, IpEnrichmentResponse } from '@/types/asset-inventory';

// ═══════════════════════════════════════════════════════
// Phase 4 时改为 true
// ═══════════════════════════════════════════════════════

const USE_REAL_API = false;

export async function fetchAssetListApi(): Promise<AssetRecord[]> {
  if (!USE_REAL_API) return mockFetchAssetList();
  throw new Error('真实 API 待对接');
}

export async function fetchIpEnrichmentApi(ips: string[]): Promise<IpEnrichmentResponse> {
  if (!USE_REAL_API) return mockFetchIpEnrichments(ips);
  throw new Error('真实 API 待对接');
}

export async function fetchAssetDetailApi(assetId: string): Promise<AssetDetail | null> {
  if (!USE_REAL_API) return mockFetchAssetDetail(assetId);
  throw new Error('真实 API 待对接');
}
