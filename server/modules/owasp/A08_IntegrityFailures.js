import axios from 'axios';

export default class A08IntegrityFailures {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      const body = typeof response.data === 'string' ? response.data : '';
      
      const scriptRegex = /<script\s+[^>]*src=["'](?:http|\/\/)[^>]+>/gi;
      let externalScripts = 0;
      let missingSRI = 0;
      
      let match;
      while ((match = scriptRegex.exec(body)) !== null) {
        externalScripts++;
        if (!match[0].toLowerCase().includes('integrity=')) {
          missingSRI++;
        }
      }
      
      if (missingSRI > 0) {
        result.observations.push(`Found ${missingSRI} external scripts missing Subresource Integrity (SRI) attributes on ${url}.`);
        result.status = 'Potential Risk';
        result.riskLevel = 'High';
        result.notes.push('Software Integrity Failure: External CDN scripts without SRI hashes allow attackers to swap files and execute XSS. Implement integrity hashes.');
      } else {
        result.observations.push(`Total external scripts: ${externalScripts}. All appear to use integrity hashes or no external scripts found on ${url}.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }
    } catch(err) {
      result.observations.push(`Error on A08 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
