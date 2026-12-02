export class AudioEngine {
  constructor() { this.enabled=false; }
  async toggle() {
    this.context ??= new AudioContext();
    await this.context.resume();
    this.enabled=!this.enabled;
    return this.enabled;
  }
  play(type='pea') {
    if(!this.enabled || !this.context) return;
    const context=this.context;
    const oscillator=context.createOscillator();
    const gain=context.createGain();
    const now=context.currentTime;
    const frequencies={pea:620,frost:1050,mortar:140,hit:220,build:760,wave:460,thunder:52};
    oscillator.type=['mortar','thunder'].includes(type)?'sawtooth':'sine';
    const frequency=frequencies[type]??440;
    const duration=type==='thunder'?1.2:type==='build'?0.3:0.12;
    oscillator.frequency.setValueAtTime(frequency,now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(25,frequency*0.3),now+duration);
    gain.gain.setValueAtTime(type==='thunder'?0.025:0.035,now);
    gain.gain.exponentialRampToValueAtTime(0.001,now+duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now+duration);
  }
}
