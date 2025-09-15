import { createWorkflow, createStep } from "../inngest";
import { z } from "zod";
import { RuntimeContext } from "@mastra/core/di";

import { webScraperTool } from "../tools/webScraper";
import { persianTranslatorTool } from "../tools/persianTranslator";
import { telegramPosterTool } from "../tools/telegramPoster";

const runtimeContext = new RuntimeContext();

// Step 1: Fetch content from provided URLs
const fetchContentStep = createStep({
  id: "fetch-content-step",
  description: "Fetches content from specified URLs for translation",
  inputSchema: z.object({
    urls: z.array(z.string().url()).default([
      "https://www.qudra.com/blog",
      "https://news.ycombinator.com",
      "https://techcrunch.com",
    ]).describe("List of URLs to scrape for content"),
  }),
  outputSchema: z.object({
    fetchedContent: z.array(z.object({
      url: z.string(),
      title: z.string(),
      description: z.string(),
      content: z.string(),
      originalLength: z.number(),
    })),
  }),

  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    const urls = inputData.urls || [
      "https://www.qudra.com/blog",
      "https://news.ycombinator.com",
      "https://techcrunch.com",
    ];
    
    logger?.info("🔧 [FetchContent] Starting content fetching from URLs", { urls });
    
    const fetchedContent = [];
    
    for (const url of urls) {
      try {
        logger?.info("📝 [FetchContent] Fetching content from:", { url });
        
        const result = await webScraperTool.execute({
          context: { url },
          runtimeContext,
          mastra,
          tracingContext: {},
        });
        
        fetchedContent.push(result);
        logger?.info("✅ [FetchContent] Successfully fetched content", { 
          url: result.url, 
          title: result.title 
        });
        
      } catch (error) {
        logger?.error("❌ [FetchContent] Failed to fetch content from URL", { 
          url, 
          error: error instanceof Error ? error.message : String(error) 
        });
        // Continue with other URLs even if one fails
      }
    }
    
    logger?.info("✅ [FetchContent] Content fetching completed", { 
      totalFetched: fetchedContent.length,
      totalUrls: urls.length 
    });
    
    return { fetchedContent };
  },
});

// Step 2: Translate content to Persian
const translateContentStep = createStep({
  id: "translate-content-step",
  description: "Translates fetched content to fluent Persian",
  inputSchema: z.object({
    fetchedContent: z.array(z.object({
      url: z.string(),
      title: z.string(),
      description: z.string(),
      content: z.string(),
      originalLength: z.number(),
    })),
  }),
  outputSchema: z.object({
    translatedContent: z.array(z.object({
      originalTitle: z.string(),
      originalContent: z.string(),
      translatedTitle: z.string(),
      translatedContent: z.string(),
      summary: z.string(),
      sourceUrl: z.string(),
    })),
  }),

  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    const { fetchedContent } = inputData;
    
    logger?.info("🔧 [TranslateContent] Starting translation process", { 
      contentCount: fetchedContent.length 
    });
    
    const translatedContent = [];
    
    for (const content of fetchedContent) {
      try {
        logger?.info("📝 [TranslateContent] Translating content:", { 
          title: content.title,
          url: content.url 
        });
        
        const result = await persianTranslatorTool.execute({
          context: {
            title: content.title,
            content: content.content,
            url: content.url,
          },
          runtimeContext,
          mastra,
          tracingContext: {},
        });
        
        translatedContent.push(result);
        logger?.info("✅ [TranslateContent] Successfully translated content", { 
          originalTitle: result.originalTitle,
          translatedTitle: result.translatedTitle 
        });
        
      } catch (error) {
        logger?.error("❌ [TranslateContent] Failed to translate content", { 
          title: content.title,
          url: content.url,
          error: error instanceof Error ? error.message : String(error) 
        });
        // Continue with other content even if one fails
      }
    }
    
    logger?.info("✅ [TranslateContent] Translation process completed", { 
      totalTranslated: translatedContent.length,
      totalContent: fetchedContent.length 
    });
    
    return { translatedContent };
  },
});

