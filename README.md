# Hookframe

Compare two covers at phone size, review the first three seconds of a short video and export a 1080 × 1920 PNG or a timestamped contact sheet. All video processing takes place in the browser.

[**Try Hookframe online**](https://downyireal.github.io/DownyiReal/tools/hookframe.html) · [Download ZIP](https://github.com/DownyiReal/hookframe/archive/refs/heads/main.zip) · [MIT license](LICENSE) · Works offline

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="demo.webp">
  <img src="preview.jpg" alt="Hookframe with a sunset, title overlay and ten thumbnails" width="100%">
</picture>

## Try it

Open `index.html` in a recent browser. The demo is a three-second animated landscape drawn entirely with Canvas. There is no build step or runtime dependency.

1. Drop a video into the window or choose **Open video**. Use a file your browser can decode, such as a compatible WebM or MP4.
2. Play the muted opening or drag the playhead. The ten thumbnails sample the first three seconds, or the full duration for a shorter clip. Focus the strip and use the arrow keys to fine-tune the time. Select a bar below it to seek to that sample. **Biggest change** jumps to the sample with the largest brightness change from its predecessor.
3. Pick a safe-area guide. **Shorts** and **Reels** are approximate layout checks for common mobile controls, which vary by device and app version. **Square** marks the centered 1:1 crop. A live check measures the drawn title against the guide and flags crossed edges. It excludes shadows and any text already present in the video. The guides are excluded from the PNG.
4. Type a title, including line breaks if needed, or clear the field for a clean still. Choose the typeface, ink and position. **Pick ink** pauses on the current frame and selects ivory or black by sampling the pixels underneath the letters. **Crop** fills the frame and **Contain** adds dark bars to preserve the entire image.
5. Choose **Export cover**. Hookframe pauses playback and saves the selected frame with the title. For a side-by-side review, **Export contact sheet** saves the ten source frames in a 1960 × 1620 PNG with timestamps and measured changes. The sheet reflects the chosen crop and omits the editable title. Your source file stays unchanged.

## Compare two covers

1. Set the first title and frame. Choose **Pin cover A** to freeze a full-resolution copy.
2. Create B in the editor. Try another frame, title, typeface, ink, position or crop. You can even open another local video without losing A.
3. Choose **Compare A/B**. Use **2 columns** or **3 columns** to check legibility in two common phone grid sizes. Hookframe shows the actual preview dimensions in CSS pixels. Both previews omit the safe-area guides.
4. Select a thumbnail using touch, a click or the arrow keys. **Export A** or **Export B** saves that exact cover at full resolution. **Edit A** or **Edit B** reopens the chosen version and keeps the other one pinned.

Press Escape to return to the editor. **Unpin** discards the pinned version and leaves the current edit untouched. Both versions exist only in this tab. Export any you want to keep before reloading or closing it.

## Reading the strip

Each bar measures the mean absolute change in luma between adjacent 360 × 640 samples. The first sample has no predecessor. Bar heights scale to the largest change within the current opening. Hover or focus a bar for its timestamp and absolute value on a 0–255 scale.

Cuts, flashes and pans can all produce tall bars. Brief events between samples can be missed. The **Pick ink** tool uses a separate alpha mask of your title and chooses the larger average luma difference from the pixels underneath it. Re-run it after moving the title or choosing a different frame.

## Implementation

- [frame.js](frame.js) contains the fit, wrapping, guide, sampling and pixel comparison functions. Use them through `Frame` in a classic script or via CommonJS.
- [app.js](app.js) uses one video element for playback and an independent one for seeking through thumbnails. Both read a local object URL. The preview and PNG use the same drawing routine.
- [landscape.js](landscape.js) renders the demo from six layers of procedural ridges, trees, a moving sun and a flock of birds.

The time shown is a playback position. The decoded frame depends on browser seeking and the source frame rate. The preview is silent. Both export modes create still PNG images.

Run `node --test` on Node.js 20+ for geometry, text layout and pixel comparison tests. An optional offline browser test checks thumbnail sizing, switching between edits and the selected PNG output. It runs when Playwright and Chromium are available. Set `CHROMIUM_PATH` to use an existing local browser executable.
