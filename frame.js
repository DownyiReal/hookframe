/* Standalone geometry and title layout helpers, shared by preview and export. */
(function (root) {
  'use strict';
  function fit(sourceWidth, sourceHeight, width, height, contain = false) {
    const scale = (contain ? Math.min : Math.max)(width / sourceWidth, height / sourceHeight);
    const w = sourceWidth * scale, h = sourceHeight * scale;
    return [(width - w) / 2, (height - h) / 2, w, h];
  }

  function wrap(text, maxWidth, measure) {
    const lines = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const word of paragraph.trim().split(/\s+/)) {
        const candidate = line ? line + ' ' + word : word;
        if (measure(candidate) <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        line = '';
        for (const char of word) {
          if (line && measure(line + char) > maxWidth) {
            lines.push(line);
            line = '';
          }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  // Keep ordinary words together at thumbnail size. Very long strings may
  // wrap rather than forcing every other word down to an unreadable size.
  function titleLayout(text, measure) {
    const words = text.trim().split(/\s+/);
    const widest = Math.max(1, ...words.map(word => measure(word, 265)));
    let size = Math.min(265, Math.max(100, Math.floor(759 * 265 / widest)));
    while (true) {
      const lines = wrap(text, 760, value => measure(value, size));
      if (lines.length * size <= 640 || size <= 8) return { lines, size };
      size -= 3;
    }
  }

  function sampleTimes(seconds, count) {
    return Array.from({ length: count }, (_, i) => (i + 0.5) * seconds / count);
  }

  // Mean absolute difference in weighted, gamma-encoded RGB luma.
  function difference(a, b) {
    if (!a.length || a.length !== b.length || a.length % 4) {
      throw new RangeError('Expected matching RGBA frames.');
    }
    let sum = 0;
    for (let i = 0; i < a.length; i += 4) {
      sum += Math.abs(0.2126 * (a[i] - b[i]) + 0.7152 * (a[i + 1] - b[i + 1])
        + 0.0722 * (a[i + 2] - b[i + 2]));
    }
    return sum / (a.length / 4);
  }

  function overflow(bounds, insets, width = 1080, height = 1920) {
    const [top, right, bottom, left] = insets;
    return [
      bounds.top < top * height / 100 && 'top',
      bounds.right > width * (1 - right / 100) && 'right',
      bounds.bottom > height * (1 - bottom / 100) && 'bottom',
      bounds.left < left * width / 100 && 'left'
    ].filter(Boolean);
  }

  // Compare black and ivory only where the actual glyphs cover the frame.
  // Alpha weights partially covered pixels at the edges of letters.
  function chooseInk(pixels, mask) {
    if (pixels.length !== mask.length || pixels.length % 4) {
      throw new RangeError('Expected matching RGBA image and text mask.');
    }
    const ivory = 0.2126 * 255 + 0.7152 * 247 + 0.0722 * 223;
    let advantage = 0, covered = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = mask[i + 3];
      if (!alpha) continue;
      const y = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      advantage += alpha * (Math.abs(y - ivory) - Math.abs(y - 17));
      covered += alpha;
    }
    if (!covered) return null;
    return advantage >= 0 ? '#fff7df' : '#111111';
  }

  const api = { fit, wrap, titleLayout, sampleTimes, difference, overflow, chooseInk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Frame = api;
})(globalThis);
