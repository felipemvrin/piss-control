import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  SafeAreaView,
  useWindowDimensions,
  Platform,
  Animated,
  AppState,
  ScrollView,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GLView } from 'expo-gl';
import { DeviceMotion } from 'expo-sensors';
import * as Haptics from 'expo-haptics';
import { BathroomScene } from './src/game/BathroomScene';
import { AimState, MotionSample, normalizeAim } from './src/game/aim';
import { AudioManager } from './src/audio/AudioManager';
import { levelForScore, levels, loadProgress, saveProgress, type Progress } from './src/game/progression';
import { calculateResult, newGameStats, recordImpact } from './src/game/score';

type GameMode = 'intro' | 'ready' | 'transition' | 'playing' | 'action' | 'paused' | 'result';

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export default function App() {
  const { width, height } = useWindowDimensions();
  const [mode, setMode] = useState<GameMode>('intro');
  const [sensorAvailable, setSensorAvailable] = useState(false);
  const [calibrated, setCalibrated] = useState(false);
  const [aim, setAim] = useState<AimState>({ x: 0, y: 0 });
  const [power, setPower] = useState(0);
  const [charging, setCharging] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [message, setMessage] = useState('CALIBRA PARA COMENZAR');
  const latestSample = useRef<MotionSample | null>(null);
  const neutral = useRef<MotionSample | null>(null);
  const aimRef = useRef<AimState>({ x: 0, y: 0 });
  const powerRef = useRef(0);
  const chargingRef = useRef(false);
  const modeRef = useRef<GameMode>('ready');
  const sceneRef = useRef<BathroomScene | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.2);
  const [ambientVolume, setAmbientVolume] = useState(0.5);
  const [effectsVolume, setEffectsVolume] = useState(0.7);
  const [sensitivity, setSensitivity] = useState(1);
  const [deadZone, setDeadZone] = useState(0.035);
  const [smoothing, setSmoothing] = useState(1);
  const [invertX, setInvertX] = useState(false);
  const [invertY, setInvertY] = useState(false);
  const controlSettings = useRef({ sensitivity, deadZone, smoothing, invertX, invertY });
  const actionStarted = useRef(0);
  const gameStats = useRef(newGameStats());
  const stabilityRef = useRef(100);
  const lastImpactSound = useRef(0);
  const [cleanliness, setCleanliness] = useState(100);
  const [impactAccuracy, setImpactAccuracy] = useState(0);
  const [resultDetails, setResultDetails] = useState<ReturnType<typeof calculateResult> | null>(null);
  const [remaining, setRemaining] = useState(5);
  const [reticle, setReticle] = useState({ x: 0.5, y: 0.5 });
  const [stability, setStability] = useState(100);
  const [progress, setProgress] = useState<Progress>({ total: 0, record: 0 });
  const progressRef = useRef<Progress>({ total: 0, record: 0 });
  const [progressStatus, setProgressStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const transitionOpacity = useRef(new Animated.Value(0)).current;
  const [levelTransition, setLevelTransition] = useState(false);

  useEffect(() => () => transitionOpacity.stopAnimation(), [transitionOpacity]);

  useEffect(() => {
    let active = true;
    loadProgress().then((saved) => {
      if (!active) return;
      progressRef.current = saved;
      setProgress(saved);
      sceneRef.current?.setLevel(levelForScore(saved.total));
      audioRef.current?.setLevel(levelForScore(saved.total));
      setProgressStatus('loaded');
    }).catch(() => {
      if (active) setProgressStatus('error');
    });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    const audio = new AudioManager();
    audioRef.current = audio;
    audio.setLevel(levelForScore(progressRef.current.total));
    audio.play('ambient');
    audio.play('music');
    return () => {
      audioRef.current = null;
      audio.dispose();
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setVolumes(musicVolume, ambientVolume, effectsVolume, muted);
  }, [musicVolume, ambientVolume, effectsVolume, muted]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    powerRef.current = power;
    sceneRef.current?.setPower(power);
  }, [power]);

  useEffect(() => { stabilityRef.current = stability; }, [stability]);

  useEffect(() => { controlSettings.current = { sensitivity, deadZone, smoothing, invertX, invertY }; }, [sensitivity, deadZone, smoothing, invertX, invertY]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const onKeyDown = (event: KeyboardEvent) => {
        if (modeRef.current !== 'playing' && modeRef.current !== 'action') return;
        const key = event.key.toLowerCase();
        const horizontal = key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : 0;
        const vertical = key === 'arrowup' || key === 'w' ? 1 : key === 'arrowdown' || key === 's' ? -1 : 0;
        if (!horizontal && !vertical) return;
        event.preventDefault();
        const next = {
          x: clamp(aimRef.current.x + horizontal * 0.1, -1, 1),
          y: clamp(aimRef.current.y + vertical * 0.1, -1, 1),
        };
        setStability(Math.round(clamp(100 - Math.hypot(next.x - aimRef.current.x, next.y - aimRef.current.y) * 250, 0, 100)));
        aimRef.current = next;
        setAim(next);
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
    let subscription: { remove: () => void } | undefined;
    let mounted = true;
    DeviceMotion.isAvailableAsync().then((available) => {
      if (mounted) setSensorAvailable(available);
    });
    DeviceMotion.setUpdateInterval(35);
    subscription = DeviceMotion.addListener((data) => {
      const rotation = data.rotation;
      if (!rotation) return;
      // Expo entrega los ángulos de orientación en radianes.
      const sample = {
        beta: rotation.beta * (180 / Math.PI),
        gamma: rotation.gamma * (180 / Math.PI),
      };
      latestSample.current = sample;
      if (neutral.current && (modeRef.current === 'playing' || modeRef.current === 'action')) {
        const difficulty = levels[levelForScore(progressRef.current.total)];
        const settings = controlSettings.current;
        const next = normalizeAim(sample, neutral.current, aimRef.current, difficulty.sensitivity * settings.sensitivity, clamp(difficulty.smoothing * settings.smoothing, 0.03, 1), settings.deadZone, settings.invertX, settings.invertY);
        setStability(Math.round(clamp(100 - Math.hypot(next.x - aimRef.current.x, next.y - aimRef.current.y) * 250, 0, 100)));
        aimRef.current = next;
        setAim(next);
      }
    });
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  useEffect(() => {
    if (!charging || mode !== 'playing') return;
    const timer = setInterval(() => {
      setPower((current) => clamp(current + 2.2, 0, 100));
    }, 35);
    return () => clearInterval(timer);
  }, [charging, mode]);

  const calibrate = useCallback(async () => {
    audioRef.current?.unlock();
    audioRef.current?.play('chime');
    if (Platform.OS === 'web') {
      aimRef.current = { x: 0, y: 0 };
      setAim({ x: 0, y: 0 });
      setCalibrated(true);
      setMode('transition');
      sceneRef.current?.setView('down', () => setMode('playing'));
      setMessage('OBJETIVO: CENTRO DEL INODORO');
      return;
    }
    const sample = latestSample.current;
    if (!sample) {
      setMessage('NO SE DETECTA MOVIMIENTO');
      return;
    }
    neutral.current = { ...sample };
    aimRef.current = { x: 0, y: 0 };
    setAim({ x: 0, y: 0 });
    setCalibrated(true);
    setMode('transition');
    sceneRef.current?.setView('down', () => setMode('playing'));
    setMessage('OBJETIVO: CENTRO DEL INODORO');
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  const recenter = useCallback(async () => {
    if (Platform.OS === 'web') {
      aimRef.current = { x: 0, y: 0 };
      setAim({ x: 0, y: 0 });
      setStability(100);
      return;
    }
    const sample = latestSample.current;
    if (!sample) return;
    neutral.current = { ...sample };
    aimRef.current = { x: 0, y: 0 };
    setAim({ x: 0, y: 0 });
    setStability(100);
    await Haptics.selectionAsync();
  }, []);

  const startCharge = () => {
    if (mode !== 'playing') return;
    chargingRef.current = true;
    setCharging(true);
    powerRef.current = 0;
    setPower(0);
  };

  const stopCharge = () => {
    chargingRef.current = false;
    setCharging(false);
  };

  const finishAction = useCallback(async () => {
    if (modeRef.current !== 'action') return;
    modeRef.current = 'result';
    sceneRef.current?.setAction(false);
    audioRef.current?.stop('liquid');
    const details = calculateResult(gameStats.current, (Date.now() - actionStarted.current) / 1000, powerRef.current);
    const result = details.score;
    setResultDetails(details);
    audioRef.current?.playResult(result);
    const previous = progressRef.current;
    const next = { total: previous.total + result, record: Math.max(previous.record, result) };
    progressRef.current = next;
    setProgress(next);
    void saveProgress(next).then(() => setSaveError(false)).catch(() => setSaveError(true));
    const newLevel = levelForScore(next.total);
    if (newLevel > levelForScore(previous.total)) {
      setAnnouncement(levels[newLevel].name);
      setLevelTransition(true);
      Animated.timing(transitionOpacity, { toValue: 1, duration: 450, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) return;
        sceneRef.current?.setLevel(newLevel);
        audioRef.current?.setLevel(newLevel);
        Animated.sequence([
          Animated.delay(650),
          Animated.timing(transitionOpacity, { toValue: 0, duration: 450, useNativeDriver: true }),
        ]).start(({ finished: completed }) => { if (completed) setLevelTransition(false); });
      });
    }
    setScore(result);
    setMode('result');
    setMessage(details.evaluation);
    if (Platform.OS !== 'web') await Haptics.notificationAsync(
      result >= 70 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
  }, [transitionOpacity]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        audioRef.current?.stop('ambient');
        audioRef.current?.stop('music');
        if (modeRef.current === 'action') void finishAction();
      } else if (state === 'active') {
        audioRef.current?.play('ambient');
        audioRef.current?.play('music');
      }
    });
    return () => subscription.remove();
  }, [finishAction]);

  useEffect(() => {
    if (mode !== 'action') return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, 5 - (Date.now() - actionStarted.current) / 1000);
      setRemaining(seconds);
      if (seconds === 0) void finishAction();
    }, 100);
    return () => clearInterval(timer);
  }, [mode, finishAction]);

  const takeShot = () => {
    if (mode !== 'playing') return;
    chargingRef.current = false;
    setCharging(false);
    gameStats.current = newGameStats();
    setCleanliness(100);
    setImpactAccuracy(0);
    actionStarted.current = Date.now();
    setRemaining(5);
    modeRef.current = 'action';
    setMode('action');
    sceneRef.current?.setAction(true, powerRef.current);
    audioRef.current?.play('chime');
    audioRef.current?.play('liquid');
  };

  const restart = () => {
    setPower(0);
    setCharging(false);
    setScore(null);
    setResultDetails(null);
    setCleanliness(100);
    setMode('ready');
    setCalibrated(false);
    neutral.current = null;
    aimRef.current = { x: 0, y: 0 };
    setAim({ x: 0, y: 0 });
    setStability(100);
    setMessage('CALIBRA PARA COMENZAR');
    setAnnouncement('');
    sceneRef.current?.setView('front');
    sceneRef.current?.clearEffects();
  };

  const onContextCreate = async (gl: any) => {
    sceneRef.current?.dispose();
    const scene = new BathroomScene(gl, width, height);
    sceneRef.current = scene;
    scene.setLevel(levelForScore(progressRef.current.total));
    scene.setAim(aimRef.current);
    scene.setPower(powerRef.current);
    scene.setReticleCallback((x, y) => setReticle({ x, y }));
    scene.setImpactCallback((impact) => {
      if (modeRef.current !== 'action') return;
      recordImpact(gameStats.current, impact, stabilityRef.current);
      audioRef.current?.setFlowIntensity(impact.intensity);
      setCleanliness(Math.max(0, Math.round(100 - gameStats.current.dirt * 4)));
      setImpactAccuracy(Math.round(gameStats.current.inside / gameStats.current.impacts * 100));
      if (Date.now() - lastImpactSound.current > 650) {
        lastImpactSound.current = Date.now();
        audioRef.current?.playImpact(impact.surface, impact.intensity);
      }
    });
    scene.setEnvironmentCallback((sound) => audioRef.current?.play(sound));
    scene.startIntro(() => setMode('ready'), (sound) => audioRef.current?.play(sound));
    scene.start();
  };

  useEffect(() => () => sceneRef.current?.dispose(), []);

  useEffect(() => {
    sceneRef.current?.setAim(aim);
  }, [aim]);

  useEffect(() => {
    sceneRef.current?.resize(width, height);
  }, [width, height]);

  const reticleLeft = reticle.x * width - 13;
  const reticleTop = reticle.y * height - 13;

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      {(mode === 'playing' || mode === 'action') && <View pointerEvents="none" style={[styles.reticle, { left: reticleLeft, top: reticleTop }]}>
        <View style={styles.reticleHorizontal} />
        <View style={styles.reticleVertical} />
        <View style={styles.reticleCore} />
      </View>}
      <SafeAreaView pointerEvents="box-none" style={styles.overlay}>
        <View style={styles.topBar}>
          <View>
            <Text style={styles.brand}>PISS CONTROL</Text>
            <Text style={styles.eyebrow}>BATHROOM SIMULATOR · BUILD 0.2</Text>
          </View>
          <Pressable style={styles.statusPill} onPress={() => { audioRef.current?.unlock(); setSettingsOpen((open) => !open); }} accessibilityLabel="Configuración de audio">
            <View style={[styles.dot, { backgroundColor: sensorAvailable || Platform.OS === 'web' ? '#B7F34A' : '#F87171' }]} />
            <Text style={styles.statusText}>AUDIO {muted ? 'OFF' : 'ON'} · ⚙</Text>
          </Pressable>
        </View>

        {settingsOpen && <ScrollView style={styles.settings} contentContainerStyle={styles.settingsContent}>
          <Pressable onPress={() => setMuted((value) => !value)}><Text style={styles.settingsText}>{muted ? 'ACTIVAR SONIDO' : 'SILENCIAR'}</Text></Pressable>
          <Pressable onPress={() => setMusicVolume((value) => value >= 1 ? 0 : Math.min(1, value + 0.25))}><Text style={styles.settingsText}>MÚSICA {Math.round(musicVolume * 100)}%</Text></Pressable>
          <Pressable onPress={() => setAmbientVolume((value) => value >= 1 ? 0 : Math.min(1, value + 0.25))}><Text style={styles.settingsText}>AMBIENTE {Math.round(ambientVolume * 100)}%</Text></Pressable>
          <Pressable onPress={() => setEffectsVolume((value) => value >= 1 ? 0 : Math.min(1, value + 0.25))}><Text style={styles.settingsText}>EFECTOS {Math.round(effectsVolume * 100)}%</Text></Pressable>
          <Pressable onPress={() => setSensitivity((value) => value >= 1.5 ? 0.5 : value + 0.25)}><Text style={styles.settingsText}>SENSIBILIDAD {Math.round(sensitivity * 100)}%</Text></Pressable>
          <Pressable onPress={() => setDeadZone((value) => value >= 0.1 ? 0 : value === 0 ? 0.035 : 0.1)}><Text style={styles.settingsText}>ZONA MUERTA {Math.round(deadZone * 100)}%</Text></Pressable>
          <Pressable onPress={() => setSmoothing((value) => value >= 1.5 ? 0.5 : value + 0.5)}><Text style={styles.settingsText}>RESPUESTA {Math.round(smoothing * 100)}%</Text></Pressable>
          <Pressable onPress={() => setInvertX((value) => !value)}><Text style={styles.settingsText}>INVERTIR HORIZONTAL {invertX ? 'SÍ' : 'NO'}</Text></Pressable>
          <Pressable onPress={() => setInvertY((value) => !value)}><Text style={styles.settingsText}>INVERTIR VERTICAL {invertY ? 'SÍ' : 'NO'}</Text></Pressable>
        </ScrollView>}

        {mode !== 'intro' && <View style={styles.objective}>
          <Text style={styles.objectiveLabel}>NIVEL {levelForScore(progress.total) + 1} · {levels[levelForScore(progress.total)].name.toUpperCase()}</Text>
          <Text style={styles.objectiveText}>{announcement ? `DESBLOQUEADO: ${announcement.toUpperCase()}` : `${levels[levelForScore(progress.total)].difficulty.toUpperCase()} · CENTRA LA MIRA`}</Text>
        </View>}

        <View style={styles.bottomPanel}>
          {mode === 'intro' ? <Pressable style={styles.secondaryButton} onPress={() => { audioRef.current?.unlock(); sceneRef.current?.skipIntro(); }}><Text style={styles.secondaryButtonText}>SALTAR INTRO</Text></Pressable> : <>
          {(mode === 'playing' || mode === 'action') && <><View style={styles.metricsRow}>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>ESTABILIDAD</Text>
              <Text style={styles.metricValue}>{stability}%</Text>
            </View>
            <View style={[styles.metric, styles.metricCenter]}>
              <Text style={styles.metricLabel}>POTENCIA</Text>
              <Text style={styles.metricValue}>{Math.round(power)}%</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>PRECISIÓN</Text>
              <Text style={styles.metricValue}>{mode === 'action' ? impactAccuracy : Math.round(clamp(100 - Math.hypot(aim.x, aim.y) * 72 / levels[levelForScore(progress.total)].target, 0, 100))}%</Text>
            </View>
          </View>
          <View style={styles.powerTrack}>
            <View style={[styles.powerFill, { width: `${power}%` }]} />
            <View style={styles.powerTarget} />
          </View></>}
          <Text style={styles.message}>{mode === 'ready' && progressStatus === 'error' ? 'NO SE PUDO CARGAR EL PROGRESO' : message}</Text>
          {(mode === 'playing' || mode === 'action') && <Text style={styles.message}>LIMPIEZA {cleanliness}%</Text>}

          {mode === 'ready' && (
            <Pressable
              style={styles.primaryButton}
              onPress={progressStatus === 'error' ? () => { setProgressStatus('loading'); setLoadAttempt((attempt) => attempt + 1); } : calibrate}
              disabled={progressStatus === 'loading'}
            >
              <Text style={styles.primaryButtonText}>{progressStatus === 'loading' ? 'CARGANDO' : progressStatus === 'error' ? 'REINTENTAR' : Platform.OS === 'web' ? 'JUGAR' : sensorAvailable ? 'CALIBRAR Y JUGAR' : 'ESPERANDO SENSOR'}</Text>
            </Pressable>
          )}

          {mode === 'playing' && (
            <View style={styles.controlsRow}>
              <Pressable style={styles.secondaryButton} onPress={recenter}>
                <Text style={styles.secondaryButtonText}>↺ RECENTRAR</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.chargeButton, pressed && styles.chargePressed]}
                onPressIn={startCharge}
                onPressOut={stopCharge}
                onLongPress={() => undefined}
                delayLongPress={10000}
              >
                <Text style={styles.chargeButtonText}>MANTENER</Text>
                <Text style={styles.chargeSubtext}>CARGAR POTENCIA</Text>
              </Pressable>
              <Pressable style={styles.fireButton} onPress={takeShot}>
                <Text style={styles.fireButtonText}>GO</Text>
              </Pressable>
            </View>
          )}

          {mode === 'action' && (
            <View style={styles.controlsRow}><Pressable style={styles.secondaryButton} onPress={recenter}><Text style={styles.secondaryButtonText}>↺ RECENTRAR</Text></Pressable><Pressable style={styles.fireButton} onPress={finishAction}>
              <Text style={styles.fireButtonText}>STOP</Text>
              <Text style={styles.chargeSubtext}>{remaining.toFixed(1)} s</Text>
            </Pressable></View>
          )}

          {mode === 'result' && (
            <><Text style={styles.message}>{levels[levelForScore(progress.total) + 1] ? `${progress.total} / ${levels[levelForScore(progress.total) + 1].threshold} PUNTOS PARA EL SIGUIENTE BAÑO` : `${progress.total} PUNTOS · NIVEL MÁXIMO`}{saveError ? ' · ERROR AL GUARDAR' : ''}</Text><View style={styles.resultRow}>
              <View style={styles.scoreCard}>
                <Text style={styles.metricLabel}>PUNTUACIÓN</Text>
                <Text style={styles.scoreValue}>{score ?? 0}</Text>
              </View>
              <Pressable style={styles.primaryButtonCompact} onPress={restart} disabled={levelTransition}>
                <Text style={styles.primaryButtonText}>OTRO INTENTO ↻</Text>
              </Pressable>
            </View></>
          )}
          {mode === 'result' && <Text style={styles.message}>RÉCORD: {progress.record}</Text>}
          {mode === 'result' && resultDetails && <Text style={styles.message}>PRECISIÓN {resultDetails.accuracy}% · DENTRO {resultDetails.inside} · FUERA {resultDetails.outside} · LIMPIEZA {resultDetails.cleanliness}% · CONTROL {resultDetails.stability}% · {resultDetails.seconds.toFixed(1)} s</Text>}
          <Text style={styles.footer}>SIMULACIÓN ARCADE · TODO BAJO CONTROL (CASI)</Text>
          </>}
        </View>
      </SafeAreaView>
      <Animated.View pointerEvents="none" style={[styles.transitionOverlay, { opacity: transitionOpacity }]}><Text style={styles.transitionText}>{announcement.toUpperCase()}</Text></Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#15191A' },
  overlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#F5F5F0', fontSize: 21, fontWeight: '900', letterSpacing: 1.8 },
  eyebrow: { color: '#9BA3A0', fontSize: 9, letterSpacing: 1.4, marginTop: 3 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#171D1D', borderColor: '#3B4541', borderWidth: 1, borderRadius: 30, paddingHorizontal: 10, paddingVertical: 7 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: '#D8DFD8', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  settings: { position: 'absolute', right: 20, top: 60, maxHeight: '55%', backgroundColor: '#171D1D', borderRadius: 8, zIndex: 10 },
  settingsContent: { padding: 14, gap: 14 },
  settingsText: { color: '#F5F5F0', fontSize: 11, fontWeight: '800' },
  transitionOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#15191A', justifyContent: 'center', alignItems: 'center', padding: 28 },
  transitionText: { color: '#B7F34A', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  objective: { alignSelf: 'center', marginTop: 18, alignItems: 'center', backgroundColor: 'rgba(12,17,17,0.65)', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  objectiveLabel: { color: '#B7F34A', fontSize: 9, fontWeight: '900', letterSpacing: 2 },
  objectiveText: { color: '#F5F5F0', fontSize: 13, fontWeight: '800', letterSpacing: 1, marginTop: 3 },
  reticle: { position: 'absolute', width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  reticleHorizontal: { position: 'absolute', width: 26, height: 2, backgroundColor: '#B7F34A' },
  reticleVertical: { position: 'absolute', height: 26, width: 2, backgroundColor: '#B7F34A' },
  reticleCore: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#192019' },
  bottomPanel: { backgroundColor: 'rgba(12,17,17,0.91)', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metric: { flex: 1 },
  metricCenter: { alignItems: 'center' },
  metricLabel: { color: '#8E9993', fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  metricValue: { color: '#F5F5F0', fontSize: 20, fontWeight: '900', marginTop: 3 },
  powerTrack: { height: 9, backgroundColor: '#303936', borderRadius: 10, marginTop: 13, overflow: 'hidden', justifyContent: 'center' },
  powerFill: { height: '100%', backgroundColor: '#B7F34A', borderRadius: 10 },
  powerTarget: { position: 'absolute', left: '62%', width: 2, height: 15, backgroundColor: '#FFFFFF' },
  message: { color: '#D8DFD8', textAlign: 'center', fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginTop: 13, marginBottom: 12 },
  primaryButton: { backgroundColor: '#B7F34A', borderRadius: 14, minHeight: 54, alignItems: 'center', justifyContent: 'center' },
  primaryButtonCompact: { flex: 1, backgroundColor: '#B7F34A', borderRadius: 14, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#151B13', fontWeight: '900', letterSpacing: 1.1, fontSize: 12 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondaryButton: { backgroundColor: '#28312D', borderRadius: 13, paddingHorizontal: 11, minHeight: 54, justifyContent: 'center', alignItems: 'center' },
  secondaryButtonText: { color: '#DCE5DB', fontSize: 9, fontWeight: '900' },
  chargeButton: { flex: 1, backgroundColor: '#303B32', borderWidth: 1, borderColor: '#B7F34A', borderRadius: 13, minHeight: 54, justifyContent: 'center', alignItems: 'center' },
  chargePressed: { backgroundColor: '#526A32' },
  chargeButtonText: { color: '#F5F5F0', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  chargeSubtext: { color: '#B7F34A', fontSize: 8, fontWeight: '800', marginTop: 3, letterSpacing: 1 },
  fireButton: { width: 58, height: 54, borderRadius: 14, backgroundColor: '#F5F5F0', alignItems: 'center', justifyContent: 'center' },
  fireButtonText: { color: '#151B13', fontSize: 17, fontWeight: '900' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  scoreCard: { minWidth: 90 },
  scoreValue: { color: '#B7F34A', fontSize: 30, fontWeight: '900' },
  footer: { color: '#68736D', fontSize: 8, textAlign: 'center', letterSpacing: 1.1, marginTop: 14 },
});
