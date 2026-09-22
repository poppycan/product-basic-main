<script setup lang="ts">
import { computed, inject, reactive, ref, watch, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElButton, ElDialog, ElForm, ElFormItem, ElIcon, ElInput, ElInputNumber, ElMessage, ElMessageBox, ElRadio, ElRadioGroup, ElSwitch, ElTag, ElUpload } from 'element-plus';
import { InfoFilled, Refresh } from '@element-plus/icons-vue';
import TableSortSettingPopover from '@/components/TableSortSettingPopover.vue';
import { useTableSortSettings } from '@/composables/useTableSortSettings';
import PolicyConfigOverviewCard from '@/components/PolicyConfigOverviewCard.vue';
import ConfigOverviewDetailDialog from '@/components/ConfigOverviewDetailDialog.vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DeviceManagementHeaderActions from '@/components/DeviceManagementHeaderActions.vue';
import PageDocDialog from '@/components/PageDocDialog.vue';
import {
  BACKUP_DEVICE_ID_MAP,
  computeConfigScore,
  getConfigOverviewDevices,
  getDefaultConfigScoreSettings,
  SECURITY_POLICY_DEVICE_ID_MAP,
} from '@/api/mock/config-overview';
import type { ConfigScoreSettings, DeviceConfigOverview } from '@/types/config-overview';

defineOptions({ name: 'DeviceManagementDeviceOverview' });

const router = useRouter();

/* ── 页面说明（顶部按钮行：PRD查看 / 研发任务清单） ── */
const pageDocTopActions = [
  {
    key: 'device-management-device-overview-prd',
    label: 'PRD查看',
    docUrl: '/docs/pages/device-management-device-overview-prd.md',
    subDialogTitle: 'PRD查看',
  },
  {
    key: 'device-management-device-overview-dev-tasks',
    label: '研发任务清单',
    docUrl: '/docs/pages/device-management-device-overview-dev-tasks.md',
    subDialogTitle: '研发任务清单',
  },
];

/* ── 评分设置触发（父级页面管理下拉 → inject） ── */
const configScoreSettingsTrigger = inject<Ref<number>>('configScoreSettingsTrigger', ref(0));

/* ── 数据 ── */
const settings = ref<ConfigScoreSettings>(getDefaultConfigScoreSettings());
const devices = computed(() => getConfigOverviewDevices(settings.value));

/* ── 过滤与排序 ── */
const filter = reactive({
  keyword: '',
});

/** 设备类型自定义排序：降序 防火墙 → 路由交换 → 负载均衡；升序反之 */
const DEVICE_TYPE_ORDER: Record<string, number> = {
  firewall: 2,
  'router-switch': 1,
  'load-balancer': 0,
  other: -1,
};

const sortSettings = reactive(
  useTableSortSettings({
    storageKey: 'deviceManagementDeviceOverview.sortSettings',
    columnDefs: () => [],
    extraSortFields: [
      { key: 'lastCollectTime', label: '采集时间', type: 'time' },
      { key: 'lastParseTime', label: '解析时间', type: 'time' },
      { key: 'deviceType', label: '设备类型', type: 'number' },
    ],
  }),
);

/* ── 统计过滤标签 ── */
const statusFilter = ref<'all' | 'normal' | 'abnormal' | 'backupDisabled' | 'backupEnabled'>('all');

const statusChips = computed(() => [
  { key: 'all' as const, label: '总设备', type: 'primary' as const, count: devices.value.length },
  { key: 'normal' as const, label: '正常设备', type: 'success' as const, count: devices.value.filter((d) => !d.abnormal).length },
  { key: 'abnormal' as const, label: '异常设备', type: 'danger' as const, count: devices.value.filter((d) => d.abnormal).length },
  { key: 'backupDisabled' as const, label: '停用备份', type: 'info' as const, count: devices.value.filter((d) => !d.backupEnabled).length },
  { key: 'backupEnabled' as const, label: '启用备份', type: 'primary' as const, count: devices.value.filter((d) => d.backupEnabled).length },
]);

