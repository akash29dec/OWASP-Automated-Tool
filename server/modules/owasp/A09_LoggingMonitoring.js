import axios from 'axios';

export default class A09LoggingMonitoring {
  static async execute(url, authMode, authMetadata, baseResult) {
    let result = { ...baseResult, observations: [], notes: [], evidence: {} };
    
    try {
      // 1. Passive Check: Telemetry headers
      const response = await axios.get(url, { validateStatus: () => true, timeout: 5000 });
      const headers = response.headers;
      
      const hasTrace = headers['x-b3-traceid'] || headers['x-request-id'] || headers['cf-ray'];
      
      if (!hasTrace) {
        result.observations.push(`No tracing or correlation ID headers detected in response from ${url}.`);
        result.status = 'Needs Manual Review';
        result.riskLevel = 'Informational';
        result.notes.push('While not strictly a vulnerability, lack of observable request tracing might indicate insufficient backend monitoring. Verify logs explicitly.');
      } else {
        result.observations.push(`Correlation ID or trace header present. Basic response monitoring structures exist for ${url}.`);
        result.status = 'Pass';
        result.riskLevel = 'Informational';
      }

      // 2. Active Check: Inject malformed payload to check for stack trace / verbose error leaks
      try {
        const malformedUrl = url.includes('?') ? `${url}&vapt_test=%%00` : `${url}?vapt_test=%%00`;
        const errorResponse = await axios.post(malformedUrl, { bad_json: "{" }, {
          headers: { 'Content-Type': 'application/json', 'Bad-Header': 'Invalid\nFormat' },
          validateStatus: () => true,
          timeout: 4000
        });

        const errBodyStr = typeof errorResponse.data === 'string' ? errorResponse.data : JSON.stringify(errorResponse.data);
        
        // Look for common stack trace indicators
        const stackTraceRegex = /at \/.*\.js:\d+:\d+|at .* \(/g;
        const sqlErrorRegex = /SQL syntax|mysql_|PostgreSQL query failed|ORA-\d{5}/i;
        
        if (stackTraceRegex.test(errBodyStr) || sqlErrorRegex.test(errBodyStr)) {
           result.observations.push(`CRITICAL: Server returned a verbose error/stack trace when sent a malformed payload.`);
           result.status = 'Potential Risk';
           result.riskLevel = 'High';
           result.evidence['malformedRequestParams'] = { malformedUrl, responseSnippet: errBodyStr.substring(0, 300) };
           result.notes.push('Verbose stack traces leak deep internal implementation details and usually indicate that exceptions are not being caught and logged securely. Instead, they are being dumped to the client.');
        }
      } catch (activeErr) {
        result.observations.push(`Active logging check skipped: ${activeErr.message}`);
      }

    } catch(err) {
      result.observations.push(`Error on A09 for ${url}: ${err.message}`);
    }
    
    return result;
  }
}
