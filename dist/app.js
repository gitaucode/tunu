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

// Keep the homepage install CTA deterministic. Installation itself is handled
// on a dedicated page, where browser-native install and manual fallbacks can be
// explained without depending on a transient homepage modal.
document.querySelectorAll('[data-install-tunu]').forEach(button => {
  button.addEventListener('click', () => {
    window.location.assign('/install.html');
  });
});
