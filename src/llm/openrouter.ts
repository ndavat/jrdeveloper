import https from 'https';
import { Config } from '../config';
import { logger } from '../utils/logger';

export interface ChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface ChatOptions {
    temperature?: number;
    maxTokens?: number;
    model?: string;
}

export interface ChatResponse {
    content: string;
    model: string;
    usage: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
}

export class OpenRouterClient {
    private apiKey: string;
    private model: string;
    private baseUrl: string;

    constructor(config: Config['openrouter']) {
        this.apiKey = config.apiKey;
        this.model = config.model;
        this.baseUrl = config.baseUrl;
    }

    async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<ChatResponse> {
        const body = JSON.stringify({
            model: options.model || this.model,
            messages,
            temperature: options.temperature ?? 0.7,
            max_tokens: options.maxTokens ?? 4096,
        });

        const response = await this.makeRequest('/chat/completions', body);

        if (!response.choices || response.choices.length === 0) {
            throw new Error('No response from OpenRouter API');
        }

        const choice = response.choices[0];
        const usage = response.usage || {};

        return {
            content: choice.message?.content || '',
            model: response.model || options.model || this.model,
            usage: {
                promptTokens: usage.prompt_tokens || 0,
                completionTokens: usage.completion_tokens || 0,
                totalTokens: usage.total_tokens || 0,
            },
        };
    }

    async analyze(workItemText: string): Promise<string> {
        const messages: ChatMessage[] = [
            {
                role: 'system',
                content: 'You are an expert software developer assistant that analyzes work items and provides clear, actionable summaries.',
            },
            { role: 'user', content: workItemText },
        ];

        const response = await this.chat(messages, { temperature: 0.3 });
        logger.dim(`Model used: ${response.model} | Tokens: ${response.usage.totalTokens}`);
        return response.content;
    }

    async plan(prompt: string): Promise<string> {
        const messages: ChatMessage[] = [
            {
                role: 'system',
                content: 'You are an expert software developer that creates detailed, actionable implementation plans. Be specific about file paths, code changes, and testing strategies.',
            },
            { role: 'user', content: prompt },
        ];

        const response = await this.chat(messages, { temperature: 0.4, maxTokens: 8192 });
        logger.dim(`Model used: ${response.model} | Tokens: ${response.usage.totalTokens}`);
        return response.content;
    }

    async execute(prompt: string): Promise<string> {
        const messages: ChatMessage[] = [
            {
                role: 'system',
                content: 'You are an expert software developer. Generate precise, production-quality code. Return only the code in a fenced code block — no commentary.',
            },
            { role: 'user', content: prompt },
        ];

        const response = await this.chat(messages, { temperature: 0.2, maxTokens: 8192 });
        logger.dim(`Model used: ${response.model} | Tokens: ${response.usage.totalTokens}`);
        return response.content;
    }

    async debug(prompt: string): Promise<string> {
        const messages: ChatMessage[] = [
            {
                role: 'system',
                content: 'You are an expert software debugger. Analyze errors, identify root causes, and provide concise fixes.',
            },
            { role: 'user', content: prompt },
        ];

        const response = await this.chat(messages, { temperature: 0.3 });
        logger.dim(`Model used: ${response.model} | Tokens: ${response.usage.totalTokens}`);
        return response.content;
    }

    async testConnection(): Promise<boolean> {
        try {
            const response = await this.chat(
                [{ role: 'user', content: 'Reply with exactly: OK' }],
                { maxTokens: 10, temperature: 0 }
            );
            logger.success(`OpenRouter connected — routed to model: ${response.model}`);
            return true;
        } catch (err: any) {
            logger.error(`OpenRouter connection failed: ${err.message}`);
            return false;
        }
    }

    private makeRequest(endpoint: string, body: string): Promise<any> {
        return new Promise((resolve, reject) => {
            const url = new URL(`${this.baseUrl}${endpoint}`);

            const options = {
                hostname: url.hostname,
                port: 443,
                path: url.pathname,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                    'HTTP-Referer': 'https://github.com/jrdeveloper',
                    'X-Title': 'JR Developer',
                    'Content-Length': Buffer.byteLength(body),
                },
            };

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', (chunk) => (data += chunk));
                res.on('end', () => {
                    try {
                        const parsed = JSON.parse(data);
                        if (res.statusCode && res.statusCode >= 400) {
                            reject(new Error(
                                `OpenRouter API error (${res.statusCode}): ${parsed.error?.message || data}`
                            ));
                            return;
                        }
                        resolve(parsed);
                    } catch {
                        reject(new Error(`Failed to parse OpenRouter response: ${data}`));
                    }
                });
            });

            req.on('error', (err) => reject(new Error(`OpenRouter request failed: ${err.message}`)));
            req.setTimeout(120000, () => {
                req.destroy();
                reject(new Error('OpenRouter request timed out (120s)'));
            });
            req.write(body);
            req.end();
        });
    }
}
