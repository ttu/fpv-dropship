// Run separately from the simulator so storage restrictions and offline
// installation failures cannot prevent launch or interrupt a flight.
(() => {
  const status = document.getElementById('offlineStatus');
  const save = document.getElementById('saveGame');
  const note = document.getElementById('saveStatus');
  const guidance = note.textContent;
  const revision = new URL(document.currentScript.src).searchParams.get('v');
  const fallback = 'Offline caching is unavailable here. Download the game to play offline.';
  const timeout = setTimeout(() => show(fallback), 15000);
  function show(message, ready = false) {
    clearTimeout(timeout);
    status.textContent = message;
    status.toggleAttribute('data-ready', ready);
  }
  async function check() {
    const worker = navigator.serviceWorker.controller;
    if (!worker) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = ({ data }) => {
      channel.port1.close();
      if (!data) show(fallback);
      else if (data === revision)
        show(
          'Ready offline. Reopen this page in the same browser, or add it to your Home Screen.',
          true,
        );
      else show('A previous version is ready offline. Updating…', true);
    };
    worker.postMessage('offline-status', [channel.port2]);
  }
  async function install() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return show(fallback);
    navigator.serviceWorker.addEventListener('controllerchange', check);
    const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    const pending = reg.installing;
    if (pending)
      pending.addEventListener('statechange', () => {
        if (pending.state === 'redundant' && !reg.active) show(fallback);
      });
    await navigator.serviceWorker.ready;
    await check();
  }
  install().catch(() => show(fallback));
  save.onclick = async () => {
    save.disabled = true;
    try {
      const response = await fetch('./offline.json?v=' + revision, { redirect: 'error' });
      if (!response.ok) throw Error();
      const game = await response.json();
      if (game.revision !== revision || !game.html?.startsWith('<!DOCTYPE html>')) throw Error();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([game.html], { type: 'text/html;charset=utf-8' }));
      link.download = 'fpv-dropship-offline.html';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      note.textContent = 'File name: fpv-dropship-offline.html. ' + guidance;
    } catch {
      note.textContent = 'Could not download. Reconnect and reload the game, then try again.';
    } finally {
      save.disabled = false;
    }
  };
})();
