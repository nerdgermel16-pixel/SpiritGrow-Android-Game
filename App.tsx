import React, { useState, useEffect, useRef } from 'react';
import { Garden } from './components/Garden';
import { SunIcon, WaterIcon, SeedIcon, CrossIcon, BookIcon, HeartIcon, FlameIcon, TrophyIcon, LockIcon, GiftIcon, SettingsIcon, BookOpenIcon, MicIcon, CollectionIcon, HarvestIcon } from './components/Icons';
import { MusicPlayer } from './components/MusicPlayer';
import { Resources, Plant, PlantStage, ActivityType, TriviaQuestion, DailyVerse, PrayerPrompt, GameStats, Achievement, CollectedPlant, Rarity } from './types';
import { fetchTriviaQuestion, fetchVerse, fetchPrayerPrompt } from './services/geminiService';
import { fetchRandomChapter, BibleChapter } from './services/bibleService';

// Initial States
const INITIAL_RESOURCES: Resources = { sunlight: 1, water: 1, seeds: 1 };
const WITHER_TIME_MS = 24 * 60 * 60 * 1000; // 24 Hours

const INITIAL_STATS: GameStats = {
    totalPlanted: 0,
    totalMature: 0,
    totalHarvested: 0,
    prayerCount: 0,
    triviaCount: 0,
    verseCount: 0
};

// ... (Achievement Definitions)
const ACHIEVEMENT_DEFINITIONS: Omit<Achievement, 'unlocked'>[] = [
    { id: 'first_seed', title: 'New Life', description: 'Plant your first seed.', icon: '🌱', condition: (s) => s.totalPlanted >= 1 },
    { id: 'green_thumb', title: 'Green Thumb', description: 'Plant 5 seeds.', icon: '🧤', condition: (s) => s.totalPlanted >= 5 },
    { id: 'first_bloom', title: 'First Bloom', description: 'Grow a plant to bloom.', icon: '🌹', condition: (s) => s.totalMature >= 1 }, // totalMature used as generic 'fully grown' tracker
    { id: 'master_gardener', title: 'Master Gardener', description: 'Fully bloom 5 plants.', icon: '👑', condition: (s) => s.totalMature >= 5 },
    { id: 'prayer_warrior', title: 'Prayer Warrior', description: 'Complete 3 prayer sessions.', icon: '🙏', condition: (s) => s.prayerCount >= 3 },
    { id: 'scholar', title: 'Biblical Scholar', description: 'Answer 3 trivia questions correctly.', icon: '📜', condition: (s) => s.triviaCount >= 3 },
    { id: 'faithful', title: 'Faithful Heart', description: 'Reflect on 3 verses.', icon: '❤️', condition: (s) => s.verseCount >= 3 },
    { id: 'first_harvest', title: 'Bountiful Harvest', description: 'Harvest your first plant.', icon: '🌾', condition: (s) => s.totalHarvested >= 1 },
    { id: 'master_harvester', title: 'Abundance', description: 'Harvest 10 plants.', icon: '🧺', condition: (s) => s.totalHarvested >= 10 },
];

