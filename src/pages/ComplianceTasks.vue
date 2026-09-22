<script setup lang="ts">
import { reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { InfoFilled, Plus } from '@element-plus/icons-vue';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';
import { mockComplianceTasks } from '@/api/mock/compliance-analysis';
import type { ComplianceTask, ComplianceTaskCycle, ComplianceTaskType } from '@/types/compliance-analysis';

const CYCLE_LABEL: Record<ComplianceTaskCycle, string> = {
  daily: '每天',
  weekly: '每周',
  monthly: '每月',
  quarterly: '每季度',
};

const taskVisible = ref(false);
const editId = ref<string | null>(null);
const form = reactive<{
  name: string;
  type: ComplianceTaskType;
  triggerConfigChange: boolean;
  triggerComplianceChange: boolean;
  scheduleMode: 'immediate' | 'specified';
  scheduleTime: string;
  cycle: ComplianceTaskCycle;
  executeTime: string;
  scope: 'all' | 'group';
  groupId: string;
  emailList: string;
  enabled: boolean;
}>({
  name: '',
  type: 'change',
  triggerConfigChange: true,
  triggerComplianceChange: true,
  scheduleMode: 'immediate',
  scheduleTime: '',
  cycle: 'daily',
  executeTime: '02:00',
  scope: 'all',
  groupId: 'group-1',
  emailList: '',
  enabled: true,
});

const GROUPS = [
  { id: 'group-1', name: '华东区' },
  { id: 'group-2', name: '华北区' },
  { id: 'group-3', name: '华南区' },
];

function openCreate() {
  editId.value = null;
  Object.assign(form, {
    name: '',
    type: 'change',
    triggerConfigChange: true,
    triggerComplianceChange: true,
    scheduleMode: 'immediate',
    scheduleTime: '',
    cycle: 'daily',
    executeTime: '02:00',
    scope: 'all',
    groupId: 'group-1',
    emailList: '',
    enabled: true,
  });
  taskVisible.value = true;
}

function openEdit(row: ComplianceTask) {
  editId.value = row.id;
  Object.assign(form, {
    name: row.name,
    type: row.type,
    triggerConfigChange: row.triggerConfigChange,
    triggerComplianceChange: row.triggerComplianceChange,
    scheduleMode: row.type === 'change' && row.scheduleTime ? 'specified' : 'immediate',
    scheduleTime: row.scheduleTime ?? '',
    cycle: row.cycle ?? 'daily',
    executeTime: row.scheduleTime ?? '02:00',
    scope: row.scope,
    groupId: row.groupId ?? 'group-1',
    emailList: row.emailList ?? '',
    enabled: row.enabled,
  });
  taskVisible.value = true;
}

function saveTask() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写任务名');
    return;
  }
  if (form.type === 'change') {
    if (!form.triggerConfigChange && !form.triggerComplianceChange) {
      ElMessage.warning('请至少选择一种触发条件');
      return;
    }
    if (form.scheduleMode === 'specified' && !form.scheduleTime) {
      ElMessage.warning('请填写指定分析时间');
      return;
    }
  }
  const scheduleTime = form.type === 'change' ? (form.scheduleMode === 'specified' ? form.scheduleTime : undefined) : form.executeTime;
  if (editId.value) {
    const t = mockComplianceTasks.find((x) => x.id === editId.value);
    if (t) {
      Object.assign(t, {
        name: form.name,
        type: form.type,
        triggerConfigChange: form.triggerConfigChange,
        triggerComplianceChange: form.triggerComplianceChange,
        scheduleTime,
        cycle: form.type === 'periodic' ? form.cycle : undefined,
        scope: form.scope,
        groupId: form.scope === 'group' ? form.groupId : undefined,
        emailList: form.emailList,
        enabled: form.enabled,
      });
    }
    ElMessage.success('已保存任务');
  } else {
    mockComplianceTasks.push({
      id: `task-${Date.now()}`,
      name: form.name,
      type: form.type,
      triggerConfigChange: form.triggerConfigChange,
      triggerComplianceChange: form.triggerComplianceChange,
      scheduleTime,
      cycle: form.type === 'periodic' ? form.cycle : undefined,
      scope: form.scope,
      groupId: form.scope === 'group' ? form.groupId : undefined,
      emailList: form.emailList,
      enabled: form.enabled,
    });
    ElMessage.success('已新建任务');
  }
  taskVisible.value = false;
}

function onStatusChange(row: ComplianceTask) {
  ElMessage.success(`${row.name} 已${row.enabled ? '启用' : '停用'}`);
}

