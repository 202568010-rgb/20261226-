import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

// 10MB binary max -> ~13.4MB base64; allow small overhead
const MAX_BASE64_LENGTH = Math.ceil((10 * 1024 * 1024 * 4) / 3) + 1024;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatBusinessNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
  }
  return raw.trim();
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (match) {
    const y = match[1];
    const m = match[2].padStart(2, '0');
    const d = match[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/receipts/analyze', async (req, res) => {
    try {
      const body = req.body as {
        base64Data?: unknown;
        mimeType?: unknown;
        categories?: unknown;
      };

      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const rawBase64 = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';

      if (!ALLOWED_MIME_TYPES.has(rawMime)) {
        res.status(400).json({
          error: '지원하지 않는 파일 형식입니다. JPG, PNG 또는 PDF 파일만 분석할 수 있습니다.',
        });
        return;
      }

      if (!rawBase64) {
        res.status(400).json({
          error: '영수증 파일 데이터가 비어 있습니다.',
        });
        return;
      }

      // Strip optional data URL prefix if client sent one
      const base64Clean = rawBase64.includes(',')
        ? rawBase64.split(',')[1] || ''
        : rawBase64;

      if (!base64Clean || base64Clean.length > MAX_BASE64_LENGTH) {
        res.status(400).json({
          error: '파일 용량이 10MB 제한을 초과했습니다.',
        });
        return;
      }

      const categoryList = Array.isArray(body.categories)
        ? body.categories
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 30)
        : ['식대', '교통비', '소모품비', '접대비'];

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'AI 분석 키가 설정되지 않았습니다. Settings > Secrets 패널에서 GEMINI_API_KEY를 확인해 주세요.',
        });
        return;
      }

      const contentBlock =
        rawMime === 'application/pdf'
          ? {
              type: 'document' as const,
              mime_type: 'application/pdf' as const,
              data: base64Clean,
            }
          : {
              type: 'image' as const,
              mime_type: rawMime as 'image/jpeg' | 'image/png',
              data: base64Clean,
            };

      const prompt = [
        '이 영수증(이미지 또는 PDF)에서 법인 경비 처리를 위한 정보를 정확히 추출하세요.',
        `계정과목(category_name)은 다음 목록 중 가장 적합한 항목 하나를 선택하세요: ${categoryList.join(', ')}.`,
        '결제일(expense_date)은 YYYY-MM-DD 형식으로 반환하세요.',
        '사업자번호(business_number)는 000-00-00000 형식으로 반환하고, 확인할 수 없으면 빈 문자열("")을 반환하세요.',
        '가맹점명(merchant_name)은 상호명을 정확히 한국어/영문 원문대로 추출하세요.',
        '총 금액(total_amount)과 부가세(vat_amount)는 KRW 정수 숫자로 반환하세요. 부가세가 명시되지 않은 경우 Math.round(total_amount / 11)로 추정하세요.',
        '신뢰도(confidence)는 0에서 100 사이의 정수(예: 96)로 반환하세요.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          contentBlock,
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction:
          'You are a Korean corporate receipt OCR specialist. Extract fields strictly from the receipt document and output only valid JSON matching the requested schema. Do not invent values that are illegible.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              expense_date: {
                type: 'string',
                description: 'Payment date in YYYY-MM-DD format',
              },
              business_number: {
                type: 'string',
                description: 'Korean business registration number (000-00-00000) or empty string',
              },
              merchant_name: {
                type: 'string',
                description: 'Merchant or store name as shown on receipt',
              },
              total_amount: {
                type: 'integer',
                description: 'Total paid amount in KRW',
              },
              vat_amount: {
                type: 'integer',
                description: 'VAT amount in KRW',
              },
              category_name: {
                type: 'string',
                description: 'Best matching expense category from provided list',
              },
              confidence: {
                type: 'integer',
                description: 'Extraction confidence score between 0 and 100',
              },
            },
            required: [
              'expense_date',
              'business_number',
              'merchant_name',
              'total_amount',
              'vat_amount',
              'category_name',
              'confidence',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'AI 분석 응답이 비어 있습니다. 영수증 이미지가 선명한지 확인 후 다시 시도해 주세요.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        expense_date?: string;
        business_number?: string;
        merchant_name?: string;
        total_amount?: number;
        vat_amount?: number;
        category_name?: string;
        confidence?: number;
      };

      const totalAmount = Math.max(0, Math.round(Number(parsed.total_amount) || 0));
      const vatAmount =
        typeof parsed.vat_amount === 'number' && parsed.vat_amount >= 0
          ? Math.round(parsed.vat_amount)
          : Math.round(totalAmount / 11);
      const confidence = Math.min(100, Math.max(0, Math.round(Number(parsed.confidence) || 0)));

      res.json({
        expense_date: normalizeDate(String(parsed.expense_date || '')),
        business_number: formatBusinessNumber(String(parsed.business_number || '')),
        merchant_name: String(parsed.merchant_name || '').trim(),
        total_amount: totalAmount,
        vat_amount: vatAmount,
        category_name: String(parsed.category_name || categoryList[0] || '').trim(),
        confidence,
      });
    } catch (error) {
      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj.status === 'number' ? errObj.status : 500;
      const message = errObj.message || '영수증 분석 중 오류가 발생했습니다.';

      if (status === 401 || status === 403 || message.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'GEMINI_API_KEY가 유효하지 않습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.',
        });
        return;
      }

      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'AI 분석 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.',
        });
        return;
      }

      res.status(500).json({
        error: '영수증 AI 분석에 실패했습니다. 잠시 후 다시 시도하거나 수동으로 입력해 주세요.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Expense server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
