# Recette de préproduction

## Bilan du 21 décembre 2026

Sur la préproduction de `main` à `52e69b4`, le contrôle de santé et le catalogue public répondent 200. Sans session, le profil et le portefeuille répondent 401.

### Essais avec Auth0 et Stripe en mode test

- **Auth0.** Inscription d’un nouvel invité, accès bloqué avant vérification, réception du courriel et validation de l’adresse réussis. Après déconnexion (204), le portefeuille demande de se connecter. La reconnexion restitue le profil et ses préférences.
- **Incident ouvert.** À 18 h 01 UTC, les deux premières sauvegardes du profil complet ont renvoyé 500 sur `PUT /api/me/profile`. Une nouvelle lecture a confirmé l’absence de profil. La création avec les seuls champs obligatoires puis l’enregistrement des préférences ont réussi (200). Un nouvel enregistrement après inactivité a aussi réussi. Les journaux disponibles ne permettent pas d’établir la cause. Retester la création en une seule fois après déploiement du diagnostic.
- **Stripe Checkout.** Solde initial de 0 €. Rechargement de 2 € avec une carte de test, webhook reçu (200 à 18 h 03 UTC), confirmation affichée et une seule écriture après actualisation. Un second Checkout de 0,50 € quitté sans payer laisse le solde à 2 €.
- **Réservation.** Aucune table compatible avec le profil de test. L’autre session ouverte correspondait aussi à un invité et proposait de commencer une candidature hôte.

### Tests automatisés locaux

En local, les tests utilisent PostgreSQL, un fournisseur OIDC local et des réponses Stripe simulées. Le scénario `two-account-journey.test.ts` vérifie le crédit unique de 2 € après deux livraisons du même webhook signé, puis le paiement, l’annulation et le remboursement intégral. Une seconde réservation sur la même place réutilise le crédit sans reprendre le consentement au partage des allergies. Après clôture, le seul règlement prévu est de 1,70 € pour l’hôte, à partir de 48 h après le début du repas.

## À vérifier en préproduction

1. Connecter un hôte avec Stripe Connect en mode test dans un navigateur distinct. Vérifier que son portefeuille ne contient pas le rechargement de l’invité.
2. Publier un créneau de recette compatible avec l’allergie fictive « Arachides » à 2 € la place. Utiliser les 2 € déjà crédités à l’invité.
3. Accepter une réservation de 2 €, la régler puis l’annuler. Vérifier le retour au solde précédent et la libération de la place.
4. Réserver à nouveau, accepter et payer. Vérifier la confidentialité des données fictives avant le consentement et après son retrait, ainsi que leur visibilité côté hôte entre les deux.
5. Après le début du repas, vérifier la clôture, l’avis et le règlement en attente. Contrôler ensuite le transfert, la disponibilité des fonds, la demande de virement et sa confirmation par webhook. Le délai de 48 h est un minimum pour le transfert. Le seuil de virement est de 1 €.

## Historique

Les notes de recette précédentes consignent un rechargement de 1 € sur Stripe Checkout en mode test, crédité une fois malgré le renvoi du webhook, puis un versement groupé de 1,85 € marqué payé le 1 décembre 2026. Le renvoi du même webhook a laissé deux écritures réglées sous un unique versement. Ces résultats datés couvrent le rechargement et le versement historiques. Ils ne constituent pas une nouvelle exécution complète de la recette à deux comptes.

Le 6 décembre 2026, le portefeuille hôte de préproduction affichait toujours le repas de test comme versé, 1,85 € déjà versés et un solde disponible à 0 €.
