import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  SafeAreaView,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GLView } from 'expo-gl';
import { DeviceMotion } from 'expo-sensors';
import * as Haptics from 'expo-haptics';
import { BathroomScene } from './src/game/BathroomScene';
import { AimState, MotionSample, normalizeAim } from './src/game/aim';

type GameMode = 'ready' | 'playing' | 'paused' | 'result';

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export default function App() {
  const { width, height } = useWindowDimensions();
  const [mode, setMode] = useState<GameMode>('ready');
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

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    powerRef.current = power;
  }, [power]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const onKeyDown = (event: KeyboardEvent) => {
        if (modeRef.current !== 'playing') return;
        const key = event.key.toLowerCase();
        const horizontal = key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : 0;
        const vertical = key === 'arrowup' || key === 'w' ? 1 : key === 'arrowdown' || key === 's' ? -1 : 0;
        if (!horizontal && !vertical) return;
        event.preventDefault();
        const next = {
          x: clamp(aimRef.current.x + horizontal * 0.1, -1, 1),
          y: clamp(aimRef.current.y + vertical * 0.1, -1, 1),
        };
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
      if (neutral.current && modeRef.current === 'playing') {
        const next = normalizeAim(sample, neutral.current, aimRef.current);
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
    if (Platform.OS === 'web') {
      aimRef.current = { x: 0, y: 0 };
      setAim({ x: 0, y: 0 });
      setCalibrated(true);
      setMode('playing');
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
    setMode('playing');
    setMessage('OBJETIVO: CENTRO DEL INODORO');
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  const recenter = useCallback(async () => {
    if (Platform.OS === 'web') {
      aimRef.current = { x: 0, y: 0 };
      setAim({ x: 0, y: 0 });
      return;
    }
    const sample = latestSample.current;
    if (!sample) return;
    neutral.current = { ...sample };
    aimRef.current = { x: 0, y: 0 };
    setAim({ x: 0, y: 0 });
    await Haptics.selectionAsync();
  }, []);

  const startCharge = () => {
    if (mode !== 'playing') return;
    chargingRef.current = true;
    setCharging(true);
    setPower(0);
  };

  const stopCharge = () => {
    chargingRef.current = false;
    setCharging(false);
  };

  const takeShot = async () => {
    if (mode !== 'playing') return;
    chargingRef.current = false;
    setCharging(false);
    const distance = Math.sqrt(aimRef.current.x ** 2 + aimRef.current.y ** 2);
    const accuracy = clamp(100 - distance * 72, 0, 100);
    const powerFactor = 1 - Math.abs(powerRef.current - 62) / 100;
    const result = Math.round(accuracy * Math.max(0.2, powerFactor));
    setScore(result);
    setMode('result');
    setMessage(result >= 80 ? '¡PRECISIÓN LEGENDARIA!' : result >= 50 ? 'BASTANTE DECENTE' : 'MISIÓN COMPLICADA');
    if (Platform.OS !== 'web') await Haptics.notificationAsync(
      result >= 70
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning,
    );
  };

  const restart = () => {
    setPower(0);
    setCharging(false);
    setScore(null);
    setMode('ready');
    setCalibrated(false);
    neutral.current = null;
    aimRef.current = { x: 0, y: 0 };
    setAim({ x: 0, y: 0 });
    setMessage('CALIBRA PARA COMENZAR');
  };

  const onContextCreate = async (gl: any) => {
    const scene = new BathroomScene(gl, width, height);
    sceneRef.current = scene;
    scene.setAim(aimRef.current);
    scene.start();
  };

  useEffect(() => {
    sceneRef.current?.setAim(aim);
  }, [aim]);

  const reticleLeft = width / 2 + aim.x * width * 0.18 - 13;
  const reticleTop = height * 0.43 - aim.y * height * 0.12 - 13;

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      <SafeAreaView pointerEvents="box-none" style={styles.overlay}>
        <View style={styles.topBar}>
          <View>
            <Text style={styles.brand}>PISS CONTROL</Text>
            <Text style={styles.eyebrow}>BATHROOM SIMULATOR · BUILD 0.1</Text>
          </View>
          <View style={styles.statusPill}>
            <View style={[styles.dot, { backgroundColor: sensorAvailable || Platform.OS === 'web' ? '#B7F34A' : '#F87171' }]} />
            <Text style={styles.statusText}>{Platform.OS === 'web' ? 'TECLADO' : sensorAvailable ? 'MOTION ON' : 'NO SENSOR'}</Text>
          </View>
        </View>

        <View style={styles.objective}>
          <Text style={styles.objectiveLabel}>OBJETIVO</Text>
          <Text style={styles.objectiveText}>CENTRA LA MIRA</Text>
        </View>

        <View pointerEvents="none" style={[styles.reticle, { left: reticleLeft, top: reticleTop }]}>
          <View style={styles.reticleHorizontal} />
          <View style={styles.reticleVertical} />
          <View style={styles.reticleCore} />
        </View>

        <View style={styles.bottomPanel}>
          <View style={styles.metricsRow}>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>ESTABILIDAD</Text>
              <Text style={styles.metricValue}>{Math.round(100 - Math.sqrt(aim.x ** 2 + aim.y ** 2) * 45)}%</Text>
            </View>
            <View style={[styles.metric, styles.metricCenter]}>
              <Text style={styles.metricLabel}>POTENCIA</Text>
              <Text style={styles.metricValue}>{Math.round(power)}%</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>RÉCORD</Text>
              <Text style={styles.metricValue}>—</Text>
            </View>
          </View>
          <View style={styles.powerTrack}>
            <View style={[styles.powerFill, { width: `${power}%` }]} />
            <View style={styles.powerTarget} />
          </View>
          <Text style={styles.message}>{message}</Text>

          {mode === 'ready' && (
            <Pressable style={styles.primaryButton} onPress={calibrate}>
              <Text style={styles.primaryButtonText}>{Platform.OS === 'web' ? 'JUGAR' : sensorAvailable ? 'CALIBRAR Y JUGAR' : 'ESPERANDO SENSOR'}</Text>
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

          {mode === 'result' && (
            <View style={styles.resultRow}>
              <View style={styles.scoreCard}>
                <Text style={styles.metricLabel}>PUNTUACIÓN</Text>
                <Text style={styles.scoreValue}>{score ?? 0}</Text>
              </View>
              <Pressable style={styles.primaryButtonCompact} onPress={restart}>
                <Text style={styles.primaryButtonText}>OTRO INTENTO ↻</Text>
              </Pressable>
            </View>
          )}
          <Text style={styles.footer}>SIMULACIÓN ARCADE · TODO BAJO CONTROL (CASI)</Text>
        </View>
      </SafeAreaView>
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
