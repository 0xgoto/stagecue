export const rates = [1.25, 1.5, 2];
export const types = { jump: 'Jump point', pause: 'Pause', speed: 'Speed up', skip: 'Skip' };
export const isRange = type => type === 'speed' || type === 'skip';

export function parseTime(value) {
  const parts = value.trim().split(':');
  if (parts.length > 3 || !parts.every((part, i) =>
    (i === parts.length - 1 ? /^\d+(\.\d{1,3})?$/ : /^\d+$/).test(part))) return NaN;
  const numbers = parts.map(Number);
  if (numbers.slice(1).some(n => n >= 60)) return NaN;
  return numbers.reduce((total, n) => total * 60 + n, 0);
}

export function timecode(seconds, precise = false) {
  const ms = Math.round(Math.max(0, seconds || 0) * 1000);
  const whole = Math.floor(ms / 1000);
  const minutes = String(Math.floor(whole / 60) % 60).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const fraction = precise && ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0').replace(/0+$/, '') : '';
  return (hours ? hours + ':' : '') + minutes + ':' + String(whole % 60).padStart(2, '0') + fraction;
}

export const sorted = cues => [...cues].sort((a, b) => a.start - b.start);
export const rangeAt = (cues, type, time) => cues.find(cue =>
  cue.type === type && cue.start <= time && time < cue.end);

export function validateCue(cue, others, duration = Infinity) {
  if (!Object.hasOwn(types, cue.type)) return ['type', 'Choose a cue action.'];
  if (typeof cue.label !== 'string' || !cue.label.trim() || cue.label.length > 100) return ['label', 'Enter a label between 1 and 100 characters.'];
  if (!Number.isFinite(cue.start) || cue.start < 0 || cue.start > duration)
    return ['start', 'Enter a timestamp within the video.'];
  if (isRange(cue.type)) {
    if (!Number.isFinite(cue.end) || cue.end <= cue.start || cue.end > duration)
      return ['end', 'Enter an end time after the start and within the video.'];
    if (cue.type === 'speed' && !rates.includes(cue.rate)) return ['rate', 'Choose a supported playback speed.'];
    if (others.some(other => isRange(other.type) && other.start < cue.end && cue.start < other.end))
      return ['start', 'Speed and skip ranges cannot overlap.'];
  }
  if (cue.type === 'pause' && rangeAt(others, 'skip', cue.start))
    return ['start', 'Move this pause outside the skip range. A pause at the end is allowed.'];
  if (cue.type === 'skip' && others.some(other =>
    other.type === 'pause' && cue.start <= other.start && other.start < cue.end))
    return ['end', 'This skip range contains a pause cue. A pause at the end is allowed.'];
  return null;
}

export function decodeSheet(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.cues))
    throw Error('Choose a version 1 Stagecue cue sheet.');
  const source = value.source;
  if (source !== null && (!source || typeof source.name !== 'string' || !source.name ||
    !Number.isSafeInteger(source.size) || source.size < 0 || !Number.isFinite(source.duration) || source.duration <= 0))
    throw Error('The cue sheet has invalid video details.');
  const cues = [];
  const ids = new Set();
  for (const raw of value.cues) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || ids.has(raw.id)) throw Error('Each cue must have a unique ID.');
    const { id, label, type, start, end, rate } = raw;
    const cue = { id, label, type, start };
    if (isRange(type)) cue.end = end;
    if (type === 'speed') cue.rate = rate;
    const error = validateCue(cue, cues, source?.duration);
    if (error) throw Error((label || 'Cue') + ' — ' + error[1]);
    cues.push(cue);
    ids.add(id);
  }
  return { version: 1, source: source && { name: source.name, size: source.size, duration: source.duration }, cues: sorted(cues) };
}

export function crossing(cues, from, to, usedPauses) {
  return cues.find(cue => {
    if (cue.start > to) return false;
    if (cue.type === 'pause') return from <= cue.start && !usedPauses.has(cue.start);
    return cue.type === 'skip' && from < cue.end;
  });
}
