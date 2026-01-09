import WebSocket from 'ws';
import { config } from '../config';
import { logger } from '../utils/logger';

export class SignerService {
    private wsUrl: string;

    constructor() {
        this.wsUrl = config.signer.wsUrl;
    }

    /**
     * Checks if the local signer WebSocket service is reachable.
     * This is a "System Check" step before ensuring the browser can also connect.
     */
    public async checkServiceAvailability(): Promise<boolean> {
        if (config.signer.mockMode) {
            logger.warn('MOCK MODE ENABLED: Skipping real signer service check.');
            return true;
        }

        logger.info(`Checking Signer Service at ${this.wsUrl}...`);

        return new Promise((resolve) => {
            try {
                const ws = new WebSocket(this.wsUrl);

                ws.on('open', () => {
                    logger.info('Signer Service is reachable.');
                    ws.close();
                    resolve(true);
                });

                ws.on('error', (err) => {
                    logger.error(`Signer Service unreachable: ${err.message}`);
                    resolve(false);
                });

            } catch (error) {
                logger.error(`Exception checking signer service: ${error}`);
                resolve(false);
            }
        });
    }
}
