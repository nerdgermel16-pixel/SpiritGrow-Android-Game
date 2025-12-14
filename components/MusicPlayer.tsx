import React, { useState, useRef, useEffect } from 'react';
import { PlayIcon, PauseIcon } from './Icons';

interface MusicPlayerProps {
    volume: number;
}

export const MusicPlayer = ({ volume }: MusicPlayerProps) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [hasError, setHasError] = useState(false);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    // Source: Peaceful Piano Music (Royalty Free via Pixabay)
    // Using a reliable CDN link to prevent "Format Error" / Hotlinking issues
    const MUSIC_URL = "https://cdn.pixabay.com/audio/2022/10/18/audio_31c2730e64.mp3";

    useEffect(() => {
        if (audioRef.current) {
            audioRef.current.volume = volume;
        }
    }, [volume]);

    const handleToggle = () => {
        if (!audioRef.current) return;

        // Retry logic if in error state
        if (hasError) {
            setHasError(false);
            audioRef.current.load();
        }

        if (isPlaying) {
            audioRef.current.pause();
            setIsPlaying(false);
        } else {
            const playPromise = audioRef.current.play();
            if (playPromise !== undefined) {
                playPromise
                    .then(() => {
                        setIsPlaying(true);
                        setHasError(false);
                    })
                    .catch(error => {
                        console.warn("Playback prevented:", error.message);
                        setIsPlaying(false);
                        // Do not set global error for simple autoplay blocks, only for load failures
                    });
            }
        }
    };

    return (
        <div className={`fixed bottom-4 right-4 z-[115] flex items-center gap-2 bg-white/90 backdrop-blur-md p-2 rounded-full shadow-lg border transition-all hover:scale-105 ${hasError ? 'border-red-400' : 'border-emerald-100'}`}>
            <audio 
                ref={audioRef} 
                src={MUSIC_URL} 
                loop 
                preload="auto"
                // Removed crossOrigin="anonymous" to prevent format errors with certain CDNs
                onError={(e) => {
                    const error = e.currentTarget.error;
                    console.error("Audio Load Error:", error ? `${error.code}: ${error.message}` : "Unknown Error");
                    setHasError(true);
                    setIsPlaying(false);
                }}
            />
            
            <button 
                onClick={handleToggle} 
                className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${hasError ? 'bg-red-100 text-red-500' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'}`}
                title={hasError ? "Playback Error (Click to retry)" : (isPlaying ? "Pause Music" : "Play Music")}
            >
                {hasError ? (
                    <span className="font-bold text-xs">!</span>
                ) : (
                    isPlaying ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5 ml-0.5" />
                )}
            </button>
        </div>
    );
};
