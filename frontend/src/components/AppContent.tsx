import { Suspense, lazy } from "react";
import type { Domain, User } from "../api/types.js";
import type { RelationStyleMap } from "../relationStyle.js";
import { hrefFor, type Route } from "../router.js";
import { ConceptIndex } from "./ConceptIndex.js";
import { ErrorNotice } from "./ErrorNotice.js";
import type { ApiError } from "../api/client.js";
import { ArticleView } from "../views/ArticleView.js";
import { AreaView } from "../views/AreaView.js";
import { DomainAdminView } from "../views/DomainAdminView.js";
import { LearningRouteView } from "../views/LearningRouteView.js";
import { OverviewView } from "../views/OverviewView.js";
import { ProfileView } from "../views/ProfileView.js";
import { ProposalView } from "../views/ProposalView.js";
import { ProposalsView } from "../views/ProposalsView.js";
import { ProposeView } from "../views/ProposeView.js";
import { RouteEditorView } from "../views/RouteEditorView.js";
import { RoutesView } from "../views/RoutesView.js";
import { UserAdminView } from "../views/UserAdminView.js";
import { SystemStatusView } from "../views/SystemStatusView.js";
import { TranslationReviewView } from "../views/TranslationReviewView.js";
import { useI18n } from "../i18n.js";
import { SearchView } from "../views/SearchView.js";
import { LearningProgressView } from "../views/LearningProgressView.js";

const GraphMapView = lazy(() =>
  import("../views/GraphMapView.js").then((module) => ({ default: module.GraphMapView })),
);

interface Props {
  route: Route;
  domains: Domain[];
  knowledgeSpace: string;
  styles: RelationStyleMap;
  user: User | null | undefined;
  bootError: ApiError | null;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onUserUpdated: (user: User) => void;
  onSignedOut: () => void;
  onDomainsChanged: () => void;
}

