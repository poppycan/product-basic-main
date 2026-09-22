/**
 * 设备树本地数据变换（Mock / 占位阶段在组件内变更，可对接 API 后替换为请求）
 */
import type { DeviceGroup, FirewallDevice } from '@/types/security-policy';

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

/** 删除自定义组：组内设备直接解散（不再归入任何组），由调用方将设备移入无组列表 */
export function deleteGroup(groups: DeviceGroup[], groupId: string): DeviceGroup[] {
  return groups.filter((g) => g.id !== groupId);
}
