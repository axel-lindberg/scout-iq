import type { RouteObject } from "react-router";
import { AccountPage, RequireAuth, SignInPage } from "../features/auth/AuthPages";
import { FixturesPage } from "../pages/FixturesPage";
import { MyTeamPage } from "../pages/MyTeamPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { PathsPage } from "../pages/PathsPage";
import { PrivacyPage } from "../pages/PrivacyPage";
import { ScoutPage } from "../pages/ScoutPage";
import { Layout } from "./Layout";

/**
 * Every page of the app. To add one, add a route here; FastAPI already serves
 * index.html for any non-API path, so deep links work in production too.
 */
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <ScoutPage /> },
      {
        path: "my-team",
        element: (
          <RequireAuth page="My team">
            <MyTeamPage />
          </RequireAuth>
        ),
      },
      {
        path: "paths",
        element: (
          <RequireAuth page="Paths">
            <PathsPage />
          </RequireAuth>
        ),
      },
      { path: "fixtures", element: <FixturesPage /> },
      { path: "sign-in", element: <SignInPage /> },
      { path: "account", element: <AccountPage /> },
      { path: "privacy", element: <PrivacyPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
