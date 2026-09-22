<template>
  <div class="icon-grid">
    <div
      v-for="device in devices"
      :key="device.deviceId"
      class="icon-card"
      @click="emit('detail', device)"
      @contextmenu.prevent="onContextMenu($event, device)"
    >
      <!-- App 图标 -->
      <div class="icon-card__icon-wrap">
        <div
          class="icon-card__icon"
          :class="'icon--' + device.scoreLevel"
        >
          <img
            v-if="deviceTypeIcon(device.deviceType)"
            :src="deviceTypeIcon(device.deviceType)"
            class="icon-card__type-img"
            :alt="deviceTypeLabel(device.deviceType)"
          />
          <span v-else class="icon-card__type-emoji">📡</span>
        </div>
        <!-- 告警气泡：挂在图标右上角外侧 -->
        <span
          v-if="device.alarmWeeklyTotal > 0"
          class="icon-card__alarm-badge"
          @click.stop="emit('alarm', device)"
        >
          {{ formatAlarmCount(device.alarmWeeklyTotal) }}
        </span>
      </div>

      <!-- 设备名称（前有在线/离线圆点） -->
      <div class="icon-card__name">
        <span
          class="icon-card__online-dot"
          :class="device.onlineStatus === 'online' ? 'dot--online' : 'dot--offline'"
        />
        <span class="icon-card__name-text">{{ device.deviceName }}</span>
      </div>
    </div>

    <!-- 右键菜单 -->
    <teleport to="body">
      <div
        v-if="contextMenu.visible"
        class="context-menu"
        :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
        @click.stop
      >
        <div class="context-menu__item" @click="handleMenu('update-config')">
          <el-icon><Refresh /></el-icon> 更新配置
        </div>
        <div class="context-menu__item" @click="handleMenu('download-config')">
          <el-icon><Download /></el-icon> 下载最新配置
        </div>
        <div class="context-menu__item" @click="handleMenu('edit')">
          <el-icon><Edit /></el-icon> 编辑设备
        </div>
        <div class="context-menu__divider" />
        <div class="context-menu__item context-menu__item--danger" @click="handleMenu('delete')">
          <el-icon><Delete /></el-icon> 删除设备
        </div>
        <div class="context-menu__divider" />
        <div class="context-menu__item" @click="handleMenu('detail')">
          明细
        </div>
      </div>
    </teleport>
  </div>
</template>

<script setup lang="ts">
import { reactive, onMounted, onUnmounted } from 'vue';
import { ElIcon } from 'element-plus';
import { Refresh, Download, Edit, Delete } from '@element-plus/icons-vue';
import type { DeviceOverview } from '@/types/device-overview';
import { DEVICE_TYPE_LABEL } from '@/types/device-overview';

defineOptions({ name: 'DeviceIconGrid' });

defineProps<{ devices: DeviceOverview[] }>();

const emit = defineEmits<{
  detail: [device: DeviceOverview];
  alarm: [device: DeviceOverview];
  'update-config': [device: DeviceOverview];
  'download-config': [device: DeviceOverview];
  edit: [device: DeviceOverview];
  delete: [device: DeviceOverview];
}>();

const typeIconMap: Record<string, string> = {
  firewall: '/src/assets/icons/防火墙@2x.png',
  'router-switch': '/src/assets/icons/路由器.png',
  'load-balance': '/src/assets/icons/负载均衡.png',
};

function deviceTypeIcon(type: string) {
  return typeIconMap[type] ?? '';
}

function deviceTypeLabel(type: string) {
  return DEVICE_TYPE_LABEL[type as DeviceOverview['deviceType']] ?? '';
}

function formatAlarmCount(count: number): string {
  if (count >= 100000) return '10w+';
  if (count >= 10000) {
    const v = (count / 10000).toFixed(1);
    return v.endsWith('.0') ? v.slice(0, -2) + 'w' : v + 'w';
  }
  if (count >= 1000) {
    const v = (count / 1000).toFixed(1);
    return v.endsWith('.0') ? v.slice(0, -2) + 'k' : v + 'k';
  }
  return String(count);
}

// ── 右键菜单 ──
const contextMenu = reactive({ visible: false, x: 0, y: 0 });
let contextDevice: DeviceOverview | null = null;

function onContextMenu(e: MouseEvent, device: DeviceOverview) {
  contextMenu.visible = true;
  contextMenu.x = e.clientX;
  contextMenu.y = e.clientY;
  contextDevice = device;
}

function closeContextMenu() {
  contextMenu.visible = false;
  contextDevice = null;
}

onMounted(() => document.addEventListener('click', closeContextMenu));
onUnmounted(() => document.removeEventListener('click', closeContextMenu));

function handleMenu(action: string) {
  if (!contextDevice) return;
  const d = contextDevice;
  closeContextMenu();
  switch (action) {
    case 'update-config': emit('update-config', d); break;
    case 'download-config': emit('download-config', d); break;
    case 'edit': emit('edit', d); break;
    case 'delete': emit('delete', d); break;
    case 'detail': emit('detail', d); break;
  }
}
</script>

<style scoped>
.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 16px 12px;
  padding: 8px 0;
}

.icon-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  padding: 10px 4px;
  border-radius: 8px;
  transition: background 0.15s;
}
.icon-card:hover {
  background: var(--dov-bg-soft);
}

/* App 图标区 */
.icon-card__icon-wrap {
  position: relative;
  width: 60px;
  height: 60px;
}

.icon-card__icon {
  width: 60px;
  height: 60px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.icon--excellent { background: linear-gradient(135deg, var(--el-color-success) 0%, var(--el-color-success-dark-2) 100%); }
.icon--good      { background: linear-gradient(135deg, var(--el-color-primary) 0%, var(--el-color-primary-dark-2) 100%); }
.icon--fair      { background: linear-gradient(135deg, var(--el-color-warning) 0%, var(--el-color-warning-dark-2) 100%); }
.icon--poor      { background: linear-gradient(135deg, var(--el-color-danger) 0%, var(--el-color-danger-dark-2) 100%); }

.icon-card__type-img {
  width: 30px;
  height: 30px;
  filter: brightness(0) invert(1);
  object-fit: contain;
}
.icon-card__type-emoji {
  font-size: 26px;
  line-height: 1;
}

/* 告警气泡 — 挂在右上角外侧 */
.icon-card__alarm-badge {
  position: absolute;
  top: -10px;
  right: -10px;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  font-size: 10px;
  font-weight: 700;
  line-height: 22px;
  text-align: center;
  color: #fff;
  background: var(--el-color-danger);
  border-radius: 11px;
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
  cursor: pointer;
  z-index: 2;
}

/* 名称行 */
.icon-card__name {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  max-width: 100px;
  font-size: 12px;
  color: var(--dov-text);
}
.icon-card__name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.icon-card__online-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.dot--online  { background: #00b42a; }
.dot--offline { background: #c9cdd4; }

/* 右键菜单 */
.context-menu {
  position: fixed;
  z-index: 9999;
  min-width: 160px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  padding: 4px 0;
}
.context-menu__item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  font-size: 13px;
  cursor: pointer;
  color: #333;
}
.context-menu__item:hover {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.context-menu__item--danger {
  color: var(--el-color-danger);
}
.context-menu__item--danger:hover {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}
.context-menu__divider {
  height: 1px;
  background: #e4e7ed;
  margin: 4px 0;
}
</style>
