// Bump this whenever a deploy must guarantee stale cached HTML/JS/CSS is
// dropped (the activate handler below deletes any cache whose name !==
// CACHE_NAME) -- e.g. this bump ships the guest signup/resume flow and must
// not be served from a stale cached builder or diary page after deploy.
const CACHE_NAME = 'fuelphysique-release-20261213-basic-exercises-1';

// Firebase Auth's OAuth helper, proxied same-origin at /__/auth/* (see
// lib/auth-proxy.js) so the Google consent screen shows the public domain
// instead of the internal Firebase project id. Because the proxy makes
// these requests same-origin, the "skip Firebase and external APIs" check
// below (which matches on firebaseio.com/googleapis.com/gstatic.com) does
// NOT catch them -- without this separate check, a request carrying an
// OAuth authorization code or state value IN ITS URL would be used as a
// Cache Storage key, and a redirect/response body from the helper could be
// persisted to disk. Always go to the network for this path; never read
// from or write to any cache.
const AUTH_PROXY_PREFIX = '/__/auth/';
const AUTH_INFRASTRUCTURE_ORIGINS = new Set([
  'https://apis.google.com',
  'https://accounts.google.com',
  'https://ofek-ai-55f1d.firebaseapp.com'
]);
const NETWORK_ONLY_PREFIXES = ['/api/'];
const AUTH_APP_PATHS = new Set([
  '/auth.html', '/auth-action.html', '/js/auth.js', '/js/app-auth.js',
  '/js/auth-action.js', '/js/auth-action-core.mjs', '/js/auth-google-core.mjs',
  '/js/firebase-config.js', '/js/firebase-environment.mjs',
  '/js/email-verification-core.mjs', '/js/verification-gate.js'
]);
const urlsToCache = [
  '/js/product-feedback.mjs?v=20261106-1',
  '/css/product-feedback.css?v=20261106-1',
  '/',
  '/manifest.json',
  '/dashboard.html',
  '/metabolism.html',
  '/css/metabolism.css?v=20261119-1',
  '/js/metabolism.js?v=20261119-1',
  '/js/metabolism-domain.mjs',
  '/icons/tabler/calculator.svg',
  '/assets/flags/us.svg',
  '/assets/flags/il.svg',
  '/assets/flags/es.svg',
  '/assets/flags/fr.svg',
  '/assets/flags/de.svg',
  '/assets/flags/sa.svg',
  '/assets/flags/cn.svg',
  '/daily-nutrition.html',
  '/css/daily-nutrition-presentation.css?v=20261106-1',
  '/js/daily-nutrition.js?v=20261106-presentation-1',
  '/js/daily-nutrition-i18n.mjs?v=20261106-presentation-1',
  '/workout-builder.html',
  '/manual-workout-builder.html',
  '/my-workout-plans.html',
  '/css/plan-sharing.css?v=20261212-workout-share-1',
  '/js/plan-sharing.js?v=20261212-workout-share-1',
  '/js/manual-workout-builder.js?v=20261213-basic-exercises-1',
  '/js/my-workout-plans.js?v=20261213-basic-exercises-1',
  '/js/exercise-autocomplete.js?v=20261213-basic-exercises-1',
  '/css/exercise-autocomplete.css?v=20261213-exercise-search-1',
  '/css/manual-workout-builder.css?v=20261213-exercise-search-1',
  '/js/saved-workout-volume.mjs?v=20261213-basic-exercises-1',
  '/nutrition-builder.html',
  '/workout-tracker.html',
  '/log-workout.html',
  '/progress.html',
  '/pricing.html',
  '/social.html',
  '/faq.html',
  '/contact.html',
  '/terms.html',
  '/privacy.html',
  '/js/google-analytics-consent.js?v=20261017-1',
  '/css/google-analytics-consent.css?v=20261017-1',
  '/css/dashboard.css',
  '/css/dashboard-editorial.css?v=20261020-guest-dashboard-1',
  '/css/dashboard-focus.css?v=20261119-bmr-1',
  '/js/dashboard-editorial.js?v=20261213-basic-exercises-1',
  '/js/dashboard-editorial-view.mjs?v=20261213-basic-exercises-1',
  '/js/dashboard-editorial-i18n.mjs?v=20261119-bmr-1',
  '/js/analytics.js?v=20261020-guest-dashboard-1',
  '/js/plan-sidebar.mjs',
  '/css/plan-sidebar.css?v=20261016-1',
  '/js/dashboard-load.mjs',
  '/js/dashboard-diary.mjs',
  '/js/saved-nutrition-view.mjs',
  '/js/meal-photo.mjs',
  '/css/saved-nutrition-view.css',
  '/css/saved-nutrition-improvements.css?v=20261017-1',
  '/my-nutrition-plans.html',
  '/manual-nutrition-builder.html',
  '/js/my-nutrition-plans.js',
  '/js/manual-nutrition-builder.js?v=20261112-1',
  '/css/manual-nutrition-builder.css?v=20261112-1',
  '/assets/dashboard/training.webp',
  '/assets/dashboard/landing-training.webp',
  '/css/simple-ux.css?v=20261007-motion-1',
  '/css/simple-ux.css?v=20261010-workout-paper-2',
  '/css/landing.css?v=20261020-google-entry-1',
  '/css/landing-editorial.css?v=20261112-contrast-1',
  '/css/landing-mobile-clarity.css?v=20261020-guest-dashboard-1',
  '/css/landing-product-previews.css?v=20261013-product-preview-1',
  '/css/saved-workout-view.css?v=20261015-plan-tabs-1',
  '/js/saved-workout-view.mjs?v=20261213-basic-exercises-1',
  '/js/exercise-media.js?v=20261213-basic-exercises-1',
  '/js/workout-volume-data.mjs?v=20261213-basic-exercises-1',
  '/js/exercise-image.js?v=20261213-basic-exercises-1',
  '/css/site-quality.css?v=20261007-mobile-clarity-2',
  '/js/landing.js?v=20261020-guest-dashboard-1',
  '/js/simple-ux.js?v=20261020-guest-dashboard-1',
  '/js/guest-trial.mjs?v=20261020-guest-dashboard-1',
  '/js/workout-builder.js?v=20261109-equipment-1',
  '/js/nutrition-builder.js?v=20261112-1',
  '/js/daily-nutrition.js?v=20261020-calendar-1',
  '/js/landing-navigation.mjs',
  '/js/request-deadline.mjs',
  '/css/redesign-v1.css?v=20260914-i18n-dashboard-1',
  '/css/redesign-v1.css?v=20261010-workout-paper-1',
  '/css/v45-deep-ocean.css?v=20260914-i18n-dashboard-1',
  '/css/daily-nutrition.css?v=20260918-daily-resilience-1',
  '/css/daily-nutrition-refresh.css?v=20261020-calendar-1',
  '/css/guest-trial.css?v=20261020-guest-dashboard-1',
  '/css/workout-history-refresh.css?v=20261018-1',
  '/css/product-motion-v47.css?v=20260908-v47-choice-polish-2',
  '/css/product-polish-v3.css?v=20260811-spectrum-v3',
  '/css/illustrated-v4.css?v=20261007-motion-1',
  '/css/product-editorial.css?v=20261020-calendar-1',
  '/js/daily-nutrition-store.mjs?v=20261020-calendar-1',
  '/css/product-paper-routes.css?v=20261017-nutrition-nav-1',
  '/css/workout-builder.css?v=20261014-rir-1',
  '/css/workout-builder-journey.css?v=20261109-equipment-1',
  '/css/workout-result-paper.css?v=20261017-1',
  '/css/nutrition-builder.css',
  '/css/legal.css?v=20261017-paper-1',
  '/css/pricing.css',
  '/css/social.css',
  '/js/social.js?v=20261014-rir-1',
  '/js/redesign-shell.js?v=20261002-brand-quality-1',
  '/js/redesign-shell.js?v=20261010-workout-paper-1',
  '/js/redesign-shell.js?v=20261017-legal-paper-1',
  '/js/redesign-shell.js?v=20261119-bmr-1',
  '/js/i18n.js?v=20261002-brand-quality-1',
  '/js/simple-ux.js?v=20261017-nutrition-nav-1',
  '/js/dashboard.js?v=20261006-simple-3',
  '/js/daily-nutrition.js?v=20261017-server-save-1',
  '/js/daily-nutrition.js?v=20261019-food-diary-1',
  '/js/daily-food-visuals.mjs?v=20260928-multilingual-food-1',
  '/images/common/meal.svg',
  '/js/daily-nutrition-domain.mjs?v=20260928-multilingual-food-1',
  '/js/food-reference-data.mjs',
  '/js/food-preparation.mjs',
  '/js/daily-nutrition-store.mjs?v=20260928-multilingual-food-1',
  '/js/daily-nutrition-i18n.mjs?v=20260928-language-coverage-1',
  '/js/daily-nutrition-i18n.mjs?v=20261019-food-diary-1',
  '/js/daily-nutrition-i18n.mjs?v=20261020-calendar-1',
  '/js/daily-nutrition-format.mjs?v=20260914-i18n-dashboard-1',
  '/js/product-motion-v47.js?v=20260908-v47-choice-polish-2',
  '/images/brand/ultramarine-athlete-hero.png',
  '/images/brand/ultramarine-athlete-hero.webp',
  '/images/brand/fuelphysique-icon-192.png',
  '/images/brand/fuelphysique-icon-512.png',
  '/js/social-core.mjs',
  '/js/voice-message-client.mjs',
  '/css/push-notifications.css',
  '/js/push-notifications.js',
  '/js/push-client-core.mjs',
  '/js/daily-nutrition.js?v=20261013-nutrition-recovery-1',
  '/js/daily-nutrition-store.mjs?v=20261013-nutrition-recovery-1',
  '/js/daily-nutrition-domain.mjs?v=20261013-nutrition-recovery-1',
  '/js/daily-nutrition-recovery.mjs',
  '/js/health-screening.mjs',
  '/js/nutrition-selection.mjs',
  '/js/equipment-i18n.mjs'
];

