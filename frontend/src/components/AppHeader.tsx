import type { Domain, KnowledgeSpace, User } from "../api/types.js";
import { hrefFor, type Route } from "../router.js";
import { SessionPanel } from "./SessionPanel.js";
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

  return (
    <header className="topbar">
      <a className="wordmark" href={hrefFor({ view: "index" })}>
        <img className="wordmark-symbol" src="/brand/xpansive-mark.svg?v=20260805-5" alt="" />
        Xpansive
      </a>
      <span className="topbar-divider" aria-hidden="true" />
      {knowledgeSpaces.length > 0 && <label className="knowledge-space-switch"><span className="sr-only">Espacio de conocimiento</span><select aria-label="Espacio de conocimiento" value={knowledgeSpace} onChange={(event) => onKnowledgeSpaceChanged(event.target.value)}>{knowledgeSpaces.map((space) => <option key={space.id} value={space.code}>{space.name}</option>)}</select></label>}
      <nav className="topbar-nav" aria-label="Vistas">
        <NavLink href={hrefFor({ view: "index" })} active={route.view === "index"}>{t("home")}</NavLink>
        <NavLink href={hrefFor({ view: "map" })} active={route.view === "map"}>{t("map")}</NavLink>
        <NavLink href={hrefFor({ view: "routes", domain: routesDomain })} active={inRoutes}>{t("routes")}</NavLink>
        {user != null && (
          <NavLink
            href={hrefFor({ view: "proposals" })}
            active={route.view === "proposals" || route.view === "proposal"}
          >
            {t("proposals")}
          </NavLink>
        )}
        {canAdmin && (
          <NavLink
            href={hrefFor({ view: "users" })}
            active={route.view === "users" || route.view === "domains" || route.view === "system-status"}
          >
            {t("admin")}
          </NavLink>
        )}
      </nav>
      {inRoutes && <RoutesDomainPicker domain={routesDomain} domains={domains} />}
      <div className="topbar-spacer" />
      <label className="language-switch"><span className="sr-only">{t("language")}</span><select aria-label={t("language")} value={locale} onChange={(event) => setLocale(event.target.value as "es" | "en")}><option value="es">ES</option><option value="en">EN</option></select></label>
      <SessionPanel user={user ?? null} onSignedIn={onSignedIn} onSignedOut={onSignedOut} />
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
        onChange={(event) => { window.location.hash = hrefFor({ view: "routes", domain: event.target.value }); }}
      >
        {current === undefined && <option value={domain}>{domain}</option>}
        {domains.map((item) => <option key={item.code} value={item.code}>{localizeDomain(item, locale).name}</option>)}
      </select>
    </label>
  );
}
