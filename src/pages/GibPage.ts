import { BasePage } from './BasePage';
import { logger } from '../utils/logger';
import { Locator } from 'playwright';

export class GibPage extends BasePage {
    private readonly vknInput = 'input[vkntckn]';
    private readonly certificateDropdown = '#sertifikaListesi';
    private readonly passwordPin = '#parola';
    private readonly signButton = '#imzalaBtn';

    async navigateToPortal() {
        const currentUrl = this.page.url();
        // Only skip if we are strictly on the Application Page
        if (currentUrl.includes('ebelgebasvuru.gib.gov.tr/e-fatura')) {
            logger.info(`Already on the GİB Application Page (${currentUrl}).`);
            return;
        }

        // If we are on wsctgirisSSL or elsewhere, we MUST navigate to the Application Form
        logger.info('Navigating to GİB Application Portal (ebelgebasvuru)...');
        await this.page.goto('https://ebelgebasvuru.gib.gov.tr/e-fatura');
    }

    async enterVKN(vkn: string) {
        logger.info(`Entering VKN: ${vkn}`);
        await this.page.waitForSelector(this.vknInput);
        await this.smartFill(this.vknInput, vkn);
        await this.page.keyboard.press('Enter');
        logger.info('VKN Submitted.');
        await this.page.waitForLoadState('networkidle');
    }

    private toEnglishLower(text: string): string {
        const charMap: { [key: string]: string } = {
            'ç': 'c', 'Ç': 'c',
            'ğ': 'g', 'Ğ': 'g',
            'ı': 'i', 'I': 'i', 'İ': 'i',
            'ö': 'o', 'Ö': 'o',
            'ş': 's', 'Ş': 's',
            'ü': 'u', 'Ü': 'u'
        };
        return text.replace(/[çÇğĞıIİöÖşŞüÜ]/g, (match) => charMap[match] || match).toLowerCase();
    }

    // Faster typing for general inputs
    private async safeType(locator: Locator, text: string, description: string) {
        if (await locator.count() > 0) {
            try {
                // Heuristic: Sometimes multiple elements exist but only one is visible
                const element = locator.filter({ visible: true }).first().or(locator.first());

                await element.scrollIntoViewIfNeeded({ timeout: 10000 });

                // Let's check visibility. If not visible after scroll, log it but try to force click
                const isVisible = await element.isVisible();
                if (!isVisible) {
                    logger.warn(`${description} is not visible after scroll. Attempting force interaction...`);
                }

                await element.click({ force: true, timeout: 5000 });
                await element.fill(''); // Clear first
                await element.pressSequentially(text, { delay: 30 });
                await this.page.waitForTimeout(100);
                await element.press('Tab');
                logger.info(`Filled ${description}.`);
            } catch (e) {
                logger.warn(`Failed to fill ${description}: ${e}`);
            }
        } else {
            logger.warn(`${description} input not found.`);
        }
    }

    // Special handling for Phone inputs
    private async fillPhone(locator: Locator, text: string, description: string) {
        if (await locator.count() > 0) {
            try {
                const element = locator.first();
                await element.scrollIntoViewIfNeeded({ timeout: 10000 });
                await element.waitFor({ state: 'visible', timeout: 10000 });

                await element.click();
                // Ensure text starts with 0 as requested by user
                const adjustedText = text.startsWith('0') ? text : '0' + text;

                await element.pressSequentially(adjustedText, { delay: 50 });

                // use JS blur to safely unfocus without clicking any coordinates
                await this.page.waitForTimeout(100);
                await element.evaluate((e) => (e as HTMLElement).blur());

                logger.info(`Filled ${description} with ${adjustedText}.`);
            } catch (e) {
                logger.warn(`Failed to fill ${description}: ${e}`);
            }
        } else {
            logger.warn(`${description} input not found.`);
        }
    }

