import { useState, useCallback, useRef } from 'react';
import { useSpeech } from '@/contexts/SpeechContext';
import { EarconType } from '@/types/speech';

export interface VisionState {
  isAnalyzing: boolean;
  latestDescription: string;
  error: string | null;
}

export function useVision() {
  const { speak, playEarcon, state: speechState } = useSpeech();
  
  const [visionState, setVisionState] = useState<VisionState>({
    isAnalyzing: false,
    latestDescription: '',
    error: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const processImage = useCallback(async (imageB64: string | null) => {
    if (!imageB64) return;

    // Cancel ongoing requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setVisionState({
      isAnalyzing: true,
      latestDescription: '',
      error: null
    });

    // Announce analysis start immediately
    speak("Analyzing your surroundings...", { interruptible: true });
    playEarcon(EarconType.PROCESSING);
    
    let builtDescription = "";

    try {
      const response = await fetch('http://localhost:8000/process-vision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ image: imageB64 }),
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error("Failed to connect to AI server");
      }

      // Read SSE stream
      const reader = response.body?.getReader();
      const decoder = new TextDecoder("utf-8");

      if (!reader) throw new Error("No response body");

      let partialLine = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = (partialLine + chunk).split('\n');
        partialLine = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            if (!dataStr) continue;
            
            try {
              const data = JSON.parse(dataStr);

              switch (data.type) {
                case 'warning':
                  // Example: "Move the camera slightly up"
                  playEarcon(EarconType.ERROR);
                  speak(data.message, { priority: 'high' });
                  break;
                case 'text':
                  // High speed OCR text found!
                  playEarcon(EarconType.SUCCESS);
                  speak(`Text detected: ${data.message}`);
                  builtDescription += `Text: ${data.message}. `;
                  break;
                case 'scene_chunk':
                  // Stream chunks
                  builtDescription += data.text;
                  setVisionState(prev => ({ ...prev, latestDescription: builtDescription }));
                  break;
                case 'object':
                  // Mock spatial audio integration
                  const panVal = data.position === 'left' ? -1 : (data.position === 'right' ? 1 : 0);
                  playEarcon(EarconType.SUCCESS, panVal);
                  speak(data.label);
                  break;
                case 'done':
                  setVisionState(prev => ({ ...prev, isAnalyzing: false }));
                  // Final description reading if any was built and not interrupted
                  if (builtDescription) {
                    // Speak the final complete description
                    // (we could also speak it chunk by chunk, but doing it whole avoids choppy TTS output for older OS APIs)
                    speak(builtDescription); 
                  }
                  break;
                case 'error':
                  throw new Error(data.message);
              }
            } catch (e) {
              console.error("Error parsing SSE JSON", e);
            }
          }
        }
      }

    } catch (err: any) {
      if (err.name !== 'AbortError') {
        playEarcon(EarconType.ERROR);
        setVisionState(prev => ({ ...prev, isAnalyzing: false, error: err.message }));
        speak(`Error: ${err.message}`);
      }
    } finally {
      abortControllerRef.current = null;
    }
  }, [speak, playEarcon]);

  const cancelAnalysis = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setVisionState(prev => ({ ...prev, isAnalyzing: false }));
    }
  }, []);

  return {
    ...visionState,
    processImage,
    cancelAnalysis
  };
}
