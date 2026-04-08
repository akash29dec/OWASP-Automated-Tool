import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');

// ─── Payload Loader ────────────────────────────────────────────────────────────
function loadPayloads(file, fallback = []) {
  try {
    const raw = fs.readFileSync(path.join(ROOT, file), 'utf8');
    return [...new Set(raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean))];
  } catch { return fallback; }
}

// ─── Smart XSS Category Sampler ───────────────────────────────────────────────
// With 6000+ payloads, testing all is impractical. Instead we pick the best
// representative from each distinct attack class — covering full breadth fast.
function smartSampleXSS(payloads, authPage = false) {
  // Attack vector categories — order matters (most likely to work first)
  const categories = [
    // 1. Script tag injection
    p => p.startsWith('<script') && p.includes('alert'),
    // 2. img onerror
    p => p.startsWith('<img') && p.includes('onerror'),
    // 3. svg onload
    p => p.startsWith('<svg') && p.includes('onload'),
    // 4. iframe / object
    p => (p.startsWith('<iframe') || p.startsWith('<object')) && p.includes('alert'),
    // 5. javascript: protocol
    p => p.includes('javascript:alert'),
    // 6. Event handler on input/form element
    p => p.startsWith('<input') && p.match(/on\w+=alert/),
    // 7. Event handler on body
    p => p.startsWith('<body') && p.match(/on\w+=alert/),
    // 8. Generic event handler on any element
    p => p.match(/on(click|mouseover|focus|load|error|submit)=alert/i),
    // 9. quote-breakout context injection
    p => (p.startsWith('\'') || p.startsWith('"') || p.startsWith('</')) && p.includes('alert'),
    // 10. Encoding / obfuscation bypasses
    p => (p.includes('&#') || p.includes('%3C') || p.includes('\\u')) && p.includes('alert'),
    // 11. Template injection
    p => p.startsWith('{{') || p.startsWith('${'),
    // 12. CSS / style injection
    p => p.includes('expression(') || p.includes('style='),
    // 13. data: URI
    p => p.includes('data:text/html') || p.includes('data:&comma;'),
    // 14. SVG xlink / animate
    p => p.includes('xlink:href') || p.includes('<animate'),
    // 15. audio / video onerror
    p => (p.startsWith('<audio') || p.startsWith('<video')) && p.match(/on\w+=alert/),
  ];

  const selected = new Set();
  // Pick up to 2 from each category
  const perCat = authPage ? 3 : 2;
  for (const cat of categories) {
    let count = 0;
    for (const p of payloads) {
      if (count >= perCat) break;
      if (cat(p) && !selected.has(p)) { selected.add(p); count++; }
    }
  }
  // Always include canary for reflection detection
  selected.add(XSS_CANARY);
  // Fill remaining slots with evenly-spaced samples if needed
  if (selected.size < 30) {
    const step = Math.floor(payloads.length / (30 - selected.size));
    payloads.filter((_, i) => i % step === 0).slice(0, 30).forEach(p => selected.add(p));
  }
  console.log(`[A03 XSS] Smart sample: ${selected.size} payloads from ${payloads.length} (covering ${categories.length} attack categories)`);
  return [...selected].slice(0, authPage ? 50 : 30);
}

