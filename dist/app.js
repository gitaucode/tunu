const dialog = document.querySelector('#info-dialog');
const content = {
  privacy: ['Your privacy matters.', 'TUNU stores account and profile information, photos and messages to provide the dating service. You can control profile visibility and photo access. Fonts load from Google Fonts and homepage photos load from Pexels. A full privacy policy is still being prepared for launch.'],
  terms: ['A thoughtful beginning.', 'TUNU is intended for adults aged 18 and over. TUNU is in development. Full service terms are still being prepared for public launch.'],
  guidelines: ['Room for you. Respect for everyone.', 'Our starting point is simple: be honest about who you are, respect other people\'s boundaries, and treat every connection with care. Harassment, hate, impersonation, and pressure have no place here. Full community guidelines will be available at launch.'],
  support: ['We\'re still getting ready.', 'Member support will be available when TUNU launches. For now, explore the Safety section to see the safeguards we\'re building into the experience.']
};

document.querySelectorAll('[data-dialog]').forEach(button => button.addEventListener('click', () => {
  const info = content[button.dataset.dialog];
  if (!dialog || !info) return;
  const [title, body] = info;
  document.querySelector('#dialog-title').textContent = title;
  const target = document.querySelector('#dialog-content');
  target.textContent = '';
  const paragraph = document.createElement('p');
  paragraph.textContent = body;
  target.append(paragraph);
  dialog.showModal();
}));

document.querySelector('.dialog-close')?.addEventListener('click', () => dialog?.close());
document.querySelector('.dialog-done')?.addEventListener('click', () => dialog?.close());
dialog?.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
});

const menu = document.querySelector('.menu-button');
const nav = document.querySelector('.header nav');
menu?.addEventListener('click', () => {
  const open = nav?.classList.toggle('open') ?? false;
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  menu.textContent = open ? '×' : '☰';
});
nav?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  menu?.setAttribute('aria-expanded', 'false');
  menu?.setAttribute('aria-label', 'Open navigation');
  if (menu) menu.textContent = '☰';
}));

const year = document.querySelector('#year');
if (year) year.textContent = String(new Date().getFullYear());

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}

const downloadIcon = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>';
const shareIcon = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>';
const menuIcon = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>';

const installStyle = document.createElement('style');
installStyle.textContent = `
  .tunu-install-backdrop{position:fixed;inset:0;z-index:998;background:rgba(31,20,31,.36);backdrop-filter:blur(2px)}
  .tunu-install-backdrop[hidden],.tunu-install-sheet[hidden]{display:none}
  .tunu-install-sheet{position:fixed;z-index:999;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(94vw,470px);padding:20px;border:1px solid rgba(46,32,48,.12);border-radius:26px;background:#fffdf9;box-shadow:0 28px 80px rgba(46,32,48,.28);font-family:inherit;color:#2e2030}
  .tunu-install-head{display:grid;grid-template-columns:54px minmax(0,1fr) 32px;gap:13px;align-items:center}.tunu-install-head img{width:54px;height:54px;border-radius:15px}.tunu-install-title{display:grid;gap:3px}.tunu-install-title strong{font-size:17px;line-height:1.15}.tunu-install-title span{font-size:11px;line-height:1.45;color:#6f626d}.tunu-install-close{width:32px;height:32px;border:0;border-radius:50%;background:#f2e9f4;color:#625365;font-size:20px;display:grid;place-items:center;cursor:pointer}.tunu-install-guide{margin-top:16px;padding:14px;border-radius:17px;background:#f6eff9;display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:start}.tunu-install-guide-icon{width:30px;height:30px;border-radius:10px;background:#fff;display:grid;place-items:center;color:#7650a8}.tunu-install-guide strong{display:block;font-size:12px;margin:1px 0 3px}.tunu-install-guide p{margin:0;font-size:11px;line-height:1.55;color:#655867}.tunu-install-actions{display:flex;gap:9px;margin-top:15px}.tunu-install-primary,.tunu-install-secondary{min-height:44px;border-radius:999px;padding:0 17px;font:inherit;font-size:12px;font-weight:850;cursor:pointer}.tunu-install-primary{border:0;background:#2e2030;color:#fff;display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:1}.tunu-install-secondary{border:1px solid rgba(46,32,48,.12);background:#fff;color:#493b4a}.tunu-install-note{margin:11px 2px 0;font-size:9px;line-height:1.5;color:#817582;text-align:center}
  @media(min-width:761px){.tunu-install-sheet{bottom:28px}}
`;
document.head.append(installStyle);

const installBackdrop = document.createElement('div');
installBackdrop.className = 'tunu-install-backdrop';
installBackdrop.hidden = true;

const installSheet = document.createElement('aside');
installSheet.className = 'tunu-install-sheet';
installSheet.hidden = true;
installSheet.setAttribute('aria-label', 'Install TUNU');
installSheet.innerHTML = `
  <div class="tunu-install-head">
    <img src="/pwa/tunu-192.png" alt="">
    <div class="tunu-install-title"><strong>Install TUNU</strong><span>Use TUNU as a full-screen app from your Home Screen.</span></div>
    <button class="tunu-install-close" type="button" aria-label="Close">×</button>
  </div>
  <div class="tunu-install-guide">
    <div class="tunu-install-guide-icon"></div>
    <div><strong class="tunu-install-guide-title"></strong><p class="tunu-install-guide-copy"></p></div>
  </div>
  <div class="tunu-install-actions">
    <button class="tunu-install-primary" type="button"></button>
    <button class="tunu-install-secondary" type="button">Close</button>
  </div>
  <p class="tunu-install-note">Installation is handled by your browser. TUNU cannot force the browser’s native install prompt.</p>
`;
document.body.append(installBackdrop, installSheet);

