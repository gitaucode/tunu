/* Help center: search the answers, and open a question when a link points at it. */
(function () {
  var form = document.getElementById('askForm');
  var input = document.getElementById('helpSearch');
  var status = document.getElementById('searchStatus');
  var empty = document.getElementById('noResults');
  var emptyQuery = document.getElementById('noResultsQuery');
  var answers = document.getElementById('answers');
  var faqs = Array.prototype.slice.call(document.querySelectorAll('.faq'));
  var topics = Array.prototype.slice.call(document.querySelectorAll('.faq-topic'));
  if (!form || !input || !faqs.length) return;

  function normalize(text) {
    return text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9+]+/g, ' ').trim();
  }

  var index = faqs.map(function (faq) {
    return normalize(faq.textContent + ' ' + (faq.getAttribute('data-keywords') || ''));
  });

  var contentsItems = topics.map(function (topic) {
    var link = document.querySelector('.toc a[href="#' + topic.id + '"]');
    return link ? link.parentElement : null;
  });

  var openedBySearch = [];

  function search() {
    var query = normalize(input.value);
    var words = query ? query.split(' ') : [];
    var shown = 0;

    openedBySearch.forEach(function (faq) { faq.open = false; });
    openedBySearch = [];

    faqs.forEach(function (faq, i) {
      var hit = words.every(function (word) { return index[i].indexOf(word) !== -1; });
      faq.hidden = !hit;
      if (hit) shown += 1;
    });

    topics.forEach(function (topic, i) {
      var hasAnswers = !!topic.querySelector('.faq:not([hidden])');
      topic.hidden = !hasAnswers;
      if (contentsItems[i]) contentsItems[i].hidden = !hasAnswers;
    });

    // Let the contents list catch up with the new layout
    window.dispatchEvent(new Event('scroll'));

    if (!words.length) {
      status.hidden = true;
      empty.hidden = true;
      return;
    }

    var typed = input.value.trim();
    status.hidden = shown === 0;
    status.textContent = (shown === 1 ? '1 answer' : shown + ' answers') + ' for “' + typed + '”';
    empty.hidden = shown > 0;
    emptyQuery.textContent = typed;

    // A short list is easier to read already open
    if (shown <= 3) {
      faqs.forEach(function (faq) {
        if (!faq.hidden && !faq.open) {
          faq.open = true;
          openedBySearch.push(faq);
        }
      });
    }
  }

  input.addEventListener('input', search);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    search();
    if (window.matchMedia('(max-width: 960px)').matches) input.blur();
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    answers.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  });

  // Links to a question open it, even when a search had hidden it
  function openQuestion(id) {
    var faq = document.getElementById(id);
    if (!faq || !faq.classList.contains('faq')) return;
    if (faq.hidden) {
      input.value = '';
      search();
    }
    faq.open = true;
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest('a[href^="#"]');
    if (link) openQuestion(decodeURIComponent(link.getAttribute('href').slice(1)));
  });

  if (location.hash) openQuestion(decodeURIComponent(location.hash.slice(1)));
})();
