import pdfParse from 'pdf-parse';
import { isSafeHttpUrl } from '../utils/url.js';
import { logger } from '../utils/logger.js';

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  bytes: number;
}

/**
 * Parse a PDF buffer into plain text.
 */
export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<PdfExtractionResult> {
  const data = await pdfParse(buffer);
  return {
    text: (data.text || '').replace(/\s+/g, ' ').trim(),
    pageCount: data.numpages || 0,
    bytes: buffer.length,
  };
}

/**
 * Safely download a remote PDF (with size limit, content-type check, timeout) and extract its text.
 */
export async function downloadAndParsePdf(
  pdfUrl: string,
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    userAgent?: string;
    allowLocalhost?: boolean;
  } = {},
): Promise<PdfExtractionResult | null> {
  const {
    timeoutMs = 25000,
    maxBytes = 10 * 1024 * 1024,
    userAgent = 'BDGovernmentJobRadar/1.0',
    allowLocalhost = false,
  } = options;

  if (!isSafeHttpUrl(pdfUrl, allowLocalhost)) {
    logger.warn('Blocked unsafe PDF URL', { pdfUrl });
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(pdfUrl, {
      method: 'GET',
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/pdf,*/*;q=0.8',
      },
      signal: controller.signal,
      redirect: 'follow',
    });

    if (!response.ok) {
      logger.warn('PDF download failed', { pdfUrl, status: response.status });
      return null;
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      logger.warn('PDF exceeds max size limit', { pdfUrl, contentLength, maxBytes });
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > maxBytes) {
      logger.warn('Downloaded PDF exceeds max size limit', {
        pdfUrl,
        size: arrayBuffer.byteLength,
        maxBytes,
      });
      return null;
    }

    const buffer = Buffer.from(arrayBuffer);
    // Verify PDF magic header (%PDF-)
    const header = buffer.subarray(0, 5).toString('ascii');
    if (!header.startsWith('%PDF-')) {
      logger.warn('File is not a valid PDF document', { pdfUrl, header });
      return null;
    }

    return await extractTextFromPdfBuffer(buffer);
  } catch (error) {
    logger.warn('PDF extraction error', {
      pdfUrl,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}
