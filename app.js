import { decodeDemo, decodeSheet, encodeDemo, isRange, maxPartName, navigationTargets, parseTime, rangeAt, rates, replacementError, sorted, timecode, types, validateCue } from './cues.js';
import { icon, mountIcons } from './icons.js';
import { availableDemoName, decodeLibrary, hasDemoName, maxDemoName } from './library.js';
import { Playback, loadVideo, releaseVideo } from './player.js';

const $ = selector => document.querySelector(selector);
const storageKey = 'stagecue.library.v1';
const legacyKey = 'stagecue.sheet.v1';
const emptySheet = () => ({ version: 1, source: null, cues: [] });
const preview = $('#preview');
const scrub = $('#scrub');
const editor = $('#cue-editor');
const cueList = $('#cue-list');
const markers = $('#markers');
const videoInput = $('#video-file');
const cueInput = $('#cue-file');
const controls = ['#play', '#scrub', '#volume', '#mute', '#speed'].map($);
const navigationButtons = {
  previousCue: $('#previous'), nextCue: $('#next'),
  previousPart: $('#previous-part'), nextPart: $('#next-part')
};
const demoList = $('#demo-list');
const demoDialog = $('#demo-dialog');
const demoName = $('#demo-name');
const nameError = $('#demo-name-error');
const partDialog = $('#part-dialog');
const partName = $('#part-name');
const mediaByDemo = new Map();
let library;
let storageReady = true;
let renaming = false;
let sheet = emptySheet();
let clips = [];
let activeId = null;
let replacement;
let reconnectId;
const currentClip = () => clips.find(clip => clip.id === activeId);
const usedAsReplacement = id => clips.some(clip => clip.sheet.cues.some(cue => cue.type === 'replace' && cue.targetId === id));
const followingClip = () => activeId && !usedAsReplacement(activeId) ?
  clips.slice(clips.findIndex(clip => clip.id === activeId) + 1).find(clip => !usedAsReplacement(clip.id)) : undefined;
const newId = () => crypto.randomUUID?.() || Math.random().toString(36).slice(2);
let file;
let url;
let playback;
let audience;
let busy = false;
let editorId = null;
let editingPartId = null;
let scrubActive = false;
let lastVolume = 1;
let state = { time: 0, duration: 0, paused: true, base: 1, volume: 1 };
let cueAnchorId;
let navigation;
let lastError = '';

mountIcons();
for (const rate of rates) $('#speed').add(new Option(rate + '×', rate));

function notice(message) {
  $('#notice-copy').textContent = message;
  $('#notice').hidden = !message;
}

function demoTitle(filename) {
  return filename?.replace(/(?:\.stagecue\.json|\.[^.]+)$/i, '') || 'Untitled demo';
}

function newDemo(name, data = emptySheet()) {
  return { id: newId(), name, data };
}

function activeDemo() {
  return library.demos.find(demo => demo.id === library.activeDemoId);
}

function loadLibrary() {
  const empty = newDemo('Untitled demo');
  library = { version: 1, activeDemoId: empty.id, demos: [empty] };
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      library = decodeLibrary(JSON.parse(saved));
      setDemo(decodeDemo(activeDemo().data));
      return;
    }
    const legacy = localStorage.getItem(legacyKey);
    if (!legacy) return;
    const data = JSON.parse(legacy);
    const decoded = decodeDemo(data);
    const source = decoded.legacy?.source ?? decoded.clips[0]?.sheet.source;
    empty.name = availableDemoName([], demoTitle(source?.name));
    setDemo(decoded);
    persist();
  } catch {
    storageReady = false;
    notice('Stagecue could not read saved demos. Export any new work to keep a copy.');
    $('#save-state').textContent = 'Local save unavailable';
  }
}

function persist() {
  const demo = activeDemo();
  demo.data = encodeDemo(clips, replacement?.sourceId ?? activeId, sheet);
  mediaByDemo.set(demo.id, clips.filter(clip => clip.file));
  if (!storageReady) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(library));
    $('#save-state').textContent = 'Saved on this device';
  } catch {
    $('#save-state').textContent = 'Local save unavailable';
    notice('Your browser could not save your demos. Export a copy to keep it.');
  }
}

function setDemo(decoded) {
  clips = decoded.clips;
  activeId = decoded.activeId;
  if (decoded.legacy?.source) {
    clips = [{ id: newId(), sheet: decoded.legacy }];
    activeId = clips[0].id;
  }
  sheet = currentClip()?.sheet ?? decoded.legacy ?? emptySheet();
  file = currentClip()?.file;
}

function refreshDemoList() {
  demoList.replaceChildren(...library.demos.map(demo => new Option(demo.name, demo.id)));
  demoList.value = library.activeDemoId;
}

