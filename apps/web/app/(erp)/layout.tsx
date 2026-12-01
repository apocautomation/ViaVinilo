"use client";

import Link from "next/link";
import { countsOf, dismiss, newLoudNotices, playChime, pruneDismissed, showSystemNotice, visibleNotices, type Dismissed, type Notice, type NoticeCounts } from "./notice-alerts";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronDown, Factory, LogOut, Search, Settings, X } from "lucide-react";
import { isBranchUser, PICKUP_LABELS, USER_ROLE_LABELS } from "@viavinilo/contracts";
import { api, clearSession, getToken, getUser, homeFor, saveSession, type SessionUser } from "../lib/api";
import { canOpen, findNavItem, navFor, type NavItem, type NavSection } from "./nav";
import { initials } from "./ui";

function MenuLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} className="menu-item" aria-current={active ? "page" : undefined} role="menuitem">
      <Icon size={17} strokeWidth={1.75} aria-hidden />
      <span>{item.label}</span>
      {item.badge && <span className="nav-badge">{item.badge}</span>}
      {!item.badge && item.stage && item.stage > 1 && <span className="nav-stage">E{item.stage}</span>}
    </Link>
  );
}

/** Apartado del menú superior que se despliega con un clic (D-033). */
function Dropdown({
  section,
  open,
  anyOpen,
  onToggle,
  active,
  current,
  extra,
}: {
  section: NavSection;
  open: boolean;
  /** Si ya hay un menú abierto, pasar el mouse por otro apartado lo abre (como en un menú de escritorio). */
  anyOpen: boolean;
  onToggle: (open: boolean) => void;
  active: boolean;
  current: NavItem | undefined;
  extra?: ReactNode;
}) {
  const wide = section.items.length > 5;
  const hoverOpenedAt = useRef(0);
  return (
    <div
      className="dd"
      onMouseEnter={() => {
        if (anyOpen && !open) {
          hoverOpenedAt.current = Date.now();
          onToggle(true);
        }
      }}
    >
      <button
        className="top-link"
        aria-haspopup="menu"
        aria-expanded={open}
        data-active={active}
        // Si se acaba de abrir al pasar el mouse, el clic no lo vuelve a cerrar.
        onClick={() => (open && Date.now() - hoverOpenedAt.current < 400 ? undefined : onToggle(!open))}
      >
        {section.title}
        <ChevronDown size={15} className="dd-chevron" aria-hidden />
      </button>
      {open && (
        <div className={`dd-panel${wide ? " dd-wide" : ""}`} role="menu" aria-label={section.title}>
          {extra}
          {section.items.map((item) => (
            <MenuLink key={item.href} item={item} active={current?.href === item.href} />
          ))}
        </div>
      )}
    </div>
  );
}

const DISMISSED_KEY = "vv:avisos-borrados";

/** Avisos borrados guardados en esta compu (D-129). Si no se puede leer, no hay ninguno borrado. */
function readDismissed(): Dismissed {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(DISMISSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Dismissed) : {};
  } catch {
    return {};
  }
}

/**
 * Campanita (D-067): avisos reales, calculados por la API. El punto rojo aparece solo si hay algo.
 * D-128: cuando aumenta algo importante (piden un asesor, un comprobante, mensajes nuevos) suena y, si
 * el navegador tiene permiso, sale un aviso del sistema aunque el ERP esté en otra pestaña.
 */
