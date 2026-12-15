<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, apiError } from '../services/api'
interface Server { id: string; name: string; baseUrl: string; lastStatus: 'unknown' | 'online' | 'offline' }
interface NodeInfo { node: string; status: string; maxcpu?: number }
const auth = useAuthStore(); const router = useRouter()
const servers = ref<Server[]>([]); const selectedServer = ref(''); const nodes = ref<NodeInfo[]>([])
const showForm = ref(false); const loading = ref(false); const testing = ref(false); const error = ref(''); const success = ref('')
const form = ref({ name: '', baseUrl: 'https://', username: 'root@pam', tokenId: '', tokenSecret: '' })
async function loadServers() { const r = await api.get<{ servers: Server[] }>('/proxmox/servers'); servers.value = r.data.servers }
async function addServer() {
 error.value = ''; success.value = ''; loading.value = true
 try { const r = await api.post<{server:Server}>('/proxmox/servers',form.value); servers.value.unshift(r.data.server); selectedServer.value=r.data.server.id; form.value={name:'',baseUrl:'https://',username:'root@pam',tokenId:'',tokenSecret:''}; showForm.value=false; success.value='Serveur enregistré. Le secret est chiffré côté serveur.' }
 catch(e) { error.value=apiError(e,'Impossible d’enregistrer ce serveur.') } finally { loading.value=false }
}
async function testServer() {
 if(!selectedServer.value)return
 error.value='';success.value='';testing.value=true;nodes.value=[]
 try { const r=await api.post<{version:string;nodes:NodeInfo[]}>('/proxmox/servers/'+selectedServer.value+'/test');nodes.value=r.data.nodes;success.value='Connexion réussie — Proxmox VE '+r.data.version;await loadServers() }
 catch(e) { error.value=apiError(e,'Test de connexion impossible. Vérifie la configuration backend.');await loadServers() } finally {testing.value=false}
}
async function removeServer() {
 if(!selectedServer.value||!window.confirm('Supprimer ce serveur enregistré ?'))return
 try {await api.delete('/proxmox/servers/'+selectedServer.value);servers.value=servers.value.filter(s=>s.id!==selectedServer.value);selectedServer.value='';nodes.value=[];success.value='Serveur supprimé.'}
 catch(e){error.value=apiError(e,'Suppression impossible.')}
}
async function logout(){try{await auth.logout()}finally{await router.replace('/login')}}
onMounted(async()=>{try{await loadServers()}catch(e){error.value=apiError(e,'Impossible de charger les serveurs.')}})
</script>
<template>
<main class="dashboard">
<header class="topbar"><div><p class="eyebrow">PROXOS / ESPACE DE GESTION</p><h1>Vue d’ensemble</h1><p class="muted">Bonjour {{ auth.user?.email }}. Voici ton infrastructure.</p></div><div class="topbar-actions"><button v-if="auth.user?.role === 'admin'" class="text-button" type="button" @click="router.push('/users')">Utilisateurs</button><button v-if="auth.user?.role === 'admin'" class="text-button" type="button" @click="router.push('/audit')">Journal d’audit</button><span class="role-label">{{ auth.user?.role === 'admin' ? 'Administrateur' : 'Utilisateur' }}</span><button class="text-button" type="button" @click="logout">Déconnexion</button></div></header>
<section class="welcome-card"><div><p class="eyebrow">INFRASTRUCTURE</p><h2>{{servers.length}} serveur(s) enregistré(s)</h2><p class="muted">Ajoute ton premier hyperviseur Proxmox pour commencer.</p></div><button v-if="auth.user?.role === 'admin'" class="primary-button" type="button" @click="showForm=!showForm">{{showForm?'Fermer':'+ Ajouter un serveur'}}</button></section>
<section v-if="showForm && auth.user?.role === 'admin'" class="panel form-panel"><h2>Nouvelle connexion Proxmox</h2><p class="muted">Utilise un API Token avec les permissions minimales nécessaires. Le secret est chiffré côté serveur.</p>
<form class="server-form" @submit.prevent="addServer">
<label>Nom du serveur<input v-model.trim="form.name" required maxlength="80" placeholder="Mon Proxmox"></label>
<label>URL HTTPS<input v-model.trim="form.baseUrl" required type="url" placeholder="https://192.168.1.10:8006"></label>
<label>Utilisateur Proxmox<input v-model.trim="form.username" required placeholder="proxos@pve"></label>
<label>Identifiant du token<input v-model.trim="form.tokenId" required placeholder="proxos-token"></label>
<label class="wide-field">Secret du token<input v-model="form.tokenSecret" required type="password" autocomplete="off" placeholder="Secret API Token"></label>
<button class="primary-button" type="submit" :disabled="loading">{{loading?'Enregistrement…':'Enregistrer le serveur'}}</button>
</form></section>
<p v-if="error" class="notice error-notice" role="alert">{{error}}</p><p v-if="success" class="notice success-notice" role="status">{{success}}</p>
<section v-if="servers.length" class="panel server-panel"><div class="section-heading"><div><p class="eyebrow">MES HYPERVISEURS</p><h2>Serveurs Proxmox</h2></div><span class="muted">{{servers.length}} total</span></div>
<div class="server-toolbar"><select v-model="selectedServer" aria-label="Sélectionner un serveur"><option value="">Sélectionner un serveur</option><option v-for="server in servers" :key="server.id" :value="server.id">{{server.name}} — {{server.baseUrl}}</option></select><button v-if="auth.user?.role === 'admin'" class="primary-button" type="button" :disabled="!selectedServer||testing" @click="testServer">{{testing?'Test en cours…':'Tester la connexion'}}</button><button v-if="auth.user?.role === 'admin'" class="danger-button" type="button" :disabled="!selectedServer" @click="removeServer">Supprimer</button></div>
<div class="server-list"><article v-for="server in servers" :key="server.id" class="server-row" :class="{selected:selectedServer===server.id}" @click="selectedServer=server.id"><span class="server-dot" :class="server.lastStatus"></span><div><strong>{{server.name}}</strong><small>{{server.baseUrl}}</small></div><span class="status-text">{{server.lastStatus==='online'?'En ligne':server.lastStatus==='offline'?'Hors ligne':'Non testé'}}</span></article></div>
<div v-if="nodes.length" class="nodes-grid"><article v-for="node in nodes" :key="node.node" class="metric-card"><span>Nœud {{node.node}}</span><strong>{{node.status}}</strong><small>{{node.maxcpu?node.maxcpu+' CPU':'Ressources disponibles'}}</small></article></div></section>
<section v-else class="empty-state"><div class="empty-icon">⌘</div><h2>Aucun serveur connecté</h2><p class="muted">Enregistre ton premier serveur Proxmox pour commencer à construire ton tableau de bord.</p><button v-if="auth.user?.role === 'admin'" class="primary-button" type="button" @click="showForm=true">Ajouter mon premier serveur</button></section>
<p class="footer-note">ProxOS · Les secrets API ne sont jamais renvoyés au navigateur.</p>
</main>
</template>
