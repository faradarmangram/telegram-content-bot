import { createTool } from "@mastra/core/tools";
import type { IMastraLogger } from "@mastra/core/logger";
import { z } from "zod";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";

const openai = createOpenAI({
  baseURL: process.env.OPENAI_BASE_URL || undefined,
  apiKey: process.env.OPENAI_API_KEY,
});

const translateToPersian = async ({
  title,
  content,
  url,
  logger,
}: {
  title: string;
  content: string;
  url: string;
  logger?: IMastraLogger;
}) => {
  logger?.info("🔧 [PersianTranslator] Starting translation to Persian", { 
    title,
    contentLength: content.length,
    url 
  });

  // Retry logic for rate limits and temporary failures
  let attempt = 0;
  const maxAttempts = 3;
  const baseDelay = 2000; // 2 seconds
  
  while (attempt < maxAttempts) {
    try {
      attempt++;
      logger?.info(`📝 [PersianTranslator] Translation attempt ${attempt}/${maxAttempts}`);
      
      const prompt = `شما یک مترجم حرفه‌ای هستید که متخصص در ترجمه محتوای انگلیسی به فارسی روان و طبیعی می‌باشید.

لطفاً عنوان و متن زیر را به فارسی ترجمه کنید:

عنوان: ${title}

متن: ${content}

منبع: ${url}

راهنمای ترجمه:
- ترجمه باید روان و طبیعی باشد
- از واژگان فارسی استاندار استفاده کنید
- معنا و مفهوم اصلی را حفظ کنید
- اگر اصطلاحات تخصصی وجود دارد، آنها را توضیح دهید
- ساختار جملات را به شیوه فارسی تطبیق دهید

پاسخ خود را در قالب JSON زیر ارائه دهید:
{
  "translatedTitle": "عنوان ترجمه شده",
  "translatedContent": "متن ترجمه شده",
  "summary": "خلاصه کوتاه از محتوا (حداکثر 2 جمله)"
}`;

      const result = await generateText({
        model: openai("gpt-4o-mini"),
        prompt,
        temperature: 0.3,
      });


      logger?.info("📝 [PersianTranslator] Translation completed", { 
        resultLength: result.text.length 
      });

      // Parse JSON response
      let parsedResult;
      try {
        // Extract JSON from the response (in case there's additional text)
        const jsonMatch = result.text.match(/\{[\s\S]*\}/);
        const jsonStr = jsonMatch ? jsonMatch[0] : result.text;
        parsedResult = JSON.parse(jsonStr);
      } catch (parseError) {
        logger?.warn("⚠️ [PersianTranslator] Failed to parse JSON, using raw response", { parseError });
        // Fallback: treat the whole response as translated content
        parsedResult = {
          translatedTitle: title + " (ترجمه شده)",
          translatedContent: result.text,
          summary: "خلاصه‌ای از محتوا در دسترس نیست"
        };
      }

      logger?.info("✅ [PersianTranslator] Translation successfully processed", { 
        translatedTitle: parsedResult.translatedTitle,
        summaryLength: parsedResult.summary?.length || 0
      });

      return {
        originalTitle: title,
        originalContent: content,
        translatedTitle: parsedResult.translatedTitle || title,
        translatedContent: parsedResult.translatedContent || result.text,
        summary: parsedResult.summary || "خلاصه‌ای در دسترس نیست",
        sourceUrl: url,
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isRateLimit = errorMessage.toLowerCase().includes('rate') || 
                         errorMessage.toLowerCase().includes('quota') ||
                         errorMessage.toLowerCase().includes('limit');
      
      logger?.error(`❌ [PersianTranslator] Translation attempt ${attempt} failed:`, { 
        error: errorMessage,
        isRateLimit,
        attemptsRemaining: maxAttempts - attempt
      });
      
      if (isRateLimit && attempt < maxAttempts) {
        const delay = baseDelay * Math.pow(2, attempt - 1); // Exponential backoff
        logger?.info(`⏳ [PersianTranslator] Rate limit hit, waiting ${delay}ms before retry`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue; // Retry
      }
      
      if (attempt >= maxAttempts) {
        throw new Error(`Failed to translate content after ${maxAttempts} attempts: ${errorMessage}`);
      }
      
      // For non-rate-limit errors, don't retry
      throw new Error(`Failed to translate content: ${errorMessage}`);
    }
  }
  
  // This should never be reached
  throw new Error('Translation failed unexpectedly');
};

export const persianTranslatorTool = createTool({
  id: "persian-translator-tool",
  description: "Translates English content to fluent and natural Persian using AI",
  inputSchema: z.object({
    title: z.string().describe("The title of the content to translate"),
    content: z.string().describe("The main content text to translate"),
    url: z.string().describe("The source URL of the content"),
  }),
  outputSchema: z.object({
    originalTitle: z.string(),
    originalContent: z.string(),
    translatedTitle: z.string(),
    translatedContent: z.string(),
    summary: z.string(),
    sourceUrl: z.string(),
  }),
  execute: async ({ context: { title, content, url }, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [PersianTranslator] Tool execution started", { title, url });
    
    const result = await translateToPersian({ title, content, url, logger });
    
    logger?.info("✅ [PersianTranslator] Tool execution completed successfully", { 
      translatedTitle: result.translatedTitle 
    });
    
    return result;
  },
});