/**
 * 资产 Pinia Store — 全局单例
 * 管理：资产列表、IP 匹配索引、富化数据缓存、明细弹窗状态
 */
import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import { fetchAssetListApi, fetchIpEnrichmentApi, fetchAssetDetailApi } from '@/api/asset-inventory';
import { isSingleIp, isCidr, isIpRange, isIpInCidr, isIpInRange, extractIpElements, extractPureSingleIp, ipv4ToNumber, expandIpRangeTopIps, expandCidrTopIps } from '@/utils/ip';
import type { AssetRecord, AssetDetail, IpEnrichment } from '@/types/asset-inventory';

/** IP 画像弹窗左侧列表项 */
export interface ProfileIpItem {
  ip: string;
  assetId?: string;
  assetName?: string;
  matched: boolean;
}

export const useAssetInventoryStore = defineStore('assetInventory', () => {
  // ═══════════════════════════════════════════════════════
  // 状态
  // ═══════════════════════════════════════════════════════

  const assets = ref<AssetRecord[]>([]);
  const ipIndex = ref<Map<string, string>>(new Map());
  const detailCache = ref<Map<string, AssetDetail>>(new Map());
  const enrichmentCache = ref<Map<string, IpEnrichment>>(new Map());
  const loaded = ref(false);
  const lastFetchTime = ref(0);

  /** 当前明细资产 ID（单资产展示，无多 IP Tab） */
  const currentAssetId = ref<string | null>(null);
  const drawerVisible = ref(false);
  const detailLoading = ref(false);

  /** IP 画像弹窗：左侧 IP 列表 + 当前选中 IP + 弹窗原始 IP 集合 */
  const profileItems = ref<ProfileIpItem[]>([]);
  const activeProfileIp = ref<string | null>(null);
  const profileSourceIps = ref<string[]>([]);

  // ═══════════════════════════════════════════════════════
  // 计算属性
  // ═══════════════════════════════════════════════════════

  const activeAssetId = computed(() => currentAssetId.value);

  // ═══════════════════════════════════════════════════════
  // 定时器配置
  // ═══════════════════════════════════════════════════════

  const POLL_INTERVAL = 5 * 60 * 1000;
  const DEBOUNCE_MS = 30 * 1000;
  const STALE_THRESHOLD = 10 * 60 * 1000;

  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  // ═══════════════════════════════════════════════════════
  // 初始化
  // ═══════════════════════════════════════════════════════

  async function loadAssetList(): Promise<void> {
    try {
      const list = await fetchAssetListApi();
      assets.value = list;
      buildIpIndex(list);
      loaded.value = true;
      lastFetchTime.value = Date.now();
    } catch {
      console.warn('[AssetInventory] 资产列表加载失败，全局 IP 匹配降级');
    }
  }

  /**
   * IP 索引：策略关联资产的口径为「单 IP = 资产主 IP 或资产其他 IP」。
   * 主 IP 与其他 IP 均建入索引，主 IP 优先级最高（同名时不覆盖）。
   */
  function buildIpIndex(list: AssetRecord[]): void {
    const map = new Map<string, string>();
    // 第一遍：资产主 IP 建入索引（优先级最高）
    for (const asset of list) {
      if (asset.mainIp) map.set(asset.mainIp.trim(), asset.id);
    }
    // 第二遍：资产其他 IP 建入索引（不覆盖已存在的主 IP）
    for (const asset of list) {
      for (const ip of asset.otherIps ?? []) {
        const key = ip.trim();
        if (key && !map.has(key)) map.set(key, asset.id);
      }
    }
    ipIndex.value = map;
  }

  // ═══════════════════════════════════════════════════════
  // IP 匹配
  // ═══════════════════════════════════════════════════════

  function matchIp(ip: string): AssetRecord | null {
    if (!isSingleIp(ip)) return null;
    const id = ipIndex.value.get(ip.trim());
    if (!id) return null;
    return assets.value.find((a) => a.id === id) ?? null;
  }

  /** 资产主 IP/其他 IP 是否落在 IP 段区间或 CIDR 网段内 */
  function assetIpIn(asset: AssetRecord, value: string, kind: 'range' | 'cidr'): boolean {
    const ips = [asset.mainIp, ...(asset.otherIps ?? [])].filter(Boolean) as string[];
    return ips.some((ip) => (kind === 'range' ? isIpInRange(ip, value) : isIpInCidr(ip, value)));
  }

  /** 收集该侧全部原始 IP 元素：逗号拆分 + 剥端口 + 过滤非 IP + 去重（保留单 IP / IP 段 / CIDR） */
  function collectSideIps(rawIps: string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of rawIps) {
      for (const el of extractIpElements(raw)) {
        if (seen.has(el)) continue;
        seen.add(el);
        out.push(el);
      }
    }
    return out;
  }

  /** 该侧是否存在可画像 IP（单 IP / IP 段 / CIDR）——icon 恒主题色判断 */
  function hasAnyProfileableIp(ips: string[]): boolean {
    return collectSideIps(ips).length > 0;
  }

  function getMatchedAssetIds(ips: string[]): string[] {
    const ids = new Set<string>();
    for (const el of collectSideIps(ips)) {
      if (isSingleIp(el)) {
        const asset = matchIp(el);
        if (asset) ids.add(asset.id);
      } else if (isIpRange(el)) {
        for (const asset of assets.value) {
          if (assetIpIn(asset, el, 'range')) ids.add(asset.id);
        }
      } else if (isCidr(el)) {
        for (const asset of assets.value) {
          if (assetIpIn(asset, el, 'cidr')) ids.add(asset.id);
        }
      }
    }
    return [...ids];
  }

  /** 按 IP 数值从大到小排序（去重；IPv4 数值比较，非 IPv4 字符串降序） */
  function sortIpsDesc(ips: string[]): string[] {
    const seen = new Set<string>();
    const uniq: string[] = [];
    for (const ip of ips) {
      if (seen.has(ip)) continue;
      seen.add(ip);
      uniq.push(ip);
    }
    return uniq.sort((a, b) => {
      const na = ipv4ToNumber(a);
      const nb = ipv4ToNumber(b);
      if (na !== null && nb !== null) return nb - na;
      if (na !== null) return -1;
      if (nb !== null) return 1;
      return b.localeCompare(a);
    });
  }

  /**
   * 构建画像弹窗左侧 IP 列表：
   * - 抽取该侧全部 IP，IP 段/掩码展开为单个 IP
   * - 按 IP 数值从大到小排序，取 Top limit
   * - 只对 Top limit 匹配资产，匹配资产排最前
   */
  function buildProfileItems(rawIps: string[], limit: number): ProfileIpItem[] {
    const candidates: string[] = [];
    for (const el of collectSideIps(rawIps)) {
      if (isSingleIp(el)) {
        candidates.push(el);
      } else if (isIpRange(el)) {
        candidates.push(...expandIpRangeTopIps(el, limit));
      } else if (isCidr(el)) {
        candidates.push(...expandCidrTopIps(el, limit));
      }
    }

    const top = sortIpsDesc(candidates).slice(0, limit);

    const matched: ProfileIpItem[] = [];
    const unmatched: ProfileIpItem[] = [];
    for (const ip of top) {
      const asset = matchIp(ip);
      const item: ProfileIpItem = {
        ip,
        assetId: asset?.id,
        assetName: asset?.name,
        matched: !!asset,
      };
      if (asset) matched.push(item);
      else unmatched.push(item);
    }
    return [...matched, ...unmatched];
  }

  // ═══════════════════════════════════════════════════════
  // IP 富化
  // ═══════════════════════════════════════════════════════

  function getEnrichment(ip: string): IpEnrichment | null {
    if (!isSingleIp(ip)) return null;
    return enrichmentCache.value.get(ip.trim()) ?? null;
  }

  function getCachedEnrichments(ips: string[]): IpEnrichment[] {
    const seen = new Set<string>();
    const out: IpEnrichment[] = [];
    for (const ip of ips) {
      const single = extractPureSingleIp(ip);
      if (!single) continue;
      if (seen.has(single)) continue;
      seen.add(single);
      const e = enrichmentCache.value.get(single.trim());
      if (e) out.push(e);
    }
    return out;
  }

  function getMatchedEnrichments(ips: string[]): IpEnrichment[] {
    return getCachedEnrichments(ips).filter((e) => e.assetMatched);
  }

  async function fetchEnrichments(ips: string[]): Promise<void> {
    const seen = new Set<string>();
    const singleIps: string[] = [];
    for (const ip of ips) {
      const single = extractPureSingleIp(ip);
      if (!single) continue;
      if (seen.has(single)) continue;
      seen.add(single);
      if (!enrichmentCache.value.has(single.trim())) {
        singleIps.push(single);
      }
    }
    if (!singleIps.length) return;
    try {
      const response = await fetchIpEnrichmentApi(singleIps);
      for (const e of response.enrichments) {
        enrichmentCache.value.set(e.ip, e);
      }
    } catch {
      console.warn('[AssetInventory] IP 富化查询失败');
    }
  }

  // ═══════════════════════════════════════════════════════
  // 资产明细弹窗
  // ═══════════════════════════════════════════════════════

  async function openDetail(
    assetIds: string | string[],
    opts?: { activeId?: string; tabIps?: string[] },
  ): Promise<void> {
    const ids = Array.isArray(assetIds) ? [...new Set(assetIds)] : [assetIds];
    if (!ids.length) return;

    const idx = opts?.activeId ? ids.indexOf(opts.activeId) : 0;
    const targetId = ids[idx >= 0 ? idx : 0]!;
    currentAssetId.value = targetId;
    drawerVisible.value = true;
    profileItems.value = [];
    activeProfileIp.value = null;

    await loadDetail(targetId);
  }

  /** 打开 IP 画像弹窗：抽取 + 展开 + 按 IP 值排序取 Top 10，匹配资产排最前 */
  async function openProfile(ips: string[]): Promise<void> {
    profileSourceIps.value = ips;
    const items = buildProfileItems(ips, 10);
    if (!items.length) return;

    profileItems.value = items;

    // 拉取单 IP 富化
    const singleIps = items.filter((i) => isSingleIp(i.ip)).map((i) => i.ip);
    if (singleIps.length) await fetchEnrichments(singleIps);

    const first = items.find((i) => i.matched) ?? items[0];
    activeProfileIp.value = first?.ip ?? null;
    drawerVisible.value = true;

    // 默认选中匹配资产 → 加载明细；未匹配 → 仅画像
    if (first?.matched && first.assetId) {
      currentAssetId.value = first.assetId;
      await loadDetail(first.assetId);
    } else {
      currentAssetId.value = null;
    }
  }

  /** 画像弹窗显示数量切换（Top N）→ 重新构建列表 */
  function rebuildProfile(limit: number): void {
    const items = buildProfileItems(profileSourceIps.value, limit);
    if (!items.length) return;
    profileItems.value = items;

    // 保持当前选中 IP；若不在新列表，回退到首个匹配 / 首个
    const current = activeProfileIp.value;
    const next =
      items.find((i) => i.ip === current) ??
      items.find((i) => i.matched) ??
      items[0];
    activeProfileIp.value = next?.ip ?? null;

    const singleIps = items.filter((i) => isSingleIp(i.ip)).map((i) => i.ip);
    void fetchEnrichments(singleIps);

    const item = items.find((i) => i.ip === activeProfileIp.value);
    if (item?.matched && item.assetId) {
      currentAssetId.value = item.assetId;
      void loadDetail(item.assetId);
    } else {
      currentAssetId.value = null;
    }
  }

  /** 画像弹窗左侧点击 IP 行 → 切换右侧画像/明细 */
  function selectProfileIp(ip: string): void {
    activeProfileIp.value = ip;
    const item = profileItems.value.find((i) => i.ip === ip);
    if (item?.matched && item.assetId) {
      currentAssetId.value = item.assetId;
      void loadDetail(item.assetId);
    } else {
      currentAssetId.value = null;
    }
  }

  function closeDetail(): void {
    drawerVisible.value = false;
    currentAssetId.value = null;
    profileItems.value = [];
    activeProfileIp.value = null;
    profileSourceIps.value = [];
  }

  async function loadDetail(assetId: string): Promise<void> {
    if (detailCache.value.has(assetId)) return;
    detailLoading.value = true;
    try {
      const detail = await fetchAssetDetailApi(assetId);
      if (detail) {
        detailCache.value.set(assetId, detail);
      }
    } catch {
      console.warn(`[AssetInventory] 资产详情加载失败: ${assetId}`);
    } finally {
      detailLoading.value = false;
    }
  }

  // ═══════════════════════════════════════════════════════
  // 更新策略
  // ═══════════════════════════════════════════════════════

  function scheduleRefresh(): void {
    if (Date.now() - lastFetchTime.value < DEBOUNCE_MS) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (typeof requestIdleCallback !== 'undefined') {
        requestIdleCallback(() => loadAssetList(), { timeout: 2000 });
      } else {
        loadAssetList();
      }
    }, DEBOUNCE_MS);
  }

  function isStale(): boolean {
    return Date.now() - lastFetchTime.value > STALE_THRESHOLD;
  }

  function startPolling(): void {
    stopPolling();
    pollTimer = setInterval(() => scheduleRefresh(), POLL_INTERVAL);
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function stopPolling(): void {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible' && isStale()) {
      scheduleRefresh();
    }
  }

  async function notifyAssetChanged(): Promise<void> {
    await loadAssetList();
  }

  // ═══════════════════════════════════════════════════════
  // 导出
  // ═══════════════════════════════════════════════════════

  return {
    assets,
    ipIndex,
    detailCache,
    enrichmentCache,
    loaded,
    drawerVisible,
    detailLoading,
    activeAssetId,
    loadAssetList,
    matchIp,
    collectSideIps,
    hasAnyProfileableIp,
    getMatchedAssetIds,
    profileItems,
    activeProfileIp,
    profileSourceIps,
    openProfile,
    rebuildProfile,
    selectProfileIp,
    getEnrichment,
    getCachedEnrichments,
    getMatchedEnrichments,
    fetchEnrichments,
    openDetail,
    closeDetail,
    loadDetail,
    scheduleRefresh,
    startPolling,
    stopPolling,
    notifyAssetChanged,
  };
});