function renderStage() {
  const remote = !!audience;
  preview.hidden = !playback || remote;
  $('#stage').classList.toggle('live-stage', remote);
  $('#stage-placeholder').hidden = !!playback && !remote;
  $('#stage-open').hidden = busy && !remote;
  $('#stage-open-label').textContent = remote ? 'Focus audience window' : 'Choose video';
  $('#stage-open [data-icon]').innerHTML = icon(remote ? 'screen' : 'folder');
  $('#stage-title').textContent = remote ? (audience.ready ? 'Audience window open' : 'Opening audience window…') :
    busy ? 'Opening video…' : sheet.source ? 'Reconnect your walkthrough' : 'Open a walkthrough video';
  $('#stage-hint').textContent = remote ? 'Share that window and control the walkthrough here.' :
    sheet.source ? 'Choose ' + sheet.source.name + ' to use your saved cues.' :
    'Choose one or more local videos to build your demo.';
  $('#file-name').textContent = file?.name || sheet.source?.name || 'No video loaded';
  $('#open-video').disabled = busy || remote;
  $('#present').disabled = !remote && (!file || busy);
  $('#present-label').textContent = remote ? 'Close audience window' : 'Open audience window';
  syncCueControls();
  $('#import').disabled = busy || remote;
  $('#export').disabled = !clips.length && !sheet.cues.length;
  demoList.disabled = busy || remote;
  for (const id of ['#new-demo', '#rename-demo', '#delete-demo']) $(id).disabled = busy || remote;
  $('#stage').classList.toggle('has-video', !!playback && !remote);
  const canSeek = !busy && !!(playback || audience?.ready);
  document.querySelectorAll('.cue-seek, .timeline-marker, .capture').forEach(button => { button.disabled = !canSeek; });
  renderPlaylist();
  renderPlayback();
}

function renderPlayback() {
  const ready = !busy && !!(playback || audience?.ready);
  controls.forEach(el => { el.disabled = !ready; });
  navigation = navigationTargets(sheet.cues, sheet.parts ?? [], state.time, cueAnchorId);
  for (const [key, button] of Object.entries(navigationButtons)) button.disabled = !ready || !navigation[key];
  const play = $('#play');
  play.setAttribute('aria-label', state.paused ? 'Play' : 'Pause');
  const playIcon = state.paused ? 'play' : 'pause';
  if (play.dataset.state !== playIcon) {
    play.querySelector('span').innerHTML = icon(playIcon);
    play.dataset.state = playIcon;
  }
  scrub.max = state.duration || 1;
  if (!scrubActive) scrub.value = state.time;
  scrub.style.setProperty('--played', ((scrubActive ? Number(scrub.value) : state.time) / (state.duration || 1) * 100) + '%');
  scrub.setAttribute('aria-valuetext', timecode(Number(scrub.value)));
  $('#time').textContent = timecode(scrubActive ? Number(scrub.value) : state.time);
  $('#duration').textContent = timecode(state.duration);
  const volume = $('#volume');
  if (document.activeElement !== volume) volume.value = state.volume;
  $('#speed').value = state.base;
  const mute = $('#mute');
  const muteIcon = state.volume ? 'volume' : 'mute';
  if (mute.dataset.state !== muteIcon) {
    mute.querySelector('span').innerHTML = icon(muteIcon);
    mute.setAttribute('aria-label', state.volume ? 'Mute' : 'Unmute');
    mute.dataset.state = muteIcon;
  }
  const upcoming = state.next ? 'Next · ' + types[state.next.type] + ' at ' + timecode(state.next.start, true) + ' — ' + state.next.label : '';
  const next = followingClip();
  const caption = state.action?.type === 'pause' ? 'Paused at ' + state.action.label :
    state.action?.type === 'speed' ? state.rate + '× · ' + state.action.label :
    state.action?.type === 'skip' ? 'Skipped ' + state.action.label :
    state.action?.type === 'replace' ? 'Replace section · ' + state.action.label :
    replacement ? 'Playing replacement · ' + replacement.label :
    upcoming || (ready ? (next ? 'Next clip · ' + next.sheet.source.name : 'No upcoming automatic cues') :
      sheet.source && !file ? 'Reconnect the video to use your cues' : 'Load a video to rehearse');
  $('#playback-caption').textContent = caption;
  const secondary = replacement ? 'Returns at ' + timecode(replacement.end, true) : state.action && upcoming;
  $('#next-cue').hidden = !secondary;
  $('#next-cue').textContent = secondary || '';
  $('#state-dot').dataset.status = state.action?.type || (replacement ? 'replace' : ready ? 'ready' : '');
}

function acceptState(update) {
  state = update;
  if (update.error && update.error !== lastError) {
    notice(!audience && update.blocked ? 'Chrome blocked playback. Click Play in the rehearsal controls to retry.' : update.error);
  } else if (lastError && !update.error) notice('');
  lastError = update.error;
  renderPlayback();
}

function clearPreview() {
  playback?.destroy();
  playback = undefined;
  if (url) releaseVideo(preview, url);
  url = undefined;
}

async function restorePreview(time, autoplay = false, returning = false) {
  busy = true;
  renderStage();
  const clip = currentClip();
  try {
    url = await loadVideo(preview, file);
    const controller = new Playback(preview, acceptState, {
      cues: sheet.cues, base: state.base, volume: state.volume,
      onEnd: () => queueMicrotask(() => {
        if (playback === controller) advanceClip();
      }),
      onReplacement: cue => queueMicrotask(() => {
        if (playback === controller) playReplacement(cue);
      })
    });
    playback = controller;
    if (returning) {
      playback.resumeAt(time);
    } else {
      if (time > 0) playback.seek(time);
      else playback.emit();
      if (autoplay) void playback.play();
    }
  } catch (error) {
    if (clip) clip.file = undefined;
    file = undefined;
    notice(error.message);
  } finally {
    busy = false;
    renderStage();
  }
}

