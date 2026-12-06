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

Le cadre [Création de repas vide](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=986-6967) mesure 3211 px de haut à 1440 px de large. La page connectée de test mesurait 3376 px. L'alignement des espacements entre sections (16 px) et sous le formulaire (40 px) ramène la page à 3324 px. La suite navigateur passe avec l'API simulée à 1440 et 390 px.

La hauteur totale ne constitue pas un critère de conformité à elle seule. La section « Lieu et infos pratiques » comprend quatre champs supplémentaires dans le formulaire connecté (langues, régimes proposés, allergènes que l'hôte peut exclure et centres d'intérêt). Ces données alimentent la création du repas et ses filtres. Elles sont absentes du cadre Figma. Les écarts de hauteur des autres sections restent à examiner séparément.

`PM_QA_DIR` permet à `npm run test:browser` dans `frontend` de produire les captures et les mesures de cette page.

### Références mobiles

Les cadres mobiles sont dessinés à 393 px. L'interface a été testée à 390 px.

| Écran | Référence mobile |
| --- | --- |
| Accueil | [1199:5249](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1199-5249) |
| Explorer public et connecté | [1203:1028](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1203-1028), [1205:1137](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1205-1137) |
| Menu | [1211:5276](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1211-5276) |
| Devenir hôte | [1213:5855](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1213-5855) |
| À propos | [1215:6488](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1215-6488) |
| Portefeuille | [1230:9165](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1230-9165) |

La création de repas affiche désormais une étape à la fois sur mobile, suivant les cinq cadres Figma (`1217:7118`, `1223:5098`, `1223:5471`, `1223:5844`, `1223:6217`). Le test navigateur passe à 390 px avec l'API simulée. Il vérifie le blocage sur les champs requis, la navigation dans les deux sens, la conservation de la saisie et la publication avec reprise après erreur. La comparaison visuelle de chaque étape reste à effectuer.

## Connexion

Le [cadre Connexion](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=516-2813) affiche Google et Apple. Le MVP délègue le formulaire d'inscription et de connexion à Auth0 Universal Login et utilise la connexion par adresse e-mail. Voir [Décisions produit](decisions.md#arbitrages-du-mvp).

## À propos

Sur mobile, le bandeau mesure 208 px, les six portraits sont disposés en deux colonnes et mesurent 96 px, et le bloc de contact mesure environ 636 px. Les mesures navigateur et Figma divergent sur la mission, l'équipe et les valeurs. Le relevé navigateur à 390 px avait une largeur utile de 375 px (barre de défilement comprise) contre 393 px dans Figma. Comparer les retours à la ligne à largeur utile égale avant d'ajuster les hauteurs.

Le bloc desktop « Assistance PlateMate » a été ajouté avant le pied de page. Il mesure 327,19 px dans le navigateur, contre 327 px dans le cadre Figma, et utilise l'adresse de contact des mentions légales. Le cadre mobile ne comporte pas ce bloc.

## Explorer, Devenir hôte et portefeuille

- Explorer mobile : adresse sur toute la largeur, date et cuisine sur la même ligne, bouton de recherche pleine largeur. Les cartes publiques et connectées affichent l'affiche et les détails côte à côte. La suite navigateur contrôle le lien de connexion ou de détail selon la session.
- Devenir hôte mobile : tailles de titres, hauteur de la photo, marges du lecteur et de la FAQ rapprochées du cadre Figma. La suite navigateur contrôle l'ouverture de la FAQ et le chargement de la vidéo.
- Portefeuille hôte mobile : le solde disponible précède les autres soldes et l'historique s'affiche en cartes. La suite contrôle cet ordre à 390 px, le tableau à 1440 px et les filtres avec l'API simulée.
