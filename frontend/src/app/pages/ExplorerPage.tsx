import { useEffect, useRef, useState, type FormEvent } from "react";
import { ExperienceCards } from "../components/ExperienceCards";
import { useSession } from "../Session";
import { suggestions } from "../profile";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";

const cuisines = [
  ["Français", "française", "/explorer/d7552.png"],
  ["Asiatique", "asiatique", "/explorer/b34b8.png"],
  ["Italien", "italienne", "/explorer/e5554.png"],
  ["Japonais", "japonaise", "/explorer/ceee7.png"],
  ["Indienne", "indienne", "/explorer/fa324.png"],
  ["Mexicaine", "mexicaine", "/explorer/c06a3.png"],
  ["Libanaise", "libanaise", "/home/BackgroundImage.webp"],
  ["Créole", "créole", "/home/BackgroundImage2.webp"],
  ["Américaine", "américaine", "/home/BackgroundImage3.webp"],
  ["Turque", "turque", "/ready/imgImage3-about.png"],
] as const;
export function ExplorerPage() {
  const { user } = useSession();
  const [filters, setFilters] = useState("");
  const [date, setDate] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const slider = useRef<HTMLDivElement>(null);
  const filterRoot = useRef<HTMLDivElement>(null);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const [canScrollBack, setCanScrollBack] = useState(false);
  const [canScrollForward, setCanScrollForward] = useState(true);

  useEffect(() => {
    const row = slider.current;
    if (!row) return;
    const update = () => {
      setCanScrollBack(row.scrollLeft > 2);
      setCanScrollForward(
        row.scrollLeft + row.clientWidth < row.scrollWidth - 2,
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, [user]);

  useEffect(() => {
    if (!expanded) return;
    filterRoot.current
      ?.querySelector<HTMLSelectElement>("select")
      ?.focus({ preventScroll: true });
    const dismiss = (event: PointerEvent) => {
      if (!filterRoot.current?.contains(event.target as Node))
        setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExpanded(false);
        filterToggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);

  function closeFilters() {
    setExpanded(false);
    filterToggle.current?.focus();
  }
  function scrollCuisines(direction: -1 | 1) {
    const row = slider.current;
    if (!row) return;
    const card = row.querySelector<HTMLButtonElement>(".pm-cuisine");
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const step = (card?.getBoundingClientRect().width || 160) + gap;
    const visible = Math.max(1, Math.floor((row.clientWidth + gap) / step));
    const index =
      direction < 0
        ? Math.ceil(row.scrollLeft / step - 0.01)
        : Math.floor(row.scrollLeft / step + 0.01);
    row.scrollTo({
      left: Math.max(0, (index + direction * visible) * step),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (String(value).trim()) params.set(key, String(value).trim());
    }
    setFilters(params.toString());
    if (expanded) closeFilters();
  }
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-explorer">
        <header className="pm-explorer__heading">
          <h1>Explorer les expériences</h1>
          <p>
            {user && total
              ? `${total} expérience${total > 1 ? "s" : ""} disponible${total > 1 ? "s" : ""} près de chez vous`
              : "Voir les expériences disponibles près de chez vous"}
          </p>
        </header>
        {!user && (
          <a className="pm-explorer__banner" href="#/connexion">
            Connectez-vous pour en voir plus !
          </a>
        )}
        {user && (
          <div className="pm-explorer__tools">
            <form
              id="explorer-search"
              className="pm-explorer__search"
              onSubmit={search}
              onReset={() => {
                setDate("");
                setCuisine("");
                setFilters("");
              }}
            >
              <label>
                <span>
                  <img src="/explorer/e14bc.svg" alt="" />
                  Adresse
                </span>
                <input name="city" placeholder="Où ?" maxLength={80} />
              </label>
              <label>
                <span>
                  <img src="/explorer/25efc.svg" alt="" />
                  Date
                </span>
                <span className="pm-explorer__date">
                  <input
                    name="date"
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                  />
                  {!date && (
                    <span
                      className="pm-explorer__date-placeholder"
                      aria-hidden="true"
                    >
                      Quand ?
                    </span>
                  )}
                </span>
              </label>
              <label>
                <span>
                  <img src="/explorer/ae339.svg" alt="" />
                  Cuisine
                </span>
                <input
                  name="cuisine"
                  placeholder="Pays, cuisine…"
                  maxLength={80}
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                />
              </label>
              <button className="pm-button" type="submit">
                Rechercher <img src="/explorer/5363d.svg" alt="" />
              </button>
            </form>
            <section
              className="pm-explorer__categories"
              aria-labelledby="cuisines-title"
            >
              <h2 id="cuisines-title">Qu’est-ce qui vous fait envie ?</h2>
              <div className="pm-explorer__slider">
                <button
                  type="button"
                  aria-label="Catégories précédentes"
                  aria-controls="explorer-cuisines"
                  disabled={!canScrollBack}
                  onClick={() => scrollCuisines(-1)}
                >
                  <img src="/explorer/a6a76.svg" alt="" />
                </button>
                <div
                  ref={slider}
                  id="explorer-cuisines"
                  className="pm-explorer__cuisines"
                  role="region"
                  aria-label="Catégories de cuisine"
                >
                  {cuisines.map(([label, value, asset], i) => (
                    <button
                      type="button"
                      key={value}
                      className={`pm-cuisine pm-cuisine--${i}${i >= 6 ? " pm-cuisine--photo" : ""}`}
                      aria-pressed={cuisine === value}
                      onClick={() => {
                        const next = cuisine === value ? "" : value;
                        setCuisine(next);
                        const p = new URLSearchParams(filters);
                        next ? p.set("cuisine", next) : p.delete("cuisine");
                        setFilters(p.toString());
                      }}
                    >
                      <span>
                        <img src={asset} alt="" />
                      </span>
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Catégories suivantes"
                  aria-controls="explorer-cuisines"
                  disabled={!canScrollForward}
                  onClick={() => scrollCuisines(1)}
                >
                  <img src="/explorer/b561b.svg" alt="" />
                </button>
              </div>
            </section>
            <div className="pm-explorer__filter-root" ref={filterRoot}>
              <span className="pm-explorer__count" role="status">
                {total !== null && `${total} expérience${total > 1 ? "s" : ""}`}
              </span>
              <button
                ref={filterToggle}
                className="pm-explorer__filter-toggle"
                type="button"
                aria-expanded={expanded}
                aria-controls="explorer-filters"
                aria-haspopup="dialog"
                onClick={() => setExpanded(!expanded)}
              >
                <img src="/explorer/0c500.svg" alt="" />
                Filtres
              </button>
              <div
                id="explorer-filters"
                className="pm-explorer__filter-panel"
                hidden={!expanded}
                role="dialog"
                aria-labelledby="explorer-filters-title"
              >
                <div className="pm-explorer__filter-heading">
                  <h3 id="explorer-filters-title">Filtrer les expériences</h3>
                  <button
                    type="button"
                    aria-label="Fermer les filtres"
                    onClick={closeFilters}
                  >
                    ×
                  </button>
                </div>
                <label>
                  Régime alimentaire
                  <select name="diet" form="explorer-search">
                    <option value="">Tous</option>
                    <option value="vegetarian">Végétarien</option>
                    <option value="vegan">Végétalien</option>
                    <option value="sans gluten">Sans gluten</option>
                    <option value="sans lactose">Sans lactose</option>
                    <option value="halal">Halal</option>
                    <option value="casher">Casher</option>
                  </select>
                </label>
                <label>
                  Langue
                  <input
                    name="language"
                    form="explorer-search"
                    placeholder="Ex. Français"
                    list="explorer-languages"
                    maxLength={80}
                  />
                  <datalist id="explorer-languages">
                    {suggestions.languages.map((label) => (
                      <option key={label} value={label} />
                    ))}
                  </datalist>
                </label>
                <div className="pm-explorer__filter-actions">
                  <button
                    className="pm-button"
                    type="reset"
                    form="explorer-search"
                  >
                    Réinitialiser
                  </button>
                  <button
                    className="pm-button"
                    type="submit"
                    form="explorer-search"
                  >
                    Appliquer
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="pm-explorer__content">
          <ExperienceCards filters={filters} onTotalChange={setTotal} />
        </div>
      </main>
      <HomeFooter />
    </div>
  );
}
