'use strict';

const $ = id => document.getElementById(id);
const screenCanvas = $('screen');
const colors = document.querySelectorAll('[data-ink]');
const thumbs = Array.from({ length: 10 }, () => {
  const tile = document.createElement('canvas');
  tile.width = 360;
  tile.height = 640;
  $('strip').append(tile);
  return tile;
});
const guides = {
  short: [11, 18, 24, 7],
  reel: [15, 15, 32, 6],
  square: [21.875, 0, 21.875, 0],
  off: null
};
let clip = null, sourceFile = null, url = '', generation = 0, thumbTask = 0;
let duration = 3, at = 0, playing = false, started, paintId, timer;
let ink = colors[0].dataset.ink, titleBounds, activeGuide;
let samples = [], changes = [], peakIndex = -1;
const bars = thumbs.map((_, i) => {
  const button = document.createElement('button');
  button.disabled = true;
  button.onclick = () => { stop(); seek(samples[i]); };
  $('changes').append(button);
  return button;
});

function notify(message) {
  $('notice').textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => $('notice').textContent = '', 3500);
}

function drawTitle(ctx, mask = false) {
  const text = $('title').value.trim();
  if (!text) return null;
  const family = ['bold italic %px Georgia, serif', '900 %px Arial, sans-serif',
    'bold %px monospace'][$('type').selectedIndex];
  const anchor = $('position').selectedIndex;
  let measuredSize;
  const { lines, size } = Frame.titleLayout(text, (value, fontSize) => {
    if (fontSize !== measuredSize) {
      ctx.font = family.replace('%', fontSize);
      measuredSize = fontSize;
    }
    return ctx.measureText(value).width;
  });
  const height = size * (1 + 0.94 * (lines.length - 1));
  const top = [235, (1920 - height) / 2, 1440 - height][anchor];
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = mask ? 'transparent' : '#20110930';
  ctx.shadowBlur = size / 22;
  ctx.shadowOffsetY = 3;
  const bounds = { top: Infinity, left: Infinity, right: -Infinity, bottom: -Infinity };
  lines.forEach((value, i) => {
    if (!value) return;
    const y = top + size * (0.5 + i * 0.94);
    const metrics = ctx.measureText(value);
    bounds.top = Math.min(bounds.top, y - metrics.actualBoundingBoxAscent);
    bounds.bottom = Math.max(bounds.bottom, y + metrics.actualBoundingBoxDescent);
    bounds.left = Math.min(bounds.left, 490 - metrics.actualBoundingBoxLeft);
    bounds.right = Math.max(bounds.right, 490 + metrics.actualBoundingBoxRight);
    ctx.fillText(value, 490, y);
  });
  return bounds;
}

function paint(canvas, video, seconds, title = false) {
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(canvas.width / 1080, canvas.height / 1920);
  if (video) {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.drawImage(video, ...Frame.fit(video.videoWidth, video.videoHeight,
      1080, 1920, $('fit').value === 'Contain'));
  } else Landscape(ctx, seconds);
  if (title) {
    titleBounds = drawTitle(ctx);
    updateFeedback();
  }
  ctx.restore();
}

function preview() {
  const current = Math.min(9, Math.floor(10 * at / duration));
  for (const [i, bar] of bars.entries()) {
    if (bar.classList.contains('current') !== (i === current)) bar.classList.toggle('current', i === current);
  }
  $('seek').value = at;
  $('time').textContent = at.toFixed(2);
  if (!clip?.seeking) paint(screenCanvas, clip, at, true);
}

function seek(seconds) {
  at = Math.max(0, Math.min(duration, seconds));
  if (clip) clip.currentTime = Math.min(at, Math.max(0, clip.duration - 0.001));
  preview();
}

function stop() {
  if (playing && clip && !clip.seeking) at = Math.min(clip.currentTime, duration);
  playing = false;
  clip?.pause();
  cancelAnimationFrame(paintId);
  $('play').setAttribute('aria-label', 'Play opening');
  $('play').querySelector('path').setAttribute('d', 'M6 3l14 9-14 9z');
}

function tick() {
  if (!playing) return;
  const seconds = clip ? clip.currentTime : (performance.now() - started) / 1000;
  if (seconds >= duration || clip?.ended) {
    stop();
    seek(duration);
    return;
  }
  at = seconds;
  preview();
  paintId = requestAnimationFrame(tick);
}

$('play').onclick = async () => {
  if (playing) return stop();
  if (at >= duration - 0.001) seek(0);
  playing = true;
  $('play').setAttribute('aria-label', 'Pause');
  $('play').querySelector('path').setAttribute('d', 'M5 4h5v16H5zM14 4h5v16h-5z');
  started = performance.now() - at * 1000;
  const ticket = generation;
  try {
    if (clip) await clip.play();
    if (ticket === generation && playing) tick();
  } catch {
    if (ticket === generation && playing) {
      stop();
      notify('Playback unavailable. Drag the playhead to scrub.');
    }
  }
};

