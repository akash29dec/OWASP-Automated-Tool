import axios from 'axios';

export default class A02CryptographicFailures {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const isHttps = url.startsWith('https://');
      if (!isHttps) {
        result.observations.push('Target URL is not using HTTPS. All traffic is unencrypted.');
      } else {
        result.observations.push('Target URL uses HTTPS.');
      }

      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      
      const cookies = response.headers['set-cookie'] || [];
      let insecureCookies = 0;

      cookies.forEach(cookie => {
        const isSecure = cookie.toLowerCase().includes('secure');
        const isHttpOnly = cookie.toLowerCase().includes('httponly');
        if (!isSecure || !isHttpOnly) {
          insecureCookies++;
          result.observations.push(`Cookie missing Secure/HttpOnly flag: ${cookie.split('=')[0]}`);
        }
      });

      const hsts = response.headers['strict-transport-security'];
      if (!hsts) {
        result.observations.push('Strict-Transport-Security (HSTS) header is missing.');
      } else {
        result.observations.push('HSTS header is present.');
      }

      result.evidence['headers'] = response.headers;

      if (!isHttps || insecureCookies > 0 || !hsts) {
        result.status = 'Potential Risk';
        result.riskLevel = 'Medium';
        result.notes.push('Verify TLS configuration using specialized tools (e.g., testssl.sh) for cipher strength.');
        result.notes.push('Ensure sensitive session cookies always bear Secure and HttpOnly flags.');
      } else {
        result.status = 'Pass';
        result.riskLevel = 'Informational';
        result.notes.push('Initial checks indicate standard cryptographic transit controls are present.');
      }

    } catch (err) {
      result.status = 'Needs Manual Review';
      result.observations.push(`Error running A02 analysis: ${err.message}`);
    }

    return result;
  }
}
