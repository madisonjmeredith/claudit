export const OWNERS = [
  'theme', 'site code', 'store admin', 'Tag Manager', 'GA4 settings', 'app vendor',
  'client · approval', 'client · GA4 settings', 'client · legal',
];

export const AUDITS = {
  'accessibility-audit': {
    title: 'Accessibility Audit',
    icon: 'accessibility',
    accent: 'Accessibility',
    eyebrow: 'WCAG 2.2 · Levels A and AA',
    facts: [['build', 'Theme']],
    levels: [
      { id: 'level-a', title: 'Level A', tone: 'first', badge: 'Must fix', note: 'Must-fix issues' },
      { id: 'level-aa', title: 'Level AA', tone: 'next', badge: 'Should fix', note: 'Should-fix issues' },
    ],
  },
  'analytics-audit': {
    title: 'Analytics Audit',
    icon: 'chart',
    accent: 'Analytics',
    eyebrow: 'Google Analytics 4 · Google Tag Manager',
    facts: [['property', 'Property'], ['container', 'Container'], ['data', 'Data']],
    kinds: {
      sales: 'Whether sales are counted once',
      pages: 'Whether it records the right pages',
      sources: 'Whether it knows where visitors came from',
      privacy: 'What’s sent that shouldn’t be',
      consent: 'Whether it waits for permission',
      setup: 'How it’s set up',
    },
    bars: [
      'Website orders counted in GA4',
      'Visits with a known source',
      'Checkout steps recorded on the real page',
      'Visits on the site’s own addresses',
      'Tracking tools that wait for consent',
      'Triggers that fire a tag',
    ],
  },
  'performance-audit': {
    title: 'Performance Audit',
    icon: 'gauge',
    accent: 'Performance',
    eyebrow: 'Core Web Vitals · Real visits and lab tests',
    facts: [['build', 'Theme'], ['field', 'Real-visit data']],
    kinds: {
      lcp: 'How long before the page is usable (LCP)',
      cls: 'Whether the page holds still (CLS)',
      inp: 'Whether it responds when you tap (INP)',
      weight: 'What the page is carrying',
    },
    gauges: {
      LCP: { name: 'How long before the main content appears', unit: 's', good: 2.5, poor: 4, max: 5 },
      INP: { name: 'Whether it responds when you tap', unit: 'ms', good: 200, poor: 500, max: 600 },
      CLS: { name: 'Whether the page holds still while you read', unit: '', good: 0.1, poor: 0.25, max: 0.4 },
      TTFB: { name: 'How long the server takes to answer', unit: 's', good: 0.8, poor: 1.8, max: 2.5, core: false },
    },
  },
  'seo-audit': {
    title: 'SEO Audit',
    icon: 'search',
    accent: 'SEO',
    eyebrow: 'Search engine optimization · Technical and on-page',
    facts: [['build', 'Theme'], ['crawled', 'Crawled'], ['search', 'Search data']],
    kinds: {
      missing: 'Missing from search',
      'wrong-page': 'Wrong page in search',
      results: 'How it looks in results',
      structure: 'Page structure',
    },
    bars: [
      'Sitemap pages that load cleanly',
      'Old addresses that still work',
      'Pages with a title of their own',
      'Pages with a description of their own',
      'Product pages with complete product data',
    ],
  },
};
