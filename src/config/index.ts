import dotenv from 'dotenv';
dotenv.config();

export const config = {
    edm: {
        user: process.env.EDM_USER || '',
        pass: process.env.EDM_PASS || '',
        baseUrl: 'https://portal4.edmbilisim.com.tr/EFaturaUI/Login.aspx?a=lo&r=e&timeout=1',
        // Default to true as per user request to "test as if login exists"
        mockMode: process.env.MOCK_EDM !== 'false'
    },
    gib: {
        user: process.env.GIB_USER || '',
        pass: process.env.GIB_PASS || '',
        baseUrl: 'https://earsivportal.efatura.gov.tr'
    },
    signer: {
        wsUrl: process.env.SIGNER_WS_URL || 'ws://127.0.0.1:8543',
        retryCount: 3,
        timeoutMs: 5000,
        mockMode: process.env.MOCK_SIGNER === 'true',
        exePath: process.env.SIGNER_EXE_PATH || 'C:\\Program Files\\İmzalama Sihirbazı\\ImzalamaSihirbazi.exe'
    }
};