// ─── SQL error fingerprints ────────────────────────────────────────────────────
const SQLI_ERRORS = [
  /sql syntax/i, /mysql_fetch/i, /ORA-\d{5}/, /PostgreSQL.*ERROR/i,
  /Warning.*mysql_/i, /Unclosed quotation mark/i,
  /Microsoft OLE DB Provider/i, /ODBC SQL Server Driver/i,
  /SQLite\/JDBCDriver/i, /SQLSTATE\[/i,
  /You have an error in your SQL syntax/i, /Unterminated string constant/i,
  /mysql_num_rows/i, /System\.Data\.SqlClient/i, /Incorrect syntax near/i,
  /syntax error at or near/i, /quoted string not properly terminated/i,
  /invalid input syntax for/i, /division by zero/i,
];

const BLIND_SLEEP_MS = 3000;
const XSS_CANARY = 'DEFENSIVE_XSS_7CANARY321';

// Auth page priority
const AUTH_KEYWORDS = ['login','signin','sign-in','signup','sign-up','register',
  'forgot','reset','password','auth','account/create','credentials','logon'];
const AUTH_FIELD_KEYWORDS = ['user','email','pass','login','phone','mobile','search','query'];

export default class A03Injection {
  static async execute(url, authMode, authMetadata, baseResult, page) {
    const result = {
      ...baseResult,
      observations: [], notes: [], evidence: {},
      remediation: [], verificationSteps: []
    };

    if (!page) {
      result.observations.push(`[A03] No browser context for ${url}.`);
      return result;
    }

    const allSQLi = loadPayloads('Payloads.txt',   ["' OR 1=1 --", "' OR '1'='1"]);
    const allXSS  = loadPayloads('XSS_Payloads.txt', ['<script>alert(1)</script>', XSS_CANARY]);
    const blindSQL = [
      "' OR SLEEP(3) --",
      "'; WAITFOR DELAY '0:0:3' --",
      "1; SELECT pg_sleep(3) --",
      "1 AND SLEEP(3) --",
    ];

    const isAuthPage = AUTH_KEYWORDS.some(k => url.toLowerCase().includes(k));
    const sqliSample = sampleEven(allSQLi, isAuthPage ? 10 : 6);
    const xssSample  = smartSampleXSS(allXSS, isAuthPage); // category-aware, ~30-50 payloads


    console.log(`[A03] ${url} | auth=${isAuthPage} | sqli=${sqliSample.length} xss=${xssSample.length}`);

    try {
      // ── Navigate & wait for SPA to fully render ──────────────────────────
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 15000 }).catch(async () => {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
      });
      await page.waitForSelector('input, textarea, [role="textbox"]', { timeout: 5000 }).catch(() => {});
      await new Promise(r => setTimeout(r, 800));

      // ── Discover all visible injectable fields ────────────────────────────
      const fields = await discoverFields(page);
      if (fields.length === 0) {
        result.observations.push(`[A03] No injectable fields found on ${url}.`);
        result.riskLevel = 'Informational'; result.status = 'Pass';
        return result;
      }

      // Priority: auth fields first
      fields.sort((a, b) => {
        const aP = AUTH_FIELD_KEYWORDS.some(k => (a.name + a.placeholder).toLowerCase().includes(k)) ? 0 : 1;
        const bP = AUTH_FIELD_KEYWORDS.some(k => (b.name + b.placeholder).toLowerCase().includes(k)) ? 0 : 1;
        return aP - bP;
      });

      result.observations.push(`[A03] Found ${fields.length} field(s) on ${url} — starting 3-phase scan...`);
      console.log(`[A03] Fields: ${fields.map(f => f.name || f.placeholder).join(', ')}`);

      let sqliFound = 0, blindFound = 0, xssFound = 0;

      // ══════════════════════════════════════════════════════════════════════
      // PHASE 1 — ERROR-BASED SQLi (browser automation with API response check)
      // ══════════════════════════════════════════════════════════════════════
      for (const field of fields) {
        if (sqliFound >= 2) break;

        for (const payload of sqliSample) {
          try {
            // Reload page fresh for each attempt
            await page.goto(url, { waitUntil: 'networkidle0', timeout: 12000 }).catch(async () => {
              await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 });
            });
            await new Promise(r => setTimeout(r, 500));

            // Highlight field
            if (field.selector) await highlightField(page, field.selector, '#dc2626');

            // Fill field instantly (no slow typing)
            const filled = await fillField(page, field, payload);
            if (!filled) continue;

            // Capture any API response triggered by form submit
            const capturedResponses = [];
            const responseHandler = (response) => {
              const rUrl = response.url();
              // Only capture same-domain XHR/API calls
              const targetHost = new URL(url).hostname;
              if (rUrl.includes(targetHost) && !rUrl.match(/\.(css|js|png|jpg|ico|svg|woff)/)) {
                capturedResponses.push(response);
              }
            };
            page.on('response', responseHandler);

            // Click submit button
            const submitted = await clickSubmit(page, field.selector);
            if (!submitted) {
              page.off('response', responseHandler);
              continue;
            }

            // Wait for API response or page settle
            await new Promise(r => setTimeout(r, 2000));
            page.off('response', responseHandler);

            // Check API response bodies for SQL errors
            let foundInAPI = false;
            for (const resp of capturedResponses) {
              try {
                const body = await resp.text();
                const match = SQLI_ERRORS.find(p => p.test(body));
                if (match) {
                  sqliFound++;
                  foundInAPI = true;
                  const snap = body.substring(0, 200);
                  result.observations.push(
                    `[A03 SQLi] CRITICAL: SQL error in API response from field [${field.name || field.placeholder}] at ${url} | Payload: "${payload.substring(0, 50)}" | Response: "${snap}"`
                  );
                  result.riskLevel = 'Critical'; result.status = 'Potential Risk';
                  addSQLiRemediation(result, field.name || field.placeholder, url);
                  if (!result.evidence.sqli) result.evidence.sqli = [];
                  result.evidence.sqli.push({ field: field.name, url, payload, snippet: snap, apiUrl: resp.url() });
                  break;
                }
              } catch {}
            }

            if (foundInAPI) break;

            // Also check rendered page HTML
            const pageHtml = await page.evaluate(() => document.body.innerText + document.body.innerHTML).catch(() => '');
            const htmlMatch = SQLI_ERRORS.find(p => p.test(pageHtml));
            if (htmlMatch) {
              sqliFound++;
              const idx = pageHtml.search(htmlMatch);
              const snap = pageHtml.substring(Math.max(0, idx - 40), Math.min(pageHtml.length, idx + 140));
              result.observations.push(
                `[A03 SQLi] CRITICAL: SQL error in page HTML — field [${field.name || field.placeholder}] at ${url} | Payload: "${payload.substring(0, 50)}" | Error: "${snap.substring(0, 100)}"`
              );
              result.riskLevel = 'Critical'; result.status = 'Potential Risk';
              addSQLiRemediation(result, field.name || field.placeholder, url);
              if (!result.evidence.sqli) result.evidence.sqli = [];
              result.evidence.sqli.push({ field: field.name, url, payload, snippet: snap });
              break;
            }

          } catch (e) {
            console.warn(`[A03 SQLi] error on field [${field.name}]: ${e.message}`);
          }
        }
        if (field.selector) await clearHighlight(page, field.selector).catch(() => {});
      }

      // ══════════════════════════════════════════════════════════════════════
      // PHASE 2 — TIME-BASED BLIND SQLi
      // ══════════════════════════════════════════════════════════════════════
      for (const field of fields.slice(0, 2)) { // only top 2 priority fields
        if (blindFound >= 1) break;

        for (const payload of blindSQL) {
          try {
            await page.goto(url, { waitUntil: 'networkidle0', timeout: 12000 }).catch(async () => {
              await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 });
            });
            await new Promise(r => setTimeout(r, 400));

            if (field.selector) await highlightField(page, field.selector, '#f59e0b');
            const filled = await fillField(page, field, payload);
            if (!filled) continue;

            const t0 = Date.now();
            await clickSubmit(page, field.selector);
            await new Promise(r => setTimeout(r, BLIND_SLEEP_MS + 1000));
            const elapsed = Date.now() - t0;

            if (elapsed >= BLIND_SLEEP_MS - 200) {
              blindFound++;
              result.observations.push(
                `[A03 Blind SQLi] HIGH: Time-based blind SQLi suspected — field [${field.name || field.placeholder}] at ${url} — server delayed ${(elapsed/1000).toFixed(1)}s | Payload: "${payload}"`
              );
              if (result.riskLevel !== 'Critical') { result.riskLevel = 'High'; result.status = 'Potential Risk'; }
              addBlindSQLiRemediation(result, field.name || field.placeholder, url);
              if (!result.evidence.blind_sqli) result.evidence.blind_sqli = [];
              result.evidence.blind_sqli.push({ field: field.name, url, payload, ms: elapsed });
              break;
            }
          } catch (e) {
            console.warn(`[A03 Blind] error: ${e.message}`);
          }
        }
      }

      // ══════════════════════════════════════════════════════════════════════
      // PHASE 3 — XSS (reflection check via API response + page HTML)
      // ══════════════════════════════════════════════════════════════════════
      for (const field of fields) {
        if (xssFound >= 2) break;

        for (const payload of xssSample) {
          try {
            await page.goto(url, { waitUntil: 'networkidle0', timeout: 12000 }).catch(async () => {
              await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 });
            });
            await new Promise(r => setTimeout(r, 400));

            // Override alert/confirm/prompt to detect DOM XSS execution
            await page.evaluate(() => {
              window.__xss_fired__ = false;
              window.alert = window.confirm = window.prompt = () => { window.__xss_fired__ = true; return ''; };
            }).catch(() => {});

            if (field.selector) await highlightField(page, field.selector, '#7c3aed');
            const filled = await fillField(page, field, payload);
            if (!filled) continue;

            const capturedBodies = [];
            const rHandler = async (resp) => {
              try {
                const targetHost = new URL(url).hostname;
                if (resp.url().includes(targetHost) && !resp.url().match(/\.(css|js|png|jpg|ico|svg|woff)/)) {
                  capturedBodies.push(await resp.text().catch(() => ''));
                }
              } catch {}
            };
            page.on('response', rHandler);

            await clickSubmit(page, field.selector);
            await new Promise(r => setTimeout(r, 1500));
            page.off('response', rHandler);

            // Refresh override after possible page navigation
            await page.evaluate(() => {
              window.alert = window.confirm = window.prompt = () => { window.__xss_fired__ = true; return ''; };
            }).catch(() => {});
            await new Promise(r => setTimeout(r, 300));

            // Check 1: did a script execute?
            const fired = await page.evaluate(() => !!window.__xss_fired__).catch(() => false);
            if (fired) {
              xssFound++;
              result.observations.push(`[A03 XSS] CRITICAL: XSS script EXECUTED in field [${field.name || field.placeholder}] at ${url} | Payload: "${payload.substring(0, 80)}"`);
              result.riskLevel = 'Critical'; result.status = 'Potential Risk';
              addXSSRemediation(result, field.name || field.placeholder, url);
              if (!result.evidence.xss) result.evidence.xss = [];
              result.evidence.xss.push({ field: field.name, url, payload, type: 'DOM Execution' });
              break;
            }

            // Check 2: raw reflection in page HTML
            const html = await page.evaluate(() => document.body.innerHTML).catch(() => '');
            const encoded = html.includes('&lt;script') || html.includes('&#60;script');
            if (payload.length > 5 && html.includes(payload.substring(0, Math.min(20, payload.length))) && !encoded) {
              xssFound++;
              result.observations.push(`[A03 XSS] HIGH: Payload reflected UNENCODED in page HTML — field [${field.name || field.placeholder}] at ${url} | Payload: "${payload.substring(0, 60)}"`);
              if (result.riskLevel !== 'Critical') { result.riskLevel = 'High'; result.status = 'Potential Risk'; }
              addXSSRemediation(result, field.name || field.placeholder, url);
              if (!result.evidence.xss) result.evidence.xss = [];
              result.evidence.xss.push({ field: field.name, url, payload, type: 'Reflected HTML' });
              break;
            }

            // Check 3: raw reflection in any API response
            const apiReflect = capturedBodies.find(b => b.includes(payload.substring(0, 15)) && !b.includes('&lt;'));
            if (apiReflect) {
              xssFound++;
              result.observations.push(`[A03 XSS] MEDIUM: Payload reflected in API response — field [${field.name || field.placeholder}] at ${url}. May be stored/second-order XSS.`);
              if (result.riskLevel !== 'Critical' && result.riskLevel !== 'High') { result.riskLevel = 'Medium'; result.status = 'Potential Risk'; }
              addXSSRemediation(result, field.name || field.placeholder, url);
              if (!result.evidence.xss) result.evidence.xss = [];
              result.evidence.xss.push({ field: field.name, url, payload, type: 'API Reflection' });
              break;
            }

          } catch (e) {
            console.warn(`[A03 XSS] error: ${e.message}`);
          }
        }
        if (field.selector) await clearHighlight(page, field.selector).catch(() => {});
      }

      // ── Summary ─────────────────────────────────────────────────────────────
      if (sqliFound === 0 && blindFound === 0 && xssFound === 0) {
        result.observations.push(`[A03] All ${fields.length} field(s) on ${url} passed SQLi + Blind + XSS checks.`);
        result.riskLevel = result.riskLevel || 'Informational';
        result.status = result.status || 'Pass';
        result.notes.push(`A03: No injection detected on ${url}. For deeper coverage: manual Burp Suite intruder attack + stored XSS testing.`);
      }

    } catch (err) {
      result.observations.push(`[A03] Exception on ${url}: ${err.message}`);
    }

    return result;
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

