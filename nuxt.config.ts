// MelDrama — site web (Nuxt 4 + GSAP), relié à l'API Django.
import { obfuscatePlugin } from './build/obfuscate'
//
// Sécurité : le navigateur ne parle qu'au serveur Nuxt (même origine). Les jetons JWT restent
// dans des cookies httpOnly côté serveur : un script malveillant ne peut pas les lire.
// Les en-têtes de sécurité (CSP avec nonce, HSTS, anti-iframe…) viennent de nuxt-security.

const apiBase = (process.env.NUXT_API_BASE || 'http://localhost:8000').replace(/\/+$/, '')
const apiOrigin = new URL(apiBase).origin
// Adresse publique du site (liens canoniques, sitemap, partage, anti-CSRF) : NUXT_PUBLIC_SITE_URL,
// lue AU MOMENT DE LA COMPILATION (elle fixe aussi la CSP, HSTS et le CORS). Sinon : le local.
const siteUrl = (process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '')
// Le site est-il servi en HTTPS ? Décide des cookies « Secure », de HSTS et de la mise à niveau des
// requêtes en https. On se fie au site, pas à l'API : en local (http://localhost) avec l'API en ligne
// (https), le site doit rester en http pour fonctionner.
const isHttpsSite = siteUrl.startsWith('https://')
// Vidéos et miniatures (Bunny Stream) : seules ces adresses sont autorisées par la politique de sécurité,
// pour la lecture (CDN de la bibliothèque) et l'envoi des vidéos depuis /admin (video.bunnycdn.com).
// NUXT_VIDEO_ORIGINS (séparées par des espaces) remplace cette liste ; jamais « https: » tout court.
const DEFAULT_VIDEO_ORIGINS = 'https://*.b-cdn.net https://video.bunnycdn.com'
const videoOrigins = (process.env.NUXT_VIDEO_ORIGINS || DEFAULT_VIDEO_ORIGINS)
  .split(/\s+/)
  .filter((origin) => /^https:\/\/[\w.*-]+(:\d+)?$/.test(origin))
// Connexion avec Google : script, styles, fenêtre et appels de Google Identity Services.
const GOOGLE_GSI = 'https://accounts.google.com/gsi/'

