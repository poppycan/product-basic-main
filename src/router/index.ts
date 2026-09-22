import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import MainLayout from '@/layout/MainLayout.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: MainLayout,
    meta: { showSideNav: true },
    children: [
      {
        path: '',
        redirect: '/policy-analysis/security-policy',
      },
      // ===== 工作台（已取消一级菜单，保留重定向兼容历史链接）=====
      {
        path: 'workbench',
        redirect: '/new-change/open-approval',
      },
      {
        path: 'workbench/approval',
        redirect: '/new-change/open-approval',
      },
      {
        path: 'workbench/approval-config',
        redirect: '/new-change/approval-config',
      },
      {
        path: 'policy-analysis',
        name: 'policy-analysis',
        component: () => import('@/pages/PolicyAnalysis.vue'),
        meta: { title: 'policyAnalysis', showSideNav: true },
        children: [
          {
            path: '',
            redirect: '/policy-analysis/security-policy',
          },
          {
            path: 'security-policy',
            name: 'policy-analysis-security-policy',
            component: () => import('@/pages/PolicyAnalysisSecurityPolicy.vue'),
            meta: { title: 'securityPolicy', showSideNav: true },
          },
          {
            path: 'config-overview',
            name: 'policy-analysis-config-overview',
            component: () => import('@/pages/PolicyAnalysisConfigOverview.vue'),
            meta: { title: 'configOverview', showSideNav: true },
          },
          {
            path: 'object-hosting',
            name: 'policy-analysis-object-hosting',
            component: () => import('@/pages/PolicyAnalysisObjectHosting.vue'),
            meta: { title: 'objectHosting', showSideNav: true },
          },
          {
            path: 'hit-analysis',
            name: 'policy-analysis-hit-analysis',
            component: () => import('@/pages/PolicyAnalysisHitAnalysis.vue'),
            meta: { title: 'hitAnalysis', showSideNav: true },
          },
          {
            path: 'optimize-log',
            name: 'policy-analysis-optimize-log',
            component: () => import('@/pages/PlaceholderPage.vue'),
            meta: { title: 'optimizeLog', showSideNav: true },
          },
          {
            path: 'optimize-whitelist',
            name: 'policy-analysis-optimize-whitelist',
            component: () => import('@/pages/OptimizeWhitelistPage.vue'),
            meta: { title: 'optimizeWhitelist', showSideNav: true },
          },
          {
            path: 'firewall-device-management',
            name: 'policy-analysis-firewall-device-management',
            component: () => import('@/pages/PlaceholderPage.vue'),
            meta: { title: 'firewallDeviceManagement', showSideNav: true },
          },
          {
            path: 'risk-check',
            name: 'policy-analysis-risk-check',
            component: () => import('@/pages/PolicyAnalysisRiskCheck.vue'),
            meta: { title: 'riskCheck', showSideNav: true },
          },
          {
            path: 'internet-high-risk-port',
            name: 'policy-analysis-internet-high-risk-port',
            component: () => import('@/pages/PlaceholderPage.vue'),
            meta: { title: 'internetHighRiskPort', showSideNav: true },
          },
          {
            path: 'internal-high-risk-port',
            name: 'policy-analysis-internal-high-risk-port',
            component: () => import('@/pages/PlaceholderPage.vue'),
            meta: { title: 'internalHighRiskPort', showSideNav: true },
          },
        ],
      },
      {
        path: 'analysis',
        name: 'analysis',
        component: () => import('@/pages/AnalysisPlaceholder.vue'),
        meta: { title: 'analysis', showSideNav: true },
      },
      {
        path: 'analysis/wizard',
        name: 'analysis-wizard',
        component: () => import('@/pages/AnalysisWizard.vue'),
        meta: { title: 'analysisWizard', showSideNav: true },
      },
      {
        path: 'analysis/config',
        name: 'analysis-config',
        component: () => import('@/pages/AnalysisConfig.vue'),
        meta: { title: 'analysisConfig', showSideNav: true },
      },
      // ===== 合规分析（一级菜单，默认落地）=====
      {
        path: 'compliance-analysis',
        name: 'compliance-analysis',
        component: () => import('@/pages/ComplianceAnalysis.vue'),
        meta: { title: 'complianceAnalysis', showSideNav: true },
      },
      {
        path: 'compliance-analysis/matrix',
        name: 'compliance-analysis-matrix',
        component: () => import('@/pages/ComplianceMatrix.vue'),
        meta: { title: 'complianceMatrix', showSideNav: true },
      },
      {
        path: 'compliance-analysis/high-risk-port',
        name: 'compliance-analysis-high-risk-port',
        component: () => import('@/pages/ComplianceHighRiskPort.vue'),
        meta: { title: 'complianceHighRiskPort', showSideNav: true },
      },
      {
        path: 'compliance-analysis/risk-check',
        name: 'compliance-analysis-risk-check',
        component: () => import('@/pages/ComplianceRiskCheck.vue'),
        meta: { title: 'complianceRiskCheck', showSideNav: true },
      },
      {
        path: 'compliance-analysis/ignore',
        name: 'compliance-analysis-ignore',
        component: () => import('@/pages/ComplianceIgnore.vue'),
        meta: { title: 'complianceIgnore', showSideNav: true },
      },
      {
        path: 'compliance-analysis/tasks',
        name: 'compliance-analysis-tasks',
        component: () => import('@/pages/ComplianceTasks.vue'),
        meta: { title: 'complianceTasks', showSideNav: true },
      },
      {
        path: 'compliance-analysis/logs',
        name: 'compliance-analysis-logs',
        component: () => import('@/pages/ComplianceLogs.vue'),
        meta: { title: 'complianceLogs', showSideNav: true },
      },
      {
        path: 'reports',
        name: 'reports',
        component: () => import('@/pages/ReportsPlaceholder.vue'),
        meta: { title: 'reports', showSideNav: true },
      },
      {
        path: 'reports/templates',
        name: 'reports-templates',
        component: () => import('@/pages/ReportsTemplates.vue'),
        meta: { title: 'reportsTemplates', showSideNav: true },
      },
      {
        path: 'reports/automation',
        name: 'reports-automation',
        component: () => import('@/pages/ReportsAutomation.vue'),
        meta: { title: 'reportsAutomation', showSideNav: true },
      },
      {
        path: 'policy-change',
        redirect: { name: 'policy-change-open' },
      },
      {
        path: 'policy-change/open',
        name: 'policy-change-open',
        component: () => import('@/pages/PolicyChangeOpen.vue'),
        meta: { title: 'policyChangeOpen', showSideNav: true },
      },
      {
        path: 'policy-change/inheritance',
        name: 'policy-change-inheritance',
        component: () => import('@/pages/PolicyChangeInheritance.vue'),
        meta: { title: 'policyChangeInheritance', showSideNav: true },
      },
      {
        path: 'policy-change/network-topology',
        name: 'policy-change-network-topology',
        component: () => import('@/pages/PolicyChangeNetworkTopology.vue'),
        meta: { title: 'policyChangeNetworkTopology', showSideNav: true },
      },
      {
        path: 'policy-change/network-path',
        name: 'policy-change-network-path',
        component: () => import('@/pages/PolicyChangeNetworkPath.vue'),
        meta: { title: 'policyChangeNetworkPath', showSideNav: true },
      },
      {
        path: 'policy-change/security-zone-management',
        name: 'policy-change-security-zone-management',
        component: () => import('@/pages/PolicyChangeSecurityZoneManagement.vue'),
        meta: { title: 'policyChangeSecurityZoneManagement', showSideNav: true },
      },
      {
        path: 'policy-change/nat-open',
        name: 'policy-change-nat-open',
        component: () => import('@/pages/PolicyChangeNatOpen.vue'),
        meta: { title: 'policyChangeNatOpen', showSideNav: true },
      },
      {
        path: 'policy-change/dedicated-line',
        name: 'policy-change-dedicated-line',
        component: () => import('@/pages/DedicatedLineManagement.vue'),
        meta: { title: 'dedicatedLineManagement', showSideNav: true },
      },
      {
        path: 'policy-change/open-detail',
        name: 'policy-change-open-detail',
        component: () => import('@/pages/PolicyChangeOpenDetail.vue'),
        meta: { title: 'policyChangeOpenDetail', showSideNav: true },
      },
      {
        path: 'policy-change/open-approval',
        name: 'policy-change-open-approval',
        component: () => import('@/pages/PolicyChangeOpenApproval.vue'),
        meta: { title: 'policyChangeOpenApproval', showSideNav: true },
      },
      {
        path: 'policy-change/modify',
        name: 'policy-change-modify',
        component: () => import('@/pages/PolicyChangeModify.vue'),
        meta: { title: 'policyChangeModify', showSideNav: true },
      },
      {
        path: 'policy-change/edit',
        name: 'policy-change-edit',
        component: () => import('@/pages/PolicyChangeEdit.vue'),
        meta: { title: 'policyChangeEdit', showSideNav: true },
      },
      {
        path: 'policy-change/recycle',
        name: 'policy-change-recycle',
        component: () => import('@/pages/PolicyChangeRecycle.vue'),
        meta: { title: 'policyChangeRecycle', showSideNav: true },
      },
      // ===== 新变更 =====
      {
        path: 'new-change',
        redirect: { name: 'new-change-open' },
      },
      {
        path: 'new-change/open',
        name: 'new-change-open',
        component: () => import('@/pages/NewChangeOpen.vue'),
        meta: { title: 'newChangeOpen', showSideNav: true },
      },
      {
        path: 'new-change/network-topology',
        name: 'new-change-network-topology',
        component: () => import('@/pages/PolicyChangeNetworkTopology.vue'),
        meta: { title: 'newChangeNetworkTopology', showSideNav: true },
      },
      {
        path: 'new-change/network-path',
        name: 'new-change-network-path',
        component: () => import('@/pages/PolicyChangeNetworkPath.vue'),
        meta: { title: 'newChangeNetworkPath', showSideNav: true },
      },
      {
        path: 'new-change/nat-open',
        name: 'new-change-nat-open',
        component: () => import('@/pages/PolicyChangeNatOpen.vue'),
        meta: { title: 'newChangeNatOpen', showSideNav: true, parentModule: 'new-change' },
      },
      {
        path: 'new-change/open-approval',
        name: 'new-change-open-approval',
        component: () => import('@/pages/NewChangeOpenApproval.vue'),
        meta: { title: 'newChangeOpenApproval', showSideNav: true },
      },
      {
        path: 'new-change/approval-config',
        name: 'new-change-approval-config',
        component: () => import('@/pages/NewChangeApprovalConfig.vue'),
        meta: { title: 'newChangeApprovalConfig', showSideNav: true },
      },
      {
        path: 'new-change/change-history',
        name: 'new-change-change-history',
        component: () => import('@/pages/NewChangeChangeHistory.vue'),
        meta: { title: 'newChangeChangeHistory', showSideNav: true },
      },
      {
        path: 'new-change/open-records',
        name: 'new-change-open-records',
        component: () => import('@/pages/NewChangeOpenRecords.vue'),
        meta: { title: 'newChangeOpenRecords', showSideNav: true },
      },
      {
        path: 'new-change/dedicated-line',
        name: 'new-change-dedicated-line',
        component: () => import('@/pages/DedicatedLineManagement.vue'),
        meta: { title: 'newChangeDedicatedLine', showSideNav: true },
      },
      {
        path: 'demo',
        name: 'demo',
        component: () => import('@/pages/Demo.vue'),
        meta: { title: 'demo', showSideNav: true },
      },
      {
        path: 'device-overview',
        name: 'device-overview',
        component: () => import('@/pages/DeviceOverview.vue'),
        meta: { title: 'deviceOverview', showSideNav: true },
      },
      {
        path: 'device-management/device-overview',
        name: 'device-management-device-overview',
        component: () => import('@/pages/DeviceManagementDeviceOverview.vue'),
        meta: { title: 'deviceManagementDeviceOverview', showSideNav: true },
      },
      {
        path: 'device-management',
        name: 'device-management',
        component: () => import('@/pages/DeviceManagement.vue'),
        meta: { title: 'deviceManagement', showSideNav: true },
      },
      {
        path: 'asset-inventory',
        name: 'asset-inventory',
        component: () => import('@/pages/AssetInventory.vue'),
        meta: { title: 'assetInventory', showSideNav: true },
      },
      {
        path: 'device-management/interface-route',
        name: 'device-interface-route',
        component: () => import('@/pages/DeviceInterfaceRoute.vue'),
        meta: { title: 'deviceInterfaceRoute', showSideNav: true },
      },
      {
        path: 'device-management/device-config',
        name: 'device-config',
        component: () => import('@/pages/DeviceConfig.vue'),
        meta: { title: 'deviceConfig', showSideNav: true },
      },
      {
        path: 'tag-manage',
        name: 'tag-manage',
        component: () => import('@/pages/PlaceholderPage.vue'),
        meta: { title: 'tagManage', showSideNav: true },
      },
      {
        path: 'hit-analysis',
        name: 'hit-analysis',
        component: () => import('@/pages/PolicyAnalysisHitAnalysis.vue'),
        meta: { title: 'hitAnalysis', showSideNav: true },
      },
      {
        path: 'path-analysis',
        name: 'path-analysis',
        component: () => import('@/pages/PlaceholderPage.vue'),
        meta: { title: 'pathAnalysis', showSideNav: true },
      },
      {
        path: 'work-order',
        name: 'work-order',
        component: () => import('@/pages/PlaceholderPage.vue'),
        meta: { title: 'workOrder', showSideNav: true },
      },
      {
        path: 'nat-policy',
        name: 'nat-policy',
        component: () => import('@/pages/PlaceholderPage.vue'),
        meta: { title: 'natPolicy', showSideNav: true },
      },
      {
        path: 'alarm-center',
        name: 'alarm-center',
        component: () => import('@/pages/AlarmCenter.vue'),
        meta: { title: 'alarmCenter', showSideNav: true },
      },
      {
        path: 'data-search',
        name: 'data-search',
        component: () => import('@/pages/DataSearch.vue'),
        meta: { title: 'dataSearch', showSideNav: true },
      },
      {
        path: 'device-config-backup',
        name: 'device-config-backup',
        component: () => import('@/pages/DeviceConfigBackup.vue'),
        meta: { title: 'deviceConfigBackup', showSideNav: true },
      },
      {
        path: 'device-collect-log',
        name: 'device-collect-log',
        component: () => import('@/pages/DeviceCollectLog.vue'),
        meta: { title: 'deviceCollectLog', showSideNav: true },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

export default router;
