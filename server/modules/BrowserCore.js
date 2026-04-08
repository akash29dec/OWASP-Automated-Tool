import puppeteer from 'puppeteer';

export default class BrowserCore {
  static async launchVAPTBrowser(targetUrl) {
    try {
      console.log('Launching Embedded VAPT Chromium Browser...');
      const launchArgs = [
        '--proxy-server=http://127.0.0.1:8080',
        '--proxy-bypass-list=<-loopback>',
        '--ignore-certificate-errors',
        '--ignore-certificate-errors-spki-list',
        '--disable-web-security',
        '--disable-quic',
        '--no-sandbox',
        '--disable-setuid-sandbox'
      ];

      console.log('Embedded browser launched in proxy mode on 127.0.0.1:8080');

      const browser = await puppeteer.launch({
        headless: false, // Must be false so the user can interact
        defaultViewport: null, // Maximizes to window size
        args: launchArgs
      });

      const pages = await browser.pages();
      const page = pages[0];
      
      if (targetUrl) {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
      }

      // We do not await browser.close() here because we want it to stay open for the user.
      return { success: true };
    } catch (e) {
      console.error('Failed to launch browser: ', e);
      throw e;
    }
  }
}