export default function App() {
  const [resources, setResources] = useState<Resources>(INITIAL_RESOURCES);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [collection, setCollection] = useState<CollectedPlant[]>([]);
  
  // Streak State
  const [streak, setStreak] = useState(0);
  
  // Stats & Achievements (Persistent)
  const [stats, setStats] = useState<GameStats>(INITIAL_STATS);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  
  // Audio Settings
  const [musicVolume, setMusicVolume] = useState(0.3);
  const [sfxVolume, setSfxVolume] = useState(0.5);
  
  // Achievement Celebration Queue
  const [celebrationQueue, setCelebrationQueue] = useState<Achievement[]>([]);
  const [activeCelebration, setActiveCelebration] = useState<Achievement | null>(null);

  // Gift State
  const [giftMode, setGiftMode] = useState<'SEND' | 'RECEIVE'>('SEND');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [inputCode, setInputCode] = useState('');

  // Modal/Activity State
  const [currentActivity, setCurrentActivity] = useState<ActivityType>('NONE');
  const [inspectingPlant, setInspectingPlant] = useState<Plant | null>(null);
  const [justHarvested, setJustHarvested] = useState<CollectedPlant | null>(null);
  
  // Prayer Activity Specific State
  const [prayerMode, setPrayerMode] = useState<'SELECTION' | 'PROMPT' | 'CONFESSION'>('SELECTION');
  const [confessions, setConfessions] = useState<string[]>(['']);

  // Bible Reader State
  const [chapterData, setChapterData] = useState<BibleChapter | null>(null);
  const [readVerses, setReadVerses] = useState<Set<number>>(new Set());
  const [listeningVerse, setListeningVerse] = useState<number | null>(null);
  const recognitionRef = useRef<any>(null); // SpeechRecognition
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Content Data
  const [triviaData, setTriviaData] = useState<TriviaQuestion | null>(null);
  const [verseData, setVerseData] = useState<DailyVerse | null>(null);
  const [prayerData, setPrayerData] = useState<PrayerPrompt | null>(null);

  // Feedback State
  const [notification, setNotification] = useState<{msg: string, type: 'success' | 'info'} | null>(null);

  // Audio Context Ref
  const audioCtxRef = useRef<AudioContext | null>(null);

  // --- Handlers ---

  // Initialize Audio Context on Interaction
  const initAudio = () => {
    if (!audioCtxRef.current) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
            audioCtxRef.current = new AudioContextClass();
        }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume();
    }
  };

  const playSfx = (type: string) => {
      // Ensure audio context is ready
      initAudio();
      
      const ctx = audioCtxRef.current;
      if (!ctx) return;

      const masterGain = ctx.createGain();
      masterGain.gain.value = sfxVolume;
      masterGain.connect(ctx.destination);
      const t = ctx.currentTime;

      // Helper with soft attack/release envelope for subtlety
      const playTone = (freq: number, type: OscillatorType, startTime: number, duration: number, vol: number = 1) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, startTime);
          
          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(vol, startTime + 0.02); // 20ms Soft Attack
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration); // Smooth Decay
          
          osc.connect(gain);
          gain.connect(masterGain);
          
          osc.start(startTime);
          osc.stop(startTime + duration + 0.1);
      };

      switch (type) {
          case 'PLANT':
              const oscP = ctx.createOscillator();
              const gainP = ctx.createGain();
              oscP.frequency.setValueAtTime(150, t);
              oscP.frequency.exponentialRampToValueAtTime(40, t + 0.15);
              gainP.gain.setValueAtTime(0, t);
              gainP.gain.linearRampToValueAtTime(1, t + 0.01);
              gainP.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
              oscP.connect(gainP);
              gainP.connect(masterGain);
              oscP.start(t);
              oscP.stop(t + 0.2);
              break;

          case 'GROW':
              playTone(440, 'sine', t, 0.4, 0.4); 
              playTone(554, 'sine', t + 0.1, 0.4, 0.4); 
              playTone(659, 'sine', t + 0.2, 0.6, 0.4); 
              break;

          case 'TRIVIA_WIN':
              playTone(880, 'sine', t, 0.1, 0.5); 
              playTone(1760, 'sine', t + 0.1, 0.3, 0.3);
              break;

          case 'PRAYER_COMPLETE':
              playTone(261.63, 'triangle', t, 1.5, 0.2); 
              playTone(329.63, 'triangle', t + 0.05, 1.5, 0.2); 
              playTone(392.00, 'triangle', t + 0.1, 1.5, 0.2);
              break;

          case 'VERSE_COMPLETE':
              playTone(392.00, 'sine', t, 0.3, 0.3); 
              playTone(493.88, 'sine', t + 0.08, 0.3, 0.3); 
              playTone(587.33, 'sine', t + 0.16, 0.5, 0.3);
              break;

          case 'ACHIEVEMENT':
              playTone(523.25, 'triangle', t, 0.4, 0.3); 
              playTone(659.25, 'triangle', t + 0.15, 0.4, 0.3); 
              playTone(783.99, 'triangle', t + 0.3, 0.8, 0.3); 
              playTone(1046.50, 'sine', t + 0.45, 1.0, 0.2); 
              break;
          
          case 'HARVEST':
              playTone(392.00, 'sine', t, 0.5, 0.2); 
              playTone(523.25, 'sine', t + 0.1, 0.5, 0.2); 
              playTone(659.25, 'sine', t + 0.2, 0.5, 0.2); 
              playTone(1046.50, 'triangle', t + 0.3, 0.8, 0.1); 
              break;

          case 'CLICK':
              playTone(800, 'sine', t, 0.03, 0.05);
              break;

          case 'SUCCESS_GENERIC':
              playTone(880, 'sine', t, 0.3, 0.3);
              break;
              
          default:
              break;
      }
  };

  const showNotification = (msg: string, type: 'success' | 'info' = 'info') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  };

  // Load Data on Mount
  useEffect(() => {
    // 1. Streak
    const today = new Date().toDateString();
    const lastLogin = localStorage.getItem('spirit_last_login');
    const storedStreak = parseInt(localStorage.getItem('spirit_streak') || '0');
    
    // 2. Stats
    const storedStats = localStorage.getItem('spirit_stats');
    const loadedStats: GameStats = storedStats ? JSON.parse(storedStats) : INITIAL_STATS;
    setStats(loadedStats);

    // 3. Achievements
    const storedUnlocked = JSON.parse(localStorage.getItem('spirit_achievements') || '[]');
    const mergedAchievements = ACHIEVEMENT_DEFINITIONS.map(def => ({
        ...def,
        unlocked: storedUnlocked.includes(def.id)
    }));
    setAchievements(mergedAchievements);

    // 4. Collection
    const storedCollection = JSON.parse(localStorage.getItem('spirit_collection') || '[]');
    setCollection(storedCollection);

    // Streak Logic
    if (lastLogin === today) {
        setStreak(storedStreak);
        return;
    }

    let newStreak = 1;
    if (lastLogin) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        if (yesterday.toDateString() === lastLogin) {
            newStreak = storedStreak + 1;
        }
    }

    localStorage.setItem('spirit_last_login', today);
    localStorage.setItem('spirit_streak', newStreak.toString());
    setStreak(newStreak);

    if (newStreak > 1) {
        setResources(prev => ({ 
            sunlight: prev.sunlight + 1, 
            water: prev.water + 1, 
            seeds: prev.seeds + 1 
        }));
        showNotification(`Daily Streak: ${newStreak} Days! +1 Sun, +1 Water, +1 Seed`, 'success');
    } else {
         setResources(prev => ({ ...prev, seeds: prev.seeds + 1 }));
         showNotification(`Welcome! Daily Bonus: +1 Seed`, 'success');
    }
  }, []);

  // Celebration Queue Processor
  useEffect(() => {
    if (celebrationQueue.length > 0 && !activeCelebration) {
        const nextAch = celebrationQueue[0];
        setActiveCelebration(nextAch);
        setCelebrationQueue(prev => prev.slice(1));
    }
  }, [celebrationQueue, activeCelebration]);

  // Centralized Stats Update & Achievement Check
  const updateStats = (partialStats: Partial<GameStats>) => {
    setStats(currentStats => {
        const newStats = { ...currentStats, ...partialStats };
        localStorage.setItem('spirit_stats', JSON.stringify(newStats));
        
        setAchievements(currentAchievements => {
            const newlyUnlocked: Achievement[] = [];
            
            const updatedAchievements = currentAchievements.map(ach => {
                if (ach.unlocked) return ach;
                if (ach.condition(newStats)) {
                    const unlockedAch = { ...ach, unlocked: true };
                    newlyUnlocked.push(unlockedAch);
                    return unlockedAch;
                }
                return ach;
            });

            if (newlyUnlocked.length > 0) {
                 const unlockedIds = updatedAchievements.filter(a => a.unlocked).map(a => a.id);
                 localStorage.setItem('spirit_achievements', JSON.stringify(unlockedIds));
                 playSfx('ACHIEVEMENT');
                 setCelebrationQueue(prev => [...prev, ...newlyUnlocked]);
            }
            return updatedAchievements;
        });

        return newStats;
    });
  };

  // Plant Health Check Loop (Withering Logic)
  useEffect(() => {
    const healthCheck = setInterval(() => {
        setPlants(currentPlants => {
            let hasChanges = false;
            const now = Date.now();
            
            const updatedPlants = currentPlants.map(p => {
                if (p.stage !== PlantStage.WITHERED && (now - p.lastWatered > WITHER_TIME_MS)) {
                    hasChanges = true;
                    return { ...p, stage: PlantStage.WITHERED };
                }
                return p;
            });
            return updatedPlants;
        });
    }, 60000); 

    return () => clearInterval(healthCheck);
  }, []);

  const getRandomPosition = () => {
    const minX = 10;
    const maxX = 90;
    const minY = 50;
    const maxY = 85;
    return {
        x: minX + Math.random() * (maxX - minX),
        y: minY + Math.random() * (maxY - minY)
    };
  };

  const handlePlantSeed = () => {
    if (resources.seeds <= 0) {
      showNotification("You need more Seeds! Read scripture to find them.", 'info');
      return;
    }
    
    const pos = getRandomPosition();
    const newPlant: Plant = {
      id: Date.now().toString(),
      type: ['joy', 'peace', 'love', 'patience', 'faith', 'kindness', 'gentleness', 'hope'][Math.floor(Math.random() * 8)] as any,
      stage: PlantStage.SEED,
      bloomLevel: 0,
      x: pos.x,
      y: pos.y,
      variant: Math.floor(Math.random() * 6), // Random variant (Style)
      decoration: 'none', // Will be randomized at bloom
      lastWatered: Date.now(),
      plantedAt: Date.now(),
      interactions: 0
    };

    setPlants(prev => [...prev, newPlant]);
    setResources(prev => ({ ...prev, seeds: prev.seeds - 1 }));
    updateStats({ totalPlanted: stats.totalPlanted + 1 });
    playSfx('PLANT');
    showNotification("Seed planted! It needs Sun and Water to grow.", 'success');
  };

  const handleNurturePlant = (plantId: string) => {
    setPlants(prev => prev.map(p => {
      if (p.id !== plantId) return p;

      // Revive Withered Plant
      if (p.stage === PlantStage.WITHERED) {
         if (resources.sunlight > 0 && resources.water > 0) {
             setResources(curr => ({ ...curr, sunlight: curr.sunlight - 1, water: curr.water - 1 }));
             playSfx('GROW');
             showNotification("You revived the plant through Grace!", 'success');
             return { ...p, stage: PlantStage.SEED, bloomLevel: 0, lastWatered: Date.now(), interactions: (p.interactions || 0) + 1 }; 
         } else {
             showNotification("Need Sun and Water to revive this plant.", 'info');
             return p;
         }
      }

      // Max Level Logic (Fully Bloomed)
      if (p.stage === PlantStage.BLOOM && p.bloomLevel >= 3) {
        setInspectingPlant(p); 
        playSfx('CLICK');
        return { ...p, lastWatered: Date.now(), interactions: (p.interactions || 0) + 1 }; 
      }

      // Regular Growth
      if (resources.sunlight > 0 && resources.water > 0) {
         setResources(curr => ({ ...curr, sunlight: curr.sunlight - 1, water: curr.water - 1 }));
         
         let newStage = p.stage;
         let newBloomLevel = p.bloomLevel;
         let newDecoration = p.decoration;
         
         // Growth Logic: SEED -> SPROUT -> BLOOM (1) -> BLOOM (2) -> BLOOM (3)
         if (p.stage === PlantStage.SEED) {
             newStage = PlantStage.SPROUT;
         } else if (p.stage === PlantStage.SPROUT) {
             newStage = PlantStage.BLOOM;
             newBloomLevel = 1;
             // Randomize Atmosphere (Decoration) on first Bloom
             const decos: Plant['decoration'][] = ['none', 'sparkles', 'glow', 'butterflies'];
             // Weighted random: 40% none, 20% sparkles, 20% glow, 20% butterflies
             const rand = Math.random();
             if (rand < 0.4) newDecoration = 'none';
             else if (rand < 0.6) newDecoration = 'sparkles';
             else if (rand < 0.8) newDecoration = 'glow';
             else newDecoration = 'butterflies';
             
             showNotification("It blossomed! A new beauty is revealed.", 'success');
         } else if (p.stage === PlantStage.BLOOM) {
             if (p.bloomLevel < 3) {
                 newBloomLevel += 1;
                 showNotification(`The bloom grows larger! (Level ${newBloomLevel}/3)`, 'success');
             }
         }

         if (newBloomLevel === 3 && p.bloomLevel !== 3) {
             updateStats({ totalMature: stats.totalMature + 1 });
             showNotification("The plant is fully grown and ready for harvest!", 'success');
         }
         
         playSfx('GROW');
         return { 
             ...p, 
             stage: newStage, 
             bloomLevel: newBloomLevel, 
             decoration: newDecoration,
             lastWatered: Date.now(), 
             interactions: (p.interactions || 0) + 1 
         };
      } else {
         showNotification("You need both Sunlight (Trivia) and Water (Prayer) to grow this.", 'info');
         return p;
      }
    }));
  };

  const calculateRarity = (plant: Plant): Rarity => {
    // Rarity logic: Decoration + Variant + BloomLevel
    // Base chance
    if (plant.decoration === 'glow' || plant.decoration === 'butterflies') return 'Legendary';
    if (plant.decoration === 'sparkles') return 'Rare';
    if (plant.variant > 3) return 'Uncommon';
    return 'Common';
  };

  const handleHarvest = (plantId: string) => {
      const plant = plants.find(p => p.id === plantId);
      if (!plant) return;

      playSfx('HARVEST');
      
      const rarity = calculateRarity(plant);
      const newCard: CollectedPlant = {
          id: Date.now().toString(),
          type: plant.type,
          variant: plant.variant,
          decoration: plant.decoration,
          rarity: rarity,
          harvestedAt: Date.now(),
          lifespan: Date.now() - (plant.plantedAt || Date.now()),
          interactions: plant.interactions || 1,
          bloomLevel: plant.bloomLevel
      };

      const newCollection = [newCard, ...collection];
      setCollection(newCollection);
      localStorage.setItem('spirit_collection', JSON.stringify(newCollection));

      setPlants(prev => prev.filter(p => p.id !== plantId));
      updateStats({ totalHarvested: stats.totalHarvested + 1 });

      setInspectingPlant(null);
      setJustHarvested(newCard);
  };

  // --- Gift Handlers ---
  const generateGiftCode = (card: CollectedPlant) => {
      // Serialize essential traits
      const giftData = {
          type: card.type,
          variant: card.variant,
          decoration: card.decoration,
          source: 'spirit-grow-gift'
      };
      // Encode
      const code = btoa(JSON.stringify(giftData));
      setGeneratedCode(`GRACE-${code}`);
  };

  const redeemGiftCode = () => {
      if(!inputCode.trim()) return;

      try {
          const cleanCode = inputCode.replace('GRACE-', '');
          const decoded = atob(cleanCode);
          const data = JSON.parse(decoded);
          
          if(!data.type || data.source !== 'spirit-grow-gift') throw new Error("Invalid code");

          const pos = getRandomPosition();
          const newPlant: Plant = {
             id: Date.now().toString(),
             type: data.type,
             stage: PlantStage.BLOOM, 
             bloomLevel: 3, // Gifts come as fully matured
             x: pos.x,
             y: pos.y,
             variant: data.variant || 0,
             decoration: data.decoration || 'none',
             lastWatered: Date.now(),
             plantedAt: Date.now(),
             interactions: 0
          };
          
          setPlants(prev => [...prev, newPlant]);
          updateStats({ totalMature: stats.totalMature + 1 }); 
          playSfx('ACHIEVEMENT'); 
          showNotification(`Gift unwrapped! A ${newPlant.type} plant has been added to your garden.`, 'success');
          setInputCode('');
          setCurrentActivity('NONE');
      } catch (e) {
          showNotification("Invalid Gift Code. Please try again.", 'info');
      }
  };

  // --- Activity Launchers ---

  const startTrivia = async () => {
    playSfx('CLICK');
    setLoading(true);
    setError(null);
    setCurrentActivity('TRIVIA');
    try {
      const data = await fetchTriviaQuestion();
      setTriviaData(data);
    } catch (e) {
      setError("Failed to fetch trivia. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const startVerse = async () => {
    playSfx('CLICK');
    setLoading(true);
    setError(null);
    setCurrentActivity('VERSE');
    try {
      const data = await fetchVerse();
      setVerseData(data);
    } catch (e) {
      setError("Failed to fetch verse.");
    } finally {
      setLoading(false);
    }
  };

  const openPrayer = () => {
    playSfx('CLICK');
    setError(null);
    setCurrentActivity('PRAYER');
    setPrayerMode('SELECTION');
    setConfessions(['']);
  }

  const startReader = async () => {
      playSfx('CLICK');
      setLoading(true);
      setError(null);
      setCurrentActivity('READER');
      setReadVerses(new Set());
      setListeningVerse(null);
      try {
          const data = await fetchRandomChapter();
          setChapterData(data);
      } catch (e) {
          setError("Failed to fetch Bible chapter.");
      } finally {
          setLoading(false);
      }
  }

  const selectPrayerMode = async (mode: 'PROMPT' | 'CONFESSION') => {
      playSfx('CLICK');
      setPrayerMode(mode);
      if (mode === 'PROMPT') {
        setLoading(true);
        try {
            const data = await fetchPrayerPrompt();
            setPrayerData(data);
        } catch (e) {
            setError("Failed to fetch prayer prompt.");
        } finally {
            setLoading(false);
        }
      }
  }

  // --- Confession Logic ---
  const updateConfession = (index: number, value: string) => {
      const newConfessions = [...confessions];
      newConfessions[index] = value;
      setConfessions(newConfessions);
  };

  const addConfessionLine = () => {
      playSfx('CLICK');
      if (confessions.length < 5) {
          setConfessions([...confessions, '']);
      } else {
          showNotification("Focus on these few burdens first.", 'info');
      }
  };

  const handleConfessionComplete = () => {
      const validConfessions = confessions.filter(c => c.trim().length > 0);
      const bonusWater = validConfessions.length;
      const totalWater = 1 + bonusWater; 

      if (validConfessions.length === 0) {
          showNotification("Write down what's on your heart to cast it away.", 'info');
          return;
      }

      handlePrayerComplete(totalWater);
      showNotification(`Burden lifted. +${totalWater} Water (${bonusWater} Bonus)`, 'success');
  };

  // --- Reader Logic ---
  const toggleListening = (verseIndex: number, verseText: string) => {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (!SpeechRecognition) {
          showNotification("Voice recognition not supported in this browser.", 'info');
          return;
      }

      if (listeningVerse === verseIndex) {
          if (recognitionRef.current) {
              recognitionRef.current.stop();
              recognitionRef.current = null;
          }
          setListeningVerse(null);
          return;
      }

      if (recognitionRef.current) {
          recognitionRef.current.stop();
      }

      setListeningVerse(verseIndex);
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
          const transcript = Array.from(event.results)
              .map((result: any) => result[0].transcript)
              .join('')
              .toLowerCase()
              .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "");

          const target = verseText.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "");
          
          const wordsSpoken = transcript.split(' ');
          const wordsTarget = target.split(' ');
          
          let matches = 0;
          wordsSpoken.forEach((w: string) => {
              if (wordsTarget.includes(w) && w.length > 3) matches++;
          });

          if (matches >= 3 || (transcript.length > target.length * 0.5 && matches > 1)) {
              recognition.stop();
              setListeningVerse(null);
              recognitionRef.current = null;
              handleVerseRead(verseIndex);
          }
      };

      recognition.onerror = () => {
          setListeningVerse(null);
          recognitionRef.current = null;
      };

      recognition.onend = () => {
          if (listeningVerse === verseIndex) {
              setListeningVerse(null);
          }
      };

      recognition.start();
  };

  const handleVerseRead = (index: number) => {
      if (readVerses.has(index)) return;

      const newSet = new Set(readVerses);
      newSet.add(index);
      setReadVerses(newSet);
      playSfx('SUCCESS_GENERIC');

      const newResources = { ...resources };
      const rewards = [];
      for (let i = 0; i < 3; i++) {
          const r = Math.random();
          if (r < 0.33) {
              newResources.sunlight += 1;
              rewards.push('Sun');
          } else if (r < 0.66) {
              newResources.water += 1;
              rewards.push('Water');
          } else {
              newResources.seeds += 1;
              rewards.push('Seed');
          }
      }
      setResources(newResources);
      
      const counts = rewards.reduce((acc, curr) => {
          acc[curr] = (acc[curr] || 0) + 1;
          return acc;
      }, {} as Record<string, number>);
      
      const msg = Object.entries(counts).map(([k, v]) => `+${v} ${k}`).join(', ');
      showNotification(`Verse Complete! ${msg}`, 'success');
  };

  // --- Activity Completion Handlers ---

  const handleTriviaAnswer = (index: number) => {
    if (!triviaData) return;
    playSfx('CLICK');
    
    if (index === triviaData.correctAnswerIndex) {
      setResources(prev => ({ ...prev, sunlight: prev.sunlight + 1 }));
      updateStats({ triviaCount: stats.triviaCount + 1 });
      playSfx('TRIVIA_WIN');
      showNotification("Correct! You gathered Sunlight.", 'success');
      setTimeout(() => setCurrentActivity('NONE'), 1500); 
    } else {
      showNotification("Not quite. Try again!", 'info');
    }
  };

  const handleVerseComplete = () => {
    setResources(prev => ({ ...prev, seeds: prev.seeds + 1 }));
    updateStats({ verseCount: stats.verseCount + 1 });
    playSfx('VERSE_COMPLETE');
    showNotification("Scripture hidden in your heart. You found a Seed.", 'success');
    setCurrentActivity('NONE');
  };

  const handlePrayerComplete = (waterAmount: number = 1) => {
    setResources(prev => ({ ...prev, water: prev.water + waterAmount }));
    updateStats({ prayerCount: stats.prayerCount + 1 });
    playSfx('PRAYER_COMPLETE');
    if (waterAmount === 1) showNotification("Your soul is refreshed. You gathered Living Water.", 'success');
    setCurrentActivity('NONE');
  };

  const getPlantEmoji = (type: string) => {
      switch(type) {
          case 'joy': return '🌻';
          case 'love': return '🌹';
          case 'peace': return '🌸';
          case 'patience': return '🪻';
          case 'faith': return '🌳';
          case 'kindness': return '🌼';
          case 'gentleness': return '🌿';
          case 'hope': return '⚜️';
          default: return '🌱';
      }
  };

  return (
    <div className="relative w-full max-w-md mx-auto min-h-screen bg-sky-50 flex flex-col font-sans" onClick={initAudio}>
      
      {/* Header - Z-Index 120 (Above Garden) */}
      <header className="absolute top-0 w-full z-[120] p-4 flex justify-between items-center text-emerald-900 pointer-events-none">
        <div className="flex items-center gap-2 bg-white/70 backdrop-blur-sm px-3 py-1.5 rounded-full shadow-sm cursor-help pointer-events-auto" onClick={() => showNotification(`Current Streak: ${streak} days`, 'info')}>
            <CrossIcon className="w-5 h-5 text-amber-600" />
            <span className="game-font font-bold text-lg hidden sm:inline">Spirit Grow</span>
             <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-300">
                <FlameIcon className="w-4 h-4 text-orange-500" />
                <span className="font-bold text-sm text-orange-600">{streak}</span>
            </div>
        </div>
        <div className="flex gap-2 pointer-events-auto">
            {/* Resource Display */}
            <div className="flex items-center gap-1 bg-white/70 backdrop-blur-sm px-2 py-1 rounded-lg shadow-sm" title="Sunlight">
                <SunIcon className="w-4 h-4 text-yellow-500" />
                <span className="font-bold text-sm">{resources.sunlight}</span>
            </div>
            <div className="flex items-center gap-1 bg-white/70 backdrop-blur-sm px-2 py-1 rounded-lg shadow-sm" title="Water">
                <WaterIcon className="w-4 h-4 text-blue-500" />
                <span className="font-bold text-sm">{resources.water}</span>
            </div>
            {/* Collection Button */}
             <button 
                onClick={() => { playSfx('CLICK'); setCurrentActivity('COLLECTION'); }}
                className="flex items-center justify-center bg-white/70 backdrop-blur-sm px-2 py-1 rounded-lg shadow-sm hover:bg-emerald-50 transition-colors" title="Collection"
            >
                <CollectionIcon className="w-4 h-4 text-emerald-600" />
            </button>
             <button 
                onClick={() => { playSfx('CLICK'); setCurrentActivity('GIFTS'); }}
                className="flex items-center justify-center bg-white/70 backdrop-blur-sm px-2 py-1 rounded-lg shadow-sm hover:bg-rose-50 transition-colors" title="Gifts"
            >
                <GiftIcon className="w-4 h-4 text-rose-500" />
            </button>
             <button 
                onClick={() => { playSfx('CLICK'); setCurrentActivity('ACHIEVEMENTS'); }}
                className="flex items-center justify-center bg-white/70 backdrop-blur-sm px-2 py-1 rounded-lg shadow-sm hover:bg-yellow-50 transition-colors" title="Achievements"
            >
                <TrophyIcon className="w-4 h-4 text-amber-500" />
            </button>
            <button 
                onClick={() => { playSfx('CLICK'); setCurrentActivity('SETTINGS'); }}
                className="flex items-center justify-center bg-white/70 backdrop-blur-sm px-2 py-1 rounded-lg shadow-sm hover:bg-slate-200 transition-colors" title="Settings"
            >
                <SettingsIcon className="w-4 h-4 text-slate-600" />
            </button>
        </div>
      </header>

      {/* Main Game View */}
      <Garden plants={plants} onPlantClick={handleNurturePlant} />

      {/* Control Panel */}
      <div className="flex-1 p-6 flex flex-col gap-4">
        
        {/* Main Action Button */}
        <div className="flex justify-center -mt-12 mb-2 relative z-10">
            <button 
                onClick={handlePlantSeed}
                className="bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-bold py-3 px-8 rounded-full shadow-lg hover:scale-105 transition-transform flex items-center gap-2 ring-4 ring-emerald-100"
            >
                <SeedIcon className="w-5 h-5" />
                Plant a Seed
            </button>
        </div>

        <div className="text-center mb-2">
            <h2 className="text-slate-600 game-font text-xl">Gather Resources</h2>
            <p className="text-xs text-slate-400">Complete spiritual activities to grow your garden.</p>
        </div>

        <div className="grid grid-cols-4 gap-2">
            <ActivityButton 
                label="Trivia" 
                sub="Sun"
                icon={<SunIcon className="w-5 h-5" />} 
                color="bg-yellow-100 text-yellow-800 border-yellow-200"
                onClick={startTrivia}
            />
            <ActivityButton 
                label="Prayer" 
                sub="Water"
                icon={<HeartIcon className="w-5 h-5" />} 
                color="bg-blue-100 text-blue-800 border-blue-200"
                onClick={openPrayer}
            />
            <ActivityButton 
                label="Verse" 
                sub="Seed"
                icon={<BookIcon className="w-5 h-5" />} 
                color="bg-amber-100 text-amber-800 border-amber-200"
                onClick={startVerse}
            />
            <ActivityButton 
                label="Read" 
                sub="Mix"
                icon={<BookOpenIcon className="w-5 h-5" />} 
                color="bg-purple-100 text-purple-800 border-purple-200"
                onClick={startReader}
            />
        </div>
      </div>

      {/* Celebration Overlay - Z-Index 200 */}
      {activeCelebration && (
        <AchievementCelebration 
            achievement={activeCelebration} 
            onClose={() => setActiveCelebration(null)} 
        />
      )}

      {/* Harvest Summary Overlay - Z-Index 200 */}
      {justHarvested && (
        <HarvestSummary 
            card={justHarvested}
            onClose={() => setJustHarvested(null)}
        />
      )}

      {/* Notification Toast - Z-Index 300 */}
      {notification && (
        <div className={`fixed bottom-24 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-xl z-[300] animate-bounce ${notification.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-white'}`}>
            <p className="font-medium text-sm text-center">{notification.msg}</p>
        </div>
      )}

      {/* Music Player Overlay */}
      <MusicPlayer volume={musicVolume} />

      {/* Modals - Z-Index 130 */}
      {(currentActivity !== 'NONE' || inspectingPlant) && (
        <div className="fixed inset-0 z-[130] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden relative animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
                <button 
                    onClick={() => {
                        playSfx('CLICK');
                        setCurrentActivity('NONE');
                        setInspectingPlant(null);
                        setGeneratedCode(null);
                        setInputCode('');
                        setListeningVerse(null);
                        if(recognitionRef.current) recognitionRef.current.stop();
                    }}
                    className="absolute top-4 right-4 p-2 bg-slate-100 rounded-full hover:bg-slate-200 transition-colors z-10"
                >
                    <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>

                {/* Loading State */}
                {loading && (
                    <div className="p-12 flex flex-col items-center justify-center gap-4">
                        <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-500 rounded-full animate-spin"></div>
                        <p className="text-slate-500 font-medium animate-pulse">Seeking Wisdom...</p>
                    </div>
                )}

                {/* Error State */}
                {!loading && error && (
                     <div className="p-8 text-center">
                        <p className="text-red-500 mb-4">{error}</p>
                        <button onClick={() => { playSfx('CLICK'); setCurrentActivity('NONE'); }} className="px-4 py-2 bg-slate-200 rounded-lg font-bold">Close</button>
                     </div>
                )}

                {/* PLANT INSPECTOR VIEW (Replaces Customization) */}
                {!loading && inspectingPlant && (
                    <InspectView 
                        plant={inspectingPlant} 
                        onHarvest={() => handleHarvest(inspectingPlant.id)}
                    />
                )}

                {/* ACHIEVEMENTS VIEW */}
                {!loading && !error && currentActivity === 'ACHIEVEMENTS' && (
                    <div className="p-6 overflow-y-auto">
                        <h3 className="text-2xl font-bold text-center mb-2 text-slate-800 game-font">Achievements</h3>
                        <p className="text-center text-sm text-slate-500 mb-6">Track your spiritual gardening journey.</p>
                        
                        <div className="space-y-3">
                            {achievements.map((ach) => (
                                <div key={ach.id} className={`flex items-center gap-4 p-4 rounded-xl border-2 transition-all ${ach.unlocked ? 'border-amber-200 bg-amber-50' : 'border-slate-100 bg-slate-50 opacity-60'}`}>
                                    <div className={`w-12 h-12 flex items-center justify-center rounded-full text-2xl shadow-sm ${ach.unlocked ? 'bg-white' : 'bg-slate-200'}`}>
                                        {ach.unlocked ? ach.icon : <LockIcon className="w-6 h-6 text-slate-400" />}
                                    </div>
                                    <div className="flex-1">
                                        <h4 className={`font-bold ${ach.unlocked ? 'text-amber-900' : 'text-slate-500'}`}>{ach.title}</h4>
                                        <p className="text-xs text-slate-500">{ach.description}</p>
                                    </div>
                                    {ach.unlocked && <div className="text-amber-500"><TrophyIcon className="w-5 h-5" /></div>}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* SETTINGS VIEW */}
                {!loading && !error && currentActivity === 'SETTINGS' && (
                    <div className="p-6">
                        <h3 className="text-2xl font-bold text-center mb-6 text-slate-800 game-font">Settings</h3>
                        
                        <div className="space-y-6">
                            <div>
                                <label className="flex items-center gap-2 font-bold text-slate-700 mb-2">
                                    <span className="text-xl">🎵</span> Music Volume
                                </label>
                                <div className="flex items-center gap-4">
                                    <span className="text-xs text-slate-500 w-8">{(musicVolume * 100).toFixed(0)}%</span>
                                    <input 
                                        type="range" min="0" max="1" step="0.05" 
                                        value={musicVolume} 
                                        onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                                        className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="flex items-center gap-2 font-bold text-slate-700 mb-2">
                                    <span className="text-xl">🔊</span> SFX Volume
                                </label>
                                <div className="flex items-center gap-4">
                                    <span className="text-xs text-slate-500 w-8">{(sfxVolume * 100).toFixed(0)}%</span>
                                    <input 
                                        type="range" min="0" max="1" step="0.05" 
                                        value={sfxVolume} 
                                        onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
                                        onMouseUp={() => playSfx('PLANT')}
                                        onTouchEnd={() => playSfx('PLANT')}
                                        className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="mt-8 text-center text-xs text-slate-400">
                            <p>Spirit Grow v1.1</p>
                            <p className="mt-1">May your garden flourish.</p>
                        </div>
                    </div>
                )}

                {/* COLLECTION VIEW */}
                {!loading && !error && currentActivity === 'COLLECTION' && (
                     <div className="p-6 overflow-y-auto flex flex-col h-full bg-slate-50">
                        <h3 className="text-2xl font-bold text-center mb-1 text-slate-800 game-font">My Collection</h3>
                        <p className="text-center text-sm text-slate-500 mb-6">Seeds sown in faith, harvested in joy.</p>
                        
                        {collection.length === 0 ? (
                            <div className="flex flex-col items-center justify-center flex-1 text-slate-400">
                                <CollectionIcon className="w-16 h-16 opacity-20 mb-4" />
                                <p>Harvest plants to build your collection.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3 pb-6">
                                {collection.map((card) => (
                                    <CardItem key={card.id} card={card} />
                                ))}
                            </div>
                        )}
                     </div>
                )}

                {/* GIFTS VIEW */}
                {!loading && !error && currentActivity === 'GIFTS' && (
                    <div className="p-6 overflow-y-auto flex flex-col h-full">
                         <h3 className="text-2xl font-bold text-center mb-1 text-slate-800 game-font">Community Gifts</h3>
                         <p className="text-center text-sm text-slate-500 mb-4">Share blessings from your collection.</p>

                         {/* Tabs */}
                         <div className="flex gap-2 mb-6">
                            <button 
                                onClick={() => { playSfx('CLICK'); setGiftMode('SEND'); setGeneratedCode(null); }}
                                className={`flex-1 py-2 rounded-xl font-bold text-sm transition-all ${giftMode === 'SEND' ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-100 text-slate-600'}`}
                            >
                                Send Gift
                            </button>
                            <button 
                                onClick={() => { playSfx('CLICK'); setGiftMode('RECEIVE'); setInputCode(''); }}
                                className={`flex-1 py-2 rounded-xl font-bold text-sm transition-all ${giftMode === 'RECEIVE' ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-100 text-slate-600'}`}
                            >
                                Receive Gift
                            </button>
                         </div>

                         {/* SEND MODE */}
                         {giftMode === 'SEND' && (
                            <div className="flex-1 flex flex-col">
                                {generatedCode ? (
                                    <div className="text-center animate-in fade-in">
                                        <div className="bg-rose-50 border-2 border-dashed border-rose-200 p-4 rounded-xl mb-4 break-all font-mono text-sm text-rose-800">
                                            {generatedCode}
                                        </div>
                                        <p className="text-sm text-slate-500 mb-4">Copy this code and share it with a friend!</p>
                                        <button 
                                            onClick={() => {
                                                navigator.clipboard.writeText(generatedCode);
                                                showNotification("Code copied to clipboard!", 'success');
                                            }}
                                            className="w-full py-3 bg-rose-500 text-white font-bold rounded-xl shadow-lg hover:bg-rose-600 transition-colors"
                                        >
                                            Copy Code
                                        </button>
                                        <button 
                                            onClick={() => setGeneratedCode(null)}
                                            className="mt-4 text-sm text-slate-400 hover:text-slate-600"
                                        >
                                            Back to selection
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <p className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-wide">Select a collected plant to share</p>
                                        <div className="space-y-2 overflow-y-auto max-h-64 pr-2">
                                            {collection.length === 0 && (
                                                <div className="text-center py-8 text-slate-400 italic">
                                                    Harvest plants to gift them!
                                                </div>
                                            )}
                                            {collection.map(plant => (
                                                <button 
                                                    key={plant.id}
                                                    onClick={() => generateGiftCode(plant)}
                                                    className="w-full flex items-center gap-3 p-3 rounded-xl border-2 border-slate-100 hover:border-rose-300 hover:bg-rose-50 transition-all text-left"
                                                >
                                                    <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center text-lg">
                                                        {getPlantEmoji(plant.type)}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-slate-700 capitalize">{plant.type} Plant</p>
                                                        <p className="text-xs text-slate-500 capitalize">Style {plant.variant + 1} • {plant.decoration}</p>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                         )}

                         {/* RECEIVE MODE */}
                         {giftMode === 'RECEIVE' && (
                             <div className="flex-1 flex flex-col justify-center">
                                 <textarea 
                                    value={inputCode}
                                    onChange={(e) => setInputCode(e.target.value)}
                                    placeholder="Paste your gift code starting with GRACE-..."
                                    className="w-full h-32 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-200 focus:border-rose-400 outline-none resize-none mb-4 text-sm font-mono"
                                 ></textarea>
                                 <button 
                                    onClick={redeemGiftCode}
                                    className={`w-full py-3 font-bold rounded-xl shadow-lg transition-colors ${inputCode ? 'bg-rose-500 text-white hover:bg-rose-600' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
                                    disabled={!inputCode}
                                 >
                                    Unwrap Gift
                                 </button>
                             </div>
                         )}
                    </div>
                )}

                {/* Trivia View */}
                {!loading && !error && currentActivity === 'TRIVIA' && triviaData && (
                    <div className="p-6">
                        <div className="mb-4 flex justify-center"><SunIcon className="w-10 h-10 text-yellow-500" /></div>
                        <h3 className="text-xl font-bold text-center mb-6 text-slate-800">{triviaData.question}</h3>
                        <div className="space-y-3">
                            {triviaData.options.map((option, idx) => (
                                <button 
                                    key={idx}
                                    onClick={() => handleTriviaAnswer(idx)}
                                    className="w-full p-4 text-left rounded-xl border-2 border-slate-100 hover:border-yellow-400 hover:bg-yellow-50 transition-all font-medium text-slate-700 active:scale-95"
                                >
                                    {option}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Verse View */}
                {!loading && !error && currentActivity === 'VERSE' && verseData && (
                    <div className="p-6 text-center">
                        <div className="mb-4 flex justify-center"><BookIcon className="w-10 h-10 text-amber-600" /></div>
                        <h4 className="text-amber-800 font-bold uppercase tracking-wider text-xs mb-2">{verseData.reference}</h4>
                        <p className="text-xl font-serif text-slate-800 italic mb-6 leading-relaxed">"{verseData.text}"</p>
                        <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 mb-6">
                            <p className="text-sm text-amber-900 font-medium">Reflection</p>
                            <p className="text-sm text-slate-600 mt-1">{verseData.reflection}</p>
                        </div>
                        <button 
                            onClick={handleVerseComplete}
                            className="w-full py-3 bg-amber-500 text-white font-bold rounded-xl shadow-lg hover:bg-amber-600 transition-colors"
                        >
                            Collect Seed
                        </button>
                    </div>
                )}

                {/* BIBLE READER VIEW */}
                {!loading && !error && currentActivity === 'READER' && chapterData && (
                     <div className="p-0 flex flex-col h-full bg-purple-50/50">
                        {/* Header */}
                        <div className="p-4 bg-white shadow-sm z-10 text-center relative">
                             <button 
                                onClick={() => {
                                    playSfx('CLICK');
                                    setCurrentActivity('NONE');
                                    setListeningVerse(null);
                                    if(recognitionRef.current) recognitionRef.current.stop();
                                }}
                                className="absolute left-4 top-4 p-2 text-purple-400 hover:text-purple-600 hover:bg-purple-50 rounded-full transition-colors"
                                aria-label="Back"
                             >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                                </svg>
                             </button>

                            <div className="flex justify-center mb-2">
                                <BookOpenIcon className="w-6 h-6 text-purple-600" />
                            </div>
                            <h3 className="font-bold text-lg text-purple-900">{chapterData.reference}</h3>
                            <p className="text-xs text-purple-600/70">Read aloud to gather resources</p>
                        </div>

                        {/* Verses */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            {chapterData.verses.map((verse, idx) => (
                                <div 
                                    key={idx} 
                                    className={`relative p-4 rounded-xl border-2 transition-all duration-500 ${readVerses.has(idx) ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-purple-100'}`}
                                >
                                    <div className="flex gap-3">
                                        <span className="text-xs font-bold text-purple-300 mt-1">{verse.verse}</span>
                                        <p className={`text-sm leading-relaxed ${readVerses.has(idx) ? 'text-emerald-800' : 'text-slate-700'}`}>
                                            {verse.text}
                                        </p>
                                    </div>
                                    
                                    <div className="mt-3 flex justify-end">
                                        {readVerses.has(idx) ? (
                                            <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                                                <TrophyIcon className="w-3 h-3" /> Complete
                                            </span>
                                        ) : (
                                            <button 
                                                onClick={() => toggleListening(idx, verse.text)}
                                                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                                                    listeningVerse === idx 
                                                    ? 'bg-red-500 text-white animate-pulse' 
                                                    : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                                                }`}
                                            >
                                                <MicIcon className="w-3 h-3" />
                                                {listeningVerse === idx ? 'Listening...' : 'Read Aloud'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                            <div className="h-12" /> {/* Spacer */}
                        </div>
                     </div>
                )}

                {/* PRAYER / CONFESSION VIEW */}
                {!loading && !error && currentActivity === 'PRAYER' && (
                  <div className="p-6 h-full flex flex-col">
                    <div className="mb-4 flex justify-center"><HeartIcon className="w-10 h-10 text-rose-500" /></div>
                    
                    {prayerMode === 'SELECTION' && (
                        <div className="flex-1 flex flex-col justify-center gap-4">
                            <h3 className="text-xl font-bold text-center text-slate-800 mb-2">How is your heart today?</h3>
                            <button 
                                onClick={() => selectPrayerMode('PROMPT')}
                                className="p-6 rounded-2xl border-2 border-blue-100 bg-blue-50 hover:bg-blue-100 hover:border-blue-300 transition-all group"
                            >
                                <h4 className="font-bold text-lg text-blue-900 mb-1">Seek Guidance</h4>
                                <p className="text-sm text-blue-700">Receive a gentle prompt to help you speak with Jesus.</p>
                                <span className="inline-block mt-2 text-xs font-bold bg-white text-blue-600 px-2 py-1 rounded-full shadow-sm">+1 Water</span>
                            </button>
                            
                            <button 
                                onClick={() => selectPrayerMode('CONFESSION')}
                                className="p-6 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 transition-all"
                            >
                                <h4 className="font-bold text-lg text-slate-800 mb-1">Unburden Heart</h4>
                                <p className="text-sm text-slate-600">Confess your burdens and sins to cast them away.</p>
                                <span className="inline-block mt-2 text-xs font-bold bg-white text-slate-600 px-2 py-1 rounded-full shadow-sm">Bonus Water</span>
                            </button>
                        </div>
                    )}

                    {prayerMode === 'PROMPT' && prayerData && (
                        <div className="text-center flex-1 flex flex-col">
                            <span className="inline-block mx-auto px-3 py-1 bg-rose-100 text-rose-600 rounded-full text-xs font-bold mb-4 uppercase tracking-wide">
                                Topic: {prayerData.topic}
                            </span>
                            <h3 className="text-lg font-medium text-slate-800 mb-6 leading-relaxed">
                                {prayerData.prompt}
                            </h3>
                            
                            <textarea 
                                className="w-full flex-1 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-200 focus:border-rose-400 outline-none resize-none mb-4 text-sm"
                                placeholder="Type your prayer or reflection here..."
                            ></textarea>

                            <button 
                                onClick={() => handlePrayerComplete(1)}
                                className="w-full py-3 bg-rose-500 text-white font-bold rounded-xl shadow-lg hover:bg-rose-600 transition-colors"
                            >
                                Amen (Collect Water)
                            </button>
                        </div>
                    )}

                    {prayerMode === 'CONFESSION' && (
                        <div className="flex-1 flex flex-col">
                            <h3 className="text-lg font-medium text-center text-slate-800 mb-1">Cast Your Cares</h3>
                            <p className="text-xs text-center text-slate-500 mb-4">"Cast all your anxiety on him because he cares for you."</p>
                            
                            <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-1">
                                {confessions.map((confession, idx) => (
                                    <div key={idx} className="relative animate-in fade-in slide-in-from-bottom-2">
                                        <input 
                                            type="text"
                                            value={confession}
                                            onChange={(e) => updateConfession(idx, e.target.value)}
                                            placeholder="I want to confess..."
                                            className="w-full p-3 bg-white border-2 border-slate-200 rounded-xl focus:border-slate-400 outline-none text-slate-700 shadow-sm"
                                        />
                                    </div>
                                ))}
                                {confessions.length < 5 && (
                                    <button 
                                        onClick={addConfessionLine}
                                        className="w-full p-2 border-2 border-dashed border-slate-300 rounded-xl text-slate-400 hover:text-slate-600 hover:border-slate-400 text-sm font-bold transition-colors"
                                    >
                                        + Add Burden
                                    </button>
                                )}
                            </div>

                            <div className="bg-emerald-50 p-3 rounded-lg mb-4 text-center">
                                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Grace Reward</span>
                                <div className="flex justify-center items-center gap-1 mt-1">
                                    <WaterIcon className="w-4 h-4 text-blue-500" />
                                    <span className="font-bold text-lg text-blue-600">
                                        {1 + confessions.filter(c => c.trim().length > 0).length}
                                    </span>
                                </div>
                            </div>

                            <button 
                                onClick={handleConfessionComplete}
                                className="w-full py-3 bg-slate-700 text-white font-bold rounded-xl shadow-lg hover:bg-slate-800 transition-colors"
                            >
                                Release Burdens
                            </button>
                        </div>
                    )}
                  </div>
                )}
            </div>
        </div>
      )}

    </div>
  );
}

// Subcomponents

function AchievementCelebration({ achievement, onClose }: { achievement: Achievement, onClose: () => void }) {
    useEffect(() => {
        const timer = setTimeout(onClose, 3500); // Close after 3.5s
        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center pop-in-anim relative overflow-hidden max-w-sm w-full mx-4 border-4 border-amber-200">
                <div className="absolute inset-0 bg-yellow-100/50 spin-slow origin-center scale-150" 
                     style={{
                        backgroundImage: 'conic-gradient(from 0deg, transparent 0deg, white 10deg, transparent 20deg, white 30deg, transparent 40deg, white 50deg, transparent 60deg, white 70deg, transparent 80deg, white 90deg, transparent 100deg, white 110deg, transparent 120deg, white 130deg, transparent 140deg, white 150deg, transparent 160deg, white 170deg, transparent 180deg, white 190deg, transparent 200deg, white 210deg, transparent 220deg, white 230deg, transparent 240deg, white 250deg, transparent 260deg, white 270deg, transparent 280deg, white 290deg, transparent 300deg, white 310deg, transparent 320deg, white 330deg, transparent 340deg, white 350deg, transparent 360deg)'
                     }}
                />
                <div className="text-6xl mb-4 z-10 animate-bounce mt-4 drop-shadow-md">{achievement.icon}</div>
                <h2 className="text-2xl font-bold text-amber-600 z-10 game-font uppercase tracking-wide">Unlocked!</h2>
                <h3 className="text-xl font-bold text-slate-800 z-10 text-center mb-2">{achievement.title}</h3>
                <p className="text-slate-600 z-10 text-center text-sm font-medium">{achievement.description}</p>
                <div className="absolute top-4 left-4 w-2 h-2 rounded-full bg-red-400 animate-ping"></div>
                <div className="absolute bottom-10 right-8 w-3 h-3 rounded-full bg-blue-400 animate-ping delay-100"></div>
                <div className="absolute top-1/2 right-4 w-2 h-2 rounded-full bg-green-400 animate-ping delay-300"></div>
            </div>
        </div>
    )
}

function HarvestSummary({ card, onClose }: { card: CollectedPlant, onClose: () => void }) {
    const getRarityColor = (r: Rarity) => {
        switch(r) {
            case 'Divine': return 'bg-purple-100 border-purple-400 text-purple-900';
            case 'Legendary': return 'bg-amber-100 border-amber-400 text-amber-900';
            case 'Rare': return 'bg-blue-100 border-blue-400 text-blue-900';
            case 'Uncommon': return 'bg-emerald-100 border-emerald-400 text-emerald-900';
            default: return 'bg-slate-100 border-slate-300 text-slate-800';
        }
    };

    const days = Math.floor(card.lifespan / (1000 * 60 * 60 * 24));
    const hours = Math.floor((card.lifespan % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-md animate-in fade-in duration-300 p-4">
            <div className={`p-1 rounded-3xl shadow-2xl pop-in-anim w-full max-w-sm ${getRarityColor(card.rarity).split(' ')[0]}`}>
                <div className="bg-white rounded-[1.4rem] p-6 flex flex-col items-center relative overflow-hidden border-4 border-transparent">
                     {(card.rarity === 'Legendary' || card.rarity === 'Divine') && (
                         <div className="absolute inset-0 bg-yellow-100/30 spin-slow origin-center scale-150 pointer-events-none" style={{ backgroundImage: 'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.8) 10deg, transparent 20deg)' }} />
                     )}

                     <div className="z-10 text-center w-full">
                         <h2 className="text-3xl font-bold game-font mb-1 capitalize text-emerald-800">Harvested!</h2>
                         <p className="text-xs font-bold uppercase tracking-widest mb-6 text-slate-400">Plant Collection</p>

                         <div className={`w-full aspect-[3/4] rounded-xl border-4 mb-6 relative flex flex-col items-center justify-center bg-gradient-to-br from-white to-slate-50 shadow-inner ${getRarityColor(card.rarity).split(' ')[1]}`}>
                             <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/80 shadow-sm backdrop-blur-sm border border-black/5">
                                 {card.rarity}
                             </div>
                             
                             <div className="text-6xl mb-2 filter drop-shadow-md scale-150">
                                 {{'joy':'🌻','love':'🌹','peace':'🌸','patience':'🪻','faith':'🌳','kindness':'🌼','gentleness':'🌿','hope':'⚜️'}[card.type]}
                             </div>
                             
                             <h3 className="font-bold text-lg capitalize text-slate-800">{card.type}</h3>
                             <p className="text-xs text-slate-500 capitalize">Style {card.variant + 1} • {card.decoration}</p>
                         </div>

                         <div className="grid grid-cols-2 gap-4 w-full mb-6">
                             <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                                 <p className="text-xs text-slate-400 uppercase font-bold">Growth Time</p>
                                 <p className="text-lg font-bold text-slate-700">{days > 0 ? `${days}d ` : ''}{hours}h</p>
                             </div>
                             <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                                 <p className="text-xs text-slate-400 uppercase font-bold">Nurtured</p>
                                 <p className="text-lg font-bold text-slate-700">{card.interactions} times</p>
                             </div>
                         </div>

                         <button onClick={onClose} className="w-full py-3 bg-emerald-600 text-white font-bold rounded-xl shadow-lg hover:bg-emerald-700 transition-colors">
                             Keep in Collection
                         </button>
                     </div>
                </div>
            </div>
        </div>
    )
}

const CardItem: React.FC<{ card: CollectedPlant }> = ({ card }) => {
    const getBorderColor = (r: Rarity) => {
         switch(r) {
            case 'Divine': return 'border-purple-400 bg-purple-50';
            case 'Legendary': return 'border-amber-400 bg-amber-50';
            case 'Rare': return 'border-blue-400 bg-blue-50';
            case 'Uncommon': return 'border-emerald-400 bg-emerald-50';
            default: return 'border-slate-300 bg-white';
        }
    };

    return (
        <div className={`rounded-xl border-2 p-3 flex flex-col items-center shadow-sm relative overflow-hidden ${getBorderColor(card.rarity)}`}>
            {(card.rarity === 'Legendary' || card.rarity === 'Divine') && <div className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" />}
            
            <span className="text-xs font-bold uppercase tracking-wide opacity-60 mb-1">{card.rarity}</span>
            <div className="text-4xl mb-2 drop-shadow-sm transform hover:scale-110 transition-transform cursor-pointer">
                 {{'joy':'🌻','love':'🌹','peace':'🌸','patience':'🪻','faith':'🌳','kindness':'🌼','gentleness':'🌿','hope':'⚜️'}[card.type]}
            </div>
            <h4 className="font-bold text-sm text-slate-800 capitalize">{card.type}</h4>
            <p className="text-[10px] text-slate-500 mt-1">
                {(card.lifespan / (1000 * 60 * 60)).toFixed(1)}h • {card.interactions} acts
            </p>
        </div>
    )
}

function ActivityButton({ label, sub, icon, color, onClick }: { label: string, sub: string, icon: React.ReactNode, color: string, onClick: () => void }) {
    return (
        <button 
            onClick={onClick}
            className={`flex flex-col items-center justify-center p-3 sm:p-4 rounded-2xl border-2 shadow-sm active:scale-95 transition-all h-28 sm:h-32 ${color}`}
        >
            <div className="mb-2 p-2 bg-white/40 rounded-full">
                {icon}
            </div>
            <span className="font-bold text-sm sm:text-base">{label}</span>
            <span className="text-xs opacity-70 mt-1">{sub}</span>
        </button>
    )
}

function InspectView({ plant, onHarvest }: { plant: Plant, onHarvest: () => void }) {
    const descriptions: Record<string, string> = {
        joy: "Joy blossoms when you count your blessings.",
        love: "Love grows deep roots in selfless sacrifice.",
        peace: "Peace is the fruit of a heart resting in God.",
        patience: "Patience blooms beautifully in God's perfect time.",
        faith: "Faith is the evidence of things not seen.",
        kindness: "Kindness spreads like seeds on the wind.",
        gentleness: "Gentleness is strength wrapped in grace.",
        hope: "Hope is the anchor for the soul, firm and secure."
    };

    return (
        <div className="p-6">
            <div className="flex justify-between items-start">
                <div>
                    <h3 className="font-bold text-lg text-slate-800 mb-1 capitalize">{plant.type} Plant</h3>
                    <p className="text-xs text-slate-500 mb-2">Fully Bloomed • Level {plant.bloomLevel}/3</p>
                </div>
            </div>

            <p className="text-center text-sm text-emerald-800 italic mb-6 font-serif px-2 mt-4 bg-emerald-50 p-4 rounded-xl border border-emerald-100">
                "{descriptions[plant.type] || "Grow in grace and knowledge."}"
            </p>

            <div className="w-full h-32 bg-sky-50 rounded-xl mb-6 relative overflow-hidden flex items-center justify-center border-2 border-slate-100">
                <div className="text-center">
                     <div className="text-6xl mb-2 drop-shadow-md animate-[sway_3s_ease-in-out_infinite]">
                         {{'joy':'🌻','love':'🌹','peace':'🌸','patience':'🪻','faith':'🌳','kindness':'🌼','gentleness':'🌿','hope':'⚜️'}[plant.type]}
                     </div>
                     <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-2">{plant.decoration}</p>
                </div>
            </div>

            <button 
                onClick={onHarvest}
                className="w-full mt-2 py-4 bg-amber-500 text-white font-bold rounded-xl shadow-lg hover:bg-amber-600 transition-colors flex items-center justify-center gap-2"
            >
                <HarvestIcon className="w-5 h-5" />
                Harvest to Collection
            </button>
        </div>
    )
}