function sameSource(a, b) {
  return !!a && !!b && a.name === b.name && a.size === b.size && Math.abs(a.duration - b.duration) < 0.05;
}

function selectClip(clip, { autoplay = false, time = 0, returning = false, inserting = false } = {}) {
  if (audience && !clip?.file) {
    notice('Close the audience window to reconnect missing clips.');
    return;
  }

  if (!inserting) replacement = undefined;
  clearPreview();
  if (partDialog.open) partDialog.close();
  closeEditor(false);
  activeId = clip?.id ?? null;
  sheet = clip?.sheet ?? emptySheet();
  file = clip?.file;
  state = { time, duration: sheet.source?.duration ?? 0, paused: true, base: state.base, volume: state.volume };
  lastError = '';
  scrubActive = false;
  cueAnchorId = undefined;
  notice('');
  persist();
  renderCues();
  if (audience) {
    loadAudienceClip(audience, time, autoplay, returning);
    renderStage();
  } else if (file) {
    void restorePreview(time, autoplay, returning);
  } else {
    renderStage();
  }
}

function switchDemo(demo) {
  replacement = undefined;
  if (partDialog.open) partDialog.close();
  clearPreview();
  library.activeDemoId = demo.id;
  setDemo(decodeDemo(demo.data));
  const previous = mediaByDemo.get(demo.id) ?? [];
  for (const clip of clips) {
    clip.file = previous.find(item => sameSource(item.sheet.source, clip.sheet.source))?.file;
  }
  refreshDemoList();
  const active = currentClip();
  if (active) {
    selectClip(active);
    return;
  }
  closeEditor(false);
  state = { time: 0, duration: 0, paused: true, base: state.base, volume: state.volume };
  lastError = '';
  scrubActive = false;
  cueAnchorId = undefined;
  notice('');
  persist();
  renderCues();
  renderStage();
}

function showDemoDialog(rename) {
  renaming = rename;
  $('#demo-dialog-title').textContent = rename ? 'Rename demo' : 'New demo';
  $('#save-demo').textContent = rename ? 'Save name' : 'Create demo';
  demoName.value = rename ? activeDemo().name : '';
  nameError.textContent = '';
  demoName.removeAttribute('aria-invalid');
  demoDialog.showModal();
  demoName.focus();
  if (rename) demoName.select();
}

function saveDemoName(event) {
  event.preventDefault();
  const name = demoName.value.trim();
  const current = activeDemo();
  const error = !name || name.length > maxDemoName ? 'Enter a demo name of 1 to 80 characters.' :
    hasDemoName(library.demos, name, renaming ? current.id : null) ? 'A demo already uses that name.' : '';
  if (error) {
    nameError.textContent = error;
    demoName.setAttribute('aria-invalid', 'true');
    demoName.focus();
    return;
  }
  demoDialog.close();
  if (renaming) {
    current.name = name;
    persist();
    refreshDemoList();
  } else {
    const demo = newDemo(name);
    library.demos.push(demo);
    switchDemo(demo);
  }
}

function deleteDemo() {
  const current = activeDemo();
  if (!window.confirm('Delete the saved demo “' + current.name + '” and its cues?')) return;
  const index = library.demos.indexOf(current);
  library.demos.splice(index, 1);
  mediaByDemo.delete(current.id);
  if (!library.demos.length) library.demos.push(newDemo('Untitled demo'));
  switchDemo(library.demos[Math.min(index, library.demos.length - 1)]);
  if (!busy) demoList.focus();
}

function advanceClip() {
  if (busy || (audience && !audience.ready)) return false;
  if (replacement) {
    const source = clips.find(clip => clip.id === replacement.sourceId);
    selectClip(source, { time: replacement.end, returning: true });
    return true;
  }
  const next = followingClip();
  if (!next) return false;
  if (!next.file) {
    notice('Reconnect ' + next.sheet.source.name + ' before continuing to the next clip.');
    return true;
  }
  selectClip(next, { autoplay: true });
  return true;
}

function playReplacement(cue) {
  if (busy || (audience && !audience.ready)) return;
  const target = clips.find(clip => clip.id === cue.targetId);
  if (!target?.file) {
    send('pause');
    notice('Reconnect ' + (target?.sheet.source.name ?? 'the replacement clip') + ' to play this section.');
    return;
  }
  replacement = { sourceId: activeId, label: cue.label, end: cue.end };
  selectClip(target, { autoplay: true, inserting: true });
}