async function removeTask(row: ComplianceTask) {
  if (row.isDefault) {
    ElMessage.warning('默认任务不可删除');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定删除任务「${row.name}」？`, '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
    const idx = mockComplianceTasks.findIndex((t) => t.id === row.id);
    if (idx >= 0) mockComplianceTasks.splice(idx, 1);
    ElMessage.success('已删除');
  } catch {
    // 取消
  }
}

function runTask(row: ComplianceTask) {
  ElMessage.success(`已手动执行任务「${row.name}」（占位）`);
}

function typeLabel(row: ComplianceTask): string {
  if (row.isDefault) return '默认';
  return row.type === 'change' ? '配置变化' : '周期';
}

function scheduleText(row: ComplianceTask): string {
  if (row.type === 'change') {
    return row.scheduleTime ? `变更后 ${row.scheduleTime} 执行` : '变更立即执行';
  }
  return `${CYCLE_LABEL[row.cycle ?? 'daily']} ${row.scheduleTime ?? '-'}`;
}
</script>

<template>
  <section class="compliance-task-page">
    <PageHeader title="合规检查任务" subtitle="自定义合规检查与自动报告" variant="simple">
      <template #actions>
        <DialogPrototypeDoc
          doc-url="/docs/pages/compliance-analysis/tasks.md"
          business-short-name="合规检查任务"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <PageContent class="ct-page-content">
      <div class="table-toolbar">
        <ElButton type="primary" size="small" :icon="Plus" @click="openCreate">新建任务</ElButton>
      </div>

      <div class="policy-table-container">
        <ElTable :data="mockComplianceTasks" border height="100%">
          <ElTableColumn prop="name" label="任务名" min-width="180" show-overflow-tooltip />
          <ElTableColumn label="类型" width="100" align="center">
            <template #default="{ row }">{{ typeLabel(row) }}</template>
          </ElTableColumn>
          <ElTableColumn label="触发/周期" min-width="180">
            <template #default="{ row }">{{ scheduleText(row) }}</template>
          </ElTableColumn>
          <ElTableColumn label="范围" width="120" align="center">
            <template #default="{ row }">{{ row.scope === 'all' ? '全部防火墙' : '指定设备组' }}</template>
          </ElTableColumn>
          <ElTableColumn label="邮件发送" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ row.emailList || '-' }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="90" align="center">
            <template #default="{ row }">
              <ElSwitch v-model="row.enabled" @change="onStatusChange(row)" />
            </template>
          </ElTableColumn>
          <ElTableColumn prop="lastRunAt" label="最近执行" width="170" />
          <ElTableColumn label="操作" width="160" class-name="op-column" fixed="right">
            <template #default="{ row }">
              <div class="op-cell">
                <ElButton link type="primary" size="small" @click="runTask(row)">执行</ElButton>
                <ElButton link type="primary" size="small" @click="openEdit(row)">编辑</ElButton>
                <ElButton v-if="!row.isDefault" link type="danger" size="small" @click="removeTask(row)">删除</ElButton>
              </div>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </PageContent>

    <!-- 新建/编辑任务弹窗 -->
    <ElDialog v-model="taskVisible" :title="editId ? '编辑任务' : '新建任务'" width="520px" :close-on-click-modal="false">
      <div class="ct-form">
        <div class="ct-form__field">
          <span class="ct-form__label">任务名</span>
          <ElInput v-model="form.name" placeholder="请输入任务名" />
        </div>
        <div class="ct-form__field">
          <span class="ct-form__label">类型</span>
          <ElRadioGroup v-model="form.type">
            <ElRadio value="change">配置变化触发</ElRadio>
            <ElRadio value="periodic">周期任务</ElRadio>
          </ElRadioGroup>
        </div>
        <template v-if="form.type === 'change'">
          <div class="ct-form__field">
            <span class="ct-form__label">触发条件</span>
            <ElCheckbox v-model="form.triggerConfigChange">策略配置变化</ElCheckbox>
            <ElCheckbox v-model="form.triggerComplianceChange">合规配置变化</ElCheckbox>
          </div>
          <div class="ct-form__field">
            <span class="ct-form__label">分析时间</span>
            <ElRadioGroup v-model="form.scheduleMode">
              <ElRadio value="immediate">立即</ElRadio>
              <ElRadio value="specified">指定</ElRadio>
            </ElRadioGroup>
            <ElTimePicker
              v-if="form.scheduleMode === 'specified'"
              v-model="form.scheduleTime"
              format="HH:mm"
              value-format="HH:mm"
              placeholder="指定时间"
              style="width: 120px"
            />
          </div>
        </template>
        <template v-else>
          <div class="ct-form__field">
            <span class="ct-form__label">周期</span>
            <ElSelect v-model="form.cycle" style="width: 160px">
              <ElOption value="daily" label="每天" />
              <ElOption value="weekly" label="每周" />
              <ElOption value="monthly" label="每月" />
              <ElOption value="quarterly" label="每季度" />
            </ElSelect>
          </div>
          <div class="ct-form__field">
            <span class="ct-form__label">执行时间</span>
            <ElTimePicker v-model="form.executeTime" format="HH:mm" value-format="HH:mm" placeholder="执行时间" style="width: 120px" />
          </div>
        </template>
        <div class="ct-form__field">
          <span class="ct-form__label">范围</span>
          <ElRadioGroup v-model="form.scope">
            <ElRadio value="all">全部防火墙</ElRadio>
            <ElRadio value="group">指定设备组</ElRadio>
          </ElRadioGroup>
          <ElSelect v-if="form.scope === 'group'" v-model="form.groupId" style="width: 160px">
            <ElOption v-for="g in GROUPS" :key="g.id" :value="g.id" :label="g.name" />
          </ElSelect>
        </div>
        <div class="ct-form__field">
          <span class="ct-form__label">报告发送</span>
          <ElInput v-model="form.emailList" placeholder="邮箱，多个用分号分隔（仅发送报告附件）" />
        </div>
      </div>
      <template #footer>
        <ElButton @click="taskVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveTask">保存</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.compliance-task-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.ct-page-content {
  padding: 16px;
}

.ct-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ct-form__field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex-wrap: wrap;
}

.ct-form__label {
  width: 76px;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 32px;
}
</style>
