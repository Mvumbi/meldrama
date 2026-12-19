<script setup lang="ts">
const config = useRuntimeConfig()
const email = computed(() => String(config.public.contactEmail || 'contact@meldrama.com'))

const sections = [
  { id: 'qui', title: 'Qui sommes-nous ?' },
  { id: 'donnees', title: 'Les données que nous utilisons' },
  { id: 'google', title: 'Connexion avec Google' },
  { id: 'pourquoi', title: 'Pourquoi nous les utilisons' },
  { id: 'paiements', title: 'Paiements' },
  { id: 'partage', title: 'Avec qui elles sont partagées' },
  { id: 'cookies', title: 'Cookies' },
  { id: 'duree', title: 'Durée de conservation' },
  { id: 'securite', title: 'Sécurité' },
  { id: 'droits', title: 'Tes droits' },
  { id: 'suppression', title: 'Supprimer ton compte' },
  { id: 'mineurs', title: 'Mineurs' },
  { id: 'changements', title: 'Modifications' },
  { id: 'contact', title: 'Contact' },
]

useSeoMeta({
  title: 'Politique de confidentialité',
  description: 'Comment MelDrama collecte, utilise et protège tes données personnelles, y compris lors de la connexion avec Google.',
})
</script>

<template>
  <LegalPage title="Politique de confidentialité" updated="19 décembre 2026" :sections="sections">
    <p class="note">
      En résumé : nous utilisons seulement les données nécessaires pour te connecter, te faire regarder tes séries
      et gérer ton abonnement. Nous ne vendons jamais tes données et nous ne voyons jamais ton numéro de carte
      ni ton code secret Mobile Money.
    </p>

    <h2 id="qui">1. Qui sommes-nous ?</h2>
    <p>
      MelDrama (<a href="https://meldrama.com">meldrama.com</a> et l’application mobile MelDrama) est un service de séries
      courtes à regarder en vertical. MelDrama est responsable des données décrites ici. Pour toute question :
      <a :href="`mailto:${email}`">{{ email }}</a>.
    </p>

    <h2 id="donnees">2. Les données que nous utilisons</h2>
    <h3>Données que tu nous donnes</h3>
    <ul>
      <li><b>Compte</b> : adresse email, nom (facultatif) et mot de passe. Le mot de passe est stocké uniquement sous forme chiffrée (empreinte) : personne, même chez MelDrama, ne peut le lire.</li>
      <li><b>Téléphone</b> (facultatif) : le numéro Mobile Money que tu saisis pour payer.</li>
      <li><b>Messages</b> que tu nous envoies au support.</li>
    </ul>
    <h3>Données créées quand tu utilises MelDrama</h3>
    <ul>
      <li><b>Visionnage</b> : séries et épisodes regardés, où tu t’es arrêté, ta liste.</li>
      <li><b>Abonnement et achats</b> : offre choisie, montant, date, moyen de paiement (carte ou Mobile Money, opérateur), statut.</li>
      <li><b>Sécurité</b> : dates de connexion, tentatives de connexion échouées, appareils connectés (3 au maximum).</li>
      <li><b>Mesure d’audience</b> : pages vues, type d’appareil, système, navigateur, et pays/ville déduits de l’adresse IP. L’adresse IP sert à ce calcul et à la protection contre les attaques ; elle n’est pas utilisée pour te suivre sur d’autres sites.</li>
    </ul>

    <h2 id="google">3. Connexion avec Google</h2>
    <p>Si tu choisis « Continuer avec Google », Google nous transmet uniquement :</p>
    <ul>
      <li>ton <b>adresse email</b> (et le fait que Google l’a confirmée) ;</li>
      <li>ton <b>nom</b> tel qu’il apparaît sur ton compte Google ;</li>
      <li>un <b>identifiant Google</b> unique, qui nous permet de te reconnaître aux connexions suivantes.</li>
    </ul>
    <p>
      Nous n’avons <b>aucun accès</b> à ton mot de passe Google, à tes contacts, à tes emails, à ton Drive ni à aucune autre
      donnée de ton compte Google. Ces informations servent seulement à créer ton compte MelDrama ou à t’y connecter.
      Elles ne sont ni vendues, ni utilisées pour de la publicité, ni partagées avec d’autres entreprises.
      L’utilisation des informations reçues des API Google respecte le
      <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Règlement sur les données utilisateur des services d’API Google</a>,
      y compris les exigences d’utilisation limitée.
    </p>
    <p>
      Tu peux retirer l’accès de MelDrama à tout moment depuis ton compte Google
      (<a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">myaccount.google.com/connections</a>).
      Ton compte MelDrama reste alors utilisable avec un mot de passe (« Mot de passe oublié » pour en définir un).
    </p>

    <h2 id="pourquoi">4. Pourquoi nous les utilisons</h2>
    <ul>
      <li><b>Fournir le service</b> : créer ton compte, te connecter, lire les épisodes, reprendre là où tu t’es arrêté.</li>
      <li><b>Gérer ton abonnement</b> : encaisser le paiement via nos partenaires, ouvrir et prolonger ton accès Premium.</li>
      <li><b>Protéger les comptes</b> : bloquer la force brute, les robots, le partage abusif d’un abonnement.</li>
      <li><b>T’écrire</b> : codes de confirmation, réinitialisation du mot de passe, alertes de sécurité, informations sur ton abonnement.</li>
      <li><b>Améliorer MelDrama</b> : statistiques globales (séries les plus vues, pays, appareils).</li>
    </ul>

    <h2 id="paiements">5. Paiements</h2>
    <p>
      Les paiements sont traités par nos partenaires : <b>Reeserva</b> pour le Mobile Money et <b>MaishaPay</b> (page sécurisée CyberSource)
      pour la carte bancaire. Tu saisis ta carte sur leur page sécurisée : MelDrama ne voit et ne conserve jamais ton numéro de carte,
      sa date ni son code. Pour le Mobile Money, tu valides le paiement sur ton téléphone avec ton code secret, que nous ne voyons jamais.
      Nous recevons seulement le résultat du paiement (réussi ou non), son montant et une référence.
    </p>

    <h2 id="partage">6. Avec qui elles sont partagées</h2>
    <p>Nous ne vendons ni ne louons tes données. Elles sont confiées uniquement aux prestataires nécessaires au service :</p>
    <ul>
      <li>hébergement de l’API et de la base de données (serveur privé virtuel) et du site web (Vercel) ;</li>
      <li>diffusion des vidéos (réseau de diffusion de contenu Bunny) ;</li>
      <li>paiement (Reeserva, MaishaPay) ;</li>
      <li>envoi des emails (codes et notifications) ;</li>
      <li>Google, si tu utilises la connexion avec Google.</li>
    </ul>
    <p>Nous pouvons aussi communiquer des données si la loi l’exige (demande d’une autorité compétente).</p>

    <h2 id="cookies">7. Cookies</h2>
    <ul>
      <li><b>Session</b> (nécessaires) : cookies protégés qui te gardent connecté. Ils ne sont pas lisibles par les scripts de la page.</li>
      <li><b>Préférences</b> : thème clair ou sombre (cookie) et dernier pays de paiement choisi (mémorisé dans ton navigateur).</li>
      <li><b>Google</b> : le bouton « Continuer avec Google » est fourni par Google, qui peut utiliser ses propres cookies selon sa politique.</li>
    </ul>
    <p>Nous n’utilisons pas de cookies publicitaires.</p>

    <h2 id="duree">8. Durée de conservation</h2>
    <ul>
      <li>Compte et historique : tant que ton compte existe.</li>
      <li>Inscription jamais confirmée : supprimée automatiquement après 24 heures.</li>
      <li>Transactions : conservées le temps exigé par les obligations comptables et pour traiter d’éventuelles réclamations.</li>
      <li>Statistiques de visite : conservées sous forme agrégée.</li>
    </ul>

    <h2 id="securite">9. Sécurité</h2>
    <p>
      Connexions chiffrées (HTTPS), mots de passe chiffrés, blocage après plusieurs tentatives échouées, limite d’appareils connectés,
      accès au tableau de bord réservé à l’équipe avec des permissions par rôle. Aucun système n’est infaillible : si tu remarques
      une activité suspecte, écris-nous immédiatement.
    </p>

    <h2 id="droits">10. Tes droits</h2>
    <p>
      Tu peux à tout moment demander à <b>consulter</b>, <b>corriger</b>, <b>exporter</b> ou <b>supprimer</b> tes données, ou t’opposer
      à certains usages. Ton nom et ton téléphone se modifient directement dans ton profil. Pour le reste, écris-nous à
      <a :href="`mailto:${email}`">{{ email }}</a> depuis l’adresse de ton compte : nous répondons dans un délai d’un mois au plus.
    </p>

    <h2 id="suppression">11. Supprimer ton compte</h2>
    <p>
      Envoie un email à <a :href="`mailto:${email}?subject=Suppression%20de%20mon%20compte%20MelDrama`">{{ email }}</a> avec l’objet
      « Suppression de mon compte », depuis l’adresse de ton compte. Nous supprimons ton compte, ton historique et ta liste,
      et nous déconnectons tous tes appareils. Seules les informations de transaction que la loi nous oblige à garder sont conservées,
      sans être utilisées à d’autres fins. Un abonnement en cours n’est pas remboursé lors d’une suppression demandée par toi.
    </p>

    <h2 id="mineurs">12. Mineurs</h2>
    <p>
      MelDrama s’adresse aux personnes de 13 ans et plus. Certaines séries traitent de thèmes adultes (relations, conflits familiaux).
      Si tu es parent et penses que ton enfant de moins de 13 ans a créé un compte, contacte-nous : nous le supprimerons.
    </p>

    <h2 id="changements">13. Modifications</h2>
    <p>
      Nous pouvons mettre à jour cette politique. La date en haut de la page indique la dernière version.
      En cas de changement important, nous te prévenons par email ou dans l’application.
    </p>

    <h2 id="contact">14. Contact</h2>
    <p>
      Pour toute question sur tes données : <a :href="`mailto:${email}`">{{ email }}</a>.
      Voir aussi nos <NuxtLink to="/conditions">conditions d’utilisation</NuxtLink>.
    </p>
  </LegalPage>
</template>