const NOTIFICATION_PATHS = new Set([
  '/dashboard.html',
  '/social.html',
  '/workout-tracker.html'
]);

function safeNotificationUrl(value) {
  try {
    const url = new URL(String(value || '/dashboard.html'), self.location.origin);
    if (url.origin !== self.location.origin || !NOTIFICATION_PATHS.has(url.pathname)) {
      return new URL('/dashboard.html', self.location.origin).href;
    }
    return url.href;
  } catch {
    return new URL('/dashboard.html', self.location.origin).href;
  }
}

function readPushData(event) {
  if (!event.data) return {};
  try {
    const json = event.data.json();
    return json?.data && typeof json.data === 'object' ? json.data : json || {};
  } catch {
    return { body: event.data.text?.() || '' };
  }
}

// Install event
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(urlsToCache).catch(err => {
        console.log('Cache add failed:', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate event
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
          return undefined;
        })
      ).then(() => caches.open(CACHE_NAME).then(async cache => {
        // Purge previously cached auth code and action URLs (including
        // query strings) from the surviving cache.
        const requests = await cache.keys();
        await Promise.all(requests.filter(request => AUTH_APP_PATHS.has(new URL(request.url).pathname))
          .map(request => cache.delete(request)));
      }));
    })
  );
  self.clients.claim();
});

