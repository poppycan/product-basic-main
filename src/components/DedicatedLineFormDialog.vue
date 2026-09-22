<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { CARRIER_OPTIONS, type DedicatedLineForm } from '@/types/dedicated-line';

const props = defineProps<{
  visible: boolean;
  mode: 'add' | 'edit';
  initialData?: DedicatedLineForm;
}>();

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void;
  (e: 'save', data: DedicatedLineForm, continueAdd: boolean): void;
}>();

const formRef = ref<FormInstance>();
const saving = ref(false);

const defaultForm = (): DedicatedLineForm => ({
  code: '',
  name: '',
  type: '',
  businessDomain: '',
  localIp: '',
  remoteIp: '',
  enabled: true,
  principal: '',
  principalPhone: '',
  principalEmail: '',
  carrier: '',
  bandwidth: undefined,
  groupId: '',
  remark: '',
  targetSegments: [],
});

const form = reactive<DedicatedLineForm>(defaultForm());

// 目标网段搜索关键字
const segmentKeyword = ref('');

// 过滤后的目标网段列表
const filteredSegments = computed(() => {
  if (!segmentKeyword.value.trim()) return form.targetSegments;
  const kw = segmentKeyword.value.trim();
  return form.targetSegments.filter(
    (seg) => seg.ip.includes(kw) || String(seg.mask).includes(kw),
  );
});

const rules: FormRules = {
  name: [{ required: true, message: '请输入专线名称', trigger: 'blur' }],
  localIp: [
    {
      pattern: /^(\d{1,3}\.){3}\d{1,3}$/,
      message: '请输入正确的 IP 地址格式',
      trigger: 'blur',
    },
  ],
  remoteIp: [
    {
      pattern: /^(\d{1,3}\.){3}\d{1,3}$/,
      message: '请输入正确的 IP 地址格式',
      trigger: 'blur',
    },
  ],
};

const dialogTitle = computed(() => (props.mode === 'add' ? '添加' : '编辑'));

watch(
  () => props.visible,
  (val) => {
    if (val) {
      segmentKeyword.value = '';
      if (props.mode === 'add') {
        Object.assign(form, defaultForm());
      } else if (props.initialData) {
        Object.assign(form, { ...defaultForm(), ...props.initialData });
      }
      formRef.value?.clearValidate();
    }
  },
);

function addSegment() {
  form.targetSegments.push({ ip: '', mask: 24 });
}

function removeSegment(index: number) {
  form.targetSegments.splice(index, 1);
}

function removeAllSegments() {
  form.targetSegments = [];
}

function handleClose() {
  emit('update:visible', false);
}

async function handleSave(continueAdd: boolean) {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  // 校验目标网段 IP 格式
  for (let i = 0; i < form.targetSegments.length; i++) {
    const seg = form.targetSegments[i]!;
    if (!seg.ip.trim()) {
      ElMessage.warning(`第 ${i + 1} 行目标网段 IP 不能为空`);
      return;
    }
    const ipPattern = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (!ipPattern.test(seg.ip.trim())) {
      ElMessage.warning(`第 ${i + 1} 行目标网段 IP 格式不正确`);
      return;
    }
    if (seg.mask < 0 || seg.mask > 32) {
      ElMessage.warning(`第 ${i + 1} 行掩码范围应为 0-32`);
      return;
    }
  }

  saving.value = true;
  try {
    emit('save', { ...form }, continueAdd);
    if (!continueAdd) {
      emit('update:visible', false);
    } else {
      // 保存并继续：保留当前表单（ID 清空），不清空目标网段
      form.code = '';
      form.name = '';
      formRef.value?.clearValidate();
    }
  } finally {
    saving.value = false;
  }
}

// 专线组模拟数据（后续从接口获取）
const lineGroupOptions = [
  { value: 'g1', label: '华东专线组' },
  { value: 'g2', label: '华南专线组' },
  { value: 'g3', label: '跨境专线组' },
];
</script>

