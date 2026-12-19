/**
 * Entry of notfound.html: screen "404" (NotFound.tsx) + address bar (UrlBar.tsx) + footer (AppFooter.tsx) of the
 * window. A separate small bundle, as settings.entry.tsx: nothing of the UI of the tool is loaded.
 */
import React from "react";

import { createRoot } from "react-dom/client";

import NotFound from "./NotFound.tsx";

import AppFooter from "./AppFooter.tsx";

import UrlBar from "./UrlBar.tsx";

import "./shell.css";

createRoot(document.getElementById("app")!).render(<NotFound />);

createRoot(document.getElementById("app_footer")!).render(<AppFooter />);

createRoot(document.getElementById("app_urlbar")!).render(<UrlBar />);
