import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@fontsource/shantell-sans/700.css";
import "@fontsource/victor-mono/500.css";
import "./styles/tokens.css";
import "./styles/app.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Élément racine introuvable.");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
