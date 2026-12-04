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
export function cuesInDisplayOrder(cues, order) {
  if (!order?.length) return cues;
  const remaining = new Map(cues.map(cue => [cue.id, cue]));
  const arranged = [];
  for (const id of order) {
    const cue = remaining.get(id);
    if (!cue) continue;
    arranged.push(cue);
    remaining.delete(id);
  }
  return [...arranged, ...remaining.values()];
}

export const rangeAt = (cues, type, time) => cues.find(cue =>
  cue.type === type && cue.start <= time && time < cue.end);

export function navigationTargets(cues, parts, time, anchorId, order) {
  const tolerance = 0.001;
  const displayed = cuesInDisplayOrder(cues, order);
  const ordered = parts.length ? [
    ...parts.flatMap(part => displayed.filter(cue => cue.partId === part.id)),
    ...displayed.filter(cue => !cue.partId)
  ] : displayed;
  const latest = cues.findLast(cue => cue.start <= time + tolerance);
  const selected = anchorId && cues.find(cue => cue.id === anchorId && cue.start === latest?.start);
  const current = selected || latest;
  const index = ordered.indexOf(current);
  const currentPartId = current?.partId;
  const partStarts = sorted(parts.map(part => cues.find(cue => cue.partId === part.id)).filter(Boolean));
  const anchoredPart = currentPartId ? partStarts.findIndex(cue => cue.partId === currentPartId) : -1;
  const currentPart = anchoredPart >= 0 ? anchoredPart : partStarts.findLastIndex(cue => cue.start <= time + tolerance);
  const firstDisplayedIn = cue => cue && displayed.find(item => item.partId === cue.partId);
  return {
    previousCue: current && time - current.start >= 2 ? current : ordered[index - 1],
    nextCue: ordered[index + 1],
    previousPart: firstDisplayedIn(partStarts[currentPart - 1]),
    nextPart: firstDisplayedIn(partStarts[currentPart + 1])
  };
}

