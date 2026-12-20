import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
// Monospace numbers on My team and Fixtures, until those pages are redesigned.
import "@fontsource/ibm-plex-mono/500.css";
import "./styles.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { Analytics } from "@vercel/analytics/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { routes } from "./app/routes";
import { createQueryClient } from "./lib/queryClient";

const root = document.getElementById("root");
if (!root) throw new Error("#root element missing from index.html");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={createBrowserRouter(routes)} />
    </QueryClientProvider>
    {/* Vercel Web Analytics: page views without cookies; does nothing off Vercel. */}
    <Analytics />
  </StrictMode>,
);
