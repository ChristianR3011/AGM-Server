import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { api } from '../../../api/client';
import type { ClosedOrdersReportPayload } from '../../../types/agm';

export const reportesService = {
  fetchClosedOrdersReport(days: number, type: string) {
    return api.getClosedOrdersReport(days, type);
  },

  fetchValidationReport() {
    return api.getValidationReport();
  },

  fetchSurveys() {
    return api.getSurveys();
  },

  submitSurvey(payload: {
    easeOfUse: number;
    inventoryControl: number;
    searchSpeed: number;
    forecastTrust: number;
    availabilityImpact: number;
    comment: string;
  }) {
    return api.submitSurvey(payload);
  },

  exportCsv() {
    return api.exportCsv();
  },

  buildClosedOrdersPdf(report: ClosedOrdersReportPayload, isAdmin: boolean): string {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const generatedDate = report.generatedAt.slice(0, 10);

    // Header band
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 32, 'F');

    doc.setTextColor(56, 189, 248);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('AGM SERVER · LIMA, PERU', 14, 11);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text('Resumen de Ordenes de Trabajo Cerradas', 14, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Periodo: ${report.periodLabel}   |   Generado: ${generatedDate}   |   Responsable: ${report.generatedBy}`,
      14,
      27
    );

    // KPI Summary Strip
    const boxY = 40;
    const boxW = isAdmin ? 43 : 58;
    const gap = 4;

    const summaryCards: { label: string; value: string }[] = [
      { label: 'Ordenes Cerradas', value: `${report.closedCount} (${report.closureRatePct}%)` },
      { label: 'Tiempo Prom. Taller', value: `${report.avgTurnaroundDays} dias` },
      { label: 'Repuestos Usados', value: `${report.totalPartsConsumed} uds` },
    ];
    if (isAdmin) {
      summaryCards.push({
        label: 'Costo Repuestos',
        value: `S/ ${(report.totalPartsCostSoles ?? 0).toLocaleString('es-PE')}`,
      });
    }

    summaryCards.forEach((card, idx) => {
      const x = 14 + idx * (boxW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, boxY, boxW, 18, 2, 2, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(card.label, x + 3.5, boxY + 6.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(card.value, x + 3.5, boxY + 13.5);
    });

    // Breakdown line
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Distribucion por tipo: Correctivo (${report.byType.Correctivo})  ·  Preventivo (${report.byType.Preventivo})  ·  Calibracion (${report.byType.Calibracion})`,
      14,
      66
    );

    // Table of Closed Orders
    const headColumns = [
      'Orden',
      'Equipo Medico / Serie',
      'Cliente / Sede',
      'Tipo',
      'Estado Final',
      'Cierre (Dias)',
      'Checklist',
      'Repuestos',
    ];
    if (isAdmin) {
      headColumns.push('Costo (S/)');
    }

    const bodyRows = report.orders.map((order) => {
      const partsSummary =
        order.consumedParts.length > 0
          ? order.consumedParts.map((cp) => `${cp.quantity}x ${cp.partCode}`).join(', ')
          : 'Sin consumo';

      const row: (string | number)[] = [
        order.code,
        `${order.name}\nS/N: ${order.serialNumber}`,
        `${order.clientFacility}\nTec: ${order.assignedWorkerName}`,
        order.maintenanceType,
        order.status,
        `${order.closedDate}\n(${order.turnaroundDays}d)`,
        `${order.checklistCompleted}/${order.checklistTotal}`,
        partsSummary,
      ];
      if (isAdmin) {
        row.push(`S/ ${(order.partsCostSoles ?? 0).toLocaleString('es-PE')}`);
      }
      return row;
    });

    autoTable(doc, {
      startY: 71,
      head: [headColumns],
      body: bodyRows,
      styles: {
        fontSize: 7.5,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 20 },
        6: { halign: 'center', cellWidth: 15 },
      },
      didDrawPage: (data) => {
        const pageCount = doc.getNumberOfPages();
        const pageHeight = doc.internal.pageSize.getHeight();
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `AGM Server · Reporte de Mantenimiento Biomédico · Pagina ${data.pageNumber} de ${pageCount}`,
          14,
          pageHeight - 8
        );
      },
    });

    const filename = `agm_ordenes_cerradas_${report.daysWindow}d_${generatedDate}.pdf`;
    doc.save(filename);
    return filename;
  },
};
