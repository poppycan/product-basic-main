<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  InfoFilled,
  Monitor,
  BrushFilled,
  ChatLineRound,
  Guide,
  EditPen,
    CircleCheck,
    Connection,
    Files,
} from '@element-plus/icons-vue';
  import { ElMessage } from 'element-plus';
  import type { UploadFile } from 'element-plus';
import { useI18n } from 'vue-i18n';
import PageHeader from '@/components/PageHeader.vue';
import PageContent from '@/components/PageContent.vue';
import DialogPrototypeDoc from '@/components/DialogPrototypeDoc.vue';

let xlsxModulePromise: Promise<typeof import('xlsx')> | null = null;

function loadXlsx() {
  if (!xlsxModulePromise) {
    xlsxModulePromise = import('xlsx');
  }
  return xlsxModulePromise;
}

interface RoleConfig {
  role: string;
  personIndex: number;
  hoursIndex: number;
}

interface GanttTask {
  task: string;
  person: string;
  role: string;
  hours: number;
  start: Date;
  end: Date;
}

interface PersonTimelineSegment {
  needName: string;
  role: string;
  hours: number;
  start: Date;
  end: Date;
}

interface PersonTimelineRow {
  person: string;
  totalHours: number;
  start: Date;
  end: Date;
  segments: PersonTimelineSegment[];
}

interface PersonListRow {
  person: string;
  role: string;
  hours: number;
  start: Date;
  end: Date;
}

interface ListTaskItem {
  taskName: string;
  person: string;
  role: string;
  hours: number;
}

interface BuildTaskOptions {
  scheduleStart: Date;
  dailyWorkHours: number;
  excludedDateRange: [Date, Date] | null;
  autoExcludeHoliday: boolean;
}

const { t } = useI18n();
const router = useRouter();

const GANTT_DEMO_CSV = `需求排期,甘特图演示,,,,,,,,,,,,,,
说明,前两行会被跳过,,,,,,,,,,,,,,
1,首页 single 甘特图入口,,,,,张三,1.5,李四,2.0,王五,1.0,赵六,0.5,,,
2,, ,,,,张三,0.5,李四,1.0,,,赵六,1.0,,,
3,策略变更联调,,,,,王五,2.2,李四,1.2,王五,2.8,赵六,1.5,,,
4,报表验收,,,,,张三,1.0,,,王五,1.5,赵六,0.8,,,
`;

const rolesConfig: RoleConfig[] = [
  { role: '设计', personIndex: 6, hoursIndex: 7 },
  { role: '前端', personIndex: 8, hoursIndex: 9 },
  { role: '后端', personIndex: 10, hoursIndex: 11 },
  { role: '测试', personIndex: 12, hoursIndex: 13 },
];

const ganttDialogVisible = ref(false);
const ganttCsvInput = ref(GANTT_DEMO_CSV);
const ganttRefreshSeed = ref(Date.now());
const ganttError = ref('');
const importTimestamp = ref<Date | null>(null);
const importedFileName = ref('');
const importedTaskCount = ref(0);

const scheduleStart = ref(resolveDefaultScheduleStart(new Date()));
const dailyWorkHours = ref(8);
const excludedDateRange = ref<[Date, Date] | null>(null);
const excludedDateRangeTemp = ref<[Date, Date] | null>(null);
const excludeDateDialogVisible = ref(false);
const autoExcludeHoliday = ref(true);
const showCsvSection = ref(true);
const showTimelineSection = ref(true);
const showListSection = ref(true);

const CN_HOLIDAYS = new Set([
  '2025-01-01',
  '2025-01-28',
  '2025-01-29',
  '2025-01-30',
  '2025-01-31',
  '2025-02-01',
  '2025-02-02',
  '2025-04-04',
  '2025-04-05',
  '2025-04-06',
  '2025-05-01',
  '2025-05-02',
  '2025-05-03',
  '2025-05-04',
  '2025-05-05',
  '2025-05-31',
  '2025-06-01',
  '2025-06-02',
  '2025-10-01',
  '2025-10-02',
  '2025-10-03',
  '2025-10-04',
  '2025-10-05',
  '2025-10-06',
  '2025-10-07',
  '2025-10-08',
  '2026-01-01',
  '2026-02-17',
  '2026-02-18',
  '2026-02-19',
  '2026-02-20',
  '2026-02-21',
  '2026-02-22',
  '2026-02-23',
  '2026-04-05',
  '2026-04-06',
  '2026-05-01',
  '2026-05-02',
  '2026-05-03',
  '2026-05-04',
  '2026-05-05',
  '2026-06-19',
  '2026-06-20',
  '2026-06-21',
  '2026-09-25',
  '2026-09-26',
  '2026-09-27',
  '2026-10-01',
  '2026-10-02',
  '2026-10-03',
  '2026-10-04',
  '2026-10-05',
  '2026-10-06',
  '2026-10-07',
  '2027-01-01',
  '2027-02-06',
  '2027-02-07',
  '2027-02-08',
  '2027-02-09',
  '2027-02-10',
  '2027-02-11',
  '2027-02-12',
  '2027-04-04',
  '2027-04-05',
  '2027-05-01',
  '2027-05-02',
  '2027-05-03',
  '2027-06-09',
  '2027-06-10',
  '2027-06-11',
  '2027-09-15',
  '2027-09-16',
  '2027-09-17',
  '2027-10-01',
  '2027-10-02',
  '2027-10-03',
  '2027-10-04',
  '2027-10-05',
  '2027-10-06',
  '2027-10-07',
]);

const ganttTasks = computed<GanttTask[]>(() => {
  const parsed = buildGanttTasks(ganttCsvInput.value, ganttRefreshSeed.value, {
    scheduleStart: scheduleStart.value,
    dailyWorkHours: dailyWorkHours.value,
    excludedDateRange: excludedDateRange.value,
    autoExcludeHoliday: autoExcludeHoliday.value,
  });
  ganttError.value = parsed.error;
  return parsed.tasks;
});