export function AppContent(props: Props) {
  const { locale } = useI18n();
  const { route, styles, user, bootError } = props;
  if (bootError !== null) return <ErrorNotice title={locale === "en" ? "Could not connect to the API" : "Sin conexión con la API"} cause={bootError} />;
  if (route.view === "map") {
    // El foco y la perspectiva viajan en la query del mapa: es como una ficha manda
    // al lector al grafo completo sin que tenga que buscar su nodo.
    return <Suspense fallback={<p className="loading">{locale === "en" ? "Loading map…" : "Cargando el mapa…"}</p>}><GraphMapView styles={styles} domains={props.domains} knowledgeSpace={props.knowledgeSpace} focus={route.focus} perspective={route.perspective} /></Suspense>;
  }

  const canEdit = user != null;
  const canAdmin = user?.role === "admin";
  const activeSlug = route.view === "article" || route.view === "propose"
    ? route.slug
    : route.view === "propose-relation" ? route.triple.sourceSlug : null;

  return (
    <div className={`layout${props.sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      <ConceptIndex activeSlug={activeSlug} canEdit={canEdit} collapsed={props.sidebarCollapsed} onToggle={props.onToggleSidebar} domains={props.domains} knowledgeSpace={props.knowledgeSpace} />
      <main className="content">
        <RouteView {...props} canEdit={canEdit} canAdmin={canAdmin} />
      </main>
    </div>
  );
}

function RouteView(props: Props & { canEdit: boolean; canAdmin: boolean }) {
  const { locale } = useI18n();
  const { route, user, styles, canEdit, canAdmin } = props;
  const canReviewTranslations = user?.role === "reviewer" || canAdmin;
  if ((route.view === "propose" || route.view === "propose-relation" || route.view === "profile" || route.view === "proposals" || route.view === "proposal") && !canEdit) {
    return <SignInRequired pending={user === undefined} />;
  }
  if (["route-editor", "users", "domains", "system-status"].includes(route.view) && !canAdmin) {
    return <AdminRequired pending={user === undefined} />;
  }
  if (route.view === "translation-review" && !canReviewTranslations) return <ReviewerRequired pending={user === undefined} />;
  switch (route.view) {
    case "index": return <OverviewView canViewHistory={canEdit} domains={props.domains} knowledgeSpace={props.knowledgeSpace} />;
    case "search": return <SearchView initialQuery={route.q} knowledgeSpace={props.knowledgeSpace} />;
    case "learning-progress": return <LearningProgressView />;
    case "not-found": return <div className="notice"><h2>{locale === "en" ? "Page not found" : "Página no encontrada"}</h2><p>{locale === "en" ? "The requested route does not exist." : "La ruta solicitada no existe."}</p><a href={hrefFor({ view: "index" })}>{locale === "en" ? "Back to home" : "Volver al inicio"}</a></div>;
    case "article": return <ArticleView slug={route.slug} from={route.from} styles={styles} canEdit={canEdit} canCorrectTranslation={user?.role === "reviewer" || user?.role === "admin"} />;
    case "area": return <AreaView domain={route.domain} domains={props.domains} />;
    case "proposals": return <ProposalsView canEdit={canEdit} />;
    case "proposal": return <ProposalView id={route.id} actingUser={user ?? null} styles={styles} />;
    case "routes": return <RoutesView domain={route.domain} domains={props.domains} canAdmin={canAdmin} />;
    case "route": return <LearningRouteView domain={route.domain} slug={route.slug} block={route.block} canAdmin={canAdmin} />;
    case "route-editor": return <RouteEditorView domain={route.domain} slug={route.slug} />;
    case "users": return <><AdminTabs view="users" /><UserAdminView actingUserId={user!.id} /></>;
    case "domains": return <><AdminTabs view="domains" /><DomainAdminView onDomainsChanged={props.onDomainsChanged} /></>;
    case "system-status": return <><AdminTabs view="system-status" /><SystemStatusView /></>;
    case "translation-review": return <>{canAdmin && <AdminTabs view="translation-review" />}<TranslationReviewView /></>;
    case "profile": return <ProfileView user={user!} onUpdated={props.onUserUpdated} onSignedOut={props.onSignedOut} />;
    case "propose": return <ProposeView kind={route.kind} slug={route.slug} actingUser={user ?? null} />;
    case "propose-relation": return <ProposeView kind={route.kind} slug={null} triple={route.triple} actingUser={user ?? null} />;
  }
}

function ReviewerRequired({ pending }: { pending: boolean }) {
  const { locale } = useI18n(); const en = locale === "en";
  if (pending) return <p className="loading">{en ? "Loading…" : "Cargando…"}</p>;
  return <div className="notice"><h2>{en ? "Reviewer role required" : "Hace falta rol reviewer"}</h2><p>{en ? "Publishing reviewed translations requires a reviewer or administrator account." : "Publicar traducciones revisadas exige una cuenta reviewer o administradora."}</p></div>;
}

function SignInRequired({ pending }: { pending: boolean }) {
  const { locale } = useI18n(); const en = locale === "en";
  if (pending) return <p className="loading">{en ? "Loading…" : "Cargando…"}</p>;
  return <div className="notice"><h2>{en ? "Sign-in required" : "Hace falta una cuenta"}</h2><p>{en ? "Proposals are part of the private editorial process and require an active session." : "Las propuestas forman parte del proceso editorial privado y requieren una sesión iniciada."}</p><p>{en ? "Without an account, only current published knowledge is available." : "Sin cuenta solo se muestra el conocimiento publicado vigente."}</p></div>;
}

function AdminRequired({ pending }: { pending: boolean }) {
  const { locale } = useI18n(); const en = locale === "en";
  if (pending) return <p className="loading">{en ? "Loading…" : "Cargando…"}</p>;
  return <div className="notice"><h2>{en ? "Administrator role required" : "Hace falta rol admin"}</h2><p>{en ? "This section changes sensitive settings and requires an administrator account." : "Esta sección permite cambiar configuración sensible y exige una cuenta administradora."}</p></div>;
}

function AdminTabs({ view }: { view: "users" | "domains" | "system-status" | "translation-review" }) {
  const { locale } = useI18n();
  const c = locale === "en" ? { label: "Administration sections", users: "Users", domains: "Spaces and areas", translations: "Translations", status: "System status" } : { label: "Secciones de administración", users: "Usuarios", domains: "Espacios y áreas", translations: "Traducciones", status: "Estado del sistema" };
  return <nav className="admin-tabs" aria-label={c.label}><a className="admin-tab" href={hrefFor({ view: "users" })} aria-current={view === "users" ? "page" : undefined}>{c.users}</a><a className="admin-tab" href={hrefFor({ view: "domains" })} aria-current={view === "domains" ? "page" : undefined}>{c.domains}</a><a className="admin-tab" href={hrefFor({ view: "translation-review" })} aria-current={view === "translation-review" ? "page" : undefined}>{c.translations}</a><a className="admin-tab" href={hrefFor({ view: "system-status" })} aria-current={view === "system-status" ? "page" : undefined}>{c.status}</a></nav>;
}
