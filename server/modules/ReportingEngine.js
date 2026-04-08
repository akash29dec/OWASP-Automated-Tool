import { jsPDF } from 'jspdf';

// ─── Strip emojis and non-latin characters jsPDF cannot render ───────────────
function sanitize(str) {
  if (typeof str === 'object') {
    try { str = JSON.stringify(str); } catch(e) { str = String(str); }
  }
  return String(str || '')
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
    .replace(/[\u2600-\u27FF]/g, '')
    .replace(/[^\x00-\x7F]/g, '')
    .trim();
}

const RISK = {
  Critical:     { r: 220, g: 38,  b: 38  },
  High:         { r: 234, g: 88,  b: 12  },
  Medium:       { r: 202, g: 138, b: 4   },
  Low:          { r: 22,  g: 163, b: 74  },
  Informational:{ r: 99,  g: 102, b: 241 }
};

function getSeverity(text) {
  // Strip [A0x] module prefix before classification
  const t = String(text).replace(/^\[A\d+\]\s*/, '').toLowerCase();
  if (/critical|privilege escalation|confirmed/i.test(t)) return 'Critical';
  if (/stage 1 - unauth.*potential|potential.*flaw|potential risk|high/i.test(t)) return 'High';
  if (/stage 2|medium/i.test(t)) return 'Medium';
  if (/pass|correctly|blocked|safe|low/i.test(t)) return 'Low';
  return 'Informational';
}

const MODULE_NAMES = {
  A01: 'A01 Broken Access Control',
  A02: 'A02 Cryptographic Failures',
  A03: 'A03 Injection',
  A04: 'A04 Insecure Design',
  A05: 'A05 Security Misconfig',
  A06: 'A06 Vulnerable Components',
  A07: 'A07 Auth Failures',
  A08: 'A08 Integrity Failures',
  A09: 'A09 Logging & Monitoring',
  A10: 'A10 SSRF',
};

