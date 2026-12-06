import "./push"; // reads the Android app's details from the address before anything else
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@shared/app.css";
import "./member.css";
import { AuthProvider, PrefsProvider, ToastProvider } from "@shared/core";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PrefsProvider>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </PrefsProvider>
  </StrictMode>,
);

if ("serviceWorker" in navigator && location.hostname !== "localhost") navigator.serviceWorker.register("/sw.js").catch(() => {});
