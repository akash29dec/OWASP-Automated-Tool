import A01Module from './owasp/A01_BrokenAccessControl.js';
import A02Module from './owasp/A02_CryptographicFailures.js';
import A03Module from './owasp/A03_Injection.js';
import A04Module from './owasp/A04_InsecureDesign.js';
import A05Module from './owasp/A05_SecurityMisconfig.js';
import A06Module from './owasp/A06_VulnerableComponents.js';
import A07Module from './owasp/A07_AuthFailures.js';
import A08Module from './owasp/A08_IntegrityFailures.js';
import A09Module from './owasp/A09_LoggingMonitoring.js';
import A10Module from './owasp/A10_SSRF.js';

import PassiveInvestigator from './PassiveInvestigator.js';
import SpiderCore from './SpiderCore.js';

export default class ScannerEngine {
  static getCrawlOptions(profile = 'aggressive', overrides = {}) {
    const profiles = {
      safe: { maxDepth: 2, maxPages: 20, maxInteractionPasses: 3, maxClicks: 60, clickDelayMs: 300, pageSettlingDelayMs: 1200 },
      balanced: { maxDepth: 3, maxPages: 40, maxInteractionPasses: 5, maxClicks: 120, clickDelayMs: 280, pageSettlingDelayMs: 1400 },
      aggressive: { maxDepth: 4, maxPages: 80, maxInteractionPasses: 7, maxClicks: 220, clickDelayMs: 260, pageSettlingDelayMs: 1700 },
      extreme: { maxDepth: 5, maxPages: 140, maxInteractionPasses: 10, maxClicks: 350, clickDelayMs: 220, pageSettlingDelayMs: 2000 }
    };

    const selected = profiles[profile] || profiles.aggressive;
    return { ...selected, ...(overrides || {}) };
  }

  static async runScan(category, url, authMode, authMetadata, lowPrivMetadata = null, scanType = 'active', crawlProfile = 'aggressive', crawlOverrides = {}) {
    let resultTemplate = {
      status: 'Needs Manual Review',
      riskLevel: 'Informational',
      evidence: {},
      observations: [],
      notes: [],
      remediation: [],
      verificationSteps: [],
      metadata: { category, rootUrl: url, authMode, scanType, crawlProfile, crawlOverrides, targetsScanned: [] }
    };

    let browser = null;
    try {
      // 1. Spider the target to get endpoints using Auth params
      const crawlOptions = ScannerEngine.getCrawlOptions(crawlProfile, crawlOverrides);
      const spiderResult = await SpiderCore.discoverTargets(url, authMode, authMetadata, crawlOptions);
      const endpoints = spiderResult.endpoints;
      const page = spiderResult.page;
      browser = spiderResult.browser;
      
      resultTemplate.metadata.targetsScanned = endpoints;
      resultTemplate.metadata.crawlOptions = crawlOptions;
      resultTemplate.observations.push(`Spider Map: Discovered ${endpoints.length} endpoints.`);

      let highestRiskLevel = 'Informational';
      let overallStatus = 'Pass';

      const updateRisk = (newRisk, newStatus) => {
        const riskWeights = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1, 'Informational': 0 };
        if (riskWeights[newRisk] > riskWeights[highestRiskLevel]) {
          highestRiskLevel = newRisk;
          overallStatus = newStatus !== 'Pass' ? newStatus : overallStatus;
        }
      };

      const runModule = async (modParamsCategory, target) => {
        switch (modParamsCategory) {
          case 'A01': return await A01Module.execute(target, authMode, authMetadata, lowPrivMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A02': return await A02Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A03': return await A03Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A04': return await A04Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A05': return await A05Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A06': return await A06Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A07': return await A07Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A08': return await A08Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A09': return await A09Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          case 'A10': return await A10Module.execute(target, authMode, authMetadata, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }, page);
          default: return { status: 'Error', riskLevel: 'Informational', observations: ['Unknown category.'] };
        }
      };

      // 2. Iterate through endpoints
      for (const target of endpoints) {
        
        // Append Attack Surface Metadata to evidence
        if (spiderResult.attackSurface[target]) {
           if (!resultTemplate.evidence[target]) resultTemplate.evidence[target] = {};
           resultTemplate.evidence[target].Attack_Surface = spiderResult.attackSurface[target];
        }

        let endpointResultsList = [];

        if (scanType === 'passive') {
          endpointResultsList.push(await PassiveInvestigator.execute(target, { observations: [], notes: [], evidence: {}, remediation: [], verificationSteps: [] }));
        } else if (category === 'FULL') {
          // Run all A01-A10 sequentially, tagging each result with its module ID
          const allModules = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10'];
          for (const mod of allModules) {
            try {
              const modResult = await runModule(mod, target);
              if (modResult) {
                // Prefix EVERY observation with [A0x] so the PDF knows which module it came from
                modResult.observations = (modResult.observations || []).map(obs => `[${mod}] ${obs}`);
                endpointResultsList.push(modResult);
              }
            } catch (modErr) {
              console.error(`Module ${mod} failed on ${target}:`, modErr);
              resultTemplate.observations.push(`[${mod}] Module failed on ${target}: ${modErr.message}`);
            }
          }
        } else {
          // Single-module scan — no prefix needed
          try {
            endpointResultsList.push(await runModule(category, target));
          } catch (modErr) {
            console.error(`Module ${category} failed on ${target}:`, modErr);
            resultTemplate.observations.push(`Module ${category} failed on ${target}: ${modErr.message}`);
          }
        }

        // Aggregate results
        for (const endpointResult of endpointResultsList) {
          if (!endpointResult) continue;
          resultTemplate.observations.push(...endpointResult.observations || []);
          
          (endpointResult.notes || []).forEach(n => {
             if (!resultTemplate.notes.includes(n)) resultTemplate.notes.push(n);
          });
          
          (endpointResult.remediation || []).forEach(r => {
             if (!resultTemplate.remediation.includes(r)) resultTemplate.remediation.push(r);
          });

          (endpointResult.verificationSteps || []).forEach(s => {
             if (!resultTemplate.verificationSteps.includes(s)) resultTemplate.verificationSteps.push(s);
          });

          if (endpointResult.evidence && Object.keys(endpointResult.evidence).length > 0) {
            if (!resultTemplate.evidence[target]) resultTemplate.evidence[target] = {};
            Object.assign(resultTemplate.evidence[target], endpointResult.evidence);
          }

          updateRisk(endpointResult.riskLevel || 'Informational', endpointResult.status || 'Pass');
        }
      }

      resultTemplate.riskLevel = highestRiskLevel;
      resultTemplate.status = highestRiskLevel === 'Informational' ? 'Pass' : 'Potential Risk';
      
      if (browser) {
        console.log('Automated RPA sequence complete. Terminating browser instance.');
        await browser.close();
      }

      return resultTemplate;

    } catch (e) {
      console.error(e);
      if (browser) await browser.close();
      return { 
        ...resultTemplate, 
        status: 'Error', 
        riskLevel: 'Medium',
        observations: ['Module execution failed.', e.message] 
      };
    }
  }
}
