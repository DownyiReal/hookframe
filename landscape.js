/* Three-second original demo. Build layered paper silhouettes once, then
   pan each at a different speed to animate the landscape and bird flock. */
const Landscape = (() => {
  const { sin, cos, PI } = Math;
  const layers = [];
  let seed = 41;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  function noise(x) {
    return 0.48 * sin(x / 113) + 0.21 * sin(x / 52.3 + 0.48)
      + 0.11 * sin(x / 25) + 0.05 * cos(x / 9.2) + 0.028 * sin(x / 3.9);
  }
  function pine(c, x, y, h) {
    c.beginPath();
    c.moveTo(x, y - h);
    for (let side of [-1, 1]) {
      c.moveTo(x, y - h);
      for (let i = 1; i < 10; i++) {
        const spread = h * i / 47 * side;
        c.lineTo(x + spread * (0.7 + random() * 0.5), y - h + h * i / 10);
        c.lineTo(x + spread * 0.45, y - h + h * (i - 0.9) / 10);
      }
      c.lineTo(x, y + 4);
      c.closePath();
    }
    c.fill();
  }
  for (let i = 0; i < 6; i++) {
    const sheet = document.createElement('canvas');
    sheet.width = 1440;
    sheet.height = 1920;
    const c = sheet.getContext('2d');
    c.fillStyle = ['#fa7849', '#ec4730', '#ae2a2a', '#631f2e', '#301b2b', '#151721'][i];
    const ridge = x => 1070 + i * 122 + (i % 2 ? 1 : -1) * (x - 700) * (0.08 + i * 0.085)
      + 160 * noise((x + i * 750) * (1 + i * 0.05)) + (random() - 0.5) * (7 + i);
    c.beginPath();
    c.moveTo(0, 1920);
    for (let x = 0; x <= 1440; x += 2) c.lineTo(x, ridge(x));
    c.lineTo(1440, 1920);
    c.fill();
    if (i > 1) {
      for (let x = 0; x < 1440; x += 3 + random() * i * 2) {
        const height = 8 + random() * (i - 1) ** 2 * 7 * (1 + 0.48 * sin(x / 63));
        pine(c, x, ridge(x) + 6, height);
      }
    }
    layers.push(sheet);
  }
  const grain = document.createElement('canvas');
  grain.width = grain.height = 256;
  const g = grain.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = random() > 0.5 ? 255 : 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = random() * 26;
  }
  g.putImageData(img, 0, 0);
  return function paint(c, seconds) {
    // Ease the camera through a slow opening and a faster middle sweep.
    const progress = seconds / 3;
    const t = progress * progress * (3 - 2 * progress);
    const sky = c.createLinearGradient(0, 0, 0, 1300);
    sky.addColorStop(0, '#912238');
    sky.addColorStop(0.39, '#ff4831');
    sky.addColorStop(0.85, '#ffc775');
    c.fillStyle = sky;
    c.fillRect(0, 0, 1080, 1920);
    c.fillStyle = '#fff2b0';
    c.beginPath();
    c.arc(657, 1010 + 100 * t, 301, 0, 2 * PI);
    c.fill();
    layers.forEach((layer, i) => c.drawImage(layer, -100 - t * (13 + i * i * 9), 0));
    c.strokeStyle = '#471921';
    c.lineWidth = 6;
    c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const x = 140 + 63 * i + t * 490;
      const y = 870 - 25 * i + 55 * sin(i * 2.2) - 130 * t;
      const length = 11 + i * 2.4;
      const up = length * sin(i + 24 * t) * 0.7;
      c.beginPath();
      c.moveTo(x - length, y - up);
      c.quadraticCurveTo(x - length * 0.48, y - 10, x, y);
      c.quadraticCurveTo(x + length * 0.48, y - 12, x + length, y - up - 4);
      c.stroke();
    }
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, 1080, 1920);
  };
})();
