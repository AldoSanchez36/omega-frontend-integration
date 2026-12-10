"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { authService } from "@/services/authService"
import { httpService } from "@/services/httpService"
import { API_BASE_URL, API_ENDPOINTS } from "@/config/constants"
import {
  collectReportUserIds,
  enrichUsersMapWithReportIds,
  fetchUsersByIdMap,
} from "@/lib/report-usuario-display"
import { buildReportesQueryParams } from "@/lib/report-api-params"
import { formatDashboardReportRow } from "@/lib/format-report-from-api"
import { loadFullReportSelection } from "@/lib/load-report-detail"

import Navbar from "@/components/Navbar"
import { QuickActions as AdminQuickActions } from "@/app/dashboard/buttons/admin"
import { QuickActions as UserQuickActions } from "@/app/dashboard/buttons/user"
import { QuickActions as ClientQuickActions } from "@/app/dashboard/buttons/client"
import { QuickActions as AnalistaQuickActions } from "@/app/dashboard/buttons/analista"
import axios from "axios"
import StatsCards from "./StatsCards";
import ChartsDashboard from "@/components/chartsDashboard";
import RecentReportsTable from "@/components/RecentReportsTable";
import {
  isReportVisibleToClient,
  resolveReportPublicationStatus,
  type ReportStatusCode,
} from "@/lib/report-status";

// Add type declaration for window.bootstrap
declare global {
  interface Window {
    bootstrap?: any
  }
}

interface Plant {
  id: string
  nombre: string
  creado_por: string
  created_at?: string
  location?: string
  description?: string
  status?: string
  systems?: System[]
}

interface System {
  id: string
  name: string
  type: string
  description: string
  plantId: string
  parameters: Parameter[]
  status: string
}

interface Parameter {
  id: string
  name: string
  unit: string
  value: number
  minValue: number
  maxValue: number
  systemId: string
}

interface HistoricalDataPoint {
  timestamp: string
  value: number
}

const reportUsuarioPlaceholder = { missingDisplayName: "Default", missingPuesto: "Default" } as const

interface Report {
  id: string
  usuario_id: string
  planta_id: string
  proceso_id: string
  datos: any
  observaciones?: string
  created_at?: string
  title?: string
  plantName?: string
  systemName?: string
  status?: ReportStatusCode
  estatus?: ReportStatusCode
}