// Step 3: Post to Telegram
const postToTelegramStep = createStep({
  id: "post-to-telegram-step",
  description: "Posts translated content to Telegram channel",
  inputSchema: z.object({
    translatedContent: z.array(z.object({
      originalTitle: z.string(),
      originalContent: z.string(),
      translatedTitle: z.string(),
      translatedContent: z.string(),
      summary: z.string(),
      sourceUrl: z.string(),
    })),
    telegramChatId: z.string().default("@your_channel").describe("Telegram channel ID or username"),
  }),
  outputSchema: z.object({
    postsCreated: z.number(),
    successfulPosts: z.array(z.object({
      title: z.string(),
      messageId: z.number().optional(),
      sentAt: z.string(),
    })),
    failedPosts: z.array(z.object({
      title: z.string(),
      error: z.string(),
    })),
  }),

  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    const { translatedContent, telegramChatId } = inputData;
    
    logger?.info("🔧 [PostToTelegram] Starting to post content to Telegram", { 
      contentCount: translatedContent.length,
      chatId: telegramChatId 
    });
    
    const successfulPosts = [];
    const failedPosts = [];
    
    for (const content of translatedContent) {
      try {
        logger?.info("📝 [PostToTelegram] Posting content:", { 
          title: content.translatedTitle 
        });
        
        const result = await telegramPosterTool.execute({
          context: {
            chatId: telegramChatId,
            title: content.translatedTitle,
            content: content.translatedContent,
            summary: content.summary,
            sourceUrl: content.sourceUrl,
          },
          runtimeContext,
          mastra,
          tracingContext: {},
        });
        
        if (result.success) {
          successfulPosts.push({
            title: content.translatedTitle,
            messageId: result.messageId,
            sentAt: result.sentAt,
          });
          logger?.info("✅ [PostToTelegram] Successfully posted to Telegram", { 
            title: content.translatedTitle,
            messageId: result.messageId 
          });
        }
        
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        failedPosts.push({
          title: content.translatedTitle,
          error: errorMsg,
        });
        logger?.error("❌ [PostToTelegram] Failed to post content", { 
          title: content.translatedTitle,
          error: errorMsg 
        });
      }
    }
    
    logger?.info("✅ [PostToTelegram] Posting process completed", { 
      totalPosts: translatedContent.length,
      successfulPosts: successfulPosts.length,
      failedPosts: failedPosts.length 
    });
    
    return {
      postsCreated: successfulPosts.length,
      successfulPosts,
      failedPosts,
    };
  },
});

// Step 4: Aggregate results and create final summary
const aggregateResultsStep = createStep({
  id: "aggregate-results-step",
  description: "Aggregates all workflow results and creates final summary",
  inputSchema: z.object({
    postsCreated: z.number(),
    successfulPosts: z.array(z.object({
      title: z.string(),
      messageId: z.number().optional(),
      sentAt: z.string(),
    })),
    failedPosts: z.array(z.object({
      title: z.string(),
      error: z.string(),
    })),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    contentFetched: z.number(),
    contentTranslated: z.number(),
    postsCreated: z.number(),
    summary: z.string(),
  }),

  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    const { postsCreated, successfulPosts, failedPosts } = inputData;
    
    logger?.info("🔧 [AggregateResults] Creating final workflow summary", { 
      postsCreated,
      successfulPosts: successfulPosts.length,
      failedPosts: failedPosts.length 
    });
    
    // Calculate metrics
    const contentFetched = successfulPosts.length + failedPosts.length;
    const contentTranslated = contentFetched; // Assuming we attempt translation for all fetched content
    const success = postsCreated > 0;
    
    const summary = `Workflow completed - Fetched: ${contentFetched}, Translated: ${contentTranslated}, Posted: ${postsCreated}. ${failedPosts.length > 0 ? `${failedPosts.length} posts failed.` : 'All posts successful!'}`;
    
    logger?.info("✅ [AggregateResults] Final workflow summary created", { 
      success,
      contentFetched,
      contentTranslated,
      postsCreated,
      summary 
    });
    
    return {
      success,
      contentFetched,
      contentTranslated,
      postsCreated,
      summary,
    };
  },
});

export const dailyContentTranslationWorkflow = createWorkflow({
  id: "daily-content-translation-workflow",
  description: "Daily automation to fetch, translate, and post popular content to Telegram in Persian",
  inputSchema: z.object({}), // Empty for time-based workflows
  outputSchema: z.object({
    success: z.boolean(),
    contentFetched: z.number(),
    contentTranslated: z.number(),
    postsCreated: z.number(),
    summary: z.string(),
  }),
})
  .then(fetchContentStep)
  .then(translateContentStep)  
  .then(postToTelegramStep)
  .then(aggregateResultsStep)
  .commit();