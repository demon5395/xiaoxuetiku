/**
 * poster.js
 * Generates a crisp 1080×1920 (9:16) share poster PNG using our illustrated poster-bg.jpg
 * plus glossy App Store-style result card, badge, score, stats, title, and share caption.
 */
(function (global) {
  'use strict';

  const POSTER_BG_SRC = './assets/poster-bg.webp';
  let bgImage = null;
  let bgReady = false;

  function loadPosterBg() {
    if (bgImage) return Promise.resolve(bgReady);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        bgImage = img;
        bgReady = true;
        resolve(true);
      };
      img.onerror = () => {
        bgReady = false;
        resolve(false);
      };
      img.src = POSTER_BG_SRC;
    });
  }

  // Preload softly in background
  loadPosterBg();

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function wrapChineseText(ctx, text, maxWidth) {
    const NO_LINE_START = new Set(['，', '。', '！', '？', '、', '；', '：', '”', '’', '）', '】', '」', ',', '.', '!', '?']);
    const lines = [];
    let current = '';
    const chars = Array.from(String(text || ''));
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        if (NO_LINE_START.has(ch)) {
          // Pull last character of previous line to avoid orphaned punctuation
          const prevChars = Array.from(current);
          if (prevChars.length > 1) {
            const moved = prevChars.pop();
            lines.push(prevChars.join(''));
            current = moved + ch;
          } else {
            lines.push(current + ch);
            current = '';
          }
        } else {
          lines.push(current);
          current = ch;
        }
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  async function generatePosterDataUrl(stats) {
    await loadPosterBg();
    const W = 1080;
    const H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background artwork (cover fit) or rich sunlit gradient fallback
    if (bgReady && bgImage) {
      const imgRatio = bgImage.naturalWidth / bgImage.naturalHeight;
      const canvasRatio = W / H;
      let sw = bgImage.naturalWidth;
      let sh = bgImage.naturalHeight;
      let sx = 0;
      let sy = 0;
      if (imgRatio > canvasRatio) {
        sw = sh * canvasRatio;
        sx = (bgImage.naturalWidth - sw) / 2;
      } else {
        sh = sw / canvasRatio;
        sy = (bgImage.naturalHeight - sh) / 2;
      }
      ctx.drawImage(bgImage, sx, sy, sw, sh, 0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#2B8BE2');
      g.addColorStop(0.45, '#F6B88D');
      g.addColorStop(0.82, '#FCE6A4');
      g.addColorStop(1, '#3D9963');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Soft readability tint
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(15, 38, 74, 0.22)');
    veil.addColorStop(0.5, 'rgba(255, 255, 255, 0.06)');
    veil.addColorStop(1, 'rgba(15, 48, 36, 0.34)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);

    // Top brand header
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20, 44, 78, 0.65)';
    ctx.strokeText('《数学口算大逃亡》', W / 2, 165);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('《数学口算大逃亡》', W / 2, 165);

    // Victory / Defeat banner pill
    const pillText = stats.victory ? '🎉  成功逃出生天！' : '💥  差点就被追上啦！';
    const pillGrad = ctx.createLinearGradient(W / 2 - 260, 230, W / 2 + 260, 310);
    if (stats.victory) {
      pillGrad.addColorStop(0, '#10B981');
      pillGrad.addColorStop(1, '#059669');
    } else {
      pillGrad.addColorStop(0, '#F97316');
      pillGrad.addColorStop(1, '#DC2626');
    }
    ctx.fillStyle = pillGrad;
    roundRectPath(ctx, W / 2 - 255, 224, 510, 86, 43);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
    ctx.font = '900 38px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(pillText, W / 2, 268);

    // Main frosted glass score card
    const cardX = 88;
    const cardY = 380;
    const cardW = W - 176;
    const cardH = 980;
    ctx.shadowColor = 'rgba(18, 35, 58, 0.28)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = 'rgba(255, 252, 245, 0.94)';
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 56);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 8;
    ctx.strokeStyle = stats.victory ? '#FBBF24' : '#FB923C';
    ctx.stroke();

    // Inner subtle badge emblem circle
    const emY = cardY + 128;
    const emGrad = ctx.createRadialGradient(W / 2, emY - 12, 10, W / 2, emY, 82);
    emGrad.addColorStop(0, '#FEF08A');
    emGrad.addColorStop(1, stats.victory ? '#F59E0B' : '#FB7185');
    ctx.fillStyle = emGrad;
    ctx.beginPath();
    ctx.arc(W / 2, emY, 80, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.font = '86px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText(stats.title.badge || '🏆', W / 2, emY + 8);

    // Title pill
    ctx.font = '900 54px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#1E293B';
    ctx.fillText(stats.title.name, W / 2, cardY + 265);

    ctx.font = '600 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText(stats.title.desc || '', W / 2, cardY + 324);

    // Giant score display
    ctx.font = '700 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('本局逃亡积分', W / 2, cardY + 410);

    const scoreGrad = ctx.createLinearGradient(0, cardY + 430, 0, cardY + 560);
    scoreGrad.addColorStop(0, '#FF7A2F');
    scoreGrad.addColorStop(1, '#E11D48');
    ctx.font = '900 132px "Arial Rounded MT Bold", "PingFang SC", sans-serif';
    ctx.fillStyle = scoreGrad;
    ctx.fillText(String(Math.round(stats.score)), W / 2, cardY + 506);

    if (stats.isNewBest) {
      ctx.fillStyle = '#FEF08A';
      roundRectPath(ctx, W / 2 - 110, cardY + 575, 220, 48, 24);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#F59E0B';
      ctx.stroke();
      ctx.font = '900 26px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#B45309';
      ctx.fillText('★ 刷新最高纪录', W / 2, cardY + 599);
    }

    // 2×2 Stat tiles
    const statItems = [
      { label: '逃亡距离', value: `${Math.round(stats.distance)}m`, col: '#0284C7' },
      { label: '正确率', value: `${Math.round(stats.accuracy * 100)}%`, col: '#059669' },
      { label: '最高连击', value: `${stats.maxCombo} 连击`, col: '#D97706' },
      { label: '用时', value: `${stats.elapsed.toFixed(1)}s`, col: '#7C3AED' },
    ];
    const gridX = cardX + 54;
    const gridY = cardY + 664;
    const tileW = (cardW - 134) / 2;
    const tileH = 122;
    statItems.forEach((it, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = gridX + col * (tileW + 26);
      const ty = gridY + row * (tileH + 22);
      ctx.fillStyle = '#F1F5F9';
      roundRectPath(ctx, tx, ty, tileW, tileH, 26);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      ctx.font = '700 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#64748B';
      ctx.fillText(it.label, tx + tileW / 2, ty + 38);

      ctx.font = '900 42px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = it.col;
      ctx.fillText(it.value, tx + tileW / 2, ty + 84);
    });

    // Share copy quote box
    const quoteY = cardY + cardH + 62;
    ctx.fillStyle = 'rgba(15, 35, 58, 0.72)';
    roundRectPath(ctx, 88, quoteY, W - 176, 200, 36);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();

    ctx.font = '700 32px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    const lines = wrapChineseText(ctx, `“${stats.shareCopy}”`, W - 260).slice(0, 3);
    const lineH = 48;
    const startY = quoteY + 100 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, startY + idx * lineH);
    });

    // Bottom challenge badge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    roundRectPath(ctx, W / 2 - 260, 1700, 520, 96, 48);
    ctx.fill();
    ctx.font = '900 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#0F766E';
    ctx.fillText('打开即玩 · 敢来刷新我的距离吗', W / 2, 1749);

    ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`模式：${stats.modeLabel}  ·  ${stats.sourceLabel}`, W / 2, 1848);

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  global.PosterGenerator = { generatePosterDataUrl };
})(window);
