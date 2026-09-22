<template>
  <el-dialog
    :model-value="visible"
    title="硬件数据采集配置"
    width="560px"
    destroy-on-close
    class="collect-settings-dialog"
    @close="emit('close')"
  >
    <div class="collect-body">
      <!-- 采集策略 -->
      <h4 class="collect-section__title">采集周期</h4>
      <el-form :model="form" label-width="70px" size="small" class="collect-strategy-grid">
        <el-form-item label="采集周期">
          <el-select v-model="form.pollInterval" style="width:120px">
            <el-option label="1 分钟" :value="60" />
            <el-option label="5 分钟" :value="300" />
            <el-option label="10 分钟" :value="600" />
            <el-option label="30 分钟" :value="1800" />
            <el-option label="1 小时" :value="3600" />
          </el-select>
        </el-form-item>
        <el-form-item label="超时时间">
          <el-input-number v-model="form.timeout" :min="1" :max="60" style="width:100px" />
          <span class="collect-unit">秒</span>
        </el-form-item>
        <el-form-item label="重试次数">
          <el-input-number v-model="form.retries" :min="0" :max="10" style="width:100px" />
        </el-form-item>
      </el-form>

      <!-- 监控项 -->
      <h4 class="collect-section__title">硬件监控项</h4>
      <el-checkbox-group v-model="form.monitorItems" class="collect-checkboxes">
        <el-checkbox label="cpu">CPU 使用率</el-checkbox>
        <el-checkbox label="memory">内存使用率</el-checkbox>
        <el-checkbox label="disk">磁盘使用率</el-checkbox>
        <el-checkbox label="temperature">温度</el-checkbox>
        <el-checkbox label="fan">风扇状态</el-checkbox>
        <el-checkbox label="power">电源状态</el-checkbox>
        <el-checkbox label="interface">接口状态</el-checkbox>
      </el-checkbox-group>

      <!-- 告警设置 -->
      <h4 class="collect-section__title">告警设置</h4>
      <div class="alarm-settings">
        <!-- CPU 使用率 -->
        <div class="alarm-item">
          <div class="alarm-item__row">
            <span class="alarm-item__label">CPU 使用率</span>
            <el-switch v-model="alarmForm.cpuEnabled" size="small" />
          </div>
          <div v-if="alarmForm.cpuEnabled" class="alarm-item__threshold">
            <span class="alarm-item__hint">触发阈值</span>
            <el-input-number v-model="alarmForm.cpuThreshold" :min="1" :max="100" size="small" style="width:100px" />
            <span class="alarm-item__unit">%</span>
          </div>
        </div>

        <!-- 内存使用率 -->
        <div class="alarm-item">
          <div class="alarm-item__row">
            <span class="alarm-item__label">内存使用率</span>
            <el-switch v-model="alarmForm.memoryEnabled" size="small" />
          </div>
          <div v-if="alarmForm.memoryEnabled" class="alarm-item__threshold">
            <span class="alarm-item__hint">触发阈值</span>
            <el-input-number v-model="alarmForm.memoryThreshold" :min="1" :max="100" size="small" style="width:100px" />
            <span class="alarm-item__unit">%</span>
          </div>
        </div>

        <!-- 磁盘使用率 -->
        <div class="alarm-item">
          <div class="alarm-item__row">
            <span class="alarm-item__label">磁盘使用率</span>
            <el-switch v-model="alarmForm.diskEnabled" size="small" />
          </div>
          <div v-if="alarmForm.diskEnabled" class="alarm-item__threshold">
            <span class="alarm-item__hint">触发阈值</span>
            <el-input-number v-model="alarmForm.diskThreshold" :min="1" :max="100" size="small" style="width:100px" />
            <span class="alarm-item__unit">%</span>
          </div>
        </div>

        <!-- 温度 -->
        <div class="alarm-item">
          <div class="alarm-item__row">
            <span class="alarm-item__label">温度</span>
            <el-switch v-model="alarmForm.temperatureEnabled" size="small" />
          </div>
          <div v-if="alarmForm.temperatureEnabled" class="alarm-item__threshold">
            <span class="alarm-item__hint">触发阈值</span>
            <el-input-number v-model="alarmForm.temperatureThreshold" :min="1" :max="120" size="small" style="width:100px" />
            <span class="alarm-item__unit">°C</span>
          </div>
        </div>

      </div>
    </div>

    <template #footer>
      <span class="snmp-link" @click="goSnmpConfig">前往SNMP凭证</span>
      <span class="footer-btns">
        <el-button @click="emit('close')">取消</el-button>
        <el-button type="primary" @click="handleSave">保存配置</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import {
  ElDialog, ElForm, ElFormItem, ElInputNumber,
  ElSelect, ElOption, ElCheckboxGroup, ElCheckbox, ElButton, ElMessage,
  ElSwitch,
} from 'element-plus';

