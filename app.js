import { decodeSheet, isRange, parseTime, rates, sorted, timecode, types, validateCue } from './cues.js';
import { icon, mountIcons } from './icons.js';
import { Playback, loadVideo, releaseVideo } from './player.js';

const $ = selector => document.querySelector(selector);
const storageKey = 'stagecue.sheet.v1';
const emptySheet = () => ({ version: 1, source: null, cues: [] });
const preview = $('#preview');
const scrub = $('#scrub');
const editor = $('#cue-editor');
const cueList = $('#cue-list');
const markers = $('#markers');
const videoInput = $('#video-file');
const cueInput = $('#cue-file');
const controls = ['#play', '#scrub', '#volume', '#mute', '#speed'].map($);
let sheet = emptySheet();
let file;
let url;
let playback;
let audience;
let busy = false;
let editorId = null;
let scrubActive = false;
let lastVolume = 1;
let state = { time: 0, duration: 0, paused: true, base: 1, volume: 1 };
let previousJump;
let nextJump;
let lastError = '';

mountIcons();

function notice(message) {
  $('#notice-copy').textContent = message;
  $('#notice').hidden = !message;
}

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) sheet = decodeSheet(JSON.parse(saved));
} catch {
  notice('The saved cue sheet could not be read. Import a copy to recover your cues.');
  $('#save-state').textContent = 'Local save unavailable';
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(sheet));
    $('#save-state').textContent = 'Saved on this device';
  } catch {
    $('#save-state').textContent = 'Local save unavailable';
    notice('Your browser could not save this cue sheet. Export a copy to keep it.');
  }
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
    'Choose a local video to start building your cue sheet.';
  $('#file-name').textContent = file?.name || sheet.source?.name || 'No video loaded';
  $('#open-label').textContent = file ? 'Change video' : 'Open video';
  $('#open-video').disabled = busy || remote;
  $('#present').disabled = !file || busy;
  $('#present-label').textContent = remote ? 'Close audience window' : 'Open audience window';
  $('#add').disabled = !file || busy || !!editorId;
  $('#import').disabled = busy || remote;
  $('#export').disabled = !sheet.source && !sheet.cues.length;
  $('#stage').classList.toggle('has-video', !!playback && !remote);
  const canSeek = !busy && !!(playback || audience?.ready);
  document.querySelectorAll('.cue-seek, .timeline-marker, .capture').forEach(button => { button.disabled = !canSeek; });
  renderPlayback();
}

