# Recette Figma de PlateMate

## Couverture des cadres prêts pour le développement

Les noms ci-dessous désignent les captures de recette locale, généralement disponibles en versions `-1440.png` et `-390.png`. Elles utilisent des données de test. L'existence d'une capture ne certifie pas la conformité visuelle de tous les éléments.

| Cadres desktop Ready for dev | Captures ou comportement vérifié |
| --- | --- |
| À propos `516:2247` | `a-propos` |
| Explorer `371:725` | `explorer-public-live`, avec `explorer-connected-live` pour la variante connectée |
| Devenir hôte `448:984` | `devenir-hote`, lecture et FAQ testées en navigateur |
| Menu `460:371` | `experience`, ordre du ticket vérifié après le menu sur mobile |
| Candidature `722:1467`, `722:1620`, `722:1713`, `722:1782` | `host-application-1` à `host-application-4` |
| Confirmation du profil `995:7471` | `profile-confirmation` |
| Connexion `516:2813` | `login-error` pour le retour en erreur. La saisie se déroule dans Auth0 Universal Login |
| Création de repas `986:6967` | `creation-empty`, `creation` et cinq captures mobile à 393 px |
| Création du profil `516:2871`, `516:2976`, `516:3108` | `profile-step-1` à `profile-step-3` |
| Portefeuille hôte `745:5032` | `portefeuille-hote`, disposition des soldes et historique vérifiés |
| Profil hôte et invité `769:5506`, `778:2253` | `mon-profil-hote`, `mon-profil-invite` |
| Mes repas invité et hôte `793:2402`, `815:2783` | `meals-guest-accepted`, `meals-host-populated` |
| Mes repas vides `942:5355`, `942:5537` | `meals-empty-guest`, `meals-empty-host` |

La suite navigateur vérifie plusieurs états vides et erreurs simulées. Il manque un relevé systématique des états de chargement, erreur et confirmation pour chaque parcours concerné. Le verdict de fidélité visuelle reste ouvert pour les cadres partiellement comparés et les éléments dépendant des données.

## Création de repas

Le cadre [Création de repas vide](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=986-6967) mesure 3211 px de haut à 1440 px de large. La page connectée avec l’API simulée mesure 3298 px sur la même largeur.

La hauteur totale ne constitue pas un critère de conformité à elle seule. La section « Lieu et infos pratiques » comprend quatre champs supplémentaires dans le formulaire connecté (langues, régimes proposés, allergènes que l'hôte peut exclure et centres d'intérêt). Ces données alimentent la création du repas et ses filtres. Elles sont absentes du cadre Figma. Les écarts de hauteur des autres sections restent à examiner séparément.

`PM_QA_DIR` permet à `npm run test:browser` dans `frontend` de produire les captures et les mesures de cette page.

### Références mobiles

Les 14 cadres mobiles prêts pour le développement ont été comparés à 393 px. Les références À propos, Devenir hôte, profils, portefeuille et ajout d’un plat sont des maquettes de travail. La suite navigateur contrôle également les parcours à 390 et 1440 px.

| Écran | Référence mobile |
| --- | --- |
| Accueil | [1199:5249](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1199-5249) |
| Explorer public et connecté | [1203:1028](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1203-1028), [1205:1137](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1205-1137) |
| Menu | [1211:5276](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1211-5276) |
| Devenir hôte | [1213:5855](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1213-5855) |
| À propos | [1215:6488](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1215-6488) |
| Portefeuille | [1230:9165](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1230-9165) |
| Profils hôte et invité | `1262:6019`, `1262:6590` |
| Création de repas | `1217:7118`, `1223:5098`, `1223:5471`, `1223:5844`, `1223:6217` |
| Ajout d’un plat | `1218:1682` |
| Après le repas (invité) | `1226:8092`, `1227:1781`, `1227:1784`, `1227:1787` |
| Après le repas (hôte) | `1230:8755` |

La création de repas affiche une étape à la fois sur mobile. Les captures `creation-mobile-393-step-1` à `-5` utilisent un brouillon rechargé. La suite vérifie les champs requis, le retour arrière, l’aperçu, le montant de la commission et la reprise de publication après erreur. L’ajout et la modification dans la fenêtre `creation-dish-393` isolent les changements jusqu’à validation. Les régimes et allergènes du plat restent distincts des critères du repas entier.

Les captures `aftermeal-mobile-393-step-1` à `-4` couvrent confirmation, notes, avis et pourboire. Le test vérifie la conservation des réponses, le signalement et l’envoi à la dernière étape. Le récapitulatif hôte est contrôlé séparément.

## Connexion

Le [cadre Connexion](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=516-2813) affiche Google et Apple. Le MVP délègue le formulaire d'inscription et de connexion à Auth0 Universal Login et utilise la connexion par adresse e-mail. Voir [Décisions produit](decisions.md#arbitrages-du-mvp).

## Profils mobiles

Sur le profil hôte, la carte « Ma table » affiche les données enregistrées. Le bouton de modification ouvre les champs et reprend le focus après sauvegarde. Les préférences d’invité restent accessibles dans un volet. Le taux de complétion de la maquette n’est pas reproduit, car le calcul du serveur repose sur six champs déjà obligatoires.

## À propos

Sur mobile, les six portraits sont disposés en deux colonnes. Le bloc « Assistance PlateMate » précède le pied de page et utilise l’adresse des mentions légales. La suite vérifie le lien sur ordinateur et sur mobile.

## Explorer, Devenir hôte et portefeuille

- Explorer mobile : adresse sur toute la largeur, date et cuisine sur la même ligne, bouton de recherche pleine largeur. Les cartes publiques et connectées affichent l'affiche et les détails côte à côte. La suite vérifie la connexion, les liens de détail, la pagination, les erreurs, les résultats vides et la réinitialisation des filtres. Les données de démonstration sont réservées aux tests.
- Devenir hôte mobile : tailles de titres, hauteur de la photo, marges du lecteur et de la FAQ rapprochées du cadre Figma. La suite navigateur contrôle l'ouverture de la FAQ et le chargement de la vidéo.
- Portefeuille hôte mobile : le solde disponible précède les autres soldes et l'historique s'affiche en cartes. La suite contrôle cet ordre à 390 px, le tableau à 1440 px et les filtres avec l'API simulée.
