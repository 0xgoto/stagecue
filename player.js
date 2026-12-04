import { crossing, cuesInRange, rangeAt, sorted } from './cues.js';

export function hasMediaDuration(video) {
  return Number.isFinite(video.duration) && video.duration > 0;
}

export function mediaTime(position, { duration, start = 0, end, fallback = start } = {}) {
  const upper = Math.min(
    Number.isFinite(duration) && duration > 0 ? duration : Infinity,
    Number.isFinite(end) ? end : Infinity
  );
  const lower = Number.isFinite(start) ? Math.max(0, start) : 0;
  const time = Number.isFinite(position) ? position : Number.isFinite(fallback) ? fallback : lower;
  return Math.min(Math.max(lower, time), Math.max(0, upper));
}

export function loadVideo(video, file, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(Error('The video took too long to open. Choose a local MP4 or WebM.')), 15000);
    video.addEventListener('loadeddata', loaded);
    video.addEventListener('error', failed);
    signal?.addEventListener('abort', aborted, { once: true });
    video.preload = 'auto';
    video.src = url;
    if (signal?.aborted) aborted();

    function loaded() {
      if (!hasMediaDuration(video) || !video.videoWidth) {
        finish(Error('Choose a video with a supported format and a known duration.'));
      } else finish();
    }
    function failed() { finish(Error('This video could not be opened. Try an MP4 (H.264) or WebM.')); }
    function aborted() { finish(signal.reason); }
    function finish(error) {
      clearTimeout(timer);
      video.removeEventListener('loadeddata', loaded);
      video.removeEventListener('error', failed);
      signal?.removeEventListener('abort', aborted);
      if (error) {
        releaseVideo(video, url);
        reject(error);
      } else resolve(url);
    }
  });
}

export function releaseVideo(video, url) {
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (url) URL.revokeObjectURL(url);
}

export class Playback {
  constructor(video, notify, { cues = [], base = 1, volume = 1, onEnd, onReplacement, range } = {}) {
    this.video = video;
    this.notify = notify;
    this.onEnd = onEnd;
    this.onReplacement = onReplacement;
    this.range = range && {
      start: mediaTime(range.start, { duration: video.duration }),
      end: mediaTime(range.end, { duration: video.duration, fallback: video.duration })
    };
    this.cues = sorted(cuesInRange(cues, this.range));
    this.base = base;
    this.previous = this.time;
    this.lastReport = -Infinity;
    this.usedPauses = new Set();
    this.listeners = new AbortController();
    video.volume = volume;
    const options = { signal: this.listeners.signal };
    for (const event of ['pause', 'playing', 'waiting', 'volumechange']) {
      video.addEventListener(event, () => this.emit(), options);
    }
    video.addEventListener('timeupdate', () => this.tick(), options);
    video.addEventListener('ended', () => this.tick(true), options);
    video.addEventListener('seeked', () => {
      if (video.seeking) return;
      this.previous = this.time;
      this.seekTarget = undefined;
      this.applyRate();
      this.emit();
    }, options);
    video.addEventListener('error', () => {
      this.error = 'Video playback failed. Reopen the local video.';
      this.emit();
    }, options);
    const frame = () => {
      this.tick();
      this.frame = video.requestVideoFrameCallback(frame);
    };
    if (video.requestVideoFrameCallback) this.frame = video.requestVideoFrameCallback(frame);
    this.applyRate();
  }

  get time() {
    return mediaTime(this.seekTarget ?? this.video.currentTime, {
      duration: this.video.duration, ...this.range, fallback: this.previous ?? this.range?.start
    });
  }

  emit() {
    this.lastReport = performance.now();
    const { video } = this;
    const time = this.time;
    const next = this.cues.find(cue =>
      (cue.type === 'pause' && cue.start >= time && !this.usedPauses.has(cue.start) && !rangeAt(this.cues, 'replace', cue.start)) ||
      ((cue.type === 'skip' || cue.type === 'speed' || cue.type === 'replace') && cue.start > time));
    this.notify({
      time, duration: hasMediaDuration(video) ? video.duration : 0, paused: video.paused, ended: video.ended,
      base: this.base, rate: video.playbackRate, volume: video.volume,
      action: this.action || rangeAt(this.cues, 'speed', time),
      next, blocked: !!this.blocked, error: this.error || ''
    });
  }

  applyRate(time = this.time) {
    const rate = rangeAt(this.cues, 'speed', time)?.rate ?? this.base;
    if (this.video.playbackRate !== rate) this.video.playbackRate = rate;
  }

  move(time) {
    time = mediaTime(time, { duration: this.video.duration, ...this.range, fallback: this.time });
    this.previous = time;
    if (this.video.currentTime === time && !this.video.seeking) {
      this.seekTarget = undefined;
      return;
    }
    this.seekTarget = time;
    this.video.currentTime = time;
  }

  seek(time) {
    time = mediaTime(time, { duration: this.video.duration, ...this.range, fallback: this.time });
    if (time < this.range?.end) this.finishedRange = false;
    if (time < this.time) {
      for (const used of this.usedPauses) if (used >= time) this.usedPauses.delete(used);
    }
    if (this.cues.some(cue => cue.type === 'pause' && cue.start === time)) this.usedPauses.add(time);
    this.action = undefined;
    this.move(time);
    this.applyRate(time);
    this.emit();
  }