defineOptions({ name: 'CollectSettingsDialog' });

defineProps<{ visible: boolean }>();
const emit = defineEmits<{ close: [] }>();

export interface CollectSettings {
  pollInterval: number;
  timeout: number;
  retries: number;
  monitorItems: string[];
}

/** 告警设置 */
export interface AlarmSettings {
  cpuEnabled: boolean;
  cpuThreshold: number;
  memoryEnabled: boolean;
  memoryThreshold: number;
  diskEnabled: boolean;
  diskThreshold: number;
  temperatureEnabled: boolean;
  temperatureThreshold: number;
}

const STORAGE_KEY = 'deviceOverview.collectSettings';
const ALARM_STORAGE_KEY = 'deviceOverview.alarmSettings';

function loadSettings(): CollectSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {
    pollInterval: 300,
    timeout: 5,
    retries: 3,
    monitorItems: ['cpu', 'memory', 'disk', 'temperature', 'fan', 'power', 'interface'],
  };
}

const form = reactive<CollectSettings>(loadSettings());

/** 告警设置默认值 */
function getDefaultAlarmSettings(): AlarmSettings {
  return {
    cpuEnabled: true,
    cpuThreshold: 85,
    memoryEnabled: true,
    memoryThreshold: 88,
    diskEnabled: true,
    diskThreshold: 85,
    temperatureEnabled: true,
    temperatureThreshold: 68,
  };
}

function loadAlarmSettings(): AlarmSettings {
  try {
    const raw = localStorage.getItem(ALARM_STORAGE_KEY);
    if (raw) return { ...getDefaultAlarmSettings(), ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return getDefaultAlarmSettings();
}

const alarmForm = reactive<AlarmSettings>(loadAlarmSettings());

function handleSave() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  localStorage.setItem(ALARM_STORAGE_KEY, JSON.stringify(alarmForm));
  ElMessage.success('采集配置已保存');
  emit('close');
}

function goSnmpConfig() {
  ElMessage.info('SNMP凭证页面跳转（占位）');
}
</script>

<style scoped>
.collect-body {
  max-height: 70vh;
  overflow-y: auto;
  padding-right: 4px;
}

.collect-section__title {
  font-size: 13px;
  font-weight: 600;
  color: #e6edf3;
  margin: 16px 0 10px;
  padding-bottom: 4px;
  border-bottom: 1px solid #21262d;
}
.collect-section__title:first-child { margin-top: 0; }

.collect-unit {
  font-size: 12px;
  color: #8b949e;
  margin-left: 6px;
}

.collect-strategy-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0 16px;
}

.collect-checkboxes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

/* ── 告警设置 ── */
.alarm-settings {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.alarm-item {
  display: flex;
  flex-direction: column;
  padding: 6px 10px;
  border-radius: 6px;
  background: #1c2128;
  border: 1px solid #21262d;
}

.alarm-item__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.alarm-item__label {
  font-size: 13px;
  color: #c9d1d9;
}

.alarm-item__threshold {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid #30363d;
}

.alarm-item__hint {
  font-size: 12px;
  color: #8b949e;
}

.alarm-item__unit {
  font-size: 12px;
  color: #8b949e;
}
</style>

<style>
html[data-theme='dark'] .collect-settings-dialog {
  background: #161b22 !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-dialog__header {
  background: #161b22 !important;
  border-bottom: 1px solid #21262d !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-dialog__title {
  color: #e6edf3 !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-dialog__body {
  background: #161b22 !important;
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-dialog__footer {
  background: #161b22 !important;
  border-top: 1px solid #21262d !important;
  display: flex !important;
  justify-content: space-between !important;
  align-items: center !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-dialog__headerbtn .el-dialog__close {
  color: #8b949e !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-form-item__label {
  color: #8b949e !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-input__wrapper {
  background: #1c2128 !important;
  box-shadow: 0 0 0 1px #30363d inset !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-input__inner {
  color: #c9d1d9 !important;
}
html[data-theme='dark'] .collect-settings-dialog .el-checkbox__label {
  color: #c9d1d9 !important;
}

/* SNMP 凭证跳转链接 */
.snmp-link {
  font-size: 12px;
  color: #3fb950;
  cursor: pointer;
  user-select: none;
}
.snmp-link:hover {
  color: #56d364;
}
.footer-btns {
  display: flex;
  gap: 8px;
}
</style>
