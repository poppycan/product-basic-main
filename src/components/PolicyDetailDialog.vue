<script setup lang="ts">
/**
 * 策略明细弹窗 — 共享组件（安全策略页 & 命中分析页共用）
 */
import { computed } from 'vue';
import {
  ElDialog,
  ElIcon,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';
import {
  CircleCheckFilled,
  CircleCloseFilled,
  Edit,
  InfoFilled,
} from '@element-plus/icons-vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import type { PolicyRow } from '@/types/security-policy';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    row: PolicyRow | null;
  }>(),
  { modelValue: false, row: null },
);

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'optimizeOpen': [row: PolicyRow, type?: string];
  'archiveEdit': [row: PolicyRow];
  'gotoSecPolicy': [name: string];
  'gotoNatPolicy': [name?: string];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
});

const detailMaximized = computed({
  get: () => true,
  set: () => {},
});

// ---------- 引用页面函数 ----------
function gotoSecPolicy(name: string) {
  emit('gotoSecPolicy', name);
}
function gotoNatPolicy(name?: string) {
  emit('gotoNatPolicy', name);
}
function openOptimizeDialog(row: PolicyRow, tag?: string) {
  emit('optimizeOpen', row, tag);
}
function openArchiveEdit(row: PolicyRow) {
  emit('archiveEdit', row);
}

// ---------- 优化标签 ----------
function optimizeTagsDisplay(row: PolicyRow): string[] {
  const lifecycle = (row.lifecycleFlags || [])
    .map((k) => k);
  const risk = (row.riskFlags || [])
    .map((k) => k);
  const quality = (row.qualityFlags || [])
    .map((k) => k);
  return [...lifecycle, ...risk, ...quality];
}

// ---------- 档案解析 ----------
function parseArchive(archive: string) {
  const s = (archive || '').split('｜');
  if (s.length >= 7) {
    return {
      businessTags: s[0] ? s[0].split(',').map((t) => t.trim()).filter(Boolean) : [],
      business: s[1] || '',
      purpose: s[2] || '',
      applicant: s[3] || '',
      owner: s[4] || '',
      ticket: s[5] || '',
      executorDate: s[6] || '',
    };
  }
  return {
    businessTags: [] as string[],
    business: s[0] || '',
    purpose: s[1] || '',
    applicant: s[2] || '',
    owner: s[3] || '',
    ticket: s[4] || '',
    executorDate: s[5] || '',
  };
}

// ---------- 计算属性 ----------
const d = computed(() => props.row);

const detailServiceList = computed(() => {
  const row = d.value;
  if (!row) return [];
  return (row.service || []).map((svc) => {
    const details = row.serviceObjectDetails?.[svc];
    let protocol = '';
    let dstPort = '';
    if (details && details.length > 0) {
      // 取第一条明细解析协议/端口
      const first = details[0]!;
      const parts = first.split('_');
      protocol = parts[0] || '';
      dstPort = parts[1] || '';
    }
    return {
      serviceName: svc,
      srcPort: '',
      dstIp: '',
      dstPort,
      protocol: protocol || svc,
      vsys: '-',
      icmpType: '',
      icmpCode: '',
      protocolNo: '',
    };
  });
});