export default function Dashboard() {
  const router = useRouter()
  const [plants, setPlants] = useState<Plant[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [reportsForCharts, setReportsForCharts] = useState<Report[]>([])
  const [usersByIdMap, setUsersByIdMap] = useState<Map<string, { username: string; puesto: string; email?: string }>>(new Map())
  const [dataLoading, setDataLoading] = useState(false)
  const [debugInfo, setDebugInfo] = useState<string[]>([])
  const [user, setUser] = useState<any>(null)
  const [userRole, setUserRole] = useState<"admin" | "user" | "client" | "guest" | "analista">("guest")
  const [dashboardResumen, setDashboardResumen] = useState<{ plantas: number; procesos: number; variables: number; reportes: number } | null>(null)
  // historicalData[systemId][paramId] = [{ timestamp, value }, ...]
  const [historicalData, setHistoricalData] = useState<Record<string, Record<string, any[]>>>({});
  const [totalHistoricos, setTotalHistoricos] = useState<number>(0);
  const [historicalDataLoading, setHistoricalDataLoading] = useState<boolean>(false);
  
  // Año a mostrar en gráficos/tablas históricas
  const HISTORICAL_YEAR = new Date().getFullYear();
  const getCurrentYearDates = () => {
    const year = HISTORICAL_YEAR;
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;
    return { startDate, endDate };
  };
  
  const { startDate: defaultStartDate, endDate: defaultEndDate } = getCurrentYearDates();
  const [startDate, setStartDate] = useState<string>(defaultStartDate);
  const [endDate, setEndDate] = useState<string>(defaultEndDate);

  // Función para agregar logs de debug
  const addDebugLog = (message: string) => {
    /* console.log(`🐛 Dashboard: ${message}`) */
    /* setDebugInfo((prev) => [...prev.slice(-4), `${new Date().toLocaleTimeString()}: ${message}`]) */
  }

  // Load user from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedUser = localStorage.getItem('Organomex_user')
      if (storedUser) {
        const userData = JSON.parse(storedUser)
        setUser(userData)
        const puesto = String(userData.puesto || "user").toLowerCase() as
          | "admin"
          | "user"
          | "client"
          | "guest"
          | "analista"
        setUserRole(puesto)
        /* addDebugLog(`Usuario cargado: ${userData.username}`) */
      } else {
        router.push("/login")
      }
    }
  }, [router])

  // Mobile menu toggle function
  const toggleMobileMenu = () => {
    const mobileMenu = document.getElementById('mobileNavbar')
    if (mobileMenu) {
      const isVisible = mobileMenu.style.display === 'block'
      mobileMenu.style.display = isVisible ? 'none' : 'block'
      /* addDebugLog(`Menú móvil ${isVisible ? 'oculto' : 'mostrado'}`) */
    }
  }

  // Close mobile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element
      const mobileMenu = document.getElementById('mobileNavbar')
      const mobileButton = document.querySelector('.navbar-toggler')
      const userDropdown = document.querySelector('.dropdown')
      
      // Close mobile menu
      if (mobileMenu && mobileButton && 
          !mobileMenu.contains(target) && 
          !mobileButton.contains(target) &&
          mobileMenu.style.display === 'block') {
        mobileMenu.style.display = 'none'
      }
      
      // Close user dropdown
      if (userDropdown && !userDropdown.contains(target)) {
        /* addDebugLog("Dropdown de usuario cerrado por clic externo") */
      }
    }

    if (typeof window !== 'undefined') {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      if (typeof window !== 'undefined') {
        document.removeEventListener('mousedown', handleClickOutside)
      }
    }
  }, [])

  // Load Bootstrap JavaScript for navbar functionality
  useEffect(() => {
    const loadBootstrap = () => {
      if (typeof window !== 'undefined') {
        // Check if Bootstrap is already loaded
        if (!window.bootstrap) {
          const script = document.createElement('script')
          script.src = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js'
          script.integrity = 'sha384-geWF76RCwLtnZ8qwWowPQNguL3RmwHVBC9FhGdlKrxdiJJigb/j/68SIy3Te4Bkz'
          script.crossOrigin = 'anonymous'
          script.onload = () => {
            /* addDebugLog("Bootstrap JavaScript cargado exitosamente") */
            // Initialize Bootstrap components after loading
            if (window.bootstrap) {
              // Initialize all collapse elements
              const collapseElements = document.querySelectorAll('[data-bs-toggle="collapse"]')
              collapseElements.forEach(element => {
                new window.bootstrap.Collapse(element, {
                  toggle: false
                })
              })
              /* addDebugLog("Componentes Bootstrap inicializados") */
            }
          }
          script.onerror = () => {}
          document.head.appendChild(script)
        } else {
          /* addDebugLog("Bootstrap JavaScript ya está cargado") */
          // Initialize components if Bootstrap is already available
          if (window.bootstrap) {
            const collapseElements = document.querySelectorAll('[data-bs-toggle="collapse"]')
            collapseElements.forEach(element => {
              new window.bootstrap.Collapse(element, {
                toggle: false
              })
            })
            /* addDebugLog("Componentes Bootstrap inicializados") */
          }
        }
      }
    }
    
    loadBootstrap()
  }, [])

  useEffect(() => {
    if (!user) return;
    setDataLoading(true);
    const token = authService.getToken();

    const fetchPlants = async (): Promise<Plant[]> => {
      let todasLasPlantas: Plant[] = [];

      // Admin: obtener todas las plantas para poder cambiar entre ellas en gráficos históricos
      if (userRole === "admin") {
        try {
          const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.PLANTS_ALL}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            const list = data.plantas || data || [];
            todasLasPlantas = Array.isArray(list) ? list : [];
            return todasLasPlantas;
          }
        } catch (error) {}
      }
      
      // 1. Obtener plantas con permisos específicos (usuarios_plantas)
      try {
        const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.PLANTS_ACCESSIBLE}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          const plantasEspecificas = data.plantas || [];
          todasLasPlantas.push(...plantasEspecificas);
        }
      } catch (error) {}

      // 2. Obtener plantas de empresas con acceso completo (usuarios_empresas)
      const userId = user?.id || user?._id;
      if (userId && (userRole === "client" || userRole === "user" || userRole === "analista" || userRole === "guest")) {
        try {
          const empresasRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.EMPRESAS_ACCESS_BY_USER(userId)}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          
          if (empresasRes.ok) {
            const empresasData = await empresasRes.json();
            const empresas = empresasData.empresas || empresasData || [];
            // Para cada empresa con acceso, obtener todas sus plantas
            for (const empresa of empresas) {
              const empresaId = empresa.empresa_id || empresa.id;
              if (!empresaId) continue;
              
              try {
                const plantasEmpresaRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.PLANTS_BY_EMPRESA(empresaId)}`, {
                  headers: { Authorization: `Bearer ${token}` }
                });
                
                if (plantasEmpresaRes.ok) {
                  const plantasEmpresaData = await plantasEmpresaRes.json();
                  const plantasEmpresa = plantasEmpresaData.plantas || plantasEmpresaData || [];
                  
                  // Agregar plantas que no estén ya en la lista (evitar duplicados)
                  plantasEmpresa.forEach((planta: any) => {
                    if (!todasLasPlantas.some((p: any) => (p.id || p._id) === (planta.id || planta._id))) {
                      todasLasPlantas.push(planta);
                    }
                  });
                }
              } catch (error) {}
            }
          }
        } catch (error) {}
      }
      return todasLasPlantas;
    };

    const fetchProcesos = async (plantaId: string): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.SYSTEMS_BY_PLANT(plantaId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      return data.procesos || [];
    };

    const fetchVariables = async (procesoId: string): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.VARIABLES_BY_SYSTEM(procesoId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      return data.variables || [];
    };

    const loadAll = async () => {
      try {
        const plantas = await fetchPlants();
        for (const planta of plantas) {
          planta.systems = [];
          const procesos = await fetchProcesos(planta.id);
          for (const proceso of procesos) {
            const variables = await fetchVariables(proceso.id);
            planta.systems.push({
              id: proceso.id,
              name: proceso["nombre"],
              description: proceso["descripcion"],
              plantId: planta.id,
              type: "default",
              parameters: variables.map((v: any) => ({
                id: v.id,
                name: v.nombre,
                unit: v.unidad,
                value: 0,
                minValue: 0,
                maxValue: 0,
                systemId: proceso.id
              })),
              status: "active"
            });
          }
        }
        setPlants(plantas);
      } catch (error) {}
      finally {
        setDataLoading(false);
      }
    };

    loadAll();
  }, [user, userRole]);

  const handleNewReport = () => {
    /* addDebugLog("Nuevo Reporte clickeado - redirigiendo a report manager") */
    router.push("/reportmanager")
  }

  const handleNewVariable = () => {
   /* addDebugLog("Nueva Variable clickeado - redirigiendo a parámetros") */
    router.push("/agregarvariables")
  }

  const handleNewSystem = () => {
    /* addDebugLog("Nuevo Sistema clickeado - redirigiendo a agregar sistema") */
    router.push("/agregarsistema")
  }

  const handleNewParameters = () => {
    /* addDebugLog("Nuevo Parametro clickeado - redirigiendo a parámetros") */
    router.push("/dashboard-parameters")
  }

  const handleNavigateToHistoricos = () => {
    /* addDebugLog("Históricos clickeado - redirigiendo a historicos") */
    router.push("/historicos")
  }

  // look repots for client
  const getClientReports = async () => {
    /* addDebugLog("Ver reportes clickeado - redirigiendo a report list") */
    router.push("/reportList")
  }

  // Función para manejar la vista del reporte desde el dashboard (obtiene orden de parámetros y sistemas para que /reports muestre la tabla en el orden correcto también para cliente)
  const handleViewReport = async (report: any) => {
    try {
      if (!report.planta_id) {
        alert("Error: No se pueden visualizar reportes sin datos de planta completos");
        return;
      }

      const token = typeof window !== "undefined" ? localStorage.getItem("Organomex_token") : null;
      if (!token) {
        alert("No hay sesión activa");
        return;
      }

      const plantId = (report.datos as { plant?: { id?: string } })?.plant?.id || report.planta_id;
      let parameterOrder: string[] | undefined;
      let systemOrder: string[] | undefined;

      if (plantId) {
        try {
          const [ordenRes, sistemasRes] = await Promise.all([
            fetch(`${API_BASE_URL}${API_ENDPOINTS.PLANTS_ORDEN_VARIABLES(plantId)}`, {
              headers: { Authorization: `Bearer ${token}` },
            }),
            fetch(`${API_BASE_URL}${API_ENDPOINTS.SYSTEMS_BY_PLANT(plantId)}`, {
              headers: { Authorization: `Bearer ${token}` },
            }),
          ]);
          if (ordenRes.ok) {
            const ordenData = await ordenRes.json();
            if (ordenData.ok && Array.isArray(ordenData.variables)) {
              parameterOrder = ordenData.variables.map((v: { nombre?: string }) => v.nombre).filter(Boolean);
            }
          }
          if (sistemasRes.ok) {
            const sistemasData = await sistemasRes.json();
            const procesos = sistemasData.procesos || sistemasData || [];
            const sorted = [...procesos].sort((a: { orden?: number }, b: { orden?: number }) => (a.orden ?? 999999) - (b.orden ?? 999999));
            systemOrder = sorted.map((s: { nombre?: string }) => s.nombre || "").filter(Boolean) as string[];
          }
        } catch (_) {
          // /reports usará fallback de orden
        }
      }

      const reportSelection = await loadFullReportSelection(
        report as Record<string, unknown>,
        token,
        { parameterOrder, systemOrder }
      );

      if (!reportSelection || Object.keys(reportSelection.parameters || {}).length === 0) {
        alert("No se pudieron cargar los datos del reporte. Intenta de nuevo.");
        return;
      }

      localStorage.setItem("reportSelection", JSON.stringify(reportSelection));
      router.push("/reports");
      
    } catch (error) {
      alert("Error al preparar la vista del reporte");
    }
  };


  const getStatusColor = (status: string) => {
    // Compatibilidad: chartsDashboard / plantas aún pueden usar active/maintenance
    switch (status) {
      case "active":
      case "online":
      case "completed":
        return "bg-success"
      case "ready_to_publish":
      case "maintenance":
      case "pending":
        return "bg-warning"
      case "inactive":
      case "offline":
      case "error":
        return "bg-danger"
      default:
        return "bg-secondary"
    }
  }

  // Generate historical data for the last 24 hours
  const generateHistoricalData = (param: Parameter): HistoricalDataPoint[] => {
    const data: HistoricalDataPoint[] = []
    const now = new Date()
    
    // Generate 24 data points (one per hour)
    for (let i = 23; i >= 0; i--) {
      const timestamp = new Date(now.getTime() - i * 60 * 60 * 1000)
      
      // Generate realistic values with some variation
      const baseValue = param.value
      const variation = (Math.random() - 0.5) * (param.maxValue - param.minValue) * 0.3
      const value = Math.max(param.minValue, Math.min(param.maxValue, baseValue + variation))
      
      data.push({
        timestamp: timestamp.toISOString(),
        value: Math.round(value * 10) / 10 // Round to 1 decimal place
      })
    }
    
    return data
  }

  // Fetch del resumen del dashboard y reportes
  useEffect(() => {
    if (!user) return;
    const fetchResumen = async () => {
      // Obtener token
      const token = authService.getToken()
      if (!token) return
      
      // Obtener el puesto del usuario
      const currentUser = authService.getCurrentUser()
      if (!currentUser) return
      const puesto = currentUser.puesto
      // Determinar el endpoint según el puesto
      const endpoint = puesto === "admin" 
        ? API_ENDPOINTS.DASHBOARD_RESUMEN_ADMIN 
        : API_ENDPOINTS.DASHBOARD_RESUMEN
      
      try {
        const res = await httpService.get(endpoint, {
          headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }) as { ok?: boolean; resumen?: any }
        if (res && res.ok && res.resumen) {
          setDashboardResumen(res.resumen);
        }
      } catch (error) {}
    };

    const fetchReportes = async () => {
      try {
        const token = authService.getToken()
        if (!token) return

        // Obtener plantas accesibles del usuario para filtrar reportes
        let plantasAccesiblesIds: string[] = []
        if (userRole === "client" || userRole === "user" || userRole === "analista" || userRole === "guest") {
          try {
            // 1. Obtener plantas con permisos específicos (usuarios_plantas)
            const plantasRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.PLANTS_ACCESSIBLE}`, {
              headers: { Authorization: `Bearer ${token}` }
            })
            if (plantasRes.ok) {
              const plantasData = await plantasRes.json()
              const plantasEspecificas = (plantasData.plantas || []).map((p: any) => p.id || p._id).filter(Boolean)
              plantasAccesiblesIds.push(...plantasEspecificas)
            }

            // 2. Obtener empresas con acceso completo (usuarios_empresas)
            const userId = user?.id || user?._id
            if (userId) {
              try {
                const empresasRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.EMPRESAS_ACCESS_BY_USER(userId)}`, {
                  headers: { Authorization: `Bearer ${token}` }
                })
                if (empresasRes.ok) {
                  const empresasData = await empresasRes.json()
                  const empresas = empresasData.empresas || empresasData || []
                  // 3. Para cada empresa con acceso, obtener todas sus plantas
                  const empresasIds = empresas.map((e: any) => e.empresa_id || e.id).filter(Boolean)
                  
                  for (const empresaId of empresasIds) {
                    try {
                      const plantasEmpresaRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.PLANTS_BY_EMPRESA(empresaId)}`, {
                        headers: { Authorization: `Bearer ${token}` }
                      })
                      if (plantasEmpresaRes.ok) {
                        const plantasEmpresaData = await plantasEmpresaRes.json()
                        const plantasEmpresa = plantasEmpresaData.plantas || plantasEmpresaData || []
                        const plantasIds = plantasEmpresa.map((p: any) => p.id || p._id).filter(Boolean)
                        plantasAccesiblesIds.push(...plantasIds)
                      }
                    } catch (error) {}
                  }
                }
              } catch (error) {}
            }
            plantasAccesiblesIds = [...new Set(plantasAccesiblesIds)]
          } catch (error) {}
        }

        const summaryParams = buildReportesQueryParams({
          userRole,
          view: "summary",
          startDate,
          endDate,
        });
        const chartsParams = buildReportesQueryParams({
          userRole,
          view: "full",
          startDate,
          endDate,
        });

        const [summaryRes, chartsRes] = await Promise.all([
          fetch(`${API_BASE_URL}${API_ENDPOINTS.REPORTS}?${summaryParams.toString()}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}${API_ENDPOINTS.REPORTS}?${chartsParams.toString()}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        let reportesSummary: any[] = [];
        let reportesCharts: any[] = [];

        if (summaryRes.ok) {
          const data = await summaryRes.json();
          reportesSummary = Array.isArray(data.reportes) ? data.reportes : [];
        }
        if (chartsRes.ok) {
          const data = await chartsRes.json();
          reportesCharts = Array.isArray(data.reportes) ? data.reportes : [];
        }

        const allForUsers = [...reportesSummary, ...reportesCharts] as Record<string, unknown>[];
        let usersMap = await fetchUsersByIdMap(API_BASE_URL, API_ENDPOINTS.USERS, token);
        usersMap = await enrichUsersMapWithReportIds(
          API_BASE_URL,
          API_ENDPOINTS.USER_BY_ID,
          token,
          collectReportUserIds(allForUsers),
          usersMap
        );
        setUsersByIdMap(usersMap);

        let formattedReports = reportesSummary.map((report: any) =>
          formatDashboardReportRow(report as Record<string, unknown>, usersMap)
        );
        const formattedCharts = reportesCharts.map((report: any) =>
          formatDashboardReportRow(report as Record<string, unknown>, usersMap)
        );
        
        // Filtrar reportes por permisos si el usuario no es admin
        if ((userRole === "client" || userRole === "user" || userRole === "analista") && plantasAccesiblesIds.length > 0) {
          formattedReports = formattedReports.filter((report: any) => {
            const reportPlantaId = report.planta_id
            const tieneAcceso = plantasAccesiblesIds.includes(reportPlantaId)
            return tieneAcceso
          })
        } else if ((userRole === "client" || userRole === "user" || userRole === "analista" || userRole === "guest") && plantasAccesiblesIds.length === 0) {
          formattedReports = []
        }

        let formattedChartsFiltered = formattedCharts
        if ((userRole === "client" || userRole === "user" || userRole === "analista") && plantasAccesiblesIds.length > 0) {
          formattedChartsFiltered = formattedCharts.filter((report: any) =>
            plantasAccesiblesIds.includes(report.planta_id)
          )
        } else if ((userRole === "client" || userRole === "user" || userRole === "analista" || userRole === "guest") && plantasAccesiblesIds.length === 0) {
          formattedChartsFiltered = []
        }

        // Clientes solo pueden visualizar reportes y gráficos de reportes con estatus === 2 (Completado)
        if (userRole === "client") {
          const isClientVisible = (report: any) =>
            isReportVisibleToClient(
              resolveReportPublicationStatus({
                id: report.id,
                planta_id: report.planta_id,
                fecha: report.fecha || report.datos?.fecha,
                estatus: report.estatus ?? report.status,
                status: report.status,
                datos: report.datos,
              })
            )
          formattedReports = formattedReports.filter(isClientVisible)
          formattedChartsFiltered = formattedChartsFiltered.filter(isClientVisible)
        }
        
        // Ordenar por fecha del reporte (columna fecha de la tabla reportes), no por fecha de subida
        const getReportDate = (r: any) => {
          const raw = r.datos?.fecha ?? r.fecha ?? r.created_at
          if (!raw) return 0
          const s = typeof raw === "string" ? raw.split("T")[0] : ""
          return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s).getTime() : new Date(raw).getTime()
        }
        const sortedReports = formattedReports.sort((a, b) => {
          const dateA = getReportDate(a)
          const dateB = getReportDate(b)
          return dateB - dateA // Orden descendente (más reciente primero)
        })
        
        setReports(sortedReports);

        const sortedCharts = [...formattedChartsFiltered].sort((a, b) => {
          const dateA = getReportDate(a);
          const dateB = getReportDate(b);
          return dateB - dateA;
        });
        setReportsForCharts(sortedCharts);
      } catch (error) {
        setReports([]);
        setReportsForCharts([]);
      }
    }

    fetchResumen();
    fetchReportes();
  }, [user, userRole, startDate, endDate]);

  // Asegurar que las fechas coincidan con HISTORICAL_YEAR
  useEffect(() => {
    const { startDate: yearStart, endDate: yearEnd } = getCurrentYearDates();
    const startYear = new Date(startDate).getFullYear();
    const endYear = new Date(endDate).getFullYear();
    if (startYear !== HISTORICAL_YEAR || endYear !== HISTORICAL_YEAR) {
      setStartDate(yearStart);
      setEndDate(yearEnd);
    }
  }, []);

  // Datos históricos desde reportes.datos (JSON) en lugar de tabla mediciones
  useEffect(() => {
    if (!plants.length) return;

    const buildHistoricalDataFromReportes = () => {
      setHistoricalDataLoading(true);
      const allData: Record<string, Record<string, any[]>> = {};
      const plantIds = new Set(plants.map((p) => p.id));

      const getReportDate = (r: any) => {
        const raw = r.datos?.fecha ?? r.fecha;
        if (!raw) return 0;
        const s = typeof raw === "string" ? raw.split("T")[0] : "";
        return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s).getTime() : new Date(raw).getTime();
      };

      // Todos los roles: usar solo los últimos 10 reportes por planta (por fecha del reporte) en gráficos
      const REPORTS_PER_PLANT_LIMIT = 10;
      const byPlant = new Map<string, any[]>();
      for (const r of reportsForCharts) {
        const plantId = r.planta_id || r.datos?.plant?.id;
        if (!plantId || !plantIds.has(plantId)) continue;
        if (!byPlant.has(plantId)) byPlant.set(plantId, []);
        byPlant.get(plantId)!.push(r);
      }
      const reportsToUse: any[] = [];
      byPlant.forEach((list) => {
        const sorted = [...list].sort((a, b) => getReportDate(b) - getReportDate(a));
        reportsToUse.push(...sorted.slice(0, REPORTS_PER_PLANT_LIMIT));
      });

      try {
        // Inicializar estructura por sistema y parámetro
        for (const plant of plants) {
          if (!plant.systems) continue;
          for (const system of plant.systems) {
            if (!allData[system.id]) allData[system.id] = {};
            for (const param of system.parameters) {
              allData[system.id][param.id] = [];
            }
          }
        }

        // Construir puntos desde reportes: cada reporte tiene datos.parameters[systemName][paramName] = { valor, unidad } y datos.fecha
        for (const report of reportsToUse) {
          const datos = report.datos || (report as any).reportSelection || {};
          const fechaReporte = datos.fecha || (report as any).created_at || (report as any).fecha;
          if (!fechaReporte) continue;

          const fechaStr = typeof fechaReporte === "string"
            ? fechaReporte.split("T")[0]
            : new Date(fechaReporte).toISOString().split("T")[0];
          const fechaDate = new Date(fechaStr);
          if (isNaN(fechaDate.getTime())) continue;

          // Filtrar por rango de fechas (reportsToUse ya está limitado a últimos 10 por planta)
          const start = new Date(startDate + "T00:00:00");
          const end = new Date(endDate + "T23:59:59");
          const fechaOnly = new Date(fechaDate.getFullYear(), fechaDate.getMonth(), fechaDate.getDate());
          const startOnly = new Date(start.getFullYear(), start.getMonth(), start.getDate());
          const endOnly = new Date(end.getFullYear(), end.getMonth(), end.getDate());
          if (fechaOnly < startOnly || fechaOnly > endOnly) continue;

          const reportPlantaId = report.planta_id || datos?.plant?.id;
          if (!reportPlantaId || !plantIds.has(reportPlantaId)) continue;

          const parametersBySystem = datos.parameters || {};
          const normalizeName = (n: string) => (n || "").trim().toLowerCase();
          const normalizeParamName = (name: string) => {
            const n = normalizeName(name);
            if (n === "resisitividad") return "resistividad";
            return n;
          };
          for (const systemName of Object.keys(parametersBySystem)) {
            const paramsByName = parametersBySystem[systemName] || {};
            const plant = plants.find((p) => p.id === reportPlantaId);
            const system = plant?.systems?.find(
              (s) => normalizeName(s.name) === normalizeName(systemName)
            );
            if (!system) continue;

            for (const paramName of Object.keys(paramsByName)) {
              const paramData = paramsByName[paramName];
              const valor = paramData?.valor ?? paramData?.value;
              if (valor === undefined || valor === null || Number.isNaN(Number(valor))) continue;

              const param = system.parameters?.find(
                (p) => normalizeParamName(p.name) === normalizeParamName(paramName)
              );
              if (!param || !allData[system.id]) continue;

              if (!allData[system.id][param.id]) allData[system.id][param.id] = [];
              allData[system.id][param.id].push({
                timestamp: fechaReporte,
                value: Number(valor),
              });
            }
          }
        }

        // Ordenar cada serie por timestamp
        for (const systemId of Object.keys(allData)) {
          for (const paramId of Object.keys(allData[systemId])) {
            allData[systemId][paramId].sort(
              (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
            );
          }
        }

        setHistoricalData(allData);
        const total = Object.values(allData).reduce((sum, systemMap) => {
          const systemTotal = Object.values(systemMap || {}).reduce(
            (s, arr: any[]) => s + (arr?.length || 0),
            0
          );
          return sum + systemTotal;
        }, 0);
        setTotalHistoricos(total);
      } catch (error) {}
      finally {
        setHistoricalDataLoading(false);
      }
    };

    buildHistoricalDataFromReportes();
  }, [plants, startDate, endDate, reportsForCharts, userRole]);

  // Don't render if user is not loaded
  if (!user) {
    return (
      <div className="min-vh-100 bg-light d-flex align-items-center justify-content-center">
        <div className="text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
          <p className="mt-3">Cargando dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-vh-100 bg-slate-50">
      {/* Use the Navbar component */}
      <Navbar role={userRole as "admin" | "user" | "client" | "guest" | "analista"} />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* Welcome Section */}
        <div className="mb-5 rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mb-0.5">
              Bienvenido, <span className="text-blue-700">{user.username}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mb-0">
              Panel de control y monitoreo de plantas
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 capitalize">
              {userRole === "client"
                ? "Cliente"
                : userRole === "admin"
                ? "Administrador"
                : userRole === "analista"
                ? "Analista"
                : "Usuario"}
            </span>
          </div>
        </div>


        {/* Stats Cards (Multi-data KPI overview) */}
        <StatsCards
          dashboardResumen={dashboardResumen}
          userRole={userRole as "admin" | "user" | "client" | "guest" | "analista"}
          totalHistoricos={totalHistoricos}
          plants={plants}
          reports={reports}
          reportsForCharts={reportsForCharts}
          historicalData={historicalData}
          yearLabel={HISTORICAL_YEAR}
        />

        {/* Quick Actions */}
        {userRole === "admin" && (
          <AdminQuickActions
            handleNewReport={handleNewReport}
            handleNewVariable={handleNewVariable}
            handleNewSystem={handleNewSystem}
            handleNewParameter={handleNewParameters}
            handleNavigateToHistoricos={handleNavigateToHistoricos}
          />
        )}
        {userRole === "user" && (
          <UserQuickActions
            handleNewReport={handleNewReport}
            handleNewSystem={handleNewSystem}
          />
        )}
        {userRole === "analista" && (
          <AnalistaQuickActions
            handleNewReport={handleNewReport}
            handleNavigateToHistoricos={handleNavigateToHistoricos}
          />
        )}
        {userRole === "client" && (
          <ClientQuickActions
            handleNewReport={getClientReports}
            handleNavigateToHistoricos={handleNavigateToHistoricos}
          />
        )}

        {/* System Charts - Historical Data: últimos 10 datos por planta en gráficos y tabla */}
        {(userRole === "client" || userRole === "admin" || userRole === "user" || userRole === "analista") && (
          <div className="row mb-4">
            <ChartsDashboard
              plants={plants}
              historicalData={historicalData}
              getStatusColor={getStatusColor}
              startDate={startDate}
              endDate={endDate}
              loading={historicalDataLoading}
              reportCount={reports.length}
              yearLabel={HISTORICAL_YEAR}
              last10PerPlant={true}
            />
          </div>
        )}

        {/* Recent Reports */}
        <div className="row mb-4">
          <RecentReportsTable
            reports={reports.slice(0, 10)}
            dataLoading={dataLoading}
            getStatusColor={getStatusColor}
            onTableClick={getClientReports}
            onDebugLog={addDebugLog}
            onViewReport={handleViewReport}
            userRole={userRole as "admin" | "user" | "client" | "guest" | "analista"}
          />
        </div>

        {/* Debug Info */}
       {/*  <div className="row">
          <div className="col-12">
            <div className="card">
              <div className="card-header">
                <h5 className="card-title mb-0">🐛 Debug Dashboard</h5>
              </div>
              <div className="card-body">
                <div className="row">
                  <div className="col-md-6">
                    <h6>Estado Actual:</h6>
                    <ul className="list-unstyled">
                      <li>✅ Dashboard cargado sin redirecciones</li>
                      <li>✅ Navbar mejorado con dropdown de usuario</li>
                      <li>✅ Botones de acción funcionales</li>
                      <li>✅ Datos mock funcionando</li>
                      <li>✅ Navegación funcional</li>
                      <li>✅ Bootstrap JavaScript cargado</li>
                      <li>✅ Navbar responsive configurado</li>
                      <li>📊 Plantas: {plants.length}</li>
                      <li>📋 Reportes: {reports.length}</li>
                      <li>🔄 Cargando: {dataLoading ? "Sí" : "No"}</li>
                      <li>🌐 Bootstrap: {typeof window !== 'undefined' && window.bootstrap ? "Cargado" : "No cargado"}</li>
                    </ul>
                  </div>
                  <div className="col-md-6">
                    <h6>Logs Recientes:</h6>
                    <div
                      className="bg-dark text-light p-2 rounded"
                      style={{ fontSize: "0.8rem", maxHeight: "150px", overflowY: "auto" }}
                    >
                      {debugInfo.length > 0 ? (
                        debugInfo.map((log, index) => (
                          <div key={index} className="text-info">
                            <small>{log}</small>
                          </div>
                        ))
                      ) : (
                        <div className="text-muted">No hay logs aún...</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div> */}
      </div>
    </div>
  )
}
