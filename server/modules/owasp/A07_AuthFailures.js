import axios from 'axios';

export default class A07AuthFailures {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      const body = typeof response.data === 'string' ? response.data : '';
      
      // Look for password fields missing autocomplete="off"
      const passwordInputRegex = /<input[^>]+type=["']password["'][^>]*>/i;
      const passMatch = passwordInputRegex.exec(body);
      
      if (passMatch) {
        if (!passMatch[0].toLowerCase().includes('autocomplete="off"')) {
          result.observations.push(`Password input on ${url} lacks autocomplete="off".`);
        }
      }
      
      const cookies = response.headers['set-cookie'] || [];
      let missingExpires = false;
      cookies.forEach(cookie => {
        if (!cookie.toLowerCase().includes('expires=') && !cookie.toLowerCase().includes('max-age=')) {
          missingExpires = true;
        }
      });

      if (passMatch || missingExpires) {
        result.observations.push(`Authentication heuristics flagged potential session or field misconfiguration at ${url}.`);
        result.status = 'Potential Risk';
        result.riskLevel = 'Low';
        result.notes.push('Ensure session cookies explicitly timeout. Ensure password fields prevent browser caching via autocomplete="off".');
      } else {
        result.observations.push(`No immediate auth failure heuristics detected statically on ${url}.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }
    } catch(err) {
      result.observations.push(`Error on A07 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
