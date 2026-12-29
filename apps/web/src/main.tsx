import "@fontsource-variable/jetbrains-mono";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/pages.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Layout } from "./components/Layout.tsx";
import { startOffline } from "./lib/pwa.ts";
import { AdminPage } from "./pages/AdminPage.tsx";
import { EditPage } from "./pages/EditPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { RecipePage } from "./pages/RecipePage.tsx";

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/new", element: <EditPage key="new" /> },
      { path: "/recipes/:slug", element: <RecipePage /> },
      { path: "/recipes/:slug/edit", element: <EditPage key="edit" /> },
      { path: "/admin", element: <AdminPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

void startOffline();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
