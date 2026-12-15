/* Safety center: quick exit, privacy check-up and the country picker.
   Nothing on this page is stored or sent anywhere. */
(function () {
  /* Quick exit: replace() drops this page from the Back button. It can't clear browser history,
     which the page says in plain words. */
  var exit = document.getElementById('quickExit');
  if (exit) {
    exit.addEventListener('click', function () {
      document.documentElement.style.visibility = 'hidden';
      window.location.replace('https://www.google.com/');
    });
  }

  /* Privacy check-up */
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.check input'));
  var progress = document.getElementById('checkProgress');
  var fill = document.getElementById('checkFill');

  function updateChecks() {
    var done = boxes.filter(function (box) { return box.checked; }).length;
    progress.textContent = done === boxes.length
      ? 'All done. You’re in good shape.'
      : done + ' of ' + boxes.length + ' done';
    fill.style.width = (done / boxes.length) * 100 + '%';
  }

  if (boxes.length && progress && fill) {
    boxes.forEach(function (box) { box.addEventListener('change', updateChecks); });
    updateChecks();
  }

  /* Country picker. Without JavaScript every country simply shows in a list. */
  var list = document.getElementById('countryPills');
  if (!list) return;
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));

  function select(tab, moveFocus) {
    tabs.forEach(function (item) {
      var on = item === tab;
      item.setAttribute('aria-selected', String(on));
      item.tabIndex = on ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !on;
    });
    if (moveFocus) tab.focus();
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(tab, false); });
    tab.addEventListener('keydown', function (event) {
      var next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(tabs[(next + tabs.length) % tabs.length], true);
    });
  });

  list.hidden = false;
  select(tabs[0], false);
})();
