import React, { useState, useEffect, useMemo } from 'react';
import { Plant, PlantStage } from '../types';
import { HarvestIcon } from './Icons';

interface GardenProps {
  plants: Plant[];
  onPlantClick: (plantId: string) => void;
}

// Constants
const WITHER_TIME_MS = 24 * 60 * 60 * 1000; // 24 Hours

// --- Sub-components ---

const RainSystem = () => {
    const drops = useMemo(() => Array.from({ length: 60 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 2,
        duration: 0.5 + Math.random() * 0.5
    })), []);

    return (
        <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
            {drops.map(d => (
                <div 
                    key={d.id}
                    className="absolute top-[-20px] w-[2px] h-4 bg-blue-200/60"
                    style={{
                        left: `${d.left}%`,
                        animation: `rain-fall ${d.duration}s linear infinite`,
                        animationDelay: `-${d.delay}s`
                    }}
                />
            ))}
            <style>{`
                @keyframes rain-fall {
                    0% { transform: translateY(0) rotate(15deg); opacity: 0; }
                    10% { opacity: 0.8; }
                    90% { opacity: 0.8; }
                    100% { transform: translateY(70vh) rotate(15deg); opacity: 0; }
                }
            `}</style>
        </div>
    );
};

// Tree Component for the border forest
const Tree = ({ x, y, scale = 1, delay = 0 }: { x: number, y: number, scale?: number, delay?: number }) => (
    <div 
        className="absolute z-20 pointer-events-none"
        style={{ 
            left: `${x}%`, 
            top: `${y}%`, 
            transform: `scale(${scale})`,
        }}
    >
        {/* Shadow */}
        <div className="absolute top-8 left-1 w-12 h-6 bg-black/20 rounded-full blur-[2px]" />
        
        {/* Trunk */}
        <div className="absolute top-6 left-5 w-4 h-6 bg-[#5D4037] rounded-sm" />

        {/* Leaves layers - Creating a pine/bushy look */}
        <div className="absolute top-0 left-0 w-14 h-14 bg-[#1a4915] rounded-full shadow-inner animate-[sway_3s_ease-in-out_infinite]" style={{ animationDelay: `${delay}s` }} />
        <div className="absolute -top-4 left-1 w-12 h-12 bg-[#26631e] rounded-full shadow-inner animate-[sway_3s_ease-in-out_infinite]" style={{ animationDelay: `${delay + 0.5}s` }} />
        <div className="absolute -top-7 left-2.5 w-9 h-9 bg-[#358028] rounded-full shadow-inner animate-[sway_3s_ease-in-out_infinite]" style={{ animationDelay: `${delay + 1}s` }} />
    </div>
);

