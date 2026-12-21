type TableCardProps = {
  host: string;
  title: string;
  demo?: boolean;
  city?: string;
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
  demo,
  city,
  portrait,
  onSelect,
  href,
  variant = "filled",
  photoUrl,
  interests = [],
  preview,
  mobileDetails,
}: TableCardProps) {
  const poster = (
    <>
      <span className="pm-table-card__frame">
        {photoUrl ? (
          <img
            className="pm-table-card__meal"
            src={photoUrl}
            alt=""
            loading="lazy"
          />
        ) : preview ? (
          <img
            className="pm-table-card__placeholder"
            src="/ready/fabb4.svg"
            alt="Photo à ajouter"
          />
        ) : (
          <span className="pm-table-card__cloth" aria-hidden="true" />
        )}
        {demo && <span className="pm-table-card__demo">Démo</span>}
        <span className="pm-table-card__paper" aria-hidden="true" />
        <strong className="pm-table-card__title">
          <span>{title}</span>
        </strong>
        <span className="pm-table-card__interests">
          {interests.length ? "Mes intérêts :" : !preview && city}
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
          <img src={portrait} alt="" loading="lazy" />
        ) : (
          <span className="pm-table-card__initial" aria-hidden="true">
            {host.slice(0, 1)}
          </span>
        )}
        <span className="pm-table-card__name">{host}</span>
      </span>
    </>
  );
  const content = mobileDetails ? (
    <>
      <span className="pm-table-card__poster">{poster}</span>
      <span className="pm-table-card__mobile-details">
        <span className="pm-table-card__interests-heading">
          {interests.length ? "Mes intérêts :" : city || `Chez ${host}`}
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
    (mobileDetails ? mobileDetails + " · " : "") +
    title +
    " avec " +
    host +
    (demo ? " · Démo" : "");
  const className = `pm-table-card pm-table-card--${variant}${!photoUrl ? " pm-table-card--empty" : ""}${mobileDetails ? " pm-table-card--mobile-row" : ""}`;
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