const personTimelineRows = computed<PersonTimelineRow[]>(() => {
  const grouped = new Map<string, GanttTask[]>();

  for (const task of ganttTasks.value) {
    const bucket = grouped.get(task.person) ?? [];
    bucket.push(task);
    grouped.set(task.person, bucket);
  }

  const rows: PersonTimelineRow[] = [];
  for (const [person, tasks] of grouped) {
    const sortedTasks = [...tasks].sort((a, b) => a.start.getTime() - b.start.getTime());
    if (!sortedTasks.length) {
      continue;
    }

    const segments: PersonTimelineSegment[] = sortedTasks.map((task) => ({
      needName: extractNeedName(task.task, task.role),
      role: task.role,
      hours: task.hours,
      start: task.start,
      end: task.end,
    }));

    const firstSegment = segments[0];
    const lastSegment = segments[segments.length - 1];
    if (!firstSegment || !lastSegment) {
      continue;
    }

    const totalHours = segments.reduce((sum, segment) => sum + segment.hours, 0);
    rows.push({
      person,
      totalHours,
      start: firstSegment.start,
      end: lastSegment.end,
      segments,
    });
  }

  return rows.sort((a, b) => a.start.getTime() - b.start.getTime());
});

const maxPersonHours = computed(() => {
  if (!personTimelineRows.value.length) {
    return 1;
  }
  return Math.max(...personTimelineRows.value.map((row) => row.totalHours), 1);
});

const personListRows = computed<PersonListRow[]>(() =>
  personTimelineRows.value.map((row) => ({
    person: row.person,
    role: [...new Set(row.segments.map((segment) => segment.role))].join('、'),
    hours: row.totalHours,
    start: row.start,
    end: row.end,
  })),
);

const totalHours = computed(() =>
  ganttTasks.value.reduce((sum, task) => sum + task.hours, 0).toFixed(1),
);

const roleHoursSummary = computed(() => {
  const summary = {
    design: 0,
    frontend: 0,
    backend: 0,
  };

  for (const task of ganttTasks.value) {
    if (task.role === '设计') {
      summary.design += task.hours;
    } else if (task.role === '前端') {
      summary.frontend += task.hours;
    } else if (task.role === '后端') {
      summary.backend += task.hours;
    }
  }

  return {
    design: summary.design.toFixed(1),
    frontend: summary.frontend.toFixed(1),
    backend: summary.backend.toFixed(1),
  };
});

const topDevelopersSummary = computed(() => {
  const devRoles = new Set(['设计', '前端', '后端']);
  const personHours = new Map<string, number>();

  for (const task of ganttTasks.value) {
    if (!devRoles.has(task.role)) {
      continue;
    }
    personHours.set(task.person, (personHours.get(task.person) ?? 0) + task.hours);
  }

  const ranking = [...personHours.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([person, hours]) => ({ person, hours: hours.toFixed(1) }));

  const first = ranking[0] ?? null;
  const second = ranking[1] ?? null;

  return {
    first,
    second,
  };
});

const firstTaskStartLabel = computed(() => {
  if (!ganttTasks.value.length) {
    return '-';
  }
  const earliestMs = Math.min(...ganttTasks.value.map((task) => task.start.getTime()));
  const earliest = new Date(earliestMs);
  return formatDateTime(earliest);
});

const excludedDateSummary = computed(() => {
  if (!excludedDateRange.value) {
    return '未设置';
  }
  const [start, end] = excludedDateRange.value;
  return `${formatDate(start)} 至 ${formatDate(end)}`;
});

function extractNeedName(taskLabel: string, role: string): string {
  const suffix = ` - ${role}`;
  if (taskLabel.endsWith(suffix)) {
    return taskLabel.slice(0, -suffix.length);
  }
  return taskLabel;
}

