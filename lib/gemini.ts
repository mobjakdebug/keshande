import { GoogleGenAI } from '@google/genai';

/**
 * Shared server-side Gemini client using the free-tier default model (`gemini-helium`)
 * via the modern Interactions API (`ai.interactions.create`).
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export const SOLVER_MODEL = 'gemini-helium';
