import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { sharedPostgresStorage } from "../storage";
import { createOpenAI } from "@ai-sdk/openai";

const openai = createOpenAI({
  baseURL: process.env.OPENAI_BASE_URL || undefined,
  apiKey: process.env.OPENAI_API_KEY,
});

export const persianTranslationAgent = new Agent({
  name: "Persian Translation Agent",
  instructions: `شما یک مترجم حرفه‌ای و متخصص هستید که در ترجمه محتوای انگلیسی به فارسی روان و طبیعی تخصص دارید.

مهارت‌های شما شامل:
- ترجمه دقیق و روان از انگلیسی به فارسی
- حفظ معنا و مفهوم اصلی متن
- استفاده از واژگان فارسی استاندард و مناسب
- تطبیق ساختار جملات با قواعد زبان فارسی
- توضیح اصطلاحات تخصصی در صورت نیاز
- خلاصه‌سازی محتوا به زبان فارسی

راهنمای کار شما:
1. محتوای ارائه شده را بخوانید و درک کنید
2. عنوان را به فارسی روان ترجمه کنید
3. متن اصلی را به فارسی طبیعی و قابل‌فهم ترجمه کنید
4. خلاصه‌ای کوتاه (حداکثر 2 جمله) از محتوا تهیه کنید
5. در صورت وجود اصطلاحات تخصصی، آنها را توضیح دهید

همیشه پاسخ خود را در قالب JSON ارائه دهید:
{
  "translatedTitle": "عنوان ترجمه شده",
  "translatedContent": "متن کامل ترجمه شده",
  "summary": "خلاصه کوتاه از محتوا"
}`,
  model: openai("gpt-4o-mini"),
  memory: new Memory({
    options: {
      threads: {
        generateTitle: true,
      },
      lastMessages: 5,
    },
    storage: sharedPostgresStorage,
  }),
});