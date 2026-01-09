import { Page, Locator } from 'playwright';
import { logger } from '../utils/logger';

export abstract class BasePage {
    protected page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    /**
     * Waits for element to be visible and stable before clicking
     */
    protected async smartClick(selector: string | Locator): Promise<void> {
        try {
            const locator = typeof selector === 'string' ? this.page.locator(selector) : selector;

            await locator.waitFor({ state: 'visible', timeout: 10000 });
            // Optional: wait for stability if needed (e.g. animation)
            await locator.click();
            logger.info(`Clicked element: ${selector}`);
        } catch (error) {
            logger.error(`Failed to click element: ${selector}. Error: ${error}`);
            throw error;
        }
    }

    /**
     * Types text with a human-like delay
     */
    protected async smartFill(selector: string | Locator, text: string): Promise<void> {
        try {
            const locator = typeof selector === 'string' ? this.page.locator(selector) : selector;
            await locator.waitFor({ state: 'visible' });
            await locator.fill(text);
            // Playwright's fill triggers events, but sometimes type is better for strict input validation
            // await locator.type(text, { delay: 100 }); 
            logger.info(`Filled element: ${selector} with value: ${text}`);
        } catch (error) {
            logger.error(`Failed to fill element: ${selector}. Error: ${error}`);
            throw error;
        }
    }

    /**
     * Selects option from dropdown
     */
    protected async smartSelect(selector: string | Locator, value: string): Promise<void> {
        try {
            const locator = typeof selector === 'string' ? this.page.locator(selector) : selector;
            await locator.waitFor({ state: 'visible' });
            await locator.selectOption(value);
            logger.info(`Selected option ${value} in: ${selector}`);
        } catch (error) {
            logger.error(`Failed to select option in: ${selector}. Error: ${error}`);
            throw error;
        }
    }
}
