import { useEffect, useRef, useState, useCallback } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { calculateEAR, calculateMAR, L_EYE, R_EYE, MOUTH_V, MOUTH_H } from '../utils/cvMath';

export const useFaceDetection = (onResults) => {
  const [landmarker, setLandmarker] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const videoRef = useRef(null);
  const requestRef = useRef();

  useEffect(() => {
    const initDetector = async () => {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );
        const detector = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
            delegate: "GPU"
          },
          outputFaceBlendshapes: true,
          runningMode: "VIDEO",
          numFaces: 1
        });
        setLandmarker(detector);

        // Start Camera
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        setIsLoading(false);
      } catch (err) {
        console.error("Initialization Error:", err);
        let msg = "Failed to start camera or AI model";
        if (err.name === "NotReadableError") {
          msg = "🚨 CAMERA IN USE: Please close other tabs or apps using the webcam.";
        } else if (err.name === "NotAllowedError") {
          msg = "🚨 PERMISSION DENIED: Please allow camera access in browser settings.";
        }
        setError(msg);
        setIsLoading(false);
      }
    };
    initDetector();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const onResultsRef = useRef(onResults);
  useEffect(() => {
    onResultsRef.current = onResults;
  }, [onResults]);

  const [bpm, setBpm] = useState(0);
  const pulseBuffer = useRef([]);
  const lastBpmCalc = useRef(0);

  const calculateBPM = useCallback((intensity) => {
    const now = performance.now();
    pulseBuffer.current.push({ t: now, v: intensity });
    if (pulseBuffer.current.length > 300) pulseBuffer.current.shift(); // 10s at 30fps

    if (now - lastBpmCalc.current > 1000 && pulseBuffer.current.length > 60) {
      const values = pulseBuffer.current.map(p => p.v);
      const mean = values.reduce((a, b) => a + b) / values.length;
      const centered = values.map(v => v - mean);
      
      // Simplified peak detection
      let peaks = 0;
      for (let i = 1; i < centered.length - 1; i++) {
        if (centered[i] > 0 && centered[i] > centered[i-1] && centered[i] > centered[i+1]) {
          peaks++;
        }
      }
      
      const duration = (pulseBuffer.current[pulseBuffer.current.length-1].t - pulseBuffer.current[0].t) / 1000;
      const calculated = Math.round((peaks / duration) * 60);
      
      if (calculated > 50 && calculated < 120) {
        setBpm(calculated);
      }
      lastBpmCalc.current = now;
    }
    return bpm;
  }, [bpm]);

  const detect = useCallback(() => {
    if (landmarker && videoRef.current && videoRef.current.readyState === 4) {
      const startTimeMs = performance.now();
      const results = landmarker.detectForVideo(videoRef.current, startTimeMs);
      
      if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        const lm = results.faceLandmarks[0];
        const ear = (calculateEAR(lm, L_EYE) + calculateEAR(lm, R_EYE)) / 2;
        const mar = calculateMAR(lm, MOUTH_V, MOUTH_H);
        
        // rPPG: Extract color info from forehead (landmark 10)
        // Simplified: use the average of a few points
        const currentBpm = calculateBPM(lm[10].x + lm[10].y + lm[10].z);

        onResultsRef.current({
          ear,
          mar,
          bpm: currentBpm,
          landmarks: lm,
          faceDetected: true,
          timestamp: startTimeMs
        });
      } else {
        onResultsRef.current({ faceDetected: false });
      }
    }
    requestRef.current = requestAnimationFrame(detect);
  }, [landmarker, calculateBPM]);

  useEffect(() => {
    if (landmarker) {
      requestRef.current = requestAnimationFrame(detect);
    }
    return () => cancelAnimationFrame(requestRef.current);
  }, [landmarker, detect]);

  return { videoRef, isLoading, bpm };
};
