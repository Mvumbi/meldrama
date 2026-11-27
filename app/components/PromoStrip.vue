<script setup lang="ts">
// Bandeau d'offre (masqué pour les abonnés).
const { isSubscribed } = useAuth()
const mounted = useMounted()
</script>

<template>
  <NuxtLink v-if="!(mounted && isSubscribed)" v-reveal to="/premium" class="promo">
    <span class="gift"><AppIcon name="crown" :size="24" /></span>
    <span class="text">
      <b>Débloque toutes les séries</b>
      <span>Les 2 premiers épisodes sont gratuits · Abonnement à la semaine ou au mois, sans engagement</span>
    </span>
    <span class="btn btn-primary btn-sm go">S’abonner</span>
  </NuxtLink>
</template>

<style scoped>
.promo {
  position: relative; display: flex; align-items: center; gap: 18px; padding: 20px 24px; border-radius: 16px; overflow: hidden;
  background:
    radial-gradient(circle at 0% 50%, rgba(245, 180, 0, .25), transparent 45%),
    linear-gradient(110deg, rgba(224, 38, 43, .22), rgba(255, 138, 0, .12) 60%, rgba(245, 180, 0, .1));
  border: 1px solid rgba(224, 38, 43, .3);
}
.gift { width: 56px; height: 56px; border-radius: 14px; display: grid; place-items: center; flex-shrink: 0; background: var(--gold-gradient); color: #1b1200; transform: rotate(-8deg); box-shadow: 0 8px 24px rgba(245, 180, 0, .35); }
.text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.text b { color: var(--primary); font-size: 1.15rem; }
.text span { color: var(--muted); font-size: .95rem; }
.go { flex-shrink: 0; }
@media (max-width: 520px) { .go { display: none; } }
</style>