async function openVideos(selected, targetId) {
  if (!selected.length || busy || audience) return;
  busy = true;
  playback?.command({ type: 'pause' });
  renderStage();
  const errors = [];
  const wanted = clips.find(clip => clip.id === targetId);
  const probe = document.createElement('video');
  const originallyActive = currentClip();
  const wasConnected = !!file;
  try {
    for (const candidate of selected) {
      try {
        const probeUrl = await loadVideo(probe, candidate);
        const source = { name: candidate.name, size: candidate.size, duration: probe.duration };
        releaseVideo(probe, probeUrl);
        const existing = wanted || clips.find(clip => sameSource(clip.sheet.source, source) && !clip.file);
        if (wanted && !sameSource(wanted.sheet.source, source))
          throw Error('Choose the original file, ' + wanted.sheet.source.name + '.');
        if (existing) {
          existing.file = candidate;
        } else if (!clips.some(clip => sameSource(clip.sheet.source, source))) {
          const newSheet = decodeSheet({
            ...emptySheet(), source, cues: clips.length ? [] : sheet.cues, parts: clips.length ? undefined : sheet.parts
          });
          clips.push({ id: newId(), sheet: newSheet, file: candidate });
        }
      } catch (error) {
        errors.push(candidate.name + ': ' + error.message);
      }
    }
  } finally {
    busy = false;
  }
  if ((!originallyActive && clips.length) || (!wasConnected && originallyActive?.file)) {
    selectClip(originallyActive || clips[0]);
  } else {
    persist();
    renderStage();
  }
  if (errors.length) notice(errors.join(' '));
}

function closeAudience(message, closeWindow = true) {
  const active = audience;
  if (!active) return;
  audience = undefined;
  clearTimeout(active.timeout);
  clearInterval(active.monitor);
  active.port?.close();
  if (closeWindow && !active.window.closed) active.window.close();
  state = { ...state, paused: true, blocked: false, error: '', action: undefined };
  lastError = '';
  void restorePreview(state.time);
  if (message) notice(message);
}

function openAudience() {
  if (audience) {
    closeAudience('Audience window closed. Rehearsal is paused.');
    return;
  }
  if (!file || !playback || busy) return;
  const session = crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  const address = new URL('./audience.html', location.href);
  address.searchParams.set('session', session);
  const popup = window.open(address, 'stagecue-' + session, 'popup,width=1120,height=660');
  if (!popup) {
    notice('Chrome blocked the audience window. Allow pop-ups for this site and try again.');
    return;
  }
  const time = playback.time;
  clearPreview();
  state = { ...state, paused: true, time, error: '', action: undefined };
  audience = { window: popup, session, time, ready: false, loadId: 0 };
  audience.timeout = setTimeout(() => closeAudience('The audience window did not open. Try again.'), 20000);
  audience.monitor = setInterval(() => {
    if (popup.closed) closeAudience('Audience window closed. Rehearsal is paused.', false);
  }, 350);
  notice('');
  renderStage();
}

window.addEventListener('message', event => {
  const active = audience;
  if (!active || active.port || event.origin !== location.origin || event.source !== active.window ||
      event.data?.type !== 'audience-open' || event.data.session !== active.session) return;
  const { port1, port2 } = new MessageChannel();
  active.port = port1;
  port1.onmessage = ({ data }) => {
    if (audience !== active || (data.loadId !== undefined && data.loadId !== active.loadId)) return;
    if (data.type === 'ready') {
      active.ready = true;
      clearTimeout(active.timeout);
      send('cues', sheet.cues);
      renderStage();
    } else if (data.type === 'state') acceptState(data.value);
    else if (data.type === 'ended') advanceClip();
    else if (data.type === 'replacement') playReplacement(data.value);
    else if (data.type === 'notice') notice(data.value);
    else if (data.type === 'error') closeAudience(data.value);
    else if (data.type === 'closed') closeAudience('Audience window closed. Rehearsal is paused.');
  };
  active.window.postMessage({ type: 'connect', session: active.session }, location.origin, [port2]);
  loadAudienceClip(active, active.time, false);
});

function loadAudienceClip(active, time, autoplay, returning = false) {
  active.ready = false;
  const loadId = ++active.loadId;
  clearTimeout(active.timeout);
  active.timeout = setTimeout(() => closeAudience('The audience window could not load the clip. Rehearsal is paused.'), 20000);
  active.port.postMessage({
    type: 'load', loadId, value: { file, cues: sheet.cues, base: state.base, volume: state.volume, time, autoplay, returning }
  });
}

function chooseFiles(clip) {
  reconnectId = clip?.id;
  videoInput.multiple = !clip;
  videoInput.click();
}

