<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { apiError } from '../services/api'
const router = useRouter(); const auth = useAuthStore()
const email = ref(''); const password = ref(''); const bootstrapMode = ref(false); const loading = ref(false); const error = ref('')
async function submit() {
  error.value = ''; loading.value = true
  try { if (bootstrapMode.value) await auth.bootstrap(email.value, password.value); else await auth.login(email.value, password.value); await router.replace('/') }
  catch (cause) { error.value = apiError(cause, 'Une erreur est survenue. Vérifie la configuration du serveur.') }
  finally { loading.value = false }
}
</script>
<template>
  <main class="auth-page"><section class="auth-card">
    <div class="brand-mark">P</div><p class="eyebrow">PROXOS / CONSOLE PRIVÉE</p>
    <h1>{{ bootstrapMode ? 'Créer l’administrateur' : 'Bon retour.' }}</h1>
    <p class="muted">{{ bootstrapMode ? 'Initialise le premier compte de cette installation.' : 'Connecte-toi pour gérer ton infrastructure.' }}</p>
    <form class="auth-form" @submit.prevent="submit">
      <label for="email">Adresse email</label><input id="email" v-model.trim="email" type="email" autocomplete="username" required maxlength="254" placeholder="admin@exemple.fr">
      <label for="password">Mot de passe</label><input id="password" v-model="password" type="password" :autocomplete="bootstrapMode ? 'new-password' : 'current-password'" required minlength="12" maxlength="128" placeholder="12 caractères minimum">
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button class="primary-button full-width" type="submit" :disabled="loading">{{ loading ? 'Patiente…' : bootstrapMode ? 'Créer le compte' : 'Se connecter' }}</button>
    </form>
    <button class="text-button" type="button" @click="bootstrapMode = !bootstrapMode; error = ''">{{ bootstrapMode ? 'J’ai déjà un compte' : 'Première installation ? Initialiser le compte admin' }}</button>
    <p v-if="bootstrapMode" class="hint">Fonctionne uniquement si BOOTSTRAP_ADMIN_ENABLED=true côté backend. Désactive cette option après création.</p>
  </section></main>
</template>
