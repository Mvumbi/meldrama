<script setup lang="ts">
import type { Channel } from '~/utils/admin'

/**
 * Encaissements séparés par canal et par devise :
 * Mobile Money (Reeserva) en XAF, XOF et CDF ; Mobile Money par la page Chariow (devise de la boutique,
 * montant réellement payé) ; carte bancaire (MaishaPay) en USD.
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
        </div>
      </header>
      <table class="ch-table">
        <thead>
          <tr><th>Devise</th><th class="r">Paiements</th><th class="r">Encaissé</th><th class="r">Frais</th><th class="r">Net</th></tr>
        </thead>
        <tbody>
          <tr v-for="c in ch.currencies" :key="c.currency" :class="{ zero: !c.count }">
            <td><b>{{ c.currency }}</b><small class="adm-sub">{{ currencyName(c.currency) }}</small></td>
            <td class="r num">{{ num(c.count || 0) }}</td>
            <td class="r num"><b>{{ money(c.amount, c.currency) }}</b></td>
            <td class="r num">{{ money(c.fees || 0, c.currency) }}</td>
            <td class="r num">{{ money(c.net || 0, c.currency) }}</td>
          </tr>
        </tbody>
      </table>
    </article>
  </section>
</template>

<style scoped>
.channels { display: grid; gap: 16px; grid-template-columns: 1fr; }
.ch { padding: 18px 20px; min-width: 0; }
.ch-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.ch-head h2 { font-size: 1rem; margin: 0; }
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
@media (min-width: 1100px) {
  .channels { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
}
@media (max-width: 560px) {
  .ch-table th:nth-child(4), .ch-table td:nth-child(4) { display: none; }
  .ch { padding: 16px 14px; }
}
</style>
