const base = process.env.WORKER_URL || process.env.APP_URL;
const secret = process.env.CRON_SECRET;
if (!base || !secret) throw new Error('Configure APP_URL e CRON_SECRET.');
const interval = Number(process.env.WORKER_POLL_MS ?? 500);
if (!Number.isInteger(interval) || interval < 100) throw new Error('WORKER_POLL_MS deve ser inteiro e de pelo menos 100 ms.');
let running = true;
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => { running = false; });
while (running) {
  try {
    const res = await fetch(new URL('/api/cron/sorteio',base),{
      method:'POST',headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error('/api/cron/sorteio HTTP '+res.status);
  } catch (error) {
    console.error(error);
  }
  if (running) await new Promise(resolve=>setTimeout(resolve,interval));
}
