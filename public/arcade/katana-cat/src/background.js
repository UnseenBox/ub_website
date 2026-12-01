(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;

  // Precompute deterministic petal data
  const PETAL_COUNT = 18;
  const petals = [];
  for (let i = 0; i < PETAL_COUNT; i++) {
    const seed = i * 137.5;
    petals.push({
      x: (seed * 2.3) % 320,
      y: (seed * 1.7) % 150,
      speedX: 0.3 + (seed * 0.01) % 0.4,
      speedY: 0.15 + (seed * 0.007) % 0.15,
      wobblePhase: seed * 0.1,
      wobbleAmp: 1 + (seed * 0.3) % 3,
      size: 1 + ((seed * 7) % 2),
      color: (i % 2 === 0) ? KC.hex('#f4a6c8') : KC.hex('#d9799e')
    });
  }

  // Deterministic pseudo-random for mountains
  let mountainSeed = 0x9e3779b9;
  function mountainRand() {
    mountainSeed = (mountainSeed * 1664525 + 1013904223) >>> 0;
    return mountainSeed / 0x100000000;
  }

  // Value noise for mountain height
  function noise1D(x) {
    const i = Math.floor(x);
    const f = x - i;
    const a = mountainRand();
    const b = mountainRand();
    const t = f * f * (3 - 2 * f);
    return a + (b - a) * t;
  }

  // Midpoint displacement for irregular ridgeline
  function buildRidgeline(width, baseY, heightRange, octaves, persistence, seed) {
    const points = new Array(width + 1);
    let mSeed = seed;
    function mRand() {
      mSeed = (mSeed * 1664525 + 1013904223) >>> 0;
      return mSeed / 0x100000000;
    }

    // Lattice value noise: wavelength 90 px for the big shapes, then octaves halving wavelength.
    // Peaks are sharpened with a ridge transform (1 - |2n - 1|) so mountains get points and saddles.
    let wave = 64, amp = 1, total = 0;
    for (let i = 0; i <= width; i++) points[i] = 0;
    for (let o = 0; o < octaves; o++) {
      const n = Math.ceil(width / wave) + 2;
      const lat = [];
      for (let k = 0; k < n; k++) lat.push(mRand());
      for (let i = 0; i <= width; i++) {
        const u = i / wave, k = Math.floor(u), f = u - k;
        const t = f * f * (3 - 2 * f);
        let v = lat[k] + (lat[k + 1] - lat[k]) * t;
        if (o === 0) v = 1 - Math.abs(2 * v - 1);
        points[i] += v * amp;
      }
      total += amp;
      wave /= 2.3;
      amp *= persistence;
    }
    // higher value = taller mountain = smaller y
    for (let i = 0; i <= width; i++) points[i] = baseY + heightRange / 2 - (points[i] / total) * heightRange;
    return points;
  }

  // Precompute mountain silhouettes with irregular ridgelines
  function buildMountains() {
    // Far layer: wider, lower peaks (y 95-112)
    const farWidth = 320;
    const farHeights = buildRidgeline(farWidth, 104, 34, 4, 0.5, 0x12345678);
    const far = [];
    for (let x = 0; x < farWidth; x++) {
      const h1 = Math.floor(farHeights[x]);
      const h2 = Math.floor(farHeights[x + 1]);
      const peakY = Math.min(h1, h2);
      const baseY = 150;
      if (peakY < baseY) {
        far.push({ x: x, peakY: peakY, baseY: baseY, h: baseY - peakY });
      }
    }

    // Near layer: narrower, higher peaks (y 108-125)
    const nearHeights = buildRidgeline(farWidth, 121, 24, 4, 0.5, 0x87654321);
    const near = [];
    for (let x = 0; x < farWidth; x++) {
      const h1 = Math.floor(nearHeights[x]);
      const h2 = Math.floor(nearHeights[x + 1]);
      const peakY = Math.min(h1, h2);
      const baseY = 150;
      if (peakY < baseY) {
        near.push({ x: x, peakY: peakY, baseY: baseY, h: baseY - peakY });
      }
    }
    return { far, near };
  }
  const mountains = buildMountains();

  // Precompute pagoda shape
  function buildPagoda() {
    const tiers = [];
    let baseY = 149;
    let tierWidth = 60;
    let tierX = 10;
    for (let t = 0; t < 3; t++) {
      const tierH = 22;
      const wallH = 14;
      const roofH = 8;
      const eaveOverhang = 6;
      tiers.push({
        x: tierX,
        y: baseY - tierH,
        w: tierWidth,
        h: tierH,
        wallH: wallH,
        roofH: roofH,
        eaveOverhang: eaveOverhang,
        eaveY: baseY - wallH
      });
      baseY -= tierH - 2;
      tierWidth -= 12;
      tierX += 6;
    }
    // Finial spire on top tier
    const topTier = tiers[2];
    tiers.finial = {
      x: topTier.x + Math.floor(topTier.w / 2),
      baseY: topTier.y,
      h: 8
    };
    return tiers;
  }
  const pagoda = buildPagoda();

  // Precompute torii gate shape
  const torii = {
    leftPost: { x: 245, y: 78, w: 4, h: 71, taper: 1 },
    rightPost: { x: 301, y: 78, w: 4, h: 71, taper: 1 },
    nuki: { y: 86, h: 2, overhang: 2 },
    kasagi: { y: 74, h: 4, overhang: 6, curveUp: 3 },
    centreStrut: { x: 273, y1: 80, y2: 84, w: 2 }
  };

  // Precompute bamboo stalks
  function buildBamboo() {
    const left = [];
    const right = [];
    for (let x = 2; x < 14; x += 6) {
      for (let y = 149; y > 60; y -= 12) {
        left.push({ x: x + ((y * 3) % 3), y: y, hasLeaf: ((y * 7) % 5) === 0, leafDir: (y % 2) * 2 - 1 });
      }
    }
    for (let x = 306; x < 320; x += 6) {
      for (let y = 149; y > 60; y -= 12) {
        right.push({ x: x + ((y * 3) % 3), y: y, hasLeaf: ((y * 7) % 5) === 0, leafDir: (y % 2) * 2 - 1 });
      }
    }
    return { left, right };
  }
  const bamboo = buildBamboo();

  // Moon center and radius
  const MOON_CX = 160;
  const MOON_CY = 58;
  const MOON_R = 26;
  const MOON_R2 = MOON_R * MOON_R;

  // Colours
  const SKY_TOP = KC.hex('#0b0a1a');
  const SKY_BOTTOM = KC.hex('#2a1f45');
  const MOON_COLOR = KC.hex('#e8dcc0');
  const MOON_CRATER = KC.hex('#c8b8a0');
  const MOON_HALO = KC.hex('#f0e8d0');
  const MOUNTAIN_FAR = KC.hex('#241b3a');
  const MOUNTAIN_NEAR = KC.hex('#1a1430');
  const MOUNTAIN_FAR_RIM = KC.hex('#2f2550');
  const STRUCTURE = KC.hex('#120e22');
  const RIM_LIGHT = KC.hex('#3a3060');
  const BAMBOO_DARK = KC.hex('#14261e');
  const BAMBOO_LIGHT = KC.hex('#1d3a2a');
  const HAZE_COLOR = KC.hex('#2a1f45');
  const LANTERN_COLOR = KC.hex('#ff9a3c');
  const LANTERN_RIB = KC.hex('#cc7722');
  const PETAL_COLOR1 = KC.hex('#f4a6c8');
  const PETAL_COLOR2 = KC.hex('#d9799e');
  const HEAT_TINT = KC.hex('#ff5a36');

  KC.Background = {
    paintStatic: function (fb) {
      // 1. Sky gradient with bands and dithering
      const bandCount = 7;
      for (let y = 0; y < 150; y++) {
        const bandProgress = y / 149;
        const bandIndex = Math.floor(bandProgress * bandCount);
        const nextBandIndex = Math.min(bandIndex + 1, bandCount - 1);
        const bandStart = bandIndex / (bandCount - 1);
        const bandEnd = nextBandIndex / (bandCount - 1);
        const localT = (bandProgress - bandStart) / (bandEnd - bandStart);

        for (let x = 0; x < 320; x++) {
          const d = KC.dither(x, y);
          const t = KC.clamp(localT + (d - 0.5) * 0.15, 0, 1);
          const c = KC.mix(
            KC.mix(SKY_TOP, SKY_BOTTOM, bandIndex / (bandCount - 1)),
            KC.mix(SKY_TOP, SKY_BOTTOM, nextBandIndex / (bandCount - 1)),
            t
          );
          KC.pset(fb, x, y, c);
        }
      }

      // Stars in top half
      for (let i = 0; i < 40; i++) {
        const sx = (i * 97) % 320;
        const sy = (i * 53) % 75;
        const brightness = (i % 2 === 0) ? 1.0 : 0.6;
        const starColor = KC.shade(KC.hex('#ffffff'), brightness);
        KC.pset(fb, sx, sy, starColor);
        if ((i * 13) % 7 === 0) {
          KC.pset(fb, sx + 1, sy, starColor);
          KC.pset(fb, sx, sy + 1, starColor);
        }
      }

      // 2. Moon with halo, craters
      // Halo ring (1-2 px)
      for (let y = MOON_CY - MOON_R - 2; y <= MOON_CY + MOON_R + 2; y++) {
        for (let x = MOON_CX - MOON_R - 2; x <= MOON_CX + MOON_R + 2; x++) {
          const dx = x - MOON_CX;
          const dy = y - MOON_CY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > MOON_R && dist <= MOON_R + 2 && y < 150) {
            const alpha = (MOON_R + 2 - dist) / 2 * 0.3;
            KC.pblend(fb, x, y, MOON_HALO, alpha);
          }
        }
      }

      // Moon disc
      for (let y = MOON_CY - MOON_R; y <= MOON_CY + MOON_R; y++) {
        for (let x = MOON_CX - MOON_R; x <= MOON_CX + MOON_R; x++) {
          const dx = x - MOON_CX;
          const dy = y - MOON_CY;
          if (dx * dx + dy * dy <= MOON_R2 && y < 150) {
            KC.pset(fb, x, y, MOON_COLOR);
          }
        }
      }

      // Craters (2 darker blobs)
      const craters = [
        { cx: MOON_CX - 8, cy: MOON_CY - 5, r: 5 },
        { cx: MOON_CX + 6, cy: MOON_CY + 7, r: 4 }
      ];
      for (const cr of craters) {
        for (let y = cr.cy - cr.r; y <= cr.cy + cr.r; y++) {
          for (let x = cr.cx - cr.r; x <= cr.cx + cr.r; x++) {
            const dx = x - cr.cx;
            const dy = y - cr.cy;
            if (dx * dx + dy * dy <= cr.r * cr.r && y < 150) {
              const mdx = x - MOON_CX;
              const mdy = y - MOON_CY;
              if (mdx * mdx + mdy * mdy <= MOON_R2) {
                KC.pset(fb, x, y, MOON_CRATER);
              }
            }
          }
        }
      }

      // 3. Far mountains (back layer) - irregular ridgeline
      for (const m of mountains.far) {
        for (let yy = m.peakY; yy < m.baseY; yy++) {
          if (yy >= 150) continue;
          for (let xx = m.x; xx < m.x + 1; xx++) {
            if (xx < 0 || xx >= 320) continue;
            KC.pset(fb, xx, yy, MOUNTAIN_FAR);
          }
          // Rim light on far layer top edge where it faces moon (right side)
          if (yy === m.peakY && m.x > MOON_CX) {
            KC.pset(fb, m.x, yy, MOUNTAIN_FAR_RIM);
          }
        }
      }

      // Near mountains (front layer) - irregular ridgeline
      for (const m of mountains.near) {
        for (let yy = m.peakY; yy < m.baseY; yy++) {
          if (yy >= 150) continue;
          for (let xx = m.x; xx < m.x + 1; xx++) {
            if (xx < 0 || xx >= 320) continue;
            KC.pset(fb, xx, yy, MOUNTAIN_NEAR);
          }
        }
      }

      // 4. Pagoda roof (far left)
      for (const tier of pagoda) {
        // Wall block
        for (let yy = tier.y + tier.roofH; yy < tier.y + tier.h; yy++) {
          if (yy >= 150) continue;
          for (let xx = tier.x; xx < tier.x + tier.w; xx++) {
            KC.pset(fb, xx, yy, STRUCTURE);
          }
        }
        // Curved eaves (roof) - wider than walls, curves up at ends like a smile
        const roofLeft = tier.x - tier.eaveOverhang;
        const roofRight = tier.x + tier.w + tier.eaveOverhang;
        const roofCenterX = tier.x + tier.w / 2;
        const eaveBaseY = tier.eaveY;
        for (let xx = roofLeft; xx < roofRight; xx++) {
          const dx = xx - roofCenterX;
          const halfSpan = (roofRight - roofLeft) / 2;
          const norm = Math.abs(dx) / halfSpan;
          // Curve: sags in middle (0), flicks up at ends (2-3px)
          const curve = Math.floor(2.5 * (1 - norm) * norm * 4); // parabola peaking at ends
          const ey = eaveBaseY - curve;
          if (ey < 150 && ey >= 0) {
            // Roof thickness (3-4 px)
            for (let ry = 0; ry < tier.roofH; ry++) {
              if (ey - ry < 0) break;
              KC.pset(fb, xx, ey - ry, STRUCTURE);
            }
            // Rim light on right-hand edges and roof tops (moon is to the right)
            if (xx > MOON_CX && ry === 0) {
              KC.pset(fb, xx, ey, RIM_LIGHT);
            }
            // Right wall edge rim light
            if (xx === roofRight - 1) {
              for (let ry = 0; ry < tier.roofH; ry++) {
                if (ey - ry < 0) break;
                KC.pset(fb, xx, ey - ry, RIM_LIGHT);
              }
            }
          }
        }
        // Right wall rim light
        for (let yy = tier.y + tier.roofH; yy < tier.y + tier.h; yy++) {
          if (yy < 150) KC.pset(fb, tier.x + tier.w - 1, yy, RIM_LIGHT);
        }
      }

      // Finial spire on top tier
      const finial = pagoda.finial;
      for (let yy = finial.baseY - 1; yy >= finial.baseY - finial.h; yy--) {
        if (yy < 0) break;
        KC.pset(fb, finial.x, yy, STRUCTURE);
        // Rim light on right edge
        KC.pset(fb, finial.x + 1, yy, RIM_LIGHT);
      }
      // Two small rings on finial
      const ringY1 = finial.baseY - 2;
      const ringY2 = finial.baseY - 5;
      for (const ry of [ringY1, ringY2]) {
        if (ry >= 0) {
          KC.pset(fb, finial.x - 1, ry, STRUCTURE);
          KC.pset(fb, finial.x, ry, STRUCTURE);
          KC.pset(fb, finial.x + 1, ry, STRUCTURE);
          KC.pset(fb, finial.x + 2, ry, RIM_LIGHT);
        }
      }

      // Torii gate (right) - REMOVED curveTop dome arc
      // Two slightly tapered posts (3-4 px wide) from y=149 up to ~y=78
      for (const post of [torii.leftPost, torii.rightPost]) {
        for (let yy = post.y; yy < post.y + post.h; yy++) {
          if (yy >= 150) continue;
          // Taper: wider at bottom
          const taperProgress = (yy - post.y) / post.h;
          const w = Math.max(3, post.w - Math.floor(taperProgress * post.taper));
          const offset = Math.floor((post.w - w) / 2);
          for (let xx = post.x + offset; xx < post.x + offset + w; xx++) {
            KC.pset(fb, xx, yy, STRUCTURE);
          }
        }
        // Rim light on left-facing edges (moon is to the left)
        const faceMoon = post.x; // left edge
        for (let yy = post.y; yy < post.y + post.h; yy++) {
          if (yy < 150) KC.pset(fb, faceMoon, yy, RIM_LIGHT);
        }
      }

      // Lower beam (nuki, 2 px) at ~y=86 that pokes out 2 px past each post
      const nukiY = torii.nuki.y;
      const nukiLeft = torii.leftPost.x - torii.nuki.overhang;
      const nukiRight = torii.rightPost.x + torii.rightPost.w + torii.nuki.overhang;
      for (let yy = nukiY; yy < nukiY + torii.nuki.h; yy++) {
        if (yy >= 150) continue;
        for (let xx = nukiLeft; xx < nukiRight; xx++) {
          KC.pset(fb, xx, yy, STRUCTURE);
        }
      }
      // Rim light on nuki left edge (moon is to the left)
      for (let yy = nukiY; yy < nukiY + torii.nuki.h; yy++) {
        if (yy < 150) KC.pset(fb, nukiLeft, yy, RIM_LIGHT);
      }

      // Heavy top beam (kasagi, 3-4 px tall) at ~y=74
      const kasagiY = torii.kasagi.y;
      const kasagiLeft = torii.leftPost.x - torii.kasagi.overhang;
      const kasagiRight = torii.rightPost.x + torii.rightPost.w + torii.kasagi.overhang;
      const kasagiCenterX = (kasagiLeft + kasagiRight) / 2;
      for (let xx = kasagiLeft; xx < kasagiRight; xx++) {
        const dx = xx - kasagiCenterX;
        const halfSpan = (kasagiRight - kasagiLeft) / 2;
        const norm = Math.abs(dx) / halfSpan;
        // Ends curve up 2-3 px
        const curve = Math.floor(torii.kasagi.curveUp * (1 - norm) * norm * 4);
        for (let ry = 0; ry < torii.kasagi.h; ry++) {
          const y = kasagiY - curve + ry;
          if (y >= 0 && y < 150) {
            KC.pset(fb, xx, y, STRUCTURE);
          }
        }
        // Rim light on left-facing edges
        if (xx === kasagiLeft) {
          for (let ry = 0; ry < torii.kasagi.h; ry++) {
            const y = kasagiY - curve + ry;
            if (y >= 0 && y < 150) KC.pset(fb, xx, y, RIM_LIGHT);
          }
        }
        // Rim light on top of kasagi (ry === 0)
        if (xx > kasagiLeft && xx < kasagiRight - 1) {
          const y = kasagiY - curve;
          if (y >= 0 && y < 150) KC.pset(fb, xx, y, RIM_LIGHT);
        }
      }

      // Short centre strut between the two beams
      const strut = torii.centreStrut;
      for (let yy = strut.y1; yy <= strut.y2; yy++) {
        if (yy >= 150) continue;
        for (let xx = strut.x; xx < strut.x + strut.w; xx++) {
          KC.pset(fb, xx, yy, STRUCTURE);
        }
      }
      // Rim light on strut left edge
      for (let yy = strut.y1; yy <= strut.y2; yy++) {
        if (yy < 150) KC.pset(fb, strut.x, yy, RIM_LIGHT);
      }

      // 5. Bamboo stalks
      for (const side of [bamboo.left, bamboo.right]) {
        for (const seg of side) {
          if (seg.y >= 150) continue;
          const color = (seg.y % 24 < 12) ? BAMBOO_DARK : BAMBOO_LIGHT;
          // Stalk segment
          for (let yy = seg.y; yy > seg.y - 12 && yy >= 0; yy--) {
            if (yy < 150) KC.pset(fb, seg.x, yy, color);
          }
          // Node
          const nodeY = seg.y - 1;
          if (nodeY >= 0 && nodeY < 150) {
            KC.pset(fb, seg.x - 1, nodeY, color);
            KC.pset(fb, seg.x, nodeY, color);
            KC.pset(fb, seg.x + 1, nodeY, color);
          }
          // Leaf
          if (seg.hasLeaf && seg.y - 3 >= 0 && seg.y - 3 < 150) {
            const lx = seg.x + seg.leafDir * 3;
            if (lx >= 0 && lx < 320) {
              KC.pset(fb, lx, seg.y - 3, BAMBOO_LIGHT);
              KC.pset(fb, lx + seg.leafDir, seg.y - 4, BAMBOO_LIGHT);
            }
          }
        }
      }

      // 7. Ground-contact haze (rows 140-149 blended 25% toward HAZE_COLOR)
      for (let y = 140; y < 150; y++) {
        const t = (y - 140) / 9 * 0.25;
        for (let x = 0; x < 320; x++) {
          const i = y * fb.w + x;
          fb.px[i] = KC.mix(fb.px[i], HAZE_COLOR, t);
        }
      }
    },

    paintAnimated: function (fb, t, heat) {
      // 1. Two hanging paper lanterns
      const lanterns = [
        { baseX: 80, baseY: 72, stringX: 40 },
        { baseX: 240, baseY: 70, stringX: 272 }
      ];

      for (const ln of lanterns) {
        // Sway
        const sway = Math.sin(t * 0.7 + ln.baseX * 0.05) * 1;
        const lx = Math.floor(ln.baseX + sway);
        const ly = ln.baseY;

        // String (1px)
        for (let yy = ln.stringX > MOON_CX ? ly - 10 : ly - 12; yy < ly; yy++) {
          if (yy >= 0 && yy < 150) KC.pset(fb, lx, yy, STRUCTURE);
        }

        // Lantern body (7x9)
        const flicker = Math.sin(t * 8 + ln.baseX) * 0.15 + Math.sin(t * 13 + ln.baseX * 2) * 0.08;
        const brightness = 1.0 + flicker;
        const bodyColor = KC.shade(LANTERN_COLOR, brightness);

        for (let yy = ly; yy < ly + 9; yy++) {
          if (yy >= 150) continue;
          for (let xx = lx - 3; xx <= lx + 3; xx++) {
            if (xx < 0 || xx >= 320) continue;
            KC.pset(fb, xx, yy, bodyColor);
          }
        }

        // Ribs (darker vertical lines)
        for (let yy = ly; yy < ly + 9; yy++) {
          if (yy >= 150) continue;
          KC.pset(fb, lx - 3, yy, LANTERN_RIB);
          KC.pset(fb, lx + 3, yy, LANTERN_RIB);
          if (yy % 3 === 0) {
            KC.pset(fb, lx, yy, LANTERN_RIB);
          }
        }

        // Additive glow
        const glowRadius = 10;
        for (let gy = -glowRadius; gy <= glowRadius; gy++) {
          const py = ly + 4 + gy;
          if (py < 0 || py >= 150) continue;
          for (let gx = -glowRadius; gx <= glowRadius; gx++) {
            const px = lx + gx;
            if (px < 0 || px >= 320) continue;
            const dist = Math.sqrt(gx * gx + gy * gy);
            if (dist <= glowRadius) {
              const falloff = (glowRadius - dist) / glowRadius;
              const intensity = Math.floor(falloff * 40 * (1 + flicker));
              if (intensity > 0) {
                KC.padd(fb, px, py, intensity, intensity >> 1, 0);
              }
            }
          }
        }
      }

      // 2. Drifting cherry-blossom petals
      for (const p of petals) {
        const px = Math.floor((p.x + t * p.speedX * 20) % 320);
        const py = Math.floor((p.y + t * p.speedY * 20 + Math.sin(t * 2 + p.wobblePhase) * p.wobbleAmp) % 150);
        const wrappedX = px < 0 ? px + 320 : px;
        const wrappedY = py < 0 ? py + 150 : py;
        if (wrappedY < 150) {
          KC.pset(fb, wrappedX, wrappedY, p.color);
          if (p.size === 2) {
            if (wrappedX + 1 < 320) KC.pset(fb, wrappedX + 1, wrappedY, p.color);
            if (wrappedY + 1 < 150) KC.pset(fb, wrappedX, wrappedY + 1, p.color);
          }
        }
      }

      // 3. Heat effect on moon
      if (heat > 0) {
        const tintStrength = heat * 0.45;
        const glowStrength = heat * 0.3;

        // Tint moon pixels
        for (let y = MOON_CY - MOON_R; y <= MOON_CY + MOON_R; y++) {
          if (y >= 150) continue;
          for (let x = MOON_CX - MOON_R; x <= MOON_CX + MOON_R; x++) {
            const dx = x - MOON_CX;
            const dy = y - MOON_CY;
            if (dx * dx + dy * dy <= MOON_R2) {
              const i = y * fb.w + x;
              fb.px[i] = KC.mix(fb.px[i], HEAT_TINT, tintStrength);
            }
          }
        }

        // Red glow ring around moon
        const glowR = MOON_R + 4;
        for (let y = MOON_CY - glowR; y <= MOON_CY + glowR; y++) {
          if (y < 0 || y >= 150) continue;
          for (let x = MOON_CX - glowR; x <= MOON_CX + glowR; x++) {
            if (x < 0 || x >= 320) continue;
            const dx = x - MOON_CX;
            const dy = y - MOON_CY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > MOON_R && dist <= glowR) {
              const falloff = (glowR - dist) / (glowR - MOON_R);
              const intensity = Math.floor(falloff * glowStrength * 60);
              if (intensity > 0) {
                KC.padd(fb, x, y, intensity, 0, 0);
              }
            }
          }
        }
      }
    },

    // ---- PARALLAX -------------------------------------------------------------
    paintParallax: (function () {
      // Layer strip cache: built on first call
      let strips = null;
      // Sky strip cache for alt > 0 (keyed by integer altitude)
      let skyStripCache = {};

      // Deterministic RNG for strip generation
      let stripSeed = 0x9e3779b9;
      function stripRand() {
        stripSeed = (stripSeed * 1664525 + 1013904223) >>> 0;
        return stripSeed / 0x100000000;
      }

      // Wrapping value noise 1D for seamless strips
      function wrapNoise1D(x, period, seed) {
        let s = seed;
        function r() {
          s = (s * 1664525 + 1013904223) >>> 0;
          return s / 0x100000000;
        }
        // Build lattice values for this period
        const n = period + 1;
        const lat = new Array(n);
        for (let k = 0; k < n; k++) lat[k] = r();
        lat[period] = lat[0]; // wrap
        const i = Math.floor(x);
        const f = x - i;
        const a = lat[i % period];
        const b = lat[(i + 1) % period];
        const t = f * f * (3 - 2 * f);
        return a + (b - a) * t;
      }

      // Build ridgeline that wraps at period
      function buildWrappingRidgeline(period, baseY, heightRange, octaves, persistence, seed) {
        const points = new Array(period + 1);
        let mSeed = seed;
        function mRand() {
          mSeed = (mSeed * 1664525 + 1013904223) >>> 0;
          return mSeed / 0x100000000;
        }

        let wave = 64, amp = 1, total = 0;
        for (let i = 0; i <= period; i++) points[i] = 0;
        for (let o = 0; o < octaves; o++) {
          const n = Math.ceil(period / wave) + 2;
          const lat = [];
          for (let k = 0; k < n; k++) lat.push(mRand());
          lat[n - 1] = lat[0]; // wrap
          for (let i = 0; i <= period; i++) {
            const u = i / wave, k = Math.floor(u), f = u - k;
            const t = f * f * (3 - 2 * f);
            let v = lat[k % n] + (lat[(k + 1) % n] - lat[k % n]) * t;
            if (o === 0) v = 1 - Math.abs(2 * v - 1);
            points[i] += v * amp;
          }
          total += amp;
          wave /= 2.3;
          amp *= persistence;
        }
        for (let i = 0; i <= period; i++) points[i] = baseY + heightRange / 2 - (points[i] / total) * heightRange;
        points[period] = points[0]; // wrap seamlessly
        return points;
      }

      // Build a strip: Uint32Array of size period * height, 0 = transparent
      function buildStrip(period, height, drawFn) {
        const strip = new Uint32Array(period * height);
        const tempFb = { w: period, h: height, px: strip };
        drawFn(tempFb);
        return strip;
      }

      // Copy strip column into framebuffer at (fbX, fbY) with wrapping and vertical offset
      function copyStripColumn(fb, strip, period, stripH, fbX, fbY, scrollX, factor, vertOffset) {
        const srcX = ((fbX + Math.floor(scrollX * factor)) % period + period) % period;
        for (let y = 0; y < stripH; y++) {
          const c = strip[y * period + srcX];
          if (c !== 0) {
            const fy = fbY + y + vertOffset;
            if (fy >= 0 && fy < fb.h) {
              fb.px[fy * fb.w + fbX] = c;
            }
          }
        }
      }

      // Pre-render cloud strips and wisps - store cloud data for fast rendering
      function buildCloudStrips() {
        // Far cloud deck: period 800, ~70px tall, light #c8c0ec, mid #9a90cc, shadow #6a6098
        const farCloudPeriod = 800;
        const farCloudHeight = 70;
        const farCloud = buildStrip(farCloudPeriod, farCloudHeight, (fbf) => {
          const LIGHT = KC.hex('#c8c0ec');
          const MID = KC.hex('#9a90cc');
          const SHADOW = KC.hex('#6a6098');
          for (let x = 0; x < farCloudPeriod; x++) {
            let n1 = wrapNoise1D(x * 0.02, farCloudPeriod, 0xcafebabe);
            let n2 = wrapNoise1D(x * 0.05, farCloudPeriod, 0xdeadbeef);
            let n3 = wrapNoise1D(x * 0.1, farCloudPeriod, 0x12345678);
            const noise = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
            
            const topY = Math.floor(10 + noise * 25);
            const bottomY = Math.floor(topY + 30 + noise * 15);
            
            for (let yy = topY; yy < bottomY && yy < farCloudHeight; yy++) {
              const depth = (yy - topY) / Math.max(1, bottomY - topY);
              const edgeDither = KC.dither(x, yy);
              let alpha = 1 - depth * 0.5;
              if (yy - topY < 3) alpha *= (yy - topY + 1) / 3 * 0.7 + 0.3;
              if (bottomY - yy < 3) alpha *= (bottomY - yy) / 3 * 0.7 + 0.3;
              if ((yy === topY || yy === bottomY - 1) && edgeDither > 0.6) alpha *= 0.5;
              
              let c;
              if (depth < 0.3) c = LIGHT;
              else if (depth < 0.6) c = MID;
              else c = SHADOW;
              
              if (alpha < 1) {
                const existing = fbf.px[yy * farCloudPeriod + x];
                if (existing !== 0) c = KC.mix(existing, c, alpha);
              }
              fbf.px[yy * farCloudPeriod + x] = c;
            }
          }
        });

        // Near cloud deck: period 600, ~70px tall
        const nearCloudPeriod = 600;
        const nearCloudHeight = 70;
        const nearCloud = buildStrip(nearCloudPeriod, nearCloudHeight, (fbf) => {
          const LIGHT = KC.hex('#c8c0ec');
          const MID = KC.hex('#9a90cc');
          const SHADOW = KC.hex('#6a6098');
          for (let x = 0; x < nearCloudPeriod; x++) {
            let n1 = wrapNoise1D(x * 0.025, nearCloudPeriod, 0xfacefeed);
            let n2 = wrapNoise1D(x * 0.06, nearCloudPeriod, 0xbadf00d);
            let n3 = wrapNoise1D(x * 0.12, nearCloudPeriod, 0x8badf00d);
            const noise = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
            
            const topY = Math.floor(10 + noise * 25);
            const bottomY = Math.floor(topY + 30 + noise * 15);
            
            for (let yy = topY; yy < bottomY && yy < nearCloudHeight; yy++) {
              const depth = (yy - topY) / Math.max(1, bottomY - topY);
              const edgeDither = KC.dither(x, yy);
              let alpha = 1 - depth * 0.5;
              if (yy - topY < 3) alpha *= (yy - topY + 1) / 3 * 0.7 + 0.3;
              if (bottomY - yy < 3) alpha *= (bottomY - yy) / 3 * 0.7 + 0.3;
              if ((yy === topY || yy === bottomY - 1) && edgeDither > 0.6) alpha *= 0.5;
              
              let c;
              if (depth < 0.3) c = LIGHT;
              else if (depth < 0.6) c = MID;
              else c = SHADOW;
              
              if (alpha < 1) {
                const existing = fbf.px[yy * nearCloudPeriod + x];
                if (existing !== 0) c = KC.mix(existing, c, alpha);
              }
              fbf.px[yy * nearCloudPeriod + x] = c;
            }
          }
        });

        // Thin horizontal wisps for alt 400-2200 - store as list of wisp segments for fast rendering
        const wisps = [];
        const WISP_COLOR = KC.hex('#9a90cc');
        for (let i = 0; i < 12; i++) {
          const wx = (i * 53) % 640;
          const wy = 20 + (i * 13) % 140;
          const len = 20 + (i * 7) % 41; // 20-60 px
          const h = 1 + (i % 2); // 1-2 px tall
          wisps.push({ x: wx, y: wy, len, h, color: WISP_COLOR });
        }

        return { 
          farCloud, farCloudPeriod, farCloudHeight,
          nearCloud, nearCloudPeriod, nearCloudHeight,
          wisps, wispPeriod: 640
        };
      }

      // Pre-render star field - store star positions for fast rendering
      function buildStarField() {
        const starPeriod = 320;
        const starHeight = 180;
        const stars = [];
        const STAR_COLORS = [
          KC.hex('#ffffff'),
          KC.hex('#cfe8ff'),
          KC.hex('#ffe8c0')
        ];
        // ~140 stars, some 2px crosses
        for (let i = 0; i < 140; i++) {
          const sx = (i * 197) % starPeriod;
          const sy = (i * 131) % starHeight;
          const color = STAR_COLORS[i % 3];
          const isCross = (i * 17) % 11 === 0;
          stars.push({ x: sx, y: sy, color, isCross });
        }
        return { stars, starPeriod, starHeight };
      }

      // Initialize strips
      function initStrips() {
        strips = {};

        // Layer 1: Sky + stars + moon (base, no heat) - factor 0, period 320
        const skyPeriod = 320;
        const skyHeight = 150;
        strips.sky = buildStrip(skyPeriod, skyHeight, (fbf) => {
          const SKY_TOP = KC.hex('#0b0a1a');
          const SKY_BOTTOM = KC.hex('#2a1f45');
          const MOON_COLOR = KC.hex('#e8dcc0');
          const MOON_CRATER = KC.hex('#c8b8a0');
          const MOON_HALO = KC.hex('#f0e8d0');
          const MOON_CX = 160;
          const MOON_CY = 58;
          const MOON_R = 26;
          const MOON_R2 = MOON_R * MOON_R;

          // Sky gradient with bands and dithering
          const bandCount = 7;
          for (let y = 0; y < skyHeight; y++) {
            const bandProgress = y / 149;
            const bandIndex = Math.floor(bandProgress * bandCount);
            const nextBandIndex = Math.min(bandIndex + 1, bandCount - 1);
            const bandStart = bandIndex / (bandCount - 1);
            const bandEnd = nextBandIndex / (bandCount - 1);
            const localT = (bandProgress - bandStart) / (bandEnd - bandStart);
            for (let x = 0; x < skyPeriod; x++) {
              const d = KC.dither(x, y);
              const t2 = KC.clamp(localT + (d - 0.5) * 0.15, 0, 1);
              const c = KC.mix(
                KC.mix(SKY_TOP, SKY_BOTTOM, bandIndex / (bandCount - 1)),
                KC.mix(SKY_TOP, SKY_BOTTOM, nextBandIndex / (bandCount - 1)),
                t2
              );
              fbf.px[y * skyPeriod + x] = c;
            }
          }

          // Stars in top half
          for (let i = 0; i < 40; i++) {
            const sx = (i * 97) % skyPeriod;
            const sy = (i * 53) % 75;
            const brightness = (i % 2 === 0) ? 1.0 : 0.6;
            const starColor = KC.shade(KC.hex('#ffffff'), brightness);
            fbf.px[sy * skyPeriod + sx] = starColor;
            if ((i * 13) % 7 === 0) {
              if (sx + 1 < skyPeriod) fbf.px[sy * skyPeriod + sx + 1] = starColor;
              if (sy + 1 < skyHeight) fbf.px[(sy + 1) * skyPeriod + sx] = starColor;
            }
          }

          // Moon with halo
          for (let y = MOON_CY - MOON_R - 2; y <= MOON_CY + MOON_R + 2; y++) {
            for (let x = MOON_CX - MOON_R - 2; x <= MOON_CX + MOON_R + 2; x++) {
              if (x < 0 || x >= skyPeriod || y < 0 || y >= skyHeight) continue;
              const dx = x - MOON_CX;
              const dy = y - MOON_CY;
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist > MOON_R && dist <= MOON_R + 2) {
                const alpha = (MOON_R + 2 - dist) / 2 * 0.3;
                const i = y * skyPeriod + x;
                fbf.px[i] = KC.mix(fbf.px[i], MOON_HALO, alpha);
              }
            }
          }

          // Moon disc
          for (let y = MOON_CY - MOON_R; y <= MOON_CY + MOON_R; y++) {
            for (let x = MOON_CX - MOON_R; x <= MOON_CX + MOON_R; x++) {
              if (x < 0 || x >= skyPeriod || y < 0 || y >= skyHeight) continue;
              const dx = x - MOON_CX;
              const dy = y - MOON_CY;
              if (dx * dx + dy * dy <= MOON_R2) {
                fbf.px[y * skyPeriod + x] = MOON_COLOR;
              }
            }
          }

          // Craters
          const craters = [
            { cx: MOON_CX - 8, cy: MOON_CY - 5, r: 5 },
            { cx: MOON_CX + 6, cy: MOON_CY + 7, r: 4 }
          ];
          for (const cr of craters) {
            for (let y = cr.cy - cr.r; y <= cr.cy + cr.r; y++) {
              for (let x = cr.cx - cr.r; x <= cr.cx + cr.r; x++) {
                if (x < 0 || x >= skyPeriod || y < 0 || y >= skyHeight) continue;
                const dx = x - cr.cx;
                const dy = y - cr.cy;
                if (dx * dx + dy * dy <= cr.r * cr.r) {
                  const mdx = x - MOON_CX;
                  const mdy = y - MOON_CY;
                  if (mdx * mdx + mdy * mdy <= MOON_R2) {
                    fbf.px[y * skyPeriod + x] = MOON_CRATER;
                  }
                }
              }
            }
          }
        });

        // Layer 2: Far mountains - factor 0.06, period 640, peaks y 90..118
        const farPeriod = 640;
        const farHeight = 180;
        const farHeights = buildWrappingRidgeline(farPeriod, 104, 28, 4, 0.5, 0x11111111);
        strips.far = buildStrip(farPeriod, farHeight, (fbf) => {
          const MOUNTAIN_FAR = KC.hex('#241b3a');
          const MOUNTAIN_FAR_RIM = KC.hex('#2f2550');
          for (let x = 0; x < farPeriod; x++) {
            const h1 = Math.floor(farHeights[x]);
            const h2 = Math.floor(farHeights[x + 1]);
            const peakY = Math.min(h1, h2);
            const baseY = 150;
            for (let yy = peakY; yy < baseY; yy++) {
              if (yy < 0 || yy >= farHeight) continue;
              fbf.px[yy * farPeriod + x] = MOUNTAIN_FAR;
            }
            // Rim light on right-facing edges
            if (peakY < baseY && x > 320) { // arbitrary, moon is at x=160
              if (peakY >= 0 && peakY < farHeight) fbf.px[peakY * farPeriod + x] = MOUNTAIN_FAR_RIM;
            }
          }
        });

        // Layer 3: Near mountains - factor 0.12, period 560, peaks y 108..128
        const nearPeriod = 560;
        const nearHeight = 180;
        const nearHeights = buildWrappingRidgeline(nearPeriod, 118, 20, 4, 0.5, 0x22222222);
        strips.near = buildStrip(nearPeriod, nearHeight, (fbf) => {
          const MOUNTAIN_NEAR = KC.hex('#1a1430');
          for (let x = 0; x < nearPeriod; x++) {
            const h1 = Math.floor(nearHeights[x]);
            const h2 = Math.floor(nearHeights[x + 1]);
            const peakY = Math.min(h1, h2);
            const baseY = 150;
            for (let yy = peakY; yy < baseY; yy++) {
              if (yy < 0 || yy >= nearHeight) continue;
              fbf.px[yy * nearPeriod + x] = MOUNTAIN_NEAR;
            }
          }
        });

        // Layer 4: Town silhouettes - factor 0.28, period 720
        const townPeriod = 720;
        const townHeight = 180;
        strips.town = buildStrip(townPeriod, townHeight, (fbf) => {
          const STRUCTURE = KC.hex('#120e22');
          const RIM_LIGHT = KC.hex('#3a3060');
          const WINDOW_COLOR = KC.hex('#ffb050');
          const LANTERN_COLOR = KC.hex('#ff9a3c');

          // Build several buildings across the period
          const buildings = [];
          let bx = 20;
          const buildingTypes = ['roof', 'pagoda', 'torii', 'watchtower'];
          while (bx < townPeriod - 60) {
            const type = buildingTypes[Math.floor(stripRand() * buildingTypes.length)];
            if (type === 'roof') {
              const w = 40 + Math.floor(stripRand() * 30);
              const h = 30 + Math.floor(stripRand() * 25);
              const baseY = 150;
              const roofH = 10;
              buildings.push({ type: 'roof', x: bx, w, h, baseY, roofH });
              bx += w + 5 + Math.floor(stripRand() * 15);
            } else if (type === 'pagoda') {
              const tiers = 3;
              const baseW = 50;
              const baseH = 60;
              const baseY = 150;
              buildings.push({ type: 'pagoda', x: bx, w: baseW, h: baseH, baseY, tiers });
              bx += baseW + 10 + Math.floor(stripRand() * 20);
            } else if (type === 'torii') {
              const w = 50;
              const h = 70;
              const baseY = 150;
              buildings.push({ type: 'torii', x: bx, w, h, baseY });
              bx += w + 15 + Math.floor(stripRand() * 20);
            } else if (type === 'watchtower') {
              const w = 24;
              const h = 50 + Math.floor(stripRand() * 30);
              const baseY = 150;
              buildings.push({ type: 'watchtower', x: bx, w, h, baseY });
              bx += w + 10 + Math.floor(stripRand() * 15);
            }
          }

          // Draw buildings
          for (const b of buildings) {
            if (b.type === 'roof') {
              // Wall
              for (let yy = b.baseY - b.h + b.roofH; yy < b.baseY; yy++) {
                for (let xx = b.x; xx < b.x + b.w; xx++) {
                  if (xx >= 0 && xx < townPeriod && yy >= 0 && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
              // Curved roof
              const roofLeft = b.x - 6;
              const roofRight = b.x + b.w + 6;
              const roofCenterX = b.x + b.w / 2;
              const eaveBaseY = b.baseY - b.h;
              for (let xx = roofLeft; xx < roofRight; xx++) {
                const dx = xx - roofCenterX;
                const halfSpan = (roofRight - roofLeft) / 2;
                const norm = Math.abs(dx) / halfSpan;
                const curve = Math.floor(3 * (1 - norm) * norm * 4);
                const ey = eaveBaseY - curve;
                for (let ry = 0; ry < b.roofH; ry++) {
                  const yy = ey - ry;
                  if (yy < 0) break;
                  if (xx >= 0 && xx < townPeriod && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
                // Rim light on right edge
                if (xx === roofRight - 1) {
                  for (let ry = 0; ry < b.roofH; ry++) {
                    const yy = ey - ry;
                    if (yy >= 0 && yy < townHeight && xx >= 0 && xx < townPeriod) {
                      fbf.px[yy * townPeriod + xx] = RIM_LIGHT;
                    }
                  }
                }
              }
              // Right wall rim
              for (let yy = b.baseY - b.h + b.roofH; yy < b.baseY; yy++) {
                if (yy >= 0 && yy < townHeight && b.x + b.w - 1 < townPeriod) {
                  fbf.px[yy * townPeriod + (b.x + b.w - 1)] = RIM_LIGHT;
                }
              }
              // Windows
              for (let wx = b.x + 4; wx < b.x + b.w - 4; wx += 8) {
                for (let wy = b.baseY - b.h + b.roofH + 4; wy < b.baseY - 4; wy += 10) {
                  if (wx >= 0 && wx < townPeriod && wy >= 0 && wy + 1 < townHeight) {
                    fbf.px[wy * townPeriod + wx] = WINDOW_COLOR;
                    fbf.px[(wy + 1) * townPeriod + wx] = WINDOW_COLOR;
                  }
                }
              }
            } else if (b.type === 'pagoda') {
              let tierBaseY = b.baseY;
              let tierW = b.w;
              let tierX = b.x;
              for (let t = 0; t < b.tiers; t++) {
                const tierH = 20;
                const wallH = 12;
                const roofH = 8;
                const eaveOverhang = 6;
                // Wall
                for (let yy = tierBaseY - tierH + roofH; yy < tierBaseY; yy++) {
                  for (let xx = tierX; xx < tierX + tierW; xx++) {
                    if (xx >= 0 && xx < townPeriod && yy >= 0 && yy < townHeight) {
                      fbf.px[yy * townPeriod + xx] = STRUCTURE;
                    }
                  }
                }
                // Roof
                const roofLeft = tierX - eaveOverhang;
                const roofRight = tierX + tierW + eaveOverhang;
                const roofCenterX = tierX + tierW / 2;
                const eaveBaseY = tierBaseY - wallH;
                for (let xx = roofLeft; xx < roofRight; xx++) {
                  const dx = xx - roofCenterX;
                  const halfSpan = (roofRight - roofLeft) / 2;
                  const norm = Math.abs(dx) / halfSpan;
                  const curve = Math.floor(2.5 * (1 - norm) * norm * 4);
                  const ey = eaveBaseY - curve;
                  for (let ry = 0; ry < roofH; ry++) {
                    const yy = ey - ry;
                    if (yy < 0) break;
                    if (xx >= 0 && xx < townPeriod && yy < townHeight) {
                      fbf.px[yy * townPeriod + xx] = STRUCTURE;
                    }
                  }
                  if (xx === roofRight - 1) {
                    for (let ry = 0; ry < roofH; ry++) {
                      const yy = ey - ry;
                      if (yy >= 0 && yy < townHeight && xx >= 0 && xx < townPeriod) {
                        fbf.px[yy * townPeriod + xx] = RIM_LIGHT;
                      }
                    }
                  }
                }
                for (let yy = tierBaseY - tierH + roofH; yy < tierBaseY; yy++) {
                  if (yy >= 0 && yy < townHeight && tierX + tierW - 1 < townPeriod) {
                    fbf.px[yy * townPeriod + (tierX + tierW - 1)] = RIM_LIGHT;
                  }
                }
                tierBaseY -= tierH - 2;
                tierW -= 12;
                tierX += 6;
              }
            } else if (b.type === 'torii') {
              // Left post
              for (let yy = b.baseY - b.h; yy < b.baseY; yy++) {
                const taperProgress = (yy - (b.baseY - b.h)) / b.h;
                const w = Math.max(3, 4 - Math.floor(taperProgress));
                const offset = Math.floor((4 - w) / 2);
                for (let xx = b.x + offset; xx < b.x + offset + w; xx++) {
                  if (xx >= 0 && xx < townPeriod && yy >= 0 && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
              // Right post
              const rightX = b.x + b.w - 4;
              for (let yy = b.baseY - b.h; yy < b.baseY; yy++) {
                const taperProgress = (yy - (b.baseY - b.h)) / b.h;
                const w = Math.max(3, 4 - Math.floor(taperProgress));
                const offset = Math.floor((4 - w) / 2);
                for (let xx = rightX + offset; xx < rightX + offset + w; xx++) {
                  if (xx >= 0 && xx < townPeriod && yy >= 0 && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
              // Nuki
              const nukiY = b.baseY - 64;
              for (let yy = nukiY; yy < nukiY + 2; yy++) {
                for (let xx = b.x - 2; xx < b.x + b.w + 2; xx++) {
                  if (xx >= 0 && xx < townPeriod && yy >= 0 && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
              // Kasagi
              const kasagiY = b.baseY - 76;
              for (let xx = b.x - 6; xx < b.x + b.w + 6; xx++) {
                const dx = xx - (b.x + b.w / 2);
                const halfSpan = (b.w + 12) / 2;
                const norm = Math.abs(dx) / halfSpan;
                const curve = Math.floor(3 * (1 - norm) * norm * 4);
                for (let ry = 0; ry < 4; ry++) {
                  const yy = kasagiY - curve + ry;
                  if (yy >= 0 && yy < townHeight && xx >= 0 && xx < townPeriod) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
            } else if (b.type === 'watchtower') {
              // Tower body
              for (let yy = b.baseY - b.h; yy < b.baseY; yy++) {
                for (let xx = b.x; xx < b.x + b.w; xx++) {
                  if (xx >= 0 && xx < townPeriod && yy >= 0 && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
              // Roof
              const roofLeft = b.x - 4;
              const roofRight = b.x + b.w + 4;
              const roofCenterX = b.x + b.w / 2;
              const eaveBaseY = b.baseY - b.h;
              for (let xx = roofLeft; xx < roofRight; xx++) {
                const dx = xx - roofCenterX;
                const halfSpan = (roofRight - roofLeft) / 2;
                const norm = Math.abs(dx) / halfSpan;
                const curve = Math.floor(3 * (1 - norm) * norm * 4);
                const ey = eaveBaseY - curve;
                for (let ry = 0; ry < 8; ry++) {
                  const yy = ey - ry;
                  if (yy < 0) break;
                  if (xx >= 0 && xx < townPeriod && yy < townHeight) {
                    fbf.px[yy * townPeriod + xx] = STRUCTURE;
                  }
                }
              }
            }
          }

          // Lantern strings between buildings (simplified: draw at fixed intervals)
          for (let lx = 50; lx < townPeriod; lx += 80) {
            const stringY = 100;
            for (let xx = lx; xx < lx + 60 && xx < townPeriod; xx++) {
              if (xx >= 0 && stringY >= 0 && stringY < townHeight) {
                fbf.px[stringY * townPeriod + xx] = STRUCTURE;
              }
              // Lantern dot every ~10px
              if ((xx - lx) % 10 === 0) {
                if (xx >= 0 && xx < townPeriod && stringY + 1 < townHeight) {
                  fbf.px[(stringY + 1) * townPeriod + xx] = LANTERN_COLOR;
                }
              }
            }
          }
        });

        // Layer 5: Abyss gradient + fog - fog factor 0.5
        const abyssHeight = 30; // rows 150-179
        const fogPeriod = 640;
        strips.abyss = buildStrip(fogPeriod, abyssHeight, (fbf) => {
          const ABYSS_TOP = KC.hex('#1a1430');
          const ABYSS_BOTTOM = KC.hex('#07050d');
          const FOG_COLOR = KC.hex('#2a2040');
          for (let x = 0; x < fogPeriod; x++) {
            for (let yy = 0; yy < abyssHeight; yy++) {
              const t = yy / (abyssHeight - 1);
              let c = KC.mix(ABYSS_TOP, ABYSS_BOTTOM, t);
              // Add dithered fog band
              const fogNoise = wrapNoise1D(x * 0.02 + yy * 0.1, fogPeriod, 0x33333333);
              if (fogNoise > 0.7) {
                const fogAlpha = (fogNoise - 0.7) / 0.3 * 0.4;
                c = KC.mix(c, FOG_COLOR, fogAlpha);
              }
              fbf.px[yy * fogPeriod + x] = c;
            }
          }
        });
        strips.abyssPeriod = fogPeriod;

        // Layer 6: Cherry blossom petals - factor 0.8, 18 petals
        const PARALLAX_PETAL_COUNT = 18;
        strips.petals = [];

        // Layer 7: Far floating islands - factor 0.18, period 960, height 80
        const farIslesPeriod = 960;
        const farIslesHeight = 80;
        strips.farIslesPeriod = farIslesPeriod;
        strips.farIslesHeight = farIslesHeight;
        strips.farIsles = buildStrip(farIslesPeriod, farIslesHeight, (fbf) => {
          // (manager redraw) hazy far islands: flat grassy rim with tiny trees standing ON it, a lit band under the
          // rim, a rocky cone whose sides walk inward smoothly (no per-row jitter), roots hanging from the real bottom.
          const RIM = KC.hex('#7f98a8'), LIT = KC.hex('#5a5a8c'), BODY = KC.hex('#4c4a7c'), LOW = KC.hex('#403e70');
          const EDGE = KC.hex('#363462'), CROWN = KC.hex('#5f7a90'), CROWN_D = KC.hex('#4f6a80');
          let sd = 90210;
          const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
          const put = (x, y, c) => { x = ((x % farIslesPeriod) + farIslesPeriod) % farIslesPeriod; if (y >= 0 && y < farIslesHeight) fbf.px[y * farIslesPeriod + x] = c; };
          const islandCount = 6, spacing = farIslesPeriod / islandCount;
          for (let i = 0; i < islandCount; i++) {
            const w = 24 + Math.floor(rnd() * 37);                       // 24-60 wide
            const x0 = Math.floor(i * spacing + rnd() * (spacing - w - 8)) + 4;
            const top = 12 + Math.floor(rnd() * 32);                     // 12-43
            const h = Math.min(farIslesHeight - top - 8, Math.round(w * (0.45 + rnd() * 0.25)));  // cone depth
            // side profiles: inset grows like (r/h)^0.8 of the half width, plus a slow random walk (+-1 px)
            let wl = 0, wr = 0;
            const bottom = [];                                          // lowest body row per column (for roots)
            for (let r = 0; r <= h; r++) {
              if (r > 1 && rnd() < 0.4) wl = Math.max(-2, Math.min(2, wl + (rnd() < 0.5 ? -1 : 1)));
              if (r > 1 && rnd() < 0.4) wr = Math.max(-2, Math.min(2, wr + (rnd() < 0.5 ? -1 : 1)));
              const inset = Math.floor(Math.pow(r / h, 1.35) * (w / 2 - 1));   // a round earthy belly, then the point
              const l = x0 + inset + wl, rr = x0 + w - 1 - inset + wr;
              if (l > rr) break;
              const y = top + r;
              for (let x = l; x <= rr; x++) {
                let c = r === 0 ? RIM : r < 3 ? LIT : r < h * 0.6 ? BODY : LOW;
                if (r > 0 && (x === l || x === rr)) c = EDGE;            // dark rim on the cone sides
                put(x, y, c);
                bottom[x - x0] = y;
              }
            }
            // 2-4 roots hanging from the real underside
            for (let k = 0, n = 2 + Math.floor(rnd() * 3); k < n; k++) {
              const cx = Math.floor(w * (0.25 + rnd() * 0.5)), by = bottom[cx];
              if (by === undefined) continue;
              const len = 2 + Math.floor(rnd() * 5);
              for (let s = 1; s <= len; s++) put(x0 + cx + (s > 3 && k % 2 ? 1 : 0), by + s, EDGE);
            }
            // tiny trees standing on the rim (trunk 2 px, 3x3 crown above it) on half of the islands
            if (rnd() < 0.5) {
              for (let k = 0, n = 1 + Math.floor(rnd() * 2); k < n; k++) {
                const tx = x0 + 3 + Math.floor(rnd() * (w - 6));
                put(tx, top - 1, EDGE); put(tx, top - 2, EDGE);
                for (let cy = 0; cy < 3; cy++) for (let cx = -1; cx <= 1; cx++) {
                  if (cy === 0 && cx !== 0) continue;                    // rounded crown top
                  put(tx + cx, top - 5 + cy, cy === 2 || cx === 1 ? CROWN_D : CROWN);
                }
              }
            }
          }
        });
        for (let i = 0; i < PARALLAX_PETAL_COUNT; i++) {
          const seed = i * 137.5;
          strips.petals.push({
            x: (seed * 2.3) % 320,
            y: (seed * 1.7) % 180,
            speedX: 0.3 + (seed * 0.01) % 0.4,
            speedY: 0.15 + (seed * 0.007) % 0.15,
            wobblePhase: seed * 0.1,
            wobbleAmp: 1 + (seed * 0.3) % 3,
            size: 1 + ((seed * 7) % 2),
            color: (i % 2 === 0) ? KC.hex('#f4a6c8') : KC.hex('#d9799e')
          });
        }

        // Cloud strips (pre-rendered)
        const clouds = buildCloudStrips();
        strips.farCloud = clouds.farCloud;
        strips.farCloudPeriod = clouds.farCloudPeriod;
        strips.farCloudHeight = clouds.farCloudHeight;
        strips.nearCloud = clouds.nearCloud;
        strips.nearCloudPeriod = clouds.nearCloudPeriod;
        strips.nearCloudHeight = clouds.nearCloudHeight;
        strips.wisps = clouds.wisps; // array of {x, y, len, h, color}
        strips.wispPeriod = clouds.wispPeriod;

        // Star field
        const starField = buildStarField();
        strips.stars = starField.stars; // array of {x, y, color, isCross}
        strips.starPeriod = starField.starPeriod;
        strips.starHeight = starField.starHeight;
      }

      // Sky gradient anchors for altitude
      // Returns [topColor, bottomColor] for given alt
      function getSkyGradientAnchors(alt) {
        // alt 1000: #2a2a6a -> #5a5aa0 (violet cloud sky)
        // alt 2000: #10103a -> #2a2060 (storm sky)
        // alt 2800: #020208 -> #0a0a20 (space)
        const ANCHORS = [
          { alt: 1000, top: KC.hex('#2a2a6a'), bottom: KC.hex('#5a5aa0') },
          { alt: 2000, top: KC.hex('#10103a'), bottom: KC.hex('#2a2060') },
          { alt: 2800, top: KC.hex('#020208'), bottom: KC.hex('#0a0a20') }
        ];

        if (alt <= ANCHORS[0].alt) {
          return { top: ANCHORS[0].top, bottom: ANCHORS[0].bottom };
        }
        if (alt >= ANCHORS[ANCHORS.length - 1].alt) {
          return { top: ANCHORS[ANCHORS.length - 1].top, bottom: ANCHORS[ANCHORS.length - 1].bottom };
        }

        for (let i = 0; i < ANCHORS.length - 1; i++) {
          if (alt >= ANCHORS[i].alt && alt <= ANCHORS[i + 1].alt) {
            const t = (alt - ANCHORS[i].alt) / (ANCHORS[i + 1].alt - ANCHORS[i].alt);
            return {
              top: KC.mix(ANCHORS[i].top, ANCHORS[i + 1].top, t),
              bottom: KC.mix(ANCHORS[i].bottom, ANCHORS[i + 1].bottom, t)
            };
          }
        }
        return { top: ANCHORS[0].top, bottom: ANCHORS[0].bottom };
      }

      // Generate sky gradient strip for given altitude (with Bayer dithering)
      // skyHeight: 150 for base sky, 180 for full frame coverage at high altitudes
      function generateSkyStrip(alt, skyHeight) {
        const skyPeriod = 320;
        const baseTop = KC.hex('#0b0a1a');
        const baseBottom = KC.hex('#2a1f45');
        
        const anchors = getSkyGradientAnchors(alt);
        const k = KC.clamp(alt / 1000, 0, 1);
        
        const strip = new Uint32Array(skyPeriod * skyHeight);
        const bandCount = 7;
        
        // Pre-compute base sky row 149 (last row of original sky) for rows 150+
        const lastRowProgress = 149 / 149;
        const lastBandIndex = Math.floor(lastRowProgress * bandCount);
        const lastNextBandIndex = Math.min(lastBandIndex + 1, bandCount - 1);
        const lastBandStart = lastBandIndex / (bandCount - 1);
        const lastBandEnd = lastNextBandIndex / (bandCount - 1);
        const lastLocalT = (lastRowProgress - lastBandStart) / (lastBandEnd - lastBandStart);
        const baseColorTop149 = KC.mix(baseTop, baseBottom, lastBandIndex / (bandCount - 1));
        const baseColorBottom149 = KC.mix(baseTop, baseBottom, lastNextBandIndex / (bandCount - 1));
        const baseColor149 = [];
        for (let x = 0; x < skyPeriod; x++) {
          const d = KC.dither(x, 149);
          const t2 = KC.clamp(lastLocalT + (d - 0.5) * 0.15, 0, 1);
          baseColor149[x] = KC.mix(baseColorTop149, baseColorBottom149, t2);
        }
        // Altitude color for row 149
        const altColorTop149 = KC.mix(anchors.top, anchors.bottom, lastBandIndex / (bandCount - 1));
        const altColorBottom149 = KC.mix(anchors.top, anchors.bottom, lastNextBandIndex / (bandCount - 1));
        const altColor149 = [];
        for (let x = 0; x < skyPeriod; x++) {
          const d = KC.dither(x, 149);
          const t2 = KC.clamp(lastLocalT + (d - 0.5) * 0.15, 0, 1);
          altColor149[x] = KC.mix(altColorTop149, altColorBottom149, t2);
        }
        
        for (let y = 0; y < skyHeight; y++) {
          let bandProgress, bandIndex, nextBandIndex, bandStart, bandEnd, localT;
          let baseColorTop, baseColorBottom, altColorTop, altColorBottom;
          
          if (y < 150) {
            bandProgress = y / 149;
            bandIndex = Math.floor(bandProgress * bandCount);
            nextBandIndex = Math.min(bandIndex + 1, bandCount - 1);
            bandStart = bandIndex / (bandCount - 1);
            bandEnd = nextBandIndex / (bandCount - 1);
            localT = (bandProgress - bandStart) / (bandEnd - bandStart);
            baseColorTop = KC.mix(baseTop, baseBottom, bandIndex / (bandCount - 1));
            baseColorBottom = KC.mix(baseTop, baseBottom, nextBandIndex / (bandCount - 1));
            altColorTop = KC.mix(anchors.top, anchors.bottom, bandIndex / (bandCount - 1));
            altColorBottom = KC.mix(anchors.top, anchors.bottom, nextBandIndex / (bandCount - 1));
          } else {
            // Rows 150-179: use row 149 as base (per spec)
            bandProgress = 149 / 149;
            bandIndex = lastBandIndex;
            nextBandIndex = lastNextBandIndex;
            bandStart = lastBandStart;
            bandEnd = lastBandEnd;
            localT = lastLocalT;
            baseColorTop = baseColorTop149;
            baseColorBottom = baseColorBottom149;
            altColorTop = altColorTop149;
            altColorBottom = altColorBottom149;
          }
          
          for (let x = 0; x < skyPeriod; x++) {
            const d = KC.dither(x, y < 150 ? y : 149);
            const t2 = KC.clamp(localT + (d - 0.5) * 0.15, 0, 1);
            
            const baseColor = KC.mix(baseColorTop, baseColorBottom, t2);
            const altColor = KC.mix(altColorTop, altColorBottom, t2);
            
            // Inside moon disc: limit k to 0.3
            let moonK = k;
            const MOON_CX = 160;
            const MOON_CY = 58;
            const MOON_R = 26;
            const dx = x - MOON_CX;
            const dy = y - MOON_CY;
            if (dx * dx + dy * dy <= MOON_R * MOON_R) {
              moonK = Math.min(k, 0.3);
            }
            
            const finalColor = KC.mix(baseColor, altColor, moonK);
            strip[y * skyPeriod + x] = finalColor;
          }
        }
        
        return strip;
      }

      const fn = function (fb, scrollX, t, heat, alt) {
        if (alt === undefined) alt = 0;
        if (!strips) initStrips();

        // Vertical parallax offsets for each layer (shift DOWN by alt * factor)
        const skyOffset = Math.floor(alt * 0);      // factor 0
        const farOffset = Math.floor(alt * 0.06);   // factor 0.06
        const nearOffset = Math.floor(alt * 0.12);  // factor 0.12
        const townOffset = Math.floor(alt * 0.28);  // factor 0.28
        const abyssOffset = Math.floor(alt * 0.5);  // factor 0.5

        // 1. Sky with altitude gradient (replaces pre-rendered sky strip when alt > 0)
        const skyPeriod = 320;
        // Sky covers full 180 rows when alt > 0 to fill gaps from vertical parallax
        const skyHeight = (alt === 0) ? 150 : 180;
        
        if (alt === 0) {
          // Use pre-rendered sky strip for exact byte-identical output
          for (let x = 0; x < 320; x++) {
            copyStripColumn(fb, strips.sky, skyPeriod, 150, x, 0, scrollX, 0, skyOffset);
          }
        } else {
          // (manager fix) the REAL night sky strip (moon + stars) mixed toward the altitude gradient, per frame with
          // integer maths: no per-altitude cache (that grew without limit), the moon keeps >= 70 % of its look.
          const anchors = getSkyGradientAnchors(alt);
          const k = KC.clamp(alt / 1000, 0, 1);
          const wA = Math.round(k * 256), wM = Math.round(Math.min(k, 0.3) * 256);
          const sky = strips.sky, px = fb.px;
          for (let y = 0; y < 180; y++) {
            const sy = y < 150 ? y : 149, tr = y / 179;
            const g0 = KC.mix(anchors.top, anchors.bottom, Math.max(0, tr - 0.03));
            const g1 = KC.mix(anchors.top, anchors.bottom, Math.min(1, tr + 0.03));
            const dy = y - 58;
            for (let x = 0; x < 320; x++) {
              const o = sky[sy * 320 + x];
              const g = KC.dither(x, y) < 0.5 ? g0 : g1;
              const dx = x - 160;
              const w = dx * dx + dy * dy <= 676 ? wM : wA, iw = 256 - w;
              px[y * 320 + x] = 0xff000000 |
                ((((o >>> 16) & 255) * iw + ((g >>> 16) & 255) * w) >> 8) << 16 |
                ((((o >>> 8) & 255) * iw + ((g >>> 8) & 255) * w) >> 8) << 8 |
                (((o & 255) * iw + (g & 255) * w) >> 8);
            }
          }
        }

        // Heat effect on moon (apply to moon region in framebuffer)
        if (heat > 0) {
          const HEAT_TINT = KC.hex('#ff5a36');
          const MOON_CX = 160;
          const MOON_CY = 58;
          const MOON_R = 26;
          const MOON_R2 = MOON_R * MOON_R;
          const tintStrength = heat * 0.45;
          for (let y = MOON_CY - MOON_R; y <= MOON_CY + MOON_R; y++) {
            const fy = y + skyOffset;
            if (fy < 0 || fy >= 150) continue;
            for (let x = MOON_CX - MOON_R; x <= MOON_CX + MOON_R; x++) {
              if (x < 0 || x >= 320) continue;
              const dx = x - MOON_CX;
              const dy = y - MOON_CY;
              if (dx * dx + dy * dy <= MOON_R2) {
                const i = fy * 320 + x;
                fb.px[i] = KC.mix(fb.px[i], HEAT_TINT, tintStrength);
              }
            }
          }
        }

        // 2. Far mountains (factor 0.06, period 640) - skip if completely off-screen
        const farPeriod = 640;
        const farFactor = 0.06;
        const farLayerH = 180;
        if (farOffset < fb.h && farOffset + farLayerH > 0) {
          for (let x = 0; x < 320; x++) {
            copyStripColumn(fb, strips.far, farPeriod, farLayerH, x, 0, scrollX, farFactor, farOffset);
          }
        }

        // 3. Near mountains (factor 0.12, period 560) - skip if completely off-screen
        const nearPeriod = 560;
        const nearFactor = 0.12;
        const nearLayerH = 180;
        if (nearOffset < fb.h && nearOffset + nearLayerH > 0) {
          for (let x = 0; x < 320; x++) {
            copyStripColumn(fb, strips.near, nearPeriod, nearLayerH, x, 0, scrollX, nearFactor, nearOffset);
          }
        }

        // 4. Town silhouettes (factor 0.28, period 720) - skip if completely off-screen
        const townPeriod = 720;
        const townFactor = 0.28;
        const townLayerH = 180;
        if (townOffset < fb.h && townOffset + townLayerH > 0) {
          for (let x = 0; x < 320; x++) {
            copyStripColumn(fb, strips.town, townPeriod, townLayerH, x, 0, scrollX, townFactor, townOffset);
          }
        }

        // 5. Abyss (y >= 150) - gradient + fog (fog factor 0.5) - skip if completely off-screen
        const abyssPeriod = strips.abyssPeriod;
        const abyssFactor = 0.5;
        const abyssLayerH = 30;
        const abyssBaseY = 150;
        if (abyssOffset + abyssBaseY < fb.h && abyssOffset + abyssBaseY + abyssLayerH > 0) {
          for (let x = 0; x < 320; x++) {
            copyStripColumn(fb, strips.abyss, abyssPeriod, abyssLayerH, x, abyssBaseY, scrollX, abyssFactor, abyssOffset);
          }
        }

        // 6. Cherry blossom petals (factor 0.8) - only drawn while alt < 300
        if (alt < 300) {
          const petalFactor = 0.8;
          for (const p of strips.petals) {
            const px = Math.floor((p.x + t * p.speedX * 20 + scrollX * petalFactor) % 320);
            const py = Math.floor((p.y + t * p.speedY * 20 + Math.sin(t * 2 + p.wobblePhase) * p.wobbleAmp) % 180);
            const wrappedX = px < 0 ? px + 320 : px;
            const wrappedY = py < 0 ? py + 180 : py;
            if (wrappedY < 180) {
              fb.px[wrappedY * 320 + wrappedX] = p.color;
              if (p.size === 2) {
                if (wrappedX + 1 < 320) fb.px[wrappedY * 320 + wrappedX + 1] = p.color;
                if (wrappedY + 1 < 180) fb.px[(wrappedY + 1) * 320 + wrappedX] = p.color;
              }
            }
          }
        }

        // 6.5. Far floating islands - drawn when alt 300-1900, factor 0.18
        if (alt >= 300 && alt <= 1900) {
          const farIslesFactor = 0.18;
          const farIslesPeriod = strips.farIslesPeriod;
          const farIslesHeight = strips.farIslesHeight;
          const farIslesStrip = strips.farIsles;
          // Vertical position: strip top screen y = floor(40 + (alt - 900) * 0.25)
          const topY = Math.floor(40 + (alt - 900) * 0.25);
          // Only render visible portion (strip rows that land inside 0..179)
          const startY = Math.max(0, -topY);
          const endY = Math.min(farIslesHeight, fb.h - topY);
          if (startY < endY) {
            const scrollOffset = Math.floor(scrollX * farIslesFactor);
            for (let x = 0; x < 320; x++) {
              const srcX = ((x + scrollOffset) % farIslesPeriod + farIslesPeriod) % farIslesPeriod;
              for (let yy = startY; yy < endY; yy++) {
                const c = farIslesStrip[yy * farIslesPeriod + srcX];
                if (c !== 0) {
                  const fy = topY + yy;
                  if (fy >= 0 && fy < fb.h) {
                    fb.px[fy * fb.w + x] = c;
                  }
                }
              }
            }
          }
        }

        // 7. Cloud decks (CLOUDS band: alt 900-1600)
        if (alt >= 400) { // wisps start at 400
          // Thin horizontal wisps (alt 400-2200) - render from wisp list
          if (alt <= 2200) {
            const wispFactor = 0.3;
            const scrollOffset = Math.floor(scrollX * wispFactor);
            for (const wisp of strips.wisps) {
              const wx = (wisp.x + scrollOffset) % strips.wispPeriod;
              const wispX = wx < 0 ? wx + strips.wispPeriod : wx;
              // Draw wisp segment (with wrapping)
              for (let xx = 0; xx < wisp.len; xx++) {
                const sx = (wispX + xx) % 320;
                if (sx < 0) continue;
                for (let yy = 0; yy < wisp.h; yy++) {
                  const sy = wisp.y + yy;
                  if (sy >= 0 && sy < fb.h && KC.dither(sx, sy) > 0.4) {
                    fb.px[sy * 320 + sx] = wisp.color;
                  }
                }
              }
            }
          }

          // Far cloud deck (CLOUDS band: alt 900-1600)
          if (alt >= 900 && alt <= 1600) {
            const farCloudFactor = 0.35;
            // screen y of centre = 90 + (alt - 1250) * 0.6
            const centerY = 90 + (alt - 1250) * 0.6;
            const topY = Math.floor(centerY - 35); // 70px tall, centre at centerY
            // Only render visible portion
            const startY = Math.max(0, -topY);
            const endY = Math.min(strips.farCloudHeight, fb.h - topY);
            if (startY < endY) {
              const scrollOffset = Math.floor(scrollX * farCloudFactor);
              for (let x = 0; x < 320; x++) {
                const srcX = ((x + scrollOffset) % strips.farCloudPeriod + strips.farCloudPeriod) % strips.farCloudPeriod;
                const baseIdx = x;
                for (let yy = startY; yy < endY; yy++) {
                  const c = strips.farCloud[yy * strips.farCloudPeriod + srcX];
                  if (c !== 0) {
                    const fy = topY + yy;
                    if (fy >= 0 && fy < fb.h) {
                      fb.px[fy * fb.w + x] = c;
                    }
                  }
                }
              }
            }
          }

          // Near cloud deck (CLOUDS band: alt 900-1600)
          if (alt >= 900 && alt <= 1600) {
            const nearCloudFactor = 0.6;
            // screen y of centre = 90 + (alt - 1300) * 1.0
            const centerY = 90 + (alt - 1300) * 1.0;
            const topY = Math.floor(centerY - 35);
            // Only render visible portion
            const startY = Math.max(0, -topY);
            const endY = Math.min(strips.nearCloudHeight, fb.h - topY);
            if (startY < endY) {
              const scrollOffset = Math.floor(scrollX * nearCloudFactor);
              for (let x = 0; x < 320; x++) {
                const srcX = ((x + scrollOffset) % strips.nearCloudPeriod + strips.nearCloudPeriod) % strips.nearCloudPeriod;
                for (let yy = startY; yy < endY; yy++) {
                  const c = strips.nearCloud[yy * strips.nearCloudPeriod + srcX];
                  if (c !== 0) {
                    const fy = topY + yy;
                    if (fy >= 0 && fy < fb.h) {
                      fb.px[fy * fb.w + x] = c;
                    }
                  }
                }
              }
            }
          }
        }

        // 8. Storm lightning (alt 1500-2600, strongest at 2000)
        if (alt >= 1500 && alt <= 2600) {
          // Deterministic from t: every 2.5-4s a bolt for 0.1s
          // Use a pseudo-random based on time to determine if lightning flashes
          const lightningCycle = Math.floor(t * 1000 / 3000); // ~3.3s cycle
          const boltSeed = lightningCycle * 137 + Math.floor(alt / 100);
          let ls = boltSeed;
          function lrand() {
            ls = (ls * 1664525 + 1013904223) >>> 0;
            return ls / 0x100000000;
          }
          // Flash for 0.1s every 2.5-4s
          const cyclePos = (t * 1000) % 3250; // 3.25s average
          if (cyclePos < 100) { // 0.1s flash
            // Jagged bolt in upper 100 rows
            const boltX = 50 + Math.floor(lrand() * 220);
            const boltColor = KC.hex('#e8e0ff');
            let bx = boltX;
            let by = 0;
            for (let i = 0; i < 15 && by < 100; i++) {
              if (bx >= 0 && bx < 320 && by >= 0 && by < fb.h) {
                fb.px[by * 320 + bx] = boltColor;
              }
              // Jagged: random step
              const step = lrand();
              if (step < 0.33) bx -= 1;
              else if (step < 0.66) bx += 1;
              by += 3 + Math.floor(lrand() * 4); // 3-6 pixels down per segment
            }
            // Faint sky brightening that frame
            for (let y = 0; y < 100; y++) {
              for (let x = 0; x < 320; x++) {
                const i = y * 320 + x;
                if (fb.px[i] !== 0) {
                  fb.px[i] = KC.mix(fb.px[i], KC.hex('#ffffff'), 0.08);
                }
              }
            }
          }
        }

        // 9. Stars (extra star field, appears above alt 1200)
        if (alt > 1200) {
          const visibility = KC.clamp((alt - 1200) / 1300, 0, 1);
          if (visibility > 0) {
            const starFactorH = 0.02;
            const starFactorV = 0.02;
            // Iterate only over actual stars (~140), not the entire strip
            for (const star of strips.stars) {
              const srcX = ((star.x + Math.floor(scrollX * starFactorH)) % strips.starPeriod + strips.starPeriod) % strips.starPeriod;
              // Twinkle with time
              const twinkle = 0.5 + 0.5 * Math.sin(t * 5 + srcX * 0.1 + star.y * 0.1);
              const fy = Math.floor(star.y + starFactorV * alt * 0.5); // slight vertical parallax
              if (fy >= 0 && fy < fb.h) {
                const idx = fy * fb.w + srcX;
                // Apply visibility and twinkle
                const existing = fb.px[idx];
                const twinkleColor = KC.shade(star.color, twinkle * visibility);
                if (existing === 0) {
                  fb.px[idx] = twinkleColor;
                } else {
                  fb.px[idx] = KC.mix(existing, twinkleColor, visibility * 0.5);
                }
                // Cross stars
                if (star.isCross) {
                  if (srcX + 1 < fb.w) {
                    const idx2 = fy * fb.w + srcX + 1;
                    const existing2 = fb.px[idx2];
                    if (existing2 === 0) fb.px[idx2] = twinkleColor;
                    else fb.px[idx2] = KC.mix(existing2, twinkleColor, visibility * 0.5);
                  }
                  if (fy + 1 < fb.h) {
                    const idx3 = (fy + 1) * fb.w + srcX;
                    const existing3 = fb.px[idx3];
                    if (existing3 === 0) fb.px[idx3] = twinkleColor;
                    else fb.px[idx3] = KC.mix(existing3, twinkleColor, visibility * 0.5);
                  }
                  if (srcX + 1 < fb.w && fy + 1 < fb.h) {
                    const idx4 = (fy + 1) * fb.w + srcX + 1;
                    const existing4 = fb.px[idx4];
                    if (existing4 === 0) fb.px[idx4] = twinkleColor;
                    else fb.px[idx4] = KC.mix(existing4, twinkleColor, visibility * 0.5);
                  }
                }
              }
            }
          }
        }

        // 10. Earth in SPACE (alt > 2300)
        if (alt > 2300) {
          // Huge circle radius 900 centred at (160, 180 + 900 - h)
          // h = min(46, (alt - 2300) * 0.06)
          const h = Math.floor(Math.min(46, (alt - 2300) * 0.06)); // (manager fix) whole rows: fractional rows wrote to fractional indices
          const earthCy = 180 + 900 - h;
          const earthCx = 160;
          const earthR = 900;
          const earthR2 = earthR * earthR;

          // Atmosphere rim colors
          const ATMOS_1 = KC.hex('#6ab0ff'); // 2px glowing line
          const ATMOS_2 = KC.hex('#3a6ad0'); // fading over 3px above

          // Simple deterministic hash noise for cloud specks (fast, no lattice allocation)
          function earthNoise(x, y, scroll) {
            let n = ((x * 73856093) ^ (y * 19349663) ^ (Math.floor(scroll * 100) * 83492791)) & 0x7fffffff;
            n = (n ^ (n >> 13)) * 0x5bd1e995;
            n = (n ^ (n >> 15)) * 0x5bd1e995;
            n = n ^ (n >> 15);
            return (n & 0x7fffffff) / 0x7fffffff;
          }

          const OCEAN = KC.hex('#0a1a40');
          const CLOUD_SPECK = KC.hex('#2a4a80');
          const startY = Math.max(0, earthCy - earthR);
          const endY = Math.min(fb.h, earthCy + earthR);
          
          // Precompute dxMax for each row to avoid sqrt in inner loop
          const dxMaxCache = [];
          for (let y = startY; y < endY; y++) {
            const dy = y - earthCy;
            dxMaxCache[y - startY] = Math.floor(Math.sqrt(Math.max(0, earthR2 - dy * dy)));
          }

          for (let y = startY; y < endY; y++) {
            const dy = y - earthCy;
            const dxMax = dxMaxCache[y - startY];
            const dy2 = dy * dy;
            const xStart = Math.max(0, earthCx - dxMax);
            const xEnd = Math.min(fb.w, earthCx + dxMax);
            const baseIdx = y * fb.w;
            
            for (let x = xStart; x < xEnd; x++) {
              const dx = x - earthCx;
              const dist2 = dx * dx + dy2;
              
              if (dist2 <= earthR2) {
                const dist = Math.sqrt(dist2);
                
                // Cloud specks drifting with scrollX * 0.01
                const speckNoise = earthNoise(Math.floor(x + scrollX * 0.01), y, 0); // (manager fix) drift, not per-frame flicker
                let c = OCEAN;
                if (speckNoise > 0.95) {
                  c = KC.mix(OCEAN, CLOUD_SPECK, (speckNoise - 0.95) / 0.05 * 0.3);
                }
                
                // Atmosphere rim: 2px glowing line at edge, then 3px fade
                const edgeDist = earthR - dist;
                if (edgeDist < 2) {
                  // 2px glowing atmosphere line
                  const alpha = (2 - edgeDist) / 2;
                  c = KC.mix(c, ATMOS_1, alpha * 0.8);
                } else if (edgeDist < 5) {
                  // 3px fade above
                  const alpha = (5 - edgeDist) / 3 * 0.4;
                  c = KC.mix(c, ATMOS_2, alpha);
                }
                
                fb.px[baseIdx + x] = c;
              }
            }
          }
        }

        // 11. Flickering windows in town layer (with vertical offset)
        const WINDOW_COLOR = KC.hex('#ffb050');
        for (let wx = 30; wx < 320; wx += 80) {
          const flicker = Math.sin(t * 8 + wx) * 0.3 + Math.sin(t * 13 + wx * 2) * 0.15;
          const brightness = 1.0 + flicker;
          const flickerColor = KC.shade(WINDOW_COLOR, brightness);
          for (let wy = 90; wy < 150; wy += 20) {
            const screenX = Math.floor((wx + scrollX * 0.28) % 320);
            const screenY = wy + townOffset;
            if (screenX >= 0 && screenX < 320 && screenY >= 0 && screenY < fb.h) {
              fb.px[screenY * 320 + screenX] = flickerColor;
              if (screenY + 1 < fb.h) fb.px[(screenY + 1) * 320 + screenX] = flickerColor;
            }
          }
        }

        // Ensure every pixel is written (fill any remaining sentinel with sky color)
        // This is a safety net - in practice all pixels should be covered
        // The sky strip generation already covers all pixels in sky region
      };

      // Test helper: expose strips for periodicity verification
      fn._getStrips = function () {
        if (!strips) initStrips();
        return strips;
      };
      return fn;
    })()
  };
})();