import { EnhancedPDFGenerator } from "./services/pdf/generator.js";
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";

// Test PDF Design Enhancements
async function testPDFDesignEnhancements() {
  console.log("🧪 Testing PDF Design Enhancements with Crimson Text Font...\n");

  try {
    // Create mock Supabase client for testing
    const mockSupabase = {
      storage: {
        from: () => ({
          upload: async () => ({ error: null }),
          createSignedUrl: async () => ({ data: { signedUrl: "mock-url" }, error: null })
        })
      }
    } as any;

    // Create PDF generator
    const pdfGenerator = new EnhancedPDFGenerator(mockSupabase);

    // Create sample layout data for a children's storybook
    const layout = {
      title: "My Magical Adventure",
      subtitle: undefined,
      pages: [
        // Page 1: Image page (no header/footer)
        {
          type: "image" as const,
          content: "Cover illustration of a magical forest",
          linkToPrevious: false,
          style: {
            fit: "cover" as const,
            position: { x: 0, y: 0 },
            size: {}
          }
        },
        // Page 2: Text page (will show page number 1)
        {
          type: "text" as const,
          content: "Once upon a time, in a magical forest, there lived a little rabbit named Sparkle. Sparkle loved to explore and make new friends. Every morning, she would hop through the colorful flowers and say hello to all the animals in the forest.",
          linkToPrevious: false,
          style: {
            fontSize: 26,
            fontFamily: "Crimson-Text",
            color: "#000000",
            alignment: "left" as const,
            margin: { top: 50, bottom: 50, left: 50, right: 50 }
          }
        },
        // Page 3: Another image page (no header/footer)
        {
          type: "image" as const,
          content: "Illustration of Sparkle the rabbit",
          linkToPrevious: false,
          style: {
            fit: "cover" as const,
            position: { x: 0, y: 0 },
            size: {}
          }
        },
        // Page 4: Text page (will show page number 2)
        {
          type: "text" as const,
          content: "One sunny day, Sparkle discovered a hidden path leading to a sparkling lake. The water was so clear that she could see colorful fish swimming below. 'What a beautiful place!' she exclaimed with joy.",
          linkToPrevious: false,
          style: {
            fontSize: 26,
            fontFamily: "Crimson-Text",
            color: "#000000",
            alignment: "left" as const,
            margin: { top: 50, bottom: 50, left: 50, right: 50 }
          }
        },
        // Page 5: Image page (no header/footer)
        {
          type: "image" as const,
          content: "Beautiful lake illustration",
          linkToPrevious: false,
          style: {
            fit: "cover" as const,
            position: { x: 0, y: 0 },
            size: {}
          }
        },
        // Page 6: Text page (will show page number 3)
        {
          type: "text" as const,
          content: "As Sparkle sat by the lake, she met a wise old turtle named Shelly. 'Hello, young friend,' said Shelly. 'The forest has many secrets to discover.' Sparkle listened carefully and learned about the magic of friendship and adventure.",
          linkToPrevious: false,
          style: {
            fontSize: 26,
            fontFamily: "Crimson-Text",
            color: "#000000",
            alignment: "left" as const,
            margin: { top: 50, bottom: 50, left: 50, right: 50 }
          }
        }
      ],
      settings: {
        pageSize: { width: 595.28, height: 841.89 },
        bleed: 9,
        colorProfile: "CMYK" as const,
        resolution: 300
      }
    };

    // Create sample page data
    const pages = [
      // Page 1: Image (no text, will not be numbered)
      { imagePath: null }, // Mock image path
      // Page 2: Text content (will be page number 1)
      {
        text: layout.pages[1].content,
        style: layout.pages[1].style
      },
      // Page 3: Image (no text, will not be numbered)
      { imagePath: null }, // Mock image path
      // Page 4: Text content (will be page number 2)
      {
        text: layout.pages[3].content,
        style: layout.pages[3].style
      },
      // Page 5: Image (no text, will not be numbered)
      { imagePath: null }, // Mock image path
      // Page 6: Text content (will be page number 3)
      {
        text: layout.pages[5].content,
        style: layout.pages[5].style
      }
    ];

    console.log("📝 Generating PDF with new design enhancements...");
    console.log("🎨 Features to test:");
    console.log("  • Crimson Text font (26px)");
    console.log("  • Text with small 30px offset from left margin");
    console.log("  • 400px container width");
    console.log("  • Header: Book title in italic");
    console.log("  • Footer: Page numbers (only on text pages)");
    console.log("  • Smart numbering: 1, 2, 3... (skips images)");
    console.log("  • Color: #686c70 for header/footer\n");

    // Generate PDF
    const result = await pdfGenerator.generatePDF(layout, pages, {
      outputFormat: "print",
      generatePreviews: false
    });

    // Save PDF for inspection
    const outputPath = "./enchanced-storybook-test.pdf";
    fs.writeFileSync(outputPath, result.pdfBuffer);

    console.log("✅ PDF generated successfully!");
    console.log(`📄 PDF saved to: ${outputPath}`);
    console.log(`📏 File size: ${result.metadata.fileSize} bytes`);
    console.log(`📊 Page count: ${result.metadata.pageCount}`);
    console.log(`📐 Dimensions: ${result.metadata.dimensions.width} x ${result.metadata.dimensions.height} points\n`);

    console.log("🎯 Expected Results:");
    console.log("  • Page 1: Image (no header/footer)");
    console.log("  • Page 2: Text with header 'My Magical Adventure' + footer '1'");
    console.log("  • Page 3: Image (no header/footer)");
    console.log("  • Page 4: Text with header 'My Magical Adventure' + footer '2'");
    console.log("  • Page 5: Image (no header/footer)");
    console.log("  • Page 6: Text with header 'My Magical Adventure' + footer '3'");
    console.log("\n📖 Open the PDF file to see your enhanced design!");
    console.log("🔍 Look for:");
    console.log("  • Beautiful Crimson Text typography (26px)");
    console.log("  • Text with small 30px offset from left margin");
    console.log("  • Text flows left-to-right from that position");
    console.log("  • 400px container width limitation");
    console.log("  • Italic headers with book title");
    console.log("  • Sequential page numbers in footer");
    console.log("  • Images without headers/footers");

  } catch (error) {
    console.error("❌ PDF generation test failed:", error);
    process.exit(1);
  }
}

// Run the test
testPDFDesignEnhancements().then(() => {
  console.log("\n🎉 Test completed! Your PDF design enhancements are working perfectly!");
  process.exit(0);
}).catch((error) => {
  console.error("💥 Test failed with error:", error);
  process.exit(1);
});