function formatHours(hours: number): string {
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

function resolveDefaultScheduleStart(importDate: Date): Date {
  const start = new Date(importDate);
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  return start;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  result.push(current);
  return result;
}

function normalizeCell(value: string | undefined): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

function isHoliday(date: Date): boolean {
  return CN_HOLIDAYS.has(formatDateKey(date));
}

function dateToDayTimestamp(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function isExcludedDay(date: Date, range: [Date, Date] | null): boolean {
  let inManualRange = false;
  if (range) {
    const current = dateToDayTimestamp(date);
    const start = dateToDayTimestamp(range[0]);
    const end = dateToDayTimestamp(range[1]);
    inManualRange = current >= start && current <= end;
  }

  if (!autoExcludeHoliday.value) {
    return inManualRange;
  }

  return inManualRange || isWeekend(date) || isHoliday(date);
}

function moveToNextDayWorkStart(date: Date, workStartHour: number, workStartMinute: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + 1);
  next.setHours(workStartHour, workStartMinute, 0, 0);
  return next;
}

function normalizeWorkCursor(
  cursor: Date,
  dailyHours: number,
  excludedRange: [Date, Date] | null,
  workStartHour: number,
  workStartMinute: number,
): Date {
  let current = new Date(cursor);

  for (let guard = 0; guard < 3660; guard += 1) {
    if (isExcludedDay(current, excludedRange)) {
      current = moveToNextDayWorkStart(current, workStartHour, workStartMinute);
      continue;
    }

    const dayStart = new Date(current);
    dayStart.setHours(workStartHour, workStartMinute, 0, 0);
    const dayEnd = new Date(dayStart.getTime() + dailyHours * 60 * 60 * 1000);

    if (current < dayStart) {
      current = dayStart;
      continue;
    }

    if (current >= dayEnd) {
      current = moveToNextDayWorkStart(current, workStartHour, workStartMinute);
      continue;
    }

    return current;
  }

  return current;
}

function addWorkingHours(
  start: Date,
  hours: number,
  dailyHours: number,
  excludedRange: [Date, Date] | null,
  workStartHour: number,
  workStartMinute: number,
): Date {
  let remaining = Math.max(hours, 0);
  let cursor = normalizeWorkCursor(
    start,
    dailyHours,
    excludedRange,
    workStartHour,
    workStartMinute,
  );

  while (remaining > 1e-6) {
    cursor = normalizeWorkCursor(cursor, dailyHours, excludedRange, workStartHour, workStartMinute);
    const dayStart = new Date(cursor);
    dayStart.setHours(workStartHour, workStartMinute, 0, 0);
    const dayEnd = new Date(dayStart.getTime() + dailyHours * 60 * 60 * 1000);
    const available = Math.max((dayEnd.getTime() - cursor.getTime()) / (60 * 60 * 1000), 0);

    if (available <= 0) {
      cursor = moveToNextDayWorkStart(cursor, workStartHour, workStartMinute);
      continue;
    }

    const consume = Math.min(available, remaining);
    cursor = new Date(cursor.getTime() + consume * 60 * 60 * 1000);
    remaining -= consume;

    if (remaining > 1e-6) {
      cursor = moveToNextDayWorkStart(cursor, workStartHour, workStartMinute);
    }
  }

  return cursor;
}

function escapeCsvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function resolveRoleName(inputRole: string): string {
  const value = inputRole.trim().toLowerCase();
  if (!value) {
    return '前端';
  }
  if (value.includes('设计') || value.includes('ui') || value.includes('ux')) {
    return '设计';
  }
  if (value.includes('前端') || value.includes('frontend') || value === 'fe') {
    return '前端';
  }
  if (
    value.includes('后端') ||
    value.includes('backend') ||
    value.includes('server') ||
    value === 'be'
  ) {
    return '后端';
  }
  if (value.includes('测试') || value.includes('qa') || value.includes('test')) {
    return '测试';
  }
  return '前端';
}

function findHeaderByRules(headers: string[], rules: RegExp[]): string | null {
  for (const header of headers) {
    const candidate = header.trim();
    for (const rule of rules) {
      if (rule.test(candidate)) {
        return header;
      }
    }
  }
  return null;
}

function findRolePersonHeader(headers: string[], rules: RegExp[]): string | null {
  for (const header of headers) {
    const candidate = header.trim();
    if (!candidate || /工时|hours?/i.test(candidate)) {
      continue;
    }
    for (const rule of rules) {
      if (rule.test(candidate)) {
        return header;
      }
    }
  }
  return null;
}

function findRoleHoursHeader(headers: string[], rules: RegExp[]): string | null {
  for (const header of headers) {
    const candidate = header.trim();
    if (!candidate) {
      continue;
    }
    for (const rule of rules) {
      if (rule.test(candidate)) {
        return header;
      }
    }
  }
  return null;
}

function extractListTaskItems(rows: Record<string, unknown>[]): ListTaskItem[] {
  const headers = Object.keys(rows[0] ?? {});
  const taskKey = findHeaderByRules(headers, [
    /需求名称/i,
    /需求.*名/i,
    /任务名称/i,
    /^任务$/i,
    /^需求$/i,
    /task/i,
    /title/i,
  ]);

  if (!taskKey) {
    throw new Error('未识别到“需求名称”列。');
  }

  const wideRoleHeaders = [
    {
      role: '设计',
      personKey: findRolePersonHeader(headers, [/设计人员/i, /设计师/i, /^设计$/i]),
      hoursKey: findRoleHoursHeader(headers, [/设计工时/i, /设计.*hours?/i]),
    },
    {
      role: '前端',
      personKey: findRolePersonHeader(headers, [/前端人员/i, /^前端$/i, /frontend/i]),
      hoursKey: findRoleHoursHeader(headers, [/前端工时/i, /前端.*hours?/i, /frontend.*hours?/i]),
    },
    {
      role: '后端',
      personKey: findRolePersonHeader(headers, [/后端人员/i, /^后端$/i, /backend/i]),
      hoursKey: findRoleHoursHeader(headers, [/后端工时/i, /后端.*hours?/i, /backend.*hours?/i]),
    },
    {
      role: '测试',
      personKey: findRolePersonHeader(headers, [/测试人员/i, /^测试$/i, /qa/i, /策略人员/i, /^策略$/i]),
      hoursKey: findRoleHoursHeader(headers, [
        /测试工时/i,
        /测试.*hours?/i,
        /策略.*工时/i,
        /策略及测试工时/i,
      ]),
    },
  ];

  const hasWideRolePairs = wideRoleHeaders.some((item) => item.personKey && item.hoursKey);

  if (hasWideRolePairs) {
    const items: ListTaskItem[] = [];
    for (const row of rows) {
      const taskName = normalizeCell(String(row[taskKey] ?? ''));
      if (!taskName) {
        continue;
      }

      for (const roleHeader of wideRoleHeaders) {
        if (!roleHeader.personKey || !roleHeader.hoursKey) {
          continue;
        }

        const person = normalizeCell(String(row[roleHeader.personKey] ?? ''));
        const hoursText = normalizeCell(String(row[roleHeader.hoursKey] ?? ''));
        const hours = Number.parseFloat(hoursText || '0');

        if (!person || !Number.isFinite(hours) || hours <= 0) {
          continue;
        }

        items.push({
          taskName,
          person,
          role: roleHeader.role,
          hours,
        });
      }
    }

    if (!items.length) {
      throw new Error(
        '未提取到有效记录，请检查以下列是否有值：需求名称、设计人员/设计工时、前端/前端工时、后端/后端工时、测试(或策略)/测试工时。',
      );
    }

    return items;
  }

  const personKey = findHeaderByRules(headers, [
    /人员/i,
    /负责人/i,
    /姓名/i,
    /owner/i,
    /person/i,
    /assignee/i,
  ]);
  const hoursKey = findHeaderByRules(headers, [
    /工时/i,
    /时长/i,
    /hours?/i,
    /workload/i,
    /effort/i,
  ]);
  const roleKey = findHeaderByRules(headers, [/角色/i, /岗位/i, /role/i]);

  if (!personKey || !hoursKey) {
    throw new Error('未识别到必要列，请确保列表至少包含“需求名称/任务名称、人员、工时”列。');
  }

  const items: ListTaskItem[] = [];
  for (const row of rows) {
    const taskName = normalizeCell(String(row[taskKey] ?? ''));
    const person = normalizeCell(String(row[personKey] ?? ''));
    const hoursText = normalizeCell(String(row[hoursKey] ?? ''));
    const hours = Number.parseFloat(hoursText || '0');
    const role = resolveRoleName(roleKey ? String(row[roleKey] ?? '') : '');

    if (!taskName || !person || !Number.isFinite(hours) || hours <= 0) {
      continue;
    }

    items.push({ taskName, person, role, hours });
  }

  if (!items.length) {
    throw new Error('列表中未提取到有效记录，请检查需求名称、人员和工时是否有值。');
  }

  return items;
}

function generateCsvFromList(items: ListTaskItem[]): string {
  const grouped = new Map<string, Record<string, ListTaskItem[]>>();

  for (const item of items) {
    if (!grouped.has(item.taskName)) {
      grouped.set(item.taskName, {});
    }
    const role = rolesConfig.some((cfg) => cfg.role === item.role) ? item.role : '前端';
    const roleMap = grouped.get(item.taskName)!;
    if (!roleMap[role]) {
      roleMap[role] = [];
    }
    roleMap[role].push(item);
  }

  const lines: string[] = [
    '需求排期,导入生成,,,,,,,,,,,,,,',
    '说明,根据本地列表自动生成 CSV 数据源,,,,,,,,,,,,,,',
  ];

  let rowNo = 1;
  for (const [taskName, roleMap] of grouped) {
    const count = Math.max(1, ...rolesConfig.map((cfg) => roleMap[cfg.role]?.length ?? 0));
    for (let index = 0; index < count; index += 1) {
      const cols = new Array(17).fill('');
      cols[0] = String(rowNo);
      cols[1] = index === 0 ? taskName : '';
      for (const cfg of rolesConfig) {
        const cell = roleMap[cfg.role]?.[index];
        if (!cell) {
          continue;
        }
        cols[cfg.personIndex] = cell.person;
        cols[cfg.hoursIndex] = String(cell.hours);
      }
      lines.push(cols.map((col) => escapeCsvCell(col)).join(','));
      rowNo += 1;
    }
  }

  return lines.join('\n');
}

async function importListFile(file: File): Promise<void> {
  const XLSX = await loadXlsx();
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('文件中未找到工作表。');
  }
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    throw new Error('工作表读取失败，请检查文件内容。');
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (!rows.length) {
    throw new Error('列表为空，无法导入。');
  }

  const items = extractListTaskItems(rows);
  const now = new Date();
  ganttCsvInput.value = generateCsvFromList(items);
  importTimestamp.value = now;
  importedFileName.value = file.name;
  importedTaskCount.value = items.length;
  scheduleStart.value = resolveDefaultScheduleStart(now);
  ganttRefreshSeed.value = Date.now();
}

