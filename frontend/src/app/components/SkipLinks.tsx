import type { MouseEvent } from "react";

export function SkipLinks({ onMenu }: { onMenu?: () => void }) {
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    // Le routeur utilise le hash. Un saut dans la page doit le préserver.
    event.preventDefault();
    const id = event.currentTarget.hash.slice(1);
    if (id === "home-nav") {
      onMenu?.();
      return;
    }
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView();
  }

  return (
    <nav className="pm-skip-links" aria-label="Liens d’évitement">
      <span>Aller vers :</span>
      {onMenu && (
        <a className="pm-skip-link" href="#home-nav" onClick={navigate}>
          Menu
        </a>
      )}
      <a
        className="pm-skip-link"
        href="#contenu-principal"
        aria-label="Contenu principal"
        onClick={navigate}
      >
        Contenu
      </a>
      {onMenu && (
        <a className="pm-skip-link" href="#pied-de-page" onClick={navigate}>
          Pied de page
        </a>
      )}
    </nav>
  );
}
