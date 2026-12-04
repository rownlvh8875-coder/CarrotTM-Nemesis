// Select the host surface before the browser paints any handset controls.
if (new URLSearchParams(location.search).get('projection') === '1') {
  document.documentElement.dataset.carProjection = '1';
  const dark = new URLSearchParams(location.search).get('dark') !== '0';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const pending = {dark};
  window.__carProjection = {
    update(parameters) {
      if (!parameters) return;
      for (const key of ['dark','widthPx','heightPx','dpi','visible','stable','seekMs']) {
        if (Object.prototype.hasOwnProperty.call(parameters,key)) pending[key] = parameters[key];
      }
    },
    snapshot() { return {...pending, ready:false, frame:0, error:null, source:'replay', replayId:'map-demo'}; },
  };
}

// After a redeploy, a cached copy of this page points at script files that no longer exist.
// If the main script fails to load, fetch the page again under a fresh URL (once).
window.addEventListener('error', function (e) {
  var t = e.target;
  if (t && t.tagName === 'SCRIPT' && /\/assets\//.test(t.src || '') && !/[?&]_v=/.test(location.search)) {
    location.replace(location.pathname + (location.search ? location.search + '&' : '?') + '_v=' + Date.now());
  }
}, true);
