<div align="center">

<img src="public/logo.png" alt="MelDrama" width="96" />

# MelDrama — Site web

**Des séries courtes et intenses, en plein écran vertical.**
Version web de MelDrama, reliée à l'API Django : mêmes séries, mêmes comptes et mêmes abonnements que l'application mobile.

![Nuxt](https://img.shields.io/badge/Nuxt-4-00DC82?logo=nuxt.js&logoColor=white)
![Vue](https://img.shields.io/badge/Vue-3.5-42b883?logo=vue.js&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3-88CE02?logo=greensock&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vercel](https://img.shields.io/badge/Déploiement-Vercel-000000?logo=vercel&logoColor=white)

[meldrama.com](https://meldrama.com)

</div>

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Stack technique](#stack-technique)
- [Architecture](#architecture)
- [Structure du projet](#structure-du-projet)
- [Démarrer en local](#démarrer-en-local)
- [Variables d'environnement](#variables-denvironnement)
- [Scripts](#scripts)
- [Sécurité](#sécurité)
- [Déploiement sur Vercel](#déploiement-sur-vercel)
- [Domaine meldrama.com (DNS Hostinger)](#domaine-meldramacom-dns-hostinger)
- [Référencement (SEO)](#référencement-seo)
- [Configuration de l'API Django en production](#configuration-de-lapi-django-en-production)
- [Checklist de mise en ligne](#checklist-de-mise-en-ligne)

---

## Fonctionnalités

| Page | Adresse | Contenu |
|---|---|---|
| Accueil | `/` | Bannière, catégories, « Continuer », « Recommandé pour toi », rangées de séries |
| Explorer | `/explorer` | Recherche, filtres, défilement infini |
| Catégorie | `/categorie/<slug>` | Séries d'une catégorie |
| Série | `/serie/<slug>` | Fiche, épisodes, cadenas, partage, recommandations (lien partagé par l'app) |
| Lecteur | `/regarder/<slug>/<numéro>` | Lecteur vertical plein écran |
| Ma liste | `/ma-liste` | Historique et favoris |
| Premium | `/premium` | Offres et paiement (pays → Mobile Money ou carte → page sécurisée) |
| Retour de paiement | `/paiement/retour` | Vérification du paiement auprès du serveur |
| Application mobile | `/application` | Présentation de l'app, liens App Store et Google Play |
| Compte | `/profil`, `/connexion`, `/inscription`, `/mot-de-passe-oublie` | Gestion du compte |

**Lecteur** : lecture/pause, ±10 s (boutons, double appui, flèches ← →), barre de progression, son,
plein écran avec rotation, épisode suivant automatique avec transition (l'épisode actuel monte, le suivant
arrive par le bas), glisser haut/bas sur mobile ou ↑ ↓ au clavier, trophée de fin de série.

**Vues** : comptage fiable côté serveur (robots exclus, temps de visionnage minimum, une vue par
personne et par épisode toutes les 24 h).

Thème sombre et clair, interface responsive (mobile, tablette, ordinateur), référencement (balises Open Graph).

## Stack technique

| Domaine | Outils |
|---|---|
| Framework | [Nuxt 4](https://nuxt.com) (rendu serveur), Vue 3.5, TypeScript |
| Animations | GSAP 3 + ScrollTrigger |
| Vidéo | Lecture HLS avec hls.js (lecture native sur Safari) |
| Sécurité | [nuxt-security](https://nuxt-security.vercel.app) : CSP avec nonce, HSTS, limites de fréquence |
| Police | Inter Variable (hébergée localement, aucune requête vers Google) |
| Back-end | API Django REST (projet séparé) |

## Architecture

```mermaid
flowchart LR
    B[Navigateur] -- "même origine<br/>cookies httpOnly" --> N[Serveur Nuxt<br/>Vercel]
    N -- "JWT + IP réelle<br/>(secret partagé)" --> D[API Django<br/>api.meldrama.com]
    D --> G[GeniusPay]
    B -- "vidéos HLS / images" --> D
```

Le navigateur ne parle **qu'au serveur Nuxt** (`/api/...`). Celui-ci joue le rôle de passerelle (BFF) :

- il garde les jetons JWT de Django dans des cookies `httpOnly`, illisibles par JavaScript ;
- il renouvelle la session côté serveur ;
- il ne laisse passer qu'une **liste blanche** de routes de l'API ;
- il transmet l'IP réelle du visiteur à Django, signée par un secret partagé, pour que les limites anti-abus s'appliquent par visiteur.

Les pages publiques sont rendues côté serveur (rapides et bien référencées). Les données personnelles
(cadenas, recommandations, liste) sont chargées dans le navigateur.

## Structure du projet

```
meldrama-web/
├── app/
│   ├── assets/css/       # Styles globaux, thèmes sombre et clair
│   ├── components/       # En-tête, pied de page, cartes, rangées, paiement, boutons des stores…
│   ├── composables/      # useApi, useAuth, useLibrary, usePendingPayment, useTheme, useToast…
│   ├── pages/            # Une page = une adresse (voir Fonctionnalités)
│   ├── plugins/          # GSAP, restauration de la session
│   └── utils/            # Formatage (prix, vues, durées), types partagés
├── server/
│   ├── api/auth/         # Connexion, inscription, déconnexion, session, mot de passe
│   ├── api/[...path].ts  # Passerelle vers Django (liste blanche)
│   └── utils/            # Session et cookies, anti-CSRF, appel à Django
├── public/               # Logo, badges des stores, robots.txt
├── deploy/               # Alternative à Vercel : Nginx + systemd sur un VPS
├── nuxt.config.ts        # Configuration, en-têtes de sécurité, limites de fréquence
└── .env.example          # Modèle des variables d'environnement (sans aucun secret)
```

## Démarrer en local

**Prérequis** : Node.js **20.19 ou plus récent** (`node -v`) et l'API Django lancée sur `http://localhost:8000`.

```powershell
# 1. Dépendances
npm install

# 2. Variables d'environnement (Windows / PowerShell)
copy .env.example .env
#    macOS / Linux : cp .env.example .env

# 3. Lancer le site
npm run dev
```

Ouvre <http://localhost:3000>.

## Variables d'environnement

Le fichier `.env` n'est **jamais** envoyé sur GitHub (voir `.gitignore`). En production, ces valeurs
sont saisies dans le tableau de bord de Vercel.

| Variable | Obligatoire | Description |
|---|---|---|
| `NUXT_API_BASE` | Oui | Adresse publique de l'API Django, ex. `https://api.meldrama.com`. **Lue aussi à la compilation** (politique CSP) : recompiler si elle change. |
| `NUXT_PUBLIC_SITE_URL` | Oui | Adresse du site, ex. `https://meldrama.com` (liens de partage, anti-CSRF). |
| `NUXT_PROXY_SECRET` | Oui en production | 🔒 **Secret.** Identique à `WEB_PROXY_SECRET` côté Django. Générer avec `python -c "import secrets;print(secrets.token_urlsafe(48))"`. |
| `NUXT_TRUST_PROXY` | En production | `true` derrière Vercel ou Nginx, pour lire l'IP réelle du visiteur. |
| `NUXT_SECURITY_IP_HEADER` | En production | `x-real-ip` (écrit par Vercel ou Nginx). |
| `NUXT_COOKIE_SECURE` | Non | Cookies `Secure`. Automatiquement `true` si `NUXT_API_BASE` est en https. |
| `NUXT_VIDEO_ORIGINS` | Non | Domaines des vidéos (CDN), séparés par des espaces. Lue à la compilation. Par défaut : tout https. |
| `NUXT_PUBLIC_APP_STORE_URL` | Non | Lien App Store (`https://apps.apple.com/...`). Vide = « Bientôt disponible ». |
| `NUXT_PUBLIC_PLAY_STORE_URL` | Non | Lien Google Play (`https://play.google.com/...`). Vide = « Bientôt disponible ». |
| `NUXT_PUBLIC_CONTACT_EMAIL` | Non | Adresse de contact du pied de page. |
| `NUXT_PUBLIC_FACEBOOK_URL`, `NUXT_PUBLIC_TIKTOK_URL` | Non | Réseaux sociaux du pied de page. |

> Les variables `NUXT_PUBLIC_*` sont visibles dans le navigateur : n'y mets jamais de secret.
> Seul `NUXT_PROXY_SECRET` est secret, et il reste côté serveur.

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement avec rechargement à chaud |
| `npm run build` | Compilation de production |
| `npm run preview` | Aperçu local de la compilation |
| `npm run start` | Démarrage de la compilation (hébergement sur VPS) |
| `npm run typecheck` | Vérification des types TypeScript |

## Sécurité

- **Jetons jamais exposés** : JWT Django stockés dans des cookies `httpOnly`, `Secure`, `SameSite=Lax`.
- **Renouvellement de session** côté serveur, avec rotation et liste noire côté Django.
- **Anti-CSRF** : toute requête qui modifie des données exige la même origine que le site et un contenu JSON.
- **Passerelle en liste blanche** : le webhook de paiement, l'admin et le renouvellement de jeton sont inaccessibles depuis le site.
- **En-têtes** : CSP stricte avec nonce, HSTS, `frame-ancestors 'none'`, `nosniff`, Permissions-Policy, Referrer-Policy.
- **Limites de fréquence** par IP : 20 requêtes/min sur la connexion et l'inscription, 240/min sur l'API, en plus des limites de Django.
- **Paiement** : aucune donnée de carte sur le site ; montant fixé par le serveur ; redirection vers la page sécurisée GeniusPay ; vérification au retour auprès du serveur.
- **Vidéo** : pas de bouton de téléchargement, de menu clic droit ni d'image dans l'image. Sur le web, la protection complète viendra des liens signés du CDN.
- **Aucun secret dans le dépôt** : tous les secrets passent par les variables d'environnement.

## Déploiement sur Vercel

> L'API Django doit déjà être en ligne en **https** (ex. `https://api.meldrama.com`) : Vercel héberge
> uniquement le site Nuxt.

1. **Envoyer le code sur GitHub** (dépôt privé conseillé). Vérifier d'abord que `.env` est bien ignoré :
   ```powershell
   git init
   git check-ignore -v .env     # doit afficher la règle .gitignore qui l'exclut
   git add .
   git status                   # .env ne doit PAS apparaître dans la liste
   git commit -m "MelDrama web"
   git branch -M main
   git remote add origin https://github.com/<compte>/meldrama-web.git
   git push -u origin main
   ```
2. **Importer le projet** sur [vercel.com/new](https://vercel.com/new) → choisir le dépôt.
   Vercel détecte Nuxt automatiquement : laisser la commande de compilation et le dossier de sortie par défaut.
3. **Variables d'environnement** (Settings → Environment Variables), pour **Production** :
   ```
   NUXT_API_BASE=https://api.meldrama.com
   NUXT_PUBLIC_SITE_URL=https://meldrama.com
   NUXT_PROXY_SECRET=<même valeur que WEB_PROXY_SECRET côté Django>
   NUXT_TRUST_PROXY=true
   NUXT_SECURITY_IP_HEADER=x-real-ip
   ```
   Puis les variables facultatives (stores, contact…).
4. **Node.js** : Settings → General → Node.js Version : 22.x ou plus récent.
5. **Région des fonctions** (Settings → Functions → Function Region) : choisir la région la plus
   proche du serveur Django (ex. Paris `cdg1` ou Francfort `fra1` si l'API est en Europe).
   Chaque page interroge l'API : plus le serveur Nuxt est proche de Django, plus le site est rapide.
6. **Déployer**. Après chaque modification d'une variable lue à la compilation (`NUXT_API_BASE`,
   `NUXT_VIDEO_ORIGINS`), relancer un déploiement (Deployments → Redeploy).

Chaque `git push` sur `main` redéploie le site automatiquement. Les autres branches créent un aperçu sur une adresse `*.vercel.app`.

## Domaine meldrama.com (DNS Hostinger)

1. Dans Vercel : **Settings → Domains** → ajouter `meldrama.com` et `www.meldrama.com`.
   Choisir l'une des deux comme adresse principale ; l'autre redirige vers elle.
2. Dans Hostinger : **Domaines → meldrama.com → DNS / Serveurs de noms**.
   - Supprimer les anciens enregistrements **A** et **AAAA** de `@` et l'ancien **CNAME** `www`, s'ils pointent ailleurs.
   - Ajouter **exactement les valeurs affichées par Vercel** sur la carte du domaine. En général :

   | Type | Nom | Valeur |
   |---|---|---|
   | A | `@` | `76.76.21.21` |
   | CNAME | `www` | la cible indiquée par Vercel (ex. `xxxxxxxx.vercel-dns-017.com`) |

3. Garder les enregistrements **MX** et **TXT** de la messagerie : ils ne gênent pas Vercel.
4. Le sous-domaine de l'API (`api.meldrama.com`) garde son propre enregistrement **A** vers le serveur Django.
5. Attendre la propagation (quelques minutes à quelques heures). Vercel crée le certificat HTTPS tout seul.

## Référencement (SEO)

Déjà en place dans le site :

- Titres, descriptions et images de partage (Open Graph, X/Twitter) sur chaque page ; image par défaut `public/og-image.jpg`.
- Adresse canonique sur chaque page (pas de doublons avec les paramètres d'URL).
- Données structurées schema.org : `Organization` + `WebSite` avec barre de recherche (accueil), `TVSeries` +
  fil d'Ariane (séries), `CollectionPage` (catégories), `MobileApplication` + `FAQPage` (application).
- Plan du site généré automatiquement depuis l'API : `/sitemap.xml` (pages, catégories, séries et leurs affiches).
- `robots.txt` : pages privées exclues (profil, liste, lecteur, paiement, connexion).
- Les adresses de test Vercel (`*.vercel.app`) sont marquées `noindex` pour ne pas concurrencer `meldrama.com`.
- Manifeste web, favicons et icône Apple.

Après la mise en ligne :

1. Ouvrir [Google Search Console](https://search.google.com/search-console), ajouter le domaine `meldrama.com`
   (vérification par un enregistrement **TXT** chez Hostinger).
2. Menu **Sitemaps** → envoyer `https://meldrama.com/sitemap.xml`.
3. Tester une fiche série avec le [test des résultats enrichis](https://search.google.com/test/rich-results).
4. Faire de même sur [Bing Webmaster Tools](https://www.bing.com/webmasters) (import possible depuis Search Console).

> Si le domaine principal n'est pas `meldrama.com`, mettre à jour la ligne `Sitemap:` de `public/robots.txt`.

## Configuration de l'API Django en production

Dans le `.env` du serveur Django :

```
ALLOWED_HOSTS=api.meldrama.com
CORS_ALLOWED_ORIGINS=https://meldrama.com,https://www.meldrama.com
CSRF_TRUSTED_ORIGINS=https://api.meldrama.com
WEB_PROXY_SECRET=<même valeur que NUXT_PROXY_SECRET>
PAYMENT_SUCCESS_URL=https://meldrama.com/paiement/retour
PAYMENT_ERROR_URL=https://meldrama.com/paiement/retour
```

Les vidéos et les images sont chargées directement depuis l'API (ou le CDN) par le navigateur :
leur domaine doit autoriser `https://meldrama.com` (CORS).

## Checklist de mise en ligne

- [ ] `git status` ne montre ni `.env`, ni `.vercel`, ni clé `*.pem` / `*.key`
- [ ] API Django en ligne en https, migrations appliquées (`python manage.py migrate`)
- [ ] `NUXT_PROXY_SECRET` (Vercel) = `WEB_PROXY_SECRET` (Django), généré aléatoirement et jamais partagé
- [ ] Variables de production saisies dans Vercel, puis déploiement relancé
- [ ] DNS Hostinger : A `@` et CNAME `www` selon Vercel ; domaine « Valid Configuration » dans Vercel
- [ ] Connexion, lecture d'un épisode, paiement de test et retour de paiement vérifiés sur `https://meldrama.com`
- [ ] Webhook GeniusPay configuré vers l'API Django

---

<div align="center">
<sub>© MelDrama. Tous droits réservés. Code propriétaire : toute reproduction ou diffusion sans autorisation est interdite.</sub>
</div>
