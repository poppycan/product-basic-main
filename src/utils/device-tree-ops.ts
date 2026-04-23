/**
 * 设备树本地数据变换（Mock / 占位阶段在组件内变更，可对接 API 后替换为请求）
 */
import type { DeviceGroup, FirewallDevice } from '@/types/security-policy';

export const DEFAULT_GROUP_ID = 'group-default';

export function cloneGroups(groups: DeviceGroup[]): DeviceGroup[] {
  return JSON.parse(JSON.stringify(groups)) as DeviceGroup[];
}

export function removeDevice(groups: DeviceGroup[], deviceId: string): DeviceGroup[] {
  return groups.map((g) => ({
    ...g,
    children: g.children.filter((d) => d.id !== deviceId),
  }));
}

export function addDeviceToGroup(
  groups: DeviceGroup[],
  groupId: string,
  device: FirewallDevice,
): DeviceGroup[] {
  return groups.map((g) =>
    g.id === groupId ? { ...g, children: [...g.children, device] } : g,
  );
}

export function addGroup(
  groups: DeviceGroup[],
  name: string,
  remark?: string,
): DeviceGroup[] {
  const id = `group-${Date.now()}`;
  return [...groups, { id, name, remark, children: [] }];
}

export function updateGroup(
  groups: DeviceGroup[],
  groupId: string,
  name: string,
  remark?: string,
): DeviceGroup[] {
  return groups.map((g) => (g.id === groupId ? { ...g, name, remark } : g));
}

/** 删除自定义组：组内设备并入默认组 */
export function deleteGroupAndMergeToDefault(
  groups: DeviceGroup[],
  groupId: string,
): DeviceGroup[] {
  const def = groups.find((g) => g.id === DEFAULT_GROUP_ID);
  if (!def) return groups;
  const victim = groups.find((g) => g.id === groupId);
  if (!victim || victim.isDefault) return groups;
  const next = groups
    .filter((g) => g.id !== groupId)
    .map((g) =>
      g.id === DEFAULT_GROUP_ID
        ? { ...g, children: [...g.children, ...victim.children] }
        : g,
    );
  return next;
}