export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  devtools: { enabled: false },
  modules: ['nuxt-security'],
  // Écran de chargement (logo MelDrama) des pages rendues dans le navigateur, comme le tableau de bord.
  spaLoadingTemplate: true,
  css: ['@fontsource-variable/inter', '~/assets/css/main.css'],

  runtimeConfig: {
    // Côté serveur uniquement (jamais envoyé au navigateur).
    apiBase,
    // Secret partagé avec Django (WEB_PROXY_SECRET) pour transmettre l'IP réelle des visiteurs.
    proxySecret: '',
    // true derrière Nginx (qui écrit X-Real-IP) ; false si Nuxt est exposé directement.
    trustProxy: false,
    // Cookies « Secure » (https). Laisser true en production.
    cookieSecure: isHttpsSite,
    public: {
      siteUrl,
      siteName: 'MelDrama',
      freeEpisodesHint: 2,
      // Pied de page (modifiables sans recompiler : NUXT_PUBLIC_CONTACT_EMAIL, NUXT_PUBLIC_FACEBOOK_URL…)
      contactEmail: 'contact@meldrama.com',
      facebookUrl: '',
      tiktokUrl: '',
      instagramUrl: '',
      // Liens des stores (NUXT_PUBLIC_APP_STORE_URL, NUXT_PUBLIC_PLAY_STORE_URL).
      // Vides = bouton « Bientôt disponible ».
      appStoreUrl: '',
      playStoreUrl: '',
      // « Continuer avec Google » : identifiant client OAuth Web (public). Vide = bouton masqué.
      // NUXT_PUBLIC_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
      googleClientId: '',
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      titleTemplate: '%s · MelDrama',
      meta: [
        { name: 'description', content: 'MelDrama : des séries courtes et addictives à regarder en vertical. Les 2 premiers épisodes sont gratuits.' },
        { name: 'theme-color', content: '#F6F6F9' },
        { name: 'color-scheme', content: 'light dark' },
        { property: 'og:site_name', content: 'MelDrama' },
        { property: 'og:locale', content: 'fr_FR' },
        { name: 'application-name', content: 'MelDrama' },
        { name: 'apple-mobile-web-app-title', content: 'MelDrama' },
        { name: 'format-detection', content: 'telephone=no' },
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
        // Affiches et vidéos servies par l'API : connexion ouverte à l'avance (affichage plus rapide).
        { rel: 'preconnect', href: apiOrigin },
        { rel: 'dns-prefetch', href: apiOrigin },
      ],
    },
    pageTransition: { name: 'page', mode: 'out-in' },
  },

  routeRules: {
    // Fichiers construits : cache long (noms versionnés).
    '/_nuxt/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    // Images du dossier public : gardées 7 jours par le navigateur (affichage instantané ensuite).
    '/badges/**': { headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=86400' } },
    '/logo-128.webp': { headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=86400' } },
    '/og-image.jpg': { headers: { 'cache-control': 'public, max-age=604800' } },
    '/favicon.ico': { headers: { 'cache-control': 'public, max-age=604800' } },
    // Service worker des notifications : toujours revérifié (une mise à jour s'applique tout de suite).
    '/sw.js': { headers: { 'cache-control': 'no-cache', 'service-worker-allowed': '/' } },
    // Tableau de bord de l'équipe : rendu uniquement dans le navigateur (aucune donnée privée côté
    // serveur), jamais en cache, jamais indexé.
    '/admin': { ssr: false, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
    '/admin/**': { ssr: false, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
    '/api/admin/**': { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
    // Pages personnelles : jamais en cache partagé.
    '/profil': { headers: { 'cache-control': 'no-store' } },
    '/ma-liste': { headers: { 'cache-control': 'no-store' } },
    '/premium': { headers: { 'cache-control': 'no-store' } },
    '/paiement/**': { headers: { 'cache-control': 'no-store' } },
    '/regarder/**': { headers: { 'cache-control': 'no-store' } },
    '/api/**': {
      headers: { 'cache-control': 'no-store' },
      // Limite générale de l'API du site, par adresse IP.
      security: { rateLimiter: { tokensPerInterval: 240, interval: 60_000 } },
    },
    // Pages avec « Continuer avec Google » : la fenêtre Google doit pouvoir répondre à la page.
    '/connexion': { security: { headers: { crossOriginOpenerPolicy: 'same-origin-allow-popups' } } },
    '/inscription': { security: { headers: { crossOriginOpenerPolicy: 'same-origin-allow-popups' } } },
    // Connexion, inscription, mot de passe : limite stricte contre la force brute.
    '/api/auth/**': {
      security: { rateLimiter: { tokensPerInterval: 20, interval: 60_000 } },
    },
    // Création / modification d'une série avec ses affiches (images réduites dans le navigateur avant l'envoi).
    '/api/admin/series-save': {
      security: {
        rateLimiter: { tokensPerInterval: 30, interval: 60_000 },
        requestSizeLimiter: { maxRequestSizeInBytes: 4_000_000, maxUploadFileRequestInBytes: 4_000_000, throwError: true },
      },
    },
    // Vérification de la session (à chaque ouverture de page) : limite générale, pas la limite stricte.
    '/api/auth/session': {
      security: { rateLimiter: { tokensPerInterval: 240, interval: 60_000 } },
    },
  },

  security: {
    strict: false,
    nonce: true,
    sri: true,
    hidePoweredBy: true,
    // Aucun secret n'est journalisé côté navigateur ; option incompatible avec Vite 8.
    removeLoggers: false,
    headers: {
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: 'same-origin',
      crossOriginResourcePolicy: 'same-origin',
      referrerPolicy: 'strict-origin-when-cross-origin',
      xFrameOptions: 'DENY',
      strictTransportSecurity: isHttpsSite ? { maxAge: 31536000, includeSubdomains: true } : false,
      permissionsPolicy: {
        camera: [],
        microphone: [],
        geolocation: [],
        'display-capture': [],
        payment: [],
        fullscreen: ['self'],
        autoplay: ['self'],
        'picture-in-picture': [],
        'screen-wake-lock': ['self'],
      },
      contentSecurityPolicy: {
        'default-src': ["'self'"],
        'base-uri': ["'none'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
        'script-src': ["'self'", "'strict-dynamic'", "'nonce-{{nonce}}'", 'https://accounts.google.com/gsi/client'],
        'script-src-attr': ["'none'"],
        // Google Identity Services (bouton « Continuer avec Google ») : script chargé par l'application
        // (autorisé par 'strict-dynamic'), feuille de style, fenêtre intégrée et appels de Google.
        'style-src': ["'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style'],
        'frame-src': [GOOGLE_GSI],
        'font-src': ["'self'", 'data:'],
        // Images : le site, l'API (affiches, bannières, logos) et le CDN vidéo (miniatures des épisodes).
        'img-src': ["'self'", 'data:', 'blob:', apiOrigin, ...videoOrigins],
        'media-src': ["'self'", 'blob:', apiOrigin, ...videoOrigins],
        'connect-src': ["'self'", apiOrigin, GOOGLE_GSI, ...videoOrigins],
        'worker-src': ["'self'", 'blob:'],
        'manifest-src': ["'self'"],
        'upgrade-insecure-requests': isHttpsSite,
      },
    },
    rateLimiter: {
      tokensPerInterval: 600,
      interval: 60_000,
      headers: false,
      // Derrière Nginx : IP du visiteur (Nginx écrase la valeur envoyée par le client).
      ipHeader: process.env.NUXT_SECURITY_IP_HEADER || undefined,
      throwError: true,
    },
    requestSizeLimiter: { maxRequestSizeInBytes: 64_000, maxUploadFileRequestInBytes: 64_000, throwError: true },
    // Les entrées sont validées par Django et toutes les sorties sont échappées par Vue (+ CSP).
    xssValidator: false,
    corsHandler: { origin: siteUrl, methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
    // DELETE : uniquement sur les routes admin listées dans server/api/[...path].ts (épisodes, rôles, équipe).
    allowedMethodsRestricter: { methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], throwError: true },
  },

  nitro: {
    compressPublicAssets: true,
  },

  vite: {
    build: { sourcemap: false },
  },

  // Code du navigateur obfusqué en production (NUXT_OBFUSCATE=false pour désactiver).
  hooks: {
    'vite:extendConfig'(config, { isClient }) {
      if (!isClient || process.env.NODE_ENV === 'development' || process.env.NUXT_OBFUSCATE === 'false') return
      if (config.plugins) config.plugins.push(obfuscatePlugin())
    },
  },

  typescript: { strict: true },
})
