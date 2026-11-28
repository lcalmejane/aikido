# Cache distribué

Nami utilise Redis 7 (cluster de 3 nœuds) géré par l'équipe Plateforme.
Le TTL par défaut est de 300 s ; la clé combine tenant et route.
Risque : invalidation incomplète lors des déploiements.