function waitFor(video, event) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(fail, 15000);
    function done() {
      clearTimeout(timeout);
      video.removeEventListener(event, success);
      video.removeEventListener('error', fail);
    }
    function success() { done(); resolve(); }
    function fail() { done(); reject(new Error('Video decoding failed')); }
    video.addEventListener(event, success);
    video.addEventListener('error', fail);
  });
}

async function decode(src) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const ready = waitFor(video, 'loadeddata');
  video.src = src;
  await ready;
  if (!video.videoWidth || !isFinite(video.duration) || !video.duration) {
    throw new Error('Unsupported media');
  }
  return video;
}

async function drawStrip() {
  const task = ++thumbTask;
  const times = samples = Frame.sampleTimes(duration, thumbs.length);
  changes = [];
  peakIndex = -1;
  $('peak').disabled = $('sheet').disabled = true;
  $('peak').textContent = 'Sampling…';
  let previous;
  for (const bar of bars) {
    bar.disabled = true;
    bar.style.setProperty('--level', '0%');
  }
  for (const canvas of thumbs) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  let reader;
  try {
    reader = url ? await decode(url) : null;
    for (const [i, t] of times.entries()) {
      if (task !== thumbTask) return;
      if (reader) {
        const ready = waitFor(reader, 'seeked');
        reader.currentTime = t;
        await ready;
      }
      if (task !== thumbTask) return;
      const tile = thumbs[i];
      paint(tile, reader, t);
      const current = tile.getContext('2d').getImageData(0, 0, tile.width, tile.height).data;
      changes.push(previous ? Frame.difference(previous, current) : 0);
      previous = current;
      const label = t.toFixed(2) + 's · ' + (i ? 'Luma change ' + changes[i].toFixed(2) + ' / 255' : 'First sample');
      bars[i].setAttribute('aria-label', label);
      bars[i].disabled = false;
    }
    if (task !== thumbTask) return;
    const peak = Math.max(...changes);
    peakIndex = changes.indexOf(peak);
    bars.forEach((bar, i) => bar.style.setProperty('--level', (peak ? changes[i] * 100 / peak : 0) + '%'));
    $('sheet').disabled = false;
    $('peak').disabled = !peak;
    $('peak').textContent = peak ? 'Biggest change →' : 'No sampled change';
  } catch {
    if (task === thumbTask) {
      $('peak').textContent = 'No comparison';
      notify('Could not generate all thumbnails. Scrubbing is still available.');
    }
  } finally {
    if (reader) reader.removeAttribute('src');
  }
}

async function openFile(file, preset = null) {
  const ticket = ++generation;
  stop();
  const nextURL = file ? URL.createObjectURL(file) : '';
  let next;
  try {
    next = nextURL ? await decode(nextURL) : null;
  } catch {
    URL.revokeObjectURL(nextURL);
    if (ticket === generation) notify('Cannot read this file. Try a browser-compatible MP4 or WebM.');
    return;
  }
  if (ticket !== generation) {
    if (nextURL) URL.revokeObjectURL(nextURL);
    return;
  }
  stop();
  if (url) URL.revokeObjectURL(url);
  if (clip) clip.onseeked = null;
  clip = next;
  sourceFile = file;
  url = nextURL;
  if (clip) clip.onseeked = preview;
  duration = clip ? Math.min(3, clip.duration) : 3;
  at = 0;
  $('clip').textContent = file?.name || 'Animated demo';
  document.querySelector('h2').textContent = duration < 3 ? 'Full clip' : 'First 3 seconds';
  $('demo').hidden = !clip;
  $('seek').max = duration;
  $('end').textContent = duration.toFixed(2);
  if (preset) restoreSettings(preset);
  else preview();
  drawStrip();
  return true;
}

async function captureCover() {
  stop();
  const ticket = generation;
  try {
    if (clip?.seeking) await waitFor(clip, 'seeked');
    if (ticket !== generation || clip?.seeking) return null;
    preview();
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    paint(canvas, clip, at, true);
    // Keep pixels for exact export, plus a local file reference and primitive
    // values for reopening the edit, even after another video has been loaded.
    return {
      canvas, file: sourceFile, seconds: at, ink,
      title: $('title').value, type: $('type').value,
      position: $('position').value, fit: $('fit').value,
      guide: document.querySelector('[name=safe]:checked').value
    };
  } catch {
    notify('Wait for the frame to load and try again.');
    return null;
  }
}

function restoreSettings(preset) {
  for (const id of ['title', 'type', 'position', 'fit']) $(id).value = preset[id];
  ink = preset.ink;
  for (const swatch of colors) swatch.setAttribute('aria-pressed', swatch.dataset.ink === ink);
  document.querySelector('[name=safe][value="' + preset.guide + '"]').checked = true;
  updateGuide();
  seek(preset.seconds);
}

