const nav = [
  ["Accueil", "#accueil"],
  ["Explorer", "#/explorer"],
  ["Devenir hôte", "#/devenir-hote"],
  ["À propos", "#/a-propos"],
];

export function HomeNavLinks({
  onNavigate,
  asList = false,
}: {
  onNavigate?: () => void;
  asList?: boolean;
}) {
  const links = nav.map(([name, to]) => (
    <a
      key={name}
      href={to}
      aria-current={
        window.location.hash === to ||
        (to === "#/devenir-hote" && window.location.hash === "#/candidature") ||
        (to === "#accueil" && !window.location.hash.startsWith("#/"))
          ? "page"
          : undefined
      }
      onClick={onNavigate}
    >
      {name}
    </a>
  ));
  return asList ? (
    <ul>
      {links.map((link) => (
        <li key={link.key}>{link}</li>
      ))}
    </ul>
  ) : (
    links
  );
}
