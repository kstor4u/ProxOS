<script setup lang="ts">
import { ref } from 'vue'

const demoMode = ref(true)
</script>

<template>
  <main class="dashboard">
    <header class="topbar">
      <div>
        <p class="eyebrow">PROXOS / ESPACE DE GESTION</p>
        <h1>Vue d’ensemble</h1>
        <p class="muted">Votre infrastructure, en un seul endroit.</p>
      </div>
      <span class="status-pill">Mode démo</span>
    </header>

    <section class="welcome-card">
      <div>
        <p class="eyebrow">BIENVENUE SUR PROXOS</p>
        <h2>Votre infrastructure commence ici.</h2>
        <p class="muted">La base de l’interface est en place. La connexion à un serveur Proxmox sera ajoutée dans les prochaines étapes.</p>
      </div>
      <button type="button" class="primary-button" @click="demoMode = !demoMode">
        {{ demoMode ? 'Masquer le mode démo' : 'Activer le mode démo' }}
      </button>
    </section>

    <section v-if="demoMode" class="metrics-grid" aria-label="Indicateurs de démonstration">
      <article class="metric-card"><span>CPU hôte</span><strong>—</strong><small>En attente de connexion</small></article>
      <article class="metric-card"><span>Mémoire</span><strong>—</strong><small>En attente de connexion</small></article>
      <article class="metric-card"><span>Stockage</span><strong>—</strong><small>En attente de connexion</small></article>
      <article class="metric-card"><span>VM & conteneurs</span><strong>—</strong><small>Aucun serveur connecté</small></article>
    </section>

    <section class="empty-state">
      <div class="empty-icon">⌘</div>
      <h2>Aucun serveur connecté</h2>
      <p class="muted">L’ajout sécurisé d’un serveur Proxmox sera la première fonctionnalité du MVP.</p>
    </section>
  </main>
</template>
