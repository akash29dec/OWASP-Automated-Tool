import axios from 'axios';

export default class A10SSRF {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const parsed = new URL(url);
      const params = Array.from(parsed.searchParams.keys());
      
      const suspiciousParams = ['url', 'dest', 'path', 'continue', 'window', 'next', 'data', 'reference', 'site', 'html'];
      
      let found = [];
      params.forEach(p => {
        if (suspiciousParams.includes(p.toLowerCase())) {
          found.push(p);
        }
      });
      
      if (found.length > 0) {
        result.observations.push(`SSRF Heuristic: Found potentially dangerous parameters (${found.join(', ')}) on ${url}.`);
        result.status = 'Potential Risk';
        result.riskLevel = 'Medium';
        result.notes.push('These parameters often accept arbitrary URLs. Manually verify if they can be manipulated to cause Server-Side Request Forgery or Open Redirects.');
      } else {
        result.observations.push(`No obvious SSRF parameter indicators detected on ${url}.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }
    } catch(err) {
      result.observations.push(`Error on A10 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