async function downloadImportTemplate(): Promise<void> {
  const XLSX = await loadXlsx();
  const workbook = XLSX.utils.book_new();
  const rows = [
    ['需求名称', '人员', '工时', '角色'],
    ['首页 single 甘特图入口', '张三', 6, '前端'],
    ['首页 single 甘特图入口', '李四', 3, '测试'],
    ['策略变更联调', '王五', 8, '后端'],
    ['报表验收', '赵六', 4, '设计'],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, sheet, '导入模板');

  const fileBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([fileBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '甘特图导入模板.xlsx';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  ElMessage.success('模板下载完成，请按模板列名填写后再导入。');
}

async function downloadGanttExcel(): Promise<void> {
  if (!ganttTasks.value.length) {
    ElMessage.warning('当前没有可导出的甘特图数据。');
    return;
  }

  const XLSX = await loadXlsx();
  const workbook = XLSX.utils.book_new();
  const rows = ganttTasks.value.map((task) => ({
    人员: task.person,
    角色: task.role,
    工时: Number(formatHours(task.hours)),
  }));
  const sheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, sheet, '甘特图数据');

  const fileBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([fileBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '甘特图-人员角色工时.xlsx';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  ElMessage.success('甘特图Excel下载完成。');
}

function handleListUploadChange(uploadFile: UploadFile): void {
  const rawFile = uploadFile.raw;
  if (!rawFile) {
    ElMessage.error('未读取到上传文件，请重试。');
    return;
  }

  void importListFile(rawFile as File)
    .then(() => {
      ElMessage.success(`导入成功：${importedTaskCount.value} 条任务，已生成 CSV 并完成排期。`);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : '列表导入失败，请检查文件格式。';
      ElMessage.error(message);
    });
}

function buildGanttTasks(
  csvText: string,
  refreshSeed: number,
  options: BuildTaskOptions,
): { tasks: GanttTask[]; error: string } {
  if (!Number.isFinite(options.dailyWorkHours) || options.dailyWorkHours <= 0) {
    return { tasks: [], error: '每日工时必须大于 0。' };
  }

  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);

  if (lines.length <= 2) {
    return { tasks: [], error: 'CSV 数据不足：至少需要标题、子标题与 1 行任务数据。' };
  }

  const dataLines = lines.slice(2);
  const workStartHour = options.scheduleStart.getHours();
  const workStartMinute = options.scheduleStart.getMinutes();
  const baseStart = normalizeWorkCursor(
    new Date(options.scheduleStart),
    options.dailyWorkHours,
    options.excludedDateRange,
    workStartHour,
    workStartMinute,
  );
  const personCursors = new Map<string, Date>();
  let currentTaskName = '';
  const tasks: GanttTask[] = [];

  void refreshSeed;

  for (const line of dataLines) {
    const columns = splitCsvLine(line);
    while (columns.length < 17) {
      columns.push('');
    }

    const taskNameCell = normalizeCell(columns[1]);
    if (taskNameCell) {
      currentTaskName = taskNameCell;
    }

    if (!currentTaskName) {
      continue;
    }

    for (const roleInfo of rolesConfig) {
      const person = normalizeCell(columns[roleInfo.personIndex]);
      if (!person) {
        continue;
      }

      const hourText = normalizeCell(columns[roleInfo.hoursIndex]);
      const hours = Number.parseFloat(hourText || '0');

      if (!Number.isFinite(hours) || hours <= 0) {
        continue;
      }

      const personCursor = personCursors.get(person);
      const start = normalizeWorkCursor(
        personCursor ? new Date(personCursor) : new Date(baseStart),
        options.dailyWorkHours,
        options.excludedDateRange,
        workStartHour,
        workStartMinute,
      );
      const end = addWorkingHours(
        start,
        hours,
        options.dailyWorkHours,
        options.excludedDateRange,
        workStartHour,
        workStartMinute,
      );
      personCursors.set(person, new Date(end));

      tasks.push({
        task: `${currentTaskName} - ${roleInfo.role}`,
        person,
        role: roleInfo.role,
        hours,
        start,
        end,
      });
    }
  }

  if (!tasks.length) {
    return { tasks: [], error: '未提取到有效任务，请检查人员列与工时列是否完整。' };
  }

  tasks.sort((a, b) => {
    const personCompare = a.person.localeCompare(b.person, 'zh-CN');
    if (personCompare !== 0) {
      return personCompare;
    }
    return a.start.getTime() - b.start.getTime();
  });

  return { tasks, error: '' };
}

function formatDateTime(date: Date): string {
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolvePersonColor(person: string): string {
  const palette = ['#2f6bf2', '#0f9d58', '#f59f00', '#d9480f', '#0b7285', '#7c4dff'];
  const hash = [...person].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return palette[hash % palette.length] ?? '#2f6bf2';
}

function openGanttDialog() {
  ganttDialogVisible.value = true;
  ganttRefreshSeed.value = Date.now();
}

function refreshGantt() {
  ganttRefreshSeed.value = Date.now();
}

function resetGanttDemoData() {
  ganttCsvInput.value = GANTT_DEMO_CSV;
  importedFileName.value = '';
  importedTaskCount.value = 0;
  importTimestamp.value = null;
  scheduleStart.value = resolveDefaultScheduleStart(new Date());
  dailyWorkHours.value = 8;
  autoExcludeHoliday.value = true;
  excludedDateRange.value = null;
  excludedDateRangeTemp.value = null;
  ganttRefreshSeed.value = Date.now();
}

function openExcludeDateDialog() {
  excludedDateRangeTemp.value = excludedDateRange.value
    ? [new Date(excludedDateRange.value[0]), new Date(excludedDateRange.value[1])]
    : null;
  excludeDateDialogVisible.value = true;
}

function confirmExcludedDateRange() {
  excludedDateRange.value = excludedDateRangeTemp.value
    ? [new Date(excludedDateRangeTemp.value[0]), new Date(excludedDateRangeTemp.value[1])]
    : null;
  excludeDateDialogVisible.value = false;
  ganttRefreshSeed.value = Date.now();
}

function clearExcludedDateRange() {
  excludedDateRangeTemp.value = null;
}

const cards = [
  {
    key: 'layout',
    icon: Monitor,
  },
  {
    key: 'theme',
    icon: BrushFilled,
  },
  {
    key: 'i18n',
    icon: ChatLineRound,
  },
];

// 临时逻辑：始终认为当前无纳管设备，方便预览引导页
const hasManagedDevices = computed(() => false);

function handleGuideEntryClick() {
  // TODO: 后续在此处接入「使用指南」切换逻辑
}

function goToDeviceManagement() {
  void router.push('/device-management');
}

function goToComplianceConfig() {
  void router.push('/analysis/config');
}

function goToPolicyLedger() {
  void router.push('/policy-ledger');
}

function goToPolicyAnalysis() {
  void router.push('/policy-analysis');
}

function goToPolicyChange() {
  void router.push('/policy-change');
}

function goToBackupManagement() {
  void router.push('/reports');
}
</script>

<template>
  <section class="home">
    <PageHeader :title="t('home.title')" :subtitle="t('home.subtitle')" variant="simple">
      <template #actions>
        <ElButton size="small" plain @click="handleGuideEntryClick">使用指南</ElButton>
        <ElButton size="small" type="primary" plain @click="openGanttDialog">甘特图</ElButton>
        <DialogPrototypeDoc
          doc-url="/docs/pages/home.md"
          business-short-name="首页"
          sub-dialog-title="页面说明"
          tooltip-text="页面说明"
          aria-label="页面说明"
          :trigger-icon="InfoFilled"
        />
      </template>
    </PageHeader>

    <ElDialog
      v-model="ganttDialogVisible"
      title="人员任务甘特图（按工时）"
      width="980px"
      top="6vh"
      append-to-body
    >
      <section class="gantt-dialog">
        <ElAlert
          type="info"
          :closable="false"
          show-icon
          title="支持本地列表导入生成 CSV；按开始时间顺序排期，支持排除日期和自定义每日工时。"
        />

        <div class="gantt-dialog__controls">
          <ElUpload
            action="#"
            :auto-upload="false"
            :show-file-list="false"
            accept=".csv,.xlsx,.xls"
            :on-change="handleListUploadChange"
          >
            <ElButton type="primary">导入本地列表</ElButton>
          </ElUpload>
          <ElButton plain @click="downloadImportTemplate">下载模板</ElButton>
          <ElButton plain @click="downloadGanttExcel">下载甘特图</ElButton>

          <ElDatePicker
            v-model="scheduleStart"
            type="datetime"
            format="YYYY-MM-DD HH:mm"
            placeholder="点击选择开始时间"
            class="gantt-dialog__start-time"
          />

          <div class="gantt-dialog__hours">
            <span>每日工时</span>
            <ElInputNumber v-model="dailyWorkHours" :min="1" :max="24" :step="0.5" controls-position="right" />
          </div>

          <ElButton plain @click="openExcludeDateDialog">排除日期</ElButton>
          <ElTag type="warning">排除区间：{{ excludedDateSummary }}</ElTag>
        </div>

        <p v-if="importedFileName" class="gantt-dialog__import-result">
          已导入文件：{{ importedFileName }}；记录数：{{ importedTaskCount }}；导入时间：
          {{ importTimestamp ? formatDateTime(importTimestamp) : '-' }}；默认排期起点已设置为导入次日 09:00。
        </p>

        <div class="gantt-section">
          <div class="gantt-section__header">
            <h4>CSV 数据源</h4>
            <div class="gantt-dialog__input-actions">
              <ElButton size="small" @click="showCsvSection = !showCsvSection">
                {{ showCsvSection ? '收起' : '展开' }}
              </ElButton>
              <ElButton size="small" @click="resetGanttDemoData">重置示例</ElButton>
              <ElButton size="small" type="primary" @click="refreshGantt">重新计算</ElButton>
            </div>
          </div>
          <div v-show="showCsvSection" class="gantt-dialog__input">
            <ElInput
              v-model="ganttCsvInput"
              type="textarea"
              :rows="6"
              placeholder="请粘贴 CSV 数据，默认示例可直接预览"
            />
            <p v-if="ganttError" class="gantt-dialog__error">{{ ganttError }}</p>
          </div>
        </div>

        <div v-if="ganttTasks.length" class="gantt-dialog__summary">
          <ElTag type="info">任务数：{{ ganttTasks.length }}</ElTag>
          <ElTag type="success">总工时：{{ totalHours }} 小时</ElTag>
          <ElTag>开始时间：{{ firstTaskStartLabel }}</ElTag>
          <ElTag>每日工时：{{ dailyWorkHours }} 小时</ElTag>
          <ElTag type="warning">节假日自动排除：{{ autoExcludeHoliday ? '开启' : '关闭' }}</ElTag>
        </div>

        <div v-if="personTimelineRows.length" class="gantt-section">
          <div class="gantt-section__header">
            <h4>中间时间轴</h4>
            <ElButton size="small" @click="showTimelineSection = !showTimelineSection">
              {{ showTimelineSection ? '收起' : '展开' }}
            </ElButton>
          </div>
          <div v-show="showTimelineSection" class="gantt-chart">
            <div class="gantt-chart__header">
              <span>人员</span>
              <span>时间轴（按需求累计）</span>
            </div>
            <div
              v-for="personRow in personTimelineRows"
              :key="personRow.person"
              class="gantt-chart__row"
            >
              <div class="gantt-chart__person">
                <div class="gantt-chart__person-name">{{ personRow.person }}</div>
                <div class="gantt-chart__person-hours">{{ formatHours(personRow.totalHours) }} 小时</div>
              </div>
              <div class="gantt-chart__track">
                <div class="gantt-chart__rail">
                  <div
                    class="gantt-chart__bar"
                    :style="{
                      width: `${(personRow.totalHours / maxPersonHours) * 100}%`,
                    }"
                  >
                    <ElTooltip
                      v-for="(segment, segmentIndex) in personRow.segments"
                      :key="`${personRow.person}-${segment.needName}-${segmentIndex}`"
                      placement="top"
                      :content="`${segment.needName}（${segment.role}） ${formatHours(segment.hours)} 小时`"
                    >
                      <div
                        class="gantt-chart__segment"
                        :style="{
                          width: `${(segment.hours / personRow.totalHours) * 100}%`,
                          backgroundColor: resolvePersonColor(personRow.person),
                        }"
                      >
                        <span class="gantt-chart__segment-label">{{ segment.needName }}</span>
                      </div>
                    </ElTooltip>
                  </div>
                </div>
                <div class="gantt-chart__time">
                  <span>{{ formatDateTime(personRow.start) }}</span>
                  <span>{{ formatDateTime(personRow.end) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="ganttTasks.length" class="gantt-conclusion">
          <div class="gantt-conclusion__title">结论汇总</div>
          <p class="gantt-conclusion__text">
            设计总工时 {{ roleHoursSummary.design }} 小时，前端总工时 {{ roleHoursSummary.frontend }} 小时，后端总工时
            {{ roleHoursSummary.backend }} 小时。
            <template v-if="topDevelopersSummary.first">
              承担最多开发任务的是 {{ topDevelopersSummary.first.person }}，总工时达到
              {{ topDevelopersSummary.first.hours }} 小时。
            </template>
            <template v-if="topDevelopersSummary.second">
              其次是 {{ topDevelopersSummary.second.person }}（{{ topDevelopersSummary.second.hours }} 小时）。
            </template>
          </p>
        </div>

        <div v-if="personListRows.length" class="gantt-section">
          <div class="gantt-section__header">
            <h4>列表数据</h4>
            <ElButton size="small" @click="showListSection = !showListSection">
              {{ showListSection ? '收起' : '展开' }}
            </ElButton>
          </div>
          <ElTable v-show="showListSection" :data="personListRows" stripe height="220" size="small">
            <ElTableColumn prop="person" label="人员" min-width="140" />
            <ElTableColumn prop="role" label="角色" min-width="120" />
            <ElTableColumn prop="hours" label="工时" width="110">
              <template #default="scope">{{ formatHours(scope.row.hours) }}</template>
            </ElTableColumn>
            <ElTableColumn label="开始时间" min-width="170">
              <template #default="scope">{{ formatDateTime(scope.row.start) }}</template>
            </ElTableColumn>
            <ElTableColumn label="结束时间" min-width="170">
              <template #default="scope">{{ formatDateTime(scope.row.end) }}</template>
            </ElTableColumn>
          </ElTable>
        </div>
      </section>
    </ElDialog>

    <ElDialog v-model="excludeDateDialogVisible" title="选择排除日期" width="460px" append-to-body>
      <ElDatePicker
        v-model="excludedDateRangeTemp"
        type="daterange"
        unlink-panels
        range-separator="至"
        start-placeholder="排除开始日期"
        end-placeholder="排除结束日期"
        style="width: 100%"
      />
      <template #footer>
        <div class="gantt-dialog__exclude-footer">
          <ElButton @click="excludeDateDialogVisible = false">取消</ElButton>
          <ElButton @click="clearExcludedDateRange">清空</ElButton>
          <ElButton type="primary" @click="confirmExcludedDateRange">确定</ElButton>
        </div>
      </template>
    </ElDialog>

    <PageContent>
      <template v-if="hasManagedDevices">
        <ElRow :gutter="16" class="home__cards">
          <ElCol v-for="card in cards" :key="card.key" :xs="24" :sm="12" :md="8">
            <ElCard shadow="hover" class="home__card">
              <div class="home__card-icon">
                <ElIcon><component :is="card.icon" /></ElIcon>
              </div>
              <h3 class="home__card-title">{{ t(`home.cards.${card.key}.title`) }}</h3>
              <p class="home__card-content">{{ t(`home.cards.${card.key}.description`) }}</p>
            </ElCard>
          </ElCol>
        </ElRow>
      </template>

      <template v-else>
        <section class="fw-guide" aria-label="防火墙管理引导">
          <header class="fw-guide__header">
            <div class="fw-guide__badge">
              <ElIcon><Guide /></ElIcon>
            </div>
            <div class="fw-guide__titles">
              <h2 class="fw-guide__title">策略分析系统使用引导</h2>
              <p class="fw-guide__subtitle">
                按照 4 个步骤完成防火墙纳管、配置采集与合规分析，开启策略分析、变更与备份等功能。
              </p>
            </div>
          </header>

          <ElRow :gutter="16" class="fw-guide__steps">
            <ElCol :xs="24" :md="12">
              <ElCard class="fw-guide__card" shadow="hover">
                <div class="fw-guide__card-header">
                  <div class="fw-guide__step-index">01</div>
                  <div class="fw-guide__card-meta">
                    <h3 class="fw-guide__card-title">纳管防火墙设备</h3>
                    <p class="fw-guide__card-subtitle">在配置中心完成防火墙网关设备纳管。</p>
                  </div>
                </div>
                <ul class="fw-guide__list">
                  <li>前往「配置中心 / 设备管理」页面，点击【添加】纳管防火墙网关设备。</li>
                  <li>未纳管任何设备时，后续策略、分析、备份等页面都会为空。</li>
                </ul>
                <div class="fw-guide__actions">
                  <ElButton type="primary" size="small" @click="goToDeviceManagement">
                    去纳管防火墙
                  </ElButton>
                </div>
              </ElCard>
            </ElCol>

            <ElCol :xs="24" :md="12">
              <ElCard class="fw-guide__card" shadow="hover">
                <div class="fw-guide__card-header">
                  <div class="fw-guide__step-index">02</div>
                  <div class="fw-guide__card-meta">
                    <h3 class="fw-guide__card-title">完成第一次采集 / 配置导入</h3>
                    <p class="fw-guide__card-subtitle">确保系统中存在可用的设备配置文件。</p>
                  </div>
                </div>
                <ul class="fw-guide__list">
                  <li>配置导入方式：手动上传防火墙配置文件。</li>
                  <li>直连 / SFTP 转发 / API 获取等方式：需先完成一次采集后才能生成配置文件。</li>
                  <li>未上传配置或未采集成功时，各类分析与报表页面将无数据可用。</li>
                </ul>
                <div class="fw-guide__actions">
                  <ElButton type="primary" plain size="small" @click="goToDeviceManagement">
                    去配置采集 / 上传配置
                  </ElButton>
                </div>
              </ElCard>
            </ElCol>

            <ElCol :xs="24" :md="12">
              <ElCard class="fw-guide__card" shadow="hover">
                <div class="fw-guide__card-header">
                  <div class="fw-guide__step-index">03</div>
                  <div class="fw-guide__card-meta">
                    <h3 class="fw-guide__card-title">完成合规配置并进行合规分析</h3>
                    <p class="fw-guide__card-subtitle">对每次采集的设备配置进行合规检查。</p>
                  </div>
                </div>
                <ul class="fw-guide__list">
                  <li>在合规分析页面进入各合规配置项，完成合规检查基础配置，如合规矩阵、高危端口等规则。</li>
                  <li>配置完成后，系统默认对每次上传 / 采集到的防火墙配置执行合规分析。</li>
                  <li>在合规分析结果报告中快速发现不合规策略，支持按等保等标准整改。</li>
                </ul>
                <div class="fw-guide__actions">
                  <ElButton type="primary" size="small" @click="goToComplianceConfig">
                    去完成合规配置
                  </ElButton>
                </div>
              </ElCard>
            </ElCol>

            <ElCol :xs="24" :md="12">
              <ElCard class="fw-guide__card" shadow="hover">
                <div class="fw-guide__card-header">
                  <div class="fw-guide__step-index">04</div>
                  <div class="fw-guide__card-meta">
                    <h3 class="fw-guide__card-title">使用各项功能</h3>
                    <p class="fw-guide__card-subtitle">在策略分析、变更与备份模块中持续运营防火墙。</p>
                  </div>
                </div>
                <div class="fw-guide__feature-grid">
                  <div class="fw-guide__feature">
                    <div class="fw-guide__feature-icon fw-guide__feature-icon--primary">
                      <ElIcon><Connection /></ElIcon>
                    </div>
                    <div class="fw-guide__feature-body">
                      <div class="fw-guide__feature-title">策略分析 / 策略台账</div>
                      <p class="fw-guide__feature-desc">
                        采集完成后，可优先查看策略合规分析，也可在「策略台账」中查看安全策略、NAT
                        策略、ACL 等基础信息。
                      </p>
                      <div class="fw-guide__feature-actions">
                        <ElButton size="small" text @click="goToPolicyAnalysis">
                          查看安全策略
                        </ElButton>
                        <ElButton size="small" text @click="goToPolicyLedger">
                          策略命中分析
                        </ElButton>
                      </div>
                    </div>
                  </div>

                  <div class="fw-guide__feature">
                    <div class="fw-guide__feature-icon">
                      <ElIcon><EditPen /></ElIcon>
                    </div>
                    <div class="fw-guide__feature-body">
                      <div class="fw-guide__feature-title">策略增删改（策略变更）</div>
                      <p class="fw-guide__feature-desc">
                        若需开通 / 修改 / 回收策略，或进行网络路径分析，可在「策略变更」相关页面发起并跟踪变更。
                      </p>
                      <div class="fw-guide__feature-actions">
                        <ElButton size="small" text @click="goToPolicyChange">
                          前往策略变更
                        </ElButton>
                      </div>
                    </div>
                  </div>

                  <div class="fw-guide__feature">
                    <div class="fw-guide__feature-icon">
                      <ElIcon><Files /></ElIcon>
                    </div>
                    <div class="fw-guide__feature-body">
                      <div class="fw-guide__feature-title">设备备份 / 历史配置</div>
                      <p class="fw-guide__feature-desc">
                        在「备份管理」功能中查看与下载设备历史备份记录，用于审计、回滚与配置对比。
                      </p>
                      <div class="fw-guide__feature-actions">
                        <ElButton size="small" text @click="goToBackupManagement">
                          查看备份记录
                        </ElButton>
                      </div>
                    </div>
                  </div>
                </div>
              </ElCard>
            </ElCol>
          </ElRow>

          <footer class="fw-guide__footer">
            <ElAlert
              type="info"
              :closable="false"
              show-icon
              class="fw-guide__hint"
              :icon="CircleCheck"
              title="完成以上步骤后，可任意时间通过顶部「使用指南」入口再次回到本引导。"
            />
          </footer>
        </section>
      </template>
    </PageContent>
  </section>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.home__cards {
  margin-bottom: 16px;
}

.home__card {
  border-radius: 16px;
  border: 1px solid var(--color-border);
  background-color: var(--color-surface);
  height: 100%;
}

.home__card-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background-color: rgba(var(--primary-color-rgb), 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.home__card-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--color-text);
}

.home__card-content {
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.fw-guide {
  margin-top: 8px;
  padding: 20px 20px 16px;
  border-radius: 16px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.fw-guide__header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 4px;
}

.fw-guide__badge {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(var(--primary-color-rgb), 0.12);
  color: var(--primary-color);
}

.fw-guide__titles {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fw-guide__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--color-text);
}

.fw-guide__subtitle {
  margin: 0;
  font-size: 14px;
  color: var(--color-text-secondary);
  line-height: 1.6;
}

.fw-guide__steps {
  margin-top: 4px;
}

.fw-guide__steps > .el-col:nth-child(n + 3) {
  margin-top: 12px;
}

.fw-guide__card {
  border-radius: 14px;
  border: 1px solid var(--color-border);
  background-color: var(--color-surface);
  height: 100%;
}

.fw-guide__card-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.fw-guide__step-index {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(var(--primary-color-rgb), 0.1);
  color: var(--primary-color);
  font-size: 14px;
  font-weight: 600;
}

.fw-guide__card-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.fw-guide__card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text);
}

