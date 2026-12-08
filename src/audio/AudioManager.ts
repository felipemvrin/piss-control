import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

const assets = {
  ambient: require('../../assets/audio/ambient.wav'),
  step: require('../../assets/audio/step.wav'),
  door: require('../../assets/audio/door.wav'),
  liquid: require('../../assets/audio/liquid.wav'),
  chime: require('../../assets/audio/chime.wav'),
};

type Sound = keyof typeof assets;

export class AudioManager {
  private players: Record<Sound, AudioPlayer>;
  private musicVolume = 0.5;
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
    };
    this.players.ambient.loop = true;
    this.players.liquid.loop = true;
    this.updateVolumes();
  }

  setVolumes(music: number, effects: number, muted: boolean) {
    this.musicVolume = music;
    this.effectsVolume = effects;
    this.muted = muted;
    this.updateVolumes();
  }

  unlock() {
    this.unlocked = true;
    this.play('ambient');
  }

  setLevel(index: number) {
    this.players.ambient.setPlaybackRate(0.85 + index * 0.06);
  }

  playResult(score: number) {
    this.players.chime.setPlaybackRate(score >= 80 ? 1.25 : score >= 50 ? 1 : 0.75);
    this.play('chime');
  }

  private updateVolumes() {
    for (const name of Object.keys(this.players) as Sound[]) {
      this.players[name].volume = this.muted ? 0 : name === 'ambient' ? this.musicVolume : this.effectsVolume;
    }
  }

  play(name: Sound) {
    if (!this.unlocked || this.disposed) return;
    const player = this.players[name];
    if (name !== 'ambient' && name !== 'liquid') {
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