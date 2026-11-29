/**
 * Helicorder View: 24-Hour Seismograph Drum Recorder
 * Supports Dual Operating Modes:
 * 1. 📸 Direct Station Drum Plot (Default):
 *    - Official ultra-high-resolution (1570x1732) 24h continuous seismograph drum image
 *      rendered directly by the Raspberry Shake on-board digitizer with 100% of recorded earthquakes.
 *    - Allows selecting time blocks (Current active 12h, Morning 12h, Yesterday).
 *    - Auto-refreshes every 60 seconds.
 * 2. 🎛️ Live Dynamic Canvas:
 *    - Real-time continuous multi-sample seismic waveform drum with Scale Exaggeration multiplier,
 *      channel selector, and live wriggling stylus needle on true recorded data (zero dummy data).
 */

import { state } from '../state.js';
import { elements } from '../dom.js';

let lastHeliImgRefresh = 0;
let lastSelectedChannel = 'EHZ';
let lastSelectedBlock = '0';
let isListenersAttached = false;

export function initHelicorderListeners() {
  if (isListenersAttached) return;
  const modeSelect = document.getElementById('heliModeSelect');
  const blockSelect = document.getElementById('heliBlockSelect');
  const channelSelect = document.getElementById('heliChannelSelect');
  const liveImg = document.getElementById('heliLiveImage');

  if (modeSelect) {
    modeSelect.addEventListener('change', () => {
      renderHelicorder();
    });
  }

  if (blockSelect) {
    blockSelect.addEventListener('change', () => {
      if (liveImg && channelSelect) {
        liveImg.src = `/api/helicorder/latest?channel=${channelSelect.value}&block=${blockSelect.value}&t=${Date.now()}`;
      }
      renderHelicorder();
    });
  }

  if (channelSelect) {
    channelSelect.addEventListener('change', () => {
      const block = blockSelect ? blockSelect.value : '0';
      if (liveImg) {
        liveImg.src = `/api/helicorder/latest?channel=${channelSelect.value}&block=${block}&t=${Date.now()}`;
      }
      renderHelicorder();
    });
  }

  isListenersAttached = true;
}

