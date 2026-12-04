import { Playback, loadVideo, releaseVideo } from './player.js';
import { mountIcons } from './icons.js';

mountIcons();
const video = document.querySelector('video');
const status = document.querySelector('#audience-status');
const unlock = document.querySelector('#unlock');
const fullscreen = document.querySelector('#fullscreen');
const opener = window.opener;
const session = new URLSearchParams(location.search).get('session');
let controller;
let url;
let port;

function send(type, value, loadId) {
  port?.postMessage({ type, value, loadId });
}

async function receive({ data }) {
  if (data.type === 'load') {
    const { loadId, value: { file, time, cues, base, volume, autoplay, returning } } = data;
    controller?.destroy();
    controller = undefined;
    if (url) releaseVideo(video, url);
    url = undefined;
    unlock.hidden = true;
    try {
      url = await loadVideo(video, file);
      controller = new Playback(video, state => {
        unlock.hidden = !state.blocked;
        send('state', state, loadId);
      }, {
        cues, base, volume,
        onEnd: () => queueMicrotask(() => send('ended', undefined, loadId)),
        onReplacement: cue => queueMicrotask(() => send('replacement', cue, loadId))
      });
      if (!returning && time > 0) controller.seek(time);
      else if (!returning) controller.emit();
      status.hidden = true;
      send('ready', undefined, loadId);
      if (returning) controller.resumeAt(time);
      else if (autoplay) void controller.play();
    } catch (error) {
      send('error', error.message, loadId);
      status.textContent = error.message;
      status.hidden = false;
    }
  } else {
    controller?.command(data);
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
  if (url) releaseVideo(video, url);
  port?.close();
});
