/**
 * 二维设备树 composable
 * 将设备按"设备组 / 设备类型"两个维度构建树结构，设备类型下含品牌子层级，支持多选去重。
 */
import type { DeviceGroup, DeviceType, FirewallDevice } from '@/types/security-policy';

/** 维度类型 */
export type DimensionKind = 'group' | 'type' | 'brand';

/** 维度树节点 */
export interface DimensionTreeNode {
  id: string;
  label: string;
  /** 图标标识（用于模板中按条件渲染） */
  icon: string;
  /** 所属维度 */
  dimension: DimensionKind;
  /** 是否为维度根节点（设备组 / 设备类型 / 品牌） */
  isDimensionRoot: boolean;
  /** 该节点下叶子设备数量 */
  count: number;
  children: DimensionTreeNode[];
  /** 叶子节点才有设备 */
  device?: FirewallDevice;
  /** 设备类型分类 key（仅 type 维度中间节点有值） */
  typeCategory?: DeviceType;
  /** 品牌名（仅 type/brand 维度的品牌中间节点有值） */
  brandName?: string;
  /** 设备组原始 id（仅 group 维度中间节点有值） */
  groupId?: string;
}

/** 设备类型分类定义 */
export interface TypeCategory {
  key: DeviceType;
  label: string;
  icon: string;
}

export const TYPE_CATEGORIES: TypeCategory[] = [
  { key: 'firewall', label: '防火墙', icon: 'icon-firewall' },
  { key: 'router-switch', label: '路由/交换', icon: 'icon-router-switch' },
  { key: 'load-balancer', label: '负载均衡', icon: 'icon-load-balancer' },
  { key: 'other', label: '其他', icon: 'icon-other-device' },
];

/** 已知品牌 → 图标映射（可继续扩展） */
const BRAND_ICON_MAP: Record<string, string> = {
  '华为': 'icon-brand-huawei',
  'huawei': 'icon-brand-huawei',
  'H3C': 'icon-brand-h3c',
  '新华三': 'icon-brand-h3c',
  '山石网科': 'icon-brand-hillstone',
  '山石': 'icon-brand-hillstone',
  'hillstone': 'icon-brand-hillstone',
  'PaloAlto': 'icon-brand-paloalto',
  'paloalto': 'icon-brand-paloalto',
  'CheckPoint': 'icon-brand-checkpoint',
  'checkpoint': 'icon-brand-checkpoint',
  'Juniper': 'icon-brand-juniper',
  'juniper': 'icon-brand-juniper',
  '思科': 'icon-brand-cisco',
  'Cisco': 'icon-brand-cisco',
  'cisco': 'icon-brand-cisco',
  '天融信': 'icon-brand-topsec',
  '飞端': 'icon-brand-feiduan',
  'Citrix': 'icon-brand-citrix',
  'citrix': 'icon-brand-citrix',
  '深信服': 'icon-brand-sangfor',
};

function getBrandIcon(brand: string): string {
  return BRAND_ICON_MAP[brand] || 'icon-brand-default';
}

/** 品牌聚合结果 */
interface BrandBucket {
  brand: string;
  icon: string;
  devices: FirewallDevice[];
}

/** 将设备列表按品牌分组 */
function groupByBrand(devices: FirewallDevice[]): BrandBucket[] {
  const map = new Map<string, BrandBucket>();
  for (const d of devices) {
    const b = d.brand || '未知品牌';
    const key = b.toLowerCase();
    if (!map.has(key)) {
      map.set(key, { brand: b, icon: getBrandIcon(b), devices: [] });
    }
    map.get(key)!.devices.push(d);
  }
  return [...map.values()].sort((a, b) => a.brand.localeCompare(b.brand, 'zh-CN'));
}

/** 创建设备叶子节点 */
function deviceToLeaf(d: FirewallDevice): DimensionTreeNode {
  return {
    id: `leaf-${d.id}`,
    label: d.name,
    icon: 'icon-device',
    dimension: 'group',
    isDimensionRoot: false,
    count: 0,
    children: [],
    device: d,
  };
}

/**
 * 从设备组列表构建二维树。
 * @param groups 设备组列表
 * @param visibleTypes 可见的设备类型（默认全部）；用于安全策略/命中分析仅显示防火墙+其他
 */
