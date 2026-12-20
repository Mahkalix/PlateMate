import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, clearSession, errorMessage, refreshSession } from "./api";
import type { Profile } from "./profile";
import { clearHostIntent } from "./navigation";

export type SavedProfile = {
  profile: Profile;
  badges?: { completeness: number; isVerified?: boolean };
};
type User = { id: string; email: string };
const Context = createContext<{
  user: User | null;
  profile: Profile | null;
  badges?: SavedProfile["badges"];
  setProfile: (profile: Profile, badges?: SavedProfile["badges"]) => void;
  draftName: string;
  setDraftName: (name: string) => void;
  loading: boolean;
  error: string;
  retry: () => void;
  logout: () => Promise<void>;
}>(null!);
export const useSession = () => useContext(Context);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [badges, setBadges] = useState<SavedProfile["badges"]>();
  const [draftName, setDraftName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    const ended = () => {
      if (active) {
        setUser(null);
        setProfile(null);
        setBadges(undefined);
        setDraftName("");
      }
    };
    window.addEventListener("session-ended", ended);
    setLoading(true);
    setError("");
    (async () => {
      try {
        const next = (await refreshSession()) ? await api<User>("/me") : null;
        const owner = next
          ? await api<{
              profile: Profile | null;
              badges?: SavedProfile["badges"];
            }>("/me/profile")
          : null;
        if (active) {
          setUser(next);
          setProfile(owner?.profile ?? null);
          setBadges(owner?.badges);
        }
      } catch (e) {
        if (active) setError(errorMessage(e));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      window.removeEventListener("session-ended", ended);
    };
  }, [attempt]);
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    clearSession();
    clearHostIntent();
    window.location.hash = "#/connexion";
  }
  return (
    <Context.Provider
      value={{
        user,
        profile,
        badges,
        setProfile: (value, badges) => {
          setProfile(value);
          if (badges) setBadges((current) => ({ ...current, ...badges }));
        },
        draftName,
        setDraftName,
        loading,
        error,
        retry: () => retry((n) => n + 1),
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function RequireSession({ children }: { children: ReactNode }) {
  const { user, loading, error, retry } = useSession();
  if (loading)
    return (
      <main id="contenu-principal" tabIndex={-1} className="pm-live">
        <p role="status">Chargement de votre session.</p>
      </main>
    );
  if (error)
    return (
      <main id="contenu-principal" tabIndex={-1} className="pm-live">
        <p role="alert">{error}</p>
        <button onClick={retry}>Réessayer</button>
      </main>
    );
  if (!user)
    return (
      <main id="contenu-principal" tabIndex={-1} className="pm-live">
        <h1>Connectez-vous pour continuer</h1>
        <a className="pm-button" href="#/connexion">
          Aller à la connexion
        </a>
      </main>
    );
  return children;
}
