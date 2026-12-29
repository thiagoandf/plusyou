import { MoonIcon, PlusIcon, SunIcon } from "@phosphor-icons/react";
import { canManageUsers } from "@plusyou/core";
import { useEffect, useRef, useState } from "react";
import { Link, Outlet, ScrollRestoration, useLocation } from "react-router";
import { useUsingSavedCopy } from "../api/saved-copy.ts";
import { setSession, useUser } from "../api/session.ts";
import { SITE_NAME } from "../config.ts";
import { setLanguage, useLanguage, useMessages } from "../i18n/index.ts";
import { hasUpdate } from "../lib/pwa.ts";
import { actorName } from "./EventList.tsx";
import { setTheme, useTheme } from "../lib/theme.ts";
import { Converter } from "./Converter.tsx";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { SignInDialog } from "./SignInDialog.tsx";

/** Moves to a newly deployed version when the reader changes page. */
function useUpdateOnNavigation() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (hasUpdate()) window.location.reload();
  }, [pathname]);
}

export function Layout() {
  const messages = useMessages();
  const m = messages.layout;
  const language = useLanguage();
  const user = useUser();
  const theme = useTheme();
  const usingSavedCopy = useUsingSavedCopy();
  const [converterOpen, setConverterOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  useUpdateOnNavigation();

  return (
    <>
      <header className="site-header">
        <div>
          <Link to="/" className="brand" aria-label={SITE_NAME}>
            <img src="/favicon.svg" alt="" />
            <strong>{SITE_NAME}</strong>
          </Link>
          <nav aria-label={m.navigation}>
            <button type="button" className="link-button" aria-expanded={converterOpen} onClick={() => setConverterOpen(!converterOpen)}>
              {m.converter}
            </button>
            {user && canManageUsers(user) && <Link to="/admin" className="link-button admin-link">{m.admin}</Link>}
            {user ? (
              <Link to="/new" className="button add-recipe" aria-label={m.addRecipe}>
                <PlusIcon aria-hidden="true" /><span>{m.addRecipe}</span>
              </Link>
            ) : (
              <button type="button" className="link-button" onClick={() => setSigningIn(true)}>{m.signIn}</button>
            )}
            <button
              type="button"
              className="icon-button theme-toggle"
              aria-label={theme === "dark" ? m.lightMode : m.darkMode}
              title={theme === "dark" ? m.lightMode : m.darkMode}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
            <LanguageSwitch value={language} onChange={setLanguage} label={m.language} short />
          </nav>
        </div>
      </header>
      <main>
        {usingSavedCopy && <p className="saved-copy" role="status">{m.savedCopy}</p>}
        <Outlet />
      </main>
      {user && (
        <footer className="site-footer">
          {m.signedInAs(actorName(user, messages), messages.roles[user.role])}{" "}
          {canManageUsers(user) && <Link to="/admin" className="link-button">{messages.people.pageTitle}</Link>}
          <button type="button" className="link-button" onClick={() => setSession(null)}>{m.signOut}</button>
        </footer>
      )}
      {converterOpen && <Converter onClose={() => setConverterOpen(false)} />}
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
      <ScrollRestoration />
    </>
  );
}