    async fillApplicationForm(customerData: any) {
        logger.info('Filling GİB Application Form...');

        try {
            // Email
            const emailInput = this.page.locator('input[type="email"], input[formcontrolname*="eposta"], input[placeholder*="Posta"]');
            const safeEmail = this.toEnglishLower('test@example.com');
            await this.safeType(emailInput, safeEmail, 'Email');

            // Phone: Sorumlu Cep Tel
            const phoneInput = this.page.getByRole('textbox', { name: 'Sorumlu Cep Tel' });
            await this.fillPhone(phoneInput, '05555555555', 'Phone (Sorumlu Cep Tel)');

            // --- New Fields ---

            // 1. İş Telefonu
            const workPhoneInput = this.page.getByRole('textbox', { name: 'İş Telefonu' });
            if (customerData.isTelefonu) {
                await this.fillPhone(workPhoneInput, customerData.isTelefonu, 'Work Phone');
            }

            // 2. Kanuni Merkez (İl)
            let cityInput = this.page.getByRole('textbox', { name: 'Kanuni Merkez', exact: false });
            if (await cityInput.count() === 0) {
                cityInput = this.page.locator('mat-form-field').filter({ hasText: 'Kanuni Merkez' }).locator('input');
            }

            if (customerData.il) {
                await this.safeType(cityInput, customerData.il.toLocaleUpperCase('tr-TR'), 'City');
            } else {
                logger.warn('City data missing or input not found.');
            }

            // 3. Adres
            const addressInput = this.page.getByRole('textbox', { name: 'Adres', exact: false });
            const addressArea = this.page.locator('textarea');

            if (await addressArea.count() > 0 && customerData.adres) {
                await this.safeType(addressArea, customerData.adres.toLocaleUpperCase('tr-TR'), 'Address (Textarea)');
            } else if (await addressInput.count() > 0 && customerData.adres) {
                await this.safeType(addressInput.last(), customerData.adres.toLocaleUpperCase('tr-TR'), 'Address (Input)');
            }

            // 4. Sorumlu Ad
            const responsibleName = this.page.getByRole('textbox', { name: 'Sorumlu Ad', exact: true });
            if (customerData.sorumluAd) {
                await this.safeType(responsibleName, customerData.sorumluAd.toLocaleUpperCase('tr-TR'), 'Responsible Name');
            }

            // 5. Sorumlu Soyad
            const responsibleSurname = this.page.getByRole('textbox', { name: 'Sorumlu Soyad' });
            if (customerData.sorumluSoyad) {
                await this.safeType(responsibleSurname, customerData.sorumluSoyad.toLocaleUpperCase('tr-TR'), 'Responsible Surname');
            }

            // 6. Sorumlu E-Posta
            const responsibleEmail = this.page.getByRole('textbox', { name: 'Sorumlu E-Posta' });
            if (customerData.sorumluEmail) {
                const safeRespEmail = this.toEnglishLower(customerData.sorumluEmail);
                await this.safeType(responsibleEmail, safeRespEmail, 'Responsible Email');
            }

            // 7. Sorumlu TCKN (New)
            const responsibleTCKN = this.page.getByRole('textbox', { name: 'Sorumlu TCKN', exact: false }); // Generic match
            if (customerData.sorumluTCKN) {
                if (await responsibleTCKN.count() > 0) {
                    await this.safeType(responsibleTCKN, customerData.sorumluTCKN, 'Responsible TCKN');
                } else {
                    const maskTCKN = this.page.locator('input[mask="00000000000"]');
                    if (await maskTCKN.count() > 0) {
                        await this.safeType(maskTCKN.first(), customerData.sorumluTCKN, 'Responsible TCKN (Mask)');
                    } else {
                        logger.warn('Responsible TCKN input not found.');
                    }
                }
            }

            logger.info('Application form interaction finished.');
        } catch (e) {
            logger.warn(`Error during form fill: ${e}`);
        }
    }

    async waitForCertificateDetection() {
        if (process.env.MOCK_SIGNER === 'true') {
            logger.warn('MOCK_SIGNER is true: Skipping Certificate Wait (Simulating detection).');
            return;
        }

        logger.info('Waiting for certificate detection (websocket)...');

        await this.page.waitForFunction((selector: string) => {
            const select = document.querySelector(selector) as HTMLSelectElement;
            return select && select.options.length > 0;
        }, this.certificateDropdown, { timeout: 30000 });

        logger.info('Certificate detected in dropdown!');
    }

    async signInvoice(pin: string) {
        if (process.env.MOCK_SIGNER === 'true') {
            logger.warn('MOCK_SIGNER is true: Skipping Signing Action.');
            return;
        }

        logger.info('Signing invoice...');
        await this.smartSelect(this.certificateDropdown, '0');

        await this.smartFill(this.passwordPin, pin);
        await this.smartClick(this.signButton);

        await this.page.waitForSelector('text=İmzalama İşlemi Başarılı', { timeout: 60000 });
        logger.info('Invoice signed successfully.');
    }
}
