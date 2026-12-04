export const rates = [1.25, 1.5, 2, 2.5, 3, 4];
export const maxPartName = 60;
export const types = { jump: 'Jump point', pause: 'Pause', speed: 'Speed up', skip: 'Skip', replace: 'Replace section' };
export const isRange = type => type === 'speed' || type === 'skip' || type === 'replace';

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

export function navigationTargets(cues, parts, time, anchorId) {
  const tolerance = 0.001;
  const anchor = cues.findIndex(cue => cue.id === anchorId && Math.abs(cue.start - time) <= tolerance);
  const partStarts = sorted(parts.map(part => cues.find(cue => cue.partId === part.id)).filter(Boolean));
  const anchoredPart = anchor < 0 ? -1 : partStarts.findIndex(cue => cue.partId === cues[anchor].partId);
  const currentPart = anchoredPart >= 0 ? anchoredPart :
    partStarts.findLastIndex(cue => cue.start <= time + tolerance);
  return {
    previousCue: anchor >= 0 ? cues[anchor - 1] : cues.findLast(cue => cue.start < time - tolerance),
    nextCue: anchor >= 0 ? cues[anchor + 1] : cues.find(cue => cue.start > time + tolerance),
    previousPart: partStarts[currentPart - 1],
    nextPart: partStarts[currentPart + 1]
  };
}

export function validateCue(cue, others, duration = Infinity) {
  if (!Object.hasOwn(types, cue.type)) return ['type', 'Choose a cue action.'];
  if (typeof cue.label !== 'string' || !cue.label.trim() || cue.label.length > 100) return ['label', 'Enter a label between 1 and 100 characters.'];
  if (!Number.isFinite(cue.start) || cue.start < 0 || cue.start > duration)
    return ['start', 'Enter a timestamp within the video.'];
  if (isRange(cue.type)) {
    if (!Number.isFinite(cue.end) || cue.end <= cue.start || cue.end > duration)
      return ['end', 'Enter an end time after the start and within the video.'];
    if (cue.type === 'speed' && !rates.includes(cue.rate)) return ['rate', 'Choose a supported playback speed.'];
    if (cue.type === 'replace' && (typeof cue.targetId !== 'string' || !cue.targetId))
      return ['target', 'Choose a replacement clip.'];
    if (others.some(other => isRange(other.type) && other.start < cue.end && cue.start < other.end))
      return ['start', 'Speed, skip, and replacement ranges cannot overlap.'];
  }
  if (cue.type === 'pause' && rangeAt(others, 'skip', cue.start))
    return ['start', 'Move this pause outside the skip range. A pause at the end is allowed.'];
  if (cue.type === 'skip' && others.some(other =>
    other.type === 'pause' && cue.start <= other.start && other.start < cue.end))
    return ['end', 'This skip range contains a pause cue. A pause at the end is allowed.'];
  return null;
}

export function replacementError(clips, sourceId, targetId) {
  const target = clips.find(clip => clip.id === targetId && clip.id !== sourceId);
  if (!target) return 'Choose a different clip in this demo.';
  if (target.sheet.cues.some(cue => cue.type === 'replace') ||
      clips.some(clip => clip.sheet.cues.some(cue => cue.type === 'replace' && cue.targetId === sourceId)))
    return 'A replacement clip can have playback cues, but it cannot replace a section with another clip.';
  return null;
}

export function decodeSheet(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.cues))
    throw Error('Choose a version 1 Stagecue cue sheet.');
  const source = value.source;
  if (source !== null && (!source || typeof source.name !== 'string' || !source.name ||
    !Number.isSafeInteger(source.size) || source.size < 0 || !Number.isFinite(source.duration) || source.duration <= 0))
    throw Error('The cue sheet has invalid video details.');
  const partIds = new Set();
  const partNames = new Set();
  const rawParts = value.parts === undefined ? [] : value.parts;
  if (!Array.isArray(rawParts)) throw Error('The cue sheet has invalid parts.');
  const parts = rawParts.map(part => {
    const name = typeof part?.name === 'string' ? part.name.trim() : '';
    if (typeof part?.id !== 'string' || !part.id || partIds.has(part.id) ||
        !name || name.length > maxPartName || partNames.has(name.toLowerCase()) ||
        (part.collapsed !== undefined && typeof part.collapsed !== 'boolean'))
      throw Error('Cue parts need unique IDs and names.');
    partIds.add(part.id);
    partNames.add(name.toLowerCase());
    return { id: part.id, name, collapsed: part.collapsed === true };
  });
  const cues = [];
  const ids = new Set();
  for (const raw of value.cues) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || ids.has(raw.id)) throw Error('Each cue must have a unique ID.');
    const { id, label, type, start, end, rate, targetId, partId } = raw;
    const cue = { id, label, type, start };
    if (isRange(type)) cue.end = end;
    if (type === 'speed') cue.rate = rate;
    if (type === 'replace') cue.targetId = targetId;
    if (partId !== undefined) {
      if (!partIds.has(partId)) throw Error((label || 'Cue') + ' refers to a missing part.');
      cue.partId = partId;
    }
    const error = validateCue(cue, cues, source?.duration);
    if (error) throw Error((label || 'Cue') + ' — ' + error[1]);
    cues.push(cue);
    ids.add(id);
  }
  const sheet = { version: 1, source: source && { name: source.name, size: source.size, duration: source.duration }, cues: sorted(cues) };
  if (parts.length) sheet.parts = parts;
  return sheet;
}

export function decodeDemo(value) {
  if (value?.version !== 2) {
    const legacy = decodeSheet(value);
    if (legacy.cues.some(cue => cue.type === 'replace')) throw Error('Replacement cues require a multi-clip demo.');
    return { clips: [], activeId: null, legacy };
  }
  if (!Array.isArray(value.clips) || value.clips.length < 2) throw Error('A multi-clip demo needs at least two clips.');
  const ids = new Set();
  const clips = value.clips.map(clip => {
    if (!clip || typeof clip.id !== 'string' || !clip.id || ids.has(clip.id))
      throw Error('Each demo clip must have a unique ID.');
    const sheet = decodeSheet({ version: 1, source: clip.source, cues: clip.cues, parts: clip.parts });
    if (!sheet.source) throw Error('Each demo clip needs video details.');
    ids.add(clip.id);
    return { id: clip.id, sheet };
  });
  if (!ids.has(value.activeId)) throw Error('The selected demo clip is missing.');
  for (const clip of clips) {
    for (const cue of clip.sheet.cues.filter(cue => cue.type === 'replace')) {
      const error = replacementError(clips, clip.id, cue.targetId);
      if (error) throw Error(cue.label + ' — ' + error);
    }
  }
  return { clips, activeId: value.activeId };
}

export function encodeDemo(clips, activeId, sheet) {
  if (clips.length < 2) return sheet;
  return {
    version: 2, activeId,
    clips: clips.map(({ id, sheet: { source, cues, parts } }) =>
      parts?.length ? { id, source, cues, parts } : { id, source, cues })
  };
}

export function crossing(cues, from, to, usedPauses) {
  return cues.find(cue => {
    if (cue.start > to) return false;
    if (cue.type === 'pause')
      return from <= cue.start && !usedPauses.has(cue.start) && !rangeAt(cues, 'replace', cue.start);
    return (cue.type === 'skip' || cue.type === 'replace') && from < cue.end;
  });
}