.fw-guide__card-subtitle {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.fw-guide__list {
  margin: 0 0 12px;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.fw-guide__list li + li {
  margin-top: 4px;
}

.fw-guide__actions {
  display: flex;
  justify-content: flex-start;
  margin-top: 4px;
}

.fw-guide__feature-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 4px;
}

.fw-guide__feature {
  display: flex;
  gap: 10px;
}

.fw-guide__feature-icon {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--color-background-soft);
  color: var(--color-text);
}

.fw-guide__feature-icon--primary {
  background-color: rgba(var(--primary-color-rgb), 0.12);
  color: var(--primary-color);
}

.fw-guide__feature-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fw-guide__feature-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

.fw-guide__feature-desc {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.6;
}

.fw-guide__feature-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.fw-guide__footer {
  margin-top: 4px;
}

.fw-guide__hint {
  border-radius: 12px;
}

.gantt-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.gantt-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gantt-section__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.gantt-section__header h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

.gantt-dialog__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.gantt-dialog__start-time {
  min-width: 220px;
}

.gantt-dialog__hours {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.gantt-dialog__hours :deep(.el-input-number) {
  width: 128px;
}

.gantt-dialog__import-result {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.6;
}

.gantt-dialog__input {
  border: 1px solid var(--color-border);
  border-radius: 12px;
  padding: 10px;
}

.gantt-dialog__input-actions {
  display: flex;
  gap: 8px;
}

.gantt-dialog__error {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--el-color-danger);
}

