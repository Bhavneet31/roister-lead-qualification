import { GoogleGenAI } from '@google/genai';
import { z, ZodType } from 'zod';
import {
  IAIProviderPlugin,
  logAIUsage,
  parseAndValidateAIResponse,
  withAIRetry,
} from '../contracts/IAIProviderPlugin';

export interface GeminiProviderOptions {
  maxRetries?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  thinkingBudget?: number;
}

export class GeminiProviderPlugin implements IAIProviderPlugin {
  private readonly client: GoogleGenAI | null;
  private readonly maxRetries: number;
  private readonly maxOutputTokens: number;
  private readonly timeoutMs: number;
  private readonly thinkingBudget: number;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly model: string,
    options?: GeminiProviderOptions,
  ) {
    this.timeoutMs = options?.timeoutMs ?? 60_000;
    this.client = apiKey
      ? new GoogleGenAI({ apiKey, httpOptions: { timeout: this.timeoutMs } })
      : null;
    this.maxRetries = options?.maxRetries ?? 3;
    this.maxOutputTokens = options?.maxOutputTokens ?? 4096;
    this.thinkingBudget = options?.thinkingBudget ?? 0;
  }

  public getProviderName(): string {
    return 'gemini';
  }

  public async generateStructuredJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<T> {
    if (!this.client || !this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const client = this.client;
    const callModel = (includeThinkingConfig: boolean) =>
      withAIRetry(
        () =>
          client.models.generateContent({
            model: this.model,
            contents: userPrompt,
            config: {
              systemInstruction: systemPrompt,
              temperature: 0.1,
              maxOutputTokens: this.maxOutputTokens,
              responseMimeType: 'application/json',
              abortSignal: AbortSignal.timeout(this.timeoutMs),
              ...(includeThinkingConfig
                ? { thinkingConfig: { thinkingBudget: this.thinkingBudget } }
                : {}),
            },
          }),
        this.getProviderName(),
        this.maxRetries,
      );

    let response;
    try {
      response = await callModel(true);
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      const isThinkingUnsupported =
        msg.includes('thinking') &&
        (msg.includes('not supported') || msg.includes('invalid') || msg.includes('400'));
      if (!isThinkingUnsupported) {
        throw error;
      }
      console.warn('[AI:gemini] thinkingConfig rejected by model, retrying without thinkingConfig...');
      response = await callModel(false);
    }

    const text = response.text;
    logAIUsage(this.getProviderName(), this.model, {
      finishReason: response.candidates?.[0]?.finishReason,
      promptTokens: response.usageMetadata?.promptTokenCount,
      completionTokens: response.usageMetadata?.candidatesTokenCount,
      totalTokens: response.usageMetadata?.totalTokenCount,
    });
    if (!text) {
      throw new Error('Gemini returned an empty response');
    }

    return parseAndValidateAIResponse(text, schema);
  }
}