const detailRefObjects = computed(() => {
  const row = d.value;
  if (!row) return [];
  const result: { type: string; name: string; members: string; excluded: string; secPolicy: string; natPolicy: string; isReferenced: string; isEmptyObject: string; source: string }[] = [];
  for (const ip of row.srcIp || []) {
    const objIps = row.srcIpObjectIps?.[ip];
    result.push({
      type: '地址', name: ip,
      members: objIps?.join('，') || ip, excluded: '-',
      secPolicy: '-', natPolicy: '-',
      isReferenced: '是', isEmptyObject: '否',
      source: objIps ? `object-group ip address ${ip}\n  ${objIps.map((o) => `network ${o}`).join('\n  ')}` : ip,
    });
  }
  for (const ip of row.dstIp || []) {
    const objIps = row.dstIpObjectIps?.[ip];
    result.push({
      type: '地址', name: ip,
      members: objIps?.join('，') || ip, excluded: '-',
      secPolicy: '-', natPolicy: '-',
      isReferenced: '是', isEmptyObject: '否',
      source: objIps ? `object-group ip address ${ip}\n  ${objIps.map((o) => `network ${o}`).join('\n  ')}` : ip,
    });
  }
  for (const svc of row.service || []) {
    const details = row.serviceObjectDetails?.[svc];
    const membersStr = details?.join('，') || svc;
    const sourceStr = details?.length ? `service-group ${svc}\n  ${details.join('\n  ')}` : svc;
    result.push({
      type: '服务', name: svc,
      members: membersStr, excluded: '-',
      secPolicy: '-', natPolicy: '-',
      isReferenced: '是', isEmptyObject: '否',
      source: sourceStr,
    });
  }
  // 应用（与域名互斥）
  for (const app of row.appNames || []) {
    result.push({
      type: '应用', name: app,
      members: app, excluded: '-',
      secPolicy: '-', natPolicy: '-',
      isReferenced: '是', isEmptyObject: '否',
      source: app,
    });
  }
  // 域名（与应用互斥）
  for (const domain of row.domainNames || []) {
    result.push({
      type: '域名', name: domain,
      members: domain, excluded: '-',
      secPolicy: '-', natPolicy: '-',
      isReferenced: '是', isEmptyObject: '否',
      source: domain,
    });
  }
  return result;
});

const detailSnatList = computed(() => {
  const row = d.value;
  if (!row) return [];
  return (row.snatRules || []).map((r) => ({
    fromIp: r.fromIp, toIp: r.toIp,
    valid: r.valid, ruleName: r.ruleName,
    ruleSource: `nat source ${r.ruleName}\n  ${r.fromIp} to ${r.toIp}`,
  }));
});

const detailDnatList = computed(() => {
  const row = d.value;
  if (!row) return [];
  return (row.dnatRules || []).map((r) => ({
    fromIp: r.fromIp, toIp: r.toIp,
    fromPort: '', toPort: '',
    valid: r.valid, ruleName: r.ruleName,
    ruleSource: `nat destination ${r.ruleName}\n  ${r.fromIp} to ${r.toIp}`,
  }));
});

const detailAccessList = [
  { srcIp: '192.168.1.5', natSrcIp: '110.1.1.1', dstIp: '10.0.0.5', transformDest: '172.168.8.12:80', dstPort: '80', protocol: 'TCP', firstTime: '2026-03-06 11:10', lastTime: '2026-03-07 12:10', count: 22, firstLink: '专线001' },
  { srcIp: '192.168.1.6', natSrcIp: '-', dstIp: '10.0.0.6', transformDest: '10.0.0.6', dstPort: '443', protocol: 'TCP', firstTime: '2026-03-05 09:00', lastTime: '2026-03-07 14:30', count: 15, firstLink: '专线002' },
];

const detailHitInfo = computed(() => {
  const row = d.value;
  if (!row) return [];
  return [
    { label: '策略', percentage: row.hitPolicyRate ?? 0, count: row.hitCount ?? 0 },
    { label: '服务', percentage: row.hitSvcRate ?? 0, count: 0 },
    { label: '端口', percentage: 0, count: 0 },
    { label: '源IP', percentage: row.hitSrcRate ?? 0, count: 0 },
    { label: '目的IP', percentage: row.hitDstRate ?? 0, count: 0 },
  ];
});

const detailSourceData = computed(() => {
  const row = d.value;
  if (!row) return '';
  const lines: string[] = [];
  lines.push(`rule id ${row.id || '-'}`);
  lines.push(`action ${row.action === 'allow' ? 'permit' : 'deny'}`);
  if (row.srcZone) lines.push(`src-zone "${row.srcZone}"`);
  if (row.dstZone) lines.push(`dst-zone "${row.dstZone}"`);
  for (const ip of row.srcIp || []) {
    if (ip.includes('/') || ip.includes('.')) lines.push(`src-ip ${ip}`);
    else lines.push(`src-addr "${ip}"`);
  }
  for (const ip of row.dstIp || []) {
    if (ip.includes('/') || ip.includes('.')) lines.push(`dst-ip ${ip}`);
    else lines.push(`dst-addr "${ip}"`);
  }
  for (const svc of row.service || []) lines.push(`service "${svc}"`);
  if (row.name) lines.push(`name "${row.name}"`);
  return lines.join('\n');
});

