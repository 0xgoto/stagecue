import { Playback, hasMediaDuration, loadVideo, mediaTime, releaseVideo } from './player.js';
import { mountIcons } from './icons.js';

mountIcons();
const status = document.querySelector('#audience-status');
const unlock = document.querySelector('#unlock');
const fullscreen = document.querySelector('#fullscreen');
const opener = window.opener;
const session = new URLSearchParams(location.search).get('session');
const slots = [...document.querySelectorAll('video')].map(video => ({ video }));
let active;
let loadId;
let controller;
let port;

function send(type, value, id) {
  port?.postMessage({ type, value, loadId: id });
}

function seekFrame(video, position, signal) {
  if (signal.aborted) return Promise.reject(signal.reason);
  if (hasMediaDuration(video) && !video.seeking && video.readyState >= 2 &&
      Math.abs(video.currentTime - mediaTime(position, { duration: video.duration })) < 0.001)
    return Promise.resolve();
  return new Promise((resolve, reject) => {
    let positioned = false;
    const events = ['loadedmetadata', 'durationchange', 'seeked', 'loadeddata', 'canplay'];
    const timer = setTimeout(() => finish(Error('The video frame took too long to prepare.')), 12000);
    for (const event of events) video.addEventListener(event, check);
    video.addEventListener('error', fail);
    signal.addEventListener('abort', abort, { once: true });
    check();

    function check() {
      if (!hasMediaDuration(video)) return;
      if (!positioned) {
        positioned = true;
        const time = mediaTime(position, { duration: video.duration });
        if (video.currentTime !== time) {
          try { video.currentTime = time; }
          catch (error) { finish(error); return; }
        }
      }
      if (!video.seeking && video.readyState >= 2) finish();
    }
    function fail() { finish(Error('The video could not seek to the selected time.')); }
    function abort() { finish(signal.reason); }
    function finish(error) {
      clearTimeout(timer);
      for (const event of events) video.removeEventListener(event, check);
      video.removeEventListener('error', fail);
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve();
    }
  });
}

function prepare(slot, { file, clipId, time }) {
  const key = JSON.stringify([clipId, time]);
  if (slot.task?.key === key && (!slot.task.ready || (hasMediaDuration(slot.video) && !slot.video.error)))
    return slot.task;
  slot.task?.abort.abort();
  const abort = new AbortController();
  const { signal } = abort;
  const task = { key, abort, ready: false };
  slot.task = task;
  task.result = (async () => {
    if (slot.clipId !== clipId || !hasMediaDuration(slot.video) || slot.video.error) {
      if (slot.url) releaseVideo(slot.video, slot.url);
      slot.url = undefined;
      slot.clipId = undefined;
      const url = await loadVideo(slot.video, file, signal);
      if (signal.aborted) {
        URL.revokeObjectURL(url);
        signal.throwIfAborted();
      }
      slot.url = url;
      slot.clipId = clipId;
    }
    await seekFrame(slot.video, time, signal);
    signal.throwIfAborted();
    task.ready = true;
  })();
  task.result.catch(() => {
    if (slot.task === task) slot.task = undefined;
  });
  return task;
}

async function receive({ data }) {
  if (data.type === 'prepare') {
    if (controller && data.loadId === loadId) {
      prepare(slots.find(slot => slot !== active), data.value);
    }
    return;
  }
  if (data.type !== 'load') {
    controller?.command(data);
    return;
  }

  const started = performance.now();
  const { loadId: id, value } = data;
  const { clipId, cues, base, volume, autoplay, returning, range } = value;
  const time = mediaTime(value.time, range);
  loadId = id;
  controller?.destroy();
  controller = undefined;
  unlock.hidden = true;
  const incoming = slots.find(slot => slot !== active);
  const task = prepare(incoming, { ...value, time });
  const preloaded = task.ready;
  try {
    await task.result;
    if (id !== loadId) return;
    const outgoing = active;
    active = incoming;
    const { video } = incoming;
    video.removeAttribute('aria-hidden');
    video.dataset.active = 'true';
    if (outgoing) {
      outgoing.video.setAttribute('aria-hidden', 'true');
      delete outgoing.video.dataset.active;
      outgoing.task = undefined;
    }
    controller = new Playback(video, state => {
      unlock.hidden = !state.blocked;
      send('state', state, id);
    }, {
      cues, base, volume, range,
      onEnd: () => queueMicrotask(() => send('ended', undefined, id)),
      onReplacement: cue => queueMicrotask(() => send('replacement', cue, id))
    });
    if (!returning && time > 0) controller.seek(time);
    else if (!returning) controller.emit();
    status.hidden = true;
    performance.measure('stagecue-transition', { start: started, end: performance.now(), detail: { clipId, time, preloaded } });
    send('ready', undefined, id);
    if (returning) controller.resumeAt(time);
    else if (autoplay) void controller.play();
  } catch (error) {
    if (id !== loadId) return;
    send('error', error.message, id);
    status.textContent = error.message;
    status.hidden = false;
  }
}

window.addEventListener('message', event => {
  if (port || event.source !== opener || event.origin !== location.origin ||
      event.data?.type !== 'connect' || event.data.session !== session || !event.ports[0]) return;
  port = event.ports[0];
  port.onmessage = receive;
});
if (opener && session) opener.postMessage({ type: 'audience-open', session }, location.origin);

unlock.addEventListener('click', () => controller?.play());
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    send('notice', 'Fullscreen is unavailable. Use your browser’s fullscreen controls.');
  }
}
fullscreen.addEventListener('click', toggleFullscreen);
document.addEventListener('keydown', event => {
  if (event.key.toLowerCase() === 'f' && !event.repeat && !event.ctrlKey &&
      !event.metaKey && !event.altKey) void toggleFullscreen();
});
window.addEventListener('pagehide', () => {
  send('closed');
  controller?.destroy();
  for (const slot of slots) {
    slot.task?.abort.abort();
    if (slot.url) releaseVideo(slot.video, slot.url);
  }
  port?.close();
});
