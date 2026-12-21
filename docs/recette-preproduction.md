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

### Contre-visite sur `main` à `5591f74`

- Après inscription Auth0 avec un profil vierge, la première sauvegarde complète après inactivité a répondu 200. Les préférences ont persisté et le portefeuille était vide. La cause des deux anciennes erreurs 500 reste indéterminée.
- Pour le seul règlement de 1,70 €, la première échéance à 48 h a été vérifiée puis avancée en base de préproduction. Un transfert et un virement Stripe de test ont été enregistrés. La demande a répondu 202, le webhook Connect 200 et le statut final était `paid`. Le montant déjà versé est passé de 1,85 € à 3,55 €, sans solde en attente. L’attente naturelle de 48 h reste à tester sur un autre repas.
- Le refus de carte sur un rechargement de 0,50 € a laissé le solde à zéro et les quatre écritures précédentes intactes.
- Deux messages de test entre invité et hôte et un signalement fictif de l’hôte ont reçu 201. Les deux accusés de lecture ont reçu 200. Le fil montrait à tort la réservation annulée au lieu de celle terminée sur le même créneau.
- Aucun débordement horizontal de page à 320 et 375 pixels CSS sur les écrans connectés Profil, Portefeuille, Messages, Explorer et Mes repas. Le lien d’évitement vers le contenu principal a déplacé le focus sur la cible attendue. Ces contrôles utilisent une fenêtre redimensionnée.

### Contrôles locaux et vérifications à reprendre après déploiement

- Les tests PostgreSQL avec Stripe simulé couvrent les virements échoués ou annulés, les notifications tardives, la reprise manuelle sans second transfert et la réutilisation du compte après indisponibilité du lien Connect.
- Retester sur une préproduction connectée le choix de la bonne réservation dans la discussion, l’actualisation de son aperçu et l’accès au signalement après publication d’un avis.
- Le profil de `5591f74` ne propose ni export ni suppression. Les tests navigateur avec API simulée couvrent le téléchargement JSON, l’annulation de la confirmation, le refus sur opération en cours et la fin de session après suppression. Vérifier ces actions sur un compte jetable sans solde après déploiement.
- Contrôler les virements refusés sur un compte Connect de test dédié et refaire le parcours sur téléphone physique.

## Historique

Les notes de recette précédentes consignent un rechargement de 1 € sur Stripe Checkout en mode test, crédité une fois malgré le renvoi du webhook, puis un versement groupé de 1,85 € marqué payé le 1 décembre 2026. Le renvoi du même webhook a laissé deux écritures réglées sous un unique versement. Ces résultats datés couvrent le rechargement et le versement historiques. Ils ne constituent pas une nouvelle exécution complète de la recette à deux comptes.

Le 6 décembre 2026, le portefeuille hôte de préproduction affichait toujours le repas de test comme versé, 1,85 € déjà versés et un solde disponible à 0 €.