async function discoverFields(page) {
  return page.evaluate(() => {
    const SKIP = new Set(['hidden','submit','button','checkbox','radio','file','image','reset']);
    const out = [];
    document.querySelectorAll('input, textarea, select, [role="textbox"], [contenteditable="true"]').forEach(el => {
      if (SKIP.has((el.type || '').toLowerCase())) return;
      if (el.offsetParent === null && el.type !== 'password') return; // skip invisible (except password)
      const name = el.name || el.id || '';
      const placeholder = el.getAttribute('placeholder') || el.getAttribute('aria-label') || '';
      const selector = el.id ? `#${CSS.escape(el.id)}` : el.name ? `[name="${el.name}"]` : null;
      if (!selector && !placeholder) return;

      // Find submit button
      const form = el.closest('form');
      let submitSel = null;
      if (form) {
        const btn = form.querySelector('[type=submit], button:not([type=button])');
        if (btn) submitSel = btn.id ? `#${CSS.escape(btn.id)}` : null;
      } else {
        // Look upward for a button sibling/parent
        let parent = el.parentElement;
        for (let i = 0; i < 5 && parent; i++) {
          const btn = parent.querySelector('[type=submit], button:not([type=button]), [role=button]');
          if (btn) {
            submitSel = btn.id ? `#${CSS.escape(btn.id)}` : `button:not([type=button])`;
            break;
          }
          parent = parent.parentElement;
        }
      }

      out.push({ name, placeholder, type: el.type || el.tagName.toLowerCase(), selector, submitSel });
    });
    return out;
  }).catch(() => []);
}

