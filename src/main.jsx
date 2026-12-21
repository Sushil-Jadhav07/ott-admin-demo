import "@fontsource/bebas-neue/400.css";
import "@fontsource-variable/inter/index.css";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { installDownloads } from "./demo/transport";

installDownloads();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter><App /></BrowserRouter>
  </StrictMode>,
);
