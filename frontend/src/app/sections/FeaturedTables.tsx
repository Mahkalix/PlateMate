import { ExperienceCards } from "../components/ExperienceCards";

export function FeaturedTables() {
  return (
    <section id="tables" className="pm-featured pm-container">
      <header className="pm-section-heading">
        <p className="pm-eyebrow">Expériences à la une</p>
        <h2>
          <a href="#/explorer">Des tables qui ont du caractère.</a>
        </h2>
      </header>
      <ExperienceCards featured />
    </section>
  );
}
