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

const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const appleIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.8 13.2c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.8 1.3 10.3.9 1.3 2 2.8 3.4 2.7 1.4-.1 1.9-.9 3.6-.9s2.2.9 3.6.9c1.5 0 2.4-1.3 3.3-2.6 1-1.5 1.5-3 1.5-3.1-.1 0-4.1-1.6-4.1-6.2z"/><path fill="currentColor" d="M14.4 6c.8-1 1.3-2.4 1.2-3.8-1.2.1-2.7.8-3.5 1.8-.7.8-1.3 2.2-1.2 3.5 1.4.1 2.7-.6 3.5-1.5z"/></svg>';
const androidIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 8.3h10c1.1 0 2 .9 2 2v7.2c0 .8-.7 1.5-1.5 1.5h-11C5.7 19 5 18.3 5 17.5v-7.2c0-1.1.9-2 2-2z"/><path d="M8.2 7.5 6.9 5.6M15.8 7.5l1.3-1.9M7.5 8.3a4.7 4.7 0 0 1 9 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="9" cy="11" r=".8" fill="#fff"/><circle cx="15" cy="11" r=".8" fill="#fff"/></svg>';

const iconStyle = document.createElement('style');
iconStyle.textContent = '.platform-install-icons{display:inline-flex;align-items:center;gap:4px;margin-left:2px}.platform-install-icons svg{width:16px;height:16px;display:block;flex:none}';
document.head.append(iconStyle);

const platformMarkup = isIOS ? appleIcon : isAndroid ? androidIcon : `${androidIcon}${appleIcon}`;
document.querySelectorAll('[data-install-tunu]').forEach(button => {
  const currentIcon = button.querySelector('.button-icon');
  if (currentIcon) {
    const wrapper = document.createElement('span');
    wrapper.className = 'platform-install-icons';
    wrapper.innerHTML = platformMarkup;
    currentIcon.replaceWith(wrapper);
  }
  button.addEventListener('click', () => {
    window.location.assign('/install.html');
  });
});
