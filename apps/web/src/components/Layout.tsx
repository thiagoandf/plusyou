import { CookingPotIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, Outlet, ScrollRestoration } from "react-router";
import { setToken, useCanEdit } from "../api/session.ts";
import { SITE_NAME, SITE_SUBTITLE } from "../config.ts";
import { Converter } from "./Converter.tsx";
import { SignInDialog } from "./SignInDialog.tsx";

export function Layout() {
  const canEdit = useCanEdit();
  const [converterOpen, setConverterOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  return (
    <>
      <header className="site-header">
        <div>
          <Link to="/" className="brand">
            <CookingPotIcon aria-hidden="true" />
            <span><strong>{SITE_NAME}</strong> <small>{SITE_SUBTITLE}</small></span>
          </Link>
          <nav aria-label="Main">
            <button type="button" className="link-button" aria-expanded={converterOpen} onClick={() => setConverterOpen(!converterOpen)}>
              Converter
            </button>
            {canEdit ? (
              <Link to="/new" className="button">Add recipe</Link>
            ) : (
              <button type="button" className="link-button" onClick={() => setSigningIn(true)}>Sign in</button>
            )}
          </nav>
        </div>
      </header>
      <main><Outlet /></main>
      {canEdit && (
        <footer className="site-footer">
          You can edit on this device.{" "}
          <button type="button" className="link-button" onClick={() => setToken(null)}>Sign out</button>
        </footer>
      )}
      {converterOpen && <Converter onClose={() => setConverterOpen(false)} />}
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
      <ScrollRestoration />
    </>
  );
}
