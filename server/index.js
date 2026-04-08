import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import process from 'node:process';
import { createServer } from 'http';
import { Server } from 'socket.io';
import ScannerEngine from './modules/ScannerEngine.js';
import ReportingEngine from './modules/ReportingEngine.js';
import RepeaterCore from './modules/RepeaterCore.js';
import ProxyCore from './modules/ProxyCore.js';
import BrowserCore from './modules/BrowserCore.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

const PORT = 3001;

// Global latest scan result to allow PDF export
let latestScanResult = null;

// Proxy & Socket Initialization
ProxyCore.init(io);

// Health check — used by the frontend to verify backend is alive before scan
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.post('/api/scan', async (req, res) => {
  try {

    const { category, targetUrl, authMode, authMetadata, lowPrivMetadata, scanType, crawlProfile, crawlOverrides } = req.body;
    if (!targetUrl) return res.status(400).json({ error: 'targetUrl is required' });

    console.log(`Starting [${scanType}] scan - Category [${category}] against ${targetUrl}`);
    const results = await ScannerEngine.runScan(
      category,
      targetUrl,
      authMode,
      authMetadata,
      lowPrivMetadata || null,
      scanType,
      crawlProfile || 'aggressive',
      crawlOverrides || {}
    );
    latestScanResult = results;
    res.json(results);
  } catch (err) {
    console.error('Scan Error:', err);
    res.status(500).json({ status: 'Error', riskLevel: 'Critical', evidence: { message: err.message }, observations: ['Scanner backend error.'] });
  }
});

app.post('/api/repeater', async (req, res) => {
  try {
    const { method, url, headers, body } = req.body;
    if (!url) return res.status(400).json({ error: 'targetUrl is required' });

    console.log(`Repeater: ${method} ${url}`);
    const results = await RepeaterCore.forwardRequest(method, url, headers, body);
    res.json(results);
  } catch (err) {
    console.error('Repeater Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST: generate PDF from results passed directly in the body (primary, stateless)
app.post('/api/report', async (req, res) => {
  const scanData = req.body;
  if (!scanData || !scanData.status) {
    return res.status(400).send('No scan data provided in request body.');
  }
  try {
    const pdfBuffer = await ReportingEngine.generatePDFReport(scanData);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=vapt-report.pdf');
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Report generation error:', err);
    res.status(500).send(`Failed to generate report: ${err.message}`);
  }
});

// GET: legacy fallback (uses last scan stored in memory)
app.get('/api/report', async (req, res) => {
  if (!latestScanResult) return res.status(404).send('No scan results available. Run a scan first.');
  try {
    const pdfBuffer = await ReportingEngine.generatePDFReport(latestScanResult);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=vapt-report.pdf');
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).send(`Failed to generate report: ${err.message}`);
  }
});



app.post('/api/proxy/toggle', (req, res) => {
  const { enabled } = req.body;
  ProxyCore.setIntercept(enabled);
  res.json({ success: true, isIntercepting: ProxyCore.isIntercepting });
});

app.post('/api/proxy/action', (req, res) => {
  const { action, id, modifiedHeaders, modifiedBody } = req.body;
  // action = 'forward' or 'drop'
  ProxyCore.handleInterceptAction(id, action, modifiedHeaders, modifiedBody);
  res.json({ success: true });
});

app.get('/api/proxy/cert', (req, res) => {
  const certPath = path.resolve(process.cwd(), '.http-mitm-proxy/certs/ca.pem');
  if (fs.existsSync(certPath)) {
    res.setHeader('Content-Type', 'application/x-x509-ca-cert');
    res.setHeader('Content-Disposition', 'attachment; filename=owasp-proxy-ca.pem');
    res.send(fs.readFileSync(certPath));
  } else {
    res.status(404).send('Cert not generated yet. Please make at least one HTTPS request through the proxy port 8080 to trigger generation, then try again.');
  }
});

app.post('/api/proxy/browser', async (req, res) => {
  try {
    const { targetUrl } = req.body;
    await BrowserCore.launchVAPTBrowser(targetUrl);
    res.json({ success: true, message: 'Browser Launched' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to launch embedded browser. Ensure Puppeteer is installed correctly.' });
  }
});

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use. Kill the process holding it and restart.\n   Run: npx kill-port ${PORT}\n`);
    process.exit(1);
  } else {
    throw err;
  }
});

httpServer.listen(PORT, () => {
  console.log(`✅ VAPT Backend API running on http://localhost:${PORT}`);
});
