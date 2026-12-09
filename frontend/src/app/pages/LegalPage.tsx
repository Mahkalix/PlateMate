import type { ReactNode } from "react";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";

export const legalTitles = {
  "mentions-legales": "Mentions légales",
  confidentialite: "Confidentialité",
  cgu: "Conditions d’utilisation",
  "charte-hote": "Charte de l’hôte",
};
const Contact = () => (
  <a href="mailto:weareplatemate@gmail.com">weareplatemate@gmail.com</a>
);
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function SiteMapPage() {
  const links = [
    ["#accueil", "Accueil"],
    ["#/explorer", "Explorer les tables"],
    ["#/devenir-hote", "Devenir hôte"],
    ["#/candidature", "Candidater comme hôte"],
    ["#/connexion", "Connexion"],
    ["#/a-propos", "À propos"],
    ...Object.entries(legalTitles).map(([key, title]) => [`#/${key}`, title]),
  ];
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-legal">
        <h1>Plan du site</h1>
        <ul>
          {links.map(([href, title]) => (
            <li key={href}>
              <a className="pm-history__link" href={href}>
                {title}
              </a>
            </li>
          ))}
        </ul>
      </main>
      <HomeFooter />
    </div>
  );
}

export function LegalPage({ page }: { page: keyof typeof legalTitles }) {
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-legal">
        <a href="#accueil" className="pm-history__link">
          Retour à l’accueil
        </a>
        <h1>{legalTitles[page]}</h1>
        <p className="pm-legal__version">
          Préproduction (version de test) · Mise à jour du 30 novembre 2026
        </p>
        <nav aria-label="Informations du service">
          {Object.entries(legalTitles).map(([key, title]) => (
            <a
              key={key}
              href={`#/${key}`}
              aria-current={page === key ? "page" : undefined}
            >
              {title}
            </a>
          ))}
        </nav>
        {page === "mentions-legales" && (
          <>
            <Section title="Édition et contact">
              <p>
                PlateMate est un projet de mise en relation autour de repas
                entre hôtes et invités, à Grenoble et aux alentours. Cette
                version de préproduction permet de tester le service.
              </p>
              <p>
                Responsable de publication : Maxence Badin-Léger.
                <br />
                Contact : <Contact />.
              </p>
            </Section>
            <Section title="Hébergement">
              <p>
                Le site est hébergé par Vercel Inc., 440 N Barranca Avenue
                #4133, Covina, CA 91723, États-Unis. Les coordonnées actualisées
                du prestataire figurent sur{" "}
                <a href="https://vercel.com/legal">son site officiel</a>.
              </p>
            </Section>
            <Section title="Contenus et signalements">
              <p>
                Les annonces, photographies, messages et avis sont fournis par
                leurs auteurs. Publiez uniquement des contenus que vous êtes
                autorisé à utiliser, en respectant les personnes qui y
                apparaissent. Pour signaler un contenu ou demander une
                correction, contactez <Contact /> en indiquant la page
                concernée.
              </p>
            </Section>
            <Section title="Services utilisés">
              <p>
                L’authentification est assurée par Auth0. Les parcours de
                paiement et de versement utilisent Stripe en mode test. Le site
                dispose de sa propre base de données pour les profils, repas,
                réservations et échanges.
              </p>
              <p>
                Consultez la{" "}
                <a href="#/confidentialite">politique de confidentialité</a>{" "}
                pour connaître le fonctionnement de ces traitements et vos
                droits.
              </p>
            </Section>
          </>
        )}
        {page === "confidentialite" && (
          <>
            <Section title="Responsable et finalités">
              <p>
                Le projet PlateMate, représenté par son responsable de
                publication Maxence Badin-Léger, traite les informations
                nécessaires au fonctionnement de cette préproduction. Vous
                pouvez nous contacter à <Contact />.
              </p>
              <p>
                La création du compte, les réservations, la messagerie et le
                suivi du portefeuille servent à fournir les fonctionnalités que
                vous demandez. La sécurité des sessions et la prévention des
                abus relèvent de l’intérêt légitime de protéger le service. Les
                préférences alimentaires sensibles reposent sur votre
                consentement explicite.
              </p>
            </Section>
            <Section title="Informations enregistrées">
              <ul>
                <li>
                  Compte : identifiant et adresse e-mail transmis par Auth0.
                </li>
                <li>
                  Profil : nom, prénom, ville, présentation, langues et
                  préférences. Les champs proposés comme facultatifs peuvent
                  rester vides.
                </li>
                <li>
                  Activité : annonces, photos, disponibilités, réservations,
                  consentements, messages, avis et signalements.
                </li>
                <li>
                  Portefeuille : montants, statuts et références des opérations
                  de test. Les coordonnées de carte et pièces d’identité
                  demandées par Stripe sont saisies sur son interface sécurisée.
                </li>
                <li>
                  Données techniques nécessaires à la connexion et à la
                  sécurité, traitées aussi par les prestataires d’hébergement et
                  d’authentification.
                </li>
              </ul>
            </Section>
            <Section title="Ce qui est visible et partagé">
              <p>
                Votre prénom, l’initiale de votre nom, la ville et les éléments
                publics du profil peuvent être présentés aux autres membres. Les
                annonces, menus, photographies de repas et avis sont destinés à
                être consultés par les utilisateurs du service.
              </p>
              <p>
                Votre adresse exacte d’accueil est communiquée à l’invité dont
                la réservation est acceptée. Les messages sont accessibles aux
                participants à la conversation. Votre solde et les informations
                du compte de versement restent dans votre espace personnel.
              </p>
              <p>
                Les allergies et intolérances servent à vérifier la
                compatibilité des repas. Leur transmission à un hôte nécessite
                votre accord spécifique pour la réservation concernée. Vous
                pouvez retirer cet accord ou modifier vos préférences depuis
                votre espace personnel. Évitez les documents médicaux et les
                informations sensibles dans les zones publiques.
              </p>
            </Section>
            <Section title="Prestataires et transferts">
              <p>
                Auth0 traite l’authentification, Vercel héberge le site et ses
                fonctions, et Stripe traite les opérations de paiement et
                vérifications du compte de versement. Selon leurs
                infrastructures et garanties contractuelles, ces prestataires
                peuvent traiter des données en dehors de l’Union européenne.
              </p>
              <p>
                Leurs informations sont disponibles dans les politiques{" "}
                <a href="https://www.okta.com/legal/privacy-policy/">
                  Okta / Auth0
                </a>
                , <a href="https://vercel.com/legal/privacy-notice">Vercel</a>{" "}
                et <a href="https://stripe.com/fr/privacy">Stripe</a>. Les
                données saisies directement chez un prestataire suivent
                également ses propres règles.
              </p>
            </Section>
            <Section title="Conservation et suppression">
              <p>
                Les données du profil et de l’activité restent enregistrées
                pendant l’existence du compte. Vous pouvez corriger votre
                profil, retirer vos consentements, exporter vos données et
                demander la suppression depuis votre espace personnel. Une
                opération financière de test encore en cours peut empêcher la
                suppression automatique ; contactez-nous pour résoudre cette
                situation.
              </p>
              <p>
                La suppression dans PlateMate ne supprime pas automatiquement
                l’identité chez Auth0 ni les informations détenues directement
                par Stripe. Pour une demande couvrant l’ensemble de ces données,
                contactez <Contact />. Les durées propres aux journaux
                techniques et sauvegardes des prestataires sont décrites dans
                leurs politiques respectives.
              </p>
            </Section>
            <Section title="Cookies de connexion">
              <p>
                PlateMate utilise un cookie de session de renouvellement, d’une
                durée maximale de sept jours, et un cookie temporaire de
                connexion Auth0, d’une durée maximale de cinq minutes. Ils
                permettent de vous authentifier et de sécuriser la connexion. Le
                jeton d’accès de l’application est conservé en mémoire pendant
                la session.
              </p>
              <p>
                Les liens vers Instagram ou d’autres sites ouvrent des services
                soumis à leurs propres politiques. Cette préproduction n’intègre
                pas de publicité ni d’outil de mesure d’audience dans son
                interface.
              </p>
            </Section>
            <Section title="Vos droits">
              <p>
                Vous pouvez demander l’accès à vos données, leur rectification,
                leur effacement, la limitation du traitement et, lorsque les
                conditions s’appliquent, leur portabilité ou vous opposer à un
                traitement. Le retrait du consentement vaut pour les
                utilisations futures fondées sur cet accord.
              </p>
              <p>
                Écrivez à <Contact /> en précisant votre demande. Nous répondons
                en principe dans un délai d’un mois. Si nécessaire, nous pouvons
                vous demander les éléments proportionnés permettant de vérifier
                votre identité. Vous pouvez également{" "}
                <a href="https://www.cnil.fr/fr/adresser-une-plainte">
                  adresser une réclamation à la CNIL
                </a>
                .
              </p>
            </Section>
          </>
        )}
        {page === "cgu" && (
          <>
            <Section title="Objet de la préproduction">
              <p>
                PlateMate permet d’explorer des repas, de créer un profil, de
                proposer une table, de gérer des réservations et d’échanger avec
                d’autres membres. Cette préproduction sert à tester ces
                parcours. Des exemples de repas et des données fictives peuvent
                y apparaître.
              </p>
              <p>
                Les paiements, rechargements, pourboires et versements Stripe
                sont en mode test. Les soldes affichés dans cette version ne
                constituent pas une somme d’argent réel à réclamer. Utilisez les
                moyens de paiement de test indiqués dans le parcours Stripe.
              </p>
            </Section>
            <Section title="Compte et comportements">
              <p>
                L’usage des parcours de réservation et d’accueil est réservé aux
                personnes majeures. Fournissez des informations exactes pour les
                essais auxquels vous participez, protégez votre accès et
                signalez toute utilisation non autorisée. Respectez les autres
                membres ; les propos discriminatoires, menaces, contenus
                illicites et tentatives de fraude sont interdits.
              </p>
            </Section>
            <Section title="Annonces et réservations">
              <p>
                L’hôte renseigne le menu, les ingrédients, les contraintes
                prises en compte, le lieu, les horaires, la capacité et la
                contribution par personne. L’invité vérifie ces éléments avant
                d’envoyer sa demande. Une demande en attente n’est pas une
                acceptation.
              </p>
              <p>
                Utilisez les statuts et commandes affichés dans votre espace
                pour accepter, refuser ou annuler une réservation. Les
                confirmations et remboursements présentés en préproduction
                concernent les opérations de test. Un exemple affiché à titre
                d’inspiration ne constitue pas un repas disponible.
              </p>
            </Section>
            <Section title="Commission et versements de test">
              <p>
                Le calcul présenté à l’hôte déduit une commission PlateMate de
                15 % de la contribution du repas. Un pourboire éventuel est
                affecté intégralement à l’hôte. Les fonds peuvent devenir
                disponibles à partir de 48 heures après le repas, sous réserve
                de sa confirmation et de leur disponibilité sur Stripe. L’hôte
                demande ensuite le versement vers son compte bancaire de test.
              </p>
            </Section>
            <Section title="Avis, échanges et problèmes">
              <p>
                Publiez des avis fondés sur votre expérience. Les avis publics,
                messages privés et signalements sont des espaces distincts. Un
                signalement enregistre un problème ; il ne déclenche pas
                automatiquement un remboursement ou une décision en faveur de
                son auteur. Pour le suivi d’un incident, contactez <Contact />.
              </p>
            </Section>
            <Section title="Disponibilité et évolution">
              <p>
                La préproduction peut évoluer et être interrompue pour
                correction ou maintenance. Les tests ne constituent pas une
                garantie de disponibilité d’un repas réel, de revenu, d’absence
                d’allergène ou de couverture d’assurance. Les conditions d’un
                service commercial devront être précisées avant son ouverture.
              </p>
              <p>
                Pour les données personnelles, consultez la{" "}
                <a href="#/confidentialite">politique de confidentialité</a>.
                Pour l’accueil, consultez la{" "}
                <a href="#/charte-hote">charte de l’hôte</a>.
              </p>
            </Section>
          </>
        )}
        {page === "charte-hote" && (
          <>
            <Section title="Une annonce fidèle">
              <p>
                Décrivez clairement votre cuisine, les plats, les ingrédients
                connus, les horaires, la capacité et les conditions d’accueil.
                Utilisez des photos autorisées et représentatives. Informez les
                invités d’un changement important et laissez-les décider si le
                repas leur convient toujours.
              </p>
            </Section>
            <Section title="Hygiène et allergies">
              <p>
                Veillez à la propreté des lieux, du matériel et des mains, à la
                conservation adaptée des aliments et à la prévention des
                contaminations croisées. Ne promettez une adaptation alimentaire
                que si vous pouvez réellement la respecter.
              </p>
              <p>
                En cas de doute sur une allergie ou une intolérance, échangez
                avec l’invité avant d’accepter la réservation. Ne présentez
                jamais une simple préférence de menu comme une garantie
                médicale. Les informations alimentaires partagées pour une
                réservation servent uniquement à préparer cet accueil.
              </p>
            </Section>
            <Section title="Un accueil respectueux">
              <p>
                Accueillez les personnes sans discrimination. Respectez leur
                intimité, leurs limites et leurs choix alimentaires. Précisez
                les règles du lieu et les éventuelles difficultés d’accès.
                N’enregistrez pas et ne photographiez pas les invités pour
                publication sans leur accord.
              </p>
            </Section>
            <Section title="Fiabilité et confidentialité">
              <p>
                Respectez les horaires, le nombre de places et les engagements
                acceptés. Prévenez rapidement en cas d’annulation. Gardez les
                échanges utiles dans la messagerie et protégez l’adresse, les
                coordonnées et les informations de santé auxquelles vous avez
                accès.
              </p>
            </Section>
            <Section title="Vérification et sécurité">
              <p>
                Complétez les informations demandées directement par Stripe pour
                votre compte de versement. Ne transmettez pas de pièce
                d’identité, numéro de carte ou coordonnées bancaires dans une
                annonce ou un message PlateMate. Signalez les incidents depuis
                le parcours après-repas ou à <Contact />.
              </p>
              <p>
                Il vous appartient de vérifier les règles et assurances
                applicables à votre situation avant tout accueil réel. La
                préproduction ne fournit pas de garantie de couverture
                d’assurance.
              </p>
            </Section>
          </>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}