function renderPlaylist() {
  const list = $('#clip-list');
  const focus = list.contains(document.activeElement) ? document.activeElement.dataset : null;
  list.replaceChildren();
  $('#clip-count').textContent = clips.length;
  $('#playlist-empty').hidden = clips.length > 0;
  for (const [index, clip] of clips.entries()) {
    const { name, duration } = clip.sheet.source;
    const active = clip.id === activeId;
    const row = document.createElement('li');
    row.className = 'clip-row';
    row.dataset.active = active;
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'clip-select';
    select.dataset.clip = clip.id;
    select.dataset.action = 'select';
    select.disabled = busy || (audience && (!audience.ready || !clip.file));
    if (active) select.setAttribute('aria-current', 'true');
    select.innerHTML = '<span class="clip-order"></span><span class="clip-name"><strong></strong><span></span></span>';
    select.querySelector('.clip-order').textContent = index + 1;
    select.querySelector('strong').textContent = name;
    select.querySelector('.clip-name > span').textContent =
      timecode(duration) + (usedAsReplacement(clip.id) ? ' · Replacement clip' : '') +
      (clip.file ? '' : ' · Reconnect file');
    select.addEventListener('click', () => {
      if (!clip.file) chooseFiles(clip);
      else if (!active) selectClip(clip, { autoplay: !state.paused });
    });
    row.append(select);

    const move = offset => {
      clips.splice(index, 1);
      clips.splice(index + offset, 0, clip);
      persist();
      renderPlaylist();
    };
    const up = createControl('up', 'Move ' + name + ' earlier', () => move(-1));
    const down = createControl('down', 'Move ' + name + ' later', () => move(1));
    const remove = createControl('trash', 'Remove ' + name, () => {
      if (usedAsReplacement(clip.id)) {
        notice('Remove the cues that use ' + name + ' as a replacement before removing this clip.');
        return;
      }
      if (clip.sheet.cues.length && !window.confirm('Remove ' + name + ' and its cues from this demo?')) return;
      clips.splice(index, 1);
      if (active) selectClip(clips[index] ?? clips[index - 1]);
      else {
        persist();
        renderStage();
      }
    });
    up.disabled = busy || !!audience || index === 0;
    down.disabled = busy || !!audience || index === clips.length - 1;
    remove.disabled = busy || !!audience || !!replacement;
    for (const [button, action] of [[up, 'up'], [down, 'down'], [remove, 'remove']]) {
      button.dataset.clip = clip.id;
      button.dataset.action = action;
      row.append(button);
    }
    list.append(row);
  }
  if (focus) {
    const buttons = [...list.querySelectorAll('button:enabled')];
    (buttons.find(button => button.dataset.clip === focus.clip && button.dataset.action === focus.action) ??
      buttons.find(button => button.dataset.clip === focus.clip) ?? $('#open-video')).focus();
  }
}

function send(type, value) {
  const message = { type, value };
  if (audience?.ready) audience.port.postMessage(message);
  else playback?.command(message);
}

function seekTimeline(time) {
  cueAnchorId = undefined;
  send('seek', time);
}

function goToCue(cue, start = false) {
  if (!cue) return;
  if (busy || !(playback || audience?.ready)) return;
  cueAnchorId = cue.id;
  const replacementCue = rangeAt(sheet.cues, 'replace', cue.start);
  if (replacementCue) playReplacement(replacementCue);
  else send('activate-cue', { id: cue.id, start });
}

function syncCueControls() {
  const blocked = busy || (audience && !audience.ready);
  $('#add').disabled = !file || blocked || !!editorId;
  $('#add-part').disabled = !sheet.source || blocked;
  cueList.querySelectorAll('.part-add-cue').forEach(button => { button.disabled = $('#add').disabled; });
  cueList.querySelectorAll('.part-play-cue').forEach(button => {
    button.disabled = !file || blocked || button.dataset.hasCue === 'false';
  });
}

function partHeading(label) {
  const heading = document.createElement('span');
  heading.className = 'cue-part-name';
  heading.textContent = label;
  return heading;
}

function renderPart(part, index) {
  const row = document.createElement('li');
  row.className = 'cue-part';
  const header = document.createElement('div');
  header.className = 'cue-part-head';
  const list = document.createElement('ol');
  list.id = 'part-cues-' + index;
  list.className = 'part-cues';
  const partCues = sheet.cues.filter(cue => cue.partId === part.id);
  const count = partCues.length;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'cue-part-toggle';
  toggle.setAttribute('aria-controls', list.id);
  const arrow = document.createElement('span');
  const badge = document.createElement('span');
  badge.className = 'count';
  badge.textContent = count;
  badge.setAttribute('aria-label', count + (count === 1 ? ' cue' : ' cues'));
  toggle.append(arrow, partHeading(part.name), badge);
  const sync = () => {
    toggle.setAttribute('aria-expanded', !part.collapsed);
    arrow.innerHTML = icon(part.collapsed ? 'right' : 'down');
    list.hidden = part.collapsed;
  };
  sync();
  toggle.addEventListener('click', () => {
    part.collapsed = !part.collapsed;
    sync();
    persist();
  });
  const add = createControl('plus', 'Add cue to ' + part.name, () => openEditor(null, part.id));
  add.classList.add('part-add-cue');
  const play = createControl('play', 'Play part ' + part.name, () => goToCue(partCues[0], true));
  play.classList.add('part-play-cue');
  play.dataset.hasCue = count > 0;
  header.append(toggle, play, add,
    createControl('edit', 'Rename part ' + part.name, () => showPartDialog(part)),
    createControl('trash', 'Remove part ' + part.name, () => removePart(part)));
  row.append(header, list);
  if (!count) {
    const empty = document.createElement('li');
    empty.className = 'part-empty';
    empty.textContent = 'No cues in this part.';
    list.append(empty);
  }
  cueList.append(row);
  return list;
}

