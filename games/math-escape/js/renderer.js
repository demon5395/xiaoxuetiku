/**
 * renderer.js
 * High-craft HiDPI Canvas world renderer for 《数学口算大逃亡》.
 * Blends illustrated parallax artwork with 60fps articulated cel-shaded runner & monster,
 * mossy temple stone bridge, glowing escape portal, turbo speed lines, and juicy particle VFX.
 */
(function (global) {
  'use strict';

  const WORLD_BG_SRC = './assets/bg-panorama.webp';

  function createWorldRenderer(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let width = 390;
    let height = 370;
    let dpr = 1;

    // Illustrated character & monster sprites (transparent WebP)
    const heroImg = new Image();
    let heroLoaded = false;
    heroImg.onload = () => { heroLoaded = true; };
    heroImg.src = './assets/hero-sprite.webp';

    const monsterImg = new Image();
    let monsterLoaded = false;
    monsterImg.onload = () => { monsterLoaded = true; };
    monsterImg.src = './assets/monster-sprite.webp';

    // Optional illustrated parallax background image
    const bgImg = new Image();
    let bgLoaded = false;
    let bgTileCanvas = null;
    bgImg.onload = () => {
      bgLoaded = true;
      // Pre-bake a mirror-safe seamless tile so left/right edges always blend invisibly
      try {
        const w = bgImg.naturalWidth;
        const h = bgImg.naturalHeight;
        if (w > 0 && h > 0) {
          const off = document.createElement('canvas');
          off.width = w * 2;
          off.height = h;
          const octx = off.getContext('2d');
          octx.drawImage(bgImg, 0, 0);
          octx.save();
          octx.translate(w * 2, 0);
          octx.scale(-1, 1);
          octx.drawImage(bgImg, 0, 0);
          octx.restore();
          bgTileCanvas = off;
        }
      } catch (_) {
        bgTileCanvas = null;
      }
    };
    bgImg.onerror = () => {
      bgLoaded = false;
    };
    bgImg.src = WORLD_BG_SRC;

    // Particle & FX pools (bounded arrays so spam-tapping 100x never leaks memory)
    const particles = [];
    const floaters = [];
    const clouds = [
      { x: 0.12, y: 0.17, s: 0.9, v: 6 },
      { x: 0.56, y: 0.11, s: 1.15, v: 4.5 },
      { x: 0.88, y: 0.23, s: 0.78, v: 7.5 },
    ];
    const floatingRunes = [
      { x: 0.18, y: 0.36, sym: '+', phase: 0.2, speed: 24, size: 17, col: '#FFE066' },
      { x: 0.52, y: 0.28, sym: '×', phase: 1.7, speed: 30, size: 16, col: '#7CF3FF' },
      { x: 0.82, y: 0.42, sym: '−', phase: 3.1, speed: 22, size: 16, col: '#FFC48A' },
    ];
    const scarfNodes = Array.from({ length: 6 }, (_, i) => ({ x: 0, y: 0, vx: i }));

    let scrollFar = 0;
    let scrollMid = 0;
    let scrollTrack = 0;
    let animTime = 0;
    let runPhase = 0;
    let monsterPhase = 0;
    let dustAccum = 0;

    let shakeTime = 0;
    let shakeMag = 0;
    let flashCorrect = 0;
    let flashWrong = 0;
    let runnerBoostAnim = 0;
    let runnerStumbleAnim = 0;
    let monsterLungeAnim = 0;
    let monsterBonkAnim = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2.25);
      width = Math.round(rect.width);
      height = Math.round(rect.height);
      const nextW = Math.round(width * dpr);
      const nextH = Math.round(height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function reset() {
      particles.length = 0;
      floaters.length = 0;
      scrollFar = 0;
      scrollMid = 0;
      scrollTrack = 0;
      runPhase = 0;
      monsterPhase = 0;
      dustAccum = 0;
      shakeTime = 0;
      shakeMag = 0;
      flashCorrect = 0;
      flashWrong = 0;
      runnerBoostAnim = 0;
      runnerStumbleAnim = 0;
      monsterLungeAnim = 0;
      monsterBonkAnim = 0;
      for (const n of scarfNodes) {
        n.x = 0;
        n.y = 0;
      }
    }

    function spawnParticle(p) {
      if (particles.length >= 110) particles.shift();
      particles.push(p);
    }

    function spawnFloater(text, x, y, color, stroke, scale, polarity) {
      // Keep playfield super clean: replace opposite-polarity callout and keep at most 2 active
      if (polarity) {
        for (let i = floaters.length - 1; i >= 0; i--) {
          if (floaters[i].polarity && floaters[i].polarity !== polarity) {
            floaters.splice(i, 1);
          }
        }
      }
      while (floaters.length >= 2) floaters.shift();
      // Bump existing floater up gently so text never collides
      for (const f of floaters) {
        f.y = Math.max(108, f.y - 28);
        f.life = Math.max(f.life, f.maxLife * 0.45);
      }
      const clampedX = Math.max(76, Math.min(width - 76, x));
      const clampedY = Math.max(122, Math.min(height - 52, y));
      floaters.push({
        text,
        x: clampedX,
        y: clampedY,
        vy: -36,
        life: 0,
        maxLife: 0.68,
        color: color || '#FFFFFF',
        stroke: stroke || '#1F2A37',
        scale: scale || 1,
        polarity: polarity || 'good',
      });
    }

    function getCharacterAnchors(gap) {
      const groundY = Math.round(height * 0.8);
      // Runner stays comfortably in the right-center third so player eyes flow smoothly
      const runnerX = width * 0.68;
      // Map gap (0..95) visually so monster stays fully visible inside left frame even at max gap
      const normGap = Math.max(0, Math.min(1, gap / 88));
      const minMonsterX = width * 0.17;
      const maxMonsterX = runnerX - 88;
      const monsterX = maxMonsterX - normGap * (maxMonsterX - minMonsterX);
      return { groundY, runnerX, monsterX };
    }

    function triggerCorrect(combo, gap, label) {
      runnerBoostAnim = 0.52;
      monsterBonkAnim = 0.25;
      flashCorrect = 0.36;
      shakeTime = 0.14;
      shakeMag = combo >= 5 ? 4.5 : 2.6;

      const { groundY, runnerX } = getCharacterAnchors(gap);
      const count = combo >= 5 ? 18 : 11;
      const colors = ['#FFE066', '#4ADE80', '#38BDF8', '#FFFFFF', '#FDE68A'];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 75 + Math.random() * 155;
        spawnParticle({
          kind: i % 3 === 0 ? 'star' : 'spark',
          x: runnerX + 4,
          y: groundY - 40,
          vx: Math.cos(angle) * speed - 40,
          vy: Math.sin(angle) * speed - 20,
          size: 4 + Math.random() * 5,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.25,
          color: colors[i % colors.length],
          rot: Math.random() * Math.PI,
        });
      }
      const msg = combo >= 3 ? `${label || '神速!'} x${combo}` : (label || '+加速!');
      spawnFloater(msg, runnerX - 4, groundY - 124, combo >= 5 ? '#FFE066' : '#86EFAC', '#0F3D2E', combo >= 5 ? 1.12 : 0.98, 'good');
    }

    function triggerWrong(gap, label) {
      runnerStumbleAnim = 0.56;
      monsterLungeAnim = 0.56;
      flashWrong = 0.52;
      shakeTime = 0.24;
      shakeMag = 7.5;

      const { groundY, runnerX, monsterX } = getCharacterAnchors(gap);
      for (let i = 0; i < 12; i++) {
        spawnParticle({
          kind: 'dust',
          x: runnerX - 10 + (Math.random() - 0.5) * 24,
          y: groundY - 22 + (Math.random() - 0.5) * 20,
          vx: -60 - Math.random() * 90,
          vy: -40 - Math.random() * 80,
          size: 7 + Math.random() * 8,
          life: 0,
          maxLife: 0.48 + Math.random() * 0.2,
          color: i % 2 === 0 ? '#FCA5A5' : '#FDE68A',
        });
      }
      spawnParticle({
        kind: 'dust',
        x: monsterX + 26,
        y: groundY - 12,
        vx: 95,
        vy: -25,
        size: 16,
        life: 0,
        maxLife: 0.35,
        color: '#E9D5FF',
      });
      spawnFloater(label || '被追上啦!', runnerX - 10, groundY - 126, '#FCA5A5', '#5C1111', 1.02, 'bad');
    }

    function triggerVictoryBurst() {
      const colors = ['#FFE066', '#4ADE80', '#38BDF8', '#FB7185', '#C084FC', '#FFFFFF'];
      for (let i = 0; i < 42; i++) {
        spawnParticle({
          kind: 'confetti',
          x: width * 0.65 + (Math.random() - 0.5) * 140,
          y: height * 0.52 + (Math.random() - 0.5) * 60,
          vx: (Math.random() - 0.5) * 260,
          vy: -120 - Math.random() * 180,
          size: 5 + Math.random() * 5,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.7,
          color: colors[i % colors.length],
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
        });
      }
    }

    function drawBackground(speedFactor, state) {
      const groundY = Math.round(height * 0.8);
      const progress = Math.min(1, Math.max(0, state.distance / state.targetDistance));

      // Sky gradient shifts subtly toward golden-hour excitement near 1000m
      const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
      if (progress > 0.72) {
        skyGrad.addColorStop(0, '#1D74C7');
        skyGrad.addColorStop(0.55, '#68C5F4');
        skyGrad.addColorStop(1, '#FFD48F');
      } else {
        skyGrad.addColorStop(0, '#1D8FE1');
        skyGrad.addColorStop(0.58, '#66D0F7');
        skyGrad.addColorStop(1, '#C5F6E1');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Soft radial sun glow
      const sunX = width * 0.82;
      const sunY = groundY * 0.28;
      const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, width * 0.52);
      sunGrad.addColorStop(0, 'rgba(255, 248, 200, 0.72)');
      sunGrad.addColorStop(0.35, 'rgba(255, 224, 130, 0.24)');
      sunGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, width, groundY);

      if (bgLoaded && bgTileCanvas) {
        const srcW = bgTileCanvas.width;
        const srcH = bgTileCanvas.height;
        const targetH = Math.max(groundY + 26, height * 0.86);
        const drawW = (srcW / srcH) * targetH;
        const offsetX = ((scrollFar % drawW) + drawW) % drawW;
        const yPos = groundY - targetH + 22;

        ctx.save();
        ctx.drawImage(bgTileCanvas, -offsetX, yPos, drawW, targetH);
        if (-offsetX + drawW < width) {
          ctx.drawImage(bgTileCanvas, -offsetX + drawW, yPos, drawW, targetH);
        }
        // Subtle golden-hour excitement tint on final stretch
        if (progress > 0.68) {
          const alpha = (progress - 0.68) * 0.45;
          ctx.fillStyle = `rgba(255, 178, 72, ${alpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, groundY + 12);
        }
        ctx.restore();
      } else {
        // Lush fallback hills & sculpted clouds (never crude flat blocks!)
        drawProceduralSkyAndHills(groundY);
      }

      // Soft atmospheric sunbeams drifting across top
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const bx = ((i * width * 0.42 - (scrollFar * 0.35)) % (width * 1.4) + width * 1.4) % (width * 1.4) - width * 0.2;
        const rayGrad = ctx.createLinearGradient(bx, 0, bx - 70, groundY);
        rayGrad.addColorStop(0, 'rgba(255,250,210,0.16)');
        rayGrad.addColorStop(1, 'rgba(255,250,210,0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 54, 0);
        ctx.lineTo(bx - 42, groundY);
        ctx.lineTo(bx - 102, groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Floating whimsical math crystal charms drifting gently in sky
      for (const r of floatingRunes) {
        const rx = ((r.x * width - scrollMid * (r.speed / 26)) % (width + 80) + (width + 80)) % (width + 80) - 40;
        const ry = r.y * groundY + Math.sin(animTime * 2.2 + r.phase) * 7;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.globalAlpha = 0.38 + (speedFactor * 0.14);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.strokeStyle = r.col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-12, -12, 24, 24, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `900 ${r.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.sym, 0, 1);
        ctx.restore();
      }
    }

    function drawProceduralSkyAndHills(groundY) {
      // Clouds
      for (const c of clouds) {
        const cx = ((c.x * width - scrollFar * 0.25) % (width + 180) + (width + 180)) % (width + 180) - 90;
        const cy = c.y * groundY;
        const s = c.s;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(s, s);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(-22, 4, 18, 0, Math.PI * 2);
        ctx.arc(0, -6, 24, 0, Math.PI * 2);
        ctx.arc(24, 2, 19, 0, Math.PI * 2);
        ctx.roundRect(-38, 2, 78, 18, 9);
        ctx.fill();
        ctx.restore();
      }

      // Far mountains
      ctx.fillStyle = '#53B0A8';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let x = 0; x <= width + 20; x += 20) {
        const wx = x + scrollFar * 0.5;
        const y = groundY - 82 - Math.sin(wx * 0.008) * 28 - Math.cos(wx * 0.015) * 14;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, groundY);
      ctx.closePath();
      ctx.fill();

      // Mid emerald hills
      const hillGrad = ctx.createLinearGradient(0, groundY - 75, 0, groundY);
      hillGrad.addColorStop(0, '#38A86C');
      hillGrad.addColorStop(1, '#1F6D4F');
      ctx.fillStyle = hillGrad;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let x = 0; x <= width + 18; x += 18) {
        const wx = x + scrollMid * 0.85;
        const y = groundY - 40 - Math.sin(wx * 0.012 + 1.2) * 18 - Math.cos(wx * 0.025) * 7;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, groundY);
      ctx.closePath();
      ctx.fill();
    }

    function drawTrackAndScenery(state) {
      const groundY = Math.round(height * 0.8);
      const trackH = height - groundY;

      // Background stone lantern posts & mossy bushes rushing past behind track
      const postSpacing = 148;
      const postOffset = ((scrollMid * 1.45) % postSpacing + postSpacing) % postSpacing;
      for (let x = -postOffset; x < width + postSpacing; x += postSpacing) {
        // Lush shrub behind track
        const bushGrad = ctx.createRadialGradient(x + 62, groundY - 12, 4, x + 62, groundY - 4, 28);
        bushGrad.addColorStop(0, '#4ADE80');
        bushGrad.addColorStop(1, '#155E42');
        ctx.fillStyle = bushGrad;
        ctx.beginPath();
        ctx.arc(x + 48, groundY - 2, 16, Math.PI, 0);
        ctx.arc(x + 66, groundY - 4, 21, Math.PI, 0);
        ctx.arc(x + 86, groundY - 1, 14, Math.PI, 0);
        ctx.fill();

        // Carved sandstone lantern pillar
        ctx.fillStyle = '#D4B68A';
        ctx.strokeStyle = '#6D5234';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x - 6, groundY - 38, 12, 38, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#F5DEB3';
        ctx.beginPath();
        ctx.roundRect(x - 10, groundY - 45, 20, 9, 4);
        ctx.fill();
        ctx.stroke();

        // Glowing warm lantern core
        const glow = ctx.createRadialGradient(x, groundY - 31, 1, x, groundY - 31, 14);
        glow.addColorStop(0, 'rgba(255, 232, 120, 0.95)');
        glow.addColorStop(1, 'rgba(255, 200, 60, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, groundY - 31, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main running bridge / sunlit mossy cobblestone track
      const turfGrad = ctx.createLinearGradient(0, groundY - 7, 0, groundY + 11);
      turfGrad.addColorStop(0, '#6EE75C');
      turfGrad.addColorStop(1, '#1E8A47');
      ctx.fillStyle = turfGrad;
      ctx.fillRect(0, groundY - 6, width, 16);

      // Stone surface deck
      const stoneGrad = ctx.createLinearGradient(0, groundY + 8, 0, height);
      stoneGrad.addColorStop(0, '#F0DEC0');
      stoneGrad.addColorStop(0.28, '#D7B98A');
      stoneGrad.addColorStop(0.75, '#9F7D52');
      stoneGrad.addColorStop(1, '#6C5031');
      ctx.fillStyle = stoneGrad;
      ctx.fillRect(0, groundY + 8, width, trackH);

      // Glossy top lip highlight
      ctx.fillStyle = 'rgba(255, 252, 235, 0.55)';
      ctx.fillRect(0, groundY + 8, width, 3);

      // Scrolling bevelled cobblestones
      const tileW = 56;
      const tOff = ((scrollTrack) % tileW + tileW) % tileW;
      ctx.strokeStyle = 'rgba(92, 66, 36, 0.34)';
      ctx.lineWidth = 2;
      for (let x = -tOff; x < width + tileW; x += tileW) {
        ctx.beginPath();
        ctx.moveTo(x, groundY + 9);
        ctx.lineTo(x - 14, groundY + 34);
        ctx.stroke();

        // Warm highlight slab
        ctx.fillStyle = 'rgba(255,248,225,0.22)';
        ctx.beginPath();
        ctx.roundRect(x + 6, groundY + 13, tileW - 18, 12, 5);
        ctx.fill();

        // Lower wall arch block
        ctx.fillStyle = 'rgba(65, 44, 24, 0.25)';
        ctx.beginPath();
        ctx.roundRect(x - 10, groundY + 38, tileW - 14, Math.max(12, trackH - 42), 8);
        ctx.fill();

        // Turbo chevron pads on track when combo >= 3
        if (state.combo >= 3) {
          const pulse = 0.55 + Math.sin(animTime * 14 + x * 0.05) * 0.3;
          ctx.save();
          ctx.strokeStyle = `rgba(56, 242, 255, ${pulse.toFixed(2)})`;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(x + 12, groundY + 15);
          ctx.lineTo(x + 22, groundY + 21);
          ctx.lineTo(x + 12, groundY + 27);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Lush grassy overhang rim tufts
      const tuftStep = 36;
      const gOff = ((scrollTrack * 1.05) % tuftStep + tuftStep) % tuftStep;
      ctx.fillStyle = '#38B85B';
      for (let x = -gOff; x < width + tuftStep; x += tuftStep) {
        ctx.beginPath();
        ctx.moveTo(x, groundY + 8);
        ctx.quadraticCurveTo(x + 9, groundY + 15, x + 18, groundY + 7);
        ctx.fill();
      }

      // Golden Escape Portal appearing on the right once distance gets close (>= 850m)
      const remain = state.targetDistance - state.distance;
      if (remain <= 170) {
        const { runnerX } = getCharacterAnchors(state.gap);
        const portalX = runnerX + Math.max(0, remain * 2.4);
        drawEscapePortal(portalX, groundY);
      }
    }

    function drawEscapePortal(px, groundY) {
      if (px > width + 110) return;
      ctx.save();
      ctx.translate(px, groundY);

      // Radiant vortex glow
      const glow = ctx.createRadialGradient(0, -54, 6, 0, -54, 78);
      glow.addColorStop(0, 'rgba(255, 250, 190, 0.96)');
      glow.addColorStop(0.4, 'rgba(74, 222, 128, 0.55)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -54, 78, 0, Math.PI * 2);
      ctx.fill();

      // Inner swirling energy ellipse
      const swirl = ctx.createLinearGradient(-24, -104, 24, 0);
      swirl.addColorStop(0, '#FEF08A');
      swirl.addColorStop(0.5, '#34D399');
      swirl.addColorStop(1, '#38BDF8');
      ctx.fillStyle = swirl;
      ctx.beginPath();
      ctx.ellipse(0, -52, 26, 48, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotating light ring
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -animTime * 48;
      ctx.beginPath();
      ctx.ellipse(0, -52, 19, 39, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ancient carved golden arch frame
      ctx.strokeStyle = '#6B4E2E';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(0, -54, 34, Math.PI, 0);
      ctx.lineTo(34, 4);
      ctx.moveTo(-34, -54);
      ctx.lineTo(-34, 4);
      ctx.stroke();

      ctx.strokeStyle = '#F5C451';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, -54, 34, Math.PI, 0);
      ctx.lineTo(34, 4);
      ctx.moveTo(-34, -54);
      ctx.lineTo(-34, 4);
      ctx.stroke();

      // Crown gem at top of arch
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -104);
      ctx.lineTo(10, -92);
      ctx.lineTo(0, -80);
      ctx.lineTo(-10, -92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp small flag text above portal
      ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1E3A2F';
      ctx.strokeText('终点传送门', 0, -114);
      ctx.fillStyle = '#FEF08A';
      ctx.fillText('终点传送门', 0, -114);

      ctx.restore();
    }

    function drawMonster(x, groundY, state) {
      const closeDanger = state.gap < 20;
      const bounce = Math.abs(Math.sin(monsterPhase)) * 13;
      const lunge = monsterLungeAnim > 0 ? Math.sin((monsterLungeAnim / 0.56) * Math.PI) * 28 : 0;
      const bonk = monsterBonkAnim > 0 ? -Math.sin((monsterBonkAnim / 0.25) * Math.PI) * 14 : 0;
      const mx = x + lunge + bonk;
      const strideSin = Math.sin(monsterPhase * 2);
      const squashX = 1 + strideSin * 0.055 + (lunge > 4 ? 0.09 : 0);
      const squashY = 1 - strideSin * 0.055;
      const tilt = Math.sin(monsterPhase) * 0.075 + (lunge > 4 ? 0.14 : 0) - (bonk < -2 ? 0.14 : 0);

      if (monsterLoaded) {
        const spriteH = Math.min(116, Math.max(88, Math.round(height * 0.285)));
        const spriteW = Math.round(spriteH * (monsterImg.naturalWidth / Math.max(1, monsterImg.naturalHeight)));

        // Ground contact shadow
        ctx.save();
        ctx.fillStyle = 'rgba(28, 18, 42, 0.34)';
        ctx.beginPath();
        ctx.ellipse(mx, groundY + 12, spriteW * 0.36 - bounce * 0.45, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Danger glow aura when monster is right behind runner
        if (closeDanger && state.phase === 'playing') {
          ctx.save();
          const dg = ctx.createRadialGradient(mx + 6, groundY - spriteH * 0.45 - bounce, 10, mx + 6, groundY - spriteH * 0.45 - bounce, spriteW * 0.72);
          dg.addColorStop(0, 'rgba(244, 63, 94, 0.42)');
          dg.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(mx + 6, groundY - spriteH * 0.45 - bounce, spriteW * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(mx, groundY + 10 - bounce);
        ctx.rotate(tilt);
        ctx.scale(squashX, squashY);
        ctx.drawImage(monsterImg, -spriteW / 2, -spriteH, spriteW, spriteH);
        ctx.restore();

        // Playful sweat drop when player is far ahead
        if (state.gap > 56) {
          const dropX = mx - spriteW * 0.34;
          const dropY = groundY - spriteH * 0.84 - bounce + Math.sin(animTime * 9) * 3.5;
          ctx.save();
          ctx.fillStyle = '#7DD3FC';
          ctx.strokeStyle = '#0369A1';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(dropX, dropY);
          ctx.quadraticCurveTo(dropX - 7, dropY + 12, dropX, dropY + 15);
          ctx.quadraticCurveTo(dropX + 7, dropY + 12, dropX, dropY);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        return;
      }

      // Fallback procedural monster
      ctx.save();
      ctx.fillStyle = 'rgba(28, 18, 42, 0.34)';
      ctx.beginPath();
      ctx.ellipse(mx, groundY + 12, 34 - bounce * 0.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(mx, groundY - 34 - bounce);
      ctx.scale(squashX, squashY);

      // Chunky legs behind/under body
      const legA = Math.sin(monsterPhase) * 13;
      const legB = -legA;
      ctx.fillStyle = '#4C2A85';
      ctx.strokeStyle = '#2B1454';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-18 + legB * 0.6, 20, 15, 21, 7);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(6 + legA * 0.6, 20, 15, 21, 7);
      ctx.fill();
      ctx.stroke();

      // Tiny goofy purple arm reaching forward
      ctx.save();
      ctx.translate(22, 4);
      ctx.rotate(-0.45 + Math.sin(monsterPhase * 1.6) * 0.32 - (closeDanger ? 0.3 : 0));
      ctx.fillStyle = '#6D3FC1';
      ctx.beginPath();
      ctx.roundRect(0, -6, 22, 13, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Cute stubby horns
      ctx.fillStyle = '#FEF3C7';
      ctx.strokeStyle = '#6B4226';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-16, -24);
      ctx.quadraticCurveTo(-24, -44, -8, -39);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(4, -27);
      ctx.quadraticCurveTo(10, -47, 19, -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Main fuzzy plump body with glossy cel-shading
      const bodyGrad = ctx.createRadialGradient(-10, -14, 6, 0, 2, 40);
      bodyGrad.addColorStop(0, '#9E6FF5');
      bodyGrad.addColorStop(0.55, '#6C3EC2');
      bodyGrad.addColorStop(1, '#3D1E78');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#2B1454';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 35, 31, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Playful teal-mint belly patch
      const bellyGrad = ctx.createLinearGradient(0, -4, 0, 26);
      bellyGrad.addColorStop(0, '#5EEAD4');
      bellyGrad.addColorStop(1, '#14B8A6');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(10, 12, 18, 13, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Specular rim light on upper-left brow
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(-12, -16, 13, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();

      // Big expressive goofy eyes tracking the runner
      const eyeOpen = monsterBonkAnim > 0 ? 0.45 : 1;
      [
        { ex: 6, ey: -10, r: 9 },
        { ex: 22, ey: -9, r: 7.5 },
      ].forEach((e) => {
        ctx.fillStyle = '#FEF08A';
        ctx.strokeStyle = '#2B1454';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.ex, e.ey, e.r, e.r * eyeOpen, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Pupil
        ctx.fillStyle = '#1E1B4B';
        ctx.beginPath();
        ctx.arc(e.ex + 3, e.ey + 0.5, e.r * 0.42, 0, Math.PI * 2);
        ctx.fill();

        // Sparkle highlight
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(e.ex + 1, e.ey - 2, e.r * 0.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Wide playful chomping mouth
      const jawOpen = closeDanger ? 10 + Math.abs(Math.sin(animTime * 16)) * 6 : 6 + Math.abs(Math.sin(monsterPhase)) * 3;
      ctx.fillStyle = '#4C1036';
      ctx.strokeStyle = '#2B1454';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(17, 6, 16, jawOpen, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pink tongue inside
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(18, 6 + jawOpen * 0.35, 9, jawOpen * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute rounded white teeth
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(8, 6 - jawOpen * 0.72);
      ctx.lineTo(13, 6 - jawOpen * 0.15);
      ctx.lineTo(18, 6 - jawOpen * 0.75);
      ctx.lineTo(24, 6 - jawOpen * 0.18);
      ctx.lineTo(28, 6 - jawOpen * 0.65);
      ctx.closePath();
      ctx.fill();

      // Funny sweat drop if runner is crushing it (far gap)
      if (state.gap > 58) {
        const dropY = -28 + Math.sin(animTime * 9) * 3;
        ctx.fillStyle = '#7DD3FC';
        ctx.beginPath();
        ctx.moveTo(-22, dropY);
        ctx.quadraticCurveTo(-28, dropY + 12, -22, dropY + 14);
        ctx.quadraticCurveTo(-16, dropY + 12, -22, dropY);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawRunner(x, groundY, state) {
      const turbo = state.combo >= 3 || runnerBoostAnim > 0;
      const stumble = runnerStumbleAnim > 0;
      const stride = Math.sin(runPhase);
      const hop = Math.abs(Math.cos(runPhase)) * (turbo ? 13 : 8.5);
      const lean = stumble ? -0.14 : (turbo ? 0.1 : 0.03) + stride * 0.055;
      const rx = x + (runnerBoostAnim > 0 ? Math.sin((runnerBoostAnim / 0.52) * Math.PI) * 14 : 0) - (stumble ? Math.sin((runnerStumbleAnim / 0.56) * Math.PI) * 11 : 0);
      const squashX = 1 + Math.cos(runPhase * 2) * 0.045 + (turbo ? 0.035 : 0);
      const squashY = 1 - Math.cos(runPhase * 2) * 0.045;

      if (heroLoaded) {
        const spriteH = Math.min(126, Math.max(96, Math.round(height * 0.31)));
        const spriteW = Math.round(spriteH * (heroImg.naturalWidth / Math.max(1, heroImg.naturalHeight)));

        // Ground contact shadow
        ctx.save();
        ctx.fillStyle = 'rgba(32, 24, 16, 0.28)';
        ctx.beginPath();
        ctx.ellipse(rx, groundY + 12, spriteW * 0.34 - hop * 0.38, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Radiant turbo energy aura & speed ghost trail
        if (turbo) {
          ctx.save();
          const aura = ctx.createRadialGradient(rx - 4, groundY - spriteH * 0.45 - hop, 8, rx - 4, groundY - spriteH * 0.45 - hop, spriteH * 0.58);
          aura.addColorStop(0, 'rgba(255, 232, 102, 0.58)');
          aura.addColorStop(0.55, 'rgba(56, 189, 248, 0.22)');
          aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(rx - 4, groundY - spriteH * 0.45 - hop, spriteH * 0.58, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (state.combo >= 4) {
            ctx.save();
            ctx.globalAlpha = 0.24;
            ctx.translate(rx - 18, groundY + 10 - hop * 0.85);
            ctx.rotate(lean);
            ctx.drawImage(heroImg, -spriteW / 2, -spriteH, spriteW, spriteH);
            ctx.restore();
          }
        }

        // Main painted adorable explorer sprite
        ctx.save();
        ctx.translate(rx, groundY + 10 - hop);
        ctx.rotate(lean);
        ctx.scale(squashX, squashY);
        ctx.drawImage(heroImg, -spriteW / 2, -spriteH, spriteW, spriteH);
        ctx.restore();

        // Cute spinning comic stars overhead on stumble
        if (stumble) {
          const sy = groundY - spriteH - hop + 6;
          for (let i = 0; i < 3; i++) {
            const ang = animTime * 11 + (i * Math.PI * 2) / 3;
            const sx = rx + Math.cos(ang) * 20;
            const offY = Math.sin(ang) * 6;
            ctx.save();
            ctx.translate(sx, sy + offY);
            ctx.fillStyle = '#FFE066';
            ctx.strokeStyle = '#92400E';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
        return;
      }

      // Fallback procedural hero
      const ry = groundY - 30 - hop;

      // Ground contact shadow
      ctx.save();
      ctx.fillStyle = 'rgba(32, 24, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(rx, groundY + 12, 21 - hop * 0.4, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Turbo golden aura behind runner
      if (turbo) {
        ctx.save();
        const aura = ctx.createRadialGradient(rx - 4, ry - 4, 6, rx - 4, ry - 4, 46);
        aura.addColorStop(0, 'rgba(255, 232, 102, 0.65)');
        aura.addColorStop(0.55, 'rgba(56, 189, 248, 0.25)');
        aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(rx - 4, ry - 4, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Flowing coral-orange physics scarf (world space behind neck)
      const anchorX = rx - 2;
      const anchorY = ry - 11;
      if (scarfNodes[0].x === 0 && scarfNodes[0].y === 0) {
        scarfNodes.forEach((n, i) => {
          n.x = anchorX - i * 8;
          n.y = anchorY + i * 1.2;
        });
      }
      scarfNodes[0].x = anchorX;
      scarfNodes[0].y = anchorY;
      for (let i = 1; i < scarfNodes.length; i++) {
        const prev = scarfNodes[i - 1];
        const cur = scarfNodes[i];
        const targetX = prev.x - (turbo ? 10.5 : 8.5);
        const wave = Math.sin(animTime * (turbo ? 22 : 13) - i * 0.9) * (turbo ? 4.5 : 2.8);
        cur.x += (targetX - cur.x) * 0.55;
        cur.y += (prev.y + wave - cur.y) * 0.42;
      }

      ctx.save();
      ctx.strokeStyle = '#9A251B';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(scarfNodes[0].x, scarfNodes[0].y);
      for (let i = 1; i < scarfNodes.length; i++) ctx.lineTo(scarfNodes[i].x, scarfNodes[i].y);
      ctx.stroke();

      ctx.strokeStyle = '#FF6B4A';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(scarfNodes[0].x, scarfNodes[0].y);
      for (let i = 1; i < scarfNodes.length; i++) ctx.lineTo(scarfNodes[i].x, scarfNodes[i].y);
      ctx.stroke();
      ctx.restore();

      // Main articulated character
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(lean);

      // Back arm
      ctx.save();
      ctx.translate(-3, -6);
      ctx.rotate(-stride * 0.9);
      ctx.fillStyle = '#E6D5B8';
      ctx.strokeStyle = '#4A311C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-4, 0, 8, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Back leg + teal sneaker
      ctx.save();
      ctx.translate(-2, 11);
      ctx.rotate(-stride * 0.95);
      ctx.fillStyle = '#2B6E8C';
      ctx.strokeStyle = '#193545';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-4.5, 0, 9, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#14B8A6';
      ctx.beginPath();
      ctx.roundRect(-5, 13, 16, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Cute explorer backpack
      ctx.fillStyle = '#C97B3A';
      ctx.strokeStyle = '#5C3415';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -10, 12, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FCD34D';
      ctx.fillRect(-14, -1, 5, 4);

      // Cream explorer tunic body
      const tunicGrad = ctx.createLinearGradient(-8, -12, 10, 14);
      tunicGrad.addColorStop(0, '#FFF8EB');
      tunicGrad.addColorStop(1, '#E8D5B5');
      ctx.fillStyle = tunicGrad;
      ctx.strokeStyle = '#4A311C';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-9, -11, 20, 25, 8);
      ctx.fill();
      ctx.stroke();

      // Teal tunic strap accent
      ctx.strokeStyle = '#0D9488';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(8, 12);
      ctx.stroke();

      // Scarf collar ring
      ctx.fillStyle = '#FF6B4A';
      ctx.strokeStyle = '#9A251B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-10, -14, 22, 8, 4);
      ctx.fill();
      ctx.stroke();

      // Front leg + glossy teal sneaker
      ctx.save();
      ctx.translate(2, 11);
      ctx.rotate(stride * 0.95);
      ctx.fillStyle = '#3889AD';
      ctx.strokeStyle = '#193545';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-4.5, 0, 9, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2DD4BF';
      ctx.beginPath();
      ctx.roundRect(-4, 13, 17, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-3, 18.5, 15, 2.5);
      ctx.restore();

      // Head
      const headGrad = ctx.createRadialGradient(4, -29, 4, 2, -26, 17);
      headGrad.addColorStop(0, '#FFE4C7');
      headGrad.addColorStop(1, '#F2B892');
      ctx.fillStyle = headGrad;
      ctx.strokeStyle = '#5C3415';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(2, -26, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hair silhouette (swept back dynamically)
      ctx.fillStyle = '#6D3D24';
      ctx.beginPath();
      ctx.arc(0, -30, 15, Math.PI * 0.92, Math.PI * 2.02);
      ctx.lineTo(-14, -24);
      ctx.quadraticCurveTo(-22, -27, -15, -35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Aviator goggles pushed up on forehead
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-12, -39, 28, 7, 3);
      ctx.fill();
      ctx.stroke();

      [
        { gx: 2, r: 6 },
        { gx: 12, r: 5.5 },
      ].forEach((g) => {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(g.gx, -36, g.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(g.gx - 1.5, -38, 2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Rosy cheek + joyful/determined/stumble face
      ctx.fillStyle = 'rgba(251, 113, 133, 0.42)';
      ctx.beginPath();
      ctx.ellipse(10, -21, 3.6, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1F2937';
      if (stumble) {
        // Comic squint > <
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, -28); ctx.lineTo(11, -25); ctx.lineTo(6, -22);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(9.5, -25, 2.4, 3.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(10.2, -26.2, 1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Expressive mouth
      ctx.strokeStyle = '#7C2D12';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (stumble) {
        ctx.arc(11, -18, 2.8, 0, Math.PI * 2);
      } else if (turbo) {
        ctx.moveTo(7, -19);
        ctx.quadraticCurveTo(12, -14, 15, -20);
      } else {
        ctx.moveTo(8, -19);
        ctx.quadraticCurveTo(12, -16.5, 14, -19.5);
      }
      ctx.stroke();

      // Front arm pumping
      ctx.save();
      ctx.translate(4, -5);
      ctx.rotate(stride * 0.9 - (turbo ? 0.35 : 0));
      ctx.fillStyle = '#FFF5E1';
      ctx.strokeStyle = '#4A311C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-4, 0, 8, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    function drawSpeedLines(intensity) {
      if (intensity <= 0.08) return;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(intensity * 0.48).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      const count = Math.round(6 + intensity * 8);
      for (let i = 0; i < count; i++) {
        const y = ((i * 53 + animTime * 40) % (height * 0.78)) + 16;
        const len = 34 + (i % 4) * 26 + intensity * 38;
        const x = width - (((animTime * 980 + i * 197) % (width + len + 40)) - 20);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'confetti') {
          p.vy += 320 * dt;
          p.rot += (p.vrot || 4) * dt;
        } else if (p.kind === 'spark' || p.kind === 'star') {
          p.vy += 120 * dt;
        } else {
          p.vx *= 0.94;
          p.vy *= 0.94;
        }
        const t = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, t);
        ctx.translate(p.x, p.y);
        if (p.rot) ctx.rotate(p.rot);
        ctx.fillStyle = p.color;

        if (p.kind === 'star') {
          ctx.beginPath();
          for (let s = 0; s < 4; s++) {
            const ang = (s * Math.PI) / 2;
            ctx.lineTo(Math.cos(ang) * p.size, Math.sin(ang) * p.size);
            ctx.lineTo(Math.cos(ang + Math.PI / 4) * p.size * 0.36, Math.sin(ang + Math.PI / 4) * p.size * 0.36);
          }
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'confetti') {
          ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (p.kind === 'dust' ? 1.05 - t * 0.35 : t), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawFloaters(dt) {
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life += dt;
        if (f.life >= f.maxLife) {
          floaters.splice(i, 1);
          continue;
        }
        f.y += f.vy * dt;
        f.vy *= 0.94;
        const p = f.life / f.maxLife;
        const pop = p < 0.16 ? 0.65 + (p / 0.16) * 0.5 : 1.15 - (p - 0.16) * 0.18;
        ctx.save();
        ctx.globalAlpha = p > 0.65 ? (1 - p) / 0.35 : 1;
        ctx.translate(f.x, f.y);
        ctx.scale(pop * f.scale, pop * f.scale);
        ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = f.stroke;
        ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      }
    }

    function drawScreenFeedback(state) {
      // Monster proximity warning vignette
      if (state.phase === 'playing' && state.gap < 22) {
        const danger = (1 - Math.max(0, state.gap) / 22);
        const pulse = 0.55 + Math.sin(animTime * 11) * 0.35;
        const vGrad = ctx.createRadialGradient(width / 2, height / 2, width * 0.25, width / 2, height / 2, width * 0.72);
        vGrad.addColorStop(0, 'rgba(239,68,68,0)');
        vGrad.addColorStop(1, `rgba(220,38,38,${(danger * 0.42 * pulse).toFixed(3)})`);
        ctx.fillStyle = vGrad;
        ctx.fillRect(0, 0, width, height);
      }

      if (flashCorrect > 0) {
        ctx.fillStyle = `rgba(110, 231, 183, ${(flashCorrect * 0.24).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
      if (flashWrong > 0) {
        ctx.fillStyle = `rgba(248, 113, 113, ${(flashWrong * 0.32).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
    }

    function render(dt, state) {
      const safeDt = Math.min(0.05, Math.max(0, dt || 0));
      animTime += safeDt;

      const moving = state.phase === 'playing' || state.phase === 'countdown';
      const activeSpeed = moving ? state.speed : (state.phase === 'result' && state.victory ? 4 : 6);
      const pxSpeed = activeSpeed * 9.8;

      if (state.phase !== 'paused') {
        scrollFar += pxSpeed * 0.14 * safeDt;
        scrollMid += pxSpeed * 0.48 * safeDt;
        scrollTrack += pxSpeed * safeDt;
        runPhase += (0.55 + activeSpeed * 0.44) * safeDt;
        monsterPhase += (0.7 + activeSpeed * 0.38) * safeDt;

        // Ambient running dust puffs
        if (state.phase === 'playing') {
          dustAccum += safeDt * (state.speed / 12);
          if (dustAccum > 0.13) {
            dustAccum = 0;
            const { groundY, runnerX, monsterX } = getCharacterAnchors(state.gap);
            spawnParticle({
              kind: 'dust',
              x: runnerX - 10,
              y: groundY + 4,
              vx: -50 - state.speed * 2,
              vy: -14 - Math.random() * 14,
              size: 4 + Math.random() * 4,
              life: 0,
              maxLife: 0.36,
              color: state.combo >= 3 ? '#FDE68A' : 'rgba(255,248,225,0.85)',
            });
            spawnParticle({
              kind: 'dust',
              x: monsterX - 10,
              y: groundY + 5,
              vx: -40 - state.speed * 1.4,
              vy: -12 - Math.random() * 14,
              size: 5 + Math.random() * 5,
              life: 0,
              maxLife: 0.42,
              color: 'rgba(221, 214, 254, 0.72)',
            });
          }
        }
      }

      // Decay FX timers
      shakeTime = Math.max(0, shakeTime - safeDt);
      flashCorrect = Math.max(0, flashCorrect - safeDt * 1.6);
      flashWrong = Math.max(0, flashWrong - safeDt * 1.5);
      runnerBoostAnim = Math.max(0, runnerBoostAnim - safeDt);
      runnerStumbleAnim = Math.max(0, runnerStumbleAnim - safeDt);
      monsterLungeAnim = Math.max(0, monsterLungeAnim - safeDt);
      monsterBonkAnim = Math.max(0, monsterBonkAnim - safeDt);

      ctx.save();
      if (shakeTime > 0 && state.phase !== 'paused') {
        const s = shakeMag * (shakeTime / 0.2);
        ctx.translate((Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2);
      }

      const speedFactor = Math.min(1, Math.max(0, (state.speed - 12) / 18));
      drawBackground(speedFactor, state);
      drawTrackAndScenery(state);

      if (state.phase === 'playing' && (state.combo >= 3 || speedFactor > 0.45)) {
        drawSpeedLines(Math.max(speedFactor, state.combo >= 3 ? 0.58 : 0));
      }

      const { groundY, runnerX, monsterX } = getCharacterAnchors(state.gap);
      drawMonster(monsterX, groundY, state);
      drawRunner(runnerX, groundY, state);
      drawParticles(state.phase === 'paused' ? 0 : safeDt);
      drawFloaters(state.phase === 'paused' ? 0 : safeDt);
      drawScreenFeedback(state);

      ctx.restore();
    }

    resize();

    return {
      resize,
      reset,
      render,
      triggerCorrect,
      triggerWrong,
      triggerVictoryBurst,
    };
  }

  global.WorldRenderer = { createWorldRenderer };
})(window);
