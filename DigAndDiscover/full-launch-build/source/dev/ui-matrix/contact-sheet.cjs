const { chromium } = require('playwright-core'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'ui');
const groups = {
  phoneP: ['p320x568','p360x640','p375x667','p390x844','p412x915','p430x932'],
  phoneL: ['l667x375','l844x390','l932x430','t768x1024'],
  deskS: ['d800x450','d821x462','d907x510','d1077x606'],
  deskL: ['d1216x684','d1280x720','d1366x768','d1920x1080'],
};
const stages = (process.env.STAGES || 'dig,work1,work2,work4,store,goals,collect,ledger,eod').split(',');
const only = (process.env.GROUPS || Object.keys(groups).join(',')).split(',');
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const p = await b.newPage({ viewport: { width: 1800, height: 700 } });
  for (const g of only) for (const st of stages) {
    const H = g.startsWith('phoneP') ? 600 : g === 'phoneL' ? 420 : 420;
    const imgs = groups[g].filter(v => fs.existsSync(path.join(OUT, `${v}_${st}.png`))).map(v => `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(OUT, v+'_'+st+'.png')).toString('base64')}" style="height:${H}px"><figcaption>${v}</figcaption></figure>`).join('');
    await p.setContent(`<body style="margin:0;background:#222;color:#fff;font:12px sans-serif"><div style="display:flex;gap:8px;flex-wrap:wrap;padding:4px">${imgs}</div></body>`);
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, `sheet_${g}_${st}.png`), fullPage: true });
  }
  await b.close();
})();
