import { HomeNavLinks } from "../components/HomeNavLinks";

export function HomeFooter() {
  return (
    <footer id="pied-de-page" tabIndex={-1} className="pm-footer">
      <div className="pm-footer__top">
        <a className="pm-logo" href="#accueil">
          <img src="/home/ColourWhite.webp" alt="PlateMate, accueil" />
        </a>
        <div className="pm-footer__social">
          <span>
            <img src="/home/Tiktok.svg" alt="" />
          </span>
          <a
            href="https://www.instagram.com/weareplatemate/"
            aria-label="Instagram PlateMate"
          >
            <img src="/home/Instagram.svg" alt="" />
          </a>
        </div>
        <nav aria-label="Pied de page">
          <HomeNavLinks />
        </nav>
      </div>
      <div className="pm-footer__bottom">
        <span>© 2025 PlateMate. Tous droits réservés.</span>
        <div className="pm-footer__legal">
          <a href="#/plan-du-site">Plan du site</a>
          <a href="#/mentions-legales">Mentions légales</a>
          <a href="#/confidentialite">Confidentialité</a>
          <a href="#/cgu">Conditions d’utilisation</a>
          <a href="#/charte-hote">Charte de l’hôte</a>
        </div>
      </div>
    </footer>
  );
}
