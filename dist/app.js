const dialog = document.querySelector('#info-dialog');
const content = {
  signup: ['Your next chapter is coming.', 'Violet is taking shape. Profile creation isn’t open yet, but this is where your story will begin. We’re building an easier, more enjoyable lesbian dating experience from the ground up.'],
  login: ['Good things take a little time.', 'Violet hasn’t launched yet, so there are no accounts to sign in to. Come back when profile creation opens.'],
  privacy: ['Your privacy matters.', 'This homepage does not create accounts or collect profile information. Fonts load from Google Fonts. A full privacy policy describing the dating service and its data practices will be available before registration opens.'],
  terms: ['A thoughtful beginning.', 'Violet is intended for adults aged 18 and over. This is a preview of our homepage; account creation and dating features are not available yet. Full service terms will be provided before launch.'],
  guidelines: ['Room for you. Respect for everyone.', 'Our starting point is simple: be honest about who you are, respect other people’s boundaries, and treat every connection with care. Harassment, hate, impersonation, and pressure have no place here. Full community guidelines will be available at launch.'],
  support: ['We’re still getting ready.', 'Member support will be available when Violet launches. For now, explore the Safety section to see the safeguards we’re building into the experience.']
};

document.querySelectorAll('[data-dialog]').forEach(button => button.addEventListener('click', () => {
  const [title, body] = content[button.dataset.dialog];
  document.querySelector('#dialog-title').textContent = title;
  document.querySelector('#dialog-content').textContent = '';
  const paragraph = document.createElement('p'); paragraph.textContent = body;
  document.querySelector('#dialog-content').append(paragraph);
  dialog.showModal();
}));
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
document.querySelector('.dialog-done').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if(event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });

const menu = document.querySelector('.menu-button');
const nav = document.querySelector('.header nav');
menu.addEventListener('click', () => { const open = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation'); });
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-label', 'Open navigation'); }));

document.querySelector('#year').textContent = new Date().getFullYear();

const stepCards = [...document.querySelectorAll('.step-card')];
const stepIllustrations = [
  {src: 'assets/step-profile.webp', alt: 'Illustrated Violet profile card for an adult woman with interests and a dating prompt'},
  {src: 'assets/step-match.webp', alt: 'Illustration of two adult women connecting over shared interests'},
  {src: 'assets/step-chat.webp', alt: 'Illustration of two adult women starting a conversation on Violet'}
];

stepCards.forEach((card, index) => {
  const currentVisual = card.querySelector('.profile-ui, .mini-match, .chat-ui');
  const illustration = stepIllustrations[index];
  if (!currentVisual || !illustration) return;

  const visual = document.createElement('div');
  visual.className = 'step-visual';
  const img = document.createElement('img');
  img.src = illustration.src;
  img.alt = illustration.alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  visual.appendChild(img);
  currentVisual.replaceWith(visual);
});
