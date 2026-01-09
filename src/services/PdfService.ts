import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger';

// Standard require for CommonJS/ESM interop
const pdfLib = require('pdf-parse');

export interface ExtractedData {
    vkn: string;
    unvan: string;
    vergiDairesi: string;
    adres: string;
    faaliyetKodu?: string;
    faaliyetAdi?: string;
}

export class PdfService {
    async parseTaxPlate(filePath: string): Promise<ExtractedData> {
        logger.info(`Parsing PDF File (v2 API): ${filePath}`);

        const extracted: ExtractedData = {
            vkn: '',
            unvan: '',
            vergiDairesi: '',
            adres: ''
        };

        let pdfText = '';
        let extractionError = '';

        try {
            const dataBuffer = fs.readFileSync(filePath);

            // This modern pdf-parse v2.x uses a class-based API
            // Based on libKeys: ["PDFParse", ...]
            const PDFParseClass = pdfLib.PDFParse || (pdfLib.default ? pdfLib.default.PDFParse : null);

            if (PDFParseClass) {
                logger.info('Instantiating PDFParse class...');
                const parser = new PDFParseClass({ data: dataBuffer });
                const textResult = await parser.getText();
                pdfText = textResult.text || '';

                logger.info(`Successfully extracted ${pdfText.length} characters.`);

                const lines = pdfText.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);

                // --- EXTRACTION LOGIC (Turkish Tax Plate) ---

                // 1. EXTRACT VKN / TCKN
                const allNumbers = pdfText.match(/\d{10,11}/g) || [];

                // If "ADI SOYADI" is present -> Individual (TCKN)
                const hasAdSoyad = pdfText.includes('ADI SOYADI');

                if (hasAdSoyad) {
                    const tckn = allNumbers.find((n: string) => n.length === 11);
                    if (tckn) {
                        extracted.vkn = tckn;
                        logger.info(`Detected Individual (TCKN): ${tckn}`);
                    }
                }

                if (!extracted.vkn) {
                    const firstMatch = allNumbers[0];
                    if (firstMatch) {
                        extracted.vkn = firstMatch;
                        logger.info(`Detected ID: ${firstMatch} (Length: ${firstMatch.length})`);
                    }
                }

                // 2. NAME / TITLE EXTRACTION
                const levhaIndex = lines.findIndex((l: string) => l.includes('VERGİ LEVHASI'));
                if (levhaIndex !== -1 && lines[levhaIndex + 1]) {
                    extracted.unvan = lines[levhaIndex + 1];

                    if (lines[levhaIndex + 2]) {
                        extracted.adres = lines[levhaIndex + 2];
                        if (lines[levhaIndex + 3] && lines[levhaIndex + 3].includes('/')) {
                            extracted.adres += ' ' + lines[levhaIndex + 3];
                        }
                    }
                }

                // 3. VERGİ DAİRESİ
                const vdMatch = pdfText.match(/VERGİ\s*DAİRESİ\s*([\s\S]*?)(?:VERGİ KİMLİK|V\.K\.N|T\.C\.)/i);
                if (vdMatch) {
                    extracted.vergiDairesi = vdMatch[1].replace(/\s+/g, ' ').trim();
                }

                logger.info('Extraction Results:', extracted);

                // Cleanup
                if (parser.destroy) await parser.destroy();

            } else {
                extractionError = 'Could not find PDFParse class in pdf-parse library';
                logger.error(extractionError);
            }

        } catch (e: any) {
            extractionError = e.message;
            logger.error(`PDF Parsing logic error: ${e.message}`);
        }

        // --- SAVE JSON DEBUG LOG ---
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const debugFolder = path.join(process.cwd(), 'debug');
            if (!fs.existsSync(debugFolder)) fs.mkdirSync(debugFolder);

            const debugPath = path.join(debugFolder, `extraction_${timestamp}.json`);

            fs.writeFileSync(debugPath, JSON.stringify({
                timestamp: new Date().toISOString(),
                sourceFile: filePath,
                extractedData: extracted,
                fullText: pdfText,
                error: extractionError,
                libKeys: Object.keys(pdfLib)
            }, null, 2));

            logger.info(`Debug JSON saved: ${debugPath}`);
        } catch (jsonErr) {
            console.error('Failed to write debug JSON', jsonErr);
        }

        return extracted;
    }
}
