const { chromium } = require('playwright-core'); const path = require('path');
const OUT = path.join(__dirname, 'ui');
const VIEWS = (process.env.VIEWS || 'p320x568,p360x640,p390x844,l667x375,l844x390,d800x450,d907x510,d1280x720,d1920x1080').split(',').map(v => { const m = v.match(/^(\w)(\d+)x(\d+)$/); return { id: v, w: +m[2], h: +m[3] }; });
(async () => {
  const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'profile_ui2'), { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, viewport: { width: 1280, height: 720 } });
  const page = ctx.pages()[0] || (await ctx.newPage());
  for (const v of VIEWS) {
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.goto('http://localhost:5199/?mockads&reset&x=' + Date.now());
    await page.evaluate(() => { localStorage.setItem('dig-and-discover-dream-seen', '1'); });
    await page.goto('http://localhost:5199/?mockads&x=' + Date.now()); await page.waitForTimeout(4500);
    for (const st of ['offers', 'eodads', 'shopdisc']) {
      await page.evaluate(async (st) => {
        const dd = window.__dd, sm = dd.game.scene; const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        for (const k of ['DebtNotice','Store','EndOfDay']) if (sm.isActive(k) || sm.isPaused(k)) sm.stop(k);
        for (const k of ['Dig','Workshop']) if (sm.isPaused(k)) sm.resume(k);
        dd.state.economy.grant?.(5000);
        const hud = sm.getScene('Hud');
        if (st === 'eodads') { hud.scene.launch('EndOfDay', dd.state.buildSummary()); await sleep(1500); return; }
        hud.scene.launch('Store'); await sleep(900);
        const store = sm.getScene('Store');
        store.selectTab(st === 'offers' ? 'offers' : 'upgrades'); await sleep(900);
      }, st);
      await page.screenshot({ path: path.join(OUT, `${v.id}_${st}.png`) });
    }
  }
  await ctx.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
