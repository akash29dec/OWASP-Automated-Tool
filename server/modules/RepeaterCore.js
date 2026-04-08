import axios from 'axios';

export default class RepeaterCore {
  static async forwardRequest(method, url, headers, body) {
    try {
      const config = {
        method,
        url,
        headers,
        data: ['GET', 'HEAD'].includes(method.toUpperCase()) ? undefined : body,
        validateStatus: () => true, // resolve all status codes
        timeout: 10000,
        responseType: 'text', // Get raw text to show the user
      };

      const response = await axios(config);

      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        data: response.data
      };
    } catch (err) {
      throw new Error(`Request failed: ${err.message}`);
    }
  }
}
