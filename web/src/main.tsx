import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-bangla/wdth.css";
import "@fontsource/galada/bengali-400.css";
import "./styles.css";
import App from "./App";
import { I18nProvider } from "./i18n";
import { startIntro } from "./intro";

startIntro();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
