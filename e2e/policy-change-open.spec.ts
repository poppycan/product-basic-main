import { test, expect, type Page } from '@playwright/test';

const POLICY_OPEN_PATH = '/policy-change/open';

async function gotoPolicyOpen(page: Page) {
  await page.goto(POLICY_OPEN_PATH);
  await page.waitForSelector('.policy-open', { timeout: 15000 });
  // 等待页面渲染稳定
  await page.waitForTimeout(1000);
}

test.describe('策略开通 — E2E 主流程', () => {
  test.beforeEach(async ({ page }) => {
    await gotoPolicyOpen(page);
  });

  // ── 添加开通 ──

  test('TC-1: 新建策略并保存分析 — trust→untrust 扩展', async ({ page }) => {
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });

    // 填写开通表单
    await page.fill('input[placeholder="策略名称"]', 'trust_untrust_208');
    await page.fill('textarea[placeholder="源IP"]', '192.168.100.22');
    await page.fill('textarea[placeholder="目的IP"]', '172.17.240.208');
    await page.click('button:has-text("保存并分析")');

    // 验证保存成功
    const successMsg = page.locator('.el-message--success');
    await expect(successMsg).toContainText('已保存并分析');

    // 验证设备表出现且有数据行
    const table = page.locator('.policy-open-add__device-table');
    await expect(table).toBeVisible();
    const rows = table.locator('.el-table__body-wrapper .el-table__row');
    await expect(rows.first()).toBeVisible();
  });

  test('TC-4: 必填校验 — 源IP/目的IP/端口全部为空', async ({ page }) => {
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });

    await page.click('button:has-text("保存并分析")');

    const warningMsg = page.locator('.el-message--warning');
    await expect(warningMsg).toContainText('源IP、目的IP、端口不能同时为空');
  });

  test('TC-5: 必填校验 — 自定义有效期未选结束时间', async ({ page }) => {
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });

    // 选自定义有效期但不填结束时间
    await page.click('label:has-text("自定义")');
    await page.fill('textarea[placeholder="源IP"]', '192.168.100.22');
    await page.fill('textarea[placeholder="目的IP"]', '172.17.240.208');
    await page.click('button:has-text("保存并分析")');

    const warningMsg = page.locator('.el-message--warning');
    await expect(warningMsg).toContainText('请选择结束时间');
  });

  // ── 调整目标设备 ──

  test('TC-6: 调整目标设备弹窗可打开', async ({ page }) => {
    // 先建一条策略
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });
    await page.fill('textarea[placeholder="源IP"]', '192.168.100.22');
    await page.fill('textarea[placeholder="目的IP"]', '172.17.240.208');
    await page.click('button:has-text("保存并分析")');
    await page.waitForTimeout(500);

    // 点击调整目标设备
    const adjustBtn = page.locator('button:has-text("调整目标设备")');
    await adjustBtn.click();
    await page.waitForTimeout(1000);

    // 验证弹窗打开（选择器根据实际组件调整）
    // 由于弹窗可能是异步加载的，先验证至少有一个弹窗打开了
    const dialog = page.locator('.el-overlay-dialog').first();
    await expect(dialog).toBeVisible();
  });

  // ── 调整策略 — 新建策略模式 ──

  test('TC-8: 调整策略 — 新建策略设置区域并保存', async ({ page }) => {
    // 先建策略
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });
    await page.fill('textarea[placeholder="源IP"]', '192.168.100.22');
    await page.fill('textarea[placeholder="目的IP"]', '172.17.240.208');
    await page.click('button:has-text("保存并分析")');
    await page.waitForTimeout(500);

    // 点击第一行的【调整】
    const adjustRowBtn = page
      .locator('.policy-open-add__device-table button:has-text("调整")')
      .first();
    await adjustRowBtn.click();
    await page.waitForTimeout(1000);

    // 验证调整弹窗打开
    const adjustDialog = page.locator('.policy-adjust-dialog');
    await expect(adjustDialog).toBeVisible();

    // 设置源区域
    const zoneSelects = page.locator('.policy-adjust__zone-item .el-select');
    const srcZoneSelect = zoneSelects.nth(0);
    await srcZoneSelect.click();
    await page.locator('.el-select-dropdown__item:has-text("trust")').first().click();
    await page.keyboard.press('Escape');

    // 设置目的区域
    const dstZoneSelect = zoneSelects.nth(1);
    await dstZoneSelect.click();
    await page.locator('.el-select-dropdown__item:has-text("untrust")').first().click();
    await page.keyboard.press('Escape');

    // 保存
    await page.click('button:has-text("保存")');
    const successMsg = page.locator('.el-message--success');
    await expect(successMsg).toContainText('已保存');
  });

  // ── 下发 ──

  test('TC-14: 下发配置 — 立即下发提交审批', async ({ page }) => {
    // 先建策略
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });
    await page.fill('textarea[placeholder="源IP"]', '192.168.100.22');
    await page.fill('textarea[placeholder="目的IP"]', '172.17.240.208');
    await page.click('button:has-text("保存并分析")');
    await page.waitForTimeout(500);

    // 点击下发配置命令
    await page.click('button:has-text("下发配置命令")');
    await page.waitForTimeout(1000);

    // 填写审批超时节点
    await page.click('input[placeholder="选择审批超时时间"]');
    await page.fill('input[placeholder="选择审批超时时间"]', '2026-06-06 23:59:59');
    await page.keyboard.press('Escape');

    // 确定
    await page.click('.el-dialog button:has-text("确定")');
    await page.waitForTimeout(500);

    // 验证提示
    const msg = page.locator('.el-message');
    await expect(msg).toBeVisible();
  });

  // ── 手动结束 ──

  test('TC-19: 手动结束策略', async ({ page }) => {
    // 先建策略并关闭
    await page.click('button:has-text("新建")');
    await page.waitForSelector('.policy-open-add-dialog', { timeout: 5000 });
    await page.fill('textarea[placeholder="源IP"]', '192.168.100.22');
    await page.fill('textarea[placeholder="目的IP"]', '172.17.240.208');
    await page.click('button:has-text("保存并分析")');
    await page.waitForTimeout(300);

    // 关闭新建弹窗
    await page.click('.policy-open-add-dialog button:has-text("关闭窗口")');
    await page.waitForTimeout(500);

    // 在列表中点击第一行的【查看】
    const viewBtn = page
      .locator('.policy-open .el-table__body-wrapper button:has-text("查看")')
      .first();
    await viewBtn.click();
    await page.waitForTimeout(1000);

    // 点击手动结束
    await page.click('button:has-text("手动结束")');
    await page.waitForTimeout(500);

    // 确认弹窗
    const confirmBtn = page.locator('.el-message-box__btns button:has-text("确定")');
    await confirmBtn.click();
    await page.waitForTimeout(500);

    const successMsg = page.locator('.el-message--success');
    await expect(successMsg).toContainText('已手动结束');
  });
});
