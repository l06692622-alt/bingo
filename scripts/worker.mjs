const base = process.env.APP_URL;
const secret = process.env.CRON_SECRET;
if (!base || !secret) throw new Error('Configure APP_URL e CRON_SECRET.');
const interval = Number(process.env.WORKER_POLL_MS ?? 500);
if (!Number.isInteger(interval) || interval < 100) throw new Error('WORKER_POLL_MS deve ser inteiro e de pelo menos 100 ms.');
const paths = ['/api/sorteio/tick', '/api/cron/expirar-reservas'];
let running = true;
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => { running = false; });
while (running) {
  const results = await Promise.allSettled(paths.map(async path=>{
    const res = await fetch(new URL(path,base),{
      method:'POST',headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(8000)
    });
    if (!res.ok) throw new Error(path+' HTTP '+res.status);
  }));
  for (const result of results) if(result.status==='rejected') console.error(result.reason);
  if (running) await new Promise(resolve=>setTimeout(resolve,interval));
}
