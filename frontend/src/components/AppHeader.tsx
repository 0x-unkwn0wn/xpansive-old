import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { Domain, KnowledgeSpace, User } from "../api/types.js";
import { hrefFor, navigate, type Route } from "../router.js";
import { OPEN_LOGIN_EVENT, SessionPanel } from "./SessionPanel.js";
import { useI18n } from "../i18n.js";
import { localizeDomain } from "../domainLocalization.js";

interface Props {
  route: Route;
  routesDomain: string;
  domains: Domain[];
  knowledgeSpaces: KnowledgeSpace[];
  knowledgeSpace: string;
  onKnowledgeSpaceChanged: (code: string) => void;
  user: User | null | undefined;
  onSignedIn: (user: User) => void;
  onSignedOut: () => void;
}

export function AppHeader({ route, routesDomain, domains, knowledgeSpaces, knowledgeSpace, onKnowledgeSpaceChanged, user, onSignedIn, onSignedOut }: Props) {
  const { locale, setLocale, t } = useI18n();
  const inRoutes = ["routes", "route", "route-editor"].includes(route.view);
  const canAdmin = user?.role === "admin";
  const canReviewTranslations = user?.role === "reviewer" || canAdmin;
  const [menuOpen, setMenuOpen] = useState(false);
  const wordmarkTaps = useRef(0);
  const wordmarkTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMenuOpen(false);
    wordmarkTaps.current = 0;
    if (wordmarkTapTimer.current !== null) clearTimeout(wordmarkTapTimer.current);
    wordmarkTapTimer.current = null;
  }, [route]);

  useEffect(() => () => {
    if (wordmarkTapTimer.current !== null) clearTimeout(wordmarkTapTimer.current);
  }, []);

  const handleWordmarkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (route.view !== "index" || user != null) return;
    event.preventDefault();
    wordmarkTaps.current += 1;
    if (wordmarkTapTimer.current !== null) clearTimeout(wordmarkTapTimer.current);
    if (wordmarkTaps.current >= 5) {
      wordmarkTaps.current = 0;
      wordmarkTapTimer.current = null;
      window.dispatchEvent(new Event(OPEN_LOGIN_EVENT));
      return;
    }
    wordmarkTapTimer.current = setTimeout(() => {
      wordmarkTaps.current = 0;
      wordmarkTapTimer.current = null;
    }, 2_000);
  };

  return (
    <header className="topbar">
      <a className="wordmark" href={hrefFor({ view: "index" })} onClick={handleWordmarkClick}>
        <img className="wordmark-symbol" src="/brand/xpansive-mark.svg?v=20260805-5" alt="" />
        Xpansive
      </a>
      <button className="mobile-menu-toggle" type="button" aria-label={menuOpen ? (locale === "en" ? "Close navigation" : "Cerrar navegación") : (locale === "en" ? "Open navigation" : "Abrir navegación")} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen((open) => !open)}>
        <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
      </button>
      <div className={`topbar-content${menuOpen ? " is-open" : ""}`} id="primary-navigation">
      <span className="topbar-divider" aria-hidden="true" />
      {knowledgeSpaces.length > 0 && <label className="knowledge-space-switch"><span className="sr-only">{locale === "en" ? "Knowledge space" : "Espacio de conocimiento"}</span><select aria-label={locale === "en" ? "Knowledge space" : "Espacio de conocimiento"} value={knowledgeSpace} onChange={(event) => { onKnowledgeSpaceChanged(event.target.value); setMenuOpen(false); }}>{knowledgeSpaces.map((space) => <option key={space.id} value={space.code}>{space.name}</option>)}</select></label>}
      <nav className="topbar-nav" aria-label={locale === "en" ? "Views" : "Vistas"} onClick={() => setMenuOpen(false)}>
        <NavLink href={hrefFor({ view: "index" })} active={route.view === "index"}>{t("home")}</NavLink>
        <NavLink href={hrefFor({ view: "map" })} active={route.view === "map"}>{t("map")}</NavLink>
        <NavLink href={hrefFor({ view: "routes", domain: routesDomain })} active={inRoutes}>{t("routes")}</NavLink>
        <NavLink href={hrefFor({ view: "search", q: "" })} active={route.view === "search"}>{locale === "en" ? "Search" : "Buscar"}</NavLink>
        <NavLink href={hrefFor({ view: "learning-progress" })} active={route.view === "learning-progress"}>{locale === "en" ? "My learning" : "Mi aprendizaje"}</NavLink>
        {user != null && (
          <NavLink
            href={hrefFor({ view: "proposals" })}
            active={route.view === "proposals" || route.view === "proposal"}
          >
            {t("proposals")}
          </NavLink>
        )}
        {canReviewTranslations && !canAdmin && (
          <NavLink href={hrefFor({ view: "translation-review" })} active={route.view === "translation-review"}>
            {locale === "en" ? "Translations" : "Traducciones"}
          </NavLink>
        )}
        {canAdmin && (
          <NavLink
            href={hrefFor({ view: "users" })}
            active={route.view === "users" || route.view === "domains" || route.view === "system-status" || route.view === "translation-review"}
          >
            {t("admin")}
          </NavLink>
        )}
      </nav>
      {inRoutes && <RoutesDomainPicker domain={routesDomain} domains={domains} />}
      <div className="topbar-spacer" />
      <label className="language-switch"><span className="sr-only">{t("language")}</span><select aria-label={t("language")} value={locale} onChange={(event) => setLocale(event.target.value as "es" | "en")}><option value="es">ES</option><option value="en">EN</option></select></label>
      <SessionPanel user={user ?? null} onSignedIn={onSignedIn} onSignedOut={onSignedOut} />
      </div>
    </header>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return <a className="navlink" href={href} aria-current={active ? "page" : undefined}>{children}</a>;
}

function RoutesDomainPicker({ domain, domains }: { domain: string; domains: Domain[] }) {
  const { locale, t } = useI18n();
  const current = domains.find((item) => item.code === domain);
  const label = current === undefined ? domain : localizeDomain(current, locale).name;
  if (domains.length <= 1) {
    return <p className="domain-switch is-static"><span className="domain-switch-eyebrow">{t("routesOf")}</span>{label}</p>;
  }
  return (
    <label className="domain-switch">
      <span className="domain-switch-eyebrow">{t("routesOf")}</span>
      <select
        value={domain}
        onChange={(event) => navigate({ view: "routes", domain: event.target.value })}
      >
        {current === undefined && <option value={domain}>{domain}</option>}
        {domains.map((item) => <option key={item.code} value={item.code}>{localizeDomain(item, locale).name}</option>)}
      </select>
    </label>
  );
}
