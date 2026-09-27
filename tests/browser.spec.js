import { test, expect } from '@playwright/test';

function observe(page) {
  const state = { id: null, snapshot: null, errors: [] };
  page.on('pageerror', error => state.errors.push(error.message));
  page.on('websocket', socket => socket.on('framereceived', ({ payload }) => {
    try {
      const message = JSON.parse(String(payload));
      if (message.t === 'welcome') { state.id = message.id; state.snapshot = message.world; }
      if (message.t === 'snapshot') state.snapshot = message;
    } catch { /* Ignore unrelated development transport. */ }
  }));
  state.me = () => state.snapshot?.players.find(p => p.id === state.id);
  return state;
}

test('desktop: one-click entry, real two-player movement, profile, chat, challenge, settings', async ({ page, browser }) => {
  const state = observe(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: '开始骑行' })).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/desktop-preview.png' });
  await page.getByRole('button', { name: '开始骑行' }).click();
  await expect(page.getByRole('button', { name: '加入挑战', exact: true })).toBeVisible();
  await expect.poll(() => Boolean(state.me())).toBe(true);

  const friendContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const friend = await friendContext.newPage(); const peer = observe(friend);
  try {
    await friend.goto('http://127.0.0.1:4179/');
    await friend.getByRole('button', { name: '开始骑行' }).click();
    await expect.poll(() => state.snapshot?.players.filter(p => p.connected !== false).length).toBe(2);
    await page.bringToFront();
    const start = { x: state.me().x, z: state.me().z };
    await page.keyboard.down('KeyW'); await page.waitForTimeout(850); await page.keyboard.up('KeyW');
    await expect.poll(() => Math.hypot(state.me().x - start.x, state.me().z - start.z)).toBeGreaterThan(3);
    await expect.poll(() => peer.snapshot?.players.some(p => p.id === state.id)).toBe(true);

    await page.getByRole('button', { name: '更换骑手与名字', exact: true }).click();
    await page.getByLabel(/你的名字/).fill('海风测试员');
    await page.getByRole('button', { name: '兔子', exact: true }).click();
    await page.getByRole('button', { name: '就选这个' }).click();
    await expect.poll(() => state.me()?.species).toBe('rabbit');
    await expect.poll(() => state.me()?.name).toBe('海风测试员');

    await page.getByRole('button', { name: /聊两句/ }).click();
    await page.getByRole('textbox', { name: '聊天消息，最多 80 个字' }).fill('朋友，一起去看海！');
    await page.getByRole('button', { name: '发送消息' }).click();
    await friend.getByRole('button', { name: /聊两句/ }).click();
    await expect(friend.getByRole('log')).toContainText('朋友，一起去看海！');
    await page.getByRole('button', { name: '收起聊天与骑手' }).click();
    await page.getByRole('button', { name: '加入挑战', exact: true }).click();
    await expect.poll(() => state.snapshot?.challenge?.phase).toBe('countdown');
    await page.getByRole('button', { name: '退出', exact: true }).click();
    await expect.poll(() => state.snapshot?.challenge?.phase).toBe('idle');

    await page.getByRole('button', { name: '游戏设置', exact: true }).click();
    await page.getByRole('button', { name: '夜色', exact: true }).click();
    await expect(page.getByRole('button', { name: '夜色', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '晴日', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '回到海风广场 (R)', exact: true }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'test-results/desktop-play.png' });
    expect(state.errors).toEqual([]); expect(peer.errors).toEqual([]);
  } finally { await friendContext.close(); }
});

test('mobile: portrait fits, touch controls work, profile dialog stays reachable', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await context.newPage(); const state = observe(page);
  try {
    await page.goto('http://127.0.0.1:4179/');
    await expect(page.getByRole('button', { name: '开始骑行' })).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'test-results/mobile-preview.png' });
    await page.getByRole('button', { name: '开始骑行' }).tap();
    await expect(page.getByRole('group', { name: '拖动摇杆控制骑行方向' })).toBeVisible();
    await expect.poll(() => Boolean(state.me())).toBe(true);
    const start = { x: state.me().x, z: state.me().z };
    const joystick = page.getByRole('group', { name: '拖动摇杆控制骑行方向' });
    const box = await joystick.boundingBox();
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * 0.8, y: box.y + box.height / 2 }] });
    await page.waitForTimeout(800);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => Math.hypot(state.me().x - start.x, state.me().z - start.z)).toBeGreaterThan(2);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: 'test-results/mobile-play.png' });
    await page.getByRole('button', { name: '更换骑手与名字', exact: true }).tap();
    await expect(page.getByRole('button', { name: '就选这个' })).toBeVisible();
    await page.screenshot({ path: 'test-results/mobile-profile.png' });
    expect(state.errors).toEqual([]);
  } finally { await context.close(); }
});
