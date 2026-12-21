import { GoogleGenAI } from '@google/genai';

/**
 * Shared server-side Gemini client using the free-tier default model (`gemini-helium`)
 * via the modern Interactions API (`ai.interactions.create`).
 */
export const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export const SOLVER_MODEL = 'gemini-helium';
