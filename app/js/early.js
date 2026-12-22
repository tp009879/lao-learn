// Runs before anything is drawn.
(function () {
  // set the colors first, so dark mode does not flash
  try {
    var s = (JSON.parse(localStorage.getItem('lao-learn') || '{}') || {}).settings || {};
    var d = s.theme === 'dark' || (s.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = d ? 'dark' : 'light';
  } catch (e) { /* the app sorts it out */ }

  // A way out if a saved version ever fails to start: forget which version is in use,
  // so the next start comes from the internet. Progress is stored elsewhere and stays.
  window.laoRescue = function () {
    if (!('caches' in window)) { location.reload(); return; }
    if (!navigator.onLine) { alert('Connect to the internet first, then try again.'); return; }
    caches.delete('lao-app').then(function () { location.reload(); }, function () { location.reload(); });
  };
  window.laoFail = function () {
    var box = document.getElementById('splash');
    if (!box || box.dataset.failed) return;
    box.dataset.failed = '1';
    box.innerHTML = '<div class="boot-fail"><h1>Lao Learn couldn\'t start</h1><p>Your progress is safe. Try again, or get a fresh copy of the app.</p><button class="btn" type="button">Try again</button><button class="btn quiet" type="button">Get a fresh copy</button></div>';
    var b = box.querySelectorAll('button');
    b[0].onclick = function () { location.reload(); };
    b[1].onclick = window.laoRescue;
  };
  // a saved copy starts in a second or two, so ten seconds means it is broken
  setTimeout(function () {
    if (!document.body.classList.contains('up') && navigator.serviceWorker && navigator.serviceWorker.controller) window.laoFail();
  }, 10000);
})();
