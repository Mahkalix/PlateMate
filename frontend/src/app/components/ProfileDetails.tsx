import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, json, errorMessage } from "../api";
import { useSession, type SavedProfile } from "../Session";
import { suggestions, type Profile } from "../profile";
import { PreferenceChoices } from "./PreferenceChoices";

function ProfileCard({
  title,
  subtitle,
  children,
  save,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  save: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const fields = useRef<HTMLFieldSetElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (editing)
      fields.current
        ?.querySelector<HTMLInputElement>(
          "input:not([readonly]), textarea, button",
        )
        ?.focus();
    else if (message) edit.current?.focus();
  }, [editing, message]);
  return (
    <section className="pm-profile__section">
      <h2>{title}</h2>
      {subtitle && <p className="pm-profile__subtitle">{subtitle}</p>}
      <form
        className="pm-profile__card"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!editing || busy) return;
          setBusy(true);
          setMessage("");
          setError("");
          try {
            await save();
            setEditing(false);
            setMessage("Modifications enregistrées.");
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset
          ref={fields}
          className="pm-profile__editable"
          disabled={!editing || busy}
        >
          {children}
        </fieldset>
        <div className="pm-profile__actions">
          {title === "Informations personnelles" && (
            <span className="pm-profile__private-label">
              <img src="/account/ca53b.svg" alt="" />
              Privé, jamais affiché
            </span>
          )}
          <button
            type="button"
            ref={edit}
            className="pm-profile__edit"
            aria-label={`Modifier ${title}`}
            disabled={busy || editing}
            onClick={() => {
              setEditing(true);
              setMessage("");
              setError("");
            }}
          >
            <img src="/account/ce5a3.svg" alt="" />
            <span>Modifier</span>
          </button>
          <button type="submit" disabled={!editing || busy}>
            {busy ? "Enregistrement." : "Enregistrer"}
          </button>
        </div>
        {error && (
          <p role="alert" className="pm-form-error">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="pm-profile__message">
            {message}
          </p>
        )}
      </form>
    </section>
  );
}