<template>
  <ElDialog
    :model-value="visible"
    :title="dialogTitle"
    width="680px"
    :close-on-click-modal="false"
    destroy-on-close
    @update:model-value="emit('update:visible', $event)"
  >
    <div class="dedicated-line-form">
      <ElForm ref="formRef" :model="form" :rules="rules" label-width="100px" label-position="right">
        <!-- 基础信息 -->
        <div class="form-section-title">基础信息</div>
        <ElRow :gutter="16">
          <ElCol :span="12">
            <ElFormItem label="编号" prop="code">
              <ElInput v-model="form.code" placeholder="请输入编号" />
            </ElFormItem>
          </ElCol>
          <ElCol :span="12">
            <ElFormItem label="名称" prop="name">
              <ElInput v-model="form.name" placeholder="请输入名称" />
            </ElFormItem>
          </ElCol>
        </ElRow>
        <ElRow :gutter="16">
          <ElCol :span="12">
            <ElFormItem label="类型" prop="type">
              <ElInput v-model="form.type" placeholder="请输入类型" />
            </ElFormItem>
          </ElCol>
          <ElCol :span="12">
            <ElFormItem label="业务域" prop="businessDomain">
              <ElInput v-model="form.businessDomain" placeholder="请输入业务域" />
            </ElFormItem>
          </ElCol>
        </ElRow>
        <ElRow :gutter="16">
          <ElCol :span="12">
            <ElFormItem label="本端IP" prop="localIp">
              <ElInput v-model="form.localIp" placeholder="请输入本端IP" />
            </ElFormItem>
          </ElCol>
          <ElCol :span="12">
            <ElFormItem label="对端IP" prop="remoteIp">
              <ElInput v-model="form.remoteIp" placeholder="请输入对端IP" />
            </ElFormItem>
          </ElCol>
        </ElRow>
        <ElRow :gutter="16">
          <ElCol :span="12">
            <ElFormItem label="专线状态">
              <ElSwitch
                :model-value="form.enabled"
                active-text="启用"
                inactive-text="停用"
                @update:model-value="form.enabled = $event"
              />
            </ElFormItem>
          </ElCol>
          <ElCol :span="12">
            <ElFormItem label="运营商">
              <ElSelect v-model="form.carrier" placeholder="请选择运营商" clearable>
                <ElOption
                  v-for="opt in CARRIER_OPTIONS"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </ElSelect>
            </ElFormItem>
          </ElCol>
        </ElRow>

        <!-- 负责人信息 -->
        <div class="form-section-title">负责人信息</div>
        <ElRow :gutter="16">
          <ElCol :span="8">
            <ElFormItem label="负责人">
              <ElInput v-model="form.principal" placeholder="请输入负责人" />
            </ElFormItem>
          </ElCol>
          <ElCol :span="8">
            <ElFormItem label="负责人电话">
              <ElInput v-model="form.principalPhone" placeholder="请输入电话" />
            </ElFormItem>
          </ElCol>
          <ElCol :span="8">
            <ElFormItem label="负责人邮箱">
              <ElInput v-model="form.principalEmail" placeholder="请输入邮箱" />
            </ElFormItem>
          </ElCol>
        </ElRow>

        <!-- 其他信息 -->
        <div class="form-section-title">其他信息</div>
        <ElRow :gutter="16">
          <ElCol :span="12">
            <ElFormItem label="带宽大小">
              <ElInputNumber
                v-model="form.bandwidth"
                :min="0"
                :max="100000"
                placeholder="请输入带宽"
                style="width: 100%"
              />
              <span class="unit-suffix">M</span>
            </ElFormItem>
          </ElCol>
          <ElCol :span="12">
            <ElFormItem label="专线组">
              <ElSelect v-model="form.groupId" placeholder="请选择专线组" clearable>
                <ElOption
                  v-for="g in lineGroupOptions"
                  :key="g.value"
                  :label="g.label"
                  :value="g.value"
                />
              </ElSelect>
            </ElFormItem>
          </ElCol>
        </ElRow>
        <ElFormItem label="备注">
          <ElInput v-model="form.remark" type="textarea" :rows="2" placeholder="请输入备注" />
        </ElFormItem>

        <!-- 专线目标网段 -->
        <div class="form-section-title form-section-title--segments">
          <span>专线目标网段</span>
          <div class="segment-actions">
            <ElButton type="primary" text size="small" @click="addSegment">添加</ElButton>
            <ElButton
              type="danger"
              text
              size="small"
              :disabled="form.targetSegments.length === 0"
              @click="removeAllSegments"
            >
              全部删除
            </ElButton>
          </div>
        </div>
        <div v-if="form.targetSegments.length > 0" class="segment-keyword">
          <ElInput
            v-model="segmentKeyword"
            placeholder="关键字"
            size="small"
            clearable
            style="width: 240px"
          />
        </div>
        <div class="segment-table">
          <div class="segment-table__header">
            <span class="segment-table__col-ip">IP 地址</span>
            <span class="segment-table__col-mask">掩码</span>
            <span class="segment-table__col-action">操作</span>
          </div>
          <div
            v-for="(seg, idx) in filteredSegments"
            :key="idx"
            class="segment-table__row"
          >
            <span class="segment-table__col-ip">
              <ElInput
                v-model="seg.ip"
                placeholder="如 10.0.0.0"
                size="small"
              />
            </span>
            <span class="segment-table__col-mask">
              <ElInputNumber
                v-model="seg.mask"
                :min="0"
                :max="32"
                size="small"
                style="width: 100%"
              />
            </span>
            <span class="segment-table__col-action">
              <ElButton type="danger" text size="small" @click="removeSegment(idx)">删除</ElButton>
            </span>
          </div>
          <div v-if="form.targetSegments.length === 0" class="segment-table__empty">
            暂无目标网段，请点击「添加」按钮新增
          </div>
        </div>
      </ElForm>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <ElButton @click="handleClose">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="handleSave(false)">保存</ElButton>
        <ElButton type="primary" :loading="saving" plain @click="handleSave(true)">保存并继续</ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
.dedicated-line-form {
  max-height: 520px;
  overflow-y: auto;
}

.form-section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 12px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--color-border-light);
}

.form-section-title--segments {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.segment-actions {
  display: flex;
  gap: 4px;
}

.segment-keyword {
  margin-bottom: 8px;
}

.segment-table {
  border: 1px solid var(--color-border);
  border-radius: 6px;
  overflow: hidden;
}

.segment-table__header {
  display: flex;
  align-items: center;
  background: var(--color-background-soft);
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.segment-table__row {
  display: flex;
  align-items: center;
  padding: 6px 12px;
  border-top: 1px solid var(--color-border-light);
}

.segment-table__col-ip {
  flex: 1;
  padding-right: 8px;
}

.segment-table__col-mask {
  width: 100px;
  padding-right: 8px;
}

.segment-table__col-action {
  width: 60px;
  text-align: center;
}

.segment-table__empty {
  padding: 24px;
  text-align: center;
  color: var(--color-text-placeholder);
  font-size: 13px;
}

.unit-suffix {
  margin-left: 6px;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
