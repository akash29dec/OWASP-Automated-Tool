export default class A01BrokenAccessControl {
  static async execute(url, authMode, authMetadata, lowPrivMetadata, baseResult, page) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };

    try {
      if (!page) {
        result.observations.push(`Failed to receive live RPA Page browser context.`);
        return result;
      }

      console.log(`[A01 RPA] Visually testing Access Control on: ${url}`);

      // ─── Helper: inject session credentials into page ─────────────────────
      const applyAuth = async (meta) => {
        await page.setExtraHTTPHeaders({});
        if (!meta || !meta.token) return;
        if (meta.method === 'JWT') {
          await page.setExtraHTTPHeaders({ 'Authorization': `Bearer ${meta.token}` });
        } else if (meta.method === 'Session_Cookie') {
          const cookieArr = meta.token.split(';').map(c => c.trim()).filter(Boolean);
          for (let c of cookieArr) {
            const [name, ...rest] = c.split('=');
            const value = rest.join('=');
            if (name && value !== undefined) await page.setCookie({ name, value, url });
          }
        } else if (meta.method === 'Basic') {
          // For Basic, we need to log in via the macro login form
          const { Buffer } = await import('node:buffer');
          const decoded = Buffer.from(meta.token, 'base64').toString('ascii');
          const [username, password] = decoded.split(':');

          try {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
            await new Promise(r => setTimeout(r, 2500));

            const locators = await page.evaluate(() => {
              const passFields = document.querySelectorAll('input[type="password"]');
              if (passFields.length === 0) return null;
              const passField = passFields[0];
              passField.id = passField.id || 'vapt-bac-pass';
              const form = passField.closest('form');
              let userField = form ? form.querySelector('input[type="text"], input[type="email"]') : document.querySelector('input[type="text"], input[type="email"]');
              if (userField) userField.id = userField.id || 'vapt-bac-user';
              const btn = form ? form.querySelector('button, input[type="submit"]') : Array.from(document.querySelectorAll('button')).find(b => /(log|sign|submit|enter)/i.test(b.textContent));
              if (btn) btn.id = btn.id || 'vapt-bac-btn';
              return { passId: passField.id, userId: userField ? userField.id : null, btnId: btn ? btn.id : null };
            });

            if (locators) {
              if (locators.userId) { await page.focus(`#${locators.userId}`); await page.type(`#${locators.userId}`, username, { delay: 80 }); }
              await page.focus(`#${locators.passId}`); await page.type(`#${locators.passId}`, password, { delay: 80 });
              if (locators.btnId) { await page.click(`#${locators.btnId}`); await new Promise(r => setTimeout(r, 4000)); }
            }
          } catch (loginErr) {
            result.observations.push(`[A01] Login automation for credential check failed: ${loginErr.message}`);
          }
        }
      };

      // ─── Helper: check if page is actually accessible (not blocked) ───────
      const isPageAccessible = async () => {
        const currentUrl = page.url();
        const pageText = await page.evaluate(() => document.body ? document.body.innerText.toLowerCase() : '').catch(() => '');
        const hasBlockMessage = /unauthorized|access denied|login required|forbidden|sign in|please log/i.test(pageText);
        return { url: currentUrl, blocked: hasBlockMessage };
      };

      if (authMode === 'Authenticated') {

        // ════════════════════════════════════════════════════════
        // STAGE 1: Unauthenticated Access (wipe session →  test)
        // ════════════════════════════════════════════════════════
        const client = await page.target().createCDPSession();
        await client.send('Network.clearBrowserCookies');
        await page.setExtraHTTPHeaders({});

        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await new Promise(r => setTimeout(r, 2000));
        const unAuthCheck = await isPageAccessible();

        if (unAuthCheck.url === url && !unAuthCheck.blocked) {
          result.observations.push(`[STAGE 1 - UNAUTH] ⚠️ ${url} is accessible WITHOUT any session — POTENTIAL BAC FLAW.`);
          result.status = 'Potential Risk';
          result.riskLevel = 'High';
          result.notes.push(`Manual verification required: If this URL displays sensitive data without login, it is a Critical BAC/IDOR vulnerability.`);
          result.remediation = result.remediation || [];
          result.remediation.push("Validate session tokens on EVERY server-side request — never rely only on client-side routing guards.");
          result.verificationSteps = result.verificationSteps || [];
          result.verificationSteps.push(`Open an Incognito window and navigate to: ${url}`);
          result.verificationSteps.push("If sensitive data loads without a login prompt → confirmed Critical BAC vulnerability.");
          result.evidence.unauthAccess = { url, accessible: true };
        } else {
          const reason = unAuthCheck.blocked ? 'access-denied text detected in DOM' : `redirected to ${unAuthCheck.url}`;
          result.observations.push(`[STAGE 1 - UNAUTH] ✅ ${url} correctly blocked unauthenticated access (${reason}).`);
          result.status = 'Pass';
          result.riskLevel = 'Informational';
        }

        // ════════════════════════════════════════════════════════
        // STAGE 2: Admin Access (confirm admin can reach the page)
        // ════════════════════════════════════════════════════════
        await client.send('Network.clearBrowserCookies');
        await page.setExtraHTTPHeaders({});
        await applyAuth(authMetadata);

        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.evaluate(() => window.scrollBy(0, 300)).catch(() => { });
        await new Promise(r => setTimeout(r, 1500));
        const adminCheck = await isPageAccessible();

        if (adminCheck.url === url && !adminCheck.blocked) {
          result.observations.push(`[STAGE 2 - ADMIN] ✅ Admin/high-priv user successfully accessed ${url}.`);
        } else {
          result.observations.push(`[STAGE 2 - ADMIN] ℹ️ Even admin was blocked at ${url} (redirected to ${adminCheck.url}).`);
        }

        // ════════════════════════════════════════════════════════
        // STAGE 3: Low-Privilege User Escalation Attack
        // This is the REAL BAC test — replay admin URLs as low-priv user
        // ════════════════════════════════════════════════════════
        if (lowPrivMetadata) {
          result.observations.push(`[STAGE 3 - BAC ESCALATION] Testing if low-privilege user can access: ${url}`);

          await client.send('Network.clearBrowserCookies');
          await page.setExtraHTTPHeaders({});
          await applyAuth(lowPrivMetadata);

          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await page.evaluate(() => window.scrollBy(0, 300)).catch(() => { });
          await new Promise(r => setTimeout(r, 2000));
          const lowPrivCheck = await isPageAccessible();

          if (lowPrivCheck.url === url && !lowPrivCheck.blocked) {
            result.observations.push(`[STAGE 3 - BAC ESCALATION] 🔴 CRITICAL VULNERABILITY: Low-privilege user accessed ${url} — VERTICAL PRIVILEGE ESCALATION CONFIRMED.`);
            result.status = 'Potential Risk';
            result.riskLevel = 'Critical';
            result.evidence.privilegeEscalation = { url, lowPrivAccessible: true };
            result.notes.push(`A low-privilege user successfully accessed a URL that should be restricted to administrators. This is a confirmed OWASP A01 Broken Access Control (Vertical Privilege Escalation).`);
            result.remediation = result.remediation || [];
            result.remediation.push("Implement role-based access control (RBAC) checks server-side on every protected endpoint.");
            result.remediation.push("Never trust client-side role checks — always re-validate authorization from the session token on the server.");
            result.verificationSteps = result.verificationSteps || [];
            result.verificationSteps.push(`Log in as the low-privilege user and navigate to: ${url}`);
            result.verificationSteps.push("If the page loads with sensitive/admin data → Critical BAC confirmed. Immediately restrict access.");
          } else {
            const reason = lowPrivCheck.blocked ? 'access-denied text in DOM' : `redirected to ${lowPrivCheck.url}`;
            result.observations.push(`[STAGE 3 - BAC ESCALATION] ✅ Low-privilege user correctly denied access to ${url} (${reason}).`);
            if (result.status !== 'Potential Risk') result.status = 'Pass';
          }
        } else {
          result.observations.push(`[STAGE 3 - SKIPPED] No low-privilege user provided. Add a "BAC Test User" in the Scanner UI for full vertical privilege escalation testing.`);
        }

      } else if (authMode === 'Unauthenticated') {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.evaluate(() => window.scrollBy(0, 300)).catch(() => { });
        await new Promise(r => setTimeout(r, 1500));
        result.observations.push(`[UNAUTH] Rendered ${url} visually on screen.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }

    } catch (err) {
      result.observations.push(`Error running A01 visually on ${url}: ${err.message}`);
    }

    return result;
  }
}