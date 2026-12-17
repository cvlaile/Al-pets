export async function registerPWA({status, update, version}) {
  const release = document.querySelector('meta[name="pettwin-release"]')?.content;
  if (!release) return;
  version.textContent = 'v' + release;
  if (!('serviceWorker' in navigator) || !isSecureContext) {
    status.textContent = '通过 HTTPS 打开可启用离线。';
    return;
  }
  const serviceWorker = navigator.serviceWorker;
  let reloading = false;
  let hadController = Boolean(serviceWorker.controller);
  let checking = false;
  serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || hadController) location.reload();
    else status.textContent = '离线已就绪';
    hadController = Boolean(serviceWorker.controller);
  });
  try {
    const registration = await serviceWorker.register('./sw.js', {updateViaCache: 'none'});
    function showUpdate() { update.hidden = !registration.waiting; }
    function observeInstall(worker) {
      worker?.addEventListener('statechange', () => {
        showUpdate();
        if (worker.state === 'redundant' && !registration.active) {
          status.textContent = '离线准备失败，请联网刷新。';
        }
      });
    }
    status.textContent = registration.active ? '离线已就绪' : '正在准备离线…';
    observeInstall(registration.installing);
    registration.addEventListener('updatefound', () => observeInstall(registration.installing));
    showUpdate();
    update.addEventListener('click', () => {
      const worker = registration.waiting;
      if (!worker) return;
      reloading = true;
      worker.postMessage({type: 'ACTIVATE_UPDATE'});
    });
    const check = async () => {
      if (checking || document.hidden || !navigator.onLine) return;
      checking = true;
      try { await registration.update(); } catch {} finally { checking = false; }
      showUpdate();
    };
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
  } catch {
    status.textContent = '离线准备失败，请联网刷新。';
  }
}

