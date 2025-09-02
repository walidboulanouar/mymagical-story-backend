import {
  PDFDocument,
  StandardFonts,
  rgb,
  cmyk,
  PDFFont,
  PDFPage,
} from "pdf-lib";
import * as fontkit from "@pdf-lib/fontkit";
import sharp from "sharp";
import { createCanvas, loadImage, CanvasRenderingContext2D } from "canvas";
import * as fs from "node:fs";
import { PreviewGenerator } from "./preview.js";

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
      this.pdfDoc.registerFontkit(fontkit);
      await this.loadFonts();

      if (!(options.append && options.existingPdfBuffer)) {
        // Find the first image from the generated pages to use as cover
        const firstImagePage = pages.find(page => page.imagePath);
        const coverImagePath = firstImagePage?.imagePath;
        await this.generateCoverPage(layout, coverImagePath);
      }

      for (let i = 0; i < pages.length; i++) {
        await this.generateContentPage(pages[i], layout, i);
      }

      const pdfBuffer = Buffer.from(await this.pdfDoc.save());

      const processedPdfBuffer =
        options.outputFormat === "print"
          ? await this.convertToCMYK(pdfBuffer)
          : pdfBuffer;

      const result: PDFGenerationResult = {
        pdfBuffer: processedPdfBuffer,
        metadata: {
          pageCount: pages.length + 1,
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

      if (options.generateFirstPagePreview && options.projectId) {
        try {
          // Generate cover page image for preview
          const coverPageImage = await this.generateCoverPageImage(layout);

          const { PreviewGenerator } = await import("./preview.js");
          const previewGenerator = new PreviewGenerator(this.supabase);
          const { signedUrl, filePath } = await previewGenerator.generateFirstPageWebPPreview(
            coverPageImage, // Pass cover page image instead of PDF buffer
            options.projectId,
            { quality: 75, width: 400 }
          );
          result.firstPagePreviewUrl = signedUrl;
          result.firstPagePreviewPath = filePath;
        } catch (error) {
          console.error("Failed to generate first page preview within EnhancedPDFGenerator:", error);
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

    const helvetica = await this.pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await this.pdfDoc.embedFont(
      StandardFonts.HelveticaBold
    );
    const timesRoman = await this.pdfDoc.embedFont(StandardFonts.TimesRoman);

    this.fonts.set("Helvetica", helvetica);
    this.fonts.set("Helvetica-Bold", helveticaBold);
    this.fonts.set("Times-Roman", timesRoman);
  }

  private async generateCoverPageImage(layout: LayoutJSON): Promise<Buffer> {
    // Create a cover page image for preview generation
    const canvas = createCanvas(
      Math.round(layout.settings.pageSize.width),
      Math.round(layout.settings.pageSize.height)
    );
    const ctx = canvas.getContext("2d");

    // Fill background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Set font and text properties
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Draw title
    ctx.font = `bold ${40}px Arial`;
    const titleY = canvas.height / 2 + 50;
    ctx.fillText(layout.title, canvas.width / 2, titleY);

    // Draw subtitle if available
    if (layout.subtitle) {
      ctx.font = `${20}px Arial`;
      ctx.fillStyle = "#666666";
      const subtitleY = canvas.height / 2;
      ctx.fillText(layout.subtitle, canvas.width / 2, subtitleY);
    }

    return canvas.toBuffer("image/png");
  }

  private async generateCoverPage(layout: LayoutJSON, imagePath?: string): Promise<void> {
    if (!this.pdfDoc) throw new Error("PDF document not initialized");

    const page = this.pdfDoc.addPage([
      layout.settings.pageSize.width,
      layout.settings.pageSize.height,
    ]);

    // If image path is provided, render the image as cover
    if (imagePath) {
      try {
        // Read and process the image
        const imageBuffer = fs.readFileSync(imagePath);
        const processedImageBuffer = await this.processImageForPDF(
          imageBuffer,
          {
            width: page.getWidth(),
            height: page.getHeight(),
            colorProfile: layout.settings.colorProfile,
            resolution: layout.settings.resolution,
          }
        );

        const image = await this.pdfDoc!.embedPng(processedImageBuffer);

        // Calculate dimensions to fit the entire page
        const { width, height } = this.calculateImageDimensions(
          image.width,
          image.height,
          page.getWidth(),
          page.getHeight(),
          { fit: "cover" } // Cover the entire page
        );

        // Draw the image centered on the page
        page.drawImage(image, {
          x: (page.getWidth() - width) / 2,
          y: (page.getHeight() - height) / 2,
          width,
          height,
        });

        // Optionally overlay title text on the image
        const font = this.fonts.get("Helvetica-Bold") || this.fonts.get("Helvetica")!;
        const titleFontSize = 40;

        const titleWidth = font.widthOfTextAtSize(layout.title, titleFontSize);
        page.drawText(layout.title, {
          x: (page.getWidth() - titleWidth) / 2,
          y: page.getHeight() - 100, // Position near bottom
          size: titleFontSize,
          font,
          color: rgb(1, 1, 1), // White text for contrast on image
        });

        return; // Exit early since we rendered the image
      } catch (error) {
        console.error(`Failed to render cover image: ${error}`);
        // Fall through to text rendering if image fails
      }
    }

    // Fallback to text-only cover page
    const font = this.fonts.get("Helvetica-Bold") || this.fonts.get("Helvetica")!;
    const titleFontSize = 40;
    const subtitleFontSize = 20;

    const titleWidth = font.widthOfTextAtSize(layout.title, titleFontSize);
    page.drawText(layout.title, {
      x: (page.getWidth() - titleWidth) / 2,
      y: page.getHeight() / 2 + 50,
      size: titleFontSize,
      font,
      color:
        layout.settings.colorProfile === "CMYK"
          ? cmyk(0, 0, 0, 1)
          : rgb(0, 0, 0),
    });

    if (layout.subtitle) {
      const subtitleWidth = font.widthOfTextAtSize(
        layout.subtitle,
        subtitleFontSize
      );
      page.drawText(layout.subtitle, {
        x: (page.getWidth() - subtitleWidth) / 2,
        y: page.getHeight() / 2,
        size: subtitleFontSize,
        font,
        color:
          layout.settings.colorProfile === "CMYK"
            ? cmyk(0, 0, 0, 0.7)
            : rgb(0.3, 0.3, 0.3),
      });
    }
  }

  private async generateContentPage(
    pageData: PageRenderData,
    layout: LayoutJSON,
    pageIndex: number
  ): Promise<void> {
    if (!this.pdfDoc) throw new Error("PDF document not initialized");

    const page = this.pdfDoc.addPage([
      layout.settings.pageSize.width,
      layout.settings.pageSize.height,
    ]);

    // Alternating layout logic:
    // pageIndex 0 = PDF page 2 (even) = text
    // pageIndex 1 = PDF page 3 (odd) = image
    // pageIndex 2 = PDF page 4 (even) = text
    // pageIndex 3 = PDF page 5 (odd) = image
    // etc.
    const isEvenPage = pageIndex % 2 === 0; // Even pageIndex: text, Odd pageIndex: image

    if (!isEvenPage) {
      // Even pages (PDF pages 2, 4, 6...): Render text
      if (pageData.text) {
        await this.renderTextPage(page, pageData, layout);
      } else if (pageData.imagePath) {
        // Fallback: if no text but has image, render text with a note
        console.warn(`⚠️ Alternating Layout: Expected text for even page ${pageIndex + 2}, but found image`);
        await this.renderTextPage(page, { ...pageData, text: "Image content - text expected for this page" }, layout);
      } else {
        // No content available
        await this.renderPlaceholderPage(page, `Page ${pageIndex + 2} - Text expected but no content available`, layout);
      }
    } else {
      // Odd pages (PDF pages 3, 5, 7...): Render image
      if (pageData.imagePath) {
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
    layout: LayoutJSON
  ): Promise<void> {
    if (!pageData.text || !pageData.style) return;

    const style = pageData.style as any;
    const font =
      this.fonts.get(style.fontFamily) || this.fonts.get("Helvetica")!;
    const fontSize = style.fontSize || 18;
    const margin = style.margin || { top: 50, bottom: 50, left: 50, right: 50 };

    const textWidth = page.getWidth() - margin.left - margin.right;
    const textHeight = page.getHeight() - margin.top - margin.bottom;

    const lines = this.wrapText(pageData.text, textWidth, font, fontSize);

    const totalTextHeight = lines.length * (fontSize + 4);
    let y = page.getHeight() - margin.top - (textHeight - totalTextHeight) / 2;

    for (const line of lines) {
      let x: number;

      switch (style.alignment) {
        case "left":
          x = margin.left;
          break;
        case "right":
          x =
            page.getWidth() -
            margin.right -
            font.widthOfTextAtSize(line, fontSize);
          break;
        case "center":
        default:
          x = (page.getWidth() - font.widthOfTextAtSize(line, fontSize)) / 2;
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
    if (!pageData.imagePath) return;

    try {
      // Read image file once and use buffer for processing
      const imageBuffer = fs.readFileSync(pageData.imagePath);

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

    let sharpImage = sharp(buffer)
      .resize(
        Math.round((options.width * options.resolution) / 72),
        Math.round((options.height * options.resolution) / 72),
        { fit: "inside", withoutEnlargement: false }
      )
      .png({ quality: 100 });

    if (options.colorProfile === "CMYK") {
      sharpImage = sharpImage.png({ quality: 100 });
    }

    return await sharpImage.toBuffer();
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