function renderPlayback() {
  const ready = !busy && !!(playback || audience?.ready);
  controls.forEach(el => { el.disabled = !ready; });
  previousJump = sheet.cues.findLast(cue => cue.type === 'jump' && cue.start < state.time - 0.35);
  nextJump = sheet.cues.find(cue => cue.type === 'jump' && cue.start > state.time + 0.15);
  $('#previous').disabled = !ready || !previousJump;
  $('#next').disabled = !ready || !nextJump;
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
  const caption = state.action?.type === 'pause' ? 'Paused at ' + state.action.label :
    state.action?.type === 'speed' ? state.rate + '× · ' + state.action.label :
    state.action?.type === 'skip' ? 'Skipped ' + state.action.label :
    upcoming || (ready ? 'No upcoming automatic cues' : sheet.source && !file ? 'Reconnect the video to use your cues' : 'Load a video to rehearse');
  $('#playback-caption').textContent = caption;
  $('#next-cue').hidden = !state.action || !upcoming;
  $('#next-cue').textContent = upcoming;
  $('#state-dot').dataset.status = state.action?.type || (ready ? 'ready' : '');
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

async function restorePreview(time) {
  busy = true;
  renderStage();
  try {
    url = await loadVideo(preview, file);
    playback = new Playback(preview, acceptState, { cues: sheet.cues, base: state.base, volume: state.volume });
    playback.seek(time);
  } catch (error) {
    file = undefined;
    notice(error.message);
  } finally {
    busy = false;
    renderStage();
  }
}

function matches(source, candidate, duration) {
  return !!source && source.size === candidate.size && Math.abs(source.duration - duration) < 0.05;
}

async function openVideo(selected) {
  if (!selected || busy || audience) return;
  busy = true;
  const previousTime = playback?.time ?? 0;
  clearPreview();
  renderStage();
  try {
    url = await loadVideo(preview, selected);
    if (sheet.source && sheet.cues.length && !matches(sheet.source, selected, preview.duration)) {
      if (!window.confirm('This is a different video. Start a new cue sheet for it? Your current sheet will be replaced.')) {
        releaseVideo(preview, url);
        url = undefined;
        if (file) await restorePreview(previousTime);
        return;
      }
      sheet = emptySheet();
    }
    const outside = sheet.cues.find(cue => cue.start > preview.duration || cue.end > preview.duration);
    if (outside) {
      const bound = Math.max(outside.start, outside.end || 0);
      if (bound - preview.duration >= 0.05) throw Error('A saved cue is past the end of this video. Open the matching file.');
      sheet.cues = sheet.cues.map(cue => {
        if (cue.start >= preview.duration && isRange(cue.type)) throw Error('A saved range is past the end of this video. Open the matching file.');
        return { ...cue, start: Math.min(cue.start, preview.duration), ...(isRange(cue.type) ? { end: Math.min(cue.end, preview.duration) } : {}) };
      });
    }
    file = selected;
    sheet.source = { name: file.name, size: file.size, duration: preview.duration };
    playback = new Playback(preview, acceptState, { cues: sheet.cues, base: state.base, volume: state.volume });
    playback.emit();
    notice('');
    lastError = '';
    closeEditor(false);
    persist();
    renderCues();
  } catch (error) {
    if (url) releaseVideo(preview, url);
    url = undefined;
    if (file) await restorePreview(previousTime);
    notice(error.message);
  } finally {
    busy = false;
    renderStage();
  }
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
  audience = { window: popup, session, time, ready: false };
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
    if (audience !== active) return;
    if (data.type === 'ready') {
      active.ready = true;
      clearTimeout(active.timeout);
      send('cues', sheet.cues);
      renderStage();
    } else if (data.type === 'state') acceptState(data.value);
    else if (data.type === 'notice') notice(data.value);
    else if (data.type === 'error') closeAudience(data.value);
    else if (data.type === 'closed') closeAudience('Audience window closed. Rehearsal is paused.');
  };
  active.window.postMessage({ type: 'connect', session: active.session }, location.origin, [port2]);
  port1.postMessage({ type: 'load', value: { file, cues: sheet.cues, base: state.base, volume: state.volume, time: active.time } });
});

function send(type, value) {
  const message = { type, value };
  if (audience?.ready) audience.port.postMessage(message);
  else playback?.command(message);
}

function enableTimelineSeek(time) {
  if (busy || !(playback || audience?.ready)) return;
  send('seek', time);
}

function renderCues() {
  cueList.replaceChildren();
  markers.replaceChildren();
  $('#cue-empty').hidden = !!sheet.cues.length || !!editorId;
  $('#cue-count').textContent = sheet.cues.length;
  const canSeek = !busy && !!(playback || audience?.ready);
  for (const cue of sheet.cues) {
    const row = document.createElement('li');
    row.className = 'cue-row';
    row.dataset.type = cue.type;
    const seek = document.createElement('button');
    seek.type = 'button';
    seek.className = 'cue-seek';
    seek.disabled = !canSeek;
    seek.innerHTML = '<span class="cue-picto">' + icon(({ jump: 'flag', pause: 'pause', speed: 'speed', skip: 'skip' })[cue.type]) + '</span><span><strong></strong><span class="cue-detail"></span></span>';
    seek.querySelector('strong').textContent = cue.label;
    seek.querySelector('.cue-detail').textContent = types[cue.type] + ' · ' + timecode(cue.start, true) +
      (isRange(cue.type) ? '–' + timecode(cue.end, true) : '') + (cue.rate ? ' · ' + cue.rate + '×' : '');
    seek.title = 'Go to ' + cue.label + ' at ' + timecode(cue.start, true);
    seek.addEventListener('click', () => enableTimelineSeek(cue.start));
    const edit = createControl('edit', 'Edit ' + cue.label, () => openEditor(cue));
    const remove = createControl('trash', 'Delete ' + cue.label, () => {
      if (editorId === cue.id) closeEditor(false);
      updateCues(sheet.cues.filter(item => item.id !== cue.id));
      (cueList.querySelector('.cue-seek') || $('#add')).focus();
    });
    row.append(seek, edit, remove);
    cueList.append(row);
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
      marker.addEventListener('click', () => enableTimelineSeek(cue.start));
      markers.append(marker);
    }
  }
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
}

