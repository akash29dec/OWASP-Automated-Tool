import axios from 'axios';

export default class PassiveInvestigator {
  static async execute(url, resultTemplate) {
    let result = { ...resultTemplate, observations: [], notes: [], evidence: {} };
    
    try {
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      
      const bodyStr = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
      const headers = response.headers;

      // 1. Header Analysis - Missing Headers
      const missingHeaders = [];
      if (!headers['x-frame-options']) missingHeaders.push('X-Frame-Options');
      if (!headers['x-content-type-options']) missingHeaders.push('X-Content-Type-Options');
      if (!headers['content-security-policy']) missingHeaders.push('Content-Security-Policy');
      
      if (missingHeaders.length > 0) {
        result.observations.push(`Missing Security Headers: ${missingHeaders.join(', ')}`);
      } else {
        result.observations.push('Basic security headers appear to be present.');
      }

      // 2. Header Analysis - Information Disclosure
      let infoDisclosureRisk = false;
      if (headers['x-powered-by']) {
         result.observations.push(`Server Tech Disclosure: Found X-Powered-By (${headers['x-powered-by']})`);
         infoDisclosureRisk = true;
      }
      if (headers['server']) {
         result.observations.push(`Server Tech Disclosure: Found Server header (${headers['server']})`);
         infoDisclosureRisk = true;
      }

      // 3. Info Disclosure in HTML (Comments, Emails, API Keys)
      const htmlComments = bodyStr.match(/<!--[\s\S]*?-->/g);
      if (htmlComments && htmlComments.length > 0) {
        result.observations.push(`Found ${htmlComments.length} HTML comments. Human review recommended for sensitive data.`);
      }

      const emailRegex = /[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,4}/g;
      const emails = bodyStr.match(emailRegex);
      if (emails && emails.length > 0) {
        // Unique emails
        const uniqueEmails = [...new Set(emails)];
        result.observations.push(`Information Disclosure: Found ${uniqueEmails.length} email addresses in response body.`);
        result.evidence['emails'] = uniqueEmails;
        infoDisclosureRisk = true;
      }

      // Secret Regex Checks (e.g. JWTs, AWS keys, Stripe keys)
      const secretsRegexes = [
          { name: "AWS Access Key", regex: /(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}/g },
          { name: "Stripe Standard Key", regex: /sk_live_[0-9a-zA-Z]{24}/g },
          { name: "Google Cloud API Key", regex: /AIza[0-9A-Za-z\\-_]{35}/g },
          { name: "RSA Private Key", regex: /-----BEGIN RSA PRIVATE KEY-----[\s\S]*?-----END RSA PRIVATE KEY-----/g }
      ];

      result.evidence['secrets'] = [];
      secretsRegexes.forEach(({ name, regex }) => {
          const matches = bodyStr.match(regex);
          if (matches && matches.length > 0) {
              const uniqueMatches = [...new Set(matches)];
              result.observations.push(`CRITICAL SECRETS LEAK: Found ${uniqueMatches.length} possible ${name}(s).`);
              result.evidence['secrets'].push({ name, matches: uniqueMatches });
              infoDisclosureRisk = true;
          }
      });

      result.status = (missingHeaders.length > 0 || infoDisclosureRisk) ? 'Potential Risk' : 'Pass';
      result.riskLevel = result.evidence['secrets'].length > 0 ? 'High' : (infoDisclosureRisk || missingHeaders.length > 0) ? 'Low' : 'Informational';
      
      result.notes.push('Passive recon complete. No active exploitation payloads were fired.');
      result.notes.push('Check the `evidence` field or use the Repeater to manually verify findings.');

    } catch (e) {
      result.status = 'Error';
      result.riskLevel = 'Informational';
      result.observations.push(`Failed to perform passive reconnaissance: ${e.message}`);
    }

    return result;
  }
}
