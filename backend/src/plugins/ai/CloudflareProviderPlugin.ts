import OpenAI from 'openai';
import { z, ZodType } from 'zod';
import {
  IAIProviderPlugin,
  logAIUsage,
  parseAndValidateAIResponse,
  withAIRetry,
} from '../contracts/IAIProviderPlugin';
import type { AIProviderOptions } from './GroqProviderPlugin';

export class CloudflareProviderPlugin implements IAIProviderPlugin {
  private readonly client: OpenAI | null;
  private readonly maxRetries: number;
  private readonly maxOutputTokens: number;

  constructor(
    private readonly accountId: string | undefined,
    private readonly apiToken: string | undefined,
    private readonly model: string,
    options?: AIProviderOptions,
  ) {
    this.client =
      accountId && apiToken
        ? new OpenAI({
            apiKey: apiToken,
            baseURL: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,
            timeout: 60_000,
          })
        : null;
    this.maxRetries = options?.maxRetries ?? 3;
    this.maxOutputTokens = options?.maxOutputTokens ?? 4096;
  }

  public getProviderName(): string {
    return 'cloudflare';
  }

  public async generateStructuredJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<T> {
    if (!this.client || !this.accountId || !this.apiToken) {
      throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required');
    }

    const client = this.client;
    // Workers AI Llama json_object mode frequently emits empty `{"results":[]}` or extra keys on
    // array schemas, so prompt for raw JSON directly and extract the JSON object payload.
    const response = await withAIRetry(
      () =>
        client.chat.completions.create({
          model: this.model,
          temperature: 0.1,
          max_tokens: this.maxOutputTokens,
          messages: [
            {
              role: 'system',
              content: `${systemPrompt}\n\nIMPORTANT: Output ONLY a valid raw JSON object with no markdown fences or extra text.`,
            },
            { role: 'user', content: userPrompt },
          ],
        }),
      this.getProviderName(),
      this.maxRetries,
    );

    const raw = response.choices[0]?.message?.content ?? '';
    logAIUsage(this.getProviderName(), this.model, {
      finishReason: response.choices[0]?.finish_reason,
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
      totalTokens: response.usage?.total_tokens,
    });

    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    const content =
      firstBrace !== -1 && lastBrace > firstBrace ? raw.slice(firstBrace, lastBrace + 1) : raw;

    if (!content) {
      throw new Error('Cloudflare Workers AI returned an empty response');
    }

    return parseAndValidateAIResponse(content, schema);
  }
}
