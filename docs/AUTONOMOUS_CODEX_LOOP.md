# Boucle autonome GitHub / Codex

Le workflow `.github/workflows/branch-monitor.yml` vérifie la branche `codex/proxos` toutes les cinq minutes.

## Fonctionnement

1. GitHub Actions lit le dernier commit de `codex/proxos` et le dernier run du workflow CI.
2. Il attend que le CI du commit courant soit terminé.
3. Une seule sollicitation `@codex` est publiée par SHA de commit dans l'issue de suivi « ProxOS branch monitor ».
4. Si le CI est vert, Codex est invité à poursuivre la prochaine tâche non terminée de la PR #2 puis de l'issue #3. Si le CI échoue, il est invité à examiner les logs et à corriger l'échec.
5. Le commit suivant relance le cycle après son CI.

Le SHA déjà sollicité est conservé dans un marqueur HTML de l'issue de suivi afin d'éviter de solliciter Codex à chaque exécution du cron.

## Garde-fous

- Le workflow ne donne à GitHub Actions que `contents: read`, `actions: read` et `issues: write`.
- Aucun jeton OpenAI ni secret applicatif n'est nécessaire : la sollicitation passe par l'intégration GitHub de Codex.
- Codex doit travailler sur une branche dédiée et proposer une PR vers `main`.
- Aucune fusion automatique et aucun push direct sur `main`.
- Les opérations réseau sensibles sur l'hôte ProxOS restent hors périmètre d'exécution autonome.
- Les changements doivent toujours passer par le CI et une revue humaine avant fusion.

## Activation et arrêt

Après fusion de la PR qui introduit cette boucle, GitHub Actions l'exécute selon le cron existant. Pour suspendre la boucle, désactiver le workflow « ProxOS branch monitor » dans l'onglet Actions du dépôt. Le suivi périodique peut être réactivé en réactivant le workflow.

## Limites

GitHub peut retarder les exécutions planifiées. Une mention `@codex` sollicite l'intégration Codex disponible sur le dépôt ; elle ne réveille pas cette conversation ChatGPT et ne garantit pas une réponse immédiate de Codex.
