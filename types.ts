
// Game Resources
export interface Resources {
  sunlight: number; // Earned via Trivia
  water: number;    // Earned via Reflection/Prayer
  seeds: number;    // Earned via Verses
}

// Plant Types
export enum PlantStage {
  SEED = 0,
  SPROUT = 1,
  BLOOM = 2,
  // MATURE removed/merged into BLOOM with levels, or kept for legacy/wither logic
  WITHERED = 4
}

export interface Plant {
  id: string;
  type: 'joy' | 'peace' | 'love' | 'patience' | 'faith' | 'kindness' | 'gentleness' | 'hope';
  stage: PlantStage;
  bloomLevel: number; // 0 for Seed/Sprout, 1-3 for Bloom stages
  x: number; // Position for visual rendering
  y: number;
  variant: number; // 0-5
  decoration: 'none' | 'sparkles' | 'glow' | 'butterflies';
  lastWatered: number; // Timestamp of last interaction
  plantedAt: number; // Timestamp when planted
  interactions: number; // Number of times watered/nurtured
}

export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Legendary' | 'Divine';

export interface CollectedPlant {
  id: string;
  type: Plant['type'];
  variant: number;
  decoration: Plant['decoration'];
  rarity: Rarity;
  harvestedAt: number;
  lifespan: number; // ms duration from planted to harvested
  interactions: number;
  bloomLevel: number; // To preserve size in collection if needed (though usually harvested at max)
}

// Stats & Achievements
export interface GameStats {
  totalPlanted: number;
  totalMature: number;
  totalHarvested: number;
  prayerCount: number;
  triviaCount: number;
  verseCount: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  condition: (stats: GameStats) => boolean;
}

// API Response Types
export interface TriviaQuestion {
  question: string;
  options: string[];
  correctAnswerIndex: number; // 0-3
  explanation: string;
}

export interface DailyVerse {
  reference: string;
  text: string;
  reflection: string;
}

export interface PrayerPrompt {
  topic: string;
  prompt: string;
}

// Activity Types
export type ActivityType = 'TRIVIA' | 'VERSE' | 'PRAYER' | 'ACHIEVEMENTS' | 'GIFTS' | 'SETTINGS' | 'READER' | 'COLLECTION' | 'NONE';
