import puppeteer from 'puppeteer';
import { Buffer } from 'node:buffer';

export default class SpiderCore {
  /**
   * Crawls the target domain using a visible, macro-style Headless Browser.
   * @param {string} startUrl - Starting point
   * @param {string} authMode - Authentication mode
   * @param {object} authMetadata - Auth headers/cookies (or Basic auth for macro typing)
   * @param {number} maxDepth - Max Depth
   * @param {number} maxPages - Max Pages
   * @returns {Promise<object>}
   */
  static async discoverTargets(startUrl, authMode, authMetadata, crawlOptions = {}) {
    const {
      maxDepth = 3,
      maxPages = 40,
      maxInteractionPasses = 6,
      maxClicks = 180,
      clickDelayMs = 320,
      pageSettlingDelayMs = 1500
    } = crawlOptions;
    const baseDomain = new URL(startUrl).hostname;
    const visited = new Set();
    const queue = [{ url: startUrl, depth: 0 }];
    const results = new Set();
    const attackSurfaceMap = {};
    const requestMap = {};
    let activeContextUrl = startUrl;

    console.log(`Starting Visual Macro Crawl on ${startUrl}`);

    let browser = null;
    let page = null;
    try {
      browser = await puppeteer.launch({
        headless: false, // Visible
        defaultViewport: null, // Full UI size
        args: [
          '--start-maximized',
          '--no-sandbox', 
          '--disable-setuid-sandbox', 
          '--ignore-certificate-errors', 
          '--disable-web-security'
        ]
      });

      page = await browser.newPage();
      
      // Set a premium user agent to avoid basic bot detection
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      
      // Inject visual cursor for 'WOW' factor
      await page.evaluateOnNewDocument(() => {
        window.addEventListener('DOMContentLoaded', () => {
          const cursor = document.createElement('div');
          cursor.id = 'vapt-visual-cursor';
          cursor.style.position = 'fixed';
          cursor.style.width = '20px';
          cursor.style.height = '20px';
          cursor.style.background = 'rgba(255, 0, 0, 0.5)';
          cursor.style.border = '2px solid red';
          cursor.style.borderRadius = '50%';
          cursor.style.pointerEvents = 'none';
          cursor.style.zIndex = '999999';
          cursor.style.transition = 'all 0.2s ease-out';
          document.body.appendChild(cursor);

          document.addEventListener('mousemove', e => {
            cursor.style.left = e.pageX + 'px';
            cursor.style.top = e.pageY + 'px';
          });
          
          window.highlightElement = (el) => {
             if (!el) return;
             const rect = el.getBoundingClientRect();
             cursor.style.left = (rect.left + rect.width / 2) + 'px';
             cursor.style.top = (rect.top + rect.height / 2) + 'px';
             el.style.outline = '3px solid red';
             el.style.backgroundColor = 'rgba(255, 255, 0, 0.2)';
             setTimeout(() => {
                el.style.outline = '';
                el.style.backgroundColor = '';
             }, 1000);
          };
        });
      });

      page.on('request', req => {
        try {
          const reqUrl = req.url();
          const reqMethod = req.method();
          if (!requestMap[activeContextUrl]) requestMap[activeContextUrl] = new Set();
          requestMap[activeContextUrl].add(`${reqMethod} ${reqUrl}`);
        } catch {
          // Ignore transient protocol errors from detached targets
        }
      });

      // Configure static headers (JWT / Session)
      const buildHeaders = () => {
        let headers = {};
        if (authMode === 'Authenticated' && authMetadata) {
          if (authMetadata.method === 'JWT') headers['Authorization'] = `Bearer ${authMetadata.token}`;
          else if (authMetadata.method === 'Session_Cookie') headers['Cookie'] = authMetadata.token;
        }
        return headers;
      };

      const extraHeaders = buildHeaders();
      if (Object.keys(extraHeaders).length > 0) {
        await page.setExtraHTTPHeaders(extraHeaders);
      }

      // MACRO HTML FORM LOGIN
      if (authMode === 'Authenticated' && authMetadata && authMetadata.method === 'Basic') {
        const decoded = Buffer.from(authMetadata.token, 'base64').toString('ascii');
        const [username, password] = decoded.split(':');
        
        console.log(`[Spider] Automating visual macro HTML Form login for: ${startUrl}`);
        try {
          await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
          
          // Wait briefly for SPA fade-ins
          await new Promise(r => setTimeout(r, 3000));

          const locators = await page.evaluate(() => {
              const passFields = document.querySelectorAll('input[type="password"]');
              if (passFields.length === 0) return null;
              
              const passField = passFields[0];
              passField.id = passField.id || 'vapt-macro-pass';
              
              const form = passField.closest('form');
              let userField = form ? form.querySelector('input[type="text"], input[type="email"]') : document.querySelector('input[type="text"], input[type="email"]');
              
              if (userField) userField.id = userField.id || 'vapt-macro-user';

              const btn = form ? form.querySelector('button, input[type="submit"]') : Array.from(document.querySelectorAll('button')).find(b => /(log|sign|submit|enter)/i.test(b.textContent));
              if (btn) btn.id = btn.id || 'vapt-macro-btn';

              return {
                 passId: passField.id,
                 userId: userField ? userField.id : null,
                 btnId: btn ? btn.id : null
              };
          });

          if (locators) {
              console.log('[Spider] Heuristically found login form parameters. Typing credentials...');
              if (locators.userId) {
                await page.evaluate((id) => window.highlightElement(document.getElementById(id)), locators.userId);
                await page.focus(`#${locators.userId}`);
                await page.type(`#${locators.userId}`, username, { delay: 100 });
              }
              await page.evaluate((id) => window.highlightElement(document.getElementById(id)), locators.passId);
              await page.focus(`#${locators.passId}`);
              await page.type(`#${locators.passId}`, password, { delay: 100 });
              
              if (locators.btnId) {
                  await new Promise(r => setTimeout(r, 800));
                  await page.evaluate((id) => window.highlightElement(document.getElementById(id)), locators.btnId);
                  await page.click(`#${locators.btnId}`);
                  console.log('[Spider] Clicked login button. Waiting for framework transition...');
                  await new Promise(r => setTimeout(r, 5000)); 
              }
          } else {
              console.log('[Spider] No obvious password box found. Skipping macro login.');
          }
        } catch (loginErr) {
          console.error(`[Spider] Login automation failed: ${loginErr.message}`);
        }
      }

      // DYNAMIC RECON SEQUENCE
      while (queue.length > 0 && visited.size < maxPages) {
        const { url: currentUrl, depth } = queue.shift();
        if (visited.has(currentUrl) || depth > maxDepth) continue;
        
        visited.add(currentUrl);
        results.add(currentUrl);

        try {
          console.log(`[Spider] Navigating to: ${currentUrl}`);
          // ─── HELPER: Collect links from DOM safely ───────────────────────────
          const collectLinksFromPage = async () => {
            try {
              return await page.evaluate((baseDomainStr) => {
                const links = new Set();
                links.add(window.location.href);

                // Only real anchor navigation links — NOT <link> stylesheet/icon tags
                document.querySelectorAll('a[href]').forEach(el => {
                  const href = el.getAttribute('href');
                  if (!href || /^(javascript|mailto|tel|data|blob|#)/i.test(href.trim())) return;
                  try { links.add(new URL(href, window.location.href).toString()); } catch {}
                });

                // SPA router-specific attributes (Angular, Vue, React-Router)
                ['routerLink','ng-href','data-href','data-url','data-route','ng-reflect-router-link'].forEach(attr => {
                  document.querySelectorAll(`[${attr}]`).forEach(el => {
                    const tag = el.tagName.toLowerCase();
                    if (tag === 'link' || tag === 'script' || tag === 'meta') return;
                    const href = el.getAttribute(attr);
                    if (!href) return;
                    try { links.add(new URL(href, window.location.href).toString()); } catch {}
                  });
                });

                // Form action endpoints
                document.querySelectorAll('form[action]').forEach(form => {
                  const action = form.getAttribute('action');
                  if (!action || /^(javascript|#)/i.test(action.trim())) return;
                  try { links.add(new URL(action, window.location.href).toString()); } catch {}
                });

                const forms = Array.from(document.querySelectorAll('form')).map(f => ({
                  action: f.action || 'self',
                  method: (f.method || 'GET').toUpperCase(),
                  inputs: Array.from(f.querySelectorAll('input, select, textarea')).map(i => ({
                    name: i.name || 'unnamed',
                    type: i.type || 'text'
                  }))
                }));

                return { links: Array.from(links), forms };
              }, baseDomain);
            } catch (e) {
              console.log(`[Spider] collectLinksFromPage failed: ${e.message}`);
              return { links: [], forms: [] };
            }
          };

          // ─── Phase 1: Collect links BEFORE any clicking ──────────────────────
          let extraction = await collectLinksFromPage();
          console.log(`[Spider] Phase 1 collected ${extraction.links.length} links from ${currentUrl}`);

          // ─── Phase 2: DOM Interaction (Puppeteer-native, survives navigation) ─
          const dangerWords = /delete|remove|logout|sign out|buy|checkout|pay|place order|confirm|approve/i;
          const candidateSelector = [
            'button:not([type="submit"])',
            '[role="button"]', '[role="tab"]', '[role="menuitem"]', '[role="option"]',
            '[aria-expanded="false"]', '[data-toggle]', '[data-bs-toggle]',
            '.dropdown-toggle', '.menu-item', '.nav-link', '.tab',
            '.accordion-header', 'details > summary',
            'div[class*="menu"]', 'div[class*="dropdown"]', 'div[class*="tab"]'
          ].join(', ');

          try {
            const clickHandles = await page.$$(candidateSelector);
            let clicksDone = 0;

            for (const handle of clickHandles) {
              if (clicksDone >= maxClicks) break;
              try {
                const elInfo = await page.evaluate(el => {
                  if (!el || !(el instanceof Element)) return null;
                  const style = window.getComputedStyle(el);
                  const rect = el.getBoundingClientRect();
                  const isVisible = style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 2 && rect.height > 2;
                  if (!isVisible) return null;
                  const text = (el.textContent || '').toLowerCase();
                  return { text, tagName: el.tagName };
                }, handle);

                if (!elInfo) continue;
                if (dangerWords.test(elInfo.text)) continue;

                const pageBeforeClick = page.url();

                await handle.evaluate(el => {
                  el.scrollIntoView({ block: 'center' });
                  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
                });
                await new Promise(r => setTimeout(r, 80));
                await handle.click({ delay: 50 }).catch(() => {});

                await new Promise(r => setTimeout(r, clickDelayMs));
                clicksDone++;

                // If click caused a full page navigation away, go back
                if (page.url() !== pageBeforeClick && !page.url().startsWith(pageBeforeClick)) {
                  console.log(`[Spider] DOM click triggered navigation to ${page.url()}, returning to ${currentUrl}`);
                  await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
                  await new Promise(r => setTimeout(r, 1000));
                }

                // Collect new links revealed by this interaction
                const newLinks = await collectLinksFromPage();
                newLinks.links.forEach(l => { if (!extraction.links.includes(l)) extraction.links.push(l); });

              } catch { /* Stale element or click error — skip */ }
            }
          } catch (interactErr) {
            console.log(`[Spider] DOM interaction phase error: ${interactErr.message}`);
          }

          // Scroll for visual effect
          await page.evaluate(() => window.scrollBy(0, 400)).catch(() => {});
          await new Promise(r => setTimeout(r, 500));

          console.log(`[Spider] Total links after interaction: ${extraction.links.length}`);

          // ─── Save Attack Surface Data ─────────────────────────────────────────
          const parsedTarget = new URL(currentUrl);
          const params = Array.from(parsedTarget.searchParams.keys());
          attackSurfaceMap[currentUrl] = {
            forms: extraction.forms,
            queryParams: params,
            requests: Array.from(requestMap[currentUrl] || [])
          };

          // ─── Queue new same-domain links ──────────────────────────────────────
          const ASSET_REGEX = /\.(png|jpg|jpeg|gif|svg|ico|css|js|woff|woff2|ttf|eot|pdf|zip|exe|map)(\?.*)?$/i;
          let newQueued = 0;
          for (let link of extraction.links) {
            try {
              const parsed = new URL(link);
              if (
                parsed.hostname === baseDomain &&
                !visited.has(parsed.toString()) &&
                !ASSET_REGEX.test(parsed.pathname) &&
                (parsed.protocol === 'http:' || parsed.protocol === 'https:')
              ) {
                parsed.hash = '';
                const cleanUrl = parsed.toString();
                if (!visited.has(cleanUrl)) {
                  queue.push({ url: cleanUrl, depth: depth + 1 });
                  newQueued++;
                }
              }
            } catch { /* Ignore malformed */ }
          }
          console.log(`[Spider] Queued ${newQueued} new endpoints from ${currentUrl}`);

        } catch (err) {
          console.error(`Puppeteer failed to spider ${currentUrl}: ${err.message}`);
        }
      }

    } catch (e) {
      console.error('Critical Spider Error:', e);
      if (browser) await browser.close();
      throw e;
    }

    console.log(`Visible Crawl completed. Discovered ${results.size} distinct endpoints.`);
    return {
      endpoints: Array.from(results),
      attackSurface: attackSurfaceMap,
      browser,
      page
    };
  }
}
