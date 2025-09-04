import {
  PDFDocument,
  StandardFonts,
  rgb,
  cmyk,
  PDFFont,
  PDFPage,
} from "pdf-lib";
// Import fontkit dynamically for custom font support
let fontkit: any = null;

const loadFontkit = async () => {
  try {
    const fontkitModule = await import('@pdf-lib/fontkit');
    fontkit = fontkitModule.default || fontkitModule;
    console.log('✅ Fontkit loaded successfully');
  } catch (error) {
    console.warn('Failed to import @pdf-lib/fontkit:', (error as Error).message);
    fontkit = null;
  }
};
import sharp from "sharp";
import { createCanvas, loadImage, CanvasRenderingContext2D } from "canvas";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import pMap from "p-map";
import { PreviewGenerator } from "./preview.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

type LayoutJSON = any;
type PageRenderData = any;

type PDFGenerationOptions = {
  outputFormat: "print" | "screen";
  generatePreviews: boolean;
  generateFirstPagePreview?: boolean;
  uploadToStorage?: boolean;
  append?: boolean;
  existingPdfBuffer?: Buffer;
  projectId?: string;
  isContinuation?: boolean; // New flag to indicate if this is a continuation from payment
};

type PDFGenerationResult = {
  pdfBuffer: Buffer;
  metadata: {
    pageCount: number;
    fileSize: number;
    dimensions: {
      width: number;
      height: number;
    };
  };
  previewUrls?: string[];
  firstPagePreviewUrl?: string;
  firstPagePreviewPath?: string;
};

export class EnhancedPDFGenerator {
  private pdfDoc: PDFDocument | null = null;
  private fonts: Map<string, PDFFont> = new Map();
  private supabase: any;

  constructor(supabaseClient: any) {
    this.supabase = supabaseClient;
  }