const detailArchiveInfo = computed(() => {
  return parseArchive(d.value?.archive || '');
});

const detailValidSrcIpList = computed(() => {
  return d.value?.srcIp || [];
});
const detailValidDstIpList = computed(() => {
  return d.value?.dstIp || [];
});
</script>

<template>
  <ElDialog
    :model-value="visible"
    title="明细"
    :width="detailMaximized ? '100%' : '960px'"
    :fullscreen="detailMaximized"
    class="policy-detail-dialog"
    :close-on-click-modal="true"
    @update:model-value="visible = $event"
  >
    <template #header="{ titleId, titleClass }">
      <div class="policy-detail-header-simple">
        <span :id="titleId" :class="titleClass">明细</span>
        <div class="policy-detail-header-actions">
          <DialogPrototypeDoc
            doc-key="policy-analysis-security-policy-detail"
            business-short-name="安全策略"
            tooltip-text="页面说明"
          />
        </div>
      </div>
    </template>
    <div v-if="d" class="policy-detail-body">
      <div class="policy-detail-content">
        <!-- Row 1: 合并方框（基础信息 + 有效IP + 档案） -->
        <div class="policy-detail-row">
          <div class="policy-detail-section full-width merged-main-box">
            <div class="merged-top-row">
              <div class="merged-left-col">
                <div class="section-title">基础信息</div>
                <div class="base-info-grid-6col">
                  <span class="info-k">ID</span><span class="info-v">{{ d.id || '-' }}</span><span class="info-k">名称</span><span class="info-v">{{ d.name || '-' }}</span><span class="info-k">源区域</span><span class="info-v">{{ d.srcZone || '-' }}</span><span class="info-k">目的区域</span><span class="info-v">{{ d.dstZone || '-' }}</span>
                  <span class="info-k">动作</span><span class="info-v"><ElIcon v-if="d.action === 'allow'" class="action-icon--on"><CircleCheckFilled /></ElIcon><ElIcon v-else class="action-icon--off"><CircleCloseFilled /></ElIcon>{{ d.action === 'allow' ? '允许' : '拒绝' }}</span><span class="info-k">优先级</span><span class="info-v">{{ d.priority ?? '-' }}</span><span class="info-k">状态</span><span class="info-v"><ElTag v-if="d.enabled" size="small" type="success" effect="plain">启用</ElTag><ElTag v-else size="small" type="danger" effect="plain">停用</ElTag></span><span class="info-k">防火墙</span><span class="info-v">{{ d.deviceName || '-' }}</span>
                  <span class="info-k">日志启用</span><span class="info-v"><ElIcon v-if="d.logEnabled" class="action-icon--on"><CircleCheckFilled /></ElIcon><ElIcon v-else class="action-icon--off"><CircleCloseFilled /></ElIcon>{{ d.logEnabled ? '启用' : '未启用' }}</span><span class="info-k"></span><span class="info-v"></span><span class="info-k"></span><span class="info-v"></span>
                  <div class="info-full-row-6col"><span class="info-k">源</span><span class="info-v">{{ (d.srcIp && d.srcIp.length) ? d.srcIp.join('，') : '-' }}</span></div>
                  <div class="info-full-row-6col"><span class="info-k">目的</span><span class="info-v">{{ (d.dstIp && d.dstIp.length) ? d.dstIp.join('，') : '-' }}</span></div>
                  <div class="info-full-row-6col"><span class="info-k">服务</span><span class="info-v">{{ (d.service && d.service.length) ? d.service.join('，') : '-' }}</span></div>
                  <div class="info-full-row-6col"><span class="info-k">优化类型</span><span class="info-v"><template v-if="optimizeTagsDisplay(d).length > 0"><span v-for="(tag, idx) in optimizeTagsDisplay(d)" :key="idx" class="optimize-type-link" @click="openOptimizeDialog(d, tag)">{{ tag }}<template v-if="idx < optimizeTagsDisplay(d).length - 1">，</template></span></template><span v-else>-</span></span></div>
                </div>
              </div>
              <div class="merged-col-divider"></div>
              <div class="merged-right-col">
                <div class="section-title-row">
                  <span class="section-title">有效IP</span>
                  <ElTooltip placement="top" effect="dark" popper-class="valid-ip-tooltip-popper">
                    <template #content>
                      <span class="valid-ip-tooltip-text">1、源区域与源IP交叉部分为有效源IP<br />2、目的区域与目的IP交叉部分为有效目的IP</span>
                    </template>
                    <ElIcon class="valid-ip-tip"><InfoFilled /></ElIcon>
                  </ElTooltip>
                </div>
                <div class="valid-ip-multiline">
                  <div class="valid-ip-multiline-col">
                    <span class="info-k">有效源IP</span>
                    <div class="valid-ip-list">
                      <div v-for="(ip, idx) in detailValidSrcIpList" :key="'src-'+idx" class="valid-ip-item">{{ ip }}</div>
                      <div v-if="!detailValidSrcIpList.length" class="valid-ip-item">-</div>
                    </div>
                  </div>
                  <div class="valid-ip-multiline-col">
                    <span class="info-k">有效目的IP</span>
                    <div class="valid-ip-list">
                      <div v-for="(ip, idx) in detailValidDstIpList" :key="'dst-'+idx" class="valid-ip-item">{{ ip }}</div>
                      <div v-if="!detailValidDstIpList.length" class="valid-ip-item">-</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="merged-mid-divider"></div>
            <div class="merged-bottom-row">
              <div class="section-title-row">
                <span class="section-title">档案</span>
                <ElTooltip content="编辑档案" placement="top">
                  <ElIcon class="archive-edit-icon" @click="openArchiveEdit(d)"><Edit /></ElIcon>
                </ElTooltip>
              </div>
              <div class="archive-grid-3col archive-grid-3col--wide">
                <span class="info-k">业务标签</span><span class="info-v">{{ detailArchiveInfo.businessTags.length ? detailArchiveInfo.businessTags.join('，') : '-' }}</span><span class="info-k">业务系统</span><span class="info-v">{{ detailArchiveInfo.business || '-' }}</span><span class="info-k">用途</span><span class="info-v">{{ detailArchiveInfo.purpose || '-' }}</span>
                <span class="info-k">申请人</span><span class="info-v">{{ detailArchiveInfo.applicant || '-' }}</span><span class="info-k">负责人</span><span class="info-v">{{ detailArchiveInfo.owner || '-' }}</span><span class="info-k">工单号</span><span class="info-v">{{ detailArchiveInfo.ticket || '-' }}</span>
                <span class="info-k">执行人/日期</span><span class="info-v">{{ detailArchiveInfo.executorDate || '-' }}</span><span class="info-k">专线</span><span class="info-v">{{ (d.lines && d.lines.length) ? d.lines.join('，') : '-' }}</span><span class="info-k">策略组</span><span class="info-v">{{ d.policyGroupTitle || '-' }}</span>
              </div>
            </div>
          </div>
        </div>
        <!-- Row 2: 源数据 + 服务信息 -->
        <div class="policy-detail-row">
          <div class="policy-detail-section">
            <div class="section-title">源数据</div>
            <div class="detail-source-data-wrap">
              <pre class="detail-source-pre">{{ detailSourceData }}</pre>
            </div>
          </div>
          <div class="policy-detail-section">
            <div class="section-title">服务信息</div>
            <div class="detail-table-wrap">
              <ElTable :data="detailServiceList" border size="small" max-height="200">
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="serviceName" label="服务名称" min-width="100" />
                <ElTableColumn prop="srcPort" label="源端口" width="80" />
                <ElTableColumn prop="dstIp" label="目的IP" min-width="120" />
                <ElTableColumn prop="dstPort" label="目的端口" width="90" />
                <ElTableColumn prop="protocol" label="协议" width="80" />
                <ElTableColumn prop="vsys" label="虚系统" width="80" />
                <ElTableColumn prop="icmpType" label="ICMP类型" width="90" />
                <ElTableColumn prop="icmpCode" label="ICMP编号" width="90" />
                <ElTableColumn prop="protocolNo" label="协议号" width="80" />
                <template #empty><div class="table-empty">当前页没有数据</div></template>
              </ElTable>
            </div>
          </div>
        </div>
        <!-- Row 3: 引用对象（全宽） -->
        <div class="policy-detail-row">
          <div class="policy-detail-section full-width">
            <div class="section-title">引用对象</div>
            <div class="detail-table-wrap">
              <ElTable :data="detailRefObjects" border size="small" max-height="200">
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="type" label="类型" width="80" />
                <ElTableColumn label="名称" min-width="100">
                  <template #default="{ row }">
                    <ElTooltip :content="row.source || '-'" placement="top" :disabled="!row.source">
                      <span>{{ row.name || '-' }}</span>
                    </ElTooltip>
                  </template>
                </ElTableColumn>
                <ElTableColumn prop="members" label="成员" min-width="120" />
                <ElTableColumn prop="excluded" label="排除成员" min-width="100" />
                <ElTableColumn label="关联安全策略" min-width="140">
                  <template #default="{ row }">
                    <span v-for="(n, i) in (row.secPolicy || '').split(',').filter(Boolean)" :key="i">
                      <a v-if="n" href="#" class="detail-link" @click.prevent="gotoSecPolicy(n)">{{ n }}</a><span v-if="(i as number) < (row.secPolicy || '').split(',').filter(Boolean).length - 1">，</span>
                    </span><span v-if="!row.secPolicy">-</span>
                  </template>
                </ElTableColumn>
                <ElTableColumn label="关联NAT策略" min-width="140">
                  <template #default="{ row }">
                    <span v-for="(n, i) in (row.natPolicy || '').split(',').filter(Boolean)" :key="i">
                      <a v-if="n" href="#" class="detail-link" @click.prevent="gotoNatPolicy(n)">{{ n }}</a><span v-if="(i as number) < (row.natPolicy || '').split(',').filter(Boolean).length - 1">，</span>
                    </span><span v-if="!row.natPolicy">-</span>
                  </template>
                </ElTableColumn>
                <ElTableColumn prop="isReferenced" label="被引用" width="70" />
                <ElTableColumn prop="isEmptyObject" label="空对象" width="70" />
                <template #empty><div class="table-empty">当前页没有数据</div></template>
              </ElTable>
            </div>
          </div>
        </div>
        <!-- Row 4: 源NAT信息 -->
        <div v-if="detailSnatList.length > 0" class="policy-detail-row">
          <div class="policy-detail-section full-width">
            <div class="section-title">源NAT信息</div>
            <div class="detail-table-wrap">
              <ElTable :data="detailSnatList" border size="small" max-height="180">
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="fromIp" label="转换前IP" min-width="120" />
                <ElTableColumn prop="toIp" label="转换后IP" min-width="120" />
                <ElTableColumn prop="valid" label="有效性" width="70">
                  <template #default="{ row }"><span v-if="row.valid === true" class="nat-valid-yes">有效</span><span v-else-if="row.valid === false" class="nat-valid-no">无效</span><span v-else>-</span></template>
                </ElTableColumn>
                <ElTableColumn label="关联NAT策略" min-width="140">
                  <template #default="{ row }">
                    <ElTooltip :content="row.ruleSource || '-'" placement="top" :disabled="!row.ruleSource">
                      <a v-if="row.ruleName" href="#" class="detail-link" @click.prevent="gotoNatPolicy(row.ruleName)">{{ row.ruleName }}</a><span v-else>-</span>
                    </ElTooltip>
                  </template>
                </ElTableColumn>
                <template #empty><div class="table-empty">暂无源NAT信息</div></template>
              </ElTable>
            </div>
          </div>
        </div>
        <!-- Row 5: 目的NAT信息 -->
        <div v-if="detailDnatList.length > 0" class="policy-detail-row">
          <div class="policy-detail-section full-width">
            <div class="section-title">目的NAT信息</div>
            <div class="detail-table-wrap">
              <ElTable :data="detailDnatList" border size="small" max-height="180">
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="fromIp" label="转换前IP" min-width="120" />
                <ElTableColumn prop="toIp" label="转换后IP" min-width="120" />
                <ElTableColumn prop="fromPort" label="转换前端口" width="90" />
                <ElTableColumn prop="toPort" label="转换后端口" width="90" />
                <ElTableColumn prop="valid" label="有效性" width="70">
                  <template #default="{ row }"><span v-if="row.valid === true" class="nat-valid-yes">有效</span><span v-else-if="row.valid === false" class="nat-valid-no">无效</span><span v-else>-</span></template>
                </ElTableColumn>
                <ElTableColumn label="关联NAT策略" min-width="140">
                  <template #default="{ row }">
                    <ElTooltip :content="row.ruleSource || '-'" placement="top" :disabled="!row.ruleSource">
                      <a v-if="row.ruleName" href="#" class="detail-link" @click.prevent="gotoNatPolicy(row.ruleName)">{{ row.ruleName }}</a><span v-else>-</span>
                    </ElTooltip>
                  </template>
                </ElTableColumn>
                <template #empty><div class="table-empty">暂无目的NAT信息</div></template>
              </ElTable>
            </div>
          </div>
        </div>
        <!-- Row 6: 策略访问信息 -->
        <div class="policy-detail-row">
          <div class="policy-detail-section full-width">
            <div class="section-title-row">
              <span class="section-title">策略访问信息</span>
              <span class="hit-stats">
                <ElTag size="small" type="info" effect="plain" class="hit-stat-tag">命中次数：{{ d.hitCount ?? '-' }}</ElTag>
                <ElTag v-for="h in detailHitInfo" :key="h.label" size="small" type="info" effect="plain" class="hit-stat-tag">{{ h.label }}命中率：{{ h.percentage }}%</ElTag>
              </span>
            </div>
            <div class="detail-table-wrap">
              <ElTable :data="detailAccessList" border size="small" max-height="200">
                <ElTableColumn type="index" label="序号" width="60" />
                <ElTableColumn prop="srcIp" label="源IP" min-width="100" />
                <ElTableColumn prop="dstIp" label="目的IP" min-width="100" />
                <ElTableColumn prop="dstPort" label="端口" width="80" />
                <ElTableColumn prop="protocol" label="协议" width="70" />
                <ElTableColumn prop="natSrcIp" label="转换后源IP" min-width="110" />
                <ElTableColumn prop="transformDest" label="转换目的IP" min-width="110" />
                <ElTableColumn prop="firstTime" label="首次发现时间" width="120" />
                <ElTableColumn prop="lastTime" label="最后发现时间" width="120" />
                <ElTableColumn prop="count" label="发现次数" width="80" />
                <ElTableColumn prop="firstLink" label="首次发现连路" min-width="100" />
                <template #empty><div class="table-empty">当前页没有数据</div></template>
              </ElTable>
            </div>
          </div>
        </div>
      </div>
    </div>
  </ElDialog>