function closeEditor(focus = true) {
  editorId = null;
  editor.hidden = true;
  editor.replaceChildren();
  $('#cue-empty').hidden = !!sheet.cues.length;
  $('#add').disabled = !file || busy;
  if (focus) $('#add').focus();
}

function openEditor(cue) {
  editorId = cue?.id || 'new';
  $('#cue-empty').hidden = true;
  $('#add').disabled = true;
  editor.hidden = false;
  editor.innerHTML = `
    <form class="cue-form">
      <div class="editor-head"><h3>${cue ? 'Edit cue' : 'New cue'}</h3><button type="button" class="icon-button cancel-icon" aria-label="Cancel editing">${icon('x')}</button></div>
      <label for="cue-label">Label</label><input id="cue-label" maxlength="100" placeholder="e.g. Introduce the dashboard" aria-describedby="error-label"><small class="field-error" id="error-label"></small>
      <label for="cue-type">Action</label><select id="cue-type">${Object.entries(types).map(([value, label]) => '<option value="' + value + '">' + label + '</option>').join('')}</select>
      <div class="cue-fields">
        <div><label for="cue-start">${cue && isRange(cue.type) ? 'Start' : 'Timestamp'}</label><div class="time-field"><input id="cue-start" placeholder="00:00" aria-describedby="error-start"><button type="button" class="icon-button capture" aria-label="Set start to playhead" title="Use playhead">${icon('clock')}</button></div><small class="field-error" id="error-start"></small></div>
        <div id="end-field" hidden><label for="cue-end">End</label><div class="time-field"><input id="cue-end" placeholder="00:00" aria-describedby="error-end"><button type="button" class="icon-button capture" aria-label="Set end to playhead" title="Use playhead">${icon('clock')}</button></div><small class="field-error" id="error-end"></small></div>
      </div>
      <div id="rate-field" hidden><label for="cue-rate">Speed</label><select id="cue-rate">${rates.map(rate => '<option value="' + rate + '">' + rate + '×</option>').join('')}</select></div>
      <div class="editor-actions"><button type="button" class="button subtle cancel">Cancel</button><button class="button primary" type="submit">Save cue</button></div>
    </form>`;
  const form = editor.querySelector('form');
  const label = $('#cue-label');
  const type = $('#cue-type');
  const start = $('#cue-start');
  const end = $('#cue-end');
  const rate = $('#cue-rate');
  label.value = cue?.label ?? '';
  type.value = cue?.type ?? 'jump';
  start.value = timecode(cue?.start ?? state.time, true);
  end.value = cue?.end === undefined ? '' : timecode(cue.end, true);
  rate.value = cue?.rate ?? 1.5;
  function syncFields() {
    $('#end-field').hidden = !isRange(type.value);
    $('#rate-field').hidden = type.value !== 'speed';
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
      id: cue?.id ?? (crypto.randomUUID?.() || Math.random().toString(36).slice(2)),
      label: label.value.trim(), type: type.value, start: readTime(start)
    };
    if (isRange(item.type)) item.end = readTime(end);
    if (item.type === 'speed') item.rate = Number(rate.value);
    const others = sheet.cues.filter(existing => existing.id !== item.id);
    const error = validateCue(item, others, sheet.source?.duration);
    if (error) {
      const field = $('#cue-' + error[0]);
      $('#error-' + error[0]).textContent = error[1];
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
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
    const imported = decodeSheet(JSON.parse(await selected.text()));
    if (file && !matches(imported.source, file, state.duration)) {
      clearPreview();
      file = undefined;
      state = { ...state, time: 0, duration: 0, paused: true, action: undefined, next: undefined };
    }
    sheet = imported;
    closeEditor(false);
    updateCues(sheet.cues);
    notice(file ? 'Cue sheet imported.' : 'Cue sheet imported. Choose its local video to continue.');
    renderStage();
  } catch (error) {
    notice(error instanceof SyntaxError ? 'This file is not valid JSON. Choose an exported Stagecue cue sheet.' : error.message);
  } finally {
    busy = false;
    renderStage();
  }
}

