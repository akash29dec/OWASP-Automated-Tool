import axios from 'axios';

export default class A04InsecureDesign {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      const headers = response.headers;
      
      const rateLimitHeaders = ['x-ratelimit-limit', 'ratelimit-limit', 'x-ratelimit-remaining'];
      const hasRateLimiting = rateLimitHeaders.some(h => headers[h] !== undefined);
      
      if (!hasRateLimiting) {
        result.observations.push(`Insecure Design Heuristic: No observable rate-limiting headers on response from ${url}.`);
        result.status = 'Potential Risk';
        result.riskLevel = 'Medium';
        result.notes.push('Missing rate-limit headers. Ensure business logic paths (like login, reset password) enforce robust limiting to prevent brute-force attacks.');
      } else {
        result.observations.push(`Rate-limit headers detected on ${url}.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }
    } catch(err) {
      result.observations.push(`Error on A04 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