function downloadPNG(canvas, filename) {
  canvas.toBlob(blob => {
    if (!blob) {
      if ($('compare').open) {
        $('compare-status').textContent = 'Export failed. Try again.';
        $('compare-status').hidden = false;
      } else notify('Export failed.');
      return;
    }
    const link = document.createElement('a');
    link.download = filename;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
}

$('save').onclick = async () => {
  const cover = await captureCover();
  if (cover) downloadPNG(cover.canvas, 'hookframe-' + cover.seconds.toFixed(2) + 's.png');
};
$('seek').oninput = () => { stop(); seek(+$('seek').value); };
$('title').oninput = $('position').onchange = $('type').onchange = preview;
$('fit').onchange = () => { preview(); drawStrip(); };
for (const button of colors) {
  button.style.background = button.dataset.ink;
  button.onclick = () => {
    ink = button.dataset.ink;
    for (const b of colors) b.setAttribute('aria-pressed', b === button);
    preview();
  };
}

function updateFeedback() {
  const message = $('feedback');
  const sides = activeGuide && titleBounds ? Frame.overflow(titleBounds, activeGuide) : [];
  const text = !titleBounds ? 'No overlay text' : !activeGuide ? 'Guides off' :
    sides.length ? 'Title crosses ' + sides.join(' + ') + ' edge' : 'Title inside guide';
  $('pick').disabled = !titleBounds;
  if (message.textContent === text) return;
  message.textContent = text;
  message.classList.toggle('warning', !!sides.length);
  $('guide').classList.toggle('warning', !!sides.length);
}
function updateGuide() {
  activeGuide = guides[document.querySelector('[name=safe]:checked').value];
  $('guide').hidden = !activeGuide;
  $('guide').style.inset = activeGuide ? activeGuide.map(n => n + '%').join(' ') : '';
  updateFeedback();
}
$('guides').onchange = updateGuide;
$('demo').onclick = () => openFile(null);
$('open').onclick = () => $('file').click();
$('file').onchange = e => {
  if (e.target.files[0]) openFile(e.target.files[0]);
  e.target.value = '';
};
document.ondragover = e => { e.preventDefault(); document.body.classList.add('drag'); };
document.ondragleave = () => document.body.classList.remove('drag');
document.ondrop = e => {
  e.preventDefault();
  document.body.classList.remove('drag');
  if (!$('compare').open && e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]);
};
updateGuide();
openFile(null);

$('peak').onclick = () => {
  if (peakIndex > 0) bars[peakIndex].click();
};
$('sheet').onclick = () => {
  const sheet = document.createElement('canvas');
  sheet.width = 1960;
  sheet.height = 1620;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#f7f6f1';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#191a18';
  ctx.font = 'bold 53px Arial, sans-serif';
  ctx.fillText('Hookframe', 49, 77);
  ctx.font = '27px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('Opening ' + duration.toFixed(2) + 's   /   Absolute luma change 0–255', 1911, 73);
  ctx.textAlign = 'left';
  thumbs.forEach((tile, i) => {
    const x = 48 + i % 5 * 376, y = 116 + Math.floor(i / 5) * 736;
    ctx.drawImage(tile, x, y);
    ctx.fillStyle = '#191a18';
    ctx.fillText(samples[i].toFixed(2) + 's', x, y + 42);
    if (!i) return;
    ctx.fillStyle = i === peakIndex ? '#c13524' : '#54554d';
    ctx.textAlign = 'right';
    ctx.fillText('Δ ' + changes[i].toFixed(2), x + 360, y + 42);
    ctx.textAlign = 'left';
  });
  downloadPNG(sheet, 'hookframe-contact-sheet.png');
};

// The selection is frozen on the chosen frame to avoid flashing during playback.
$('pick').onclick = async () => {
  stop();
  const ticket = generation;
  try {
    if (clip?.seeking) await waitFor(clip, 'seeked');
    if (ticket !== generation) return;
    const sample = document.createElement('canvas');
    sample.width = 270;
    sample.height = 480;
    paint(sample, clip, at);
    const ctx = sample.getContext('2d');
    const pixels = ctx.getImageData(0, 0, 270, 480).data;
    ctx.clearRect(0, 0, 270, 480);
    ctx.scale(0.25, 0.25);
    drawTitle(ctx, true);
    const mask = ctx.getImageData(0, 0, 270, 480).data;
    const choice = Frame.chooseInk(pixels, mask);
    if (!choice) return notify('Add a title to pick its ink.');
    const swatch = [...colors].find(button => button.dataset.ink === choice);
    swatch.click();
    notify(swatch.getAttribute('aria-label') + ' selected from the pixels behind your letters.');
  } catch {
    notify('Wait for the frame to load and try again.');
  }
};

// A and B keep their identities when the user switches the editable version.
// The inactive version owns one full-size canvas. The other exists only
// during comparison. No media or project state is saved outside this tab.
const comparison = $('compare');
const pinButton = $('pin');
let pinned = null, pair = null;

function drawThumbnail(target, cover) {
  const ctx = target.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cover.canvas, 0, 0, target.width, target.height);
  target.setAttribute('aria-label', cover.title.trim() || 'No cover text');
}