function exportSheet() {
  const download = URL.createObjectURL(new Blob([JSON.stringify(sheet, null, 2) + '\n'], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = download;
  anchor.download = (sheet.source?.name.replace(/\.[^.]+$/, '') || 'walkthrough') + '.stagecue.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(download), 1000);
}

$('#open-video').addEventListener('click', () => videoInput.click());
$('#stage-open').addEventListener('click', () => audience ? audience.window.focus() : videoInput.click());
videoInput.addEventListener('change', () => { void openVideo(videoInput.files[0]); videoInput.value = ''; });
$('#present').addEventListener('click', openAudience);
$('#import').addEventListener('click', () => cueInput.click());
cueInput.addEventListener('change', () => { void importSheet(cueInput.files[0]); cueInput.value = ''; });
$('#export').addEventListener('click', exportSheet);
$('#dismiss').addEventListener('click', () => notice(''));
$('#add').addEventListener('click', () => openEditor());
function toggle() { send(state.paused ? 'play' : 'pause'); }
$('#play').addEventListener('click', toggle);
$('#previous').addEventListener('click', () => { if (previousJump) send('seek', previousJump.start); });
$('#next').addEventListener('click', () => { if (nextJump) send('seek', nextJump.start); });
$('#speed').addEventListener('change', event => send('rate', Number(event.target.value)));
$('#volume').addEventListener('input', event => send('volume', Number(event.target.value)));
$('#mute').addEventListener('click', () => {
  if (state.volume) lastVolume = state.volume;
  send('volume', state.volume ? 0 : lastVolume);
});
scrub.addEventListener('pointerdown', () => { scrubActive = true; });
scrub.addEventListener('input', () => {
  if (scrubActive) renderPlayback();
  else send('seek', Number(scrub.value));
});
function finishScrub() {
  if (!scrubActive) return;
  scrubActive = false;
  send('seek', Number(scrub.value));
}
window.addEventListener('pointerup', finishScrub);
window.addEventListener('pointercancel', finishScrub);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && editorId) { closeEditor(); return; }
  if (event.defaultPrevented || event.target.closest('input, select, textarea, [contenteditable]') ||
      event.ctrlKey || event.metaKey || event.altKey || $('#play').disabled) return;
  switch (event.key.toLowerCase()) {
    case ' ':
      if (event.target.closest('button, a')) return;
      if (!event.repeat) toggle();
      break;
    case 'arrowleft': send('seek', state.time - 5); break;
    case 'arrowright': send('seek', state.time + 5); break;
    case 'j': if (previousJump) send('seek', previousJump.start); break;
    case 'k': if (nextJump) send('seek', nextJump.start); break;
    default: return;
  }
  event.preventDefault();
});
window.addEventListener('pagehide', () => {
  audience?.window.close();
  audience?.port?.close();
  clearPreview();
});
renderCues();
renderStage();