const DISMISSED_KEY = 'tunu:pwa-install-dismissed-at';
const REMIND_AFTER = 7 * 24 * 60 * 60 * 1000;
let installPrompt = null;
let explicitInstallRequested = false;

const installPrimary = installSheet.querySelector('.tunu-install-primary');
const installGuideIcon = installSheet.querySelector('.tunu-install-guide-icon');
const installGuideTitle = installSheet.querySelector('.tunu-install-guide-title');
const installGuideCopy = installSheet.querySelector('.tunu-install-guide-copy');

function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
function isIOS() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isAndroid() {
  return /Android/i.test(navigator.userAgent);
}
function recentlyDismissed() {
  const value = Number(localStorage.getItem(DISMISSED_KEY) || 0);
  return Boolean(value && Date.now() - value < REMIND_AFTER);
}
function openInstallSheet() {
  installBackdrop.hidden = false;
  installSheet.hidden = false;
}
function closeInstallSheet(remember = false) {
  installBackdrop.hidden = true;
  installSheet.hidden = true;
  if (remember) localStorage.setItem(DISMISSED_KEY, String(Date.now()));
}
function renderInstallGuide() {
  if (installPrompt) {
    installGuideIcon.innerHTML = downloadIcon;
    installGuideTitle.textContent = 'Ready to install';
    installGuideCopy.textContent = 'Your browser is ready. Tap Install now to add TUNU to your device.';
    installPrimary.innerHTML = `${downloadIcon}<span>Install now</span>`;
    installPrimary.hidden = false;
    return;
  }
  if (isIOS()) {
    installGuideIcon.innerHTML = shareIcon;
    installGuideTitle.textContent = 'On iPhone or iPad';
    installGuideCopy.innerHTML = 'Tap <b>Share</b> in Safari, choose <b>Add to Home Screen</b>, then tap <b>Add</b>.';
    installPrimary.textContent = 'Got it';
    installPrimary.hidden = false;
    return;
  }
  if (isAndroid()) {
    installGuideIcon.innerHTML = menuIcon;
    installGuideTitle.textContent = 'On Android';
    installGuideCopy.innerHTML = 'Open your browser menu <b>⋮</b>, then choose <b>Install app</b> or <b>Add to Home screen</b>.';
    installPrimary.textContent = 'Got it';
    installPrimary.hidden = false;
    return;
  }
  installGuideIcon.innerHTML = downloadIcon;
  installGuideTitle.textContent = 'Install from your browser';
  installGuideCopy.textContent = 'Look for the install icon in the address bar, or open the browser menu and choose Install TUNU.';
  installPrimary.textContent = 'Got it';
  installPrimary.hidden = false;
}

async function triggerNativeInstall() {
  if (!installPrompt) return false;
  const prompt = installPrompt;
  installPrompt = null;
  await prompt.prompt();
  const choice = await prompt.userChoice;
  if (choice.outcome === 'accepted') {
    closeInstallSheet();
    localStorage.removeItem(DISMISSED_KEY);
  } else {
    renderInstallGuide();
  }
  return true;
}

async function handleInstallClick() {
  if (isStandalone()) {
    installGuideIcon.innerHTML = downloadIcon;
    installGuideTitle.textContent = 'TUNU is already installed';
    installGuideCopy.textContent = 'Open TUNU from your Home Screen to use the app.';
    installPrimary.textContent = 'Got it';
    openInstallSheet();
    return;
  }

  explicitInstallRequested = true;
  if (installPrompt) {
    openInstallSheet();
    renderInstallGuide();
    await triggerNativeInstall();
    return;
  }

  renderInstallGuide();
  openInstallSheet();
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;

  if (explicitInstallRequested && !installSheet.hidden) {
    renderInstallGuide();
    return;
  }

  window.setTimeout(() => {
    if (!recentlyDismissed() && !isStandalone()) {
      renderInstallGuide();
      openInstallSheet();
    }
  }, 900);
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  localStorage.removeItem(DISMISSED_KEY);
  closeInstallSheet();
});

installSheet.querySelector('.tunu-install-close')?.addEventListener('click', () => closeInstallSheet(true));
installSheet.querySelector('.tunu-install-secondary')?.addEventListener('click', () => closeInstallSheet());
installBackdrop.addEventListener('click', () => closeInstallSheet());
installPrimary?.addEventListener('click', async () => {
  if (installPrompt) {
    await triggerNativeInstall();
    return;
  }
  closeInstallSheet();
});

document.querySelectorAll('[data-install-tunu]').forEach(button => {
  button.addEventListener('click', handleInstallClick);
});

if (isIOS() && !isStandalone()) {
  window.setTimeout(() => {
    if (!recentlyDismissed()) {
      renderInstallGuide();
      openInstallSheet();
    }
  }, 1400);
}
