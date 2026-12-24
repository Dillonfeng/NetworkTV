const j = require('E:/Home PC/NetworkTV/tools/_henan_scan2.json');
const c = {};
j.res.forEach((r) => {
  let k;
  if (r.ok) k = 'OK';
  else if (/^HTTP 404/.test(r.why)) k = '404';
  else if (/^HTTP 403/.test(r.why)) k = '403';
  else if (/EAI_AGAIN|ENOTFOUND/.test(r.why)) k = 'DNS';
  else k = '其他:' + String(r.why).split('(')[0];
  c[k] = (c[k] || 0) + 1;
});
console.log('源数', j.res.length, JSON.stringify(c));
console.log('在播', [...new Set(j.res.filter((r) => r.ok).map((r) => r.name))].join('、'));
const host = {};
j.detail.forEach((d) => d.srcs.forEach((s) => { try { const h = new URL(s).host; host[h] = (host[h] || 0) + 1; } catch (e) {} }));
console.log('主机', JSON.stringify(Object.entries(host).sort((a, b) => b[1] - a[1]).slice(0, 10)));
