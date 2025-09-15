import { createTool } from "@mastra/core/tools";
import type { IMastraLogger } from "@mastra/core/logger";
import { z } from "zod";

const fetchWebContent = async ({
  url,
  logger,
}: {
  url: string;
  logger?: IMastraLogger;
}) => {
  logger?.info("🔧 [WebScraper] Starting to fetch content from URL:", { url });

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate",
        "Connection": "keep-alive",
      },
    });

    if (!response.ok) {
      logger?.error("❌ [WebScraper] HTTP error:", { 
        status: response.status, 
        statusText: response.statusText 
      });
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const html = await response.text();
    logger?.info("📝 [WebScraper] Successfully fetched HTML content", { 
      contentLength: html.length 
    });

    // Extract text content by removing HTML tags (basic extraction)
    const textContent = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '') // Remove scripts
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '') // Remove styles
      .replace(/<[^>]*>/g, ' ') // Remove HTML tags
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();

    // Extract title from HTML
    const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : "No Title";

    // Extract meta description
    const descriptionMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i);
    const description = descriptionMatch ? descriptionMatch[1].trim() : "";

    // Truncate content to reasonable length (first 2000 characters)
    const truncatedContent = textContent.length > 2000 
      ? textContent.substring(0, 2000) + "..." 
      : textContent;

    logger?.info("✅ [WebScraper] Content extraction completed", { 
      title,
      contentLength: truncatedContent.length,
      hasDescription: !!description
    });

    return {
      url,
      title,
      description,
      content: truncatedContent,
      originalLength: textContent.length,
    };

  } catch (error) {
    logger?.error("❌ [WebScraper] Error fetching content:", { error: error instanceof Error ? error.message : String(error) });
    throw new Error(`Failed to fetch content from ${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
};

export const webScraperTool = createTool({
  id: "web-scraper-tool",
  description: "Fetches and extracts text content from web pages for translation and sharing",
  inputSchema: z.object({
    url: z.string().url().describe("The URL of the webpage to scrape and extract content from"),
  }),
  outputSchema: z.object({
    url: z.string(),
    title: z.string(),
    description: z.string(),
    content: z.string(),
    originalLength: z.number(),
  }),
  execute: async ({ context: { url }, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [WebScraper] Tool execution started", { url });
    
    const result = await fetchWebContent({ url, logger });
    
    logger?.info("✅ [WebScraper] Tool execution completed successfully", { 
      url: result.url,
      title: result.title 
    });
    
    return result;
  },
});