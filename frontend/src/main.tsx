import "@fontsource-variable/dm-sans/standard.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { SessionProvider } from "./app/Session";
import "../scss/app.scss";
import "../scss/8_sections/_live.scss";
import "../scss/8_sections/_profile-flow.scss";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SessionProvider>
      <a
        className="pm-skip-link"
        href="#contenu-principal"
        onClick={(event) => {
          event.preventDefault();
          const main = document.getElementById("contenu-principal");
          if (!main) return;
          main.focus({ preventScroll: true });
          main.scrollIntoView();
        }}
      >
        Aller au contenu principal
      </a>
      <App />
    </SessionProvider>
  </React.StrictMode>,
);
