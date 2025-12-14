import { GoogleGenAI, Type, Schema } from "@google/genai";
import { TriviaQuestion, DailyVerse, PrayerPrompt } from "../types";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
const MODEL_NAME = 'gemini-2.5-flash';

// 1. Generate Trivia
export const fetchTriviaQuestion = async (): Promise<TriviaQuestion> => {
  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      question: { type: Type.STRING, description: "A multiple choice question about the Bible." },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "4 possible answers."
      },
      correctAnswerIndex: { type: Type.INTEGER, description: "The index (0-3) of the correct answer." },
      explanation: { type: Type.STRING, description: "A brief explanation of the correct answer." }
    },
    required: ["question", "options", "correctAnswerIndex", "explanation"],
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: "Generate a fun and interesting multiple-choice trivia question about the Bible. It can be about characters, events, or parables. Make it suitable for a general audience.",
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.8,
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");
    return JSON.parse(text) as TriviaQuestion;
  } catch (error) {
    console.error("Trivia Gen Error:", error);
    // Fallback in case of API error
    return {
      question: "Who built the Ark?",
      options: ["Moses", "Noah", "David", "Peter"],
      correctAnswerIndex: 1,
      explanation: "God commanded Noah to build the Ark to save his family and the animals from the flood."
    };
  }
};

// 2. Generate Verse of the Moment
export const fetchVerse = async (): Promise<DailyVerse> => {
  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      reference: { type: Type.STRING, description: "Book Chapter:Verse (e.g. John 3:16)" },
      text: { type: Type.STRING, description: "The scripture text." },
      reflection: { type: Type.STRING, description: "A short, encouraging 1-sentence reflection on the verse." }
    },
    required: ["reference", "text", "reflection"],
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: "Provide an encouraging, uplifting Bible verse. Include a very brief, warm reflection to help the player feel closer to God.",
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.9,
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");
    return JSON.parse(text) as DailyVerse;
  } catch (error) {
    console.error("Verse Gen Error:", error);
    return {
      reference: "Psalm 23:1",
      text: "The Lord is my shepherd; I shall not want.",
      reflection: "Rest in the assurance that God provides for all your needs."
    };
  }
};

// 3. Generate Prayer Prompt
export const fetchPrayerPrompt = async (): Promise<PrayerPrompt> => {
  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      topic: { type: Type.STRING, description: "One word topic (e.g. Gratitude, Peace, Family)" },
      prompt: { type: Type.STRING, description: "A gentle sentence prompt to start a prayer or reflection." }
    },
    required: ["topic", "prompt"],
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: "Generate a simple, gentle prayer prompt to help someone talk to Jesus. It should be open-ended and personal.",
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.8,
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");
    return JSON.parse(text) as PrayerPrompt;
  } catch (error) {
    console.error("Prayer Gen Error:", error);
    return {
      topic: "Gratitude",
      prompt: "Take a moment to thank Jesus for one small joy you experienced today..."
    };
  }
};