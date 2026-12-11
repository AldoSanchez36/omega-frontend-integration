"use client"

import React, { useState, useEffect, useRef } from "react"
import Link from "next/link"
import Image from "next/image"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useUser } from "@/context/UserContext"
import { useLanguage } from "@/context/LanguageContext"
import SelectLanguage from "@/components/SelectLanguage";

interface NavbarProps {
  role: "admin" | "user" | "client" | "guest" | "analista"
}

const NAV_LINKS = [
  // Solo para admin
  { path: "/agregar-formula",       label: "Agregar fórmula", icon: "ƒₓ", roles: ["admin"] },
  { path: "/agregarsistema",  label: "Agregar plantas o Sistema", icon: "factory", roles: ["admin"] },
  // Para admin y user
  { path: "/users-management",      label: "Gestión de usuarios", icon: "people", roles: ["admin", "user"] },
  { path: "/reportmanager",  label: "Reportes", icon: "article", roles: ["admin", "user", "analista"] },
  { path: "/agregarvariables",  label: "Gestor de parámetros", icon: "tune", roles: ["admin", "user"] },
  //{ path: "/reports", label: "Reporte", icon: "assessment", roles: ["admin", "user"/* , "client" */] },
  // Para admin, user y client

  // Para cualquier usuario autenticado
  { path: "/dashboard",             label: "Dashboard", icon: "home", roles: ["admin", "user", "client", "analista"] },
  { path: "/historicos",            label: "Históricos", icon: "timeline", roles: ["admin", "user", "client", "analista"] },
  { path: "/profile",   label: "Perfil de usuario", icon: "account_circle", roles: ["admin", "user", "client", "analista"] },
  
]

const PUBLIC_LINKS = [
  { path: "/logout", label: "Logout", icon: "logout" },
  
]
/* { path: "/register", label: "Registro", icon: "person_add" },
  { path: "/forgot-password", label: "Recuperar contraseña", icon: "lock_open" },
  { path: "/contact",   label: "Contacto", icon: "mail", roles: ["admin", "user", "client"] },
  { path: "/about",     label: "Acerca de", icon: "info", roles: ["admin", "user", "client"] },
  { path: "/services",  label: "Servicios", icon: "build", roles: ["admin", "user", "client"] }, */

export const Navbar: React.FC<NavbarProps> = ({ role }) => {
  const { isAuthenticated, user } = useUser();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [currentDate, setCurrentDate] = useState<string>("");
  const [isScrolled, setIsScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && theme === "dark";

  // Manejar scroll para navbar fijo y agregar padding al body
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      setIsScrolled(scrollTop > 0);
    };

    // Agregar padding-top al body para compensar el navbar fijo
    const navbarHeight = 60;
    document.body.style.paddingTop = `${navbarHeight}px`;

    window.addEventListener('scroll', handleScroll);
    
    return () => {
      window.removeEventListener('scroll', handleScroll);
      // Limpiar el padding al desmontar
      document.body.style.paddingTop = '0px';
    };
  }, []);

  // Actualizar fecha actual
  useEffect(() => {
    const updateDate = () => {
      const now = new Date();
      const formattedDate = now.toLocaleDateString('es-ES', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      setCurrentDate(formattedDate);
    };

    updateDate();
    // Actualizar cada minuto
    const interval = setInterval(updateDate, 60000);
    
    return () => clearInterval(interval);
  }, []);

  // Cierra el dropdown al hacer click fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen]);

  // Obtén la ruta actual para evitar mostrar links activos
  let currentPath = "";
  if (typeof window !== "undefined") {
    currentPath = window.location.pathname;
  }

  // Filtra los links según el rol y autenticación
  const filteredLinks = isAuthenticated
    ? NAV_LINKS.filter(link => link.roles.includes(role))
    : PUBLIC_LINKS;

  // No muestres el link activo (por ejemplo, no muestres /login si ya estás en /login)
  const visibleLinks = filteredLinks.filter(link => link.path !== currentPath);

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-[1030] border-b border-blue-900/40 transition-shadow duration-200"
      style={{
        height: "60px",
        background: "linear-gradient(90deg, #0f294a 0%, #1e3a8a 55%, #1d4ed8 100%)",
        boxShadow: isScrolled
          ? "0 4px 16px rgba(15, 23, 42, 0.22)"
          : "0 1px 3px rgba(15, 23, 42, 0.12)",
      }}
    >
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
        <Link
          className="flex items-center gap-2.5 no-underline shrink-0"
          href="/dashboard"
          style={{ textDecoration: "none", height: "42px" }}
        >
          <div className="bg-white rounded-md px-1.5 py-0.5 h-full flex items-center shadow-sm">
            <Image
              src="/logo_empresa.jpeg"
              alt="STATU QUO Servicios Ambientales"
              width={150}
              height={36}
              style={{
                objectFit: "contain",
                height: "100%",
                width: "auto",
                maxWidth: "150px",
              }}
              priority
            />
          </div>
          <span className="text-white font-bold tracking-tight text-lg">
            Organomex
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          {/* Toggle Dark / Light */}
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            title={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-medium text-blue-50 transition-colors"
          >
            {isDark ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-blue-100" />
            )}
            <span className="hidden sm:inline">{isDark ? "Claro" : "Oscuro"}</span>
          </button>

          {currentDate && (
            <div className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-blue-50">
              <span
                className="material-icons text-blue-200"
                style={{ fontSize: "14px" }}
              >
                calendar_today
              </span>
              <span className="capitalize">{currentDate}</span>
            </div>
          )}

          <div className="relative" ref={dropdownRef}>
            <button
              className="inline-flex items-center justify-between gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3.5 py-1.5 text-sm font-medium text-white shadow-sm backdrop-blur-sm transition-colors"
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              aria-expanded={dropdownOpen}
              style={{ minWidth: 118 }}
            >
              <span>Opciones</span>
              <span
                className="material-icons text-blue-100 transition-transform duration-150"
                style={{
                  fontSize: "18px",
                  transform: dropdownOpen ? "rotate(180deg)" : "rotate(0deg)",
                }}
              >
                expand_more
              </span>
            </button>

            {dropdownOpen && (
              <div
                className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200/90 bg-white py-1.5 shadow-xl z-50"
              >
                {isAuthenticated && (
                  <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-400">
                        Sesión activa
                      </div>
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {user?.email || user?.username}
                      </div>
                    </div>
                    <SelectLanguage variant="menu" />
                  </div>
                )}

                <div className="py-1">
                  {visibleLinks.map((link) => (
                    <Link
                      key={link.path}
                      href={link.path}
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-700 transition-colors no-underline"
                      style={{ textDecoration: "none" }}
                    >
                      <span
                        className="material-icons text-slate-400"
                        style={{ fontSize: "18px" }}
                      >
                        {link.icon}
                      </span>
                      <span>{link.label}</span>
                    </Link>
                  ))}
                </div>

                {isAuthenticated && currentPath !== "/logout" && (
                  <div className="border-t border-slate-100 pt-1">
                    <Link
                      href="/logout"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors no-underline"
                      style={{ textDecoration: "none" }}
                    >
                      <span
                        className="material-icons text-rose-500"
                        style={{ fontSize: "18px" }}
                      >
                        logout
                      </span>
                      <span>Cerrar sesión</span>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}

export default Navbar 