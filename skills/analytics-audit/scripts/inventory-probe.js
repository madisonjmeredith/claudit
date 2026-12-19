// Pass 0 and 3: what this page loads and sends. Paste whole into one javascript_tool call.

const safe = s => String(s || '').replace(/[A-Za-z0-9+/=_-]{24,}/g, '<long>').replace(/\./g, '[.]').slice(0, 80);
const host = u => { try { return new URL(u, location.href).hostname; } catch (e) { return ''; } };
const VENDORS = [
  ['GA4', /\/g\/collect/], ['Google Ads', /\/ccm\/collect|\/pagead\/|googleads\.g\.doubleclick|\/rmkt\/collect/],
  ['Meta', /facebook\.com\/tr/], ['Microsoft UET', /bat\.bing\.com\/action/], ['TikTok', /analytics\.tiktok\.com/],
  ['Pinterest', /ct\.pinterest\.com/], ['LinkedIn', /px\.ads\.linkedin\.com/], ['HubSpot', /__ptq\.gif|hubspot\.com\/__/],
  ['The Trade Desk', /adsrvr\.org\/track/], ['Clarity', /clarity\.ms\/collect/], ['Hotjar', /hotjar\.(com|io)\/.*(api|rec)/],
  ['Klaviyo', /klaviyo\.com\/(onsite\/track|client\/events|api\/track)/], ['Snap', /tr\.snapchat\.com/], ['Reddit', /alb\.reddit\.com/],
  ['X', /analytics\.twitter\.com|t\.co\/i\/adsct/], ['Criteo', /criteo\.(com|net)\/(event|delivery)/],
];
const o = { page: safe(location.pathname), visibility: document.visibilityState, secondsSinceLoad: Math.round(performance.now() / 1000) };
if (document.visibilityState === 'hidden' && o.secondsSinceLoad < 30) o.warning = 'Hidden tab read under 30 s after load: timers are throttled and tags can arrive 30 s late. Read again before calling anything missing.';

o.platform = [];
if (window.Shopify && Shopify.theme) o.platform.push(`Shopify theme "${Shopify.theme.name}" ${Shopify.theme.id} ${Shopify.theme.role}`);
if (document.querySelector('#preview-bar-iframe, #PBarNextFrameWrapper')) o.platform.push('Shopify preview bar: NOT the live theme');
if (window.require && window.requirejs) o.platform.push('Magento (RequireJS)');
if (document.querySelector('[data-page]')) o.platform.push('Inertia (data-page)');
if (window.Livewire) o.platform.push('Livewire');
if ([...document.scripts].some(s => /wp-content|wp-includes/.test(s.src))) o.platform.push('WordPress');
if (window._hsq) o.platform.push('HubSpot tracking (_hsq)');

o.tagIds = Object.keys(window.google_tag_manager || {}).filter(k => /^(GTM-|G-|GT-|AW-|DC-|UA-)/.test(k));
const dl = window.dataLayer || [];
const events = {}, consent = [], configs = [];
for (const e of dl) {
  if (e && typeof e === 'object' && typeof e.length === 'number' && !Array.isArray(e)) {
    if (e[0] === 'consent') consent.push({ cmd: e[1], granted: Object.entries(e[2] || {}).filter(([k, v]) => v === 'granted').map(([k]) => k), denied: Object.entries(e[2] || {}).filter(([k, v]) => v === 'denied').map(([k]) => k), regions: e[2] && e[2].region ? [].concat(e[2].region).length : 'all' });
    else if (e[0] === 'config') configs.push(String(e[1]));
    else if (e[0] === 'event') events['gtag event ' + e[1]] = (events['gtag event ' + e[1]] || 0) + 1;
  } else if (e && e.event) events[e.event] = (events[e.event] || 0) + 1;
}
o.dataLayer = { length: dl.length, events, consentCommands: consent, gtagConfigs: configs };
try {
  const ics = window.google_tag_data && google_tag_data.ics && google_tag_data.ics.entries;
  const state = v => v.update !== undefined ? (v.update ? 'granted' : 'denied') + ' (updated)' : v.default !== undefined ? (v.default ? 'granted' : 'denied') + ' (default)' : 'not set';
  o.consentState = ics ? Object.fromEntries(Object.entries(ics).map(([k, v]) => [k, state(v)])) : 'no Google consent state';
} catch (e) { o.consentState = 'error ' + e.message; }

const resources = performance.getEntriesByType('resource');
o.resourceEntries = resources.length;
o.hits = {};
o.ga4Events = [];
for (const r of resources) {
  const v = VENDORS.find(([, re]) => re.test(r.name));
  if (!v) continue;
  o.hits[v[0]] = (o.hits[v[0]] || 0) + 1;
  if (v[0] === 'GA4') {
    let p; try { p = new URL(r.name).searchParams; } catch (e) { continue; }
    o.ga4Events.push({ tid: p.get('tid'), en: p.get('en') || '(batched in body)', gcs: p.get('gcs'), host: safe(host(r.name)), status: r.responseStatus, ms: Math.round(r.startTime) });
  }
}
o.firstPartyStatuses = {};
for (const r of resources) {
  if (host(r.name) !== location.hostname) continue;
  const k = /\/a\/elevar\//.test(r.name) ? 'elevar' : /monorail/.test(r.name) ? 'shopify monorail' : /\/cart\.js/.test(r.name) ? 'cart.js' : /graphql/.test(r.name) ? 'graphql' : /\/api\/collect|\/collect/.test(r.name) ? 'first-party collect' : null;
  if (k) (o.firstPartyStatuses[k] = o.firstPartyStatuses[k] || []).push(r.responseStatus);
}
const scriptHosts = {};
for (const s of document.scripts) if (s.src) { const h = safe(host(s.src)); scriptHosts[h] = (scriptHosts[h] || 0) + 1; }
o.scriptHosts = scriptHosts;
o.pixelSandboxes = [...document.querySelectorAll('iframe[id^="web-pixel-sandbox"]')].map(f => (f.id.match(/web-pixel-sandbox-(APP|CUSTOM)-([^-]+)/) || []).slice(1).join(' '));
o.otherIframes = [...document.querySelectorAll('iframe:not([id^="web-pixel-sandbox"])')].map(f => safe(host(f.src))).filter(Boolean);
o.vendorGlobals = ['gtag', 'fbq', 'uetq', 'ttq', 'pintrk', 'lintrk', 'twq', 'snaptr', 'rdt', '_learnq', 'klaviyo', 'clarity', 'hj', 'mouseflow', 'ElevarDataLayer', 'analytics', 'heap', 'mixpanel', 'amplitude', 'posthog', 'OneTrust', 'Cookiebot', '__PIEEYE_INITIALIZED__'].filter(k => k in window);
o.cookieNames = document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(Boolean).map(n => n.replace(/[A-Za-z0-9+/=_-]{24,}/g, '<long>'));
o;
