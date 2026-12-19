// Pass 4: pass as the DevTools navigate_page initScript to make a consent tool believe the
// visitor is somewhere else. Edit REGION before each scenario. Only PieEye's endpoint is verified.
(() => {
  const REGION = { continent: 'NA', country: 'US', region: 'US-CA', city: 'Los Angeles', gpc: false };
  const ENDPOINTS = [
    {
      match: /geo\.pii\.ai\/geo/,
      body: () => ({ location: { continent: { code: REGION.continent }, country: { code: REGION.country }, region: { code: REGION.region }, city: REGION.city }, gpc: REGION.gpc }),
    },
  ];
  window.__geoFaked = 0;
  const hit = url => ENDPOINTS.find(e => e.match.test(url));
  const realFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const e = hit(url);
    if (!e) return realFetch.apply(this, arguments);
    window.__geoFaked++;
    return Promise.resolve(new Response(JSON.stringify(e.body()), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  };
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__geo = hit(url);
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (!this.__geo) return send.apply(this, arguments);
    window.__geoFaked++;
    const text = JSON.stringify(this.__geo.body());
    for (const [k, v] of [['readyState', 4], ['status', 200], ['responseText', text], ['response', text]]) Object.defineProperty(this, k, { value: v });
    setTimeout(() => {
      if (this.onreadystatechange) this.onreadystatechange();
      if (this.onload) this.onload();
      this.dispatchEvent(new Event('load'));
      this.dispatchEvent(new Event('loadend'));
    }, 50);
  };
})();
