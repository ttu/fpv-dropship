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
        show('Ready offline. To play without a connection, open the game here again.', true);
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

// The "Install the app" part of the settings, and its line in the note on the first load.
(() => {
  // The game's own fullscreen button changes the display mode to fullscreen, not to standalone.
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return;
  const find = (id) => document.getElementById(id);
  const part = find('install');
  const heading = part.querySelector('h2');
  const now = find('installNow');
  const steps = find('installSteps');
  const note = find('installNote');
  const status = find('installStatus');
  const intro = status.textContent;
  const agent = navigator.userAgent;
  const device = phoneSystem();
  let offer = null; // The browser's own install window. It opens only once.

  function phoneSystem() {
    // An iPad says that it is a Mac, but no Mac has a touchscreen.
    if (/iPhone|iPad|iPod/.test(agent)) return 'ios';
    if (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) return 'ios';
    return /Android/.test(agent) ? 'android' : null;
  }
  // The browser part of another app names no Safari on iOS, and "wv" on Android.
  // Snapchat on iOS says that it is like Safari.
  function insideOtherApp() {
    return device === 'ios'
      ? !/Safari\//.test(agent) || /Snapchat/.test(agent)
      : /; wv\)/.test(agent);
  }
  function choose(system) {
    for (const button of find('phones').children)
      button.setAttribute('aria-pressed', button.dataset.phone === system);
    find('iosSteps').hidden = system !== 'ios';
    find('androidSteps').hidden = system !== 'android';
  }
  function installed() {
    offer = null;
    now.hidden = steps.hidden = note.hidden = true;
    part.hidden = false;
    status.textContent = 'Installed. Open FPV Dropship from your home screen or your list of apps.';
  }

  if (device) {
    choose(device);
    find(device + 'Steps').querySelector('.inApp').hidden = !insideOtherApp();
    part.hidden = steps.hidden = note.hidden = false;
  }
  for (const button of find('phones').children) button.onclick = () => choose(button.dataset.phone);
  find('installHelp').onclick = () => {
    find('tune').click();
    document.querySelector('#tabs [data-id="quad"]').click();
    part.scrollIntoView();
    heading.focus({ preventScroll: true });
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // Keep the window for the button.
    offer = event;
    part.hidden = now.hidden = false;
    steps.hidden = true;
    status.textContent = intro;
  });
  window.addEventListener('appinstalled', installed);
  now.onclick = async () => {
    if (!offer) return;
    const shown = offer;
    offer = null;
    shown.prompt();
    const { outcome } = await shown.userChoice;
    if (outcome === 'accepted') installed();
    else if (!offer) {
      now.hidden = true;
      steps.hidden = !device;
      if (!device) status.textContent = 'Not installed. To try again, reload the game.';
    }
    heading.focus(); // The button can be hidden now.
  };
})();
