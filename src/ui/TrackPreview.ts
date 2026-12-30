import { TrackDef } from '../data/tracks';
import { TrackSpline } from '../game/TrackSpline';

export function renderTrackPreviewCanvas(track: TrackDef, width = 260, height = 140): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const spline = new TrackSpline(track);
  const { minX, maxX, minZ, maxZ } = spline.bounds;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const pad = 18;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanZ);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const toX = (x: number) => width * 0.5 + (x - cx) * scale;
  const toY = (z: number) => height * 0.5 - (z - cz) * scale;

  ctx.clearRect(0, 0, width, height);

  // Outer glow stroke
  ctx.beginPath();
  for (let i = 0; i < spline.samples.length; i += 3) {
    const p = spline.samples[i].pos;
    if (i === 0) ctx.moveTo(toX(p.x), toY(p.z));
    else ctx.lineTo(toX(p.x), toY(p.z));
  }
  ctx.closePath();
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = track.accentColor + '44';
  ctx.stroke();

  // Road line
  ctx.lineWidth = 8;
  ctx.strokeStyle = track.theme === 'rainbow' ? '#f472b6' : '#e2e8f0';
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = track.accentColor;
  ctx.stroke();

  // Start finish dot
  const st = spline.samples[0].pos;
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(toX(st.x), toY(st.z), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  return canvas;
}
