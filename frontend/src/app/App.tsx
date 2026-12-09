import { useEffect, useState } from "react";
import { SiteMapPage } from "./pages/SiteMapPage";
import { HomePage } from "./pages/HomePage";
import { AboutPage } from "./pages/AboutPage";
import { HostPage } from "./pages/HostPage";
import { HostApplicationPage } from "./pages/HostApplicationPage";
import { hasHostIntent, rememberHostIntent } from "./navigation";
import { RequireSession, useSession } from "./Session";
import { ProfileWizard } from "./pages/ProfileWizard";
import { MessagesPage } from "./pages/MessagesPage";
import { WalletPage } from "./pages/WalletPage";
import { MealCreatePage } from "./pages/MealCreatePage";
import { AfterMealPage } from "./pages/AfterMealPage";
import { LegalPage, legalTitles } from "./pages/LegalPage";
import {
  ConnectedProfile,
  ConnectedExplorer,
  ConnectedLogin,
  ConnectedMeals,
  Experience,
} from "./pages/ConnectedPages";

export function App() {
  const session = useSession();
  const [route, setRoute] = useState(window.location.hash);
  const legalPage = route.slice(2) as keyof typeof legalTitles;
  const isLegalPage =
    Object.hasOwn(legalTitles, legalPage) && route.startsWith("#/");
  const isSiteMap = route === "#/plan-du-site";
  const hostLoginRequired =
    route === "#/candidature" &&
    !session.loading &&
    !session.error &&
    !session.user;
  useEffect(() => {
    if (hostLoginRequired) {
      rememberHostIntent();
      window.location.replace("#/connexion");
    }
  }, [hostLoginRequired]);
  useEffect(() => {
    if (
      session.user &&
      session.profile &&
      hasHostIntent() &&
      !route.startsWith("#/")
    )
      window.location.hash = "#/candidature";
    if (
      session.user &&
      !session.loading &&
      !session.error &&
      !session.profile &&
      route !== "#/profil" &&
      !isLegalPage &&
      !isSiteMap &&
      route !== "#/explorer"
    ) {
      if (route === "#/candidature") rememberHostIntent();
      window.location.hash = "#/profil";
    }
  }, [
    session.user,
    session.loading,
    session.error,
    session.profile,
    route,
    isLegalPage,
    isSiteMap,
  ]);
  useEffect(() => {
    const navigate = () => {
      setRoute(window.location.hash);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (route.startsWith("#/")) {
      window.scrollTo(0, 0);
    } else {
      document.getElementById(route.slice(1) || "accueil")?.scrollIntoView();
    }
  }, [route]);
  if (
    session.user &&
    !session.loading &&
    !session.profile &&
    !session.error &&
    route !== "#/profil" &&
    !isLegalPage &&
    !isSiteMap &&
    route !== "#/explorer"
  )
    return null;
  if (isSiteMap) return <SiteMapPage />;
  if (isLegalPage) return <LegalPage key={route} page={legalPage} />;
  if (route === "#/profil")
    return (
      <RequireSession>
        <ProfileWizard />
      </RequireSession>
    );
  if (route === "#/explorer") return <ConnectedExplorer />;
  const afterMeal = route.match(/^#\/apres-repas\/(hote|invite)\/([^/]+)$/);
  if (afterMeal)
    return (
      <RequireSession>
        <AfterMealPage
          key={route}
          host={afterMeal[1] === "hote"}
          id={afterMeal[2]}
        />
      </RequireSession>
    );
  const creation = route.match(/^#\/creer-repas(?:\/([^/]+))?$/);
  if (creation)
    return (
      <RequireSession>
        <MealCreatePage key={route} draftId={creation[1]} />
      </RequireSession>
    );
  const messages = route.match(/^#\/messages(?:\/([^/]+))?$/);
  if (messages)
    return (
      <RequireSession>
        <MessagesPage peer={messages[1]} />
      </RequireSession>
    );
  if (/^#\/portefeuille\/(hote|invite)$/.test(route))
    return (
      <RequireSession>
        <WalletPage key={route} host={route.endsWith("/hote")} />
      </RequireSession>
    );
  const experience = route.match(/^#\/experience\/([^/]+)\/([^/]+)$/);
  if (experience)
    return (
      <RequireSession>
        <Experience
          key={route}
          hostId={experience[1]}
          contextId={experience[2]}
        />
      </RequireSession>
    );
  if (/^#\/mes-repas\/(hote|invite)(\/vide)?$/.test(route))
    return (
      <RequireSession>
        <ConnectedMeals key={route} host={route.includes("/hote")} />
      </RequireSession>
    );
  if (/^#\/mon-profil\/(hote|invite)$/.test(route))
    return (
      <RequireSession>
        <ConnectedProfile key={route} host={route.endsWith("/hote")} />
      </RequireSession>
    );
  if (route === "#/a-propos") return <AboutPage />;
  if (route === "#/devenir-hote") return <HostPage />;
  if (hostLoginRequired) return null;
  if (route === "#/candidature")
    return (
      <RequireSession>
        <HostApplicationPage />
      </RequireSession>
    );
  if (route === "#/connexion") return <ConnectedLogin />;
  return <HomePage />;
}