export function ProfileDetails({
  profile,
  email,
  host,
  mealsAttended,
  memberSince,
  children,
}: {
  host: boolean;
  profile: Profile;
  email: string;
  mealsAttended: number;
  memberSince?: string;
  children?: ReactNode;
}) {
  const session = useSession();
  const [draft, setDraft] = useState(profile);
  useEffect(() => () => session.setDraftName(""), [session.setDraftName]);
  function change<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft((p) => ({ ...p, [key]: value }));
    if (key === "firstName") session.setDraftName(String(value).trim());
  }
  async function save(keys: (keyof Profile)[]) {
    const next = { ...(session.profile ?? profile) };
    for (const key of keys) Object.assign(next, { [key]: draft[key] });
    next.publicInterests = next.publicInterests.filter((v) =>
      next.affinities.includes(v),
    );
    for (const key of ["phone", "birthDate", "neighborhood"] as const)
      if (!next[key]) delete next[key];
    if (
      !next.consent &&
      (next.diets.length || next.allergies.length || next.intolerances.length)
    )
      throw new Error("consent_required");
    const saved = await api<SavedProfile>("/me/profile", json("PUT", next));
    session.setProfile(saved.profile, saved.badges);
    setDraft((current) => ({
      ...current,
      ...Object.fromEntries(keys.map((key) => [key, saved.profile[key]])),
    }));
    if (keys.includes("firstName")) session.setDraftName("");
  }
  function field(
    key:
      | "firstName"
      | "lastName"
      | "phone"
      | "birthDate"
      | "city"
      | "neighborhood",
    label: string,
    type = "text",
    required = false,
  ) {
    return (
      <label>
        {label}
        <input
          name={key}
          type={type}
          value={draft[key] ?? ""}
          required={required}
          maxLength={key === "phone" ? 25 : 80}
          onChange={(e) => change(key, e.target.value)}
        />
      </label>
    );
  }
  function choices(
    key: keyof typeof suggestions,
    label: string,
    required = false,
  ) {
    return (
      <PreferenceChoices
        label={label}
        options={suggestions[key]}
        value={draft[key] ?? []}
        onChange={(value) => change(key, value)}
        required={required}
      />
    );
  }
  const preferences = (
    <ProfileCard
      title="Mes préférences"
      subtitle="Vos préférences alimentaires restent privées. Le partage de vos allergies demande votre accord pour chaque réservation."
      save={() =>
        save([
          "diets",
          "allergies",
          "intolerances",
          "cuisines",
          "ambiences",
          "motivations",
          "consent",
        ])
      }
    >
      <div className="pm-profile__preferences">
        <div>
          {choices("diets", "Régime alimentaire")}
          {choices("allergies", "Allergies")}
          <div className="pm-profile__intolerances">
            {choices("intolerances", "Intolérances")}
          </div>
          {choices("cuisines", "Cuisines préférées")}
        </div>
        <div>
          {choices("motivations", "Ce que je recherche")}
          {choices("ambiences", "Ambiance préférée", true)}
        </div>
      </div>
      <div className="pm-consent-group">
        <label className="pm-consent">
          <input
            type="checkbox"
            aria-describedby="profile-consent-help"
            checked={draft.consent}
            onChange={(e) => change("consent", e.target.checked)}
          />
          <span className="pm-profile__consent-status">
            {draft.consent
              ? "Enregistrement des préférences autorisé"
              : "Enregistrement des préférences non autorisé"}
          </span>
          <span className="pm-profile__consent-edit">
            J'accepte l'enregistrement de mes préférences alimentaires pour la
            compatibilité des repas.
          </span>
        </label>
        <p className="pm-consent-help" id="profile-consent-help">
          Pour retirer cet accord, désélectionnez vos régimes, allergies et
          intolérances, puis enregistrez.
        </p>
      </div>
    </ProfileCard>
  );
  return (
    <>
      <ProfileCard
        title="Informations personnelles"
        save={() =>
          save([
            "firstName",
            "lastName",
            "city",
            "neighborhood",
            "phone",
            "birthDate",
          ])
        }
      >
        <p className="pm-profile__privacy">
          <img src="/account/fb0e2.svg" alt="" />
          {host
            ? "Les invités voient votre ville et votre quartier. L’adresse exacte est partagée une fois la réservation acceptée."
            : "Vos coordonnées restent privées. Les hôtes voient votre prénom et l’initiale de votre nom."}
        </p>
        <div className="pm-profile__fields">
          {field("firstName", "Prénom", "text", true)}
          {field("lastName", "Nom", "text", true)}
        </div>
        <div className="pm-profile__fields">
          {field("phone", "Téléphone", "tel")}
          <label>
            Email
            <input value={email} type="email" readOnly />
            <small>L’adresse de connexion est gérée par Auth0.</small>
          </label>
          {field("birthDate", "Date de naissance", "date")}
        </div>
        <div className="pm-profile__fields pm-profile__location">
          {field("city", "Ville", "text", true)}
          {field("neighborhood", "Quartier")}
        </div>
      </ProfileCard>
      <ProfileCard
        title="À propos de moi"
        save={() =>
          save(["description", "languages", "affinities", "publicInterests"])
        }
      >
        <div className="pm-profile__identity">
          <span className="pm-profile__avatar">
            {profile.firstName[0]}
            {profile.lastName[0]}
          </span>
          <div>
            <strong>
              {profile.firstName} {profile.lastName[0]}.
              {session.badges?.isVerified && (
                <img src="/experience/verified.svg" alt="Profil vérifié" />
              )}
            </strong>
            <p>
              <img src="/account/e3943.svg" alt="" />
              <span>
                {profile.city}
                {profile.neighborhood && `, quartier ${profile.neighborhood}`}
                {!host && (
                  <>
                    {" · "}
                    {mealsAttended} repas partagé{mealsAttended > 1 && "s"}
                  </>
                )}
                {memberSince && (
                  <time dateTime={memberSince}>
                    Membre depuis{" "}
                    {new Date(memberSince).toLocaleDateString("fr-FR", {
                      month: "long",
                      year: "numeric",
                      timeZone: "Europe/Paris",
                    })}
                  </time>
                )}
              </span>
            </p>
          </div>
        </div>
        <label className="pm-profile__group">
          <span className="pm-profile__subheading">Ma présentation</span>
          <span className="pm-profile__presentation">
            <textarea
              name="description"
              value={draft.description ?? ""}
              maxLength={1000}
              onChange={(e) => change("description", e.target.value)}
            />
            <small>{draft.description?.length ?? 0} / 1 000 caractères</small>
          </span>
        </label>
        <div className="pm-profile__languages">
          {choices("languages", "Langues parlées", true)}
        </div>
        <div className="pm-profile__interests">
          <h3>Mes centres d’intérêt</h3>
          <p>
            Vous choisissez les intérêts à partager sur votre profil public. Les
            autres restent privés.
          </p>
          {choices(
            "affinities",
            "Choisissez au moins un centre d’intérêt",
            true,
          )}
        </div>
        <PreferenceChoices
          label="Intérêts visibles sur mon profil public"
          options={draft.affinities}
          value={draft.publicInterests.filter((v) =>
            draft.affinities.includes(v),
          )}
          onChange={(value) => change("publicInterests", value)}
          custom={false}
        />
      </ProfileCard>
      {children}
      {host ? (
        <details className="pm-profile__options pm-profile__guest-options">
          <summary>Mes préférences d’invité</summary>
          {preferences}
        </details>
      ) : (
        preferences
      )}
    </>
  );
}
