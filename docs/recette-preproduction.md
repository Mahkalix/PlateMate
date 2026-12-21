# Recette de préproduction

## Bilan du 21 décembre 2026

Sur la préproduction de `main` à `52e69b4`, le contrôle de santé et le catalogue public répondent 200. Sans session, le profil et le portefeuille répondent 401. La connexion et l’inscription redirigent vers Auth0 (307). Le formulaire d’inscription s’affiche. La session hôte précédente a expiré ou a été fermée.

En local, les tests utilisent PostgreSQL, un fournisseur OIDC local et des réponses Stripe simulées. Le scénario `two-account-journey.test.ts` vérifie le crédit unique de 2 € après deux livraisons du même webhook signé, puis le paiement, l’annulation et le remboursement intégral. Une seconde réservation sur la même place réutilise le crédit sans reprendre le consentement au partage des allergies. Après clôture, le seul règlement prévu est de 1,70 € pour l’hôte, à partir de 48 h après le début du repas.

## À vérifier en préproduction

1. Connecter un hôte avec Stripe Connect en mode test. Inscrire un invité de test distinct, vérifier la réception de l’e-mail, valider l’adresse, compléter le profil puis se déconnecter et se reconnecter.
2. Recharger le portefeuille invité de 2 € via Stripe Checkout en mode test. Contrôler la livraison du webhook et la variation du solde (+2 € une seule fois). Vérifier que le compte hôte ne voit pas ce rechargement.
3. Accepter une réservation de 2 €, la régler puis l’annuler. Vérifier le retour au solde précédent et la libération de la place.
4. Réserver à nouveau, accepter et payer. Vérifier la confidentialité des données fictives avant le consentement et après son retrait, ainsi que leur visibilité côté hôte entre les deux.
5. Après le début du repas, vérifier la clôture, l’avis et le règlement en attente. Contrôler ensuite le transfert, la disponibilité des fonds, la demande de virement et sa confirmation par webhook. Le délai de 48 h est un minimum pour le transfert. Le seuil de virement est de 1 €.

## Historique

Les notes de recette précédentes consignent un rechargement de 1 € sur Stripe Checkout en mode test, crédité une fois malgré le renvoi du webhook, puis un versement groupé de 1,85 € marqué payé le 1 décembre 2026. Le renvoi du même webhook a laissé deux écritures réglées sous un unique versement. Ces résultats datés couvrent le rechargement et le versement historiques. Ils ne constituent pas une nouvelle exécution complète de la recette à deux comptes.

Le 6 décembre 2026, le portefeuille hôte de préproduction affichait toujours le repas de test comme versé, 1,85 € déjà versés et un solde disponible à 0 €.