</template>

<style scoped>
/* 策略明细弹窗 */
.policy-detail-dialog :deep(.el-dialog__body) {
  max-height: 70vh;
  overflow-y: auto;
  padding: 16px 20px;
}
.policy-detail-dialog.is-fullscreen :deep(.el-dialog__body) {
  max-height: calc(100vh - 110px);
  overflow-y: auto;
}
.policy-detail-header-simple {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}
.policy-detail-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.policy-detail-body {
  padding: 0;
}
.policy-detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.policy-detail-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.policy-detail-section {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 12px;
  min-width: 0;
}
.policy-detail-section.full-width {
  grid-column: 1 / -1;
}
.section-title {
  font-weight: 600;
  margin-bottom: 8px;
  font-size: 13px;
}
.section-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.section-title-row .section-title {
  margin-bottom: 0;
}
/* 合并方框 */
.merged-main-box { padding: 12px; }
.merged-top-row {
  display: grid;
  grid-template-columns: 1fr 1px 1fr;
  gap: 0;
}
.merged-col-divider {
  width: 1px;
  background: var(--el-border-color-lighter);
  align-self: stretch;
}
.merged-left-col { min-width: 0; }
.merged-right-col { min-width: 0; display: flex; flex-direction: column; }
.merged-mid-divider {
  margin: 10px 0 10px 0;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.merged-bottom-row { min-width: 0; }
/* 6列网格 */
.base-info-grid-6col {
  display: grid;
  grid-template-columns: auto 1fr auto 1fr auto 1fr;
  gap: 4px 6px;
  font-size: 12px;
}
.base-info-grid-6col .info-k { color: var(--el-text-color-secondary); white-space: nowrap; }
.base-info-grid-6col .info-v { word-break: break-all; padding-right: 4px; }
.info-full-row-6col {
  grid-column: 1 / -1;
  display: flex;
  gap: 4px;
  align-items: baseline;
}
.info-full-row-6col .info-k { color: var(--el-text-color-secondary); white-space: nowrap; flex-shrink: 0; }
/* 优化类型链接 */
.optimize-type-link { color: var(--el-color-primary); cursor: pointer; }
.optimize-type-link:hover { text-decoration: underline; }
/* 档案3列网格 */
.archive-grid-3col {
  display: grid;
  grid-template-columns: auto 1fr auto 1fr auto 1fr;
  gap: 3px 6px;
  font-size: 12px;
  max-height: 120px;
  overflow-y: auto;
}
.archive-grid-3col .info-k { color: var(--el-text-color-secondary); white-space: nowrap; }
.archive-grid-3col .info-v { word-break: break-all; padding-right: 8px; }
.archive-grid-3col--wide { max-height: none; gap: 4px 16px; }
/* 有效IP */
.valid-ip-multiline {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
  font-size: 12px;
  flex: 1;
}
.valid-ip-multiline-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px 10px 10px;
  background: var(--el-fill-color-light, #f5f7fa);
}
.valid-ip-multiline-col:last-child { border-left: 1px solid var(--el-border-color-lighter); }
.valid-ip-multiline-col .info-k {
  color: var(--el-text-color-secondary);
  font-weight: 600;
  margin-bottom: 6px;
  font-size: 12px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.valid-ip-list { display: flex; flex-direction: column; gap: 2px; flex: 1; }
.valid-ip-item {
  font-size: 12px;
  line-height: 1.8;
  word-break: break-all;
  padding: 2px 4px;
  border-radius: 3px;
  font-family: var(--el-font-family-mono, 'SF Mono', 'Fira Code', monospace);
}
.valid-ip-item:hover { background: rgba(255, 255, 255, 0.7); }
.valid-ip-tip { color: var(--el-color-info); cursor: help; margin-left: 4px; }
/* 源数据 */
.detail-source-data-wrap { max-height: 280px; overflow-y: auto; }
.detail-source-pre {
  margin: 0;
  font-size: 11px;
  white-space: pre;
  word-break: keep-all;
  line-height: 1.6;
  font-family: var(--el-font-family-mono, 'SF Mono', 'Fira Code', 'Cascadia Code', monospace);
}
.detail-table-wrap { min-height: 0; }
/* 命中统计 */
.hit-stats { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.hit-stat-tag { font-size: 12px; }
/* 链接 */
.detail-link { color: var(--el-color-primary); text-decoration: none; }
.detail-link:hover { text-decoration: underline; }
.table-empty { padding: 16px; text-align: center; color: var(--el-text-color-placeholder); font-size: 12px; }
/* NAT有效性 */
.nat-valid-yes { color: var(--el-color-success); }
.nat-valid-no { color: var(--el-color-danger); }
/* 档案编辑图标 */
.archive-edit-icon { color: var(--el-color-primary); cursor: pointer; font-size: 14px; }
.archive-edit-icon:hover { opacity: 0.7; }
/* 动作图标 */
.action-icon--on { color: var(--el-color-success); }
.action-icon--off { color: var(--el-color-danger); }
</style>
