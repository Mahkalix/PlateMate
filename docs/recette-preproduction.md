# Recette de préproduction

## Bilan du 21 décembre 2026

Sur la préproduction de `main` à `52e69b4`, le contrôle de santé et le catalogue public répondent 200. Sans session, le profil et le portefeuille répondent 401.

### Essais avec Auth0 et Stripe en mode test

- **Auth0.** Inscription d’un nouvel invité, accès bloqué avant vérification, réception du courriel et validation de l’adresse réussis. Après déconnexion (204), le portefeuille demande de se connecter. La reconnexion restitue le profil et ses préférences.
- **Incident ouvert.** À 18 h 01 UTC, les deux premières sauvegardes du profil complet ont renvoyé 500 sur `PUT /api/me/profile`. Une nouvelle lecture a confirmé l’absence de profil. La création avec les seuls champs obligatoires puis l’enregistrement des préférences ont réussi (200). Un nouvel enregistrement après inactivité a aussi réussi. Les journaux disponibles ne permettent pas d’établir la cause. Retester la création en une seule fois après déploiement du diagnostic.
- **Stripe Checkout.** Solde initial de 0 €. Rechargement de 2 € avec une carte de test, webhook reçu (200 à 18 h 03 UTC), confirmation affichée et une seule écriture après actualisation. Un second Checkout de 0,50 € quitté sans payer laisse le solde à 2 €.
- **Sessions.** Hôte avec Stripe Connect activé et invité dans deux navigateurs distincts. Un renouvellement de session a reçu 429 après plusieurs connexions rapprochées. Le bouton « Réessayer » a rétabli l’accès au portefeuille.
- **Réservation et remboursement.** Créneau du 21 décembre à 19 h 23 (Paris), deux places à 2 €. Adresse masquée avant acceptation, visible après. Premier paiement de 2 €, solde à 0 €. L’annulation a recrédité 2 € et ramené l’occupation de 1/2 à 0/2. Le second paiement sur le même créneau a réutilisé les 2 € et ramené le solde à 0 €.
- **Consentement.** Aucune allergie visible par l’hôte avant autorisation. La donnée fictive « arachides » apparaît après validation et disparaît après révocation et rechargement côté hôte.
- **Revenu hôte.** Avant le début du repas, une seule ligne de 1,70 € en attente, 0 € disponible et transfert désactivé. Les 1,85 € déjà versés correspondent au test précédent.
- **Clôture et avis.** Après 19 h 23, l’hôte a clôturé la réservation payée. L’invité a publié un avis explicitement identifié comme test (3/5, sans pourboire). Le bilan est passé de 0 à 1 avis sur 1 participant. Le portefeuille hôte indique un unique règlement de 1,70 € passé de « Repas à venir » à « En attente ». Le portefeuille invité reste à 0 € avec deux paiements et un remboursement.

### Tests automatisés locaux

En local, les tests utilisent PostgreSQL, un fournisseur OIDC local et des réponses Stripe simulées. Le scénario `two-account-journey.test.ts` vérifie le crédit unique de 2 € après deux livraisons du même webhook signé, puis le paiement, l’annulation et le remboursement intégral. Une seconde réservation sur la même place réutilise le crédit sans reprendre le consentement au partage des allergies. Après clôture, le seul règlement prévu est de 1,70 € pour l’hôte, à partir de 48 h après le début du repas.

## À vérifier en préproduction

1. Refaire une première sauvegarde complète avec un profil vierge après déploiement. Deux mises à jour supplémentaires du profil existant sur `52e69b4` ont réussi à 18 h 21 UTC, dont une après inactivité.
2. À partir du 23 décembre 2026 à 19 h 23 (Paris), contrôler le transfert, la disponibilité des fonds, puis le virement de test et sa confirmation par webhook. Le délai de 48 h est un minimum pour le transfert. Le seuil de virement est de 1 €.

## Historique

Les notes de recette précédentes consignent un rechargement de 1 € sur Stripe Checkout en mode test, crédité une fois malgré le renvoi du webhook, puis un versement groupé de 1,85 € marqué payé le 1 décembre 2026. Le renvoi du même webhook a laissé deux écritures réglées sous un unique versement. Ces résultats datés couvrent le rechargement et le versement historiques. Ils ne constituent pas une nouvelle exécution complète de la recette à deux comptes.

Le 6 décembre 2026, le portefeuille hôte de préproduction affichait toujours le repas de test comme versé, 1,85 € déjà versés et un solde disponible à 0 €.
