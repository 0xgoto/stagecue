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

function send(type, value) {
  port?.postMessage({ type, value });
}

async function receive({ data }) {
  if (data.type === 'load' && !controller) {
    const { file, time, cues, base, volume } = data.value;
    status.textContent = 'Opening video…';
    try {
      url = await loadVideo(video, file);
      controller = new Playback(video, state => {
        unlock.hidden = !state.blocked;
        send('state', state);
      }, { cues, base, volume });
      controller.seek(time);
      status.hidden = true;
      send('ready');
    } catch (error) {
      send('error', error.message);
      status.textContent = error.message;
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
