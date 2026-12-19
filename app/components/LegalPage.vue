<script setup lang="ts">
/** Mise en page des pages légales (confidentialité, conditions) : sommaire + texte lisible. */
defineProps<{ title: string; updated: string; sections: { id: string; title: string }[] }>()
</script>

<template>
  <article class="page legal container">
    <header class="head">
      <p class="eyebrow">MelDrama</p>
      <h1>{{ title }}</h1>
      <p class="muted">Dernière mise à jour : {{ updated }}</p>
    </header>
    <div class="layout">
      <nav class="toc" aria-label="Sommaire">
        <p class="toc-title">Sommaire</p>
        <ol>
          <li v-for="s in sections" :key="s.id"><a :href="`#${s.id}`">{{ s.title }}</a></li>
        </ol>
      </nav>
      <div class="prose">
        <slot />
      </div>
    </div>
  </article>
</template>

<style scoped>
.legal { max-width: 1040px; }
.head { margin-bottom: 26px; }
.eyebrow { font-size: .78rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--primary); margin: 0 0 6px; }
.head h1 { font-size: clamp(1.7rem, 4vw, 2.4rem); margin: 0 0 6px; }
.layout { display: grid; gap: 26px; }
.toc { border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); padding: 16px 18px; align-self: start; }
.toc-title { font-weight: 800; margin: 0 0 8px; }
.toc ol { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: .9rem; }
.toc a { color: var(--muted); font-weight: 600; }
.toc a:hover { color: var(--primary); }
.prose { line-height: 1.7; font-size: 1rem; min-width: 0; }
.prose :deep(h2) { font-size: 1.25rem; margin: 30px 0 10px; scroll-margin-top: 90px; }
.prose :deep(h2:first-child) { margin-top: 0; }
.prose :deep(h3) { font-size: 1.02rem; margin: 18px 0 6px; }
.prose :deep(p), .prose :deep(li) { color: var(--text); }
.prose :deep(ul) { padding-left: 22px; display: grid; gap: 6px; }
.prose :deep(a) { color: var(--primary); font-weight: 600; }
.prose :deep(.note) { padding: 14px 16px; border-radius: 14px; background: var(--surface-2); font-size: .95rem; }
@media (min-width: 900px) {
  .layout { grid-template-columns: 250px minmax(0, 1fr); gap: 40px; }
  .toc { position: sticky; top: 90px; }
}
</style>
