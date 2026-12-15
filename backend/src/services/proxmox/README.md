# Proxmox API client

Le client utilise l’API HTTPS native de Proxmox VE et l’en-tête API Token
`PVEAPIToken=user@realm!tokenid=secret`. La validation TLS native de Node.js
reste active ; aucun mode « insecure » n’est proposé. Les redirections HTTP
sont refusées et les requêtes ont un délai maximal de 8 secondes.

Endpoint actuel : `POST /api/proxmox/test-connection`. Il vérifie la version
et la liste des nœuds, puis ne renvoie que des champs de supervision utiles.
Le secret n’est jamais renvoyé ni écrit dans les logs.

## Important avant exposition

Cet endpoint est une première brique technique, pas une fonctionnalité prête
pour Internet : l’authentification ProxOS et l’autorisation par utilisateur
ne sont pas encore implémentées. Garder l’API sur un réseau de confiance et
ne pas publier le port backend. Le stockage chiffré des tokens et la gestion
des comptes sont les prochaines étapes.

Créer côté Proxmox un utilisateur/API Token dédié avec les permissions
minimales nécessaires. Ne pas utiliser le compte root.