function renderCues() {
  cueList.replaceChildren();
  markers.replaceChildren();
  const parts = sheet.parts ?? [];
  $('#cue-empty').hidden = !!sheet.cues.length || !!parts.length || !!editorId;
  $('#cue-count').textContent = sheet.cues.length;
  const canSeek = !busy && !!(playback || audience?.ready);
  const partLists = new Map(parts.map((part, index) => [part.id, renderPart(part, index)]));
  if (parts.length && sheet.cues.some(cue => !cue.partId)) {
    const divider = document.createElement('li');
    divider.className = 'cue-part-divider';
    divider.append(partHeading('Ungrouped'));
    cueList.append(divider);
  }
  for (const cue of sheet.cues) {
    const row = document.createElement('li');
    row.className = 'cue-row';
    row.dataset.type = cue.type;
    const seek = document.createElement('button');
    seek.type = 'button';
    seek.className = 'cue-seek';
    seek.disabled = !canSeek;
    seek.innerHTML = '<span class="cue-picto">' + icon(({ jump: 'flag', pause: 'pause', speed: 'speed', skip: 'skip', replace: 'replace' })[cue.type]) + '</span><span><strong></strong><span class="cue-detail"></span></span>';
    seek.querySelector('strong').textContent = cue.label;
    const target = cue.type === 'replace' && clips.find(clip => clip.id === cue.targetId);
    seek.querySelector('.cue-detail').textContent = types[cue.type] + ' · ' + timecode(cue.start, true) +
      (isRange(cue.type) ? '–' + timecode(cue.end, true) : '') +
      (cue.rate ? ' · ' + cue.rate + '×' : '') + (target ? ' · ' + target.sheet.source.name : '');
    seek.title = 'Go to ' + cue.label + ' at ' + timecode(cue.start, true);
    seek.addEventListener('click', () => goToCue(cue));
    const edit = createControl('edit', 'Edit ' + cue.label, () => openEditor(cue));
    const remove = createControl('trash', 'Delete ' + cue.label, () => {
      if (editorId === cue.id) closeEditor(false);
      updateCues(sheet.cues.filter(item => item.id !== cue.id));
      (cueList.querySelector('.part-cues:not([hidden]) .cue-seek:enabled, :scope > .cue-row .cue-seek:enabled') || $('#add')).focus();
    });
    row.append(seek, edit, remove);
    (partLists.get(cue.partId) ?? cueList).append(row);
    if (sheet.source?.duration) {
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.disabled = !canSeek;
      marker.className = isRange(cue.type) ? 'timeline-marker segment' : 'timeline-marker';
      marker.dataset.type = cue.type;
      marker.style.setProperty('--start', (cue.start / sheet.source.duration * 100) + '%');
      if (isRange(cue.type)) marker.style.setProperty('--length', ((cue.end - cue.start) / sheet.source.duration * 100) + '%');
      marker.title = seek.title;
      marker.setAttribute('aria-label', seek.title);
      marker.addEventListener('click', () => goToCue(cue));
      markers.append(marker);
    }
  }
  syncCueControls();
}

function createControl(symbol, label, click) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button row-action';
  button.innerHTML = icon(symbol);
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', click);
  return button;
}

function updateCues(cues) {
  sheet.cues = sorted(cues);
  send('cues', sheet.cues);
  persist();
  renderCues();
  renderPlaylist();
}

function closeEditor(focus = true) {
  editorId = null;
  editor.hidden = true;
  editor.replaceChildren();
  $('#cue-empty').hidden = !!sheet.cues.length || !!sheet.parts?.length;
  syncCueControls();
  if (focus) $('#add').focus();
}

function fillPartOptions(selected = $('#cue-part')?.value) {
  const options = $('#cue-part');
  if (!options) return;
  const parts = sheet.parts ?? [];
  options.replaceChildren(new Option('Ungrouped', ''),
    ...parts.map(part => new Option(part.name, part.id)));
  options.value = parts.some(part => part.id === selected) ? selected : '';
  $('#cue-part-field').hidden = !parts.length;
}

function showPartDialog(part) {
  editingPartId = part?.id ?? null;
  $('#part-dialog-title').textContent = part ? 'Rename part' : 'Add part';
  $('#save-part').textContent = part ? 'Save name' : 'Add part';
  partName.value = part?.name ?? '';
  $('#part-name-error').textContent = '';
  partName.removeAttribute('aria-invalid');
  partDialog.showModal();
  partName.focus();
  if (part) partName.select();
}

function savePart(event) {
  event.preventDefault();
  const name = partName.value.trim();
  const parts = sheet.parts ?? [];
  const duplicate = parts.some(part => part.id !== editingPartId && part.name.toLowerCase() === name.toLowerCase());
  const error = !name || name.length > maxPartName ? 'Enter a part name of 1 to 60 characters.' :
    duplicate ? 'This clip already has a part with that name.' : '';
  if (error) {
    $('#part-name-error').textContent = error;
    partName.setAttribute('aria-invalid', 'true');
    partName.focus();
    return;
  }
  const existing = parts.find(part => part.id === editingPartId);
  if (existing) existing.name = name;
  else sheet.parts = [...parts, { id: newId(), name, collapsed: false }];
  partDialog.close();
  persist();
  fillPartOptions();
  renderCues();
  $('#add-part').focus();
}

function removePart(part) {
  const hasCues = sheet.cues.some(cue => cue.partId === part.id);
  if (hasCues && !window.confirm('Remove the part “' + part.name + '”? Its cues will move to Ungrouped.')) return;
  sheet.parts = sheet.parts.filter(item => item.id !== part.id);
  if (!sheet.parts.length) delete sheet.parts;
  const cues = sheet.cues.map(cue => {
    if (cue.partId !== part.id) return cue;
    const { partId, ...ungrouped } = cue;
    return ungrouped;
  });
  fillPartOptions();
  updateCues(cues);
  $('#add-part').focus();
}