const filteredDevices = computed(() =>
  devices.value.filter((d) => {
    if (statusFilter.value === 'normal' && d.abnormal) return false;
    if (statusFilter.value === 'abnormal' && !d.abnormal) return false;
    if (statusFilter.value === 'backupDisabled' && d.backupEnabled) return false;
    if (statusFilter.value === 'backupEnabled' && !d.backupEnabled) return false;
    if (filter.keyword.trim()) {
      const kw = filter.keyword.trim().toLowerCase();
      if (!d.deviceName.toLowerCase().includes(kw) && !d.deviceIp.toLowerCase().includes(kw)) return false;
    }
    return true;
  }),
);

const sortedDevices = computed(() => {
  const list = [...filteredDevices.value];
  const key = sortSettings.sortField;
  const order = sortSettings.sortOrder;
  if (!key) return list;
  const getVal = (d: DeviceConfigOverview): unknown => {
    if (key === 'deviceType') return DEVICE_TYPE_ORDER[d.deviceType] ?? -1;
    const raw = (d as unknown as Record<string, unknown>)[key];
    return raw === '—' ? null : raw;
  };
  list.sort((a, b) => {
    const va = getVal(a);
    const vb = getVal(b);
    const isNullA = va === null || va === undefined || va === '';
    const isNullB = vb === null || vb === undefined || vb === '';
    if (isNullA && isNullB) return 0;
    if (isNullA) return 1;
    if (isNullB) return -1;
    const numA = Number(va);
    const numB = Number(vb);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      return order === 'asc' ? numA - numB : numB - numA;
    }
    const strA = String(va ?? '');
    const strB = String(vb ?? '');
    return order === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
  });
  return list;
});

/* ── 统计全展示（默认关闭；开启后每张卡片展示全部统计块） ── */
const showAllStats = ref(false);

/* ── 跳转 ── */
function navigateObject(payload: { deviceId: string; tab: string }) {
  void router.push({ path: '/device-management/device-config', query: { deviceId: payload.deviceId, tab: payload.tab } });
}
function navigateSecurityPolicy(deviceId: string) {
  const target = SECURITY_POLICY_DEVICE_ID_MAP[deviceId];
  void router.push({ path: '/policy-analysis/security-policy', query: target ? { deviceId: target } : {} });
}
function navigatePolicy(payload: { deviceId: string; tab: string }) {
  void router.push({ path: '/device-management/device-config', query: { deviceId: payload.deviceId, tab: payload.tab } });
}
function navigateBackup(deviceId: string) {
  const target = BACKUP_DEVICE_ID_MAP[deviceId];
  void router.push({ path: '/device-config-backup', query: target ? { deviceId: target } : {} });
}

/* ── 卡片点击：跳转设备配置页（不传 tab，默认选该设备类型第一个 Tab） ── */
function navigateToDeviceConfig(deviceId: string) {
  void router.push({ path: '/device-management/device-config', query: { deviceId } });
}

/* ── 重新采集 ── */
function handleReCollect() {
  const importDevices = devices.value.filter((d) => d.fetchMode === 'config-import');
  if (importDevices.length) {
    ElMessageBox.alert(
      `"配置导入"获取设备${importDevices.length}台，不支持该操作，请手动上传配置文件，该操作将自动忽略这些设备`,
      '提示',
      { confirmButtonText: '知道了' },
    );
    return;
  }
  ElMessage.success('已触发全部设备重新采集');
}

/* ── 编辑设备 ── */
const editVisible = ref(false);
const editDevice = ref<DeviceConfigOverview | null>(null);
const editForm = reactive({ name: '', ip: '' });
function openEdit(device: DeviceConfigOverview) {
  editDevice.value = device;
  editForm.name = device.deviceName;
  editForm.ip = device.deviceIp;
  editVisible.value = true;
}
function saveEdit() {
  ElMessage.success('设备信息已更新');
  editVisible.value = false;
}

/* ── 设备明细 ── */
const detailVisible = ref(false);
const detailDevice = ref<DeviceConfigOverview | null>(null);
function openDetail(device: DeviceConfigOverview) {
  detailDevice.value = device;
  detailVisible.value = true;
}

