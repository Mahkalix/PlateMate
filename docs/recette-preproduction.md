# Recette de préproduction

## Auth0

Les tests locaux de sécurité passent et la route d'inscription répond en préproduction. Il reste à inscrire un compte inédit avec une boîte de test accessible, ouvrir le lien reçu, créer le profil et vérifier une nouvelle connexion après déconnexion. La livraison d'un nouvel e-mail reste à confirmer.

## Réservation et portefeuille

Les 159 tests backend ont passé sur le checkout de `main` à `1e04cc4` avec PostgreSQL de test. La suite navigateur a également passé avec une API simulée.

Les notes de recette précédentes consignent un rechargement de 1 € sur Stripe Checkout en mode test, crédité une fois malgré le renvoi du webhook, puis un versement groupé de 1,85 € marqué payé le 1 décembre 2026. Le renvoi du même webhook a laissé deux écritures réglées sous un unique versement. Ces résultats datés couvrent le rechargement et le versement historiques. Ils ne constituent pas une nouvelle exécution complète de la recette à deux comptes.

Le 6 décembre 2026, le portefeuille hôte de préproduction affichait toujours le repas de test comme versé, 1,85 € déjà versés et un solde disponible à 0 €. La session hôte existante est utilisable pour la suite de la recette.

Pour la prochaine exécution, utiliser deux réservations de test distinctes. Sur la première, accepter et payer depuis le solde de l'invité, puis annuler et contrôler la restitution du montant sur son portefeuille. Sur la seconde, vérifier que les allergies restent privées tant que l'invité n'a pas consenti, puis contrôler la clôture du repas et le versement Stripe test. Consigner le solde avant et après chaque opération, le statut de la réservation, le résultat de la livraison des webhooks et le statut du versement. Prévoir un montant éligible compatible avec le minimum de virement de 1 € configuré pour ce parcours.
