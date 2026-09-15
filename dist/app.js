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

// PWA metadata is injected here so the static marketing site and the app share
// one install origin without coupling the Pages build to Next.js.
if (!document.querySelector('link[rel="manifest"]')) {
  const manifest = document.createElement('link');
  manifest.rel = 'manifest';
  manifest.href = '/manifest.json';
  document.head.append(manifest);
}
if (!document.querySelector('link[rel="apple-touch-icon"]')) {
  const appleIcon = document.createElement('link');
  appleIcon.rel = 'apple-touch-icon';
  appleIcon.href = '/pwa/tunu-180.png';
  document.head.append(appleIcon);
}

const capable = document.createElement('meta');
capable.name = 'apple-mobile-web-app-capable';
capable.content = 'yes';
document.head.append(capable);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}

const installStyle = document.createElement('style');
installStyle.textContent = `
  .tunu-install{position:fixed;z-index:999;left:50%;bottom:22px;transform:translateX(-50%);width:min(92vw,460px);display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:14px;padding:14px 14px 14px 16px;border:1px solid rgba(46,32,48,.12);border-radius:24px;background:rgba(255,253,249,.98);box-shadow:0 20px 55px rgba(46,32,48,.18);backdrop-filter:blur(18px);font-family:inherit;color:#2e2030}
  .tunu-install[hidden]{display:none}.tunu-install img{width:48px;height:48px;border-radius:14px}.tunu-install-copy{display:grid;gap:2px;min-width:0}.tunu-install-copy strong{font-size:14px}.tunu-install-copy span{font-size:11px;line-height:1.4;color:#6f626d}.tunu-install-action{min-height:40px;padding:0 16px;border:0;border-radius:999px;background:#2e2030;color:#fff;font:inherit;font-size:12px;font-weight:800;cursor:pointer}.tunu-install-close{position:absolute;right:-6px;top:-9px;width:27px;height:27px;border:1px solid rgba(46,32,48,.10);border-radius:50%;background:#fff;color:#6f626d;font-size:17px;line-height:1;cursor:pointer}.tunu-ios-steps{grid-column:1/-1;margin-top:2px;padding:10px 12px;border-radius:14px;background:#f3e8f7;font-size:11px;line-height:1.5;color:#58485b}
  @media(min-width:901px){.tunu-install{bottom:28px}}
`;
document.head.append(installStyle);

const installCard = document.createElement('aside');
installCard.className = 'tunu-install';
installCard.hidden = true;
installCard.setAttribute('aria-label', 'Install TUNU');
installCard.innerHTML = `
  <button class="tunu-install-close" type="button" aria-label="Dismiss">×</button>
  <img src="/pwa/tunu-192.png" alt="">
  <div class="tunu-install-copy"><strong>Install TUNU</strong><span>Get the full-screen dating app on your phone.</span></div>
  <button class="tunu-install-action" type="button">Install</button>
`;
document.body.append(installCard);

const DISMISSED_KEY = 'tunu:pwa-install-dismissed-at';
const REMIND_AFTER = 7 * 24 * 60 * 60 * 1000;
let installPrompt = null;

function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
function isIOS() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function recentlyDismissed() {
  const value = Number(localStorage.getItem(DISMISSED_KEY) || 0);
  return value && Date.now() - value < REMIND_AFTER;
}
function showInstallCard() {
  if (isStandalone()) return;
  installCard.hidden = false;
}
function hideInstall(remember = false) {
  installCard.hidden = true;
  installCard.querySelector('.tunu-ios-steps')?.remove();
  if (remember) localStorage.setItem(DISMISSED_KEY, String(Date.now()));
}
function showIOSSteps() {
  if (!installCard.querySelector('.tunu-ios-steps')) {
    const steps = document.createElement('div');
    steps.className = 'tunu-ios-steps';
    steps.innerHTML = 'On iPhone or iPad: tap <b>Share</b> ↑, choose <b>Add to Home Screen</b>, then tap <b>Add</b>.';
    installCard.append(steps);
  }
}
function showAndroidFallback() {
  if (!installCard.querySelector('.tunu-ios-steps')) {
    const steps = document.createElement('div');
    steps.className = 'tunu-ios-steps';
    steps.innerHTML = 'Open the browser menu (⋮) and choose <b>Install app</b> or <b>Add to Home screen</b>.';
    installCard.append(steps);
  }
}

// Called by every [data-install-tunu] button click.
// Ignores the 7-day dismissal guard — explicit intent always responds.
async function handleInstallClick() {
  if (isStandalone()) return;
  if (installPrompt) {
    showInstallCard();
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    if (choice.outcome === 'accepted') {
      hideInstall();
    } else {
      hideInstall(true);
    }
    return;
  }
  if (isIOS()) {
    showInstallCard();
    showIOSSteps();
    return;
  }
  // Android/Chrome without beforeinstallprompt (already installed, or not yet eligible)
  showInstallCard();
  showAndroidFallback();
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  // Auto-show: respect the 7-day dismissal timer.
  window.setTimeout(() => {
    if (!recentlyDismissed()) showInstallCard();
  }, 600);
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  localStorage.removeItem(DISMISSED_KEY);
  hideInstall();
});

installCard.querySelector('.tunu-install-close')?.addEventListener('click', () => hideInstall(true));
// The install card's own Install button also goes through handleInstallClick.
installCard.querySelector('.tunu-install-action')?.addEventListener('click', handleInstallClick);

// Wire every [data-install-tunu] CTA on the page.
document.querySelectorAll('[data-install-tunu]').forEach(btn => {
  btn.addEventListener('click', handleInstallClick);
});

// Auto-show for iOS (no beforeinstallprompt): respect the 7-day guard.
if (isIOS() && !isStandalone()) {
  window.setTimeout(() => {
    if (!recentlyDismissed()) showInstallCard();
  }, 1200);
}
