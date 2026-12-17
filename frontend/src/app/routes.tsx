import { lazy, Suspense } from "react";
import type { RouteObject } from "react-router";
import { FixturesPage } from "../pages/FixturesPage";
import { MyTeamPage } from "../pages/MyTeamPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { ScoutPage } from "../pages/ScoutPage";
import { Layout } from "./Layout";

// Design exploration (dev server only): the Predictions page with a variant switcher. The DEV check
// is replaced by `false` in production builds, so the import and every variant are dropped there.
const DesignLab =
  import.meta.env.DEV && import.meta.env.MODE !== "test" ? lazy(() => import("../design-lab/predictions/DesignLab")) : null;
const predictionsPage = DesignLab ? (
  <Suspense fallback={null}>
    <DesignLab />
  </Suspense>
) : (
  <ScoutPage />
);

/**
 * Every page of the app. To add one, add a route here; FastAPI already serves
 * index.html for any non-API path, so deep links work in production too.
 */
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: predictionsPage },
      { path: "my-team", element: <MyTeamPage /> },
      { path: "fixtures", element: <FixturesPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