function setPin(version) {
  pinned = version;
  const thumbnail = pinButton.querySelector('canvas');
  pinButton.classList.toggle('pinned', !!pinned);
  pinButton.querySelector('svg').toggleAttribute('hidden', !!pinned);
  pinButton.querySelector('span').textContent = pinned ? 'Compare A/B' : 'Pin cover A';
  thumbnail.hidden = !pinned;
  if (pinned) {
    drawThumbnail(thumbnail, pinned);
    pinButton.setAttribute('aria-haspopup', 'dialog');
    pinButton.title = 'Compare pinned ' + pinned.id + ' with the current cover';
  } else {
    thumbnail.getContext('2d').clearRect(0, 0, thumbnail.width, thumbnail.height);
    thumbnail.removeAttribute('aria-label');
    pinButton.removeAttribute('aria-haspopup');
    pinButton.title = 'Save this cover in memory, then edit a second version';
  }
}

function selectedCover() {
  return pair[comparison.querySelector('[name=candidate]:checked').value];
}
function updateChoice() {
  const { id } = selectedCover();
  $('edit-choice').textContent = 'Edit ' + id;
  $('edit-choice').title = id === pinned.id ?
    'Open ' + id + ' in the editor and pin the other version' : 'Return to this edit';
  $('export-choice').querySelector('span').textContent = 'Export ' + id;
}

function measureThumbnail() {
  if (!comparison.open) return;
  const { clientWidth: width, clientHeight: height } = $('cover-A');
  $('dimensions').textContent = width + ' × ' + height + ' px';
}
new ResizeObserver(measureThumbnail).observe($('cover-A'));
$('scale').onchange = () => {
  $('candidates').classList.toggle('compact', comparison.querySelector('[name=grid]:checked').value === '3');
  measureThumbnail();
};
$('candidates').onchange = updateChoice;

pinButton.onclick = async () => {
  pinButton.disabled = true;
  const current = await captureCover();
  pinButton.disabled = false;
  if (!current) return;
  if (!pinned) {
    current.id = 'A';
    setPin(current);
    notify('A pinned. Edit the frame or text for B, then compare.');
    return;
  }
  current.id = pinned.id === 'A' ? 'B' : 'A';
  pair = { [pinned.id]: pinned, [current.id]: current };
  for (const cover of Object.values(pair)) {
    drawThumbnail($('cover-' + cover.id), cover);
    $('role-' + cover.id).textContent = cover === pinned ? 'Pinned' : 'Current';
    $('time-' + cover.id).textContent = cover.seconds.toFixed(2) + 's';
  }
  const radio = comparison.querySelector('[name=candidate][value=' + current.id + ']');
  radio.checked = true;
  $('discard').textContent = 'Unpin ' + pinned.id;
  $('compare-status').hidden = true;
  updateChoice();
  comparison.showModal();
  measureThumbnail();
  radio.focus({ preventScroll: true });
};

$('close-compare').onclick = () => comparison.close();
comparison.onclose = () => {
  if (comparison.open) return;
  pair = null;
  for (const id of ['A', 'B']) {
    const canvas = $('cover-' + id);
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    canvas.removeAttribute('aria-label');
  }
  pinButton.focus({ preventScroll: true });
};
$('discard').onclick = () => {
  setPin(null);
  comparison.close();
  notify('Pin removed. Your current edit is unchanged.');
};
$('export-choice').onclick = () => {
  const cover = selectedCover();
  downloadPNG(cover.canvas, 'hookframe-' + cover.id + '-' + cover.seconds.toFixed(2) + 's.png');
};
$('edit-choice').onclick = async () => {
  const cover = selectedCover();
  if (cover !== pinned) {
    comparison.close();
    return;
  }
  const other = pair[cover.id === 'A' ? 'B' : 'A'];
  comparison.close();
  pinButton.disabled = true;
  try {
    if (sourceFile === cover.file) {
      const previousFit = $('fit').value;
      restoreSettings(cover);
      if (previousFit !== cover.fit) drawStrip();
    } else if (!await openFile(cover.file, cover)) {
      // A file can become unavailable between edits. Preserve both versions.
      return;
    }
    setPin(other);
    notify('Editing ' + cover.id + '. ' + other.id + ' is pinned.');
  } finally {
    pinButton.disabled = false;
  }
};
