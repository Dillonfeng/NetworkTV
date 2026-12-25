// 探当前有效的咪咕 AppVersion 门槛
const https = require('https');
const crypto = require('crypto');
const pid = '608807420'; // CCTV-1

function play(appv) {
  return new Promise((resolve) => {
    const ts = String(Date.now());
    const clientId = crypto.createHash('md5').update(String(Date.now())).digest('hex');
    const inner = crypto.createHash('md5').update(ts + pid + appv.substring(0, 8)).digest('hex');
    const salt = ('000000' + Math.floor(Math.random() * 1000000)).slice(-6) + '25';
    const suffix = '2cac4f2c6c3346a5b34e085725ef7e33migu' + salt.substring(0, 4);
    const sign = crypto.createHash('md5').update(inner + suffix).digest('hex');
    const api = 'https://play.miguvideo.com/playurl/v1/play/playurl?sign=' + sign + '&rateType=3&contId=' + pid + '&timestamp=' + ts + '&salt=' + salt + '&flvEnable=false&super4k=false';
    const rq = https.get(api, {
      timeout: 7000,
      headers: {
        AppVersion: appv, TerminalId: 'android',
        'X-UP-CLIENT-CHANNEL-ID': appv + '-99000-201600010010028',
        ClientId: clientId, appCode: 'miguvideo_default_android',
        'User-Agent': 'okhttp/3.12.0', accept: '*/*',
      },
    }, (up) => {
      let x = '';
      up.on('data', (c) => x += c);
      up.on('end', () => {
        try {
          const o = JSON.parse(x);
          const u = o.body && o.body.urlInfo && o.body.urlInfo.url;
          resolve({ appv, code: o.code, msg: String(o.message || '').slice(0, 22), hasUrl: !!u });
        } catch (e) { resolve({ appv, code: 'parse', msg: x.slice(0, 30) }); }
      });
    });
    rq.on('error', (e) => resolve({ appv, code: 'err', msg: e.code || e.message }));
    rq.on('timeout', () => { rq.destroy(); resolve({ appv, code: 'timeout' }); });
  });
}

(async () => {
  const list = ['2600034600', '2600035000', '2600035500', '2600036000', '2600037000', '2600038000', '2600039000', '2600040000', '2600042000', '2600045000', '2600050000', '2600055000', '2600060000'];
  for (const v of list) console.log(JSON.stringify(await play(v)));
})();
