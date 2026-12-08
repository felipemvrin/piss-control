import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

const assets = {
  ambient: require('../../assets/audio/ambient.wav'),
  step: require('../../assets/audio/step.wav'),
  door: require('../../assets/audio/door.wav'),
  liquid: require('../../assets/audio/liquid.wav'),
  chime: require('../../assets/audio/chime.wav'),
  music: require('../../assets/audio/music.wav'),
  impact: require('../../assets/audio/impact.wav'),
};

type Sound = keyof typeof assets;

export class AudioManager {
  private players: Record<Sound, AudioPlayer>;
  private musicVolume = 0.2;
  private ambientVolume = 0.5;
  private effectsVolume = 0.7;
  private muted = false;
  private disposed = false;
  private unlocked = Platform.OS !== 'web';

  constructor() {
    this.players = {
      ambient: createAudioPlayer(assets.ambient),
      step: createAudioPlayer(assets.step),
      door: createAudioPlayer(assets.door),
      liquid: createAudioPlayer(assets.liquid),
      chime: createAudioPlayer(assets.chime),
      music: createAudioPlayer(assets.music),
      impact: createAudioPlayer(assets.impact),
    };
    this.players.ambient.loop = true;
    this.players.liquid.loop = true;
    this.players.music.loop = true;
    this.updateVolumes();
  }

  setVolumes(music: number, ambient: number, effects: number, muted: boolean) {
    this.musicVolume = music;
    this.ambientVolume = ambient;
    this.effectsVolume = effects;
    this.muted = muted;
    this.updateVolumes();
  }

  unlock() {
    this.unlocked = true;
    this.play('ambient');
    this.play('music');
  }

  setLevel(index: number) {
    this.players.ambient.setPlaybackRate(0.85 + index * 0.06);
  }

  playResult(score: number) {
    this.players.chime.setPlaybackRate(score >= 80 ? 1.25 : score >= 50 ? 1 : 0.75);
    this.play('chime');
  }

  playImpact(surface: 'water' | 'rim' | 'seat' | 'exterior' | 'base' | 'floor', intensity: number) {
    this.players.impact.setPlaybackRate(surface === 'water' ? 1.25 : surface === 'floor' ? 0.8 : 1);
    this.players.impact.volume = this.muted ? 0 : this.effectsVolume * Math.max(0.2, Math.min(1, intensity));
    this.play('impact');
  }

  setFlowIntensity(intensity: number) {
    this.players.liquid.volume = this.muted ? 0 : this.effectsVolume * Math.max(0, Math.min(1, intensity));
  }

  private updateVolumes() {
    for (const name of Object.keys(this.players) as Sound[]) {
      this.players[name].volume = this.muted ? 0 : name === 'ambient' ? this.ambientVolume : name === 'music' ? this.musicVolume : this.effectsVolume;
    }
  }

  play(name: Sound) {
    if (!this.unlocked || this.disposed) return;
    const player = this.players[name];
    if (name !== 'ambient' && name !== 'liquid' && name !== 'music') {
      player.pause();
      void player.seekTo(0).then(() => { if (!this.disposed) player.play(); }).catch(() => undefined);
    } else if (!player.playing) {
      player.play();
    }
  }

  stop(name: Sound) {
    this.players[name].pause();
  }

  dispose() {
    this.disposed = true;
    for (const player of Object.values(this.players)) player.remove();
  }
}