  hitPause(cue) {
    this.usedPauses.add(cue.start);
    this.video.pause();
    this.action = cue;
    this.move(cue.start);
    this.applyRate(cue.start);
  }

  hitReplacement(cue) {
    this.video.pause();
    this.action = cue;
    this.move(cue.start);
    this.emit();
    this.onReplacement?.(cue);
  }

  resumeAt(time) {
    this.seek(time);
    const pause = this.cues.find(cue => cue.type === 'pause' && cue.start === time);
    if (pause && !rangeAt(this.cues, 'replace', time)) {
      this.hitPause(pause);
      this.emit();
    } else if (this.range && time >= this.range.end) {
      this.finishRange();
    } else if (time >= this.video.duration) {
      this.onEnd?.();
    } else {
      void this.play();
    }
  }

  advanceSkip(cue) {
    let destination = cue.end;
    const pauseAt = time => !rangeAt(this.cues, 'replace', time) &&
      this.cues.find(item => item.type === 'pause' && item.start === time);
    let next = pauseAt(destination);
    while (!next) {
      const adjacent = rangeAt(this.cues, 'skip', destination);
      if (!adjacent) break;
      destination = adjacent.end;
      next = pauseAt(destination);
    }
    if (next) {
      this.hitPause(next);
      return false;
    }
    this.action = { ...cue, end: destination };
    this.move(destination);
    this.applyRate(destination);
    if (this.range && destination >= this.range.end) {
      this.finishRange();
      return false;
    }
    if (destination >= this.video.duration) {
      this.video.pause();
      this.onEnd?.();
    }
    return destination < this.video.duration;
  }

  finishRange() {
    if (this.finishedRange) return;
    this.finishedRange = true;
    this.video.pause();
    this.emit();
    this.onEnd?.();
  }

  tick(ended = false) {
    if (this.video.seeking || this.seekTarget !== undefined) return;
    const { currentTime, paused } = this.video;
    if (!Number.isFinite(currentTime)) return;
    let changed = ended;
    if (!paused || ended) {
      const cue = crossing(this.cues, this.previous, currentTime, this.usedPauses);
      if (cue?.type === 'pause') this.hitPause(cue);
      else if (cue?.type === 'skip') this.advanceSkip(cue);
      else if (cue?.type === 'replace') {
        this.hitReplacement(cue);
        return;
      }
      else {
        if (this.range && currentTime >= this.range.end) {
          this.finishRange();
          return;
        }
        this.previous = currentTime;
        const previousRate = this.video.playbackRate;
        this.applyRate();
        changed ||= previousRate !== this.video.playbackRate;
        if (this.action?.type === 'skip' && currentTime > this.action.end + 1) this.action = undefined;
      }
      changed ||= !!cue;
    }
    if (changed || performance.now() - this.lastReport >= 85) this.emit();
    if (ended && this.action?.type !== 'pause' && this.action?.type !== 'replace' &&
        this.time >= this.video.duration) this.onEnd?.();
  }

  async play() {
    if (!this.video.paused) return;
    if (this.range && this.time >= this.range.end) {
      this.finishRange();
      return;
    }
    this.error = '';
    this.blocked = false;
    this.action = undefined;
    if (this.video.ended && this.time >= this.video.duration) {
      this.usedPauses.clear();
      this.move(0);
    }
    const skip = rangeAt(this.cues, 'skip', this.time);
    if (skip && !this.advanceSkip(skip)) {
      this.emit();
      return;
    }
    const replacement = rangeAt(this.cues, 'replace', this.time);
    if (replacement) {
      this.hitReplacement(replacement);
      return;
    }
    this.applyRate();
    try {
      await this.video.play();
    } catch (error) {
      if (error.name === 'AbortError' || this.listeners.signal.aborted) return;
      this.blocked = error.name === 'NotAllowedError';
      this.error = this.blocked ? 'Click Start playback in the video window, then use the presenter controls.' :
        'Playback failed. Reopen the video and try again.';
    }
    this.emit();
  }

  activateCue(cue, start) {
    if (cue.type === 'pause') {
      this.seek(cue.start);
      this.hitPause(cue);
      this.emit();
      return;
    }
    const shouldPlay = start || !this.video.paused;
    this.seek(cue.start);
    if (!shouldPlay) return;
    if (cue.type === 'skip' && !this.advanceSkip(cue)) {
      this.emit();
      return;
    }
    void this.play();
    this.emit();
  }

  command({ type, value }) {
    switch (type) {
      case 'play': void this.play(); break;
      case 'pause': this.video.pause(); this.emit(); break;
      case 'toggle':
        if (this.video.paused) void this.play();
        else { this.video.pause(); this.emit(); }
        break;
      case 'activate-cue': {
        const cue = this.cues.find(item => item.id === value.id);
        if (cue) this.activateCue(cue, value.start);
        break;
      }
      case 'seek': this.seek(value); break;
      case 'rate': this.base = value; this.applyRate(); this.emit(); break;
      case 'volume': this.video.volume = value; this.emit(); break;
      case 'cues':
        this.cues = sorted(cuesInRange(value, this.range));
        if (this.action && !this.cues.some(cue => cue.id === this.action.id)) this.action = undefined;
        this.applyRate();
        this.emit();
        break;
    }
  }

  destroy() {
    this.listeners.abort();
    if (this.frame !== undefined) this.video.cancelVideoFrameCallback(this.frame);
    this.video.pause();
  }
}