async function fillField(page, field, payload) {
  if (!field.selector) return false;
  try {
    // Check element exists
    const exists = await page.$(field.selector);
    if (!exists) return false;

    await page.evaluate((sel, val) => {
      const el = document.querySelector(sel);
      if (!el) return;
      el.focus();
      // Set value and fire React-compatible events
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
        || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (nativeInputValueSetter) nativeInputValueSetter.call(el, val);
      else el.value = val;
      el.dispatchEvent(new InputEvent('input',  { bubbles: true, data: val }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, field.selector, payload);
    return true;
  } catch { return false; }
}

async function clickSubmit(page, fieldSelector) {
  try {
    const clicked = await page.evaluate((sel) => {
      // Find submit button near the field
      const el = sel ? document.querySelector(sel) : null;

      // 1. Check parent form
      const form = el?.closest('form');
      if (form) {
        const btn = form.querySelector('[type=submit], button:not([type=button])');
        if (btn) { btn.click(); return 'form-btn'; }
        form.submit(); return 'form-submit';
      }

      // 2. Walk upward to find a button
      let parent = el?.parentElement;
      for (let i = 0; i < 6 && parent; i++) {
        const btn = parent.querySelector('[type=submit], button:not([type=button]), [role=button]');
        if (btn) { btn.click(); return 'parent-btn'; }
        parent = parent.parentElement;
      }

      // 3. Press Enter on the field
      return 'enter';
    }, fieldSelector);

    if (clicked === 'enter' && fieldSelector) {
      await page.focus(fieldSelector).catch(() => {});
      await page.keyboard.press('Enter');
    }
    return true;
  } catch { return false; }
}

async function highlightField(page, sel, color = '#dc2626') {
  await page.evaluate((s, c) => {
    const el = document.querySelector(s);
    if (el) { el.style.outline = `3px solid ${c}`; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }, sel, color).catch(() => {});
  await new Promise(r => setTimeout(r, 150));
}

async function clearHighlight(page, sel) {
  await page.evaluate((s) => { const el = document.querySelector(s); if (el) el.style.outline = ''; }, sel).catch(() => {});
}

function sampleEven(arr, n) {
  if (arr.length <= n) return arr;
  const step = Math.floor(arr.length / n);
  return arr.filter((_, i) => i % step === 0).slice(0, n);
}

function addSQLiRemediation(result, field, url) {
  if (!result.remediation.some(r => r.includes('parameterised'))) {
    result.remediation.push('Use parameterised queries / prepared statements for ALL database interactions.');
    result.remediation.push('Never concatenate user input into SQL strings. Use an ORM with bound parameters.');
    result.remediation.push('Deploy a WAF with OWASP Core Rule Set enabled.');
  }
  result.verificationSteps.push(`Test [${field}] at ${url} with: ' OR 1=1 -- and observe if extra data is returned.`);
}

function addBlindSQLiRemediation(result, field, url) {
  addSQLiRemediation(result, field, url);
  result.verificationSteps.push(`Blind test: inject SLEEP(5) into [${field}] at ${url}. If response takes ≥5s, vulnerable.`);
}

function addXSSRemediation(result, field, url) {
  if (!result.remediation.some(r => r.includes('output encoding'))) {
    result.remediation.push('Implement context-aware output encoding before rendering user input into HTML.');
    result.remediation.push("Set Content-Security-Policy: default-src 'self' to block inline scripts.");
    result.remediation.push('Set X-XSS-Protection: 1; mode=block and X-Content-Type-Options: nosniff headers.');
  }
  result.verificationSteps.push(`Type <script>alert(1)</script> into [${field}] at ${url}. If alert fires, XSS confirmed.`);
}
