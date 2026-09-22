<template>
  <el-dialog
    :model-value="store.drawerVisible"
    :width="isProfileMode ? 960 : 860"
    :fullscreen="isProfileMode"
    :close-on-click-modal="false"
    destroy-on-close
    class="asset-detail-drawer"
    @close="store.closeDetail()"
  >
    <!-- Header -->
    <template #header>
      <div class="drawer-header">
        <span class="drawer-header__title">明细</span>
      </div>
    </template>

    <!-- Body: 加载完成 -->
    <template v-if="currentDetail">
      <div class="drawer-body" :class="{ 'drawer-body--profile': isProfileMode }">
        <!-- ══ 普通模式：顶部摘要栏 ══ -->
        <div v-if="!isProfileMode" class="summary-bar">
          <div class="summary-bar__left">
            <span class="summary-name">{{ truncate(currentDetail.name, 40) }}</span>
            <span class="summary-meta">
              {{ currentDetail.mainIp }}
              <template v-if="currentDetail.name"> · 应用: {{ truncate(currentDetail.name, 20) }}</template>
              <template v-if="currentDetail.networkSegment"> · 网段: {{ currentDetail.networkSegment }}</template>
            </span>
          </div>
          <div class="summary-bar__right">
            <el-tag
              :type="categoryTagType(currentDetail.category)"
              size="small"
              effect="dark"
            >
              {{ currentDetail.category }}
            </el-tag>
          </div>
        </div>

        <!-- ══ 左侧导航 + 右侧内容 ══ -->
        <div class="drawer-main" :class="{ 'drawer-main--profile': isProfileMode }">
          <!-- 画像模式：左侧 IP 列表（仅多 IP） -->
          <div v-if="isProfileMode && showProfilePanel" class="profile-panel">
            <div class="profile-panel__filter">
              <el-input v-model="ipFilterKeyword" placeholder="输入IP或资产名" size="small" clearable />
              <el-select v-model="ipPageSize" size="small" class="profile-panel__size" @change="onPageSizeChange">
                <el-option v-for="n in ipPageSizes" :key="n" :label="String(n)" :value="n" />
              </el-select>
            </div>
            <div class="profile-panel__list">
              <div
                v-for="item in filteredProfileItems"
                :key="item.ip"
                class="profile-ip-item"
                :class="{ 'profile-ip-item--active': item.ip === store.activeProfileIp }"
                @click="store.selectProfileIp(item.ip)"
              >
                <span class="profile-ip-item__text">
                  <template v-if="item.assetName"><span class="profile-ip-item__name">{{ item.assetName }}</span>（{{ item.ip }}）</template>
                  <template v-else>{{ item.ip }}</template>
                </span>
              </div>
            </div>
          </div>
          <!-- 右侧：画像模式顶部摘要栏 + 锚点 + 内容 -->
          <div class="drawer-right" :class="{ 'drawer-right--profile': isProfileMode }">
            <!-- 画像模式：摘要栏在右侧顶部 -->
            <div v-if="isProfileMode" class="summary-bar">
              <div class="summary-bar__left">
                <span class="summary-name">{{ truncate(currentDetail.name, 40) }}</span>
                <span class="summary-meta">
                  {{ currentDetail.mainIp }}
                  <template v-if="currentDetail.name"> · 应用: {{ truncate(currentDetail.name, 20) }}</template>
                  <template v-if="currentDetail.networkSegment"> · 网段: {{ currentDetail.networkSegment }}</template>
                </span>
              </div>
              <div class="summary-bar__right">
                <el-tag
                  :type="categoryTagType(currentDetail.category)"
                  size="small"
                  effect="dark"
                >
                  {{ currentDetail.category }}
                </el-tag>
              </div>
            </div>

            <div class="drawer-right-main">
              <!-- 内容锚点导航（section 导航，普通/画像模式均显示） -->
              <div class="nav-panel">
                <div
                  v-for="tab in displayNavTabs"
                  :key="tab.key"
                  class="nav-item"
                  :class="{ 'nav-item--active': activeNav === tab.key }"
                  @click="scrollToSection(tab.key)"
                >
                  {{ tab.label }}
                </div>
              </div>

              <!-- 右侧内容：全部信息连续展示，超出滚动 -->
              <div ref="contentPanelRef" class="content-panel" @scroll="onContentScroll">
            <!-- 基础信息 -->
            <div class="info-section" data-section="basic">
                <h4 class="info-section__title">基础信息</h4>
                <div class="info-grid">
                  <div class="info-item"><span class="info-item__label">资产名称</span><span class="info-item__value">{{ currentDetail.name || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">资产别名</span><span class="info-item__value">{{ currentDetail.alias || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">资产来源</span><span class="info-item__value">{{ currentDetail.source || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">资产类别</span><span class="info-item__value">{{ currentDetail.category || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">关联ID</span><span class="info-item__value">{{ currentDetail.correlationId || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">所属项目</span><span class="info-item__value">{{ currentDetail.project || '-' }}</span></div>
                  <div class="info-item">
                    <span class="info-item__label">状态标识</span>
                    <span class="info-item__value">
                      <el-tag
                        v-if="currentDetail.status"
                        :type="currentDetail.status === '正常' ? 'success' : 'warning'"
                        size="small"
                        effect="dark"
                      >
                        {{ currentDetail.status }}
                      </el-tag>
                      <span v-else>-</span>
                    </span>
                  </div>
                  <div class="info-item"><span class="info-item__label">负责人</span><span class="info-item__value">{{ currentDetail.owner || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">负责人电话</span><span class="info-item__value">{{ currentDetail.ownerPhone || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">备注</span><span class="info-item__value">{{ currentDetail.remark || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">创建时间</span><span class="info-item__value">{{ currentDetail.createdAt || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">创建人</span><span class="info-item__value">{{ currentDetail.createdBy || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">修改时间</span><span class="info-item__value">{{ currentDetail.updatedAt || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">修改人</span><span class="info-item__value">{{ currentDetail.updatedBy || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">最近在线时间</span><span class="info-item__value">{{ currentDetail.lastOnlineTime || '-' }}</span></div>
                </div>
              </div>

            <!-- 网络信息 -->
            <div class="info-section" data-section="network">
                <h4 class="info-section__title">网络信息</h4>
                <div class="info-grid">
                  <div class="info-item"><span class="info-item__label">资产主IP</span><span class="info-item__value">{{ currentDetail.mainIp || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">主IP类型</span><span class="info-item__value">{{ currentDetail.mainIpType || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">公网IP</span><span class="info-item__value">{{ currentDetail.publicIp || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">其他IP</span><span class="info-item__value">{{ currentDetail.otherIps?.join('，') || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">MAC地址</span><span class="info-item__value">{{ currentDetail.macAddress || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">带内管理IP</span><span class="info-item__value">{{ currentDetail.inbandMgmtIp || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">带外管理IP</span><span class="info-item__value">{{ currentDetail.outbandMgmtIp || '-' }}</span></div>
                </div>
              </div>

            <!-- 系统信息 -->
            <div class="info-section" data-section="system">
                <h4 class="info-section__title">系统信息</h4>
                <div class="info-grid">
                  <div class="info-item"><span class="info-item__label">操作系统</span><span class="info-item__value">{{ currentDetail.os || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">CPU</span><span class="info-item__value">{{ currentDetail.cpu || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">磁盘</span><span class="info-item__value">{{ currentDetail.disk || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">型号</span><span class="info-item__value">{{ currentDetail.model || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">内核版本</span><span class="info-item__value">{{ currentDetail.kernelVersion || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">内存</span><span class="info-item__value">{{ currentDetail.memory || '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">品牌</span><span class="info-item__value">{{ currentDetail.brand || '-' }}</span></div>
                </div>
              </div>

            <!-- 关联信息 -->
            <div class="info-section" data-section="relation">
                <h4 class="info-section__title">关联信息</h4>
                <div class="info-grid">
                  <div class="info-item">
                    <span class="info-item__label">资产标签</span>
                    <span class="info-item__value">
                      <template v-if="currentDetail.tags?.length">
                        <el-tag
                          v-for="tag in currentDetail.tags"
                          :key="tag"
                          size="small"
                          class="relation-tag"
                        >
                          {{ tag }}
                        </el-tag>
                      </template>
                      <span v-else>-</span>
                    </span>
                  </div>
                  <div class="info-item"><span class="info-item__label">资产组</span><span class="info-item__value">{{ currentDetail.assetGroupCount ?? '-' }}</span></div>
                  <div class="info-item"><span class="info-item__label">用途</span><span class="info-item__value">{{ currentDetail.usage || '-' }}</span></div>
                </div>
              </div>

            <!-- 服务端口 -->
            <div class="info-section" data-section="ports">
                <h4 class="info-section__title">服务端口</h4>
                <div v-if="currentDetail.servicePorts?.length" class="table-wrap">
                  <el-table :data="currentDetail.servicePorts" size="small" max-height="240" stripe>
                    <el-table-column prop="port" label="端口" width="60" />
                    <el-table-column prop="serviceName" label="服务名" width="90" show-overflow-tooltip />
                    <el-table-column prop="lastNormalAccess" label="最近正常访问" width="130" show-overflow-tooltip />
                    <el-table-column prop="basis" label="纳入依据" width="90" show-overflow-tooltip />
                    <el-table-column prop="status" label="端口状态" width="80" />
                    <el-table-column prop="source" label="来源" width="80" />
                  </el-table>
                </div>
                <div v-else class="empty-state">无数据</div>
              </div>

            <!-- 运行状态 -->
            <div class="info-section" data-section="running">
                <h4 class="info-section__title">运行状态</h4>
                <div v-if="currentDetail.runningStatus" class="running-charts">
                  <div class="running-chart-item">
                    <span class="running-chart-item__label">内存使用率</span>
                    <span class="running-chart-item__value">{{ currentDetail.runningStatus.memoryUsage }}%</span>
                    <div class="running-chart-placeholder">图表区域（待集成 ECharts 趋势组件）</div>
                  </div>
                  <div class="running-chart-item">
                    <span class="running-chart-item__label">CPU 使用率</span>
                    <span class="running-chart-item__value">{{ currentDetail.runningStatus.cpuUsage }}%</span>
                    <div class="running-chart-placeholder">图表区域（待集成 ECharts 趋势组件）</div>
                  </div>
                  <div class="running-chart-item">
                    <span class="running-chart-item__label">磁盘使用率</span>
                    <span class="running-chart-item__value">{{ currentDetail.runningStatus.diskUsage }}%</span>
                    <div class="running-chart-placeholder">图表区域（待集成 ECharts 趋势组件）</div>
                  </div>
                </div>
                <div v-else class="empty-state">暂无数据</div>
              </div>

            <!-- 访问关系 -->
            <div class="info-section" data-section="access">
                <h4 class="info-section__title">访问关系</h4>
                <div v-if="currentDetail.accessRelations?.length" class="table-wrap">
                  <el-table :data="currentDetail.accessRelations" size="small" max-height="240" stripe>
                    <el-table-column prop="clientType" label="客户端类型" width="80" />
                    <el-table-column prop="clientIp" label="客户端IP" width="120" show-overflow-tooltip />
                    <el-table-column prop="serverIp" label="服务端IP" width="120" show-overflow-tooltip />
                    <el-table-column prop="serverPort" label="服务端端口" width="80" />
                    <el-table-column prop="app" label="应用" width="80" show-overflow-tooltip />
                    <el-table-column prop="networkProtocol" label="网络层协议" width="90" />
                    <el-table-column prop="appProtocol" label="应用层协议" width="90" />
                    <el-table-column prop="trafficLink" label="流量链路" width="70" />
                    <el-table-column prop="status" label="访问状态" width="70" />
                    <el-table-column prop="firstFoundTime" label="首次发现时间" width="130" show-overflow-tooltip />
                    <el-table-column prop="lastFoundTime" label="最后发现时间" width="130" show-overflow-tooltip />
                  </el-table>
                </div>
                <div v-else class="empty-state">无数据</div>
              </div>

            <!-- 最近24小时事件 -->
            <div class="info-section" data-section="events">
                <h4 class="info-section__title">最近24小时事件</h4>
                <div v-if="currentDetail.recentEvents?.length" class="table-wrap">
                  <el-table :data="currentDetail.recentEvents" size="small" max-height="240" stripe>
                    <el-table-column prop="time" label="时间" width="130" show-overflow-tooltip />
                    <el-table-column prop="content" label="内容" min-width="120" show-overflow-tooltip />
                    <el-table-column prop="srcIp" label="源IP" width="120" show-overflow-tooltip />
                    <el-table-column prop="dstIp" label="目的IP" width="120" show-overflow-tooltip />
                    <el-table-column prop="dstPort" label="目的端口" width="70" />
                    <el-table-column prop="protocol" label="协议" width="60" />
                    <el-table-column prop="app" label="应用" width="70" show-overflow-tooltip />
                    <el-table-column prop="status" label="状态" width="60" />
                    <el-table-column prop="type" label="类型" width="60" />
                    <el-table-column prop="subType" label="子类型" width="60" />
                    <el-table-column prop="name" label="名称" width="80" show-overflow-tooltip />
                    <el-table-column prop="eventType" label="事件类型" width="80" />
                  </el-table>
                </div>
                <div v-else class="empty-state">无数据</div>
              </div>

            <!-- 威胁情报 -->
            <div class="info-section" data-section="threat">
                <h4 class="info-section__title">威胁情报</h4>
                <div v-if="currentDetail.threatIntels?.length" class="table-wrap">
                  <el-table :data="currentDetail.threatIntels" size="small" max-height="240" stripe>
                    <el-table-column prop="ip" label="IP" width="130" show-overflow-tooltip />
                    <el-table-column prop="source" label="情报来源" width="100" show-overflow-tooltip />
                    <el-table-column prop="foundTime" label="发现时间" width="140" show-overflow-tooltip />
                    <el-table-column prop="acquireTime" label="获取时间" width="140" show-overflow-tooltip />
                    <el-table-column prop="expired" label="是否过期" width="80">
                      <template #default="{ row }">
                        <el-tag :type="row.expired ? 'danger' : 'success'" size="small">
                          {{ row.expired ? '是' : '否' }}
                        </el-tag>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>
                <div v-else class="empty-state">无数据</div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Body: 画像模式 - 未匹配资产（降级展示） -->
    <template v-else-if="isProfileMode && !store.detailLoading">
      <div class="drawer-body drawer-body--profile">
        <!-- ══ 左侧 IP 列表 + 右侧内容 ══ -->
        <div class="drawer-main drawer-main--profile">
          <div v-if="showProfilePanel" class="profile-panel">
            <div class="profile-panel__filter">
              <el-input v-model="ipFilterKeyword" placeholder="输入IP或资产名" size="small" clearable />
              <el-select v-model="ipPageSize" size="small" class="profile-panel__size" @change="onPageSizeChange">
                <el-option v-for="n in ipPageSizes" :key="n" :label="String(n)" :value="n" />
              </el-select>
            </div>
            <div class="profile-panel__list">
              <div
                v-for="item in filteredProfileItems"
                :key="item.ip"
                class="profile-ip-item"
                :class="{ 'profile-ip-item--active': item.ip === store.activeProfileIp }"
                @click="store.selectProfileIp(item.ip)"
              >
                <span class="profile-ip-item__text">
                  <template v-if="item.assetName"><span class="profile-ip-item__name">{{ item.assetName }}</span>（{{ item.ip }}）</template>
                  <template v-else>{{ item.ip }}</template>
                </span>
              </div>
            </div>
          </div>

          <!-- 右侧：未匹配资产只显示访问关系 / 最近 24 小时事件 / 威胁情报（空态） -->
          <div class="drawer-right drawer-right--profile">
            <!-- 顶部摘要栏：IP + 网段/应用/名字表 -->
            <div class="summary-bar">
              <div class="summary-bar__left">
                <span class="summary-name">{{ store.activeProfileIp }}</span>
                <span v-if="activeEnrichment && (activeEnrichment.nameLabel || activeEnrichment.application || activeEnrichment.networkSegment)" class="summary-meta">
                  <template v-if="activeEnrichment.nameLabel">名字表: {{ activeEnrichment.nameLabel }}<template v-if="activeEnrichment.application || activeEnrichment.networkSegment"> · </template></template>
                  <template v-if="activeEnrichment.application">应用: {{ activeEnrichment.application }}<template v-if="activeEnrichment.networkSegment"> · </template></template>
                  <template v-if="activeEnrichment.networkSegment">网段: {{ activeEnrichment.networkSegment }}</template>
                </span>
              </div>
            </div>

            <div class="drawer-right-main">
              <!-- 内容锚点导航（section 导航） -->
              <div class="nav-panel">
                <div
                  v-for="tab in displayNavTabs"
                  :key="tab.key"
                  class="nav-item"
                  :class="{ 'nav-item--active': activeNav === tab.key }"
                  @click="scrollToSection(tab.key)"
                >
                  {{ tab.label }}
                </div>
              </div>

              <div class="content-panel">
                <div class="info-section" data-section="access">
                  <h4 class="info-section__title">访问关系</h4>
                  <div v-if="activeEnrichment?.accessRelations?.length" class="table-wrap">
                    <el-table :data="activeEnrichment.accessRelations" size="small" max-height="240" stripe>
                      <el-table-column prop="clientType" label="客户端类型" width="80" />
                      <el-table-column prop="clientIp" label="客户端IP" width="120" show-overflow-tooltip />
                      <el-table-column prop="serverIp" label="服务端IP" width="120" show-overflow-tooltip />
                      <el-table-column prop="serverPort" label="服务端端口" width="80" />
                      <el-table-column prop="app" label="应用" width="80" show-overflow-tooltip />
                      <el-table-column prop="networkProtocol" label="网络层协议" width="90" />
                      <el-table-column prop="appProtocol" label="应用层协议" width="90" />
                      <el-table-column prop="trafficLink" label="流量链路" width="70" />
                      <el-table-column prop="status" label="访问状态" width="70" />
                      <el-table-column prop="firstFoundTime" label="首次发现时间" width="130" show-overflow-tooltip />
                      <el-table-column prop="lastFoundTime" label="最后发现时间" width="130" show-overflow-tooltip />
                    </el-table>
                  </div>
                  <div v-else class="empty-state">无数据</div>
                </div>
                <div class="info-section" data-section="events">
                  <h4 class="info-section__title">最近24小时事件</h4>
                  <div v-if="activeEnrichment?.recentEvents?.length" class="table-wrap">
                    <el-table :data="activeEnrichment.recentEvents" size="small" max-height="240" stripe>
                      <el-table-column prop="time" label="时间" width="130" show-overflow-tooltip />
                      <el-table-column prop="content" label="内容" min-width="120" show-overflow-tooltip />
                      <el-table-column prop="srcIp" label="源IP" width="120" show-overflow-tooltip />
                      <el-table-column prop="dstIp" label="目的IP" width="120" show-overflow-tooltip />
                      <el-table-column prop="dstPort" label="目的端口" width="70" />
                      <el-table-column prop="protocol" label="协议" width="60" />
                      <el-table-column prop="app" label="应用" width="70" show-overflow-tooltip />
                      <el-table-column prop="status" label="状态" width="60" />
                      <el-table-column prop="type" label="类型" width="60" />
                      <el-table-column prop="subType" label="子类型" width="60" />
                      <el-table-column prop="name" label="名称" width="80" show-overflow-tooltip />
                      <el-table-column prop="eventType" label="事件类型" width="80" />
                    </el-table>
                  </div>
                  <div v-else class="empty-state">无数据</div>
                </div>
                <div class="info-section" data-section="threat">
                  <h4 class="info-section__title">威胁情报</h4>
                  <div v-if="activeEnrichment?.threatIntels?.length" class="table-wrap">
                    <el-table :data="activeEnrichment.threatIntels" size="small" max-height="240" stripe>
                      <el-table-column prop="ip" label="IP" width="130" show-overflow-tooltip />
                      <el-table-column prop="source" label="情报来源" width="100" show-overflow-tooltip />
                      <el-table-column prop="foundTime" label="发现时间" width="140" show-overflow-tooltip />
                      <el-table-column prop="acquireTime" label="获取时间" width="140" show-overflow-tooltip />
                      <el-table-column prop="expired" label="是否过期" width="80">
                        <template #default="{ row }">
                          <el-tag :type="row.expired ? 'danger' : 'success'" size="small">
                            {{ row.expired ? '是' : '否' }}
                          </el-tag>
                        </template>
                      </el-table-column>
                    </el-table>
                  </div>
                  <div v-else class="empty-state">无数据</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Body: 加载中 -->
    <div v-else-if="store.detailLoading" class="drawer-body">
      <el-skeleton :rows="10" animated />
    </div>

    <!-- Body: 加载失败/空 -->
    <div v-else class="drawer-body">
      <div class="empty-state">
        <p>加载失败，请重试</p>
        <el-button size="small" @click="retryLoad">重试</el-button>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * 资产明细弹窗 — 全局单例
 * 挂载于 App.vue，通过 Store 控制显隐
 *
 * 特性：
 *   - 左侧垂直导航（基础/网络/系统/关联/端口/运行/访问/事件/威胁情报）
 *   - 右侧内容面板按导航切换
 */
import { ref, computed, watch } from 'vue';
import {
  ElDialog,
  ElButton,
  ElTag,
  ElSkeleton,
  ElTable,
  ElTableColumn,
  ElInput,
  ElSelect,
  ElOption,
} from 'element-plus';
import { useAssetInventoryStore } from '@/stores/assetInventory';
import type { AssetDetail, AssetCategory } from '@/types/asset-inventory';

defineOptions({ name: 'AssetDetailDrawer' });

const store = useAssetInventoryStore();

// ═══════════════════════════════════════════════════════
// 计算属性
// ═══════════════════════════════════════════════════════

const currentDetail = computed<AssetDetail | null>(() => {
  const id = store.activeAssetId;
  if (!id) return null;
  return store.detailCache.get(id) ?? null;
});

// ═══════════════════════════════════════════════════════
// 画像模式状态（IP 画像弹窗）
// ═══════════════════════════════════════════════════════

const isProfileMode = computed(() => store.profileItems.length > 0);
/** 多 IP 才显示左侧 IP 树（单 IP 不显示） */
const showProfilePanel = computed(() => store.profileItems.length > 1);
/** 画像模式锚点：匹配资产 = 全量 section；未匹配 = 访问关系/事件/威胁情报 */
const profileNavTabs = computed<Array<{ key: string; label: string }>>(() =>
  currentDetail.value
    ? [...navTabs]
    : [
        { key: 'access', label: '访问关系' },
        { key: 'events', label: '最近24小时事件' },
        { key: 'threat', label: '威胁情报' },
      ],
);
/** 锚点导航列表：画像模式用 profileNavTabs，普通模式用全量 navTabs */
const displayNavTabs = computed<Array<{ key: string; label: string }>>(() =>
  isProfileMode.value ? profileNavTabs.value : [...navTabs],
);
const activeEnrichment = computed(() =>
  store.activeProfileIp ? store.getEnrichment(store.activeProfileIp) : null,
);

const ipFilterKeyword = ref('');
const ipPageSize = ref(10);
const ipPageSizes = [10, 20, 50, 100, 200];

const filteredProfileItems = computed(() => {
  const kw = ipFilterKeyword.value.trim().toLowerCase();
  if (!kw) return store.profileItems;
  return store.profileItems.filter(
    (i) =>
      i.ip.toLowerCase().includes(kw) ||
      (i.assetName ?? '').toLowerCase().includes(kw),
  );
});

/** 画像弹窗显示数量切换 → 重新按 Top N 抽取匹配 */
function onPageSizeChange(): void {
  store.rebuildProfile(ipPageSize.value);
}

// ═══════════════════════════════════════════════════════
// 状态
// ═══════════════════════════════════════════════════════

const activeNav = ref<string>('basic');
const contentPanelRef = ref<HTMLElement | null>(null);
let scrollSpyRaf = 0;

watch(() => store.drawerVisible, (v) => {
  if (v) {
    activeNav.value = 'basic';
    ipFilterKeyword.value = '';
    ipPageSize.value = 10;
    resetContentScroll();
  }
});

// 切换 IP 时重置锚点与滚动位置，保持弹窗尺寸稳定
watch(
  () => store.activeProfileIp,
  () => {
    activeNav.value = profileNavTabs.value[0]?.key ?? 'basic';
    resetContentScroll();
  },
);

// ═══════════════════════════════════════════════════════
// 导航配置
// ═══════════════════════════════════════════════════════

const navTabs = [
  { key: 'basic', label: '基础信息' },
  { key: 'network', label: '网络信息' },
  { key: 'system', label: '系统信息' },
  { key: 'relation', label: '关联信息' },
  { key: 'ports', label: '服务端口' },
  { key: 'running', label: '运行状态' },
  { key: 'access', label: '访问关系' },
  { key: 'events', label: '最近24小时事件' },
  { key: 'threat', label: '威胁情报' },
] as const;

// ═══════════════════════════════════════════════════════
// 连续滚动定位：点击左侧导航 → 对应区块滑到顶部可视区域
// ═══════════════════════════════════════════════════════

function scrollToSection(key: string): void {
  activeNav.value = key;
  const el = contentPanelRef.value?.querySelector(`[data-section="${key}"]`) as HTMLElement | null;
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetContentScroll(): void {
  requestAnimationFrame(() => {
    const el = contentPanelRef.value;
    if (el) el.scrollTop = 0;
  });
}

function onContentScroll(): void {
  cancelAnimationFrame(scrollSpyRaf);
  scrollSpyRaf = requestAnimationFrame(() => {
    const container = contentPanelRef.value;
    if (!container) return;
    // 滚到底部：高亮最后一个区块
    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 2) {
      activeNav.value = navTabs[navTabs.length - 1]!.key;
      return;
    }
    const thresholdTop = container.getBoundingClientRect().top + 8;
    let current: string = navTabs[0].key;
    for (const tab of navTabs) {
      const el = container.querySelector(`[data-section="${tab.key}"]`) as HTMLElement | null;
      if (el && el.getBoundingClientRect().top <= thresholdTop) {
        current = tab.key;
      }
    }
    activeNav.value = current;
  });
}

// ═══════════════════════════════════════════════════════
// 工具函数
// ═══════════════════════════════════════════════════════

function truncate(text: string | undefined, max: number): string {
  if (!text) return '';
  return text.length > max ? text.slice(0, max) + '…' : text;
}

function categoryTagType(cat: AssetCategory): 'success' | 'warning' | 'info' | 'danger' {
  const map: Record<AssetCategory, 'success' | 'warning' | 'info' | 'danger'> = {
    '服务器': 'success',
    '网络设备': 'warning',
    '安全设备': 'danger',
    '存储设备': 'info',
    '其他': 'info',
  };
  return map[cat] ?? 'info';
}

function retryLoad(): void {
  if (store.activeAssetId) {
    store.loadDetail(store.activeAssetId);
  }
}
</script>

<style scoped>
/* ═══════════════════════════════════════════════════════
   Header
   ═══════════════════════════════════════════════════════ */
.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.drawer-header__title {
  font-size: 16px;
  font-weight: 600;
}

/* ═══════════════════════════════════════════════════════
   顶部摘要栏
   ═══════════════════════════════════════════════════════ */
.summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 6px;
  margin-bottom: 12px;
}
.summary-bar__left {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.summary-name {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.summary-meta {
  font-size: 12px;
  color: #909399;
}

/* ═══════════════════════════════════════════════════════
   主布局
   ═══════════════════════════════════════════════════════ */
.drawer-main {
  display: flex;
  gap: 0;
  min-height: 400px;
}

.drawer-right {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.drawer-right--profile {
  gap: 12px;
}
.drawer-right--profile .summary-bar {
  margin-bottom: 0;
  flex-shrink: 0;
}
.drawer-right-main {
  flex: 1;
  min-height: 0;
  display: flex;
}
.drawer-right--profile .content-panel {
  padding-left: 16px;
  flex: 1;
  min-height: 0;
  max-height: none;
}
.drawer-main--profile {
  flex: 1;
  min-height: 0;
}
.drawer-body--profile {
  height: calc(100vh - 120px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.nav-panel {
  width: 140px;
  flex-shrink: 0;
  border-right: 1px solid #ebeef5;
}
.nav-item {
  padding: 10px 12px;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
  border-left: 2px solid transparent;
  transition: color 0.2s, border-color 0.2s, background 0.2s;
}
.nav-item:hover {
  color: #303133;
  background: #f5f7fa;
}
.nav-item--active {
  color: var(--el-color-primary);
  font-weight: 600;
  border-left-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

/* ═══════════════════════════════════════════════════════
   画像模式左侧 IP 列表
   ═══════════════════════════════════════════════════════ */
.profile-panel {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  margin-right: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-bg-color-overlay);
  overflow: hidden;
}
.profile-panel__filter {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.profile-panel__filter .el-input {
  flex: 1;
  min-width: 0;
}
.profile-panel__size {
  width: 72px;
  flex-shrink: 0;
}
.profile-panel__list {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 4px;
}
.profile-ip-item {
  display: flex;
  align-items: center;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.15s;
}
.profile-ip-item:hover {
  background: var(--el-fill-color-light);
}
.profile-ip-item--active {
  background: var(--el-color-primary-light-9);
}
.profile-ip-item__text {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile-ip-item__name {
  color: var(--el-color-primary);
}
.profile-ip-item--active .profile-ip-item__text {
  color: var(--el-color-primary);
}

.content-panel {
  flex: 1;
  min-width: 0;
  padding-left: 16px;
  max-height: 480px;
  overflow-y: auto;
}
.content-panel::-webkit-scrollbar {
  width: 6px;
}
.content-panel::-webkit-scrollbar-thumb {
  background: #dcdfe6;
  border-radius: 3px;
}
.content-panel::-webkit-scrollbar-track {
  background: transparent;
}
/* 底部占位：确保最后一个区块也能滑到容器顶部 */
.content-panel::after {
  content: '';
  display: block;
  height: 100%;
}

/* ═══════════════════════════════════════════════════════
   信息区域
   ═══════════════════════════════════════════════════════ */
.info-section__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin: 0 0 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid #ebeef5;
}
.info-section + .info-section {
  margin-top: 20px;
}
.info-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 24px;
}
.info-item {
  display: flex;
  gap: 8px;
  font-size: 13px;
  line-height: 1.8;
}
.info-item__label {
  color: #909399;
  white-space: nowrap;
  min-width: 80px;
}
.info-item__value {
  color: #303133;
  word-break: break-all;
}

.relation-tag {
  margin-right: 4px;
}

.table-wrap {
  margin-top: 4px;
}

/* ═══════════════════════════════════════════════════════
   运行状态
   ═══════════════════════════════════════════════════════ */
.running-charts {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.running-chart-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 6px;
}
.running-chart-item__label {
  font-size: 13px;
  color: #606266;
  min-width: 90px;
}
.running-chart-item__value {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  min-width: 50px;
}
.running-chart-placeholder {
  flex: 1;
  height: 40px;
  background: #ebeef5;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: #c0c4cc;
}

/* ═══════════════════════════════════════════════════════
   空态
   ═══════════════════════════════════════════════════════ */
.empty-state {
  text-align: center;
  color: #909399;
  padding: 24px;
  font-size: 13px;
}
</style>
