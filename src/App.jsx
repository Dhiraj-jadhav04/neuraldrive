import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useFaceDetection } from './hooks/useFaceDetection';
import { AlertTriangle, Gauge, Heart, Activity, CameraOff, Download, Play, Square } from 'lucide-react';
import jsPDF from 'jspdf';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const EAR_THRESHOLD = 0.20;
const MAR_THRESHOLD = 0.42;
const FPS = 30;

export default function App() {
  const [isRunning, setIsRunning] = useState(false);
  const [metrics, setMetrics] = useState({ ear: 0, mar: 0, faceDetected: false });
  const [history, setHistory] = useState([]);
  const [drowsyCount, setDrowsyCount] = useState(0);
  const [yawnCount, setYawnCount] = useState(0);
  const [alert, setAlert] = useState(null);
  const [sessionLog, setSessionLog] = useState([]);

  const eyesClosedRef = useRef(0);
  const faceMissingRef = useRef(0);
  const yawnActiveRef = useRef(false);
  const lastAlertTime = useRef(0);

  const speak = (msg) => {
    const utterance = new SpeechSynthesisUtterance(msg);
    window.speechSynthesis.speak(utterance);
  };

  const logEvent = (msg) => {
    const time = new Date().toLocaleTimeString();
    setSessionLog(prev => [...prev, { time, msg }]);
  };

  const handleResults = useCallback((res) => {
    console.log("Results received:", res.faceDetected, isRunning);
    if (!isRunning) return;
    setMetrics(res);

    if (res.faceDetected) {
      faceMissingRef.current = 0;
      
      // Eye Logic (1s = 30 frames)
      if (res.ear < EAR_THRESHOLD) {
        eyesClosedRef.current += 1;
      } else {
        eyesClosedRef.current = 0;
      }

      if (eyesClosedRef.current > FPS) {
        setDrowsyCount(c => {
          const newCnt = c + 1;
          logEvent(`⚠️ FATIGUE ALERT: Eye closure > 1s detected (Hit ${newCnt})`);
          if (newCnt >= 2) {
            setAlert("🚨 STOP DRIVING: FATIGUE DETECTED 🚨");
            speak("Stop driving you are sleepy or drowsy");
          }
          return newCnt;
        });
        eyesClosedRef.current = 0;
      }

      // Yawn Logic (Detect yawn > 1s)
      if (res.mar > MAR_THRESHOLD) {
        if (!yawnActiveRef.current) {
          yawnActiveRef.current = Date.now();
        } else if (Date.now() - yawnActiveRef.current > 1000) {
          setYawnCount(c => {
            const newCnt = c + 1;
            logEvent(`⚠️ YAWN ALERT: Deep yawn detected (Hit ${newCnt})`);
            if (newCnt >= 2) {
              setAlert("🚨 CRITICAL: EXCESSIVE YAWNING 🚨");
              speak("Stop driving you are drowsy from yawning");
            }
            return newCnt;
          });
          yawnActiveRef.current = false; // Reset for next yawn
        }
      } else {
        yawnActiveRef.current = false;
      }

      // History
      setHistory(prev => [...prev.slice(-100), { 
        t: new Date().getSeconds(), 
        e: res.ear || 0.0, 
        m: res.mar || 0.0,
        b: res.bpm || 0.0
      }]);
    } else {
      faceMissingRef.current += 1;
      if (faceMissingRef.current > 60) { // 2s
        setAlert("⚠️ WARNING: FACE NOT VISIBLE! ⚠️");
      }
      setMetrics({ ear: 0, mar: 0, bpm: 0, faceDetected: false });
    }
  }, [isRunning]);

  const { videoRef, isLoading, error: detectError } = useFaceDetection(handleResults);

  const toggleIgnition = () => {
    console.log("Toggle Ignition clicked. Current state:", isRunning);
    if (!isRunning) {
      setIsRunning(true);
      setDrowsyCount(0);
      setYawnCount(0);
      setSessionLog([]);
      setHistory([]);
      logEvent("ENGINE STARTED: NEURAL BIOMETRICS ACTIVE");
    } else {
      setIsRunning(false);
      logEvent("ENGINE STOPPED");
      setAlert(null);
    }
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(22);
    doc.text("Safe - Drive AI: Performance Report", 10, 20);
    doc.setFontSize(14);
    doc.text(`User Identity: SafeDriver-01`, 10, 35);
    doc.text(`Final Safety Score: ${Math.max(0, 100 - (drowsyCount * 25 + yawnCount * 15))}%`, 10, 45);
    doc.text(`Average BPM: ${history.length > 0 ? (history.reduce((a,b)=>a+b.b,0)/history.length).toFixed(0) : 'N/A'}`, 10, 55);
    
    doc.text("Session Intelligence Log:", 10, 75);
    sessionLog.forEach((log, i) => {
      doc.text(`[${log.time}] - ${log.msg}`, 10, 85 + (i * 7));
    });
    doc.save("safedrive_neural_report.pdf");
  };

  const canvasRef = useRef(null);

  useEffect(() => {
    if (!isRunning || !metrics.landmarks || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    const video = videoRef.current;
    if (!video) return;

    canvasRef.current.width = video.videoWidth;
    canvasRef.current.height = video.videoHeight;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    // Draw Eye Targets (Retina Scan)
    const drawTarget = (eyeIdx) => {
      const p = metrics.landmarks[eyeIdx];
      const x = p.x * ctx.canvas.width;
      const y = p.y * ctx.canvas.height;
      
      ctx.strokeStyle = '#00ffcc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 25, 0, Math.PI * 2);
      ctx.stroke();

      // Scan Line
      const scanY = y - 25 + (Math.sin(Date.now() / 200) * 25 + 25);
      ctx.beginPath();
      ctx.moveTo(x - 20, scanY);
      ctx.lineTo(x + 20, scanY);
      ctx.stroke();
    };

    drawTarget(33); // Left eye
    drawTarget(263); // Right eye

    // Bio HUD
    ctx.font = 'bold 16px Roboto Mono';
    ctx.fillStyle = '#00ffcc';
    ctx.fillText(`BIOMETRICS: ${metrics.bpm || '--'} BPM`, 20, 30);
    ctx.fillText(`ID: SAFE-DRIVER-01`, 20, 55);

  }, [metrics, isRunning]);

  return (
    <div className="app-container">
      <header className="header">
        <div className="logo">Safe - Drive AI</div>
        <div className="status-box">
          <span className={`status-indicator ${isRunning ? 'status-online' : 'status-offline'}`}></span>
          {isRunning ? "SYSTEM ARMED" : "SYSTEM STANDBY"}
        </div>
      </header>

      <main className="main-layout">
        <section className="card cam-section">
          <h2>Neural Video Feed</h2>
          <div className="neural-feed-container">
            <video ref={videoRef} className="video-feed" autoPlay playsInline muted />
            <canvas ref={canvasRef} className="overlay-canvas" />
            {detectError && <div className="alert-overlay" style={{ background: 'rgba(255,0,0,0.8)' }}>{detectError}</div>}
            {alert && <div className="alert-overlay">{alert}</div>}
          </div>
          
          <div style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem' }}>
            <button className={`btn ${isRunning ? 'btn-outline' : 'btn-primary'}`} onClick={toggleIgnition}>
              {isRunning ? <Square size={20} /> : <Play size={20} />}
              <span style={{ marginLeft: '10px' }}>{isRunning ? "Stop Engine" : "Ignition Start"}</span>
            </button>
            {!isRunning && sessionLog.length > 0 && (
              <button className="btn btn-outline" onClick={exportPDF}>
                <Download size={20} />
                <span style={{ marginLeft: '10px' }}>Export PDF</span>
              </button>
            )}
          </div>
        </section>

        <section className="card metrics-section">
          <h2>Real-time Analytics</h2>
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-label">EYE ASPECT (EAR)</div>
              <div className="metric-value">{(metrics.ear || 0).toFixed(2)}</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">MOUTH ASPECT (MAR)</div>
              <div className="metric-value">{(metrics.mar || 0).toFixed(2)}</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">FATIGUE HITS</div>
              <div className="metric-value">{drowsyCount} / 2</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">YAWN EVENTS</div>
              <div className="metric-value">{yawnCount} / 2</div>
            </div>
            <div className="metric-card" style={{ borderLeftColor: '#ff0055' }}>
              <div className="metric-label">💓 HEART RATE (BPM)</div>
              <div className="metric-value">{(metrics.bpm || 0)}</div>
            </div>
          </div>

          <div style={{ marginTop: '2rem', height: '200px' }}>
            <Line 
              data={{
                labels: history.map((_, i) => i),
                datasets: [
                  { label: 'EAR', data: history.map(h => h.e), borderColor: '#00ffcc', tension: 0.4 },
                  { label: 'MAR', data: history.map(h => h.m), borderColor: '#ff00ff', tension: 0.4 },
                  { label: 'BPM', data: history.map(h => h.b / 120), borderColor: '#ff0055', tension: 0.4 }
                ]
              }}
              options={{ responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 0.6 } } }}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
