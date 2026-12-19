const { chromium } = require('playwright-core'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'ui');
const VIEWS = (process.env.VIEWS || 'd800x450,d821x462,d907x510,d1077x606,d1216x684,d1280x720,d1366x768,d1920x1080,p360x640,p375x667,p390x844,p412x915,p320x568,p430x932,l667x375,l844x390,l932x430,t768x1024').split(',').map(v => { const m = v.match(/^(\w)(\d+)x(\d+)$/); return { id: v, w: +m[2], h: +m[3] }; });
const STAGES = (process.env.STAGES || 'dig,work1,work2,work4,store,goals,collect,ledger,eod').split(',');
const rect = (o) => { const b = o.getBounds(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
(async () => {
  const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'profile_ui'), { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, viewport: { width: 1280, height: 720 } });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const report = [];
  for (const v of VIEWS) {
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.goto('http://localhost:5199/?reset&x=' + Date.now());
    await page.evaluate(() => { localStorage.setItem('dig-and-discover-dream-seen', '1'); });
    await page.goto('http://localhost:5199/?x=' + Date.now()); await page.waitForTimeout(4500);
    for (const st of STAGES) {
      const res = await page.evaluate(async (st) => {
        const dd = window.__dd, sm = dd.game.scene;
        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        const hud = sm.getScene('Hud');
        const stopAll = () => { for (const k of ['DebtNotice','Store','Goals','Collection','Ledger','EndOfDay','Relocate','Reset']) { if (sm.isActive(k) || sm.isPaused(k)) sm.stop(k); } for (const k of ['Dig','Workshop']) { if (sm.isPaused(k)) sm.resume(k); } };
        stopAll();
        dd.state.economy.grant?.(98765);
        const setSaws = (n) => { dd.state.progress.setUpgradeLevel('up-saws', n - 1); };
        const goMode = async (m) => { if (dd.state.mode !== m) { hud.switchMode(m); await sleep(1200); } };
        if (st === 'dig') { setSaws(1); await goMode('dig'); }
        else if (st.startsWith('work')) { await goMode('dig'); setSaws(+st.slice(4)); await goMode('workshop'); hud.onResize?.(); await sleep(600); }
        else { await goMode('dig'); await sleep(300);
          const key = { store: 'Store', goals: 'Goals', collect: 'Collection', ledger: 'Ledger' }[st];
          if (key) hud.scene.launch(key);
          if (st === 'eod') { hud.scene.launch('EndOfDay', dd.state.buildSummary()); }
          await sleep(1200); }
        // overlap check on HUD children
        const items = []; const keys = ['money','goalPill','dailyChip','clockPill','mute','storeBtn','collectBtn','ledgerBtn','depthGauge','findCard','toast','action','stamina','tray'];
        if (st.startsWith('work')) { const ws = sm.getScene('Workshop'); (ws.benches||[]).forEach((b,i)=>{ const v=b.view, st=ws.stage, sc=st.scaleX; items.push({k:'bench'+i,x:st.x+(v.x-197*v.scale)*sc,y:st.y+(v.bedY-365*v.scale)*sc,w:394*v.scale*sc,h:450*v.scale*sc}); }); if (ws.card) { const c = ws.S; items.push({k:'card',x:ws.stage.x+(c.cardX-c.cardW/2)*ws.stage.scaleX,y:ws.stage.y+(c.cardY-c.cardH/2)*ws.stage.scaleY,w:c.cardW*ws.stage.scaleX,h:c.cardH*ws.stage.scaleY}); } }
        if (st === 'dig' || st.startsWith('work')) for (const k of keys) { const o = hud[k]; if (!o || !o.visible || o.alpha < 0.05 || !o.getBounds) continue; const b = o.getBounds(); if (b.width < 2) continue; items.push({ k, x: b.x, y: b.y, w: b.width, h: b.height }); }
        const W = dd.game.scale.width, H = dd.game.scale.height; const hits = [];
        for (let i = 0; i < items.length; i++) { const a = items[i]; if (a.x < -1 || a.y < -1 || a.x + a.w > W + 1 || a.y + a.h > H + 1) hits.push('OFFSCREEN ' + a.k + ' ' + [a.x,a.y,a.w,a.h].map(Math.round)); for (let j = i + 1; j < items.length; j++) { const b = items[j]; if (['tray'].includes(a.k) || ['tray'].includes(b.k)) continue; const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (ox > 3 && oy > 3) hits.push(`OVERLAP ${a.k}/${b.k} ${Math.round(ox)}x${Math.round(oy)}`); } }
        return hits;
      }, st).catch(e => ['ERR ' + e.message]);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${v.id}_${st}.png`) });
      report.push(`${v.id} ${st}: ${res.length ? res.join(' | ') : 'ok'}`);
    }
  }
  fs.writeFileSync(path.join(OUT, 'report.txt'), report.join('\n'));
  console.log(report.join('\n'));
  await ctx.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