export function useDeviceTreeDimensions(
  groups: DeviceGroup[],
  visibleTypes?: DeviceType[],
  ungroupedDevices: FirewallDevice[] = [],
) {
  const groupedDevices = groups.flatMap((g) =>
    g.children.map((d) => ({ ...d, _groupId: g.id, _groupName: g.name })),
  );
  const allDevices = [
    ...groupedDevices,
    ...ungroupedDevices.map((d) => ({ ...d, _groupId: '', _groupName: '' })),
  ];

  /** 实际参与分类的设备类型（排除不可见类型下的设备也排除） */
  const effectiveTypes = visibleTypes ?? TYPE_CATEGORIES.map((c) => c.key);

  // ── 维度 1：设备组 ──
  const groupTree: DimensionTreeNode[] = groups.map((g) => ({
    id: `dim-group-${g.id}`,
    label: g.name,
    icon: 'icon-device-group',
    dimension: 'group' as DimensionKind,
    isDimensionRoot: false,
    count: g.children.length,
    groupId: g.id,
    children: g.children.map((d) => ({
      ...deviceToLeaf(d),
      dimension: 'group' as DimensionKind,
    })),
  }));

  // ── 维度 2：设备类型 → 品牌 → 设备（仅可见类型） ──
  const typeTree: DimensionTreeNode[] = TYPE_CATEGORIES
    .filter((cat) => effectiveTypes.includes(cat.key))
    .map((cat) => {
    const devices = allDevices.filter((d) => (d.deviceType || 'firewall') === cat.key);
    const brands = groupByBrand(devices);
    return {
      id: `dim-type-${cat.key}`,
      label: cat.label,
      icon: cat.icon,
      dimension: 'type' as DimensionKind,
      isDimensionRoot: false,
      count: devices.length,
      typeCategory: cat.key,
      children: brands.map((b) => ({
        id: `dim-type-${cat.key}-brand-${b.brand}`,
        label: b.brand,
        icon: b.icon,
        dimension: 'brand' as DimensionKind,
        isDimensionRoot: false,
        count: b.devices.length,
        brandName: b.brand,
        children: b.devices.map((d) => ({
          ...deviceToLeaf(d),
          dimension: 'type' as DimensionKind,
        })),
      })),
    };
  });

  // 二维根节点（品牌已下沉为设备类型的子层级，不再作为独立维度）
  const roots: DimensionTreeNode[] = [
    {
      id: 'dim-root-group',
      label: '设备组',
      icon: 'icon-device-group',
      dimension: 'group',
      isDimensionRoot: true,
      count: allDevices.length,
      children: groupTree,
    },
    {
      id: 'dim-root-type',
      label: '设备类型',
      icon: 'icon-firewall',
      dimension: 'type',
      isDimensionRoot: true,
      count: allDevices.length,
      children: typeTree,
    },
  ];

  /** 递归收集节点下所有叶子设备（按 id 去重） */
  function collectLeafDevices(node: DimensionTreeNode, map: Map<string, FirewallDevice>) {
    if (node.device) {
      if (!map.has(node.device.id)) map.set(node.device.id, node.device);
      return;
    }
    for (const child of node.children ?? []) {
      collectLeafDevices(child, map);
    }
  }

  /** 递归收集节点下所有设备 id（去重） */
  function collectLeafIds(node: DimensionTreeNode, set: Set<string>) {
    if (node.device) {
      set.add(node.device.id);
      return;
    }
    for (const child of node.children ?? []) {
      collectLeafIds(child, set);
    }
  }

  return {
    roots,
    collectLeafDevices,
    collectLeafIds,
  };
}

/** 判断设备配置是否过期（> 7 天未更新） */
export function isDeviceConfigExpired(device: FirewallDevice): boolean {
  if (!device.lastConfigUpdatedAt) return false;
  const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
  const lastUpdate = new Date(device.lastConfigUpdatedAt).getTime();
  if (isNaN(lastUpdate)) return false;
  return Date.now() - lastUpdate > SEVEN_DAYS;
}

/** 获取设备配置更新距今多少天 */
export function getConfigAgeDays(device: FirewallDevice): number {
  if (!device.lastConfigUpdatedAt) return 0;
  const lastUpdate = new Date(device.lastConfigUpdatedAt).getTime();
  if (isNaN(lastUpdate)) return 0;
  return Math.floor((Date.now() - lastUpdate) / 86400000);
}