// --- Plant Visual Component ---
const PlantVisual = (props: Plant & { onClick: () => void }) => {
  const { 
      id,
      type, 
      stage,
      bloomLevel = 0,
      x, 
      y, 
      variant = 0, 
      decoration = 'none', 
      lastWatered, 
      onClick
  } = props;

  const [visualStage, setVisualStage] = useState(stage);
  const [isWithering, setIsWithering] = useState(false);
  const [elapsed, setElapsed] = useState(Date.now() - lastWatered);

  // Sync elapsed time
  useEffect(() => {
    setElapsed(Date.now() - lastWatered);
    const interval = setInterval(() => setElapsed(Date.now() - lastWatered), 60000);
    return () => clearInterval(interval);
  }, [lastWatered]);

  useEffect(() => {
    if (stage !== visualStage) {
        if (stage === PlantStage.WITHERED) {
            setIsWithering(true);
            const timer = setTimeout(() => {
                setVisualStage(PlantStage.WITHERED);
                setIsWithering(false);
            }, 750);
            return () => clearTimeout(timer);
        } else {
            setVisualStage(stage);
            setIsWithering(false);
        }
    }
  }, [stage, visualStage]);

  const isThirsty = elapsed > 20 * 60 * 60 * 1000 && visualStage !== PlantStage.WITHERED && !isWithering;
  
  const decayProgress = (visualStage !== PlantStage.WITHERED && !isWithering)
    ? Math.max(0, Math.min(1, (elapsed - (WITHER_TIME_MS * 0.5)) / (WITHER_TIME_MS * 0.5)))
    : 0;

  const decayStyle: React.CSSProperties = useMemo(() => {
    if (decayProgress <= 0) return {};
    const seedVal = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const leanDirection = seedVal % 2 === 0 ? 1 : -1;
    const leanAngle = decayProgress * 20 * leanDirection;

    // Apply a weak wobble animation if very thirsty
    const animation = decayProgress > 0.8 ? 'wobble-weak 3s ease-in-out infinite' : undefined;

    return {
        filter: `sepia(${decayProgress * 0.6}) saturate(${1 - decayProgress * 0.6}) brightness(${1 - decayProgress * 0.1})`,
        transform: `scaleY(${1 - decayProgress * 0.15}) rotate(${leanAngle}deg)`,
        transformOrigin: 'bottom center',
        transition: 'filter 1s ease, transform 1s ease',
        animation
    };
  }, [decayProgress, id]);

  const particles = useMemo(() => {
    if (decoration === 'none' || visualStage === PlantStage.WITHERED) return [];
    
    // Deterministic random based on ID
    const seed = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const rng = (min: number, max: number, offset: number) => {
        const x = Math.sin(seed + offset * 45.67) * 10000;
        return (x - Math.floor(x)) * (max - min) + min;
    };

    if (decoration === 'sparkles') {
        return Array.from({ length: 6 }).map((_, i) => ({
            id: i,
            type: 'sparkle',
            x: rng(10, 90, i),
            y: rng(10, 90, i + 10),
            size: rng(3, 6, i + 5),
            delay: rng(0, 2, i + 20)
        }));
    }
    if (decoration === 'glow') {
        return Array.from({ length: 2 }).map((_, i) => ({
            id: i,
            type: 'glow',
            x: 50,
            y: 50,
            size: rng(50, 70, i),
            color: type === 'joy' ? 'bg-yellow-400' : 
                   type === 'love' ? 'bg-rose-400' : 
                   type === 'peace' ? 'bg-sky-400' : 
                   type === 'patience' ? 'bg-purple-400' :
                   'bg-white',
            delay: rng(0, 2, i)
        }));
    }
    if (decoration === 'butterflies') {
        return Array.from({ length: 3 }).map((_, i) => ({
            id: i,
            type: 'butterfly',
            x: rng(0, 100, i),
            y: rng(0, 80, i + 10),
            color: rng(0, 1, i + 30) > 0.5 ? '#60A5FA' : '#F472B6',
            delay: rng(0, 4, i + 40)
        }));
    }
    return [];
  }, [decoration, id, type, visualStage]);

  const getPalette = () => {
    const palettes: any = {
      joy: [['#FACC15', '#78350f', '#FBBF24'], ['#FB923C', '#451a03', '#F97316']],
      love: [['#E11D48', '#BE123C', '#FECDD3'], ['#EC4899', '#DB2777', '#FBCFE8']],
      peace: [['#0EA5E9', '#0369a1', '#BAE6FD'], ['#6366F1', '#312e81', '#E0E7FF']], 
      // ... default fallbacks mapped by type
    };
    const p = palettes[type] || palettes.joy;
    return p[variant % p.length] || p[0];
  };

  const [col1, col2, col3] = getPalette();

  const getBloomScale = () => {
      if (visualStage !== PlantStage.BLOOM) return 'scale-90';
      if (bloomLevel === 1) return 'scale-75';
      if (bloomLevel === 2) return 'scale-90';
      if (bloomLevel >= 3) return 'scale-110';
      return 'scale-90';
  }

  const renderVisuals = () => {
      // Visual adjustments for decay
      const droopY = decayProgress * 12; // Leaves droop significantly
      const droopX = decayProgress * 4;  // Leaves shrivel inward slightly
      const stemColor = decayProgress > 0.4 ? "#7c8538" : "#15803d"; // Stem browns
      const leafFill = decayProgress > 0.4 ? "#8da832" : "#4ADE80";  // Leaves yellow
      const leafStroke = decayProgress > 0.4 ? "#5c6628" : "#22c55e";

      if (visualStage === PlantStage.SEED) {
          return (
              <svg viewBox="0 0 24 24" className="w-8 h-8 overflow-visible drop-shadow-md">
                  <ellipse cx="12" cy="21" rx="6" ry="3" fill="#3E2723" opacity="0.6" />
                  <path d="M12 21 C12 21 8 16 12 12 C16 16 12 21 12 21Z" fill="#795548" stroke="#3E2723" strokeWidth="0.5"/>
              </svg>
          );
      }
      if (visualStage === PlantStage.SPROUT) {
          return (
              <svg viewBox="0 0 24 24" className="w-12 h-12 overflow-visible origin-bottom drop-shadow-md">
                   <path d="M12 22 Q12 16 12 12" stroke={decayProgress > 0.4 ? "#8da832" : "#4ADE80"} strokeWidth="3" strokeLinecap="round" fill="none" />
                   {/* Leaves with droop logic */}
                   <path 
                      d={`M12 12 Q${8 - droopX} ${8 + droopY} ${6 + droopX} ${11 + droopY}`} 
                      fill={leafFill} stroke={leafStroke} strokeWidth="0.5"
                   />
                   <path 
                      d={`M12 12 Q${16 + droopX} ${8 + droopY} ${18 - droopX} ${11 + droopY}`} 
                      fill={leafFill} stroke={leafStroke} strokeWidth="0.5"
                   />
              </svg>
          );
      }
      // Bloom/Mature - Generic Flower structure
      return (
          <svg viewBox="0 0 24 24" className={`w-16 h-16 overflow-visible origin-bottom transition-all duration-500 ${getBloomScale()}`}>
              {/* Stem */}
              <path d="M12 22 V 12" stroke={stemColor} strokeWidth="3" strokeLinecap="round" />
              
              {/* Leaves Drooping */}
              <path 
                  d={`M12 18 Q ${9 - droopX} ${18 + droopY} ${8} ${16 + droopY}`} 
                  stroke={stemColor} strokeWidth="2" fill="none" 
              />
              <path 
                  d={`M12 16 Q ${15 + droopX} ${16 + droopY} ${16} ${14 + droopY}`} 
                  stroke={stemColor} strokeWidth="2" fill="none" 
              />
              
              {/* Flower Head Droop */}
              <g transform={`translate(12, ${10 + droopY * 0.5}) rotate(${decayProgress * 25})`} style={{transformOrigin: '12px 22px'}}>
                  <circle r="6" fill={col1} />
                  <circle r="3" fill={col2} />
                  <circle r="1.5" fill={col3 || '#fff'} />
                  {[0,45,90,135,180,225,270,315].map(d => (
                      <circle key={d} r="2" cx={Math.cos(d*Math.PI/180)*6} cy={Math.sin(d*Math.PI/180)*6} fill={col1} />
                  ))}
              </g>
          </svg>
      );
  };

  return (
    <div 
        onClick={onClick}
        className={`absolute cursor-pointer select-none touch-manipulation group z-30`}
        style={{
            left: `${x}%`,
            top: `${y}%`,
            width: '64px',
            height: '64px',
            transform: 'translate(-50%, -100%)', // Anchor bottom-center of this box to the x,y coordinate
            zIndex: Math.floor(y), // Simple depth sorting
            ...decayStyle
        }}
    >
        {/* Isometric Shadow */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-3 bg-black/20 rounded-[100%] blur-[2px] -z-10 transition-transform group-hover:scale-110"></div>

        {/* Decoration Rendering (Background Layer) */}
        <div className="absolute inset-0 pointer-events-none">
            {particles.map(p => {
                if (p.type === 'glow') {
                     return (
                         <div 
                            key={p.id}
                            className={`absolute rounded-full blur-xl animate-pulse opacity-40 ${p.color}`}
                            style={{
                                left: `${p.x}%`,
                                top: `${p.y}%`,
                                width: `${p.size}px`,
                                height: `${p.size}px`,
                                transform: 'translate(-50%, -50%)',
                                zIndex: -5,
                                animationDuration: '3s',
                                animationDelay: `${p.delay}s`
                            }}
                         />
                     );
                }
                return null;
            })}
        </div>

        {/* Plant Visual Wrapper - Relative z-0 to sit above background effects */}
        <div className={`relative z-0 transition-transform duration-300 ${visualStage >= PlantStage.BLOOM && decayProgress < 0.1 ? 'sway-anim' : ''} group-hover:-translate-y-1 flex items-end justify-center h-full pb-1`}>
            {renderVisuals()}
        </div>
        
        {/* Foreground Decoration Rendering (Sparkles, Butterflies) */}
        <div className="absolute inset-0 pointer-events-none z-10">
            {particles.map(p => {
                if (p.type === 'sparkle') {
                     return (
                         <div 
                            key={p.id}
                            className="absolute bg-yellow-200 rounded-full twinkle-anim shadow-[0_0_5px_rgba(253,224,71,0.8)]"
                            style={{
                                left: `${p.x}%`,
                                top: `${p.y}%`,
                                width: `${p.size}px`,
                                height: `${p.size}px`,
                                animationDelay: `${p.delay}s`
                            }}
                         />
                     );
                }
                if (p.type === 'butterfly') {
                     return (
                         <div 
                            key={p.id}
                            className="absolute w-2 h-2 flutter-anim"
                            style={{
                                left: `${p.x}%`,
                                top: `${p.y}%`,
                                backgroundColor: p.color,
                                borderRadius: '50% 50% 0 50%',
                                transformOrigin: 'center',
                                animationDelay: `${p.delay}s`
                            }}
                         />
                     );
                }
                return null;
            })}
        </div>

        {/* Indicators */}
        {isThirsty && (
             <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-white/90 px-2 py-0.5 rounded-full text-[10px] font-bold text-blue-500 shadow-md animate-bounce border border-blue-100 z-40">
                Thirsty
             </div>
        )}

        {/* Harvest Indicator for Fully Bloomed (Level 3) */}
        {visualStage === PlantStage.BLOOM && bloomLevel >= 3 && !isWithering && (
            <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-amber-100 px-2 py-1 rounded-full shadow-md pointer-events-none animate-bounce border border-amber-300 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-50">
                <HarvestIcon className="w-3 h-3 text-amber-700" />
            </div>
        )}
        
        <style>{`
            @keyframes wobble-weak {
              0% { transform: rotate(0deg); }
              15% { transform: rotate(-3deg); }
              30% { transform: rotate(2deg); }
              45% { transform: rotate(-1deg); }
              60% { transform: rotate(1deg); }
              100% { transform: rotate(0deg); }
            }
        `}</style>
    </div>
  );
};

export const Garden: React.FC<GardenProps> = ({ plants, onPlantClick }) => {
    // Precompute static environment positions to avoid re-renders
    const trees = useMemo(() => {
        const t = [];
        // Top Forest (Dense)
        for(let i=0; i<20; i++) t.push({ id: `t-top-${i}`, x: Math.random() * 100, y: Math.random() * 15 - 10, scale: 0.8 + Math.random()*0.4, delay: Math.random() });
        // Right Forest
        for(let i=0; i<10; i++) t.push({ id: `t-right-${i}`, x: 90 + Math.random() * 20, y: Math.random() * 100, scale: 0.9 + Math.random()*0.5, delay: Math.random() });
        // Bottom Right Cluster
        for(let i=0; i<5; i++) t.push({ id: `t-br-${i}`, x: 70 + Math.random() * 30, y: 85 + Math.random() * 15, scale: 1 + Math.random()*0.3, delay: Math.random() });
        return t;
    }, []);

    return (
        <div className="relative w-full h-[65vh] min-h-[450px] overflow-hidden rounded-b-[2.5rem] shadow-2xl bg-[#599620] border-b-8 border-[#3f6b16] select-none">
             {/* Background Decor */}
             <div className="absolute inset-0 opacity-30 pointer-events-none mix-blend-overlay" style={{backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '20px 20px'}}></div>
            
             {/* Sun */}
             <div className="absolute top-6 right-6 w-20 h-20 bg-yellow-300 rounded-full shadow-[0_0_60px_rgba(253,224,71,0.8)] animate-pulse pointer-events-none"></div>

             {/* Clouds */}
             <div className="absolute top-12 left-[-10%] w-32 h-10 bg-white/70 rounded-full blur-md animate-[drift_30s_linear_infinite] opacity-80 pointer-events-none"></div>
             <div className="absolute top-24 left-[110%] w-40 h-12 bg-white/60 rounded-full blur-md animate-[drift_45s_linear_infinite_reverse] opacity-80 pointer-events-none"></div>

             {/* Background Trees */}
             <Tree x={2} y={52} scale={0.7} delay={0} />
             <Tree x={12} y={48} scale={0.5} delay={1.2} />
             <Tree x={88} y={50} scale={0.6} delay={2.5} />
             <Tree x={96} y={54} scale={0.8} delay={0.4} />

             {/* Ground */}
             <div className="absolute bottom-0 w-full h-[45%] bg-gradient-to-t from-emerald-900 to-emerald-600 rounded-t-[50%] scale-x-150 translate-y-12 shadow-inner pointer-events-none"></div>

             {/* Main Field (Checkerboard Grass) */}
             <div 
                className="absolute inset-4 bg-[#96c93d] rounded-[2rem] shadow-[inset_0_0_20px_rgba(0,0,0,0.2)] overflow-hidden"
                style={{
                    backgroundImage: `
                        linear-gradient(45deg, #8ab339 25%, transparent 25%, transparent 75%, #8ab339 75%, #8ab339),
                        linear-gradient(45deg, #8ab339 25%, transparent 25%, transparent 75%, #8ab339 75%, #8ab339)
                    `,
                    backgroundPosition: '0 0, 25px 25px',
                    backgroundSize: '50px 50px'
                }}
            >
                {/* Subtle Texture Overlay */}
                <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/grass.png')] mix-blend-overlay"></div>
                
                {/* Mown Border Effect */}
                <div className="absolute inset-0 border-[16px] border-[#81b835]/50 rounded-[2rem] pointer-events-none"></div>

                {/* Plants Layer - Rendered ON the grass */}
                {plants.map(plant => (
                    <PlantVisual 
                        key={plant.id} 
                        {...plant} 
                        onClick={() => onPlantClick(plant.id)} 
                    />
                ))}
                
                {plants.length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="bg-black/10 px-4 py-2 rounded-full backdrop-blur-sm">
                            <p className="text-[#3f6b16] font-bold text-sm uppercase tracking-widest opacity-70">Territory Clear</p>
                        </div>
                    </div>
                )}
            </div>

             {/* Left/Bottom Water Edge */}
             <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-[#4fa4f4] rotate-45 transform origin-bottom-left shadow-[0_0_20px_rgba(0,0,0,0.2)] z-10 overflow-hidden border-r-8 border-[#e2d5b6]">
                  {/* Waves */}
                  <div className="absolute inset-0 opacity-30 animate-[pulse_3s_ease-in-out_infinite]">
                     <div className="absolute top-1/2 left-0 w-full h-2 bg-white/40 skew-x-12"></div>
                     <div className="absolute top-1/3 left-0 w-full h-2 bg-white/30 skew-x-12"></div>
                  </div>
                  {/* Foam */}
                  <div className="absolute right-0 top-0 bottom-0 w-2 bg-white/60 blur-[2px]"></div>
             </div>

             {/* Decorative Stones */}
             <div className="absolute bottom-[10%] left-[12%] w-6 h-4 bg-slate-500 rounded-lg z-10 shadow-lg" />
             <div className="absolute bottom-[5%] left-[20%] w-4 h-3 bg-slate-400 rounded-full z-10 shadow-md" />

             {/* Forest Borders */}
             {trees.map(t => (
                 <Tree key={t.id} {...t} />
             ))}
             
             {/* Random Rocks */}
             <div className="absolute top-[5%] right-[2%] w-8 h-6 bg-[#795548] rounded-xl z-20 shadow-xl" />
             <div className="absolute top-[2%] right-[8%] w-5 h-5 bg-[#5d4037] rounded-full z-20" />

             {/* Weather Overlay */}
             <RainSystem />

             {/* Lighting Overlay */}
             <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-transparent via-white/5 to-yellow-100/10 z-50 rounded-b-[2.5rem]"></div>
             
             {/* CSS for animations */}
             <style>{`
                @keyframes drift {
                    from { transform: translateX(-20vw); }
                    to { transform: translateX(120vw); }
                }
                @keyframes sway {
                    0%, 100% { transform: rotate(-2deg); }
                    50% { transform: rotate(2deg); }
                }
                .sway-anim { animation: sway 3s ease-in-out infinite; }
                
                @keyframes twinkle {
                    0%, 100% { opacity: 0.3; transform: scale(0.8); }
                    50% { opacity: 1; transform: scale(1.2); }
                }
                .twinkle-anim { animation: twinkle 1.5s ease-in-out infinite; }

                @keyframes flutter {
                     0%, 100% { transform: translate(0,0) rotate(0deg); }
                     25% { transform: translate(5px, -5px) rotate(10deg); }
                     50% { transform: translate(0, -10px) rotate(0deg); }
                     75% { transform: translate(-5px, -5px) rotate(-10deg); }
                }
                .flutter-anim { animation: flutter 4s ease-in-out infinite; }
             `}</style>
        </div>
    );
}