import axios from 'axios';

export default class A06VulnerableComponents {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      const headers = response.headers;
      
      const versionHeaders = ['server', 'x-powered-by', 'x-aspnet-version'];
      let disclosures = [];
      
      versionHeaders.forEach(vh => {
        if (headers[vh]) {
          disclosures.push(`${vh}: ${headers[vh]}`);
        }
      });
      
      if (disclosures.length > 0) {
        result.observations.push(`Version disclosure detected on ${url} -> ${disclosures.join(', ')}`);
        result.status = 'Potential Risk';
        result.riskLevel = 'Medium';
        result.notes.push('Exposed server headers allow attackers to quickly identify outdated vulnerable components. Strip X-Powered-By and Server headers.');
      } else {
        result.observations.push(`No blatant version disclosure headers found on ${url}.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }
    } catch(err) {
      result.observations.push(`Error on A06 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
