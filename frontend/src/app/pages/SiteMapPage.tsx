import { HomeNavLinks } from "../components/HomeNavLinks";
import { HomeFooter } from "../sections/HomeFooter";
import { HomeHeader } from "../sections/HomeHeader";
import { useSession } from "../Session";
import { legalTitles } from "./LegalPage";

export function SiteMapPage() {
  const { user, profile } = useSession();
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-legal">
        <h1>Plan du site</h1>
        <section>
          <h2>Découvrir PlateMate</h2>
          <nav aria-label="Les pages de PlateMate">
            <HomeNavLinks asList />
          </nav>
        </section>
        <section>
          <h2>Compte</h2>
          <ul>
            {user && profile ? (
              <>
                <li>
                  <a href="#/mon-profil/invite">Mon profil</a>
                </li>
                <li>
                  <a href="#/mes-repas/invite">Mes repas invités</a>
                </li>
                <li>
                  <a href="#/mes-repas/hote">Mes repas hôte</a>
                </li>
                <li>
                  <a href="#/messages">Messages</a>
                </li>
                <li>
                  <a href="#/portefeuille/invite">Portefeuille invité</a>
                </li>
                <li>
                  <a href="#/portefeuille/hote">Portefeuille hôte</a>
                </li>
              </>
            ) : user ? (
              <li>
                <a href="#/profil">Compléter mon profil</a>
              </li>
            ) : (
              <li>
                <a href="#/connexion">Se connecter ou s’inscrire</a>
              </li>
            )}
            <li>
              <a href="#/candidature">Candidature hôte</a>
            </li>
          </ul>
        </section>
        <section>
          <h2>Informations légales</h2>
          <ul>
            {Object.entries(legalTitles).map(([route, title]) => (
              <li key={route}>
                <a href={`#/${route}`}>{title}</a>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <HomeFooter />
    </div>
  );
}