/* ── 删除设备 ── */
function handleDelete(device: DeviceConfigOverview) {
  ElMessageBox.confirm(
    `删除设备「${device.deviceName}」后，将无法查看其配置概览信息，且可能影响关联的策略分析与备份数据，此操作不可恢复。`,
    '删除设备',
    { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
  )
    .then(() => ElMessage.success('设备已删除'))
    .catch(() => {});
}

/* ── 更新配置 ── */
const updateVisible = ref(false);
const updateDevice = ref<DeviceConfigOverview | null>(null);
const updateMode = ref<'direct' | 'import'>('direct');
function openUpdate(device: DeviceConfigOverview) {
  updateDevice.value = device;
  updateMode.value = device.fetchMode === 'config-import' ? 'import' : 'direct';
  updateVisible.value = true;
}
function submitUpdate() {
  ElMessage.success('更新配置成功');
  updateVisible.value = false;
}

/* ── 评分设置弹窗 ── */
const scoreSettingsVisible = ref(false);
const scoreDraft = ref<ConfigScoreSettings>(getDefaultConfigScoreSettings());

interface DeductItemDef {
  key: 'emptyObject' | 'unreferencedObject' | 'parseFail' | 'backupDisabled' | 'expiredTimeObject' | 'complianceAbnormal';
  label: string;
  scope: string;
}

const DEDUCT_ITEM_DEFS: DeductItemDef[] = [
  { key: 'emptyObject', label: '空对象', scope: '通用' },
  { key: 'unreferencedObject', label: '未引用对象', scope: '通用' },
  { key: 'parseFail', label: '解析失败', scope: '通用' },
  { key: 'backupDisabled', label: '备份未启用', scope: '通用' },
  { key: 'expiredTimeObject', label: '过期时间对象', scope: '防火墙' },
  { key: 'complianceAbnormal', label: '合规异常/违规', scope: '防火墙' },
];

function openScoreSettings() {
  scoreDraft.value = JSON.parse(JSON.stringify(settings.value));
  scoreSettingsVisible.value = true;
}

function restoreDefaultScoreSettings() {
  scoreDraft.value = getDefaultConfigScoreSettings();
}

function saveScoreSettings() {
  settings.value = JSON.parse(JSON.stringify(scoreDraft.value));
  scoreSettingsVisible.value = false;
  ElMessage.success('评分设置已生效');
}

const previewResult = computed(() => {
  const fw = devices.value.find((d) => d.deviceType === 'firewall');
  if (!fw) return null;
  return computeConfigScore(fw.scoreInput, scoreDraft.value, fw.deviceType);
});

watch(configScoreSettingsTrigger, () => {
  openScoreSettings();
});
</script>

<template>
  <section class="device-management-device-overview-page">
    <PageHeader title="设备概览" subtitle="全局设备配置解析与备份状态总览" variant="simple">
      <template #actions>
        <div class="device-management-device-overview-page__header-actions">
          <DeviceManagementHeaderActions />
          <PageDocDialog
            doc-url="/docs/pages/device-management-device-overview.md"
            business-short-name="设备概览"
            tooltip-text="页面说明"
            aria-label="页面说明"
            :trigger-icon="InfoFilled"
            :top-actions="pageDocTopActions"
          />
        </div>
      </template>
    </PageHeader>

    <PageContent class="device-management-device-overview-page__content">
      <div class="pco-page">
    <!-- 过滤条 -->
    <div class="pco-filters">
      <div class="pco-stat-chips">
        <ElTag
          v-for="chip in statusChips"
          :key="chip.key"
          size="small"
          class="stat-chip"
          :type="statusFilter === chip.key ? chip.type : 'info'"
          :effect="statusFilter === chip.key ? 'dark' : 'plain'"
          @click="statusFilter = chip.key"
        >
          {{ chip.label }}({{ chip.count }})
        </ElTag>
      </div>
      <span class="pco-filters__spacer" />
      <ElInput v-model="filter.keyword" clearable placeholder="关键字" class="pco-filters__item" />
      <span class="pco-filters__toggle">
        <span>统计全展示</span>
        <ElSwitch v-model="showAllStats" />
      </span>
      <span class="pco-recollect" title="重新采集" @click="handleReCollect">
        <ElIcon :size="16"><Refresh /></ElIcon>
      </span>
      <TableSortSettingPopover :api="sortSettings" />
    </div>

    <!-- 卡片网格 -->
    <div v-if="sortedDevices.length" class="pco-grid">
      <PolicyConfigOverviewCard
        v-for="device in sortedDevices"
        :key="device.deviceId"
        :device="device"
        :show-all-stats="showAllStats"
        @navigate-object="navigateObject"
        @navigate-security-policy="navigateSecurityPolicy"
        @navigate-policy="navigatePolicy"
        @navigate-backup="navigateBackup"
        @navigate-config="navigateToDeviceConfig"
        @edit="openEdit"
        @detail="openDetail"
        @update="openUpdate"
        @delete="handleDelete"
      />
    </div>
    <el-empty v-else description="没有匹配的设备" :image-size="100" />

    <!-- 编辑设备弹窗 -->
    <ElDialog v-model="editVisible" title="编辑设备" width="480px">
      <ElForm v-if="editDevice" label-width="88px">
        <ElFormItem label="设备名称">
          <ElInput v-model="editForm.name" />
        </ElFormItem>
        <ElFormItem label="管理IP">
          <ElInput v-model="editForm.ip" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="editVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveEdit">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 设备明细弹窗 -->
    <ConfigOverviewDetailDialog
      :visible="detailVisible"
      :device="detailDevice"
      @close="detailVisible = false"
      @navigate-object="navigateObject"
      @navigate-security-policy="navigateSecurityPolicy"
      @navigate-policy="navigatePolicy"
      @navigate-backup="navigateBackup"
    />

    <!-- 更新配置弹窗 -->
    <ElDialog v-model="updateVisible" title="更新配置" width="520px" :close-on-click-modal="false">
      <div v-if="updateDevice" class="pco-update">
        <div class="pco-update__info">
          <div><span>设备名称</span>{{ updateDevice.deviceName }}</div>
          <div><span>设备 IP</span>{{ updateDevice.deviceIp }}</div>
          <div><span>当前获取方式</span>{{ updateDevice.fetchModeLabel }}</div>
        </div>
        <ElForm label-width="100px">
          <ElFormItem label="更新方式">
            <ElRadioGroup v-model="updateMode" :disabled="updateDevice.fetchMode === 'config-import'">
              <ElRadio value="direct">直接获取</ElRadio>
              <ElRadio value="import">配置导入</ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem v-if="updateMode === 'import'" label="策略文件">
            <ElUpload action="#" :auto-upload="false">
              <ElButton size="small">选择文件</ElButton>
            </ElUpload>
          </ElFormItem>
        </ElForm>
      </div>
      <template #footer>
        <ElButton @click="updateVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitUpdate">确定</ElButton>
      </template>
    </ElDialog>

    <!-- 评分设置弹窗 -->
    <ElDialog v-model="scoreSettingsVisible" title="设备配置评分设置" width="680px">
      <div class="pco-score-settings">
        <div class="pco-score-settings__title">扣分规则（满分 100，按异常项扣分）</div>
        <div class="pco-score-settings__table">
          <div class="pco-score-settings__row pco-score-settings__row--head">
            <span class="pco-score-settings__col pco-score-settings__col--label">扣分项</span>
            <span class="pco-score-settings__col">适用范围</span>
            <span class="pco-score-settings__col">启用</span>
            <span class="pco-score-settings__col">扣分</span>
            <span class="pco-score-settings__col">单类上限</span>
          </div>
          <div v-for="def in DEDUCT_ITEM_DEFS" :key="def.key" class="pco-score-settings__row">
            <span class="pco-score-settings__col pco-score-settings__col--label">{{ def.label }}</span>
            <span class="pco-score-settings__col">{{ def.scope }}</span>
            <span class="pco-score-settings__col">
              <ElSwitch v-model="scoreDraft[def.key].enabled" />
            </span>
            <span class="pco-score-settings__col">
              <ElInputNumber v-model="scoreDraft[def.key].deduct" :min="0" :max="100" size="small" />
            </span>
            <span class="pco-score-settings__col">
              <ElInputNumber v-model="scoreDraft[def.key].cap" :min="0" :max="100" size="small" />
            </span>
          </div>
        </div>

        <div class="pco-score-settings__title">安全策略健康（按占比分档，仅防火墙）</div>
        <div class="pco-score-settings__table">
          <div class="pco-score-settings__row pco-score-settings__row--head">
            <span class="pco-score-settings__col pco-score-settings__col--label">标准</span>
            <span class="pco-score-settings__col">低 &lt;10%</span>
            <span class="pco-score-settings__col">中 10%~30%</span>
            <span class="pco-score-settings__col">高 ≥30%</span>
          </div>
          <div class="pco-score-settings__row">
            <span class="pco-score-settings__col pco-score-settings__col--label">待优化策略</span>
            <span class="pco-score-settings__col"><ElInputNumber v-model="scoreDraft.optimizePolicy.low" :min="0" :max="100" size="small" /></span>
            <span class="pco-score-settings__col"><ElInputNumber v-model="scoreDraft.optimizePolicy.mid" :min="0" :max="100" size="small" /></span>
            <span class="pco-score-settings__col"><ElInputNumber v-model="scoreDraft.optimizePolicy.high" :min="0" :max="100" size="small" /></span>
          </div>
          <div class="pco-score-settings__row">
            <span class="pco-score-settings__col pco-score-settings__col--label">僵尸策略</span>
            <span class="pco-score-settings__col"><ElInputNumber v-model="scoreDraft.zombiePolicy.low" :min="0" :max="100" size="small" /></span>
            <span class="pco-score-settings__col"><ElInputNumber v-model="scoreDraft.zombiePolicy.mid" :min="0" :max="100" size="small" /></span>
            <span class="pco-score-settings__col"><ElInputNumber v-model="scoreDraft.zombiePolicy.high" :min="0" :max="100" size="small" /></span>
          </div>
        </div>

        <div class="pco-score-settings__title">等级阈值</div>
        <div class="pco-score-settings__thresholds">
          <span>优秀 ≥ <ElInputNumber v-model="scoreDraft.thresholds.excellent" :min="0" :max="100" size="small" /></span>
          <span>良好 ≥ <ElInputNumber v-model="scoreDraft.thresholds.good" :min="0" :max="100" size="small" /></span>
          <span>一般 ≥ <ElInputNumber v-model="scoreDraft.thresholds.fair" :min="0" :max="100" size="small" /></span>
        </div>

        <div v-if="previewResult && previewResult.score !== null" class="pco-score-settings__preview">
          实时预览：示例防火墙 {{ previewResult.score }} 分（{{ previewResult.level }}）
        </div>
      </div>
      <template #footer>
        <ElButton @click="restoreDefaultScoreSettings">恢复默认</ElButton>
        <ElButton @click="scoreSettingsVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveScoreSettings">保存</ElButton>
      </template>
    </ElDialog>
      </div>
    </PageContent>
  </section>
</template>

<style scoped>
.device-management-device-overview-page {
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.device-management-device-overview-page__content {
  flex: 1;
  min-height: 0;
}
.device-management-device-overview-page__header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.pco-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}
.pco-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--color-background-soft);
  border-radius: 8px;
  padding: 12px 14px;
}
.pco-stat-chips {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.pco-stat-chips .stat-chip {
  cursor: pointer;
}
.pco-filters__item {
  width: 160px;
}
.pco-filters__toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.pco-filters__spacer {
  flex: 1;
}
.pco-recollect {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
}
.pco-recollect:hover {
  color: var(--el-color-primary);
}
.pco-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 14px;
  overflow-y: auto;
}
.pco-update__info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--el-text-color-primary);
}
.pco-update__info span {
  display: inline-block;
  width: 100px;
  color: var(--el-text-color-secondary);
}

.pco-score-settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pco-score-settings__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.pco-score-settings__table {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
}
.pco-score-settings__row {
  display: grid;
  grid-template-columns: 1.6fr 1fr 0.8fr 1fr 1fr;
  align-items: center;
  padding: 6px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
.pco-score-settings__row:last-child {
  border-bottom: none;
}
.pco-score-settings__row--head {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.pco-score-settings__row .pco-score-settings__row--head {
  grid-template-columns: 1.6fr 1fr 0.8fr 1fr 1fr;
}
.pco-score-settings__col {
  display: flex;
  align-items: center;
}
.pco-score-settings__col--label {
  font-weight: 500;
}
.pco-score-settings__thresholds {
  display: flex;
  gap: 20px;
  align-items: center;
  font-size: 13px;
}
.pco-score-settings__preview {
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 13px;
}
</style>
