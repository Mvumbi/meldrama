<script setup lang="ts">
import type { Channel } from '~/utils/admin'

/**
 * Encaissements séparés par canal et par devise :
 * Mobile Money par la page Chariow (devise de la boutique, montant réellement payé) ; carte bancaire (MaishaPay) en USD.
 * Chaque carte s'adapte à sa propre largeur (requêtes de conteneur) : tableau quand il y a la place, blocs sinon.
 * Chaque devise est affichée avec son propre total, jamais additionnée à une autre.
 */
defineProps<{ channels: Channel[]; title?: string }>()
</script>

<template>
  <section class="channels" :aria-label="title || 'Encaissements par canal'">
    <article v-for="ch in channels" :key="ch.key" class="adm-card ch">
      <header class="ch-head">
        <span class="ch-icon" :class="ch.key"><AppIcon :name="ch.key === 'card' ? 'card' : 'phone'" :size="18" /></span>
        <div>
          <h2>{{ ch.label }}</h2>
          <p class="adm-sub">{{ ch.provider }} · {{ num(ch.count) }} paiement{{ ch.count > 1 ? 's' : '' }} réussi{{ ch.count > 1 ? 's' : '' }}</p>
          <p v-if="ch.key === 'card'" class="adm-sub fee-note">Frais MaishaPay payés par le client, en plus du prix.</p>
        </div>
      </header>
      <div class="ch-scroll">
      <table class="ch-table">
        <thead>
          <tr><th>Devise</th><th class="r">Paiements</th><th class="r">Encaissé</th><th class="r">Frais</th><th class="r">Net</th></tr>
        </thead>
        <tbody>
          <tr v-for="c in ch.currencies" :key="c.currency" :class="{ zero: !c.count }">
            <td class="cur"><b>{{ c.currency }}</b><small class="adm-sub">{{ currencyName(c.currency) }}</small></td>
            <td class="r num" data-label="Paiements">{{ num(c.count || 0) }}</td>
            <td class="r num" data-label="Encaissé"><b>{{ money(c.amount, c.currency) }}</b></td>
            <td class="r num" data-label="Frais">{{ money(c.fees || 0, c.currency) }}</td>
            <td class="r num" data-label="Net">{{ money(c.net || 0, c.currency) }}</td>
          </tr>
        </tbody>
      </table>
      </div>
    </article>
  </section>
</template>

<style scoped>
.channels { display: grid; gap: clamp(12px, 1.4vw, 16px); grid-template-columns: minmax(0, 1fr); }
.ch { min-width: 0; container-type: inline-size; }
.fee-note { font-size: .78rem; }
.ch-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; min-width: 0; }
.ch-head > div { min-width: 0; }
.ch-head h2 { font-size: 1rem; margin: 0; overflow-wrap: anywhere; }
/* Écrans moyens : le tableau défile dans sa carte au lieu de déborder. */
.ch-scroll { overflow-x: auto; margin: 0 calc(-1 * var(--card-pad, 16px)); padding: 0 var(--card-pad, 16px); }
.ch-icon { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; flex-shrink: 0; }
.ch-icon.mobile_money { background: rgba(245, 180, 0, .16); color: #b98400; }
.ch-icon.card { background: rgba(61, 90, 128, .14); color: #3d5a80; }
.ch-icon.partner { background: rgba(46, 157, 79, .14); color: #2e9d4f; }
.ch-table { width: 100%; border-collapse: collapse; font-size: .88rem; }
.ch-table th { text-align: left; font-size: .74rem; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); padding: 6px 8px; border-bottom: 1px solid var(--border); }
.ch-table td { padding: 10px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
.ch-table tr:last-child td { border-bottom: 0; }
.ch-table td small { display: block; margin-top: 2px; }
.ch-table .r { text-align: right; white-space: nowrap; }
.zero td { color: var(--faint); }
.zero td b { font-weight: 600; }
/* Grand écran : les cartes côte à côte (deux prestataires), chacune assez large pour son tableau. */
@media (min-width: 1100px) {
  .channels { grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr)); }
}
/* Carte étroite (téléphone, ou colonne trop serrée) : chaque devise devient un petit bloc,
   devise en haut puis les montants deux par ligne. */
@container (max-width: 560px) {
  .ch-scroll { overflow: visible; margin: 0; padding: 0; }
  .ch-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .ch-table, .ch-table tbody { display: block; width: 100%; }
  .ch-table tr {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px;
    padding: 12px 0; border-bottom: 1px solid var(--border);
  }
  .ch-table tr:last-child { border-bottom: 0; }
  .ch-table td { display: block; padding: 0; border: 0; min-width: 0; text-align: left; white-space: normal; overflow-wrap: anywhere; }
  .ch-table .r { text-align: left; white-space: normal; }
  .ch-table td.cur { grid-column: 1 / -1; }
  .ch-table td[data-label]::before {
    content: attr(data-label); display: block; margin-bottom: 1px;
    font-size: .7rem; font-weight: 650; letter-spacing: .04em; text-transform: uppercase; color: var(--muted);
  }
}
</style>
