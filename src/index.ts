import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { createActor } from 'xstate';
import { transformationMachine } from './machines/transformationMachine';
import { EdmPage } from './pages/EdmPage';
import { GibPage } from './pages/GibPage';
import { SignerService } from './services/SignerService';
import { config } from './config';
import { logger } from './utils/logger';
import { startServer } from './server/server';
import { LocalSignerService } from './services/LocalSignerService';

// Data Model
export interface CustomerData {
    vkn: string;
    unvan: string;
    adres?: string;
    isTelefonu?: string;
    il?: string;
    sorumluAd?: string;
    sorumluSoyad?: string;
    sorumluEmail?: string;
    sorumluTCKN?: string;
}

// Function to run the automation flow with specific data
async function runAutomation(customerData: CustomerData) {
    logger.info('Starting Automation System with Data:', customerData);

    // 1. Browser Setup
    const browser: Browser = await chromium.launch({
        headless: false,
        slowMo: 100,
        args: ['--start-maximized']
    });

    // Create context and page
    const context: BrowserContext = await browser.newContext({
        viewport: null,
        ignoreHTTPSErrors: true // Ignore SSL errors for localhost
    });
    const page: Page = await context.newPage();

    // 2. Initialize Page Objects & Services
    const edmPage = new EdmPage(page);
    const gibPage = new GibPage(page);
    const signerService = new SignerService();
    const localSigner = new LocalSignerService();

    // 3. Initialize State Machine Actor
    const actor = createActor(transformationMachine);

    // 4. Subscribe to State Changes
    actor.subscribe(async (snapshot) => {
        const stateValue = JSON.stringify(snapshot.value);
        logger.info(`CURRENT STATE: ${stateValue}`);

        try {
            if ((snapshot as any).matches('SystemCheck')) {
                const isReady = await signerService.checkServiceAvailability();
                if (isReady) {
                    actor.send({ type: 'SERVICE_READY' });
                } else {
                    logger.error('Signer service not found!');
                    actor.send({ type: 'SERVICE_ERROR' });
                }
            }

            else if ((snapshot as any).matches({ EdmWorkflow: 'EdmLogin' })) {
                if (config.edm.mockMode) {
                    logger.warn('MOCK MODE: Skipping EDM Login.');
                    actor.send({ type: 'EDM_LOGGED_IN' });
                } else {
                    try {
                        await edmPage.login(config.edm.user, config.edm.pass);
                        actor.send({ type: 'EDM_LOGGED_IN' });
                    } catch (e: any) {
                        actor.send({ type: 'ERROR', message: e.message });
                    }
                }
            }

            else if ((snapshot as any).matches({ EdmWorkflow: 'CreateCustomer' })) {
                if (config.edm.mockMode) {
                    logger.warn('MOCK MODE: Skipping EDM Customer Creation.');
                    actor.send({ type: 'CUSTOMER_CREATED' });
                } else {
                    // Use dynamic data
                    await edmPage.createCustomer({ name: customerData.unvan, vkn: customerData.vkn });
                    actor.send({ type: 'CUSTOMER_CREATED' });
                }
            }

            else if ((snapshot as any).matches({ EdmWorkflow: 'CreateOrder' })) {
                if (config.edm.mockMode) {
                    logger.warn('MOCK MODE: Skipping EDM Order Creation.');
                    actor.send({ type: 'ORDER_CREATED' });
                } else {
                    await edmPage.createOrder({});
                    actor.send({ type: 'ORDER_CREATED' });
                }
            }

            // --- Signer App Workflow (JNLP) ---
            else if ((snapshot as any).matches({ SignerAppWorkflow: 'CheckLocalhost' })) {
                const signerPage = new (require('./pages/SignerPage').SignerPage)(page);
                const isReady = await signerPage.checkLocalhost();
                if (isReady) {
                    actor.send({ type: 'LOCALHOST_READY' });
                } else {
                    actor.send({ type: 'LOCALHOST_DOWN' });
                }
            }

            else if ((snapshot as any).matches({ SignerAppWorkflow: 'DownloadJNLP' })) {
                const signerPage = new (require('./pages/SignerPage').SignerPage)(page);
                await signerPage.downloadJNLP();
                actor.send({ type: 'JNLP_DOWNLOADED' });
            }

            else if ((snapshot as any).matches({ SignerAppWorkflow: 'WaitForLocalhost' })) {
                const signerPage = new (require('./pages/SignerPage').SignerPage)(page);
                logger.info('Waiting for user to start JNLP and localhost to become available (Polling)...');

                const pollInterval = setInterval(async () => {
                    const isReady = await signerPage.checkLocalhost();
                    if (isReady) {
                        clearInterval(pollInterval);
                        actor.send({ type: 'LOCALHOST_READY' });
                    }
                }, 3000);
            }

            else if ((snapshot as any).matches({ SignerAppWorkflow: 'LaunchPortal' })) {
                const signerPage = new (require('./pages/SignerPage').SignerPage)(page);
                await signerPage.launchPortal();
                actor.send({ type: 'PORTAL_LAUNCHED' });
            }

            // --- Updated GİB Workflow ---
            else if ((snapshot as any).matches({ GibWorkflow: 'NavigateToPortal' })) {
                try {
                    await gibPage.navigateToPortal();
                    actor.send({ type: 'NAVIGATED' });
                } catch (e: any) {
                    actor.send({ type: 'ERROR', message: e.message });
                }
            }

            else if ((snapshot as any).matches({ GibWorkflow: 'EnterVKN' })) {
                try {
                    await gibPage.enterVKN(customerData.vkn);
                    actor.send({ type: 'VKN_ENTERED' });
                } catch (e: any) {
                    actor.send({ type: 'ERROR', message: e.message });
                }
            }

            else if ((snapshot as any).matches({ GibWorkflow: 'FillForm' })) {
                // User Request: Wait a bit for form stability/check, then launch signer
                const waitTime = 5000;
                logger.info(`Form state reached. Waiting ${waitTime / 1000}s before action...`);
                await page.waitForTimeout(waitTime);

                logger.info('Launching Local Signer Wizard (Early Launch)...');
                localSigner.autoLogin(customerData.vkn).catch(err => {
                    logger.warn('Local Signer Auto-Login Error: ' + err.message);
                });

                await gibPage.fillApplicationForm(customerData);
                actor.send({ type: 'FORM_FILLED' });
            }

            else if ((snapshot as any).matches({ GibWorkflow: 'WaitSignature' })) {
                // We launched it in FillForm, but we'll ensure it's triggered here too if needed
                // or just wait for the certificate.
                await gibPage.waitForCertificateDetection();
                actor.send({ type: 'CART_DETECTED' });
            }

            else if ((snapshot as any).matches({ GibWorkflow: 'Signing' })) {
                await gibPage.signInvoice('123456');
                actor.send({ type: 'SIGNED' });
            }

            else if ((snapshot as any).matches('Failure')) {
                logger.error('Workflow failed. Check logs.');
            }

            else if ((snapshot as any).matches('Success')) {
                logger.info('WORKFLOW COMPLETED SUCCESSFULLY!');
                logger.info('Closing browser in 60 seconds to allow observation...');
                await page.waitForTimeout(60000);

                await browser.close();
                // do not process.exit() here if we want to allow multiple runs from the server
            }

        } catch (error: any) {
            logger.error(`Critical error in state handler: ${error.message}`);
            actor.send({ type: 'ERROR', message: error.message });
        }
    });

    // Start the Machine for this run
    actor.start();
    actor.send({ type: 'START' });
}

// Main Entry Point
// Start the Web Server and wait for requests
startServer((data) => {
    runAutomation(data).catch(err => {
        logger.error(`Workflow encountered an error: ${err}`);
    });
});
