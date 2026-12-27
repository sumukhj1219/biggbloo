import './style.css';
import { playPress, playRelay, playRelease, warmUp } from './sound.js';

const COUNT = 4;

// Seconds until the cap has covered three quarters of its way, where it already looks finished.
// They follow from the transitions on .cap: 60ms down, 220ms back.
const DOWN_AT = .017;
const UP_AT = .062;
const SHORTEST = 60; // ms between a press and its release, however quick the tap

export default function mount(root) {
  root.className = 'sk-numbered-steps';
  const steps = Array.from({ length: COUNT }, (_, i) => `
    <label class="step relative grid cursor-pointer select-none place-items-center rounded-full">
      <input type="radio" name="sk-numbered-steps" value="${i + 1}" ${i === 0 ? 'checked' : ''} aria-label="Step ${i + 1}"
        class="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full">
      <span class="cap pointer-events-none relative grid place-items-center rounded-full" aria-hidden="true">
        <span class="digit">${i + 1}</span>
        <span class="digit lit absolute inset-0 grid place-items-center rounded-full">${i + 1}</span>
      </span>
    </label>`);
  root.innerHTML = `
    <div role="radiogroup" aria-label="Step" class="flex items-center">
      ${steps.join('<span class="link" aria-hidden="true"></span>')}
    </div>`;

  const inputs = [...root.querySelectorAll('input')];
  let pressed = null; // { button, time } while a cap is held down
  const releases = new Set(); // timers; quick presses of different caps overlap

  const onDown = (event) => {
    const step = event.target.closest('.step');
    if (!step || event.button !== 0) return;
    pressed = { button: inputs.indexOf(step.querySelector('input')), time: performance.now() };
    playPress(pressed.button, DOWN_AT);
  };
  const onUp = () => {
    if (!pressed) return;
    const { button, time } = pressed;
    pressed = null;
    const timer = setTimeout(() => { releases.delete(timer); playRelease(button, UP_AT); }, Math.max(0, SHORTEST - (performance.now() - time)));
    releases.add(timer);
  };
  // Only a new choice moves the light. The arrow keys move it without pressing a cap.
  const onChange = (event) => playRelay(inputs.indexOf(event.target));

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('change', onChange);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  warmUp();
  return () => {
    releases.forEach(clearTimeout);
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('change', onChange);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp);
  };
}