.gantt-dialog__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.gantt-chart {
  border: 1px solid var(--color-border);
  border-radius: 12px;
  padding: 10px;
  max-height: 520px;
  overflow-y: auto;
}

.gantt-chart__header {
  display: grid;
  grid-template-columns: 240px 1fr;
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--color-border);
}

.gantt-chart__row {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 10px;
  align-items: flex-start;
  margin-bottom: 14px;
  min-height: 58px;
}

.gantt-chart__person {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gantt-chart__person-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text);
}

.gantt-chart__person-hours {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.gantt-chart__track {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gantt-chart__rail {
  width: 100%;
  min-height: 28px;
  border-radius: 8px;
  background: var(--color-background-soft);
  display: flex;
  align-items: center;
  padding: 0 4px;
}

.gantt-chart__bar {
  min-height: 24px;
  border-radius: 8px;
  display: flex;
  align-items: stretch;
  overflow: hidden;
}

.gantt-chart__segment {
  min-width: 8px;
  border-right: 2px solid rgba(255, 255, 255, 0.85);
  display: flex;
  align-items: center;
  padding: 0 8px;
  color: #fff;
  font-size: 11px;
  cursor: default;
}

.gantt-chart__segment:last-child {
  border-right: none;
}

.gantt-chart__segment-label {
  display: inline-block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.gantt-chart__time {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--color-text-secondary);
}

.gantt-conclusion {
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-background-soft);
  padding: 10px 12px;
}

.gantt-conclusion__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text);
  margin-bottom: 6px;
}

.gantt-conclusion__text {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-text-secondary);
}

.gantt-dialog__exclude-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 960px) {
  .fw-guide {
    padding: 16px 12px 12px;
  }

  .gantt-dialog__controls {
    align-items: stretch;
  }

  .gantt-dialog__start-time {
    min-width: 0;
    width: 100%;
  }

  .gantt-chart__header,
  .gantt-chart__row {
    grid-template-columns: 1fr;
  }
}
</style>
