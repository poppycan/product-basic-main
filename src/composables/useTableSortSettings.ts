import { computed, ref, type Ref, type UnwrapNestedRefs } from 'vue';
import type { ColumnDef } from '@/types/table-column-setting';

/** 排序字段定义（从 ColumnDef 自动提取后平铺展示） */
export interface SortFieldDef {
  /** 数据字段 key */
  key: string;
  /** 显示名称 */
  label: string;
  /** 字段类型 */
  type?: 'number' | 'time' | 'text';
}

export interface UseTableSortSettingsOptions {
  /** localStorage 存储键名前缀，用于持久化排序偏好 */
  storageKey: string;
  /**
   * 列定义，支持三种形式（解决变量定义时序问题）：
   * - `ColumnDef[]`：静态数组
   * - `Ref<ColumnDef[]>`：响应式引用
   * - `() => ColumnDef[]`：惰性 getter（在 computed 中才调用，避免引用未定义变量）
   *
   * 自动提取所有字段作为排序字段：
   * - 无子字段的列：col.key + col.label
   * - 有子字段的列：提取每个 sub-field 的 key + label
   */
  columnDefs: ColumnDef[] | Ref<ColumnDef[]> | (() => ColumnDef[]);
  /**
   * 额外的排序字段（不在 columnDefs 中但需要支持排序的数据字段）。
   * 例如业务数据中的 `hitRate` 未映射为独立的列字段时，通过此参数补充。
   */
  extraSortFields?: SortFieldDef[];
}

/**
 * 表格排序设置 composable
 *
 * 从列定义中自动提取所有字段作为可排序字段，
 * 管理排序字段选择、排序方向，并通过 localStorage 持久化偏好。
 *
 * 用法：
 *   const sortSettings = reactive(useTableSortSettings({
 *     storageKey: 'myPage.sortSettings',
 *     columnDefs: columnDefs,
 *     extraSortFields: [{ key: 'hitRate', label: '策略命中率', type: 'number' }],
 *   }));
 *   // 排序数据
 *   const sorted = computed(() => sortSettings.sortData(filteredData.value));
 */
export function useTableSortSettings(options: UseTableSortSettingsOptions) {
  const { storageKey, columnDefs, extraSortFields = [] } = options;

  // ── 解析 columnDefs（支持数组/Ref/getter 三种形式） ──
  function resolveColumnDefs(): ColumnDef[] {
    if (typeof columnDefs === 'function') {
      return (columnDefs as () => ColumnDef[])();
    }
    return Array.isArray(columnDefs) ? columnDefs : (columnDefs as Ref<ColumnDef[]>).value;
  }

  // ── 自动提取所有列字段作为排序字段 ──
  const sortFields = computed<SortFieldDef[]>(() => {
    const cols = resolveColumnDefs();
    const map = new Map<string, SortFieldDef>();

    // 从 columnDefs 提取：仅回显列设置中开启显示的字段，隐藏列不纳入
    for (const col of cols) {
      if (col.fields?.length) {
        for (const f of col.fields) {
          if (f.visible !== false && !map.has(f.key)) {
            map.set(f.key, {
              key: f.key,
              label: f.label,
              type: (f as any).fieldType,
            });
          }
        }
      } else {
        if (col.visible !== false && !map.has(col.key)) {
          map.set(col.key, {
            key: col.key,
            label: col.label,
          });
        }
      }
    }

    // extraSortFields 优先级更高，可覆盖同名 key
    for (const f of extraSortFields) {
      map.set(f.key, { ...f });
    }

    return Array.from(map.values());
  });

  // ── 状态 ──
  const sortPopoverVisible = ref(false);
  const sortField = ref<string | null>(null);
  const sortOrder = ref<'asc' | 'desc'>('desc');

  // ── localStorage 恢复 ──
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed.sortField && typeof parsed.sortField === 'string') {
        sortField.value = parsed.sortField;
      }
      if (parsed.sortOrder === 'asc' || parsed.sortOrder === 'desc') {
        sortOrder.value = parsed.sortOrder;
      }
    }
  } catch {
    /* ignore */
  }

  // ── 持久化 ──
  function persist() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          sortField: sortField.value,
          sortOrder: sortOrder.value,
        }),
      );
    } catch {
      /* ignore */
    }
  }

  /** 设置/取消排序字段（点击已选中字段则取消选中） */
  function setSortField(key: string) {
    if (sortField.value === key) {
      sortField.value = null;
    } else {
      sortField.value = key;
    }
    persist();
  }

  /** 直接设置排序字段（不触发 toggle），用于"确定"按钮提交 */
  function commitSortField(key: string | null) {
    sortField.value = key;
    persist();
  }

  /** 设置排序方式 */
  function setSortOrder(order: 'asc' | 'desc') {
    sortOrder.value = order;
    persist();
  }

  /** 切换排序弹窗 */
  function toggleSortPopover() {
    sortPopoverVisible.value = !sortPopoverVisible.value;
  }

  /** 是否有激活的排序 */
  const hasActiveSort = computed(() => sortField.value !== null);

  /** 当前排序字段的 label */
  const currentSortLabel = computed(() => {
    if (!sortField.value) return '';
    return sortFields.value.find((f) => f.key === sortField.value)?.label ?? '';
  });

  /**
   * 对数据数组进行排序（纯前端排序）
   *
   * @param data  原始数据数组
   * @param getValue  可选，自定义取值函数；默认按 `item[key]` 取值
   * @returns 排序后的新数组（不修改原数组）
   */
  function sortData<T extends Record<string, any>>(
    data: T[],
    getValue?: (item: T, key: string) => any,
  ): T[] {
    if (!sortField.value) return data;
    const key = sortField.value;
    const order = sortOrder.value;

    return [...data].sort((a, b) => {
      const va = getValue ? getValue(a, key) : (a as any)[key];
      const vb = getValue ? getValue(b, key) : (b as any)[key];

      // 处理 null/undefined：空值排到最后
      const isNullA = va === null || va === undefined || va === '';
      const isNullB = vb === null || vb === undefined || vb === '';

      if (isNullA && isNullB) return 0;
      if (isNullA) return 1;  // a 空 → a 排后面
      if (isNullB) return -1; // b 空 → b 排后面

      // 时间字符串比较
      if (typeof va === 'string' && typeof vb === 'string') {
        const timeA = Date.parse(va);
        const timeB = Date.parse(vb);
        if (!Number.isNaN(timeA) && !Number.isNaN(timeB)) {
          return order === 'asc' ? timeA - timeB : timeB - timeA;
        }
        // 普通字符串
        return order === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }

      // 数字比较
      const numA = Number(va);
      const numB = Number(vb);
      if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
        return order === 'asc' ? numA - numB : numB - numA;
      }

      // 兜底：字符串比较
      const strA = String(va ?? '');
      const strB = String(vb ?? '');
      return order === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });
  }

  return {
    // 状态
    sortPopoverVisible,
    sortField,
    sortOrder,
    sortFields,
    // 计算属性
    hasActiveSort,
    currentSortLabel,
    // 方法
    setSortField,
    commitSortField,
    setSortOrder,
    toggleSortPopover,
    sortData,
  };
}

/** 与 `reactive(useTableSortSettings(...))` 搭配传给排序设置面板 */
export type TableSortSettingsApi = UnwrapNestedRefs<ReturnType<typeof useTableSortSettings>>;