export function renderHelicorder() {
  initHelicorderListeners();

  const modeSelect = document.getElementById('heliModeSelect');
  const mode = modeSelect ? modeSelect.value : 'drum';

  const blockSelect = document.getElementById('heliBlockSelect');
  const activeBlock = blockSelect ? blockSelect.value : '0';

  const channelSelect = document.getElementById('heliChannelSelect');
  const activeChannel = channelSelect ? channelSelect.value : 'EHZ';

  const blockGroup = document.getElementById('heliBlockGroup');
  const imgContainer = document.getElementById('heliImageContainer');
  const canvas = elements.canvases.helicorder || document.getElementById('helicorderCanvas');
  const liveImg = document.getElementById('heliLiveImage');

  // =========================================================================
  // Mode 1: 📸 Direct Station Drum Plot (100% Real Hardware Drum Image)
  // =========================================================================
  if (mode === 'drum') {
    if (blockGroup) blockGroup.style.display = 'flex';
    if (imgContainer) imgContainer.style.display = 'flex';
    if (canvas) canvas.style.display = 'none';

    const nowMs = Date.now();
    if (liveImg) {
      if (!liveImg.src || liveImg.src.indexOf('/api/helicorder/latest') === -1 || nowMs - lastHeliImgRefresh > 60000 || lastSelectedChannel !== activeChannel || lastSelectedBlock !== activeBlock) {
        liveImg.src = `/api/helicorder/latest?channel=${activeChannel}&block=${activeBlock}&t=${nowMs}`;
        lastHeliImgRefresh = nowMs;
        lastSelectedChannel = activeChannel;
        lastSelectedBlock = activeBlock;
      }
    }
    return;
  }

  // =========================================================================
  // Mode 2: 🎛️ Live Dynamic Canvas (Pure Real Data — Zero Dummy Sine Waves)
  // =========================================================================
  if (blockGroup) blockGroup.style.display = 'none';
  if (imgContainer) imgContainer.style.display = 'none';
  if (!canvas) return;
  canvas.style.display = 'block';

  const rect = canvas.getBoundingClientRect();
  const w = Math.floor(rect.width);
  const h = Math.floor(rect.height);
  if (w <= 0 || h <= 0) return;

  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.resetTransform();
  ctx.scale(dpr, dpr);

  // Background (Obsidian Chassis)
  ctx.fillStyle = '#10171A';
  ctx.fillRect(0, 0, w, h);

  const scaleSelect = document.getElementById('heliScaleSelect');
  const scaleMult = scaleSelect ? (parseFloat(scaleSelect.value) || 5.0) : 5.0;

  const paletteSelect = document.getElementById('heliPaletteSelect');
  const palette = paletteSelect ? paletteSelect.value : 'emerald';

  let traceBaseColor = '#84BEC4'; // Tertiary Teal
  let traceHighlightColor = '#DCEBDD';

  if (palette === 'emerald') {
    traceBaseColor = '#72B273';
    traceHighlightColor = '#97C798';
  } else if (palette === 'amber') {
    traceBaseColor = '#D4501E';
    traceHighlightColor = '#FA742A';
  }

  const numRows = 24;
  const rowH = (h - 22) / numRows;
  const leftGutter = 52;
  const rightGutter = 52;
  const traceW = Math.max(w - leftGutter - rightGutter, 50);

  const now = Date.now() / 1000;
  const nowDate = new Date(now * 1000);
  const currentUtcHour = nowDate.getUTCHours();
  const currentUtcMin = nowDate.getUTCMinutes();
  const currentUtcSec = nowDate.getUTCSeconds();
  const localOffsetHours = -nowDate.getTimezoneOffset() / 60;
  const tzShortMatch = nowDate.toTimeString().match(/\(([^)]+)\)/);
  const localTzLabel = tzShortMatch
    ? tzShortMatch[1].split(' ').map((word) => word[0]).join('').slice(0, 5)
    : 'Local';

  // 1. Draw Minute Grid Columns & Bottom Minute Axis
  ctx.font = '8.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';

  for (let m = 0; m <= 60; m += 5) {
    const x = leftGutter + (m / 60) * traceW;
    const isMajor = (m % 10 === 0);

    ctx.strokeStyle = isMajor ? 'rgba(180, 190, 196, 0.14)' : 'rgba(180, 190, 196, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, numRows * rowH);
    ctx.stroke();

    if (m % 5 === 0) {
      ctx.fillStyle = isMajor ? '#B4BEC4' : '#8E99A0';
      ctx.fillText(`${m}`, x, h - 6);
    }
  }

  ctx.fillStyle = '#8E99A0';
  ctx.fillText('Minutes', leftGutter + traceW / 2, h - 6);

  // 2. Draw 24 Hourly Rows & Dual Time Axes
  const ehzBuf = state.buffers[activeChannel] || state.buffers.EHZ || [];
  const baselineNoise = (state.fourMinStats && state.fourMinStats[activeChannel] && state.fourMinStats[activeChannel].baselineAmp)
    ? state.fourMinStats[activeChannel].baselineAmp
    : 25.0;

  const dayStartUtc = Math.floor(now / 86400) * 86400;

  for (let r = 0; r < numRows; r++) {
    const rowY = r * rowH;
    const centerY = rowY + rowH / 2;
    const isCurrentHour = (r === currentUtcHour);
    const isPastHour = (r < currentUtcHour);

    const utcLabel = `${String(r).padStart(2, '0')}:00`;
    const localHour = (r + 24 + localOffsetHours) % 24;
    const localLabel = `${String(localHour).padStart(2, '0')}:00`;

    if (r % 2 === 1) {
      ctx.fillStyle = 'rgba(242, 246, 248, 0.02)';
      ctx.fillRect(leftGutter, rowY, traceW, rowH);
    }

    ctx.font = isCurrentHour ? '700 9.5px "JetBrains Mono", monospace' : '9px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = isCurrentHour ? '#97C798' : isPastHour ? '#B4BEC4' : '#525D64';
    ctx.fillText(utcLabel, leftGutter - 6, centerY + 3);

    ctx.textAlign = 'left';
    ctx.fillStyle = isCurrentHour ? '#97C798' : isPastHour ? '#B4BEC4' : '#525D64';
    ctx.fillText(localLabel, leftGutter + traceW + 6, centerY + 3);

    // Row baseline axis
    ctx.strokeStyle = isCurrentHour ? 'rgba(114, 178, 115, 0.38)' : 'rgba(180, 190, 196, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftGutter, centerY);
    ctx.lineTo(leftGutter + traceW, centerY);
    ctx.stroke();

    // 3. Draw Minute Peaks (Only for minutes with real recorded data in state.helicorderMinutePeaks)
    if (isPastHour || isCurrentHour) {
      const maxMinute = isCurrentHour ? currentUtcMin : 59;
      const rowStartTs = dayStartUtc + r * 3600;

      for (let m = 0; m <= maxMinute; m++) {
        const minTs = rowStartTs + m * 60;
        const entry = state.helicorderMinutePeaks ? state.helicorderMinutePeaks[minTs] : null;
        if (!entry || entry.count === 0) continue;

        const x = leftGutter + (m / 60) * traceW;
        const nextX = leftGutter + ((m + 1) / 60) * traceW;
        const segW = Math.max(nextX - x, 2);

        const mean = entry.sum / entry.count;
        const peakMax = Math.abs(entry.max - mean);
        const peakMin = Math.abs(entry.min - mean);

        const scale = (rowH * 0.15) / Math.max(baselineNoise, 10.0) * scaleMult;
        const yTop = centerY - Math.min(peakMax * scale, rowH * 1.5);
        const yBot = centerY + Math.min(peakMin * scale, rowH * 1.5);

        ctx.strokeStyle = isCurrentHour ? traceHighlightColor : traceBaseColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + segW * 0.5, yTop);
        ctx.lineTo(x + segW * 0.5, yBot);
        ctx.stroke();
      }

      // 4. Live Recording Stylus Needle (Current Hour Only)
      if (isCurrentHour) {
        const activeRatio = (currentUtcMin * 60 + currentUtcSec) / 3600;
        const activeX = leftGutter + activeRatio * traceW;

        if (ehzBuf.length >= 10) {
          const nTail = Math.min(ehzBuf.length, 80);
          const tailSlice = ehzBuf.slice(-nTail);
          let sumT = 0;
          for (let i = 0; i < nTail; i++) sumT += tailSlice[i];
          const meanT = sumT / nTail;

          const tailW = Math.min((nTail / 3600) * traceW, 35);
          ctx.strokeStyle = '#72B273';
          ctx.lineWidth = 1.4;
          ctx.beginPath();

          for (let i = 0; i < nTail; i++) {
            const wx = activeX - tailW + (i / (nTail - 1)) * tailW;
            const wVal = (tailSlice[i] - meanT);
            const wy = centerY - Math.max(-rowH * 0.8, Math.min(rowH * 0.8, (wVal / Math.max(baselineNoise * 2, 20)) * (rowH * 0.15) * scaleMult));
            if (i === 0) ctx.moveTo(wx, wy);
            else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        }

        ctx.fillStyle = '#FA742A';
        ctx.shadowColor = '#FA742A';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(activeX, centerY, 3.8, 0, 2 * Math.PI);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = 'rgba(250, 116, 42, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(activeX, centerY, 6.5, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }

  ctx.strokeStyle = 'rgba(180, 190, 196, 0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(leftGutter, 0, traceW, numRows * rowH);

  ctx.font = '8.5px "JetBrains Mono", monospace';
  ctx.fillStyle = '#8E99A0';
  ctx.textAlign = 'left';
  ctx.fillText('UTC', 12, 10);
  ctx.textAlign = 'right';
  ctx.fillText(`${localTzLabel} (Local)`, w - 12, 10);
}
