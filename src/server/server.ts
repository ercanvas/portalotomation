import express from 'express';
import multer from 'multer';
import path from 'path';
import { exec } from 'child_process';
import { PdfService } from '../services/PdfService';
import { logger } from '../utils/logger';

// Export a start function to be called from index.ts or standalone
export function startServer(onStartWorkflow: (data: any) => void) {
    const app = express();
    const port = 3000;
    const upload = multer({ dest: 'uploads/' });
    const pdfService = new PdfService();

    // Serve static files (HTML/CSS)
    app.use(express.static(path.join(__dirname, 'public')));
    app.use(express.json());

    app.post('/start-automation', upload.single('taxPlate'), async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).send('Lütfen Vergi Levhası PDF dosyasını yükleyin.');
            }

            const { isTelefonu, sorumluEmail, sorumluTCKN } = req.body;
            logger.info('Received Automation Request:', { isTelefonu, sorumluEmail, sorumluTCKN });

            // 1. Parse PDF
            const pdfData = await pdfService.parseTaxPlate(req.file.path);

            // 2. Merge Data
            const finalData = {
                ...pdfData,
                isTelefonu: isTelefonu || '',
                sorumluEmail: sorumluEmail || '',
                sorumluTCKN: sorumluTCKN || '',
                // Ensure required fields for GibPage
                il: 'ISTANBUL',
            };

            logger.info('Final Dataset for Automation:', finalData);

            // 3. Trigger Workflow via Callback
            onStartWorkflow(finalData);

            res.json({ success: true, message: 'Otomasyon başlatıldı!' });

        } catch (error: any) {
            logger.error(`Server processing error: ${error.message}`);
            res.status(500).send(`Sistem Hatası: ${error.message}`);
        }
    });

    app.listen(port, () => {
        logger.info(`Web UI Server running at http://localhost:${port}`);
        // Automatically open the browser
        const startCommand = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
        exec(`${startCommand} http://localhost:${port}`);
    });
}
