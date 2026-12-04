// After a redeploy, a cached copy of this page points at script files that no longer exist.
// If the main script fails to load, fetch the page again under a fresh URL (once).
window.addEventListener('error', function (e) {
  var t = e.target;
  if (t && t.tagName === 'SCRIPT' && /\/assets\//.test(t.src || '') && !/[?&]_v=/.test(location.search)) {
    location.replace(location.pathname + (location.search ? location.search + '&' : '?') + '_v=' + Date.now());
  }
}, true);
