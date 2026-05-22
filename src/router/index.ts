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
        name: 'home',
        component: () => import('@/pages/Home.vue'),
        meta: { title: 'home', showSideNav: true },
      },
      {
        path: 'policy-ledger',
        name: 'policy-ledger',
        component: () => import('@/pages/PlaceholderPage.vue'),
        meta: { title: 'policyLedger', showSideNav: true },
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
            path: 'firewall-device-management',
            name: 'policy-analysis-firewall-device-management',
            component: () => import('@/pages/PlaceholderPage.vue'),
            meta: { title: 'firewallDeviceManagement', showSideNav: true },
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
      {
        path: 'demo',
        name: 'demo',
        component: () => import('@/pages/Demo.vue'),
        meta: { title: 'demo', showSideNav: true },
      },
      {
        path: 'device-management',
        name: 'device-management',
        component: () => import('@/pages/DeviceManagement.vue'),
        meta: { title: 'deviceManagement', showSideNav: true },
      },
      {
        path: 'device-management/interface-route',
        name: 'device-interface-route',
        component: () => import('@/pages/DeviceInterfaceRoute.vue'),
        meta: { title: 'deviceInterfaceRoute', showSideNav: true },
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
        component: () => import('@/pages/PlaceholderPage.vue'),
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
