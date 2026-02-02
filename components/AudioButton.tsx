import React, { useState, useRef, useEffect } from 'react';
import { fetchGeminiAudioData } from '../services/ttsService';
import { audioManager } from '../services/audioManager';

interface AudioButtonProps {
  text: string;
  autoPlay?: boolean;
}

type AudioState = 'idle' | 'loading' | 'playing' | 'ready';

const AudioButton: React.FC<AudioButtonProps> = ({ text, autoPlay = false }) => {
  const [status, setStatus] = useState<AudioState>('idle');
  const audioDataRef = useRef<string | null>(null); // Store Data URI directly
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    // Reset cache on text change
    audioDataRef.current = null;
    
    // Auto-play attempt (Optional)
    if (autoPlay && status === 'idle') {
      handlePlayClick(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);


  const playGoogleFallback = async () => {
    try {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=th&client=tw-ob`;
        // We can use the audioManager for fallback too to ensure it plays on the same "channel"
        await audioManager.playCached(url);
    } catch (e) {
        throw new Error("Google TTS failed");
    }
  };

  const playNativeFallback = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'th-TH'; 
        utterance.rate = 0.9;
        utterance.onstart = () => { if(mountedRef.current) setStatus('playing'); };
        utterance.onend = () => { if(mountedRef.current) setStatus('idle'); };
        utterance.onerror = () => { if(mountedRef.current) setStatus('idle'); };
        window.speechSynthesis.speak(utterance);
    } catch (e) {
        if(mountedRef.current) setStatus('idle');
    }
  };

  const handlePlayClick = async (isUserInteraction: boolean) => {
    if (status === 'playing' || status === 'loading') return;

    if(mountedRef.current) setStatus('loading');

    try {
      // 1. Cached?
      if (audioDataRef.current) {
        await audioManager.playCached(audioDataRef.current);
      } 
      // 2. Fetch & Play (Keep-Alive handled internally)
      else {
        // We pass the fetcher function to the manager
        // The manager will start playing silence IMMEDIATELY, then call this fetcher
        await audioManager.playWithFetch(async () => {
           const uri = await fetchGeminiAudioData(text);
           audioDataRef.current = uri; // Cache it
           return uri;
        });
      }

      // 3. Playback started successfully if we get here
      if(mountedRef.current) setStatus('playing');
      
      // Note: We don't get an 'onended' callback easily from the shared manager 
      // in this simple implementation, so we just set to idle after a timeout 
      // or assume playing state is transient for the UI.
      // For better UI, we can set a timeout roughly matching the word length
      setTimeout(() => {
        if(mountedRef.current) setStatus('idle');
      }, 1500); 

    } catch (error: any) {
      console.warn("Audio playback failed, trying fallback:", error);
      
      try {
        await playGoogleFallback();
        if(mountedRef.current) setStatus('idle');
      } catch (googleError) {
        playNativeFallback();
        // Native fallback handles status internally
      }
    }
  };

  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation(); 
        handlePlayClick(true);
      }}
      disabled={status === 'loading' || status === 'playing'}
      type="button" 
      className={`
        flex items-center justify-center gap-2 px-6 py-4 rounded-full text-white font-medium shadow-lg transition-all transform active:scale-95
        ${status === 'loading' ? 'bg-indigo-400 cursor-wait' : 
          status === 'playing' ? 'bg-green-500 cursor-default' :
          status === 'ready' ? 'bg-amber-500 hover:bg-amber-600 animate-pulse' : 
          'bg-indigo-600 hover:bg-indigo-700 hover:shadow-xl'}
      `}
    >
      {status === 'loading' ? (
        <span className="flex space-x-1">
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_0ms]"></span>
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_200ms]"></span>
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_400ms]"></span>
        </span>
      ) : status === 'playing' ? (
        <>
           <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 animate-pulse">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 11-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 011.06-1.06 4.25 4.25 0 010 6.014.75.75 0 01-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 010-1.06z" />
          </svg>
          <span>재생 중...</span>
        </>
      ) : status === 'ready' ? (
        <>
           <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
            <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
          </svg>
           <span>재생 (준비됨)</span>
        </>
      ) : (
        <>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 11-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 011.06-1.06 4.25 4.25 0 010 6.014.75.75 0 01-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 010-1.06z" />
            <path d="M16.463 8.288a.75.75 0 011.06 0 2.75 2.75 0 010 3.892.75.75 0 01-1.06-1.06 1.25 1.25 0 000-1.772.75.75 0 010-1.06z" />
          </svg>
          <span>듣기</span>
        </>
      )}
    </button>
  );
};

export default AudioButton;