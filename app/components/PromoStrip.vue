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
      <span>Les 2 premiers épisodes sont gratuits · Abonnement à la semaine, au mois ou à l’année, sans engagement</span>
    </span>
    <span class="btn btn-primary btn-sm go">S’abonner</span>
  </NuxtLink>
</template>

<style scoped>
.promo {
  position: relative; display: flex; align-items: center; gap: 16px; padding: 16px 20px; border-radius: 14px; overflow: hidden;
  background: linear-gradient(100deg, rgba(224, 38, 43, .1), rgba(255, 138, 0, .06));
  border: 1px solid rgba(224, 38, 43, .22);
}
.gift { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; flex-shrink: 0; background: var(--gold-gradient); color: #1b1200; }
.text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.text b { color: var(--primary); font-size: 1.02rem; }
.text span { color: var(--muted); font-size: .88rem; line-height: 1.45; }
.go { flex-shrink: 0; }
@media (max-width: 520px) {
  .promo { gap: 12px; padding: 12px 14px; }
  .gift { width: 38px; height: 38px; border-radius: 10px; }
  .gift :deep(svg) { width: 20px; height: 20px; }
  .text b { font-size: .95rem; }
  .text span { font-size: .8rem; }
  .go { display: none; }
}
</style>
