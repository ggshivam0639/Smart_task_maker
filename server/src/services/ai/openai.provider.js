import { ApiError } from '../../utils/ApiError.js';

/**
 * Any OpenAI-style /chat/completions endpoint (OpenAI, OpenRouter, Groq, Ollama...).
 * The API key stays on the server and is never sent to the browser.
 */
export function createOpenAiProvider({ baseUrl, apiKey, model, reasoningEffort }) {
  return {
    name: 'openai-compatible',
    async complete({ system, messages, json, maxTokens, signal }) {
      if (!apiKey) {
        throw new ApiError(
          503,
          'AI_NOT_CONFIGURED',
          'The AI provider is not configured. Set AI_API_KEY on the server or use AI_PROVIDER=stub.',
        );
      }

      const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal,
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          messages: [{ role: 'system', content: system }, ...messages],
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
        }),
      });

      if (!response.ok) {
        // Upstream bodies can echo credentials or account details, so expose only safe guidance.
        const message =
          response.status === 401 || response.status === 403
            ? "The AI provider rejected the server's API key. Check AI_API_KEY on the server."
            : response.status === 404
              ? 'The AI provider endpoint or model was not found. Check AI_BASE_URL and AI_MODEL on the server.'
              : response.status === 429
                ? 'The AI provider is rate-limiting requests. Wait a moment and try again.'
                : `The AI provider is unavailable right now (HTTP ${response.status}). Please try again.`;
        throw new ApiError(502, 'AI_PROVIDER_ERROR', message);
      }

      const payload = await response.json();
      const text = payload?.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) {
        throw new Error('AI provider returned an empty response');
      }

      const usage = payload.usage ?? {};
      const promptTokens = Number(usage.prompt_tokens) || 0;
      const completionTokens = Number(usage.completion_tokens) || 0;
      return {
        text,
        usage: {
          promptTokens,
          completionTokens,
          totalTokens: Number(usage.total_tokens) || promptTokens + completionTokens,
        },
      };
    },
  };
}
