<script setup lang="ts">
const config = useRuntimeConfig()
const email = computed(() => String(config.public.contactEmail || 'contact@meldrama.com'))

const sections = [
  { id: 'objet', title: 'Le service' },
  { id: 'compte', title: 'Ton compte' },
  { id: 'gratuit', title: 'Épisodes gratuits' },
  { id: 'premium', title: 'Abonnement Premium' },
  { id: 'paiement', title: 'Paiement et prix' },
  { id: 'remboursement', title: 'Remboursements' },
  { id: 'usage', title: 'Utilisation autorisée' },
  { id: 'contenus', title: 'Propriété des contenus' },
  { id: 'suspension', title: 'Suspension et fermeture' },
  { id: 'responsabilite', title: 'Responsabilité' },
  { id: 'donnees', title: 'Données personnelles' },
  { id: 'modifications', title: 'Modifications' },
  { id: 'contact', title: 'Contact' },
]

useSeoMeta({
  title: 'Conditions d’utilisation',
  description: 'Les règles d’utilisation de MelDrama : compte, épisodes gratuits, abonnement Premium, paiement et contenus.',
})
</script>

<template>
  <LegalPage title="Conditions d’utilisation" updated="19 décembre 2026" :sections="sections">
    <p class="note">
      En créant un compte ou en utilisant MelDrama (site <a href="https://meldrama.com">meldrama.com</a> et application mobile),
      tu acceptes ces conditions. Lis-les : elles sont courtes et écrites simplement.
    </p>

    <h2 id="objet">1. Le service</h2>
    <p>
      MelDrama propose des séries courtes à regarder en vertical, sur le site et dans l’application. Le catalogue évolue :
      des séries et des épisodes sont ajoutés, et certains peuvent être retirés.
    </p>

    <h2 id="compte">2. Ton compte</h2>
    <ul>
      <li>Tu crées ton compte avec ton email et un mot de passe, ou avec « Continuer avec Google ».</li>
      <li>Tu dois avoir au moins 13 ans et donner une adresse email qui t’appartient.</li>
      <li>Ton compte est personnel. Tu es responsable de ce qui s’y passe : garde ton mot de passe secret.</li>
      <li>Un compte peut être connecté sur 3 appareils au maximum ; au-delà, les plus anciens sont déconnectés.</li>
      <li>Après plusieurs tentatives de connexion échouées, le compte est bloqué temporairement pour te protéger.</li>
    </ul>

    <h2 id="gratuit">3. Épisodes gratuits</h2>
    <p>Les premiers épisodes de chaque série sont gratuits. Les épisodes suivants demandent un abonnement Premium.</p>

    <h2 id="premium">4. Abonnement Premium</h2>
    <ul>
      <li>Premium débloque tous les épisodes de toutes les séries pendant la durée de l’offre choisie (semaine, mois ou année).</li>
      <li><b>Sans engagement ni renouvellement automatique</b> : à la fin de la période, l’accès s’arrête. Tu rachètes une offre quand tu veux.</li>
      <li>Si tu prolonges avant la fin, la nouvelle période s’ajoute à la suite : tu ne perds aucun jour.</li>
      <li>L’accès est ouvert seulement après la confirmation du paiement par notre partenaire.</li>
    </ul>

    <h2 id="paiement">5. Paiement et prix</h2>
    <ul>
      <li>Les prix sont affichés en dollars américains (USD). Par carte bancaire, tu paies en dollars ; ta banque peut ajouter des frais de change.</li>
      <li>Par Mobile Money, le montant est débité dans la monnaie de ton pays (francs CFA, francs congolais…), au montant affiché avant de payer.</li>
      <li>Les paiements sont traités par nos partenaires Reeserva (Mobile Money) et MaishaPay (carte). MelDrama ne voit jamais ton numéro de carte ni ton code secret.</li>
      <li>Nous pouvons modifier les prix. Un changement ne s’applique jamais à une offre déjà payée.</li>
    </ul>

    <h2 id="remboursement">6. Remboursements</h2>
    <p>
      Un abonnement payé et activé donne un accès immédiat au contenu : il n’est en principe pas remboursable, sauf obligation légale contraire.
      Si tu as été débité sans recevoir ton accès, ou débité deux fois, écris-nous à <a :href="`mailto:${email}`">{{ email }}</a>
      avec la date et la référence du paiement : nous vérifions auprès du partenaire et corrigeons la situation
      (accès ouvert ou remboursement).
    </p>

    <h2 id="usage">7. Utilisation autorisée</h2>
    <p>MelDrama est réservé à un usage personnel et privé. Il est interdit de :</p>
    <ul>
      <li>partager, revendre ou louer ton compte ou ton abonnement ;</li>
      <li>télécharger, enregistrer, copier ou rediffuser les vidéos, en tout ou en partie ;</li>
      <li>contourner les protections (accès Premium, limites d’appareils, sécurité) ;</li>
      <li>utiliser des robots ou des outils automatiques pour créer des comptes ou collecter le contenu ;</li>
      <li>perturber le service ou tenter d’accéder aux données d’autres personnes.</li>
    </ul>

    <h2 id="contenus">8. Propriété des contenus</h2>
    <p>
      Les séries, vidéos, images, textes, logos et la marque MelDrama sont protégés et appartiennent à MelDrama ou à ses partenaires.
      Ton abonnement te donne seulement le droit de les regarder sur MelDrama, pour toi.
    </p>

    <h2 id="suspension">9. Suspension et fermeture</h2>
    <ul>
      <li>Tu peux demander la fermeture de ton compte à tout moment (voir la <NuxtLink to="/confidentialite#suppression">politique de confidentialité</NuxtLink>).</li>
      <li>Nous pouvons suspendre ou fermer un compte qui ne respecte pas ces conditions (partage abusif, fraude au paiement, piratage, robots), sans remboursement de l’abonnement en cours en cas de fraude.</li>
    </ul>

    <h2 id="responsabilite">10. Responsabilité</h2>
    <p>
      Nous faisons de notre mieux pour que MelDrama fonctionne en continu, mais le service peut être interrompu (maintenance,
      panne, réseau internet ou mobile). Une interruption longue de notre fait pendant ton abonnement peut donner lieu à une
      prolongation de ton accès. La qualité de lecture dépend aussi de ta connexion internet.
    </p>

    <h2 id="donnees">11. Données personnelles</h2>
    <p>
      La façon dont nous utilisons et protégeons tes données est décrite dans notre
      <NuxtLink to="/confidentialite">politique de confidentialité</NuxtLink>.
    </p>

    <h2 id="modifications">12. Modifications</h2>
    <p>
      Nous pouvons faire évoluer ces conditions. La date en haut de la page indique la dernière version. En cas de changement
      important, nous te prévenons par email ou dans l’application ; continuer à utiliser MelDrama vaut acceptation.
    </p>

    <h2 id="contact">13. Contact</h2>
    <p>Une question, un problème de paiement, un signalement : <a :href="`mailto:${email}`">{{ email }}</a>.</p>
  </LegalPage>
</template>