function openEditor(cue, partId = cue?.partId) {
  editorId = cue?.id || 'new';
  $('#cue-empty').hidden = true;
  syncCueControls();
  editor.hidden = false;
  editor.innerHTML = `
    <form class="cue-form">
      <div class="editor-head"><h3>${cue ? 'Edit cue' : 'New cue'}</h3><button type="button" class="icon-button cancel-icon" aria-label="Cancel editing">${icon('x')}</button></div>
      <label for="cue-label">Label</label><input id="cue-label" maxlength="100" placeholder="e.g. Introduce the dashboard" aria-describedby="error-label"><small class="field-error" id="error-label"></small>
      <div id="cue-part-field" hidden><label for="cue-part">Part</label><select id="cue-part"></select></div>
      <label for="cue-type">Action</label><select id="cue-type">${Object.entries(types).map(([value, label]) => '<option value="' + value + '">' + label + '</option>').join('')}</select>
      <div class="cue-fields">
        <div><label for="cue-start">${cue && isRange(cue.type) ? 'Start' : 'Timestamp'}</label><div class="time-field"><input id="cue-start" placeholder="00:00" aria-describedby="error-start"><button type="button" class="icon-button capture" aria-label="Set start to playhead" title="Use playhead">${icon('clock')}</button></div><small class="field-error" id="error-start"></small></div>
        <div id="end-field" hidden><label for="cue-end">End</label><div class="time-field"><input id="cue-end" placeholder="00:00" aria-describedby="error-end"><button type="button" class="icon-button capture" aria-label="Set end to playhead" title="Use playhead">${icon('clock')}</button></div><small class="field-error" id="error-end"></small></div>
      </div>
      <div id="rate-field" hidden><label for="cue-rate">Speed</label><select id="cue-rate" aria-describedby="error-rate">${rates.map(rate => '<option value="' + rate + '">' + rate + '×</option>').join('')}</select><small class="field-error" id="error-rate"></small></div>
      <div id="target-field" hidden>
        <label for="cue-target">Replacement clip</label>
        <select id="cue-target" aria-describedby="target-hint error-target"><option value="">Choose a clip</option></select>
        <p class="field-hint" id="target-hint"></p>
        <small class="field-error" id="error-target"></small>
      </div>
      <div class="editor-actions"><button type="button" class="button subtle cancel">Cancel</button><button class="button primary" type="submit">Save cue</button></div>
    </form>`;
  const form = editor.querySelector('form');
  const label = $('#cue-label');
  const type = $('#cue-type');
  const start = $('#cue-start');
  const end = $('#cue-end');
  const rate = $('#cue-rate');
  const target = $('#cue-target');
  const part = $('#cue-part');
  const otherClips = clips.filter(clip => clip.id !== activeId);
  for (const clip of otherClips) target.add(new Option(clip.sheet.source.name, clip.id));
  target.value = cue?.targetId ?? '';
  $('#target-hint').textContent = otherClips.length ?
    'Play the selected clip, then resume this one at End.' : 'Add another clip to this demo to use as a replacement.';
  label.value = cue?.label ?? '';
  fillPartOptions(partId);
  type.value = cue?.type ?? 'jump';
  start.value = timecode(cue?.start ?? state.time, true);
  end.value = cue?.end === undefined ? '' : timecode(cue.end, true);
  rate.value = cue?.rate ?? 1.5;
  function syncFields() {
    $('#end-field').hidden = !isRange(type.value);
    $('#rate-field').hidden = type.value !== 'speed';
    $('#target-field').hidden = type.value !== 'replace';
    form.querySelector('label[for="cue-start"]').textContent = isRange(type.value) ? 'Start' : 'Timestamp';
  }
  syncFields();
  type.addEventListener('change', syncFields);
  editor.querySelectorAll('.capture').forEach(button => {
    button.disabled = busy || !(playback || audience?.ready);
    button.addEventListener('click', () => { button.previousElementSibling.value = timecode(state.time, true); });
  });
  editor.querySelectorAll('.cancel, .cancel-icon').forEach(button => button.addEventListener('click', () => closeEditor()));
  form.addEventListener('submit', event => {
    event.preventDefault();
    form.querySelectorAll('.field-error').forEach(el => { el.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
    const duration = sheet.source?.duration;
    const readTime = field => duration !== undefined && field.value.trim() === timecode(duration, true)
      ? duration : parseTime(field.value);
    const item = {
      id: cue?.id ?? newId(),
      label: label.value.trim(), type: type.value, start: readTime(start)
    };
    if (isRange(item.type)) item.end = readTime(end);
    if (item.type === 'speed') item.rate = Number(rate.value);
    if (item.type === 'replace') item.targetId = target.value;
    if (part.value) item.partId = part.value;
    const others = sheet.cues.filter(existing => existing.id !== item.id);
    let error = validateCue(item, others, sheet.source?.duration);
    if (!error && item.type === 'replace') {
      const conflict = replacementError(clips, activeId, item.targetId);
      if (conflict) error = ['target', conflict];
    }
    if (error) {
      const field = $('#cue-' + error[0]);
      $('#error-' + error[0]).textContent = error[1];
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
    const selectedPart = sheet.parts?.find(part => part.id === item.partId);
    if (selectedPart) selectedPart.collapsed = false;
    closeEditor(false);
    updateCues([...others, item]);
    $('#add').focus();
  });
  label.focus();
}

async function importSheet(selected) {
  if (!selected || busy || audience) return;
  busy = true;
  renderStage();
  try {
    const data = JSON.parse(await selected.text());
    const imported = decodeDemo(data);
    const source = imported.legacy?.source ?? imported.clips[0]?.sheet.source;
    const preferred = typeof data.demoName === 'string' && data.demoName.trim() ?
      data.demoName : demoTitle(source?.name ?? selected.name);
    const demo = newDemo(availableDemoName(library.demos, preferred), data);
    library.demos.push(demo);
    mediaByDemo.set(demo.id, clips.filter(clip => clip.file));
    busy = false;
    switchDemo(demo);
    notice(file ? 'Demo imported.' : 'Demo imported. Reconnect its local clips to continue.');
  } catch (error) {
    busy = false;
    notice(error instanceof SyntaxError ? 'This file is not valid JSON. Choose an exported Stagecue cue sheet.' : error.message);
    renderStage();
  }
}

function exportSheet() {
  const name = activeDemo().name;
  const demo = { ...encodeDemo(clips, replacement?.sourceId ?? activeId, sheet), demoName: name };
  const download = URL.createObjectURL(new Blob([JSON.stringify(demo, null, 2) + '\n'], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = download;
  anchor.download = name.replace(/[\\/:*?"<>|]/g, '-') + '.stagecue.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(download), 1000);
}

demoList.addEventListener('change', () => {
  const demo = library.demos.find(entry => entry.id === demoList.value);
  if (demo && !busy && !audience) switchDemo(demo);
});
$('#new-demo').addEventListener('click', () => showDemoDialog(false));
$('#rename-demo').addEventListener('click', () => showDemoDialog(true));
$('#delete-demo').addEventListener('click', deleteDemo);
$('#cancel-demo').addEventListener('click', () => demoDialog.close());
demoDialog.querySelector('form').addEventListener('submit', saveDemoName);
$('#add-part').addEventListener('click', () => showPartDialog());
$('#cancel-part').addEventListener('click', () => partDialog.close());
partDialog.querySelector('form').addEventListener('submit', savePart);
$('#open-video').addEventListener('click', () => chooseFiles());
$('#stage-open').addEventListener('click', () => audience ? audience.window.focus() : chooseFiles(currentClip()));
videoInput.addEventListener('change', () => {
  void openVideos([...videoInput.files], reconnectId);
  videoInput.value = '';
});
$('#present').addEventListener('click', openAudience);
$('#import').addEventListener('click', () => cueInput.click());
cueInput.addEventListener('change', () => { void importSheet(cueInput.files[0]); cueInput.value = ''; });
$('#export').addEventListener('click', exportSheet);
$('#dismiss').addEventListener('click', () => notice(''));
$('#add').addEventListener('click', () => openEditor());
function toggle() {
  if (state.paused && state.time >= state.duration && advanceClip()) return;
  send('toggle');
}
$('#play').addEventListener('click', toggle);
for (const [key, button] of Object.entries(navigationButtons)) {
  button.addEventListener('click', () => goToCue(navigation[key]));
}
$('#speed').addEventListener('change', event => send('rate', Number(event.target.value)));
$('#volume').addEventListener('input', event => send('volume', Number(event.target.value)));
$('#mute').addEventListener('click', () => {
  if (state.volume) lastVolume = state.volume;
  send('volume', state.volume ? 0 : lastVolume);
});
scrub.addEventListener('pointerdown', () => { scrubActive = true; });
scrub.addEventListener('input', () => {
  if (scrubActive) renderPlayback();
  else seekTimeline(Number(scrub.value));
});
function finishScrub() {
  if (!scrubActive) return;
  scrubActive = false;
  seekTimeline(Number(scrub.value));
}
window.addEventListener('pointerup', finishScrub);
window.addEventListener('pointercancel', finishScrub);
document.addEventListener('keydown', event => {
  if (demoDialog.open || partDialog.open) return;
  if (event.key === 'Escape' && editorId) { closeEditor(); return; }
  if (event.defaultPrevented || event.target.closest('input, select, textarea, [contenteditable]') ||
      event.ctrlKey || event.metaKey || event.altKey || $('#play').disabled) return;
  switch (event.key.toLowerCase()) {
    case ' ':
      if (event.target.closest('button, a')) return;
      if (!event.repeat) toggle();
      break;
    case 'arrowleft': seekTimeline(state.time - 5); break;
    case 'arrowright': seekTimeline(state.time + 5); break;
    case 'j': goToCue(navigation.previousCue); break;
    case 'k': goToCue(navigation.nextCue); break;
    default: return;
  }
  event.preventDefault();
});
window.addEventListener('pagehide', () => {
  audience?.window.close();
  audience?.port?.close();
  clearPreview();
});
loadLibrary();
refreshDemoList();
renderCues();
renderStage();
