"use client";

import React, { useMemo } from "react";
import {
  Activity,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Factory,
  FileText,
  Gauge,
  Layers,
  TrendingUp,
} from "lucide-react";
import { resolveReportPublicationStatus } from "@/lib/report-status";

interface PlantSummary {
  id: string;
  name?: string;
  systems?: Array<{
    id: string;
    name?: string;
    parameters?: Array<{ id: string; name?: string }>;
  }>;
}

interface ReportSummary {
  id: string;
  planta_id?: string;
  plantName?: string;
  fecha?: string;
  created_at?: string;
  estatus?: number;
  status?: number | string;
  datos?: {
    fecha?: string;
    plant?: { id?: string; nombre?: string };
    parameters?: Record<string, Record<string, { valor?: number }>>;
  };
}

interface StatsCardsProps {
  dashboardResumen: {
    plantas: number;
    procesos: number;
    variables: number;
    reportes: number;
  } | null;
  userRole?: "admin" | "user" | "client" | "guest" | "analista";
  totalHistoricos?: number;
  plants?: PlantSummary[];
  reports?: ReportSummary[];
  reportsForCharts?: ReportSummary[];
  historicalData?: Record<string, Record<string, any[]>>;
  yearLabel?: number | string;
}

function parseYmd(raw?: string | null): Date | null {
  if (!raw) return null;
  const m = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Mini sparkline SVG con área degradada (estilo multi-data) */
function Sparkline({
  values,
  stroke = "#10b981",
  gradientId,
}: {
  values: number[];
  stroke?: string;
  gradientId: string;
}) {
  const safeValues =
    values.length >= 2
      ? values
      : values.length === 1
      ? [values[0], values[0]]
      : [0, 0];
  const width = 220;
  const height = 46;
  const padX = 4;
  const padY = 6;
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = max - min || 1;

  const pts = safeValues.map((v, i) => {
    const x = padX + (i / Math.max(safeValues.length - 1, 1)) * (width - padX * 2);
    const y = padY + ((max - v) / range) * (height - padY * 2);
    return { x, y };
  });

  const lineD = `M ${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ")}`;
  const areaD = `M ${pts[0].x.toFixed(1)},${height} L ${pts
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" L ")} L ${pts[pts.length - 1].x.toFixed(1)},${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-11 overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradientId})`} />
      <path
        d={lineD}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const StatsCards: React.FC<StatsCardsProps> = ({
  dashboardResumen,
  userRole,
  totalHistoricos = 0,
  plants = [],
  reports = [],
  reportsForCharts = [],
  historicalData = {},
  yearLabel = new Date().getFullYear(),
}) => {
  const metrics = useMemo(() => {
    const totalPlantas = Math.max(dashboardResumen?.plantas ?? 0, plants.length);
    const totalSistemas = Math.max(
      dashboardResumen?.procesos ?? 0,
      plants.reduce((acc, p) => acc + (p.systems?.length ?? 0), 0)
    );

    const plantIdsConReportes = new Set(
      reports.map((r) => r.planta_id).filter(Boolean)
    );
    const plantasConActividad =
      plantIdsConReportes.size > 0
        ? Math.min(plantIdsConReportes.size, totalPlantas || plantIdsConReportes.size)
        : plants.filter((p) => (p.systems?.length ?? 0) > 0).length;
    const pctPlantasActivas =
      totalPlantas > 0 ? Math.round((plantasConActividad / totalPlantas) * 100) : 0;

    // Reportes
    const totalReportes = Math.max(dashboardResumen?.reportes ?? 0, reports.length);
    const reportesPublicados = reports.filter((r) => {
      const st = resolveReportPublicationStatus({
        id: r.id,
        planta_id: r.planta_id,
        fecha: r.fecha || r.datos?.fecha,
        estatus: r.estatus ?? r.status,
        status: r.status,
        datos: r.datos,
      });
      return st === 2;
    }).length;
    const reportesPendientes = Math.max(0, reports.length - reportesPublicados);
    const pctPublicados =
      totalReportes > 0 ? Math.round((reportesPublicados / totalReportes) * 100) : 0;

    // Fechas de reportes
    const reportDatesParsed = reports
      .map((r) => ({
        date: parseYmd(r.datos?.fecha || r.fecha || r.created_at),
        plantName: r.plantName || r.datos?.plant?.nombre || "",
      }))
      .filter((x): x is { date: Date; plantName: string } => x.date !== null)
      .sort((a, b) => b.date.getTime() - a.date.getTime());

    const latestReport = reportDatesParsed[0] ?? null;
    const latestReportLabel = latestReport
      ? latestReport.date.toLocaleDateString("es-ES", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Sin datos";
    const latestReportPlant = latestReport?.plantName || "—";

    const today = new Date();
    const daysSinceLatest = latestReport
      ? Math.max(
          0,
          Math.floor(
            (today.getTime() - latestReport.date.getTime()) / (1000 * 60 * 60 * 24)
          )
        )
      : null;

    // Sparkline de reportes por fecha
    const reportsByDate = new Map<string, number>();
    const reportsByMonth = new Map<string, number>();
    reportDatesParsed.forEach(({ date }) => {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, "0");
      const d = String(date.getDate()).padStart(2, "0");
      const ymd = `${y}-${m}-${d}`;
      const ym = `${y}-${m}`;
      reportsByDate.set(ymd, (reportsByDate.get(ymd) ?? 0) + 1);
      reportsByMonth.set(ym, (reportsByMonth.get(ym) ?? 0) + 1);
    });

    const reportSpark = Array.from(reportsByDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, count]) => count);

    // Actividad mensual (último mes con datos vs mes anterior)
    const sortedMonths = Array.from(reportsByMonth.entries()).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    const monthlySpark = sortedMonths.slice(-6).map(([, c]) => c);
    const lastMonthEntry = sortedMonths[sortedMonths.length - 1];
    const prevMonthEntry = sortedMonths[sortedMonths.length - 2];
    const reportesUltimoMes = lastMonthEntry ? lastMonthEntry[1] : 0;
    const reportesMesAnterior = prevMonthEntry ? prevMonthEntry[1] : 0;
    const deltaMensualPct =
      reportesMesAnterior > 0
        ? Math.round(
            ((reportesUltimoMes - reportesMesAnterior) / reportesMesAnterior) * 100
          )
        : reportesUltimoMes > 0
        ? 100
        : 0;
    const ultimoMesLabel = lastMonthEntry
      ? new Date(
          Number(lastMonthEntry[0].split("-")[0]),
          Number(lastMonthEntry[0].split("-")[1]) - 1,
          1
        ).toLocaleDateString("es-ES", { month: "long" })
      : "Mes actual";

    // Frecuencia promedio entre reportes (días)
    const uniqueReportTimestamps = Array.from(
      new Set(reportDatesParsed.map((r) => r.date.toISOString().split("T")[0]))
    )
      .sort()
      .map((ymd) => parseYmd(ymd)!.getTime());
    let avgDaysBetweenReports: number | null = null;
    if (uniqueReportTimestamps.length >= 2) {
      let sumDiff = 0;
      for (let i = 1; i < uniqueReportTimestamps.length; i++) {
        sumDiff +=
          (uniqueReportTimestamps[i] - uniqueReportTimestamps[i - 1]) /
          (1000 * 60 * 60 * 24);
      }
      avgDaysBetweenReports = Math.round(sumDiff / (uniqueReportTimestamps.length - 1));
    }

    // Parámetros y cobertura
    const totalParametrosDesdePlantas = plants.reduce(
      (acc, p) =>
        acc +
        (p.systems?.reduce((sAcc, s) => sAcc + (s.parameters?.length ?? 0), 0) ?? 0),
      0
    );
    const totalParametros = Math.max(
      dashboardResumen?.variables ?? 0,
      totalParametrosDesdePlantas
    );

    let paramsConDatos = 0;
    const pointsByDate = new Map<string, number>();
    Object.values(historicalData).forEach((sysMap) => {
      Object.values(sysMap || {}).forEach((pts) => {
        if (Array.isArray(pts) && pts.length > 0) {
          paramsConDatos++;
          pts.forEach((pt: any) => {
            const raw = pt?.timestamp || pt?.fecha || "";
            const ymd = typeof raw === "string" ? raw.split("T")[0] : "";
            if (!ymd) return;
            pointsByDate.set(ymd, (pointsByDate.get(ymd) ?? 0) + 1);
          });
        }
      });
    });

    // Promedio de mediciones por reporte
    let totalMedicionesEnCharts = 0;
    reportsForCharts.forEach((r) => {
      let count = 0;
      Object.values(r.datos?.parameters || {}).forEach((pMap) => {
        count += Object.keys(pMap || {}).length;
      });
      totalMedicionesEnCharts += count;
      if (pointsByDate.size === 0) {
        const raw = r.datos?.fecha || r.fecha || "";
        const ymd = typeof raw === "string" ? raw.split("T")[0] : "";
        if (ymd) pointsByDate.set(ymd, (pointsByDate.get(ymd) ?? 0) + count);
      }
    });

    const promMedicionesPorReporte =
      reportsForCharts.length > 0
        ? Math.round(totalMedicionesEnCharts / reportsForCharts.length)
        : totalReportes > 0 && totalHistoricos > 0
        ? Math.round(totalHistoricos / totalReportes)
        : 0;
    const pctCompletitudMediciones =
      totalParametros > 0
        ? Math.min(100, Math.round((promMedicionesPorReporte / totalParametros) * 100))
        : 0;

    const historicoSpark = Array.from(pointsByDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, count]) => count);

    const pctCobertura =
      totalParametros > 0
        ? Math.min(100, Math.round((paramsConDatos / totalParametros) * 100))
        : 0;

    return {
      totalPlantas,
      totalSistemas,
      plantasConActividad,
      pctPlantasActivas,
      totalReportes,
      reportesPublicados,
      reportesPendientes,
      pctPublicados,
      reportSpark,
      totalParametros,
      paramsConDatos,
      pctCobertura,
      historicoSpark,
      fechasMedicion: pointsByDate.size,
      latestReportLabel,
      latestReportPlant,
      daysSinceLatest,
      reportesUltimoMes,
      deltaMensualPct,
      ultimoMesLabel,
      monthlySpark,
      avgDaysBetweenReports,
      promMedicionesPorReporte,
      pctCompletitudMediciones,
    };
  }, [dashboardResumen, plants, reports, reportsForCharts, historicalData, totalHistoricos]);

  const isClient = userRole === "client";

  return (
    <section className="mb-5">
      <div className="flex items-center justify-between mb-3 px-0.5">
        <h2 className="text-sm font-semibold text-slate-700 tracking-tight mb-0">
          Resumen de desempeño
        </h2>
        <span className="text-xs font-medium text-slate-400">Año {yearLabel}</span>
      </div>

      {/* Fila 1: KPIs principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Plantas */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-400">Operación</div>
          <div className="text-center mt-1">
            <div className="text-xs font-semibold text-slate-700">Plantas</div>
            <div className="text-3xl font-bold tracking-tight text-emerald-600 tabular-nums mt-1">
              {dashboardResumen ? metrics.totalPlantas : "…"}
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-semibold text-slate-700 tabular-nums">
                {metrics.plantasConActividad} activas
              </span>
              <span className="text-slate-400 tabular-nums">
                de {metrics.totalPlantas}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{
                  width: `${Math.max(
                    metrics.pctPlantasActivas,
                    metrics.totalPlantas > 0 ? 8 : 0
                  )}%`,
                }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Factory className="w-3.5 h-3.5 text-blue-600" />
              {metrics.totalSistemas} sistemas
            </span>
            <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
              {metrics.pctPlantasActivas}%
            </span>
          </div>
        </div>

        {/* Card 2: Reportes */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-400">Año {yearLabel}</div>
          <div className="text-center mt-1">
            <div className="text-xs font-semibold text-slate-700">Reportes</div>
            <div className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums mt-1">
              {dashboardResumen ? metrics.totalReportes.toLocaleString("es-MX") : "…"}
            </div>
          </div>
          <div className="mt-2">
            <Sparkline
              values={metrics.reportSpark}
              stroke="#10b981"
              gradientId="kpi-spark-reports"
            />
          </div>
          <div className="flex items-center justify-between mt-2 pt-2.5 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              Publicados: {metrics.reportesPublicados}
            </span>
            <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
              {metrics.pctPublicados}%
            </span>
          </div>
        </div>

        {/* Card 3: Parámetros o Sistemas */}
        {!isClient ? (
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div className="text-[11px] font-medium text-slate-400">Monitoreo</div>
            <div className="text-center mt-1">
              <div className="text-xs font-semibold text-slate-700">Parámetros</div>
              <div className="text-3xl font-bold tracking-tight text-amber-500 tabular-nums mt-1">
                {dashboardResumen ? metrics.totalParametros.toLocaleString("es-MX") : "…"}
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-700 tabular-nums">
                  {metrics.paramsConDatos} con datos
                </span>
                <span className="text-slate-400 tabular-nums">
                  de {metrics.totalParametros}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      metrics.pctCobertura,
                      metrics.paramsConDatos > 0 ? 8 : 0
                    )}%`,
                  }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
                Cobertura
              </span>
              <span className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums">
                {metrics.pctCobertura}%
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div className="text-[11px] font-medium text-slate-400">Infraestructura</div>
            <div className="text-center mt-1">
              <div className="text-xs font-semibold text-slate-700">Sistemas</div>
              <div className="text-3xl font-bold tracking-tight text-blue-600 tabular-nums mt-1">
                {metrics.totalSistemas.toLocaleString("es-MX")}
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-700 tabular-nums">
                  {metrics.totalParametros} parámetros
                </span>
                <span className="text-slate-400">monitoreados</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${metrics.totalSistemas > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                En línea
              </span>
              <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700">
                Activo
              </span>
            </div>
          </div>
        )}

        {/* Card 4: Históricos */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-400">Mediciones</div>
          <div className="text-center mt-1">
            <div className="text-xs font-semibold text-slate-700">Históricos</div>
            <div className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums mt-1">
              {totalHistoricos.toLocaleString("es-MX")}
            </div>
          </div>
          <div className="mt-2">
            <Sparkline
              values={metrics.historicoSpark}
              stroke="#0ea5e9"
              gradientId="kpi-spark-historicos"
            />
          </div>
          <div className="flex items-center justify-between mt-2 pt-2.5 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Activity className="w-3.5 h-3.5 text-sky-600" />
              {metrics.fechasMedicion} fechas
            </span>
            <span className="inline-flex items-center rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700">
              Serie activa
            </span>
          </div>
        </div>
      </div>

      {/* Fila 2: Estadísticas de seguimiento para cliente y operación */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-3.5">
        {/* Card 5: Último Reporte */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-400">Actualización</div>
          <div className="text-center mt-1">
            <div className="text-xs font-semibold text-slate-700">Último Reporte</div>
            <div className="text-xl font-bold tracking-tight text-slate-900 mt-2">
              {metrics.latestReportLabel}
            </div>
            <div className="text-[11px] text-slate-500 truncate mt-1" title={metrics.latestReportPlant}>
              {metrics.latestReportPlant}
            </div>
          </div>
          <div className="flex items-center justify-between mt-4 pt-2.5 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <CalendarCheck className="w-3.5 h-3.5 text-indigo-600" />
              {metrics.daysSinceLatest !== null
                ? metrics.daysSinceLatest === 0
                  ? "Hoy"
                  : `Hace ${metrics.daysSinceLatest} d`
                : "Sin registro"}
            </span>
            <span
              className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                metrics.daysSinceLatest !== null && metrics.daysSinceLatest <= 14
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {metrics.daysSinceLatest !== null && metrics.daysSinceLatest <= 14
                ? "Al día"
                : "Histórico"}
            </span>
          </div>
        </div>

        {/* Card 6: Actividad Mensual */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-400 capitalize">
            {metrics.ultimoMesLabel}
          </div>
          <div className="text-center mt-1">
            <div className="text-xs font-semibold text-slate-700">Actividad Mensual</div>
            <div className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums mt-1">
              {metrics.reportesUltimoMes}
            </div>
          </div>
          <div className="mt-2">
            <Sparkline
              values={metrics.monthlySpark}
              stroke={metrics.deltaMensualPct >= 0 ? "#10b981" : "#f43f5e"}
              gradientId="kpi-spark-monthly"
            />
          </div>
          <div className="flex items-center justify-between mt-2 pt-2.5 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              vs mes anterior
            </span>
            <span
              className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                metrics.deltaMensualPct >= 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {metrics.deltaMensualPct >= 0 ? "▲" : "▼"}{" "}
              {Math.abs(metrics.deltaMensualPct)}%
            </span>
          </div>
        </div>

        {/* Card 7: Promedio Mediciones / Reporte */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-400">Densidad de datos</div>
          <div className="text-center mt-1">
            <div className="text-xs font-semibold text-slate-700">
              Mediciones / Reporte
            </div>
            <div className="text-3xl font-bold tracking-tight text-indigo-600 tabular-nums mt-1">
              {metrics.promMedicionesPorReporte}
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-semibold text-slate-700 tabular-nums">
                Promedio
              </span>
              <span className="text-slate-400 tabular-nums">
                {metrics.pctCompletitudMediciones}% ref.
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{
                  width: `${Math.max(
                    metrics.pctCompletitudMediciones,
                    metrics.promMedicionesPorReporte > 0 ? 12 : 0
                  )}%`,
                }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Gauge className="w-3.5 h-3.5 text-indigo-600" />
              Por muestra
            </span>
            <span className="inline-flex items-center rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 tabular-nums">
              {metrics.totalParametros} vars
            </span>
          </div>
        </div>

        {/* Card 8: Frecuencia (cliente) o Estado de Publicación (admin/analista) */}
        {isClient ? (
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div className="text-[11px] font-medium text-slate-400">Cadencia</div>
            <div className="text-center mt-1">
              <div className="text-xs font-semibold text-slate-700">
                Frecuencia de Monitoreo
              </div>
              <div className="text-3xl font-bold tracking-tight text-teal-600 tabular-nums mt-1">
                {metrics.avgDaysBetweenReports !== null
                  ? `${metrics.avgDaysBetweenReports}d`
                  : "—"}
              </div>
            </div>
            <div className="mt-3 text-center text-[11px] text-slate-500">
              Intervalo promedio entre reportes publicados
            </div>
            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                Seguimiento
              </span>
              <span className="inline-flex items-center rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-700">
                Continuo
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div className="text-[11px] font-medium text-slate-400">Flujo de publicación</div>
            <div className="text-center mt-1">
              <div className="text-xs font-semibold text-slate-700">
                Tasa de Publicación
              </div>
              <div className="text-3xl font-bold tracking-tight text-emerald-600 tabular-nums mt-1">
                {metrics.pctPublicados}%
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-700 tabular-nums">
                  {metrics.reportesPublicados} publicados
                </span>
                <span className="text-slate-400 tabular-nums">
                  {metrics.reportesPendientes} pendientes
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${metrics.pctPublicados}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Visibles cliente
              </span>
              <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                {metrics.reportesPublicados}/{metrics.totalReportes}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default StatsCards;