// Fetch event - Network first, fallback to cache
self.addEventListener('fetch', event => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(event.request.url);
  const requestPath = requestUrl.pathname;

  // Never replay stale auth config or persist one-time email action links.
  if (AUTH_APP_PATHS.has(requestPath)) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  // Voice playback URLs are private, short-lived capabilities. Never persist
  // audio responses or signed ImageKit URLs in Cache Storage.
  if (event.request.destination === 'audio' || event.request.url.includes('imagekit.io')) {
    return;
  }

  // Authenticated APIs and SSE must never be persisted in Cache Storage.
  // This includes /api/social/* and the typing stream beneath it.
  if (NETWORK_ONLY_PREFIXES.some(prefix => requestPath.startsWith(prefix))) {
    return;
  }

  // Google/Firebase authentication resources must remain under the browser's
  // default network handling. Intercepting them turns external script loads
  // into Service Worker fetches (and therefore connect-src requests), while
  // caching or app-shell fallback could persist or substitute sensitive OAuth
  // helper responses. The project Firebase domain is included for local/dev
  // authDomain fallback; production helper traffic uses /__/auth/* below.
  if (AUTH_INFRASTRUCTURE_ORIGINS.has(requestUrl.origin)) {
    return;
  }

  // Google Analytics must never be cached or served from an offline fallback.
  // The consent loader is local, but the tag and its measurement requests are
  // fetched only after the visitor accepts optional analytics.
  if (requestUrl.hostname === 'www.googletagmanager.com' ||
      requestUrl.hostname === 'www.google-analytics.com' ||
      requestUrl.hostname.endsWith('.google-analytics.com')) {
    return;
  }

  // Skip Firebase and external APIs
  if (event.request.url.includes('firebaseio.com') ||
      event.request.url.includes('googleapis.com') ||
      event.request.url.includes('gstatic.com')) {
    return;
  }

  // Skip the same-origin Firebase Auth proxy -- see AUTH_PROXY_PREFIX above.
  if (requestPath.startsWith(AUTH_PROXY_PREFIX)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Cache successful responses
        if (response.ok) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        // Return cached version if fetch fails
        return caches.match(event.request).then(response => {
          return response || new Response('Offline - page not available', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: new Headers({
              'Content-Type': 'text/plain'
            })
          });
        });
      })
  );
});

// Firebase sends data-only messages. Keeping display logic here avoids the
// SDK creating a second, generic notification and gives us one audited click
// path for both installed and browser-mode PWAs.
self.addEventListener('push', event => {
  const data = readPushData(event);
  const destination = safeNotificationUrl(data.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = windows.find(client => client.visibilityState === 'visible');
    if (visible) {
      windows.forEach(client => client.postMessage({ type: 'FUELPHYSIQUE_PUSH_FOREGROUND', data: { ...data, url: destination } }));
      return;
    }
    await self.registration.showNotification(String(data.title || 'FuelPhysique').slice(0, 100), {
      body: String(data.body || '').slice(0, 180),
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: String(data.eventId || data.type || 'fuelphysique').slice(0, 120),
      renotify: false,
      data: { url: destination, type: String(data.type || 'unknown').slice(0, 40) }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = safeNotificationUrl(event.notification.data?.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const sameOrigin = windows.find(client => {
      try { return new URL(client.url).origin === self.location.origin; } catch { return false; }
    });
    if (sameOrigin) {
      await sameOrigin.navigate(destination);
      return sameOrigin.focus();
    }
    return self.clients.openWindow(destination);
  })());
});
