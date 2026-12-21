import { useRef, useState } from "react";
import { api, clearSession, errorMessage, json } from "../api";
import { clearHostIntent } from "../navigation";
import { useSession } from "../Session";

function downloadExport(data: unknown) {
  const file = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "platemate.json";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function AccountData() {
  const { user } = useSession();
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const pending = useRef(false);
  const toggle = useRef<HTMLButtonElement>(null);
  if (!user) return null;

  function toggleDeletion() {
    if (pending.current) return;
    setError("");
    setMessage("");
    setConfirmation(confirmation === null ? "" : null);
    if (confirmation !== null) toggle.current?.focus();
  }

  async function run(action: "export" | "delete") {
    if (
      pending.current ||
      (action === "delete" && confirmation !== "SUPPRIMER")
    )
      return;
    pending.current = true;
    setBusy(action);
    setMessage("");
    setError("");
    try {
      if (action === "export") {
        downloadExport(await api("/me/export"));
        setMessage("Téléchargement de platemate.json lancé.");
      } else {
        await api("/me/account", json("DELETE", { confirm: true }));
        clearSession();
        clearHostIntent();
        window.location.replace("#accueil");
      }
    } catch (e) {
      if (action === "delete") setConfirmation("");
      setError(errorMessage(e));
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  return (
    <section className="pm-profile__section pm-account-data">
      <h2>Mes données</h2>
      <div className="pm-profile__card">
        <p>
          Téléchargez une copie de vos données PlateMate au format JSON. Ce
          fichier contient des informations personnelles, gardez-le en lieu sûr.
        </p>
        <button
          type="button"
          className="pm-button pm-button--outline"
          disabled={!!busy}
          onClick={() => run("export")}
        >
          {busy === "export" ? "Préparation…" : "Télécharger mes données"}
        </button>
        {message && <p role="status">{message}</p>}
        <button
          type="button"
          ref={toggle}
          aria-expanded={confirmation !== null}
          className="pm-button pm-button--text"
          disabled={!!busy}
          onClick={toggleDeletion}
        >
          {confirmation === null
            ? "Supprimer mon compte"
            : "Annuler la suppression"}
        </button>
        {confirmation !== null && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run("delete");
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") toggleDeletion();
            }}
          >
            <p id="account-deletion-warning">
              La suppression du compte PlateMate <strong>{user.email}</strong>{" "}
              est irréversible. Vous perdrez vos profils, vos réservations et
              l’accès à votre portefeuille. Les comptes Auth0 et Stripe ne
              seront pas supprimés.
            </p>
            <label>
              Saisissez <strong>SUPPRIMER</strong> pour confirmer.
              <input
                autoFocus
                type="text"
                name="deleteConfirmation"
                aria-describedby="account-deletion-warning"
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="characters"
                pattern="SUPPRIMER"
                required
                disabled={!!busy}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="pm-button pm-button--red"
              disabled={!!busy || confirmation !== "SUPPRIMER"}
            >
              {busy === "delete"
                ? "Suppression…"
                : "Supprimer définitivement mon compte"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