  private async loadCustomFont(fontName: string): Promise<Buffer> {
    try {
      // Try multiple possible paths for the fonts
      const possiblePaths = [
        path.join(process.cwd(), 'src', 'fonts', fontName),
        path.join(process.cwd(), 'apps', 'api', 'src', 'fonts', fontName),
        path.join(__dirname, '..', 'fonts', fontName),
        path.join(__dirname, '..', '..', 'src', 'fonts', fontName)
      ];

      let fontBuffer: Buffer | null = null;
      let usedPath = '';

      for (const fontPath of possiblePaths) {
        try {
          console.log(`Trying font path: ${fontPath}`);
          fontBuffer = await fs.promises.readFile(fontPath);
          usedPath = fontPath;
          console.log(`✅ Successfully loaded font from: ${usedPath}`);
          break;
        } catch {
          continue;
        }
      }

      if (!fontBuffer) {
        throw new Error(`Font file not found in any expected location`);
      }

      return fontBuffer;
    } catch (error) {
      console.error(`Failed to load font ${fontName}:`, error);
      throw new Error(`Font loading failed for ${fontName}`);
    }
  }
  async generatePDF(
    layout: LayoutJSON,
    pages: PageRenderData[],
    options: PDFGenerationOptions = {
      outputFormat: "print",
      generatePreviews: false,
      generateFirstPagePreview: false,
      uploadToStorage: false,
    }
  ): Promise<PDFGenerationResult> {
    try {
      if (options.append && options.existingPdfBuffer) {
        this.pdfDoc = await PDFDocument.load(options.existingPdfBuffer);
      } else {
        this.pdfDoc = await PDFDocument.create();
      }

      // Load and register fontkit for custom font support
      await loadFontkit();

      if (fontkit) {
        try {
          this.pdfDoc.registerFontkit(fontkit);
          console.log("✅ Fontkit registered successfully");
        } catch (fontkitError) {
          console.warn("⚠️ Fontkit registration failed, custom fonts may not work:", (fontkitError as Error).message);
        }
      } else {
        console.warn("⚠️ Fontkit not available, custom fonts will not work");
      }

      await this.loadFonts();

      // Memory-efficient batch processing with parallel image processing
      const BATCH_SIZE = 3; // Process 3 pages at a time
      const maxConcurrency = Math.min(5, pages.length); // Reduced concurrency per batch

      for (let i = 0; i < pages.length; i += BATCH_SIZE) {
        const batch = pages.slice(i, i + BATCH_SIZE);

        // Separate image pages from text pages for parallel processing
        const imagePagesInBatch = batch.filter((page, batchIndex) => {
          const globalIndex = i + batchIndex;
          return globalIndex % 2 === 1 && page.imageBuffer; // Odd pages are images
        });

        const textPagesInBatch = batch.filter((page, batchIndex) => {
          const globalIndex = i + batchIndex;
          return globalIndex % 2 === 0 || !page.imageBuffer; // Even pages are text
        });

        // Process text pages first (usually faster)
        const textPromises = textPagesInBatch.map((page, batchIndex) => {
          const actualIndex = batch.indexOf(page);
          const globalIndex = i + actualIndex;
          return this.generateContentPage(page, layout, globalIndex, pages, options);
        });

        // Process image pages in parallel
        const imagePromises = imagePagesInBatch.map((page, batchIndex) => {
          const actualIndex = batch.indexOf(page);
          const globalIndex = i + actualIndex;
          return this.generateContentPage(page, layout, globalIndex, pages, options);
        });

        // Execute both in parallel
        await Promise.all([...textPromises, ...imagePromises]);

        // Force garbage collection if available (helps with memory cleanup)
        if (global.gc) {
          global.gc();
        }
      }

      const pdfBuffer = Buffer.from(await this.pdfDoc.save());

      const processedPdfBuffer =
        options.outputFormat === "print"
          ? await this.convertToCMYK(pdfBuffer)
          : pdfBuffer;

      const result: PDFGenerationResult = {
        pdfBuffer: processedPdfBuffer,
        metadata: {
          pageCount: pages.length,
          fileSize: processedPdfBuffer.length,
          dimensions: {
            width: layout.settings.pageSize.width,
            height: layout.settings.pageSize.height,
          },
        },
      };

      if (options.generatePreviews) {
        const { PreviewGenerator } = await import("./preview.js");
        const previewGenerator = new PreviewGenerator(this.supabase);
        const previews = await previewGenerator.generateWebPPreviews(processedPdfBuffer);
        result.previewUrls = previews.clear;
      }

      // Generate first page preview using the first image
      if (options.generateFirstPagePreview && options.projectId) {
        const firstImageBuffer = await this.getFirstImageBuffer(pages);
        if (firstImageBuffer) {
          const { PreviewGenerator } = await import("./preview.js");
          const previewGenerator = new PreviewGenerator(this.supabase);
          const { signedUrl, filePath } = await previewGenerator.generateFirstPageWebPPreview(
            firstImageBuffer,
            options.projectId
          );
          result.firstPagePreviewUrl = signedUrl;
          result.firstPagePreviewPath = filePath;
        }
      }

      return result;
    } catch (error) {
      console.error("PDF generation failed:", error);
      throw new Error(
        `PDF generation failed: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    }
  }

  private async loadFonts(): Promise<void> {
    if (!this.pdfDoc) throw new Error("PDF document not initialized");

    // Load standard fonts as fallback
    const helvetica = await this.pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await this.pdfDoc.embedFont(
      StandardFonts.HelveticaBold
    );
    const timesRoman = await this.pdfDoc.embedFont(StandardFonts.TimesRoman);

    // Load Crimson Text fonts using pdf-lib's font embedding
    if (fontkit) {
      try {
        // Load font data
        const crimsonTextData = await this.loadCustomFont('CrimsonText-Regular.ttf');
        const crimsonTextSemiBoldData = await this.loadCustomFont('CrimsonText-SemiBold.ttf');
        const crimsonTextItalicData = await this.loadCustomFont('CrimsonText-Italic.ttf');

        // Embed fonts directly using pdf-lib
        const crimsonText = await this.pdfDoc.embedFont(crimsonTextData);
        const crimsonTextSemiBold = await this.pdfDoc.embedFont(crimsonTextSemiBoldData);
        const crimsonTextItalic = await this.pdfDoc.embedFont(crimsonTextItalicData);

        // Set Crimson Text fonts
        this.fonts.set("Crimson-Text", crimsonText);
        this.fonts.set("Crimson-Text-SemiBold", crimsonTextSemiBold);
        this.fonts.set("Crimson-Text-Italic", crimsonTextItalic);

        console.log("✅ Successfully loaded Crimson Text fonts");
      } catch (error) {
        console.warn("Failed to load Crimson Text fonts, using Helvetica fallback:", (error as Error).message);
      }
    } else {
      console.warn("⚠️ Fontkit not available, skipping Crimson Text font loading");
    }

    // Set standard fonts as fallback
    this.fonts.set("Helvetica", helvetica);
    this.fonts.set("Helvetica-Bold", helveticaBold);
    this.fonts.set("Times-Roman", timesRoman);
  }



  private async renderHeader(
    page: PDFPage,
    bookTitle: string,
    layout: LayoutJSON
  ): Promise<void> {
    const font = this.fonts.get("Crimson-Text-Italic") || this.fonts.get("Helvetica")!;
    const fontSize = 10;
    const margin = 30;

    // Render book title at top center in italic
    const x = (page.getWidth() - font.widthOfTextAtSize(bookTitle, fontSize)) / 2;
    const y = page.getHeight() - margin;

    page.drawText(bookTitle, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0x68/255, 0x6c/255, 0x70/255), // #686c70
    });
  }

  private async renderFooter(
    page: PDFPage,
    pageNumber: number,
    layout: LayoutJSON
  ): Promise<void> {
    const font = this.fonts.get("Crimson-Text") || this.fonts.get("Helvetica")!;
    const fontSize = 10;
    const margin = 30;

    const pageNumberText = pageNumber.toString();
    const x = (page.getWidth() - font.widthOfTextAtSize(pageNumberText, fontSize)) / 2;
    const y = margin;

    page.drawText(pageNumberText, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0x68/255, 0x6c/255, 0x70/255), // #686c70
    });
  }

  private calculatePageNumber(
    pageIndex: number,
    pages: PageRenderData[],
    layout: LayoutJSON
  ): number | null {
    // Skip image pages, only count text pages
    let textPageCount = 0;

    for (let i = 0; i <= pageIndex; i++) {
      const page = pages[i];
      // Check if this is a text page (not image page)
      const isTextPage = page.text && !page.imagePath;

      if (isTextPage) {
        textPageCount++;
      }
    }

    // Return null for image pages, number for text pages
    const currentPage = pages[pageIndex];
    return (currentPage.text && !currentPage.imagePath) ? textPageCount : null;
  }

  private async generateContentPage(
    pageData: PageRenderData,
    layout: LayoutJSON,
    pageIndex: number,
    allPages: PageRenderData[],
    options: PDFGenerationOptions
  ): Promise<void> {
    if (!this.pdfDoc) throw new Error("PDF document not initialized");

    const page = this.pdfDoc.addPage([
      layout.settings.pageSize.width,
      layout.settings.pageSize.height,
    ]);

    // Alternating layout logic with continuation support:
    // pageIndex 0 = PDF page 2 (even) = text
    // pageIndex 1 = PDF page 3 (odd) = image
    // pageIndex 2 = PDF page 4 (even) = text
    // pageIndex 3 = PDF page 5 (odd) = image
    // etc.
    const isEvenPage = options.isContinuation
      ? (pageIndex + 1) % 2 === 0  // For continuation: shift by 1
      : pageIndex % 2 === 0;       // For normal generation: original logic

    if (!isEvenPage) {
      // Even pages (PDF pages 2, 4, 6...): Render text
      if (pageData.text) {
        await this.renderTextPage(page, pageData, layout, pageIndex, allPages);
      } else if (pageData.imagePath) {
        // Fallback: if no text but has image, render text with a note
        console.warn(`⚠️ Alternating Layout: Expected text for even page ${pageIndex + 2}, but found image`);
        await this.renderTextPage(page, { ...pageData, text: "Image content - text expected for this page" }, layout, pageIndex, allPages);
      } else {
        // No content available
        await this.renderPlaceholderPage(page, `Page ${pageIndex + 2} - Text expected but no content available`, layout);
      }
    } else {
      // Odd pages (PDF pages 3, 5, 7...): Render image
      console.log("the file being send to renderedon the pdf:", pageData)
      if (pageData.imageBuffer) {
        await this.renderImagePage(page, pageData, layout);
      } else if (pageData.text) {
        // Fallback: if no image but has text, render image with a note
        console.warn(`⚠️ Alternating Layout: Expected image for odd page ${pageIndex + 2}, but found text`);
        await this.renderImagePage(page, { ...pageData, imagePath: null }, layout);
      } else {
        // No content available
        await this.renderPlaceholderPage(page, `Page ${pageIndex + 2} - Image expected but no content available`, layout);
      }
    }
  }

  private async renderPlaceholderPage(
    page: PDFPage,
    message: string,
    layout: LayoutJSON
  ): Promise<void> {
    const font = this.fonts.get("Helvetica")!;
    const fontSize = 16;

    page.drawText(message, {
      x: page.getWidth() / 2 - font.widthOfTextAtSize(message, fontSize) / 2,
      y: page.getHeight() / 2,
      size: fontSize,
      font,
      color: layout.settings.colorProfile === "CMYK"
        ? cmyk(0.5, 0.5, 0.5, 0.5)
        : rgb(0.5, 0.5, 0.5),
    });
  }

  private async renderTextPage(
    page: PDFPage,
    pageData: PageRenderData,
    layout: LayoutJSON,
    pageIndex: number,
    allPages: PageRenderData[]
  ): Promise<void> {
    if (!pageData.text || !pageData.style) return;

    // Add header and footer only for text pages
    if (pageData.text && !pageData.imagePath) {
      await this.renderHeader(page, layout.title, layout);

      const pageNumber = this.calculatePageNumber(pageIndex, allPages, layout);
      if (pageNumber !== null) {
        await this.renderFooter(page, pageNumber, layout);
      }
    }

    const style = pageData.style as any;
    // Use Crimson Text Regular by default, fallback to Helvetica
    const font =
      this.fonts.get("Crimson-Text") ||
      this.fonts.get(style.fontFamily) ||
      this.fonts.get("Helvetica")!;
    const fontSize = style.fontSize || 26; // Updated default to 26px
    const baseMargin = style.margin || { top: 50, bottom: 50, left: 50, right: 50 };

    // Adjust margins to account for header and footer on text pages
    const adjustedMargin = pageData.text && !pageData.imagePath ? {
      ...baseMargin,
      top: baseMargin.top + 40,    // Account for header
      bottom: baseMargin.bottom + 40 // Account for footer
    } : baseMargin;

    // Implement 400px maximum container width for better line wrapping
    const maxContainerWidth = 400;
    const availableWidth = page.getWidth() - adjustedMargin.left - adjustedMargin.right;
    const textWidth = Math.min(maxContainerWidth, availableWidth);
    const textHeight = page.getHeight() - adjustedMargin.top - adjustedMargin.bottom;

    const lines = this.wrapText(pageData.text, textWidth, font, fontSize);

    const totalTextHeight = lines.length * (fontSize + 4);
    let y = page.getHeight() - adjustedMargin.top - (textHeight - totalTextHeight) / 2;

    for (const line of lines) {
      let x: number;

      switch (style.alignment) {
        case "center":
          x = (page.getWidth() - font.widthOfTextAtSize(line, fontSize)) / 2;
          break;
        case "right":
          x =
            page.getWidth() -
            adjustedMargin.right -
            font.widthOfTextAtSize(line, fontSize);
          break;
        case "left":
        default:
          // Small adjustment: add 30px offset from the left margin for better positioning
          x = adjustedMargin.left + 50;
          break;
      }

      page.drawText(line, {
        x,
        y,
        size: fontSize,
        font,
        color:
          layout.settings.colorProfile === "CMYK"
            ? cmyk(0, 0, 0, 1)
            : rgb(0, 0, 0),
      });

      y -= fontSize + 4;
    }
  }

  private async renderImagePage(
    page: PDFPage,
    pageData: PageRenderData,
    layout: LayoutJSON
  ): Promise<void> {
       console.log("the renderImagePage part:", pageData)
    if (!pageData.imageBuffer && !pageData.imagePath) return;
   console.log("the renderImagePage part:", pageData)
    try {
      // Use buffer directly if available, otherwise read from file path (fallback)
      const imageBuffer = pageData.imageBuffer || fs.readFileSync(pageData.imagePath!);

      const processedImageBuffer = await this.processImageForPDF(
        imageBuffer, // Pass buffer instead of file path
        {
          width: page.getWidth(),
          height: page.getHeight(),
          colorProfile: layout.settings.colorProfile,
          resolution: layout.settings.resolution,
        }
      );

      const image = await this.pdfDoc!.embedPng(processedImageBuffer);

      const { width, height } = this.calculateImageDimensions(
        image.width,
        image.height,
        page.getWidth(),
        page.getHeight(),
        pageData.style as any
      );

      page.drawImage(image, {
        x: (page.getWidth() - width) / 2,
        y: (page.getHeight() - height) / 2,
        width,
        height,
      });
    } catch (error) {
      console.error(`Failed to render image page: ${error}`);
      const font = this.fonts.get("Helvetica")!;
      page.drawText("Image could not be loaded", {
        x: 50,
        y: page.getHeight() / 2,
        size: 18,
        font,
        color: rgb(0.5, 0.5, 0.5),
      });
    }
  }

  private async processImageForPDF(
    imageBuffer: Buffer | string,
    options: {
      width: number;
      height: number;
      colorProfile: "RGB" | "CMYK";
      resolution: number;
    }
  ): Promise<Buffer> {
    // Handle both Buffer and file path for backward compatibility
    let buffer: Buffer;
    if (Buffer.isBuffer(imageBuffer)) {
      buffer = imageBuffer;
    } else {
      buffer = fs.readFileSync(imageBuffer);
    }

    // Smart resolution handling: Use lower resolution for RGB/screen output
    const targetResolution = options.colorProfile === "CMYK" ? 300 : 150;

    const sharpImage = sharp(buffer)
      .resize(
        Math.round((options.width * targetResolution) / 72),
        Math.round((options.height * targetResolution) / 72),
        {
          fit: "inside",
          withoutEnlargement: false,
          kernel: sharp.kernel.lanczos3
        }
      );

    // Only apply PNG compression once
    if (options.colorProfile === "CMYK") {
      return await sharpImage.png({
        quality: 95, // Slight reduction, barely noticeable
        compressionLevel: 6, // Balanced compression
        progressive: true
      }).toBuffer();
    } else {
      return await sharpImage.png({
        quality: 98, // High quality for RGB
        compressionLevel: 6
      }).toBuffer();
    }
  }

  private calculateImageDimensions(
    imageWidth: number,
    imageHeight: number,
    pageWidth: number,
    pageHeight: number,
    style: any
  ): { width: number; height: number } {
    const fit = style?.fit || "cover";
    const margin = 20;

    const availableWidth = pageWidth - margin * 2;
    const availableHeight = pageHeight - margin * 2;

    switch (fit) {
      case "fill":
        return { width: availableWidth, height: availableHeight };

      case "contain":
        const scaleContain = Math.min(
          availableWidth / imageWidth,
          availableHeight / imageHeight
        );
        return {
          width: imageWidth * scaleContain,
          height: imageHeight * scaleContain,
        };

      case "cover":
      default:
        const scaleCover = Math.max(
          availableWidth / imageWidth,
          availableHeight / imageHeight
        );
        return {
          width: Math.min(imageWidth * scaleCover, availableWidth),
          height: Math.min(imageHeight * scaleCover, availableHeight),
        };
    }
  }

  private async convertToCMYK(pdfBuffer: Buffer): Promise<Buffer> {
    return pdfBuffer;
  }

  private async generateWebPPreviews(pdfBuffer: Buffer): Promise<string[]> {
    try {
      const { PreviewGenerator } = await import("./preview.js");
      const previewGenerator = new PreviewGenerator(this.supabase);

      const result = await previewGenerator.generateWebPPreviews(pdfBuffer, {
        quality: 80,
        width: 800,
        generateBlurred: false,
      });

      return result.clear;
    } catch (error) {
      console.error("Failed to generate WebP previews:", error);
      return [];
    }
  }

  private async getFirstImageBuffer(pages: PageRenderData[]): Promise<Buffer | null> {
    for (const page of pages) {
      if (page.imageBuffer) {
        return page.imageBuffer;
      } else if (page.imagePath) {
        try {
          return fs.readFileSync(page.imagePath);
        } catch (error) {
          console.error(`Failed to read image file ${page.imagePath}:`, error);
        }
      }
    }
    return null;
  }

  private wrapText(
    text: string,
    maxWidth: number,
    font: PDFFont,
    fontSize: number
  ): string[] {
    const words = text.split(" ");
    const lines: string[] = [];
    let currentLine = "";

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const lineWidth = font.widthOfTextAtSize(testLine, fontSize);

      if (lineWidth <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) {
          lines.push(currentLine);
        }
        currentLine = word;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  }
}