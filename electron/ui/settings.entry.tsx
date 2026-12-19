/**
 * Entry of settings.html: screen Setup / Settings (Settings.tsx) + the footer of the window (AppFooter.tsx).
 * A separate small bundle on purpose: this page has to work when the app is not configured yet, so it loads
 * nothing of the UI of the tool (which calls the /agents_md endpoints right away).
 */
import React from "react";

import { createRoot } from "react-dom/client";

import Settings from "./Settings.tsx";

import AppFooter from "./AppFooter.tsx";

import UrlBar from "./UrlBar.tsx";

import "./shell.css";

createRoot(document.getElementById("app")!).render(<Settings />);

createRoot(document.getElementById("app_footer")!).render(<AppFooter />);

// address bar of the window: link of the page the window is on
createRoot(document.getElementById("app_urlbar")!).render(<UrlBar />);
