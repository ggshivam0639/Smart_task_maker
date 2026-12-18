import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { createOpenAiProvider } from './openai.provider.js';
import { createStubProvider } from './stub.provider.js';

export function getProvider() {
  if (env.AI_PROVIDER === 'openai-compatible') {
    return createOpenAiProvider({
      baseUrl: env.AI_BASE_URL,
      apiKey: env.AI_API_KEY,
      model: env.AI_MODEL,
      reasoningEffort: env.AI_REASONING_EFFORT,
    });
  }
  return createStubProvider();
}

/** Safe provider metadata for the authenticated UI. Never includes the API key or base URL. */
export function providerStatus({
  provider = env.AI_PROVIDER,
  hasKey = Boolean(String(env.AI_API_KEY ?? '').trim()),
  model = env.AI_MODEL,
} = {}) {
  if (provider === 'openai-compatible' && hasKey) {
    return {
      provider,
      mode: 'live',
      live: true,
      model,
      missing: [],
      message: `Live AI is enabled through the server-side openai-compatible provider (${model}).`,
      setup: null,
    };
  }
  if (provider === 'openai-compatible') {
    return {
      provider,
      mode: 'unconfigured',
      live: false,
      model,
      missing: ['AI_API_KEY'],
      message: 'AI_PROVIDER is set to openai-compatible, but the server has no AI_API_KEY.',
      setup:
        'Add AI_API_KEY to server/.env (and optionally AI_BASE_URL and AI_MODEL), then restart the API.',
    };
  }
  return {
    provider: 'stub',
    mode: 'demo',
    live: false,
    model: null,
    missing: ['AI_PROVIDER=openai-compatible', 'AI_API_KEY'],
    message:
      'Demo mode: replies come from the built-in deterministic stub, not a live language model. Grammar correction and summarization are unavailable until a live provider is configured.',
    setup:
      'To enable live AI, set AI_PROVIDER=openai-compatible and AI_API_KEY in server/.env (optionally AI_BASE_URL and AI_MODEL), then restart the API.',
  };
}

export function getProviderStatus() {
  return providerStatus();
}

/**
 * Runs one provider call under a hard timeout. Provider errors never leak to the client:
 * timeouts become 504 AI_TIMEOUT, everything else 502 AI_UNAVAILABLE, except deliberate
 * ApiErrors (for example 503 AI_NOT_CONFIGURED).
 */
export async function callProvider(provider, request, timeoutMs = env.AI_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const result = await provider.complete({
      ...request,
      maxTokens: request.maxTokens ?? env.AI_MAX_OUTPUT_TOKENS,
      signal: controller.signal,
    });
    if (!result || typeof result.text !== 'string') {
      throw new Error('Provider returned no text');
    }
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) {
      throw new ApiError(504, 'AI_TIMEOUT', 'The assistant took too long to respond. Please try again.');
    }
    throw new ApiError(502, 'AI_UNAVAILABLE', 'The assistant is unavailable right now. Please try again.');
  } finally {
    clearTimeout(timer);
  }
}
