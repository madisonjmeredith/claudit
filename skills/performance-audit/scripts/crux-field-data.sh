#!/bin/sh
# Field Core Web Vitals for a URL, from the Chrome UX Report.
#
#   ./crux-field-data.sh https://example.com [phone|desktop|both]
#
# Uses the CrUX API when CRUX_API_KEY is set, or else PageSpeed Insights (20-60s, rate-limited per IP).

set -eu

URL="${1:-}"
FORM="${2:-both}"
[ -n "$URL" ] || { echo "usage: $0 <url> [phone|desktop|both]" >&2; exit 2; }
command -v curl >/dev/null || { echo "curl not found" >&2; exit 1; }
command -v node >/dev/null || { echo "node not found (used only to parse JSON)" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# CrUX sends CLS as a string, and PSI sends it multiplied by 100; the parser normalizes both.
cat > "$TMP/parse.js" <<'NODEEOF'
const src = process.argv[2];
const raw = require('fs').readFileSync(process.argv[3], 'utf8');
let j; try { j = JSON.parse(raw); } catch (e) { console.log('  (unparseable response)'); process.exit(0); }
if (j.error) {
  const msg = j.error.message || j.error.status || 'unknown';
  const quota = /quota|rate limit|RESOURCE_EXHAUSTED/i.test(msg);
  const missing = /not found|no data|NOT_FOUND/i.test(msg);
  console.log(missing
    ? '  NO FIELD DATA: CrUX has no record at the scope shown above. Too little traffic, or too new.'
    : '  API ERROR (this is NOT a measurement, and must not be reported as one): ' + msg);
  if (quota) console.log('  The keyless PageSpeed quota is shared across every anonymous caller and is often exhausted. Set CRUX_API_KEY and re-run.');
  process.exit(missing ? 0 : 3);
}

const T = {
  LCP: { good: 2500, poor: 4000, unit: 'ms' },
  INP: { good: 200, poor: 500, unit: 'ms' },
  CLS: { good: 0.1, poor: 0.25, unit: '' },
  FCP: { good: 1800, poor: 3000, unit: 'ms' },
  TTFB: { good: 800, poor: 1800, unit: 'ms' }
};
const rate = (k, v) => v == null ? '—' : v <= T[k].good ? 'GOOD' : v > T[k].poor ? 'POOR' : 'NEEDS WORK';
const show = (k, v) => v == null ? '—' : (T[k].unit === 'ms' ? (v >= 1000 ? (v / 1000).toFixed(2) + ' s' : v + ' ms') : v.toFixed(3));

let m = {}, scope = '', label = '';
if (src === 'crux') {
  const r = j.record || {};
  const g = n => { const x = r.metrics && r.metrics[n]; if (!x || !x.percentiles) return null; return parseFloat(x.percentiles.p75); };
  m = { LCP: g('largest_contentful_paint'), INP: g('interaction_to_next_paint'), CLS: g('cumulative_layout_shift'), FCP: g('first_contentful_paint'), TTFB: g('experimental_time_to_first_byte') };
  scope = r.key && r.key.url ? 'this URL' : 'the whole origin';
  label = (r.key && (r.key.url || r.key.origin)) || '';
} else {
  const pick = j.loadingExperience && j.loadingExperience.metrics && Object.keys(j.loadingExperience.metrics).length
    ? j.loadingExperience : j.originLoadingExperience;
  scope = (pick === j.loadingExperience && j.loadingExperience.id === j.originLoadingExperience?.id) ? 'the whole origin' :
          (pick === j.loadingExperience ? 'this URL' : 'the whole origin (no URL-level record)');
  label = pick && pick.id || '';
  const g = (n, div) => { const x = pick && pick.metrics && pick.metrics[n]; return x ? x.percentile / (div || 1) : null; };
  m = { LCP: g('LARGEST_CONTENTFUL_PAINT_MS'), INP: g('INTERACTION_TO_NEXT_PAINT'), CLS: g('CUMULATIVE_LAYOUT_SHIFT_SCORE', 100), FCP: g('FIRST_CONTENTFUL_PAINT_MS'), TTFB: g('EXPERIMENTAL_TIME_TO_FIRST_BYTE') };
  if (j.lighthouseResult && j.lighthouseResult.categories && j.lighthouseResult.categories.performance) {
    m._lh = Math.round(j.lighthouseResult.categories.performance.score * 100);
  }
}

if (m.LCP == null && m.INP == null && m.CLS == null) { console.log('  NO FIELD DATA: no record for ' + (label || 'this page') + '. Not a pass — say so in the report.'); process.exit(0); }
console.log('  scope: ' + scope + (label ? '  [' + label + ']' : ''));
for (const k of ['LCP', 'INP', 'CLS', 'FCP', 'TTFB']) {
  console.log('  ' + k.padEnd(5) + show(k, m[k]).padStart(9) + '   ' + rate(k, m[k]));
}
const core = ['LCP', 'INP', 'CLS'].map(k => m[k] == null ? null : m[k] <= T[k].good);
console.log('  Core Web Vitals assessment: ' + (core.includes(null) ? 'INCOMPLETE (a metric has no data)' : core.every(Boolean) ? 'PASSED' : 'FAILED'));
if (m._lh != null) console.log('  (Lighthouse lab performance score: ' + m._lh + ' — a weighted lab composite, NOT a Core Web Vitals result. Do not report it as one.)');
NODEEOF

crux_query() {
  curl -s -X POST -H 'Content-Type: application/json' -d "$1" \
    "https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=$CRUX_API_KEY" > "$TMP/r.json" || true
}

crux_err_kind() {
  if ! grep -q '"error"' "$TMP/r.json" 2>/dev/null; then echo none; return; fi
  if grep -qiE 'not found|no data|NOT_FOUND' "$TMP/r.json"; then echo notfound; return; fi
  if grep -qiE 'quota|rate limit|RESOURCE_EXHAUSTED' "$TMP/r.json"; then echo quota; return; fi
  if grep -qiE 'has not been used in project|is disabled|SERVICE_DISABLED' "$TMP/r.json"; then echo disabled; return; fi
  echo other
}

run_crux() {
  ff="$1"; name="$2"
  if [ "$ff" = "ALL" ]; then body="{\"url\":\"$URL\"}"; else body="{\"url\":\"$URL\",\"formFactor\":\"$ff\"}"; fi
  crux_query "$body"
  scope=""
  case "$(crux_err_kind)" in
    notfound)
      if [ "$ff" = "ALL" ]; then obody="{\"origin\":\"$ORIGIN\"}"; else obody="{\"origin\":\"$ORIGIN\",\"formFactor\":\"$ff\"}"; fi
      crux_query "$obody"
      if [ "$(crux_err_kind)" = "none" ]; then
        scope="ORIGIN-level ($ORIGIN) — no record for this URL, so this is every template on the site averaged together. Say so in the report; it is not the page you measured."
      else
        scope="NEITHER — no record for this URL and none for the whole origin. The site is below CrUX's traffic threshold, so it has no Core Web Vitals assessment anywhere, including Search Console. That is a finding; report it as one."
      fi
      ;;
    quota)    scope="UNKNOWN — the quota ran out before we could ask. Not a statement about whether field data exists." ;;
    disabled) scope="UNKNOWN — the Chrome UX Report API is not enabled for this key's project. Not a statement about whether field data exists. Enabling it takes a few minutes to propagate." ;;
  esac
  echo "$name"
  [ -n "$scope" ] && echo "  scope: $scope"
  node "$TMP/parse.js" crux "$TMP/r.json"
  echo
}