function NoticeBell({ isOwner }: { isOwner: boolean }) {
  const pathname = usePathname();
  const [data, setData] = useState<{ total: number; items: Notice[] }>({ total: 0, items: [] });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef<NoticeCounts | null>(null);
  // D-129: avisos borrados en esta compu, como en el iPhone.
  const [dismissed, setDismissed] = useState<Dismissed>(readDismissed);
  const saveDismissed = (next: Dismissed) => {
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // Sin almacenamiento (ventana privada): se borra solo mientras dure la página.
    }
  };

  useEffect(() => {
    const load = () => {
      if (!getToken()) return;
      api<{ total: number; items: Notice[] }>("/notifications")
        .then((next) => {
          const fresh = newLoudNotices(previous.current, next.items);
          if (fresh.length) {
            playChime();
            fresh.forEach(showSystemNotice);
          }
          previous.current = countsOf(next.items);
          setData(next);
          setDismissed((d) => pruneDismissed(d, next.items));
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 30_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [pathname]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const shown = visibleNotices(data.items, dismissed);
  const total = shown.reduce((n, i) => n + i.count, 0);
  const label = total > 0 ? `Avisos: ${total} ${total === 1 ? "pendiente" : "pendientes"}` : "Avisos: nada pendiente";
  return (
    <div className="bell" ref={ref}>
      <button className="icon-btn" aria-label={label} title="Avisos" aria-expanded={open} onClick={() => {
          setOpen(!open);
          // El permiso de avisos del sistema solo se puede pedir con un clic.
          if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
        }}>
        <Bell size={18} strokeWidth={1.75} />
        {total > 0 && <span className="icon-dot" data-receipt={shown.some((n) => n.kind === "receipt") || undefined} />}
      </button>
      {open && (
        <div className="bell-panel">
          <div className="bell-head">
            <strong>Avisos</strong>
            <span className="bell-actions">
              {shown.length > 0 && (
                <button type="button" onClick={() => saveDismissed(dismiss(dismissed, shown))}>
                  Borrar todo
                </button>
              )}
              {isOwner && <Link href="/configuracion?tab=avisos">Cambiar los tiempos</Link>}
            </span>
          </div>
          {shown.map((n) => (
            <div key={n.kind} className="bell-row" data-level={n.level} data-kind={n.kind}>
              <Link href={n.href} className="bell-item">
                <strong>{n.title}</strong>
                <small>{n.detail}</small>
              </Link>
              <button type="button" className="bell-dismiss" aria-label={`Borrar el aviso: ${n.title}`} title="Borrar" onClick={() => saveDismissed(dismiss(dismissed, shown, n.kind))}>
                <X size={15} aria-hidden />
              </button>
            </div>
          ))}
          {shown.length === 0 && <div className="bell-empty">No hay nada pendiente.</div>}
        </div>
      )}
    </div>
  );
}

/** "Dueño · Atención"; la sucursal dice cuál es (D-133): "Sucursal · Av. Chile". */
function roleLine(user: SessionUser | null): string {
  if (!user) return "";
  return [...user.roles.map((r) => USER_ROLE_LABELS[r]), ...(user.branch ? [PICKUP_LABELS[user.branch]] : [])].join(" · ");
}

/** Buscador, campanita, configuración, quién entró y salir. La sucursal no tiene campanita ni configuración (D-133). */
function HeaderTools({ user, onLogout }: { user: SessionUser | null; onLogout: () => void }) {
  const branch = user ? isBranchUser(user) : false;
  return (
    <div className="header-right">
      <label className="search search-compact">
        <Search size={16} aria-hidden />
        <input type="search" placeholder="Buscar…" aria-label="Buscar orden, cliente o comprobante" />
      </label>
      {!branch && (
        <>
          <NoticeBell isOwner={user?.roles.includes("OWNER") ?? false} />
          <Link href="/configuracion" className="icon-btn" aria-label="Configuración" title="Configuración">
            <Settings size={18} strokeWidth={1.75} />
          </Link>
        </>
      )}
      <div className="who-am-i" title={roleLine(user)}>
        <span className="avatar">{initials(user?.name, "··")}</span>
        <span className="who-text">
          <strong>{user?.name ?? "…"}</strong>
          <small>{roleLine(user)}</small>
        </span>
      </div>
      <button className="icon-btn" aria-label="Salir" title="Salir" onClick={onLogout}>
        <LogOut size={18} strokeWidth={1.75} />
      </button>
    </div>
  );
}

/** Estructura del ERP: barra superior con un menú desplegable por apartado (D-033). */
export default function ErpLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [sectors, setSectors] = useState<{ code: string; name: string }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  /** "Tableros por sector" es un desplegable dentro del menú Producción (D-064). */
  const [boardsToggle, setBoardsToggle] = useState<boolean | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setUser(getUser());
    // D-133: si el dueño le cambió el rol o la sucursal, el menú se acomoda sin volver a entrar.
    api<SessionUser>("/auth/me")
      .then((me) => {
        const token = getToken();
        if (token) saveSession(token, me);
        setUser(me);
      })
      .catch(() => undefined);
    const loadSectors = () => api<{ code: string; name: string }[]>("/sectors").then(setSectors).catch(() => undefined);
    void loadSectors();
    // "Administrar tableros" avisa cuando cambia la lista, así el menú se actualiza sin recargar (D-064).
    window.addEventListener("vv:sectors", loadSectors);
    return () => window.removeEventListener("vv:sectors", loadSectors);
  }, [router]);

  // D-133: la sucursal solo consulta pedidos; si entra a otra pantalla (un link, la barra de direcciones), vuelve a la suya.
  useEffect(() => {
    if (user && !canOpen(user.roles, pathname)) router.replace(homeFor(user));
  }, [user, pathname, router]);

  // Al navegar se cierra el menú.
  useEffect(() => {
    setOpen(null);
    setBoardsToggle(null);
  }, [pathname]);

  // Clic afuera o Escape cierran el menú.
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !navRef.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const current = findNavItem(pathname);
  const sectionOf = (s: NavSection) =>
    s.items.some((i) => i.href === current?.href) || (s.title === "Producción" && pathname.startsWith("/produccion"));
  // Arranca cerrado, salvo que ya estés parado en un tablero.
  const boardsOpen = boardsToggle ?? sectors.some((s) => pathname === `/produccion/${s.code}`);

  return (
    <div className="erp">
      <header className="topbar">
        <Link href={user ? homeFor(user) : "/inicio"} className="topbar-brand" aria-label="Inicio">
          <img src="/logo-isotipo.svg" alt="Via Vinilo" />
        </Link>

        <nav className="topnav" aria-label="Menú principal" ref={navRef}>
          {navFor(user?.roles ?? []).map((section) => {
            if (section.title === "Sistema") return null;
            // D-133: la sucursal tiene un solo ítem en Producción, pero igual necesita el desplegable de tableros.
            if (section.items.length === 1 && !(section.title === "Producción" && sectors.length > 0)) {
              const item = section.items[0]!;
              return (
                <Link key={item.href} href={item.href} className="top-link" data-active={current?.href === item.href}>
                  {item.label}
                </Link>
              );
            }
            return (
              <Dropdown
                key={section.title}
                section={section}
                open={open === section.title}
                anyOpen={open !== null}
                onToggle={(o) => setOpen(o ? section.title : null)}
                active={sectionOf(section)}
                current={current}
                extra={
                  section.title === "Producción" && sectors.length > 0 ? (
                    <>
                      <button
                        type="button"
                        className="menu-item menu-group"
                        aria-expanded={boardsOpen}
                        onClick={() => setBoardsToggle(!boardsOpen)}
                      >
                        <Factory size={17} strokeWidth={1.75} aria-hidden />
                        <span>Tableros por sector</span>
                        <ChevronDown size={15} className="menu-group-chevron" aria-hidden />
                      </button>
                      {boardsOpen &&
                        sectors.map((s) => (
                          <Link
                            key={s.code}
                            href={`/produccion/${s.code}`}
                            className="menu-item menu-sub"
                            role="menuitem"
                            aria-current={pathname === `/produccion/${s.code}` ? "page" : undefined}
                          >
                            <span>{s.name}</span>
                          </Link>
                        ))}
                      <hr className="dd-sep" />
                    </>
                  ) : undefined
                }
              />
            );
          })}
        </nav>

        <HeaderTools
          user={user}
          onLogout={() => {
            clearSession();
            router.replace("/login");
          }}
        />
      </header>
      <div className="content">{children}</div>
    </div>
  );
}