export function sequenceNavigationTargets(sequences, run, time) {
  const index = sequences.findIndex(cue => cue.id === run.cue.id);
  if (index < 0) return {};
  const elapsed = run.cue.segments.slice(0, run.index)
    .reduce((total, segment) => total + segment.end - segment.start, 0) +
    Math.max(0, time - run.cue.segments[run.index].start);
  return {
    previousCue: elapsed >= 2 ? sequences[index] : sequences[index - 1],
    nextCue: sequences[index + 1]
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

export function replacementRange(cue, duration) {
  const start = cue.targetIn ?? 0;
  const end = cue.targetOut ?? duration;
  if (!Number.isFinite(start) || start < 0 || start >= duration)
    return { error: ['target-in', 'Enter an in point within the replacement clip.'] };
  if (!Number.isFinite(end) || end > duration || end <= start)
    return { error: ['target-out', 'Enter an out point after the in point and within the replacement clip.'] };
  return { start, end };
}

export function cuesInRange(cues, range) {
  if (!range) return cues;
  return cues.flatMap(cue => {
    if (!isRange(cue.type)) return cue.start >= range.start && cue.start < range.end ? [cue] : [];
    const start = Math.max(cue.start, range.start);
    const end = Math.min(cue.end, range.end);
    return start < end ? [{ ...cue, start, end }] : [];
  });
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
    const { id, label, type, start, end, rate, targetId, targetIn, targetOut, partId } = raw;
    const cue = { id, label, type, start };
    if (isRange(type)) cue.end = end;
    if (type === 'speed') cue.rate = rate;
    if (type === 'replace') {
      cue.targetId = targetId;
      if (targetIn !== undefined) cue.targetIn = targetIn;
      if (targetOut !== undefined) cue.targetOut = targetOut;
    }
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
  if (value.cueOrder !== undefined) {
    if (!Array.isArray(value.cueOrder) || value.cueOrder.some(id => typeof id !== 'string'))
      throw Error('The cue sheet has an invalid display order.');
    if (value.cueOrder.length && cues.length) sheet.cueOrder = cuesInDisplayOrder(sheet.cues, value.cueOrder).map(cue => cue.id);
  }
  return sheet;
}

export function decodeDemo(value) {
  if (value?.version === 3) return decodeFlows(value);
  if (value?.version !== 2) {
    const legacy = decodeSheet(value);
    if (legacy.cues.some(cue => cue.type === 'replace')) throw Error('Replacement cues require a multi-clip demo.');
    return { clips: [], activeId: null, legacy };
  }
  if (!Array.isArray(value.clips) || value.clips.length < 2) throw Error('A multi-clip demo needs at least two clips.');
  return decodeTracks(value.clips, value.activeId);
}

function decodeTracks(rawClips, activeId) {
  const ids = new Set();
  const clips = rawClips.map(clip => {
    if (!clip || typeof clip.id !== 'string' || !clip.id || ids.has(clip.id))
      throw Error('Each demo clip must have a unique ID.');
    const sheet = decodeSheet({ version: 1, source: clip.source, cues: clip.cues, parts: clip.parts, cueOrder: clip.cueOrder });
    if (!sheet.source) throw Error('Each demo clip needs video details.');
    if (clip.included !== undefined && typeof clip.included !== 'boolean') throw Error('Invalid playlist setting.');
    ids.add(clip.id);
    return { id: clip.id, sheet, included: clip.included !== false };
  });
  if (!(activeId === null && !clips.length) && !ids.has(activeId)) throw Error('The selected demo clip is missing.');
  for (const clip of clips) {
    for (const cue of clip.sheet.cues.filter(cue => cue.type === 'replace')) {
      const error = replacementError(clips, clip.id, cue.targetId);
      if (error) throw Error(cue.label + ' — ' + error);
      const target = clips.find(item => item.id === cue.targetId);
      const range = replacementRange(cue, target.sheet.source.duration);
      if (range.error) throw Error(cue.label + ' — ' + range.error[1]);
    }
  }
  return { clips, activeId };
}

function decodeFlows(value) {
  if (!Array.isArray(value.assets) || !Array.isArray(value.flows) || !value.flows.length)
    throw Error('Invalid demo flows.');
  const assets = new Map();
  for (const asset of value.assets) {
    if (typeof asset?.id !== 'string' || !asset.id || assets.has(asset.id))
      throw Error('Demo clips need unique IDs.');
    const source = decodeSheet({ version: 1, source: asset.source, cues: [] }).source;
    if (!source) throw Error('Each demo clip needs video details.');
    assets.set(asset.id, source);
  }
  const ids = new Set();
  const names = new Set();
  const flows = value.flows.map(flow => {
    const name = typeof flow?.name === 'string' ? flow.name.trim() : '';
    if (typeof flow?.id !== 'string' || !flow.id || ids.has(flow.id) || !name ||
        name.length > 80 || names.has(name.toLowerCase()) || !Array.isArray(flow.clips))
      throw Error('Demo flows need unique IDs and names.');
    ids.add(flow.id);
    names.add(name.toLowerCase());
    if (flow.clips.length !== assets.size) throw Error('A demo flow is missing clip settings.');
    return {
      id: flow.id, name,
      ...decodeTracks(flow.clips.map(clip => ({ ...clip, source: assets.get(clip?.id) })), flow.activeId),
      ...decodeSequences(flow.sequences, assets)
    };
  });
  const active = flows.find(flow => flow.id === value.activeFlowId);
  if (!active) throw Error('The selected demo flow is missing.');
  return { clips: active.clips, activeId: active.activeId, flows, activeFlowId: active.id };
}

function decodeSequences(value, assets) {
  if (value === undefined) return {};
  if (!Array.isArray(value)) throw Error('Invalid sequence cues.');
  const ids = new Set();
  const sequences = value.map(cue => {
    if (!cue || typeof cue.id !== 'string' || !cue.id || ids.has(cue.id) ||
        typeof cue.label !== 'string' || !cue.label.trim() || cue.label.length > 100 ||
        !Array.isArray(cue.segments) || !cue.segments.length) throw Error('Invalid sequence cue.');
    ids.add(cue.id);
    const segments = cue.segments.map((segment, index) => {
      const source = assets.get(segment?.clipId);
      if (!source || !Number.isFinite(segment.start) || !Number.isFinite(segment.end) ||
          segment.start < 0 || segment.start >= segment.end || segment.end > source.duration)
        throw Error(cue.label + ' — Invalid range or clip for segment ' + (index + 1) + '.');
      return { clipId: segment.clipId, start: segment.start, end: segment.end };
    });
    return { id: cue.id, label: cue.label.trim(), segments };
  });
  return sequences.length ? { sequences } : {};
}

export function encodeFlows(flows, activeFlowId, clips) {
  return {
    version: 3, activeFlowId,
    assets: clips.map(({ id, sheet: { source } }) => ({ id, source })),
    flows: flows.map(({ id, name, activeId, clips, sequences }) => ({
      id, name, activeId,
      ...(sequences?.length && { sequences }),
      clips: clips.map(({ id, sheet: { cues, parts, cueOrder }, included }) => ({
        id, cues, ...(parts?.length && { parts }), ...(cueOrder?.length && { cueOrder }), ...(included === false && { included })
      }))
    }))
  };
}

export function encodeDemo(clips, activeId, sheet) {
  if (clips.length < 2) return sheet;
  return {
    version: 2, activeId,
    clips: clips.map(({ id, sheet: { source, cues, parts, cueOrder } }) => ({
      id, source, cues, ...(parts?.length && { parts }), ...(cueOrder?.length && { cueOrder })
    }))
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
