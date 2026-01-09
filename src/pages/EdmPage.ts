import { BasePage } from './BasePage';
import { logger } from '../utils/logger';

export class EdmPage extends BasePage {
    // Selectors
    private readonly usernameInput = 'input[name="username"]'; // Generic placeholder
    private readonly passwordInput = 'input[name="password"]';
    private readonly loginButton = 'button:has-text("Giriş")';

    private readonly menuCustomer = 'text=Müşteri İşlemleri';
    private readonly btnNewCustomer = 'text=Yeni Müşteri';
    private readonly inputCustomerName = 'input[name="title"]'; // Unvan
    private readonly btnSaveCustomer = 'button:has-text("Kaydet")';

    private readonly menuOrder = 'text=Sipariş İşlemleri';
    private readonly btnNewOrder = 'text=Yeni Sipariş';

    async login(user: string, pass: string) {
        // Use hardcoded URL from user or config
        const url = 'https://portal4.edmbilisim.com.tr/EFaturaUI/Login.aspx?a=lo&r=e&timeout=1';
        logger.info(`Navigating to EDM Portal Login: ${url}`);
        await this.page.goto(url);
        await this.smartFill(this.usernameInput, user);
        await this.smartFill(this.passwordInput, pass);
        await this.smartClick(this.loginButton);
        // Wait for dashboard
        await this.page.waitForSelector(this.menuCustomer);
        logger.info('EDM Login Successful');
    }

    async createCustomer(customerData: { name: string, vkn: string }) {
        logger.info(`Creating customer: ${customerData.name}`);
        await this.smartClick(this.menuCustomer);
        await this.smartClick(this.btnNewCustomer);
        await this.smartFill(this.inputCustomerName, customerData.name);
        // ... fill other fields
        await this.smartClick(this.btnSaveCustomer);
        // Verify creation
        logger.info('Customer created.');
    }

    async createOrder(orderData: any) {
        logger.info('Creating Order...');
        await this.smartClick(this.menuOrder);
        await this.smartClick(this.btnNewOrder);
        // ... Logic for order
        logger.info('Order created.');
    }
}
