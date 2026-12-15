/* Secondary pages: highlight the section you're reading in the contents list,
   and start the contents closed on small screens. */
(function () {
  var toc = document.querySelector('.toc');
  if (!toc) return;

  if (window.matchMedia('(max-width: 960px)').matches) {
    toc.open = false;
  }

  // Tapping a link on a phone closes the list again
  toc.addEventListener('click', function (event) {
    if (event.target.closest('a') && window.matchMedia('(max-width: 960px)').matches) {
      toc.open = false;
    }
  });

  var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
  var sections = links
    .map(function (link) { return document.getElementById(link.getAttribute('href').slice(1)); })
    .filter(Boolean);
  if (!sections.length) return;

  function setActive(id) {
    links.forEach(function (link) {
      link.classList.toggle('is-active', link.getAttribute('href') === '#' + id);
    });
  }

  // The current section is the last visible one whose heading has passed the top third of the screen
  function update() {
    var line = window.innerHeight * 0.3;
    var current = null;
    sections.forEach(function (section) {
      if (section.offsetParent === null) return;
      if (section.getBoundingClientRect().top <= line) current = section;
    });
    setActive(current ? current.id : null);
  }

  var queued = false;
  function queueUpdate() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () {
      queued = false;
      update();
    });
  }

  window.addEventListener('scroll', queueUpdate, { passive: true });
  window.addEventListener('resize', queueUpdate);
  update();
})();
