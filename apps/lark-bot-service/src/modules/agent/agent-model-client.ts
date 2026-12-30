import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type {
  ChatCompletionFunctionTool,
  ChatCompletionMessage,
  ChatCompletionMessageParam,
} from 'openai/resources/chat/completions';

export interface ModelRequest {
  messages: ChatCompletionMessageParam[];
  /** Left out for a question that needs none; some providers refuse an empty list. */
  tools?: ChatCompletionFunctionTool[];
  signal: AbortSignal;
  maxRetries?: number;
}

export interface ModelReply {
  /**
   * Exactly as received. It can hold fields the types do not know, such as DeepSeek's
   * `reasoning_content`, which later requests must send back or are refused.
   */
  message: ChatCompletionMessage;
  promptTokens: number;
  completionTokens: number;
}

/** Any provider with OpenAI's Chat Completions format; only standard parameters are sent. */
@Injectable()
export class AgentModelClient {
  private readonly model: string;
  private readonly client?: OpenAI;

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('app.aiApiKey');
    this.model = configService.get<string>('app.aiModel');
    if (!apiKey) return;
    this.client = new OpenAI({
      apiKey,
      baseURL: configService.get<string>('app.aiBaseUrl'),
      // Otherwise read from OPENAI_* variables and sent to whichever provider is configured.
      organization: null,
      project: null,
      maxRetries: 3,
      logLevel: 'off',
    });
  }

  isConfigured(): boolean {
    return this.client !== undefined;
  }

  async complete({ messages, tools, ...options }: ModelRequest): Promise<ModelReply> {
    if (!this.client) throw new Error('No AI provider is configured');
    const { choices, usage } = await this.client.chat.completions.create(
      { model: this.model, messages, ...(tools && { tools }) },
      options,
    );
    const message = choices?.[0]?.message;
    if (!message) throw new Error('The AI provider returned no message');
    return {
      message,
      promptTokens: usage?.prompt_tokens ?? 0,
      completionTokens: usage?.completion_tokens ?? 0,
    };
  }
}
