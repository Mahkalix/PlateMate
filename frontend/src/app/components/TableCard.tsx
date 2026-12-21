type TableCardProps = {
  host: string;
  title: string;
  photo?: string;
  portrait?: string;
  photoUrl?: string | null;
  interests?: string[];
  variant?: "filled" | "outline";
  mobileDetails?: string;
} & (
  | { href: string; onSelect?: never; preview?: never }
  | { href?: never; onSelect: () => void; preview?: never }
  | { href?: never; onSelect?: never; preview: true }
);

export function TableCard({
  host,
  title,
  photo,
  portrait,
  onSelect,
  href,
  variant = "filled",
  photoUrl,
  interests = ["Musique", "Jiu Jitsu", "Films"],
  preview,
  mobileDetails,
}: TableCardProps) {
  const poster = (
    <>
      <span className="pm-table-card__frame">
        {photoUrl || photo ? (
          <img
            className="pm-table-card__meal"
            src={photoUrl || "/home/" + photo + ".webp"}
            alt=""
            loading="lazy"
          />
        ) : (
          <img
            className="pm-table-card__placeholder"
            src="/ready/fabb4.svg"
            alt="Photo à ajouter"
          />
        )}
        <span className="pm-table-card__paper" aria-hidden="true" />
        <strong className="pm-table-card__title">
          <span>{title}</span>
        </strong>
        <span className="pm-table-card__interests">
          {interests.length ? "Mes intérêts :" : ""}
          <span className="pm-table-card__tags">
            {interests.slice(0, 3).map((interest) => (
              <span key={interest}>{interest}</span>
            ))}
          </span>
        </span>
        <span className="pm-table-card__arrow" aria-hidden="true">
          <img
            src={
              variant === "outline" ? "/ready/54d67.svg" : "/home/ArrowLeft.svg"
            }
            alt=""
          />
        </span>
      </span>
      <span className="pm-table-card__portrait">
        {portrait ? (
          <img src={"/home/" + portrait + ".webp"} alt="" />
        ) : (
          <span className="pm-table-card__initial" aria-hidden="true">
            {host.slice(0, 1)}
          </span>
        )}
        {host}
      </span>
    </>
  );
  const content = mobileDetails ? (
    <>
      <span className="pm-table-card__poster">{poster}</span>
      <span className="pm-table-card__mobile-details">
        <span className="pm-table-card__interests-heading">
          {interests.length ? "Mes intérêts :" : `Chez ${host}`}
        </span>
        <span className="pm-table-card__tags">
          {interests.slice(0, 3).map((interest) => (
            <span key={interest}>{interest}</span>
          ))}
        </span>
        <span className="pm-table-card__arrow" aria-hidden="true">
          <img src="/ready/54d67.svg" alt="" />
        </span>
      </span>
    </>
  ) : (
    poster
  );
  const label =
    (mobileDetails ? mobileDetails + " · " : "") + title + " avec " + host;
  const className = `pm-table-card pm-table-card--${variant}${!photoUrl && !photo ? " pm-table-card--empty" : ""}${mobileDetails ? " pm-table-card--mobile-row" : ""}`;
  if (preview)
    return (
      <article className={className} aria-label={`Aperçu : ${label}`}>
        {content}
      </article>
    );
  return href ? (
    <a href={href} className={className} aria-label={label}>
      {content}
    </a>
  ) : (
    <button
      type="button"
      className={className}
      aria-label={label}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}