run_psi() {
  strat="$1"; name="$2"
  curl -s "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=$(printf '%s' "$URL" | sed 's/:/%3A/g; s|/|%2F|g; s/?/%3F/g; s/&/%26/g; s/=/%3D/g')&strategy=$strat&category=performance" > "$TMP/r.json" || true
  echo "$name"
  node "$TMP/parse.js" psi "$TMP/r.json"
  echo
}

ORIGIN="$(printf '%s' "$URL" | sed -E 's|^(https?://[^/]+).*|\1|')"

echo "Field Core Web Vitals — $URL"
echo "28-day rolling window, 75th percentile of real visits."
echo

if [ -n "${CRUX_API_KEY:-}" ]; then
  case "$FORM" in
    phone)   run_crux PHONE   "PHONE" ;;
    desktop) run_crux DESKTOP "DESKTOP" ;;
    *)       run_crux PHONE "PHONE"; run_crux DESKTOP "DESKTOP" ;;
  esac
else
  echo "(no CRUX_API_KEY — using the keyless PageSpeed Insights API; this is slower and rate-limited per IP)"
  echo
  case "$FORM" in
    phone)   run_psi mobile  "PHONE" ;;
    desktop) run_psi desktop "DESKTOP" ;;
    *)       run_psi mobile "PHONE"; run_psi desktop "DESKTOP" ;;
  esac
fi

echo "Phone is the profile that decides most sites' assessment. If the two disagree, the phone column is the one to fix."
