// Android app only. The app's web view has no speech or downloads of its own.
(function () {
  var A = window.AndroidApp;
  if (!A) return;
  var live = {}, n = 0, listeners = [];
  var voices = [['Google US English', 'en-US'], ['Google UK English Female', 'en-GB'], ['Google UK English Male', 'en-GB'], ['Google हिन्दी', 'hi-IN']]
    .map(function (v) { return { name: v[0], lang: v[1], voiceURI: v[0], localService: true, default: false }; });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.voice = null; this.rate = 1; this.onend = this.onerror = null; };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    getVoices: function () { return voices; },
    speak: function (u) { var id = String(++n); live[id] = u; A.speak(id, u.text, u.voice ? u.voice.name : '', u.rate); },
    cancel: function () { live = {}; A.stop(); },
    addEventListener: function (t, f) { listeners.push(f); },
    removeEventListener: function (t, f) { listeners = listeners.filter(function (x) { return x !== f; }); }
  } });
  window.__spoken = function (id) { var u = live[id]; delete live[id]; if (u && u.onend) u.onend(); };
  // Due dates for the daily notification, refreshed while the app is in use.
  function sync() {
    try {
      var cards = JSON.parse(localStorage.getItem('flashdrill_storage:priv:flashdrill:v2:cards') || '[]');
      var day = JSON.parse(localStorage.getItem('flashdrill_day_start'));
      var hour = typeof day === 'number' ? day : day ? day.h : 4;
      A.setDues(JSON.stringify(cards.filter(function (c) { return c.sr && !c.latest; }).map(function (c) { return c.sr.due + '|' + (c.mode || 'mcq'); })), hour);
    } catch (e) {}
  }
  setInterval(sync, 5000);
  document.addEventListener('visibilitychange', sync);
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || this.href.indexOf('blob:') !== 0) return click.call(this);
    var name = this.download;
    fetch(this.href).then(function (r) { return r.text(); }).then(function (t) { A.save(name, t); });
  };
})();
