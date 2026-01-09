import { BasePage } from './BasePage';
import { logger } from '../utils/logger';
import https from 'https';
import * as fs from 'fs';
import * as path from 'path';

export class SignerPage extends BasePage {
    private readonly signerUrl = 'https://localhost:8543/';
    private readonly jnlpUrl = 'https://ebelge.gib.gov.tr/EFaturaWebSocket/EFaturaWebSocket.jnlp';

    async checkLocalhost(): Promise<boolean> {
        logger.info(`Checking if Signer App is running at ${this.signerUrl}...`);

        return new Promise((resolve) => {
            const req = https.get(this.signerUrl, { rejectUnauthorized: false }, (res) => {
                if (res.statusCode === 200) {
                    resolve(true);
                } else {
                    resolve(false);
                }
            });

            req.on('error', () => {
                resolve(false);
            });

            req.setTimeout(2000, () => {
                req.destroy();
                resolve(false);
            });
        });
    }

    async downloadJNLP() {
        logger.info('Downloading JNLP file directly...');
        const fileName = 'EFaturaWebSocket.jnlp';
        const savePath = path.join(process.cwd(), fileName);
        const file = fs.createWriteStream(savePath);

        return new Promise<void>((resolve, reject) => {
            https.get(this.jnlpUrl, (response) => {
                if (response.statusCode !== 200) {
                    logger.warn(`Failed to download JNLP (Status ${response.statusCode}). You may need to download it manually: ${this.jnlpUrl}`);
                    resolve(); // Resolve anyway to continue workflow
                    return;
                }

                response.pipe(file);

                file.on('finish', () => {
                    file.close();
                    logger.info(`JNLP downloaded successfully to: ${savePath}`);
                    logger.warn('PLEASE RUN THE "EFaturaWebSocket.jnlp" FILE MANUALLY NOW.');
                    logger.info('Waiting for localhost:8543 to become available...');
                    resolve();
                });
            }).on('error', (err) => {
                fs.unlink(savePath, () => { });
                logger.warn(`Failed to download JNLP: ${err.message}. Please check your internet or download manually.`);
                resolve(); // Resolve anyway
            });
        });
    }

    async launchPortal() {
        logger.info('Launching GİB Portal via Localhost...');
        try {
            await this.page.goto(this.signerUrl, { waitUntil: 'domcontentloaded' });

            // Check for SSL Warning (Chrome Interstitial)
            const advancedButton = this.page.getByRole('button', { name: 'Gelişmiş', exact: false });
            if (await advancedButton.isVisible({ timeout: 2000 })) {
                logger.warn('SSL Warning detected. Attempting to bypass...');
                await advancedButton.click();

                // Click "Proceed to localhost (unsafe)" - exact text varies by locale, trying generic selector
                // Commonly id="proceed-link"
                const proceedLink = this.page.locator('#proceed-link');
                if (await proceedLink.isVisible()) {
                    await proceedLink.click();
                    logger.info('Bypassed SSL warning.');
                    await this.page.waitForLoadState('domcontentloaded');
                }
            }

            // Allow strict mode by being specific: matches only e-Fatura link
            const linkSelector = 'a[href*="/efatura/wsctgirisSSL.jsp"]';

            // Wait for the specific link
            try {
                await this.page.waitForSelector(linkSelector, { timeout: 5000 });
            } catch {
                logger.warn('Specific e-Fatura link not immediately found. Retrying...');
            }

            const linkCount = await this.page.locator(linkSelector).count();

            if (linkCount === 1) {
                const href = await this.page.locator(linkSelector).getAttribute('href');
                if (href) {
                    logger.info(`Found e-Fatura entry link: ${href}. Navigating...`);
                    await this.page.goto(href); // Navigate directly
                } else {
                    throw new Error('e-Fatura link found but href is empty');
                }
            } else if (linkCount > 1) {
                // Should not happen with the specific selector, but just in case
                logger.warn('Multiple e-Fatura links found? using first.');
                const href = await this.page.locator(linkSelector).first().getAttribute('href');
                if (href) await this.page.goto(href);
            } else {
                throw new Error('Could not find specific e-Fatura entry link on localhost page.');
            }

            logger.info('Navigated to GİB Portal entry point.');
        } catch (e) {
            logger.error(`Error launching portal: ${e}`);
            throw e;
        }
    }
}
