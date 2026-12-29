export function isPriorityTradeAlert(title:string) {
  return /overtrading|qty\s*exceed|quantity\s*exceed/i.test(title);
}

let context:AudioContext|undefined;
/** Browsers require a user gesture before notification audio can play. */
export function unlockTradeAlertSound() {
  try { context ||= new AudioContext(); void context.resume().catch(()=>{}); } catch { /* Audio unavailable. */ }
}
export function playTradeAlertSound() {
  if(!context || context.state!=="running")return;
  try {
    // A short non-musical warning beep, with a soft envelope.
    const oscillator=context.createOscillator(),gain=context.createGain(),now=context.currentTime;
    oscillator.type="sine";oscillator.frequency.value=880;
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.12,now+.02);gain.gain.linearRampToValueAtTime(0,now+.25);
    oscillator.connect(gain);gain.connect(context.destination);
    oscillator.start(now);oscillator.stop(now+.26);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  } catch { /* Keep the visual alert if audio is unavailable. */ }
}
