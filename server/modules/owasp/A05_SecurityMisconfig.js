import axios from 'axios';

export default class A05SecurityMisconfig {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      const body = typeof response.data === 'string' ? response.data.toLowerCase() : '';
      
      let indicators = 0;
      if (body.includes('index of /')) {
        result.observations.push(`Directory listing appears enabled on ${url}.`);
        indicators++;
      }
      if (body.includes('whitelabel error page') || body.includes('werkzeug debugger')) {
        result.observations.push(`Default detailed error page framework detected on ${url}.`);
        indicators++;
      }
      
      if (indicators > 0) {
        result.status = 'Potential Risk';
        result.riskLevel = 'High';
        result.notes.push('Disable directory listing. Suppress default framework error pages which may leak configuration details.');
      } else {
        result.status = 'Pass';
        result.riskLevel = 'Informational';
        result.observations.push(`No obvious security misconfigurations (directory listing, default errors) found for ${url}.`);
      }
    } catch(err) {
      result.observations.push(`Error on A05 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
