import type { ChartLimitLine, ChartToleranceBand } from "@/lib/tolerance-colors";

export interface PdfChartDataPoint {
  /** Fecha en YYYY-MM-DD o ISO */
  fecha: string;
  value: number;
}

export interface RenderPdfParameterChartOptions {
  paramName: string;
  unidad?: string;
  data: PdfChartDataPoint[];
  limitLines?: ChartLimitLine[];
  toleranceBand?: ChartToleranceBand | null;
  /** Factor de resolución para nitidez en PDF (default 2 -> 960x720) */
  scale?: number;
}

export const PDF_CHART_CARD_WIDTH = 480;
export const PDF_CHART_CARD_HEIGHT = 360;

function formatAxisValue(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toFixed(0);
  if (abs >= 100) return value.toFixed(1);
  return value.toFixed(2);
}

function formatShortDate(fecha: string): string {
  const m = String(fecha).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date(fecha);
  if (Number.isNaN(date.getTime())) return String(fecha);
  return date.toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

/**
 * Renderiza una tarjeta de gráfico de parámetro con el mismo estilo visual
 * que ParameterChartCard (área azul, límites internos/críticos, Alto/Prom/Bajo y badges)
 * y devuelve un data URL PNG listo para insertar en jsPDF.
 */
export function renderParameterChartCardDataUrl({
  paramName,
  unidad = "",
  data,
  limitLines = [],
  toleranceBand = null,
  scale = 2,
}: RenderPdfParameterChartOptions): string | null {
  if (typeof document === "undefined" || !data || data.length === 0) {
    return null;
  }

  const W = PDF_CHART_CARD_WIDTH;
  const H = PDF_CHART_CARD_HEIGHT;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // Fondo blanco tarjeta + borde
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, 1, 1, W - 2, H - 2, 8);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Header
  const headerH = 34;
  ctx.save();
  drawRoundedRect(ctx, 1, 1, W - 2, headerH, 8);
  ctx.clip();
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(1, 1, W - 2, headerH);
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(1, headerH);
  ctx.lineTo(W - 1, headerH);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Título parámetro y unidad
  const isResistividad = paramName.trim().toLowerCase() === "resistividad";
  const displayUnit = isResistividad ? "" : (unidad || "").trim();

  ctx.font = "600 13px Arial, Helvetica, sans-serif";
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const unitWidth = displayUnit ? ctx.measureText(displayUnit).width + 16 : 0;
  const titleText = truncateText(ctx, paramName, W - 28 - unitWidth);
  ctx.fillText(titleText, 14, headerH / 2 + 1);

  if (displayUnit) {
    ctx.font = "500 11px Arial, Helvetica, sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "right";
    ctx.fillText(displayUnit, W - 14, headerH / 2 + 1);
  }

  // Caja del gráfico
  const boxX = 12;
  const boxY = headerH + 10;
  const boxW = W - 24;
  const boxH = 210;

  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 6);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Área de trazado dentro de la caja
  const plotLeft = boxX + 48;
  const plotRight = boxX + boxW - 50;
  const plotTop = boxY + 14;
  const plotBottom = boxY + boxH - 28;
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  const criticalLimitLines = limitLines.filter((l) => l.kind === "critical");
  const internalLimitLines = limitLines.filter((l) => l.kind === "bien");

  const dataValues = data.map((d) => d.value);
  const dataMax = Math.max(...dataValues);
  const dataMin = Math.min(...dataValues);
  const avgValue =
    dataValues.reduce((sum, v) => sum + v, 0) / Math.max(dataValues.length, 1);

  const allValues = [
    ...dataValues,
    ...criticalLimitLines.map((l) => l.value),
    ...internalLimitLines.map((l) => l.value),
    ...(toleranceBand ? [toleranceBand.min, toleranceBand.max] : []),
  ];
  const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1;
  const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
  const span = rawMax - rawMin || Math.abs(rawMax) * 0.1 || 1;
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;
  const yTicks = [yMin, (yMin + yMax) / 2, yMax];

  const valueToY = (v: number) =>
    plotTop + ((yMax - v) / (yMax - yMin || 1)) * plotHeight;

  // Fondo área de trazado
  drawRoundedRect(ctx, plotLeft, plotTop, plotWidth, plotHeight, 4);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Rejilla horizontal
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  yTicks.forEach((tick) => {
    const y = valueToY(tick);
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotLeft + plotWidth, y);
    ctx.stroke();
  });

  // Banda verde de rango bien
  if (toleranceBand) {
    const yTopBand = valueToY(toleranceBand.max);
    const yBotBand = valueToY(toleranceBand.min);
    const bandH = Math.max(yBotBand - yTopBand, 1);
    const bandGrad = ctx.createLinearGradient(0, yTopBand, 0, yTopBand + bandH);
    bandGrad.addColorStop(0, "rgba(34, 197, 94, 0.16)");
    bandGrad.addColorStop(1, "rgba(34, 197, 94, 0.08)");
    ctx.fillStyle = bandGrad;
    ctx.fillRect(plotLeft, yTopBand, plotWidth, bandH);
  }

  // Líneas de límites críticos (rojas) e internos (verdes)
  const drawLimitLine = (line: ChartLimitLine, width: number, dash: number[]) => {
    const y = valueToY(line.value);
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotLeft + plotWidth, y);
    ctx.strokeStyle = line.color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();

    ctx.font = "600 9px Arial, Helvetica, sans-serif";
    ctx.fillStyle = line.color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(formatAxisValue(line.value), plotLeft + plotWidth + 5, y);
  };

  criticalLimitLines.forEach((line) => drawLimitLine(line, 1.8, [5, 4]));
  internalLimitLines.forEach((line) => drawLimitLine(line, 1.5, [5, 4]));

  // Puntos de la serie
  const points = data.map((d, i) => ({
    x:
      data.length === 1
        ? plotLeft + plotWidth / 2
        : plotLeft + (i / (data.length - 1)) * plotWidth,
    y: valueToY(d.value),
    fecha: d.fecha,
    value: d.value,
  }));

  // Área azul bajo la curva
  if (points.length >= 2) {
    const areaGrad = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
    areaGrad.addColorStop(0, "rgba(37, 99, 235, 0.28)");
    areaGrad.addColorStop(1, "rgba(37, 99, 235, 0.03)");
    ctx.beginPath();
    ctx.moveTo(points[0].x, plotBottom);
    points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(points[points.length - 1].x, plotBottom);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();
  }

  // Línea de datos
  if (points.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Puntos de datos
  points.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#2563eb";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.stroke();
  });

  // Marco del área de trazado
  drawRoundedRect(ctx, plotLeft, plotTop, plotWidth, plotHeight, 4);
  ctx.strokeStyle = "#d1d5db";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Etiquetas eje Y
  ctx.font = "500 9.5px Arial, Helvetica, sans-serif";
  ctx.fillStyle = "#6b7280";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  yTicks.forEach((tick) => {
    const y = valueToY(tick);
    ctx.fillText(formatAxisValue(tick), plotLeft - 6, y);
  });

  // Etiquetas eje X (inicio, medio, fin)
  const xLabelIndices =
    points.length <= 3
      ? points.map((_, i) => i)
      : [0, Math.floor(points.length / 2), points.length - 1];

  ctx.font = "500 9.5px Arial, Helvetica, sans-serif";
  ctx.fillStyle = "#6b7280";
  ctx.textBaseline = "top";
  xLabelIndices.forEach((idx, pos) => {
    const p = points[idx];
    if (!p?.fecha) return;
    if (xLabelIndices.length > 1 && pos === 0) {
      ctx.textAlign = "left";
    } else if (xLabelIndices.length > 1 && pos === xLabelIndices.length - 1) {
      ctx.textAlign = "right";
    } else {
      ctx.textAlign = "center";
    }
    ctx.fillText(formatShortDate(p.fecha), p.x, plotBottom + 8);
  });

  // Fila de 3 tarjetas: Alto / Prom / Bajo
  const statY = boxY + boxH + 10;
  const statH = 44;
  const statGap = 8;
  const statW = (boxW - statGap * 2) / 3;

  const stats = [
    {
      label: "Alto",
      value: dataMax.toFixed(2),
      bg: "#ecfdf5",
      border: "#a7f3d0",
      valColor: "#064e3b",
      lblColor: "#047857",
    },
    {
      label: "Prom",
      value: avgValue.toFixed(2),
      bg: "#f0f9ff",
      border: "#bae6fd",
      valColor: "#0c4a6e",
      lblColor: "#0369a1",
    },
    {
      label: "Bajo",
      value: dataMin.toFixed(2),
      bg: "#fff1f2",
      border: "#fecdd3",
      valColor: "#881337",
      lblColor: "#be123c",
    },
  ];

  stats.forEach((st, idx) => {
    const sx = boxX + idx * (statW + statGap);
    drawRoundedRect(ctx, sx, statY, statW, statH, 6);
    ctx.fillStyle = st.bg;
    ctx.fill();
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = "700 13px Arial, Helvetica, sans-serif";
    ctx.fillStyle = st.valColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(st.value, sx + statW / 2, statY + 16);

    ctx.font = "500 10px Arial, Helvetica, sans-serif";
    ctx.fillStyle = st.lblColor;
    ctx.fillText(st.label, sx + statW / 2, statY + 33);
  });

  // Fila inferior: badges de Rango bien y Críticos
  const pills: Array<{
    text: string;
    bg: string;
    border: string;
    color: string;
    dotColor: string;
  }> = [];

  if (toleranceBand) {
    pills.push({
      text: `Rango bien: ${formatAxisValue(toleranceBand.min)} – ${formatAxisValue(toleranceBand.max)}`,
      bg: "#ecfdf5",
      border: "#a7f3d0",
      color: "#065f46",
      dotColor: "#22c55e",
    });
  }
  criticalLimitLines.forEach((line) => {
    pills.push({
      text: `${line.label}: ${formatAxisValue(line.value)}`,
      bg: "#fef2f2",
      border: "#fecaca",
      color: "#991b1b",
      dotColor: line.color,
    });
  });

  if (pills.length > 0) {
    const pillY = statY + statH + 10;
    const pillH = 20;
    ctx.font = "600 9.5px Arial, Helvetica, sans-serif";
    const measured = pills.map((p) => ({
      ...p,
      w: ctx.measureText(p.text).width + 26,
    }));
    const pillGap = 6;
    const totalW =
      measured.reduce((acc, p) => acc + p.w, 0) +
      Math.max(0, measured.length - 1) * pillGap;
    let cursorX = Math.max(boxX, (W - totalW) / 2);

    measured.forEach((p) => {
      if (cursorX + p.w > W - 10) return;
      drawRoundedRect(ctx, cursorX, pillY, p.w, pillH, 10);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Indicador visual
      ctx.fillStyle = p.dotColor;
      ctx.fillRect(cursorX + 8, pillY + pillH / 2 - 1.5, 8, 3);

      ctx.fillStyle = p.color;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(p.text, cursorX + 20, pillY + pillH / 2 + 0.5);

      cursorX += p.w + pillGap;
    });
  }

  return canvas.toDataURL("image/png");
}