export default class ReportingEngine {
  static async generatePDFReport(scanResult) {
    const doc  = new jsPDF({ unit: 'pt', format: 'a4' });
    const PW   = doc.internal.pageSize.getWidth();
    const PH   = doc.internal.pageSize.getHeight();
    const ML   = 45;
    const MR   = 45;
    const CW   = PW - ML - MR;
    let y      = 0;

    const need = (h) => {
      if (y + h > PH - 50) { doc.addPage(); y = 50; }
    };

    const fillRGB = c => doc.setFillColor(c.r, c.g, c.b);
    const textRGB = c => doc.setTextColor(c.r, c.g, c.b);
    const drawRGB = c => doc.setDrawColor(c.r, c.g, c.b);
    const BLACK   = { r:15,  g:23,  b:42  };
    const GRAY    = { r:71,  g:85,  b:105 };
    const LGRAY   = { r:148, g:163, b:184 };
    const BGRAY   = { r:241, g:245, b:249 };
    const WHITE   = { r:255, g:255, b:255 };
    const DARKBG  = { r:15,  g:23,  b:42  };
    const REDBRAND= { r:220, g:38,  b:38  };

    const wrapText = (str, x, startY, maxW, opts = {}) => {
      const clean  = sanitize(str);
      doc.setFontSize(opts.size || 9);
      doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
      textRGB(opts.color || GRAY);
      const lines  = doc.splitTextToSize(clean, maxW);
      lines.forEach((ln, i) => doc.text(ln, x, startY + i * (opts.lh || 13)));
      return lines.length;
    };

    const simpleText = (str, x, yy, opts = {}) => {
      doc.setFontSize(opts.size || 10);
      doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
      textRGB(opts.color || BLACK);
      doc.text(sanitize(str), x, yy, { align: opts.align || 'left' });
    };

    const hRule = (yy, color = LGRAY) => {
      drawRGB(color);
      doc.setLineWidth(0.4);
      doc.line(ML, yy, PW - MR, yy);
    };

    const sectionHead = (title, bcolor = BGRAY, tcolor = BLACK) => {
      need(45);
      fillRGB(bcolor);
      doc.rect(ML, y, CW, 22, 'F');
      drawRGB(LGRAY);
      doc.setLineWidth(0.5);
      doc.rect(ML, y, CW, 22, 'S');
      simpleText(title, ML + 10, y + 15, { size: 10, bold: true, color: tcolor });
      y += 35;
    };

    // ════════════════════════════════════════════════════════════════════════
    // COVER HEADER
    // ════════════════════════════════════════════════════════════════════════
    fillRGB(DARKBG); doc.rect(0, 0, PW, 160, 'F');
    fillRGB(REDBRAND); doc.rect(0, 160, PW, 5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    textRGB(WHITE);
    doc.text('DEFENSIVE VAPT REPORT', ML, 65);

    doc.setFontSize(11);
    textRGB(LGRAY);
    doc.text('Vulnerability Assessment & Penetration Test', ML, 90);
    doc.text('Powered by Defensive Prox Engine  |  OWASP Top 10 Framework', ML, 108);

    doc.setFontSize(9);
    textRGB({ r:100, g:116, b:139 });
    doc.text(`Report generated: ${new Date().toLocaleString()}`, ML, 140);

    y = 190;
    const meta = scanResult.metadata || {};
    const owaspCat = meta.category ? `OWASP ${meta.category}` : 'Generic Scan';
    const rows = [
      ['Target URL',       meta.rootUrl || '—'],
      ['OWASP Category',   owaspCat],
      ['Auth Mode',        meta.authMode || 'Unauthenticated'],
      ['Scan Type',        meta.scanType || 'Active'],
      ['Endpoints Found',  String((meta.targetsScanned || []).length)],
    ];
    rows.forEach(([lbl, val]) => {
      simpleText(lbl + ':', ML, y, { size: 10, bold: true, color: GRAY });
      wrapText(val, ML + 110, y, CW - 110, { size: 10, color: BLACK, lh: 14 });
      y += 18;
    });

    y += 10; hRule(y); y += 20;

    // ════════════════════════════════════════════════════════════════════════
    // RISK BOARD
    // ════════════════════════════════════════════════════════════════════════
    const rLevel = scanResult.riskLevel || 'Informational';
    fillRGB(RISK[rLevel] || RISK.Informational);
    doc.rect(ML, y, CW, 50, 'F');

    doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
    textRGB(WHITE); doc.text(rLevel.toUpperCase(), ML + 14, y + 22);

    doc.setFontSize(9); textRGB({ r:255, g:255, b:255 });
    doc.text('OVERALL RISK LEVEL', ML + 14, y + 38);

    const status = sanitize(scanResult.status || 'Needs Manual Review');
    doc.setFontSize(12); doc.setFont('helvetica', 'bold');
    textRGB(WHITE); doc.text(status, ML + CW - 14, y + 22, { align: 'right' });
    doc.setFontSize(9); textRGB({ r:220, g:220, b:240 });
    doc.text('STATUS', ML + CW - 14, y + 38, { align: 'right' });

    y += 70;

    // ════════════════════════════════════════════════════════════════════════
    // EXECUTIVE SUMMARY
    // ════════════════════════════════════════════════════════════════════════
    sectionHead('EXECUTIVE SUMMARY');
    const summary = `This automated VAPT assessment evaluated ${(meta.targetsScanned||[]).length} endpoints on ${sanitize(meta.rootUrl||'the target')}. ` +
      `A total of ${(scanResult.observations||[]).length} observations were logged. ` +
      `The overall risk is marked as ${rLevel}. Findings are ordered by severity below.`;
    const lc = wrapText(summary, ML, y, CW, { size: 10, color: GRAY, lh: 15 });
    y += lc * 15 + 15;

    // ════════════════════════════════════════════════════════════════════════
    // FINDINGS PIPELINE (Ordered by Severity)
    // ════════════════════════════════════════════════════════════════════════
    const grouped = { Critical: [], High: [], Medium: [], Low: [], Informational: [] };
    const order = ['Critical', 'High', 'Medium', 'Low', 'Informational'];
    
    // Categorize
    (scanResult.observations || []).forEach(obs => {
       const sev = getSeverity(obs);
       grouped[sev].push(obs);
    });

    order.forEach(sev => {
      if (grouped[sev].length === 0) return;
      
      y += 10;
      sectionHead(`${sev.toUpperCase()} FINDINGS`, RISK[sev], WHITE);
      
      grouped[sev].forEach((obs, idx) => {
        // --- Extract [A0x] module tag if present ---
        const tagMatch = String(obs).match(/^\[(A\d+)\]\s*/);
        const moduleId   = tagMatch ? tagMatch[1] : null;
        const moduleFull = moduleId ? (MODULE_NAMES[moduleId] || moduleId) : null;
        const cleanObs   = tagMatch ? String(obs).slice(tagMatch[0].length) : String(obs);

        // Estimate total height needed for this entry
        const textLines  = doc.splitTextToSize(sanitize(cleanObs), CW - 26).length;
        const entryH     = (moduleFull ? 18 : 0) + textLines * 14 + 14;
        need(entryH);

        // Row 1: bullet + module chip on the same line
        const chipY = y;
        fillRGB(RISK[sev]);
        doc.circle(ML + 6, chipY + 6, 4, 'F');   // bullet centred on chip row

        if (moduleFull) {
          doc.setFontSize(7.5);
          doc.setFont('helvetica', 'bold');
          const chipW = doc.getStringUnitWidth(moduleFull) * 7.5 + 14;
          // chip background
          doc.setFillColor(241, 245, 249);
          doc.roundedRect(ML + 16, chipY, chipW, 14, 2, 2, 'F');
          // chip border
          drawRGB(LGRAY);
          doc.setLineWidth(0.3);
          doc.roundedRect(ML + 16, chipY, chipW, 14, 2, 2, 'S');
          // chip label (baseline = chipY + 10 gives comfortable centre)
          textRGB(GRAY);
          doc.text(moduleFull, ML + 23, chipY + 10);
          y = chipY + 18;   // move past chip row with small gap
        }

        // Row 2: observation text (indented same as chip)
        const lc = wrapText(cleanObs, ML + 16, y + 10, CW - 20, { size: 10, color: BLACK, lh: 14 });
        y += lc * 14 + 18;  // advance past text + comfortable bottom gap
      });

    });

    // ════════════════════════════════════════════════════════════════════════
    // MANUAL VERIFICATION
    // ════════════════════════════════════════════════════════════════════════
    if ((scanResult.verificationSteps || []).length > 0) {
      y += 10;
      sectionHead('CHECKING MANUALLY (VERIFICATION STEPS)', { r:238, g:242, b:255 }, BLACK);
      (scanResult.verificationSteps || []).forEach((step, i) => {
         need(30);
         drawRGB(RISK.Informational); doc.setLineWidth(1); doc.rect(ML, y+1, 10, 10);
         const cln = wrapText(step, ML + 20, y + 10, CW - 20, { size: 10, color: BLACK, lh: 14 });
         y += Math.max(cln * 14 + 10, 24);
      });
    }

    // ════════════════════════════════════════════════════════════════════════
    // REMEDIATION / HOW TO CONQUER
    // ════════════════════════════════════════════════════════════════════════
    if ((scanResult.remediation || []).length > 0) {
      y += 10;
      sectionHead('HOW TO CONQUER (REMEDIATION)', { r:240, g:253, b:244 }, { r:22, g:101, b:52 });
      (scanResult.remediation || []).forEach((rem, i) => {
        need(30);
        simpleText(`${i + 1}.`, ML, y + 10, { size: 10, bold: true, color: {r:21, g:128, b:61} });
        const cln = wrapText(rem, ML + 16, y + 10, CW - 16, { size: 10, color: BLACK, lh: 14 });
        y += cln * 14 + 12;
      });
    }

    // ════════════════════════════════════════════════════════════════════════
    // ADDITIONAL INFO / NOTES
    // ════════════════════════════════════════════════════════════════════════
    if ((scanResult.notes || []).length > 0) {
      y += 10;
      sectionHead('ADDITIONAL INFO & NOTES', { r:255, g:247, b:237 }, { r:154, g:52, b:18 });
      (scanResult.notes || []).forEach(note => {
        need(30);
        simpleText('•', ML, y + 10, { size: 14, color: {r:234, g:88, b:12} });
        const cln = wrapText(note, ML + 12, y + 10, CW - 12, { size: 10, color: BLACK, lh: 14 });
        y += cln * 14 + 10;
      });
    }

    // ════════════════════════════════════════════════════════════════════════
    // RAW ATTACK SURFACE / EVIDENCE
    // ════════════════════════════════════════════════════════════════════════
    if (scanResult.evidence && Object.keys(scanResult.evidence).length > 0) {
      doc.addPage();
      y = 50;
      sectionHead('RAW ATTACK SURFACE EVIDENCE', { r:241, g:245, b:249 }, BLACK);

      const evData = JSON.stringify(scanResult.evidence, null, 2).split('\n');
      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      textRGB(GRAY);

      evData.forEach(ln => {
        need(10);
        const sln = sanitize(ln.length > 115 ? ln.substring(0, 112) + '...' : ln);
        doc.text(sln, ML, y);
        y += 10;
      });
    }

    // ════════════════════════════════════════════════════════════════════════
    // FOOTER (All Pages)
    // ════════════════════════════════════════════════════════════════════════
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      fillRGB(DARKBG); doc.rect(0, PH - 24, PW, 24, 'F');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
      textRGB(LGRAY); doc.text('Defensive Prox  |  VAPT Assessment Report  |  Confidential', ML, PH - 8);
      doc.text(`Page ${p} of ${totalPages}`, PW - MR, PH - 8, { align: 'right' });
    }

    return Buffer.from(doc.output('arraybuffer'));
  }
}
