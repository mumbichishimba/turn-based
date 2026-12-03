// Auto-extracted & modularized from snap_dungeon_v2.html (Cliff-Dungeon 3D Renderer)
import * as THREE from 'three';
import {
  CELL_SIZE,
  FACTIONS,
  SHELL_TYPES,
  CONNECTOR_NODE_TYPES,
  roomMeta
} from './roomCatalog.js';
import {
  compileRoomInstance,
  getEffectiveElev
} from './roomCompiler.js';
import {
  PROP_MATS,
  SHARED_PROP_MATS,
  sceneAnimRefs,
  resetSceneAnimRefs,
  addAnimatedFlame,
  addRisingBubbles,
  buildDetailedCoverMesh,
  buildDetailedSetPieceMesh,
  build3DLadderMesh,
  evalQuadStairPt,
  buildStairFlight,
  buildPortalArchway3D,
  buildTransitionStairMesh,
  buildTrapSetPieceMesh
} from './snapPropMeshes.js';

const CACHED_ARCH_MATS = new Set();

function srgbColor(hex) {
  const c = new THREE.Color(hex);
  if (typeof c.convertSRGBToLinear === 'function') c.convertSRGBToLinear();
  return c;
}

/**
 * Renders a generated SnapDungeon into a self-contained THREE.Group aligned 1:1 with GridManager coordinates.
 */
export function renderSnapDungeon3D(snapDungeon, options = {}) {
  const state = snapDungeon.state;
  const compiledById = snapDungeon.compiledById;
  const pickables3d = [];
  const {
    canPortalExtendAlong,
    getPortalConnectorWidth,
    getPortalDoorSpan,
    getWallEdgeTrimForCell
  } = snapDungeon.helpers;

  const _compileRoom = (r) =>
    compiledById?.get(r.id) || compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });

let _archTexPack = null;
const _archMatCache = new Map();
let _propMatsUpgraded = false;

function registerArchMat(m) {
  if (m) CACHED_ARCH_MATS.add(m);
  return m;
}

function makeArchCanvasTexture(size, drawFn, { repeat = 1, srgb = true } = {}) {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([180, 180, 185, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }
  if (typeof THREE.CanvasTexture !== "function" || typeof document.createElement !== "function") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.RepeatWrapping !== undefined) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (tex.repeat && tex.repeat.set) tex.repeat.set(repeat, repeat);
  if (THREE.SRGBColorSpace !== undefined) {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  }
  tex.anisotropy = 4;
  return tex;
}

function getArchTexturePack() {
  if (_archTexPack) return _archTexPack;
  _archTexPack = {
    flagstone: makeArchCanvasTexture(256, (ctx, s) => {
      let sd = 90210; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      ctx.fillStyle = "#1f1b18"; ctx.fillRect(0, 0, s, s);
      const rows = [58, 70, 64, 64];
      let y = 0;
      rows.forEach((rh, ri) => {
        let x = -Math.floor(rnd() * 30);
        const widths = []; let tot = 0;
        while (tot < s) { const wd = 52 + Math.floor(rnd() * 40); widths.push(wd); tot += wd; }
        const scale = s / tot; 
        let cx = 0;
        widths.forEach(wd0 => {
          const wd = wd0 * scale;
          const hue = 28 + rnd() * 14, sat = 7 + rnd() * 9, lig = 36 + rnd() * 16;
          const x0 = cx + 2, y0 = y + 2, ww = wd - 4, hh = rh - 4;
          ctx.fillStyle = `hsl(${hue},${sat}%,${lig}%)`; ctx.fillRect(x0, y0, ww, hh);
          ctx.fillStyle = "rgba(255,240,215,0.16)"; ctx.fillRect(x0, y0, ww, 2); ctx.fillRect(x0, y0, 2, hh);
          ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.fillRect(x0, y0 + hh - 2, ww, 2); ctx.fillRect(x0 + ww - 2, y0, 2, hh);
          for (let i = 0; i < 46; i++) {
            ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.12)";
            ctx.fillRect(x0 + rnd() * ww, y0 + rnd() * hh, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
          }
          if (rnd() > 0.62) {
            ctx.strokeStyle = "rgba(15,12,10,0.7)"; ctx.lineWidth = 1.2; ctx.beginPath();
            let px = x0 + rnd() * ww, py = y0 + 2; ctx.moveTo(px, py);
            for (let k = 0; k < 4; k++) { px += (rnd() - 0.5) * 14; py += hh / 4; ctx.lineTo(px, Math.min(py, y0 + hh)); }
            ctx.stroke();
          }
          if (rnd() > 0.74) {
            const g = ctx.createRadialGradient(x0 + rnd() * ww, y0 + hh, 1, x0 + ww / 2, y0 + hh, ww * 0.5);
            g.addColorStop(0, "rgba(96,128,60,0.5)"); g.addColorStop(1, "rgba(96,128,60,0)");
            ctx.fillStyle = g; ctx.fillRect(x0, y0, ww, hh);
          }
          cx += wd;
        });
        y += rh;
      });
    }),
    dungeonBlock: makeArchCanvasTexture(256, (ctx, s) => {
      let sd = 4242; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      ctx.fillStyle = "#14110f"; ctx.fillRect(0, 0, s, s);
      const rh = s / 8;
      for (let r = 0; r < 8; r++) {
        const n = r % 2 ? 3 : 4, bw = s / n;
        for (let c = 0; c < n; c++) {
          const off = r % 2 ? bw * 0.5 : 0;
          const x0 = c * bw - off + 2, y0 = r * rh + 2;
          const hue = 262 + rnd() * 24, sat = 8 + rnd() * 10, lig = 34 + rnd() * 16;
          for (const dx of [0, s]) {
            ctx.fillStyle = `hsl(${hue},${sat}%,${lig}%)`; ctx.fillRect(x0 + dx, y0, bw - 4, rh - 4);
            ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(x0 + dx, y0, bw - 4, 2);
            ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(x0 + dx, y0 + rh - 6, bw - 4, 2);
          }
          for (let i = 0; i < 28; i++) {
            ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.12)";
            ctx.fillRect(x0 + rnd() * (bw - 4), y0 + rnd() * (rh - 4), 2, 2);
          }
        }
      }
    }),
    ironPlate: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#c8cdd4";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#7a828c";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.lineWidth = 2;
      ctx.strokeRect(s / 2, 0, 1, s);
      ctx.strokeRect(0, s / 2, s, 1);
      ctx.fillStyle = "#b4bac2";
      for (let x = 14; x < s; x += 24) {
        for (let y = 14; y < s; y += 24) {
          ctx.fillRect(x, y, 5, 2);
          ctx.fillRect(x + 7, y + 7, 2, 5);
        }
      }
      ctx.fillStyle = "#eef2f6";
      for (const [rx, ry] of [[8, 8], [s - 10, 8], [8, s - 10], [s - 10, s - 10]]) {
        ctx.beginPath(); ctx.arc(rx, ry, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }),
    bunkerArmor: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#ccd2da";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#7d8590";
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, s - 6, s - 6);
      ctx.fillStyle = "#eef2f6";
      for (let i = 14; i < s; i += 28) {
        ctx.fillRect(i, 9, 4, 4);
        ctx.fillRect(i, s - 13, 4, 4);
      }
    }),
    steelGrate: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#565e68";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#c4ccd4";
      ctx.lineWidth = 3;
      for (let i = 8; i < s; i += 16) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 5;
      ctx.strokeRect(2, 2, s - 4, s - 4);
    }),
    ashlarStone: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#c2bcc9";
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const xOff = (r % 2) * 32;
        for (let c = -1; c < 3; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#cbc6d2" : "#b8b1c0";
          ctx.fillRect(c * 64 + xOff + 2, r * rh + 2, 60, rh - 4);
        }
      }
      ctx.strokeStyle = "#6e6878";
      ctx.lineWidth = 3;
      for (let y = 0; y < s; y += 32) {
        ctx.strokeRect(0, y, s, 32);
        const xOff = (y / 32) % 2 === 0 ? 0 : 32;
        ctx.beginPath(); ctx.moveTo(xOff + 32, y); ctx.lineTo(xOff + 32, y + 32); ctx.stroke();
      }
    }),
    ceramicGold: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#e6e2d8";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#dfd0a0";
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, s - 12, s - 12);
      ctx.strokeStyle = "#9ad8e8";
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, s - 36, s - 36);
    }),
    starMapGold: makeArchCanvasTexture(256, (ctx, s) => {
      ctx.fillStyle = "#a8a4bf";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(255, 224, 152, 0.85)";
      ctx.lineWidth = 2.4;
      ctx.strokeRect(8, 8, s - 16, s - 16);
      ctx.strokeRect(20, 20, s - 40, s - 40);
      for (const rad of [s * 0.42, s * 0.29, s * 0.17]) {
        ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, rad, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255, 240, 200, 0.7)";
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(s * 0.5 + Math.cos(ang) * s * 0.08, s * 0.5 + Math.sin(ang) * s * 0.08);
        ctx.lineTo(s * 0.5 + Math.cos(ang) * s * 0.45, s * 0.5 + Math.sin(ang) * s * 0.45);
        ctx.stroke();
      }
      if (ctx.ellipse) {
        ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.5, s * 0.38, s * 0.15, Math.PI / 5, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.5, s * 0.38, s * 0.15, -Math.PI / 5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#fff0c2";
      for (const [sx, sy, sr] of [[42, 46, 2.4], [210, 52, 2.2], [50, 206, 2.2], [212, 208, 2.6], [128, 32, 2.6], [128, 224, 2.6]]) {
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      }
    }),
    boneRib: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#dcd1be";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#b09d80";
      ctx.lineWidth = 2;
      for (let i = -20; i < s + 20; i += 12) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i + 10); ctx.stroke();
      }
    }),
    mossBasalt: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#a2ad99";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = i % 3 === 0 ? "#85b378" : "#7e8a74";
        ctx.beginPath();
        ctx.arc((i * 43) % s, (i * 29) % s, 5 + (i % 6), 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    timberPlank: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#c7b299";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 21) {
        ctx.fillStyle = y % 42 === 0 ? "#d2be9f" : "#bc9f82";
        ctx.fillRect(0, y + 1, s, 19);
        ctx.fillStyle = "#7a5e45";
        ctx.fillRect(0, y, s, 2);
      }
    }),
    circuitGrid: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#9fb0b5";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#52d6d3";
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, s - 20, s - 20);
      ctx.beginPath();
      ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2);
      ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
      ctx.stroke();
    }),
    circuitGridEmissive: makeArchCanvasTexture(128, (ctx, s) => {
      ctx.fillStyle = "#08181c";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#48e2dd";
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, s - 20, s - 20);
      ctx.beginPath();
      ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2);
      ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
      ctx.stroke();
    }, { srgb: false }),
    cliffRock: makeArchCanvasTexture(256, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, "#7c8594");
      grad.addColorStop(0.5, "#606875");
      grad.addColorStop(1, "#434a56");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Vertical craggy rock fissures and faceted cliff ribs
      for (let x = 8; x < s; x += 22) {
        ctx.strokeStyle = (x % 44 === 8) ? "rgba(26, 30, 38, 0.72)" : "rgba(185, 196, 212, 0.25)";
        ctx.lineWidth = (x % 44 === 8) ? 3.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 16; y <= s; y += 16) {
          const jitter = Math.sin(x * 0.37 + y * 0.19) * 5.5;
          ctx.lineTo(x + jitter, y);
        }
        ctx.stroke();
      }
      // Horizontal sedimentary cliff strata fractures
      for (let y = 24; y < s; y += 36) {
        ctx.strokeStyle = "rgba(24, 28, 36, 0.55)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 20; x <= s; x += 20) {
          ctx.lineTo(x, y + Math.cos(x * 0.23 + y) * 3.5);
        }
        ctx.stroke();
      }
    }),
    cliffRetaining: makeArchCanvasTexture(256, (ctx, s) => {
      ctx.fillStyle = "#8a929e";
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        ctx.fillStyle = r % 2 === 0 ? "#959ca8" : "#818896";
        ctx.fillRect(0, y + 2, s, rh - 4);
        ctx.fillStyle = "#323742";
        ctx.fillRect(0, y, s, 3);
        const cols = 3;
        const cw = s / cols;
        const off = (r % 2) * (cw * 0.5);
        for (let c = 0; c <= cols; c++) {
          const x = (c * cw + off) % s;
          ctx.fillStyle = "#323742";
          ctx.fillRect(x - 1.5, y, 3, rh);
          ctx.strokeStyle = "rgba(225, 232, 242, 0.32)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 3, y + 4, cw - 6, rh - 8);
        }
      }
    })
  };
  return _archTexPack;
}

function upgradePropMatsPBR() {
  if (_propMatsUpgraded) return;
  _propMatsUpgraded = true;
  const tex = getArchTexturePack();
  const makePBR = (opts) => {
    const conv = { envMapIntensity: 0.65, ...opts };
    if (conv.color !== undefined) conv.color = srgbColor(conv.color);
    if (conv.emissive !== undefined) conv.emissive = srgbColor(conv.emissive);
    const m = new THREE.MeshStandardMaterial(conv);
    registerArchMat(m);
    return m;
  };
  PROP_MATS.stoneDark = makePBR({ map: tex.ashlarStone, color: 0x525e6e, roughness: 0.78, metalness: 0.12 });
  PROP_MATS.wallTrim  = makePBR({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.35, metalness: 0.3 });
  PROP_MATS.barrelMat = makePBR({ map: tex.timberPlank, color: 0xa44b28, roughness: 0.82, metalness: 0.06 });
  PROP_MATS.sandbag   = makePBR({ color: 0xc2b280, roughness: 0.88, metalness: 0.02 });
  PROP_MATS.iron      = makePBR({ map: tex.ironPlate, color: 0x9aa4b2, roughness: 0.36, metalness: 0.62, envMapIntensity: 0.95 });
  PROP_MATS.lootDark  = makePBR({ map: tex.timberPlank, color: 0x8c5525, roughness: 0.8, metalness: 0.08 });
  PROP_MATS.lootGold  = makePBR({ color: 0xf2c256, emissive: 0x6b4500, emissiveIntensity: 0.25, roughness: 0.28, metalness: 0.72, envMapIntensity: 1.05 });
  PROP_MATS.boulder   = makePBR({ map: tex.ashlarStone, color: 0x6b788a, roughness: 0.88, metalness: 0.05 });
  PROP_MATS.crystal   = makePBR({ color: 0xc084fc, emissive: 0x7e22ce, emissiveIntensity: 1.15, roughness: 0.22, metalness: 0.15 });
  PROP_MATS.foliage   = makePBR({ map: tex.mossBasalt, color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.28, roughness: 0.84, metalness: 0.02 });
  PROP_MATS.trunk     = makePBR({ map: tex.timberPlank, color: 0x92400e, roughness: 0.9, metalness: 0.02 });
  PROP_MATS.hullMetal = makePBR({ map: tex.bunkerArmor, color: 0x6b7888, roughness: 0.42, metalness: 0.48 });
  PROP_MATS.hullGlow  = makePBR({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.2 });
  PROP_MATS.magma     = makePBR({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.35, roughness: 0.28, metalness: 0.1 });
  SHARED_PROP_MATS.clear();
  Object.values(PROP_MATS).forEach(m => SHARED_PROP_MATS.add(m));
}

function getArchMaterials(factionKey) {
  const fk = FACTIONS[factionKey] ? factionKey : "hegemony";
  if (_archMatCache.has(fk)) return _archMatCache.get(fk);
  const tex = getArchTexturePack();
  const F = FACTIONS[fk];

  const cfgMap = {
    hegemony: {
      floorTex: tex.starMapGold, floorHex: 0x413c63, borderHex: 0x2c2845,
      wallTex: tex.ceramicGold, wallCol: 0xd0c8bc, wallRough: 0.56, wallMetal: 0.06,
      baseCol: 0x242336, trimCol: 0xe3b14f, trimMetal: 0.72, trimRough: 0.28,
      corridorTex: tex.ceramicGold, corridorCol: 0x464166,
      pierCol: 0x2d2b44, gridHex: 0xaac4e8, gridOpacity: 0.28, isNatural: false
    },
    iron: {
      floorTex: tex.ironPlate, floorHex: 0x56606b, borderHex: 0x3b424b,
      wallTex: tex.bunkerArmor, wallCol: 0x7d8794, wallRough: 0.48, wallMetal: 0.34,
      baseCol: 0x2b313a, trimCol: 0xd99e52, trimMetal: 0.65, trimRough: 0.30,
      corridorTex: tex.steelGrate, corridorCol: 0x616b78,
      pierCol: 0x363d47, gridHex: 0xa4b8c8, gridOpacity: 0.26, isNatural: false
    },
    cult: {
      floorTex: tex.ashlarStone, floorHex: 0x4a4259, borderHex: 0x332c3f,
      wallTex: tex.ashlarStone, wallCol: 0x86788c, wallRough: 0.78, wallMetal: 0.10,
      baseCol: 0x26212e, trimCol: 0xc29164, trimMetal: 0.48, trimRough: 0.36,
      corridorTex: tex.ashlarStone, corridorCol: 0x473f56,
      pierCol: 0x2f283b, gridHex: 0xb2a6d0, gridOpacity: 0.24, isNatural: false
    },
    behemoths: {
      floorTex: tex.boneRib, floorHex: 0x705a46, borderHex: 0x4f3e30,
      wallTex: tex.boneRib, wallCol: 0xc8b493, wallRough: 0.72, wallMetal: 0.06,
      baseCol: 0x3b2f25, trimCol: 0xe59a38, trimMetal: 0.28, trimRough: 0.34,
      corridorTex: tex.timberPlank, corridorCol: 0x624d3b,
      pierCol: 0x453629, gridHex: 0xd6bfa2, gridOpacity: 0.20, isNatural: false
    },
    natural: {
      floorTex: tex.mossBasalt, floorHex: 0x44573a, borderHex: 0x2f3d28,
      wallTex: tex.timberPlank, wallCol: 0x664e38, wallRough: 0.90, wallMetal: 0.03,
      baseCol: 0x2c3825, trimCol: 0x847254, trimMetal: 0.10, trimRough: 0.78,
      corridorTex: tex.timberPlank, corridorCol: 0x564331,
      pierCol: 0x382d22, gridHex: 0x84a472, gridOpacity: 0.14, isNatural: true
    },
    magitech: {
      floorTex: tex.circuitGrid, floorEmissiveTex: tex.circuitGridEmissive, floorHex: 0x4d6c73, borderHex: 0x32464f,
      wallTex: tex.bunkerArmor, wallCol: 0xcdd8e3, wallRough: 0.38, wallMetal: 0.22,
      baseCol: 0x26313d, trimCol: 0x8be2f7, trimMetal: 0.68, trimRough: 0.26,
      corridorTex: tex.steelGrate, corridorCol: 0x465869,
      pierCol: 0x2f3c4a, gridHex: 0x6fe3df, gridOpacity: 0.28, isNatural: false
    }
  };
  const c = cfgMap[fk] || cfgMap.hegemony;
  // Aether-Fracture dungeon restyle: warm flagstone floors + dark block-masonry walls
  if (tex.flagstone) {
    c.floorTex = tex.flagstone; c.floorEmissiveTex = null;
    c.floorHex = new THREE.Color(c.floorHex).lerp(new THREE.Color(0xd6c5ae), 0.62).getHex();
    c.borderHex = new THREE.Color(c.borderHex).lerp(new THREE.Color(0x9b8d7a), 0.6).getHex();
  }
  if (tex.dungeonBlock) {
    c.wallTex = tex.dungeonBlock;
    c.wallCol = new THREE.Color(c.wallCol).lerp(new THREE.Color(0xd9cfe0), 0.55).getHex();
  }

  const pack = {
    key: fk,
    floorHex: c.floorHex,
    borderHex: c.borderHex,
    gridHex: srgbColor(c.gridHex).getHex(),
    gridOpacity: c.gridOpacity,
    trimHex: c.trimCol,
    isNatural: c.isNatural,
    floorMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: c.floorTex || null,
      emissiveMap: c.floorEmissiveTex || null,
      color: 0xffffff,
      emissive: c.floorEmissiveTex ? srgbColor(0x106a6b) : srgbColor(0x000000),
      emissiveIntensity: c.floorEmissiveTex ? 0.65 : 0,
      roughness: 0.62,
      metalness: 0.18,
      envMapIntensity: 0.55
    })),
    wallMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: c.wallTex || null,
      color: srgbColor(c.wallCol),
      roughness: c.wallRough,
      metalness: c.wallMetal,
      envMapIntensity: 0.52
    })),
    wallSelectedMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: c.wallTex || null,
      color: srgbColor(c.wallCol),
      emissive: srgbColor(0x0891b2),
      emissiveIntensity: 0.24,
      roughness: c.wallRough,
      metalness: c.wallMetal,
      envMapIntensity: 0.6
    })),
    darkMetalMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: tex.ironPlate || null,
      color: srgbColor(c.baseCol),
      roughness: 0.46,
      metalness: 0.48,
      envMapIntensity: 0.72
    })),
    trimMat: registerArchMat(new THREE.MeshStandardMaterial({
      color: srgbColor(c.trimCol),
      roughness: c.trimRough,
      metalness: c.trimMetal,
      envMapIntensity: 1.05
    })),
    corridorMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: c.corridorTex || null,
      color: srgbColor(c.corridorCol),
      roughness: 0.54,
      metalness: 0.28,
      envMapIntensity: 0.6
    })),
    corridorSelMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: c.corridorTex || null,
      color: srgbColor(0x38bdf8),
      emissive: srgbColor(0x0284c7),
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.35
    })),
    pierMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: tex.ashlarStone || null,
      color: srgbColor(c.pierCol),
      roughness: 0.74,
      metalness: 0.16,
      envMapIntensity: 0.5
    })),
    cliffRockMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: tex.cliffRock || null,
      color: srgbColor(new THREE.Color(0x647082).lerp(new THREE.Color(c.pierCol), 0.25).getHex()),
      roughness: 0.86,
      metalness: 0.08,
      envMapIntensity: 0.48
    })),
    cliffRetainingMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: tex.cliffRetaining || null,
      color: srgbColor(new THREE.Color(0x828c9e).lerp(new THREE.Color(c.wallCol), 0.28).getHex()),
      roughness: 0.72,
      metalness: 0.12,
      envMapIntensity: 0.54
    })),
    cliffCapMat: registerArchMat(new THREE.MeshStandardMaterial({
      map: tex.ashlarStone || null,
      color: srgbColor(new THREE.Color(0x8891a0).lerp(new THREE.Color(c.wallCol), 0.35).getHex()),
      roughness: 0.62,
      metalness: 0.16,
      envMapIntensity: 0.56
    })),
    brazierFlameMat: registerArchMat(new THREE.MeshStandardMaterial({
      color: srgbColor(0xffb038),
      emissive: srgbColor(0xff5500),
      emissiveIntensity: 2.1,
      roughness: 0.18,
      metalness: 0.05
    })),
    lampGlowMat: registerArchMat(new THREE.MeshStandardMaterial({
      color: srgbColor(0xfff5de),
      emissive: srgbColor(0xffcf78),
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.1
    })),
    accentGlowMat: registerArchMat(new THREE.MeshStandardMaterial({
      color: srgbColor(F.conduit || 0x38bdf8),
      emissive: srgbColor(F.conduit || 0x38bdf8),
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.2
    }))
  };
  pack.mossMat = registerArchMat(new THREE.MeshStandardMaterial({ color: srgbColor(0x4d6b35), roughness: 0.95, metalness: 0 }));
  pack.rootMat = registerArchMat(new THREE.MeshStandardMaterial({ color: srgbColor(0x4a3624), roughness: 0.92, metalness: 0 }));
  pack.bannerMat = registerArchMat(new THREE.MeshStandardMaterial({ color: srgbColor(0x7f1d1d), emissive: srgbColor(0x2a0606), emissiveIntensity: 0.4, roughness: 0.8, metalness: 0 }));
  _archMatCache.set(fk, pack);
  return pack;
}

function grid3DToWorld(gx, gz) {
  return [(gx + 0.5) * CELL_SIZE, (gz + 0.5) * CELL_SIZE];
}

function renderYForWorldY(wy) {
  return wy * state.storyH;
}

function dispose3DGroup(grp) {
  if (!grp) return;
  grp.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !SHARED_PROP_MATS.has(m) && !CACHED_ARCH_MATS.has(m)) m.dispose();
      }
    }
  });
}

function applyElevColor3d(C, e) {
  if (e >= 4) C.lerp(new THREE.Color(0xf472b6), 0.34);
  else if (e === 3) C.lerp(new THREE.Color(0xc084fc), 0.32);
  else if (e === 2) C.lerp(new THREE.Color(0x818cf8), 0.28);
  else if (e === 1) C.lerp(new THREE.Color(0x38bdf8), 0.26);
  else if (e === -1) C.lerp(new THREE.Color(0x312e81), 0.30);
  else if (e === -2) C.lerp(new THREE.Color(0x0284c7), 0.34);
  else if (e <= -3) C.lerp(new THREE.Color(0x581c87), 0.38);
}

function enableShadowsRecursive(obj, cast = true, receive = true) {
  if (!obj || typeof obj.traverse !== "function") return obj;
  obj.traverse(m => {
    if (m.geometry || m.isMesh) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mt of mats) {
        if (mt && !mt._srgbFixed && !SHARED_PROP_MATS.has(mt) && !CACHED_ARCH_MATS.has(mt)) {
          if (mt.color && typeof mt.color.convertSRGBToLinear === "function") mt.color.convertSRGBToLinear();
          if (mt.emissive && typeof mt.emissive.convertSRGBToLinear === "function") mt.emissive.convertSRGBToLinear();
          mt._srgbFixed = true;
        }
      }
      const mat = mats[0];
      const isGlass = Boolean(mat && (mat.transparent || (mat.emissiveIntensity && mat.emissiveIntensity > 1.2)));
      m.castShadow = cast && !isGlass;
      m.receiveShadow = receive;
    }
  });
  return obj;
}

const _unitM = new THREE.Matrix4();
const _unitPos = new THREE.Vector3();
const _unitScale = new THREE.Vector3();
const _unitQuat = typeof THREE.Quaternion === "function" ? new THREE.Quaternion() : {};

function buildBoxInstanced(entries, mat, roomId = null, cast = true, receive = true) {
  if (!entries || !entries.length) return null;
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, entries.length);
  for (let i = 0; i < entries.length; i++) {
    const it = entries[i];
    _unitPos.set(it.x, it.y, it.z);
    _unitScale.set(it.sx, it.sy, it.sz);
    _unitM.compose(_unitPos, _unitQuat, _unitScale);
    inst.setMatrixAt(i, _unitM);
  }
  inst.castShadow = cast;
  inst.receiveShadow = receive;
  if (roomId) {
    inst.userData.roomId = roomId;
    pickables3d.push(inst);
  }
  return inst;
}

function buildArchRailingSegment(parent, isNS, wx, floorY, wz, len, am) {
  if (am.isNatural) return;
  const span = Math.max(0.5, len);
  const thick = 0.085;
  const kickGeo = isNS ? new THREE.BoxGeometry(thick * 1.3, 0.11, span) : new THREE.BoxGeometry(span, 0.11, thick * 1.3);
  const midGeo = isNS ? new THREE.BoxGeometry(thick * 0.72, 0.045, span) : new THREE.BoxGeometry(span, 0.045, thick * 0.72);
  const topGeo = isNS ? new THREE.BoxGeometry(thick * 1.05, 0.06, span) : new THREE.BoxGeometry(span, 0.06, thick * 1.05);
  const postGeo = new THREE.BoxGeometry(thick, 0.86, thick);

  const kick = new THREE.Mesh(kickGeo, am.darkMetalMat);
  kick.position.set(wx, floorY + 0.055, wz);
  const mid = new THREE.Mesh(midGeo, am.darkMetalMat);
  mid.position.set(wx, floorY + 0.46, wz);
  const top = new THREE.Mesh(topGeo, am.trimMat);
  top.position.set(wx, floorY + 0.86, wz);
  kick.castShadow = top.castShadow = true;
  kick.receiveShadow = top.receiveShadow = true;
  parent.add(kick, mid, top);

  const postOff = span * 0.34;
  for (const off of [-postOff, postOff]) {
    const post = new THREE.Mesh(postGeo, am.darkMetalMat);
    post.position.set(wx + (isNS ? 0 : off), floorY + 0.43, wz + (isNS ? off : 0));
    post.castShadow = true;
    parent.add(post);
  }
}

function addCliffPlatformArch(parent, x, baseY, z, span, gap, rotateY, am) {
  const thickness = 0.62;
  const outerW = Math.max(2.4, span - 0.08);
  const innerW = outerW - thickness * 2;
  const rise = Math.min(gap * 0.55, innerW * 0.25);
  const springY = gap - rise - thickness;
  if (springY < 0.35) return;

  const profile = new THREE.Shape();
  profile.moveTo(-outerW * 0.5, springY);
  profile.quadraticCurveTo(0, gap, outerW * 0.5, springY);
  profile.lineTo(innerW * 0.5, springY);
  profile.quadraticCurveTo(0, springY + rise, -innerW * 0.5, springY);
  profile.closePath();

  const archGroup = new THREE.Group();
  archGroup.position.set(x, baseY, z);
  archGroup.rotation.y = rotateY;
  const stoneMat = am.cliffRetainingMat || am.pierMat;
  const archGeo = new THREE.ExtrudeGeometry(profile, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 12
  });
  archGeo.translate(0, 0, -thickness * 0.5);
  const arch = new THREE.Mesh(archGeo, stoneMat);
  arch.castShadow = true;
  arch.receiveShadow = true;
  archGroup.add(arch);

  const pierGeo = new THREE.BoxGeometry(thickness, springY, thickness);
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(side * (outerW * 0.5 - thickness * 0.5), springY * 0.5, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    archGroup.add(pier);
  }
  parent.add(archGroup);
}

function addPlatformUnderpassArches(parent, underpass, am) {
  const { lowerRoom, lowerComp, lowerFloorY, upperFloorY } = underpass;
  const baseY = renderYForWorldY(lowerFloorY);
  const topY = renderYForWorldY(upperFloorY) - 0.24;
  const gap = topY - baseY;
  if (gap < 2.4) return;

  const [x0, z0] = grid3DToWorld(lowerRoom.gx, lowerRoom.gz);
  const [x1, z1] = grid3DToWorld(lowerRoom.gx + lowerComp.w - 1, lowerRoom.gz + lowerComp.h - 1);
  const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
  addCliffPlatformArch(parent, cx, baseY, z0 - 1, lowerComp.w * CELL_SIZE, gap, 0, am);
  addCliffPlatformArch(parent, cx, baseY, z1 + 1, lowerComp.w * CELL_SIZE, gap, 0, am);
  addCliffPlatformArch(parent, x0 - 1, baseY, cz, lowerComp.h * CELL_SIZE, gap, Math.PI * 0.5, am);
  addCliffPlatformArch(parent, x1 + 1, baseY, cz, lowerComp.h * CELL_SIZE, gap, Math.PI * 0.5, am);
}

function getDoorHeightForWall(wallH) {
  const h = Math.max(2.4, Number(wallH) || 6.0);
  return h >= 4.2
    ? Math.min(3.72, +(h * 0.62).toFixed(2))
    : Math.min(2.68, Math.max(2.2, +(h * 0.88).toFixed(2)));
}

function buildArchPortalFrame3D(portal, px, baseY, pz, am, span = null, wallOpts = null) {
  const g = new THREE.Group();
  g.position.set(px, baseY, pz);
  g.rotation.y = portal.yaw || 0;

  const isIn = portal.role === "ingress";
  const isWarp = portal.role === "warp";
  const mainCol = portal.locked === true ? 0xf43f5e
    : portal.locked === false ? 0x10b981
    : isWarp ? 0xe879f9 : isIn ? 0x22d3ee : 0xf59e0b;
  const glowMat = new THREE.MeshStandardMaterial({
    color: srgbColor(mainCol), emissive: srgbColor(mainCol), emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.2
  });

  if (isWarp) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.16, 8), am.darkMetalMat);
    pad.position.y = 0.08; pad.castShadow = true; pad.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.06, 8, 8), am.trimMat);
    rim.rotation.x = Math.PI * 0.5; rim.position.y = 0.16;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.05, 16), glowMat);
    plate.position.y = 0.165;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.055, 8, 24), glowMat);
    halo.rotation.x = Math.PI * 0.5; halo.position.y = 1.25;
    sceneAnimRefs.spinRings.push({ mesh: halo, axis: "z", speed: 1.35 });
    g.add(pad, rim, plate, halo);
    return g;
  }

  const sp = span || { negHalf: 1.92, posHalf: 1.92, negTrimTile: true, posTrimTile: true };
  const leftX = -sp.negHalf;
  const rightX = sp.posHalf;
  const midX = (leftX + rightX) * 0.5;
  const totalW = rightX - leftX;
  const clearW = Math.max(2.0, totalW - 0.24);
  const wallH = Math.max(2.4, wallOpts?.wallH ?? (state.wallH || 6.0));
  const doorH = Math.max(1.6, wallOpts?.doorH ?? getDoorHeightForWall(wallH));
  const transomH = wallH - (doorH + 0.24);
  const showTransom = Boolean(wallOpts?.showTransom) && transomH >= 0.30;
  const jambH = showTransom ? wallH : doorH;
  const wallMat = wallOpts?.wallMat || am.wallMat;
  const zOff = 0.92;

  for (const sideX of [leftX, rightX]) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.30), am.darkMetalMat);
    boot.position.set(sideX, 0.08, zOff); boot.castShadow = true; boot.receiveShadow = true;
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, jambH, 0.26), am.darkMetalMat);
    jamb.position.set(sideX, jambH * 0.5, zOff); jamb.castShadow = true; jamb.receiveShadow = true;
    const inDir = sideX < midX ? 1 : -1;
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH - 0.34, 0.28), glowMat);
    inlay.position.set(sideX + inDir * 0.10, doorH * 0.5, zOff);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.30), am.trimMat);
    cap.position.set(sideX, doorH + 0.02, zOff);
    g.add(boot, jamb, inlay, cap);
    if (showTransom) {
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.34), am.trimMat);
      topCap.position.set(sideX, wallH + 0.03, zOff);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), am.lampGlowMat);
      finial.position.set(sideX, wallH + 0.34, zOff);
      g.add(topCap, finial);
    } else {
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), am.lampGlowMat);
      finial.position.set(sideX, doorH + 0.36, zOff);
      g.add(finial);
    }
  }

  if (!sp.negTrimTile || !sp.posTrimTile) {
    const stoop = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.24, 0.20, 0.56), am.darkMetalMat);
    stoop.position.set(midX, -0.10, zOff);
    stoop.castShadow = true; stoop.receiveShadow = true;
    g.add(stoop);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.26, 0.24, 0.26), wallMat);
  lintel.position.set(midX, doorH + 0.08, zOff); lintel.castShadow = true; lintel.receiveShadow = true;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.44, 0.085, 0.32), am.trimMat);
  cornice.position.set(midX, doorH + 0.23, zOff); cornice.castShadow = true;
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.32), am.trimMat);
  keystone.position.set(midX, doorH + 0.09, zOff);
  const beaconStrip = new THREE.Mesh(new THREE.BoxGeometry(clearW, 0.055, 0.28), glowMat);
  beaconStrip.position.set(midX, doorH - 0.06, zOff);
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(clearW, 0.05, 0.30), glowMat);
  thresh.position.set(midX, 0.025, zOff);
  g.add(lintel, cornice, keystone, beaconStrip, thresh);

  if (showTransom) {
    const transom = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.04, transomH, 0.16), wallMat);
    transom.position.set(midX, doorH + 0.24 + transomH * 0.5, zOff);
    transom.castShadow = true; transom.receiveShadow = true;
    const upperUnder = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.06, 0.08, 0.21), am.darkMetalMat);
    upperUnder.position.set(midX, wallH - 0.06, zOff);
    const upperCoping = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.08, 0.09, 0.25), am.trimMat);
    upperCoping.position.set(midX, wallH + 0.025, zOff);
    upperCoping.castShadow = true;
    g.add(transom, upperUnder, upperCoping);
  }

  if (portal.locked === true) {
    const sealMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.36, depthWrite: false });
    const seal = new THREE.Mesh(new THREE.BoxGeometry(clearW, doorH - 0.20, 0.08), sealMat);
    seal.position.set(midX, (doorH - 0.20) * 0.5 + 0.06, zOff);
    g.add(seal);
    sceneAnimRefs.bridges.push({ mat: sealMat, baseOpacity: 0.36, amp: 0.16, speed: 3.1, phase: px * 0.2 });
  }
  return g;
}

function buildArchStairFlight(parent, startVec, endVec, width, stepCount, am, accentHex, ctrlVec = null) {
  const flightGroup = new THREE.Group();
  const delta = new THREE.Vector3().subVectors(endVec, startVec);
  const horizLen = ctrlVec
    ? Math.hypot(ctrlVec.x - startVec.x, ctrlVec.z - startVec.z) + Math.hypot(endVec.x - ctrlVec.x, endVec.z - ctrlVec.z)
    : Math.hypot(delta.x, delta.z);
  const count = Math.max(4, stepCount || 8);
  const stepDepth = Math.max(0.28, horizLen / count);
  const stepRise = Math.abs(delta.y) / count;
  const treadThick = Math.max(0.11, Math.min(0.26, stepRise * 0.42));

  const stepGeo = new THREE.BoxGeometry(width, treadThick, stepDepth * 1.14);
  const nosingGeo = new THREE.BoxGeometry(width * 1.02, 0.04, 0.065);
  const nosingMat = accentHex ? new THREE.MeshStandardMaterial({
    color: srgbColor(accentHex), emissive: srgbColor(accentHex), emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.35
  }) : am.trimMat;

  let prevMid = null;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    let px, pz, yaw;
    if (ctrlVec) {
      const omt = 1 - t;
      px = omt * omt * startVec.x + 2 * omt * t * ctrlVec.x + t * t * endVec.x;
      pz = omt * omt * startVec.z + 2 * omt * t * ctrlVec.z + t * t * endVec.z;
      const tx = 2 * omt * (ctrlVec.x - startVec.x) + 2 * t * (endVec.x - ctrlVec.x);
      const tz = 2 * omt * (ctrlVec.z - startVec.z) + 2 * t * (endVec.z - ctrlVec.z);
      yaw = Math.atan2(tx, tz);
    } else {
      px = startVec.x + delta.x * t;
      pz = startVec.z + delta.z * t;
      yaw = Math.atan2(delta.x, delta.z);
    }
    const py = startVec.y + delta.y * t;

    const tread = new THREE.Mesh(stepGeo, am.corridorMat);
    tread.position.set(px, py - treadThick * 0.5, pz);
    tread.rotation.y = yaw;
    tread.castShadow = true; tread.receiveShadow = true;
    const stoneBase = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.16, 0.68, stepDepth * 1.18),
      am.cliffRetainingMat || am.pierMat
    );
    stoneBase.position.set(px, py - treadThick * 0.5 - 0.34, pz);
    stoneBase.rotation.y = yaw;
    stoneBase.castShadow = true; stoneBase.receiveShadow = true;

    const nosing = new THREE.Mesh(nosingGeo, nosingMat);
    nosing.position.set(px + Math.sin(yaw) * (stepDepth * 0.42), py + 0.015, pz + Math.cos(yaw) * (stepDepth * 0.42));
    nosing.rotation.y = yaw;
    flightGroup.add(stoneBase, tread, nosing);

    if (prevMid) {
      const segDx = px - prevMid.x, segDy = py - prevMid.y, segDz = pz - prevMid.z;
      const segLen = Math.hypot(segDx, segDy, segDz);
      const segYaw = Math.atan2(segDx, segDz);
      const segPitch = -Math.atan2(segDy, Math.hypot(segDx, segDz));
      const nx = Math.cos(segYaw) * (width * 0.52);
      const nz = -Math.sin(segYaw) * (width * 0.52);
      for (const sgn of [-1, 1]) {
        const str = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, segLen * 1.05), am.darkMetalMat);
        str.position.set((prevMid.x + px) * 0.5 + nx * sgn, (prevMid.y + py) * 0.5 - 0.10, (prevMid.z + pz) * 0.5 + nz * sgn);
        str.rotation.order = "YXZ"; str.rotation.y = segYaw; str.rotation.x = segPitch;
        str.castShadow = true;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, segLen * 1.06), am.trimMat);
        rail.position.set((prevMid.x + px) * 0.5 + nx * sgn, (prevMid.y + py) * 0.5 + 0.78, (prevMid.z + pz) * 0.5 + nz * sgn);
        rail.rotation.order = "YXZ"; rail.rotation.y = segYaw; rail.rotation.x = segPitch;
        flightGroup.add(str, rail);
      }
    }
    prevMid = { x: px, y: py, z: pz, yaw };
  }

  // Start & top newel posts
  const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.84, 8);
  const baseYaw = Math.atan2(delta.x, delta.z);
  const sideNx = Math.cos(baseYaw) * (width * 0.52), sideNz = -Math.sin(baseYaw) * (width * 0.52);
  for (const endP of [startVec, endVec]) {
    for (const sgn of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, am.darkMetalMat);
      post.position.set(endP.x + sideNx * sgn, endP.y + 0.42, endP.z + sideNz * sgn);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), am.trimMat);
      cap.position.set(endP.x + sideNx * sgn, endP.y + 0.86, endP.z + sideNz * sgn);
      flightGroup.add(post, cap);
    }
  }
  parent.add(flightGroup);
  return flightGroup;
}

function buildGravitonLift3D(wx, wz, y0, y1, storyH, am = null) {
  const matPack = am || getArchMaterials(state.faction);
  const lowY = renderYForWorldY(Math.min(y0, y1));
  const highY = renderYForWorldY(Math.max(y0, y1));
  const h = Math.max(storyH, highY - lowY);
  const g = new THREE.Group();
  g.position.set(wx, lowY, wz);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.64, h + 0.3, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.y = h * 0.5;
  g.add(beam);

  for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, h + 0.15, 0.09), matPack.darkMetalMat);
    rail.position.set(Math.cos(ang) * 0.88, h * 0.5, Math.sin(ang) * 0.88);
    rail.castShadow = true;
    g.add(rail);
  }

  for (const ry of [0.16, h * 0.5, h - 0.12]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.055, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.4 })
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ry;
    g.add(ring);
    sceneAnimRefs.spinRings.push({ mesh: ring, axis: "z", speed: 1.4 });
  }
  const ladder = build3DLadderMesh(0, 0, 0, 0, -1, h, false);
  g.add(ladder);
  return g;
}

function buildRoomPlatformUnderpasses(roomEntries) {
  const underpassesByRoom = new Map();
  for (const upper of roomEntries) {
    const upperRoom = upper.room, upperComp = upper.comp;
    if (upperComp.isMultiHub || upperComp.localMinY !== upperComp.localMaxY) continue;
    const upperFloorY = upperRoom.baseY + upperComp.localMinY;
    const underpasses = [];

    for (const lower of roomEntries) {
      const lowerRoom = lower.room, lowerComp = lower.comp;
      if (lowerRoom.id === upperRoom.id || lowerComp.isMultiHub || lowerComp.localMinY !== lowerComp.localMaxY) continue;
      if (lowerRoom.gx < upperRoom.gx || lowerRoom.gz < upperRoom.gz ||
          lowerRoom.gx + lowerComp.w > upperRoom.gx + upperComp.w ||
          lowerRoom.gz + lowerComp.h > upperRoom.gz + upperComp.h) continue;
      if (lowerComp.w > upperComp.w || lowerComp.h > upperComp.h ||
          (lowerComp.w === upperComp.w && lowerComp.h === upperComp.h)) continue;

      const lowerFloorY = lowerRoom.baseY + lowerComp.localMinY;
      if (lowerFloorY >= upperFloorY || (upperFloorY - lowerFloorY) * state.storyH < 2.4) continue;

      const cells = new Map();
      for (let lz = 0; lz < lowerComp.h; lz++) {
        for (let lx = 0; lx < lowerComp.w; lx++) {
          const idx = lz * lowerComp.w + lx;
          const cell = lowerComp.z[idx];
          if (cell === 6 || (cell === 1 && !lowerComp.doorOpenings.has(`${lx},${lz}`))) continue;
          const upperX = lowerRoom.gx + lx - upperRoom.gx;
          const upperZ = lowerRoom.gz + lz - upperRoom.gz;
          cells.set(`${upperX},${upperZ}`, lowerFloorY);
        }
      }
      if (!cells.size) continue;
      underpasses.push({ lowerRoom, lowerComp, lowerFloorY, upperFloorY, cells });
    }

    if (underpasses.length) underpassesByRoom.set(upperRoom.id, underpasses);
  }
  return underpassesByRoom;
}

let _medallionMat = null;
function getMedallionMat() {
  if (typeof document === 'undefined') {
    return new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.7 });
  }
  if (_medallionMat) return _medallionMat;
  const t = makeArchCanvasTexture(512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const c = s / 2;
    const ring = (rad, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(c, c, rad, 0, Math.PI * 2); ctx.stroke(); };
    ctx.fillStyle = "rgba(18,14,12,0.34)"; ctx.beginPath(); ctx.arc(c, c, 240, 0, Math.PI * 2); ctx.fill();
    ring(236, 6, "rgba(10,8,6,0.85)"); ring(228, 2, "rgba(226,190,120,0.55)");
    ring(190, 5, "rgba(10,8,6,0.8)"); ring(182, 2, "rgba(226,190,120,0.5)");
    ring(120, 5, "rgba(10,8,6,0.8)"); ring(60, 4, "rgba(10,8,6,0.8)");
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, r0 = 196, r1 = i % 2 ? 214 : 222;
      ctx.strokeStyle = "rgba(226,190,120,0.55)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(10,8,6,0.8)"; ctx.lineWidth = 4; ctx.beginPath();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 70 : 176; const px = c + Math.cos(a) * rr, py = c + Math.sin(a) * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = "rgba(226,190,120,0.45)"; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(a) * 176, c + Math.sin(a) * 176); ctx.stroke(); }
  }, { srgb: true });
  if (t && t.repeat) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  _medallionMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.85, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  CACHED_ARCH_MATS.add(_medallionMat);
  return _medallionMat;
}
function buildRootsInstanced(list, mat, roomId) {
  if (!list.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.1, 1, 5), mat, list.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  list.forEach((o, i) => {
    e.set(o.tz * 2.2 + Math.sin(o.rot) * 0.12, 0, -o.tx * 2.2 + Math.cos(o.rot) * 0.12);
    q.setFromEuler(e); p.set(o.x, o.y - o.len / 2, o.z); sc.set(1, o.len, 1);
    M.compose(p, q, sc); mesh.setMatrixAt(i, M);
  });
  mesh.castShadow = true; mesh.userData.roomId = roomId;
  return mesh;
}

function buildRoom3D(r, comp, maxY, minCanvasWorldY, platformUnderpasses = []) {
  const g = new THREE.Group();
  const factionKey = comp.factionKey || state.faction;
  const F = FACTIONS[factionKey];
  const am = getArchMaterials(factionKey);
  const storyH = state.storyH;
  const isSel = r.id === state.selectedRoomId;
  const P = (lx, lz) => grid3DToWorld(r.gx + lx, r.gz + lz);
  const M = new THREE.Matrix4();
  const C = new THREE.Color();

  const wallThick = 0.16;
  const fullWallH = Math.max(2.4, state.wallH || 6.0);
  const doorH = getDoorHeightForWall(fullWallH);
  const lowWallH = Math.min(1.15, Math.max(0.65, +(fullWallH * 0.18).toFixed(2)));
  const curbWallH = 0.14;
  const rubbleBoxes = [], bannerBoxes = [], mossBoxes = [], rootList = [];
  const SHELL = SHELL_TYPES[r.type] || null;
  const EDGE_ORDER = ["N", "E", "S", "W"];
  const wallStyleFor = (dx, dz) => {
    const k = dz < 0 ? "N" : dz > 0 ? "S" : dx > 0 ? "E" : "W";
    if (r.edgeWalls && r.edgeWalls[k]) return r.edgeWalls[k];
    if (r.wallStyle) return r.wallStyle;
    if (SHELL && SHELL.wall) {
      const rot = (((r.rot || 0) % 4) + 4) % 4;
      return SHELL.wall[EDGE_ORDER[(EDGE_ORDER.indexOf(k) - rot + 4) % 4]] || "full";
    }
    return "full";
  };
  const hash2 = (a, b, c) => { let h = (Math.round(a * 13.7) * 73856093) ^ (Math.round(b * 13.7) * 19349663) ^ (c * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

  // 1. Collect floor tiles + tactical 2m grid + tall thin architectural walls
  const tileEntries = [];
  const plinthEntries = [];
  const gridVerts = [];
  const wallBodies = [];
  const wallDarkTrims = [];
  const wallMetallicTrims = [];
  const wallSconces = [];
  const underPlatformCells = new Map();
  for (const underpass of platformUnderpasses) {
    if (underpass.upperFloorY > maxY) continue;
    for (const [key, floorY] of underpass.cells) {
      underPlatformCells.set(key, Math.max(underPlatformCells.get(key) ?? -Infinity, floorY));
    }
  }

  const emitTallWallSegmentBase = (wx, wz, wallBotY, topFloorY, wallTopY, segLen, isNS, dx, dz, isLow, isTrimmed, addPilaster, withTopCoping = true) => {
    const h = Math.max(0.28, wallTopY - wallBotY);
    if (!state.view3d.walls || isLow || !withTopCoping || h <= doorH + 0.45) {
      wallBodies.push({
        x: wx, y: wallBotY + h * 0.5, z: wz,
        sx: isNS ? wallThick : segLen, sy: h, sz: isNS ? segLen : wallThick
      });
      if (state.view3d.walls) {
        if (withTopCoping) {
          wallMetallicTrims.push({
            x: wx, y: wallTopY + 0.02, z: wz,
            sx: isNS ? wallThick + 0.08 : segLen + 0.02, sy: 0.08, sz: isNS ? segLen + 0.02 : wallThick + 0.08
          });
        }
        if (!isLow) {
          wallDarkTrims.push({
            x: wx, y: wallBotY + 0.09, z: wz,
            sx: isNS ? wallThick + 0.05 : segLen, sy: 0.18, sz: isNS ? segLen : wallThick + 0.05
          });
          if (addPilaster && !isTrimmed) {
            wallDarkTrims.push({
              x: wx, y: wallBotY + h * 0.5, z: wz,
              sx: 0.26, sy: h + 0.05, sz: 0.26
            });
            wallSconces.push({
              x: wx - dx * 0.15, y: Math.min(wallTopY - 0.5, topFloorY + Math.min(2.75, doorH * 0.72)), z: wz - dz * 0.15,
              sx: isNS ? 0.08 : 0.24, sy: 0.28, sz: isNS ? 0.24 : 0.08
            });
          }
        }
      }
      return;
    }

    let bandY = topFloorY + doorH + 0.14;
    if (bandY <= wallBotY + 0.6 || bandY >= wallTopY - 0.45) bandY = wallBotY + h * 0.58;
    const hLo = Math.max(0.25, (bandY - 0.04) - wallBotY);
    const hHi = Math.max(0.20, wallTopY - (bandY + 0.08));
    wallBodies.push({
      x: wx, y: wallBotY + hLo * 0.5, z: wz,
      sx: isNS ? wallThick : segLen, sy: hLo, sz: isNS ? segLen : wallThick
    });
    wallDarkTrims.push({
      x: wx, y: bandY, z: wz,
      sx: isNS ? wallThick + 0.06 : segLen + 0.02, sy: 0.12, sz: isNS ? segLen + 0.02 : wallThick + 0.06
    });
    wallMetallicTrims.push({
      x: wx, y: bandY + 0.075, z: wz,
      sx: isNS ? wallThick + 0.08 : segLen + 0.02, sy: 0.045, sz: isNS ? segLen + 0.02 : wallThick + 0.08
    });
    wallBodies.push({
      x: wx, y: bandY + 0.08 + hHi * 0.5, z: wz,
      sx: isNS ? wallThick : segLen, sy: hHi, sz: isNS ? segLen : wallThick
    });
    wallDarkTrims.push({
      x: wx, y: wallTopY - 0.06, z: wz,
      sx: isNS ? wallThick + 0.05 : segLen, sy: 0.08, sz: isNS ? segLen : wallThick + 0.05
    });
    wallMetallicTrims.push({
      x: wx, y: wallTopY + 0.025, z: wz,
      sx: isNS ? wallThick + 0.09 : segLen + 0.02, sy: 0.09, sz: isNS ? segLen + 0.02 : wallThick + 0.09
    });
    wallDarkTrims.push({
      x: wx, y: wallBotY + 0.09, z: wz,
      sx: isNS ? wallThick + 0.05 : segLen, sy: 0.18, sz: isNS ? segLen : wallThick + 0.05
    });
    if (addPilaster && !isTrimmed) {
      wallDarkTrims.push({ x: wx, y: wallBotY + h * 0.5, z: wz, sx: 0.26, sy: h + 0.06, sz: 0.26 });
      wallMetallicTrims.push({ x: wx, y: bandY, z: wz, sx: 0.32, sy: 0.10, sz: 0.32 });
      wallMetallicTrims.push({ x: wx, y: wallTopY + 0.03, z: wz, sx: 0.34, sy: 0.10, sz: 0.34 });
      wallSconces.push({
        x: wx - dx * 0.15, y: topFloorY + Math.min(2.75, doorH * 0.72), z: wz - dz * 0.15,
        sx: isNS ? 0.08 : 0.24, sy: 0.28, sz: isNS ? 0.24 : 0.08
      });
    }
  };

  const emitTallWallSegment = (wx, wz, wallBotY, topFloorY, wallTopY, segLen, isNS, dx, dz, isLow, isTrimmed, addPilaster, withTopCoping = true) => {
    const base = (top = wallTopY, low = isLow, cop = withTopCoping) =>
      emitTallWallSegmentBase(wx, wz, wallBotY, topFloorY, top, segLen, isNS, dx, dz, low, isTrimmed, addPilaster, cop);
    const style = wallStyleFor(dx, dz);
    const h = wallTopY - wallBotY, half = segLen / 2;
    if (!state.view3d.walls || isLow || isTrimmed || h <= doorH + 0.45) return base();
    const box = (arr, t0, t1, y0, y1, th = wallThick) => arr.push({
      x: isNS ? wx : wx + (t0 + t1) / 2, y: (y0 + y1) / 2, z: isNS ? wz + (t0 + t1) / 2 : wz,
      sx: isNS ? th : (t1 - t0), sy: y1 - y0, sz: isNS ? (t1 - t0) : th
    });
    if (style === "open") return base(topFloorY + 0.16, true, false);
    if (style === "railing") {
      box(wallBodies, -half, half, wallBotY, topFloorY + 0.22, wallThick + 0.06);
      box(wallMetallicTrims, -half, half, topFloorY + 0.98, topFloorY + 1.06, 0.1);
      for (let t = -half + 0.2; t < half; t += 0.5) box(wallDarkTrims, t - 0.03, t + 0.03, topFloorY + 0.22, topFloorY + 0.98, 0.06);
      box(wallDarkTrims, -half, -half + 0.12, topFloorY + 0.22, topFloorY + 1.12, 0.14);
      return;
    }
    if (style === "ruined") {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const t0 = -half + i * segLen / n, t1 = t0 + segLen / n;
        const rh = h * (0.2 + 0.8 * hash2(wx + i, wz - i, 1));
        box(wallBodies, t0 + 0.01, t1 - 0.01, wallBotY, wallBotY + rh);
        if (rh < h * 0.9) box(wallDarkTrims, t0 + 0.12, t1 - 0.12, wallBotY + rh, wallBotY + rh + 0.14 + 0.2 * hash2(wx, wz + i, 2), wallThick * 0.7);
        const sz = 0.22 + 0.28 * hash2(wx + i, wz, 3), off = 0.35 + 0.7 * hash2(wx, wz + i, 4);
        const ax = (t0 + t1) / 2;
        rubbleBoxes.push({
          x: (isNS ? wx : wx + ax) - dx * off, y: topFloorY + sz * 0.5, z: (isNS ? wz + ax : wz) - dz * off,
          sx: sz * (1 + hash2(wx, wz, 5)), sy: sz, sz: sz * (1 + hash2(wz, wx, 6))
        });
      }
      return;
    }
    if (style === "arched") {
      const pier = segLen * 0.22, openTop = topFloorY + Math.min(doorH * 0.92, h - 0.9);
      box(wallBodies, -half, -half + pier, wallBotY, wallTopY);
      box(wallBodies, half - pier, half, wallBotY, wallTopY);
      box(wallBodies, -half + pier - 0.02, half - pier + 0.02, openTop, wallTopY);
      box(wallMetallicTrims, -half + pier, -half + pier + 0.3, openTop - 0.28, openTop, wallThick + 0.1);
      box(wallMetallicTrims, half - pier - 0.3, half - pier, openTop - 0.28, openTop, wallThick + 0.1);
      box(wallMetallicTrims, -0.16, 0.16, openTop - 0.08, openTop + 0.3, wallThick + 0.12);
      box(wallMetallicTrims, -half, half, wallTopY, wallTopY + 0.08, wallThick + 0.08);
      return;
    }
    if (style === "windowed") {
      const sill = topFloorY + 1.15, head = topFloorY + Math.min(2.7, h - 0.7);
      if (head - sill < 0.6) return base();
      box(wallBodies, -half, half, wallBotY, sill);
      box(wallBodies, -half, half, head, wallTopY);
      box(wallDarkTrims, -0.07, 0.07, sill, head, wallThick + 0.04);
      box(wallMetallicTrims, -half, half, sill, sill + 0.06, wallThick + 0.1);
      box(wallMetallicTrims, -half, half, head - 0.06, head, wallThick + 0.08);
      box(wallMetallicTrims, -half, half, wallTopY, wallTopY + 0.08, wallThick + 0.08);
      return;
    }
    // full masonry wall: base + crenellated coping + occasional banner
    base();
    if (withTopCoping) {
      for (const t of [-half * 0.5, half * 0.5]) box(wallBodies, t - 0.27, t + 0.27, wallTopY + 0.06, wallTopY + 0.46, wallThick + 0.06);
    }
    if (addPilaster && hash2(wx, wz, 7) < 0.5) {
      const yb1 = Math.min(wallTopY - 0.6, topFloorY + doorH * 1.05), yb0 = yb1 - 1.6;
      if (yb0 > topFloorY + 0.4) bannerBoxes.push({
        x: wx - dx * 0.12 + (isNS ? 0 : 0.6), y: (yb0 + yb1) / 2, z: wz - dz * 0.12 + (isNS ? 0.6 : 0),
        sx: isNS ? 0.05 : 0.6, sy: yb1 - yb0, sz: isNS ? 0.6 : 0.05
      });
    }
  };

  const emitCornerPilaster = (pxC, pzC, wallBotY, topFloorY, wallTopY, isLow) => {
    const h = Math.max(0.28, wallTopY - wallBotY);
    wallDarkTrims.push({ x: pxC, y: wallBotY + h * 0.5, z: pzC, sx: 0.28, sy: h + 0.06, sz: 0.28 });
    wallMetallicTrims.push({ x: pxC, y: wallTopY + 0.03, z: pzC, sx: 0.34, sy: 0.10, sz: 0.34 });
    if (!isLow && h > doorH + 0.45) {
      let bandY = topFloorY + doorH + 0.14;
      if (bandY <= wallBotY + 0.6 || bandY >= wallTopY - 0.45) bandY = wallBotY + h * 0.58;
      wallMetallicTrims.push({ x: pxC, y: bandY, z: pzC, sx: 0.34, sy: 0.10, sz: 0.34 });
    }
  };

  let hubMcMap = null;
  let hubColLevels = null;
  if (comp.isMultiHub) {
    const mcMap = new Map();
    const colLevels = new Map();
    hubMcMap = mcMap;
    hubColLevels = colLevels;
    for (const mc of comp.bp.multiCells) {
      mcMap.set(`${mc.lx},${mc.ly},${mc.lz}`, mc);
      const wy = r.baseY + mc.ly;
      if (wy > maxY) continue;
      const ck = `${mc.lx},${mc.lz}`;
      if (!colLevels.has(ck)) colLevels.set(ck, []);
      colLevels.get(ck).push(mc.ly);
      tileEntries.push({
        lx: mc.lx, lz: mc.lz, ly: mc.ly, wy,
        colorOverride: mc.colorOverride, isDoor: false, isBorder: false
      });
      if (mc.ly === comp.localMinY) {
        plinthEntries.push({ lx: mc.lx, lz: mc.lz, wy });
      }
      if (state.view3d.grid) {
        const [gx, gz] = P(mc.lx, mc.lz);
        const gy = renderYForWorldY(wy) + 0.015;
        gridVerts.push(
          gx - 1, gy, gz - 1, gx + 1, gy, gz - 1,
          gx + 1, gy, gz - 1, gx + 1, gy, gz + 1,
          gx + 1, gy, gz + 1, gx - 1, gy, gz + 1,
          gx - 1, gy, gz + 1, gx - 1, gy, gz - 1
        );
      }
    }
    for (const arr of colLevels.values()) arr.sort((a, b) => a - b);

    // Track stair/bridge/ramp mouths on each hub level so upper railings stay cleanly open
    const hubOpenMouths = [];
    for (const st of (comp.bp.customStairs || [])) {
      hubOpenMouths.push({ x: st.x0, z: st.z0, y: Math.round(st.y0) });
      hubOpenMouths.push({ x: st.x1, z: st.z1, y: Math.round(st.y1) });
    }
    for (const br of (comp.bp.customBridges || [])) {
      hubOpenMouths.push({ x: br.x0, z: br.z0, y: Math.round(br.y0) });
      hubOpenMouths.push({ x: br.x1, z: br.z1, y: Math.round(br.y0) });
    }
    for (const rm of (comp.bp.customRamps || [])) {
      hubOpenMouths.push({ x: rm.x0, z: rm.z0, y: Math.round(rm.y0) });
      hubOpenMouths.push({ x: rm.x1, z: rm.z1, y: Math.round(rm.y1) });
    }
    const isNearOpenMouth = (lx, lz, ly, dx, dz) => {
      const ex = lx + dx * 0.5, ez = lz + dz * 0.5;
      return hubOpenMouths.some(m => Math.abs(m.y - ly) <= 0.4 && Math.hypot(ex - m.x, ez - m.z) < 1.35);
    };

    const placedHubCorner = new Set();
    for (const mc of comp.bp.multiCells) {
      const wy = r.baseY + mc.ly;
      if (wy > maxY) continue;
      const [px, pz] = P(mc.lx, mc.lz);
      const topY = renderYForWorldY(wy);
      const isOuterCoord = (nx, nz) => nx < 0 || nz < 0 || nx >= comp.w || nz >= comp.h;
      const lyList = colLevels.get(`${mc.lx},${mc.lz}`) || [];
      const aboveLy = lyList.find(v => v > mc.ly);

      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (mcMap.has(`${mc.lx + dx},${mc.ly},${mc.lz + dz}`)) continue;
        const tr = getWallEdgeTrimForCell(comp, mc.lx, mc.lz, mc.ly, dx, dz, mcMap, r.id);
        if (tr.skip || tr.startFrac >= tr.endFrac) continue;
        const isNS = Math.abs(dx) > 0;
        const outerVoid = isOuterCoord(mc.lx + dx, mc.lz + dz);
        const axX = isNS ? 0 : 1, axZ = isNS ? 1 : 0;
        const segLen = (tr.endFrac - tr.startFrac) * 2.0 + 0.02;
        const shiftM = ((tr.startFrac + tr.endFrac) * 0.5 - 0.5) * 2.0;
        const isTrimmed = tr.startFrac > 0 || tr.endFrac < 1;

        if (outerVoid && !mc.parapetOnly) {
          const isFrontFace = (dx > 0 || dz > 0);
          const useLow = !state.view3d.walls || (state.view3d.cutaway && isFrontFace);
          const wx = px + dx * 0.92 + axX * shiftM, wz = pz + dz * 0.92 + axZ * shiftM;
          if (aboveLy !== undefined) {
            const ceilY = renderYForWorldY(r.baseY + aboveLy) - 0.04;
            if (!useLow) {
              emitTallWallSegment(wx, wz, topY - 0.04, topY, ceilY, segLen, isNS, dx, dz, false, isTrimmed, (mc.lx + mc.lz) % 4 === 0, false);
            } else {
              const lowTop = Math.min(ceilY - 0.12, topY + (!state.view3d.walls ? curbWallH : lowWallH));
              emitTallWallSegment(wx, wz, topY - 0.04, topY, Math.max(topY + 0.14, lowTop), segLen, isNS, dx, dz, true, isTrimmed, false, true);
            }
          } else {
            const aboveH = !state.view3d.walls ? curbWallH : useLow ? lowWallH : fullWallH;
            emitTallWallSegment(wx, wz, topY - 0.04, topY, topY + aboveH, segLen, isNS, dx, dz, useLow, isTrimmed, (mc.lx + mc.lz) % 4 === 0, true);
          }
        } else if ((mc.parapetOnly || mc.ly > 0) && !isNearOpenMouth(mc.lx, mc.lz, mc.ly, dx, dz)) {
          buildArchRailingSegment(g, isNS, px + dx * 0.92 + axX * shiftM, topY, pz + dz * 0.92 + axZ * shiftM, segLen, am);
        }
      }

      if (aboveLy === undefined && !mc.parapetOnly && state.view3d.walls) {
        for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          if (isOuterCoord(mc.lx + cx, mc.lz) && !mcMap.has(`${mc.lx + cx},${mc.ly},${mc.lz}`) &&
              isOuterCoord(mc.lx, mc.lz + cz) && !mcMap.has(`${mc.lx},${mc.ly},${mc.lz + cz}`)) {
            const lowCorner = state.view3d.cutaway && (cx > 0 || cz > 0);
            const pxC = px + cx * 0.92, pzC = pz + cz * 0.92;
            const pck = `${mc.ly}:${pxC.toFixed(2)},${pzC.toFixed(2)}`;
            if (placedHubCorner.has(pck)) continue;
            placedHubCorner.add(pck);
            emitCornerPilaster(pxC, pzC, topY - 0.04, topY, topY + (lowCorner ? lowWallH : fullWallH), lowCorner);
          }
        }
      }
    }
  } else {
    // Non-hub room: walkable tiles + matched border apron on non-door z===1 perimeter cells
    const isVoidAt = (nx, nz) => {
      if (nx < 0 || nz < 0 || nx >= comp.w || nz >= comp.h) return true;
      return comp.z[nz * comp.w + nx] === 6;
    };
    const isWallSolid = (nx, nz) => {
      if (nx < 0 || nz < 0 || nx >= comp.w || nz >= comp.h) return false;
      return comp.z[nz * comp.w + nx] === 1 && !comp.doorOpenings.has(`${nx},${nz}`);
    };
    const adjMaxFloorElev = (lx, lz, fallback) => {
      let found = -99;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = lx + dx, nz = lz + dz;
        if (nx < 0 || nz < 0 || nx >= comp.w || nz >= comp.h) continue;
        const nv = comp.z[nz * comp.w + nx];
        if (nv !== 6 && nv !== 1) found = Math.max(found, comp.elev[nz * comp.w + nx]);
      }
      if (found === -99) {
        for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const nx = lx + dx, nz = lz + dz;
          if (nx < 0 || nz < 0 || nx >= comp.w || nz >= comp.h) continue;
          const nv = comp.z[nz * comp.w + nx];
          if (nv !== 6 && nv !== 1) found = Math.max(found, comp.elev[nz * comp.w + nx]);
        }
      }
      return found > -99 ? found : fallback;
    };

    const placedCornerPilaster = new Set();

    for (let lz = 0; lz < comp.h; lz++) {
      for (let lx = 0; lx < comp.w; lx++) {
        const zv = comp.z[lz * comp.w + lx];
        if (zv === 6) continue;
        const key = `${lx},${lz}`;
        const isWallCell = zv === 1 && !comp.doorOpenings.has(key);

        if (!isWallCell) {
          const le = getEffectiveElev(comp, lx, lz);
          const wy = r.baseY + le;
          if (wy > maxY) continue;
          tileEntries.push({ lx, lz, ly: le, wy, colorOverride: null, isDoor: zv === 2, isBorder: false });
          if (le === comp.localMinY) plinthEntries.push({ lx, lz, wy });

          if (state.view3d.grid) {
            const [gx, gz] = P(lx, lz);
            const gy = renderYForWorldY(wy) + 0.015;
            gridVerts.push(
              gx - 1, gy, gz - 1, gx + 1, gy, gz - 1,
              gx + 1, gy, gz - 1, gx + 1, gy, gz + 1,
              gx + 1, gy, gz + 1, gx - 1, gy, gz + 1,
              gx - 1, gy, gz + 1, gx - 1, gy, gz - 1
            );
          }
        } else {
          const we = comp.elev[lz * comp.w + lx];
          const adjE = adjMaxFloorElev(lx, lz, we);
          const apronLy = Math.max(we, adjE);
          const apronWy = r.baseY + apronLy;
          const baseWy = r.baseY + we;

          if (apronWy <= maxY) {
            tileEntries.push({ lx, lz, ly: apronLy, wy: apronWy, colorOverride: null, isDoor: false, isBorder: true });
            if (apronLy === comp.localMinY && baseWy === apronWy) plinthEntries.push({ lx, lz, wy: apronWy });
          }

          if (baseWy > maxY) continue;
          const clampedTopLy = Math.min(apronLy, maxY - r.baseY);
          const wallBotY = renderYForWorldY(baseWy) - 0.04;
          const topFloorY = renderYForWorldY(r.baseY + clampedTopLy);
          const [px, pz] = P(lx, lz);

          const voidDirs = [];
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (isVoidAt(lx + dx, lz + dz)) voidDirs.push([dx, dz]);
          }

          for (const [dx, dz] of voidDirs) {
            const tr = getWallEdgeTrimForCell(comp, lx, lz, 0, dx, dz, null, r.id);
            if (tr.skip || tr.startFrac >= tr.endFrac) continue;
            const isNS = Math.abs(dx) > 0;
            const isFrontFace = (dx > 0 || dz > 0);
            const useLow = !state.view3d.walls || (state.view3d.cutaway && isFrontFace);
            const aboveH = !state.view3d.walls ? curbWallH : useLow ? lowWallH : fullWallH;
            const wallTopY = topFloorY + aboveH;
            const axX = isNS ? 0 : 1, axZ = isNS ? 1 : 0;
            const segLen = (tr.endFrac - tr.startFrac) * 2.0 + 0.02;
            const shiftM = ((tr.startFrac + tr.endFrac) * 0.5 - 0.5) * 2.0;
            const isTrimmed = tr.startFrac > 0 || tr.endFrac < 1;
            const wx = px + dx * 0.92 + axX * shiftM, wz = pz + dz * 0.92 + axZ * shiftM;
            emitTallWallSegment(wx, wz, wallBotY, topFloorY, wallTopY, segLen, isNS, dx, dz, useLow, isTrimmed, (lx + lz) % 4 === 0, true);
          }

          // Convex corner pilasters + concave L/oct elbow corner pilasters
          if (state.view3d.walls) {
            const hasE = voidDirs.some(d => d[0] === 1), hasW = voidDirs.some(d => d[0] === -1);
            const hasS = voidDirs.some(d => d[1] === 1), hasN = voidDirs.some(d => d[1] === -1);
            const cornerOffsets = [];
            if (hasW && hasN) cornerOffsets.push([-1, -1, false]);
            if (hasE && hasN) cornerOffsets.push([1, -1, state.view3d.cutaway]);
            if (hasW && hasS) cornerOffsets.push([-1, 1, state.view3d.cutaway]);
            if (hasE && hasS) cornerOffsets.push([1, 1, state.view3d.cutaway]);
            for (const [ddx, ddz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
              if (!isVoidAt(lx + ddx, lz) && !isVoidAt(lx, lz + ddz) && isVoidAt(lx + ddx, lz + ddz)) {
                const lowCorner = state.view3d.cutaway && (ddx > 0 || ddz > 0);
                cornerOffsets.push([ddx, ddz, lowCorner]);
              }
            }
            for (const [cx, cz, lowCorner] of cornerOffsets) {
              const pxC = px + cx * 0.92, pzC = pz + cz * 0.92;
              const ck = `${pxC.toFixed(2)},${pzC.toFixed(2)}`;
              if (placedCornerPilaster.has(ck)) continue;
              placedCornerPilaster.add(ck);
              const aboveH = lowCorner ? lowWallH : fullWallH;
              emitCornerPilaster(pxC, pzC, wallBotY, topFloorY, topFloorY + aboveH, lowCorner);
            }
          }
        }
      }
    }
  }

  // Emit batched floor slabs
  if (tileEntries.length) {
    const tilesMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.98, 0.24, 1.98),
      am.floorMat,
      tileEntries.length
    );
    tileEntries.forEach((te, i) => {
      const [px, pz] = P(te.lx, te.lz);
      M.makeTranslation(px, renderYForWorldY(te.wy) - 0.12, pz);
      tilesMesh.setMatrixAt(i, M);
      C.set(te.colorOverride || (te.isBorder ? am.borderHex : am.floorHex));
      if (state.view3d.elevTint && !te.colorOverride) {
        applyElevColor3d(C, te.ly);
        if (te.ly === 0 && te.isDoor) C.lerp(new THREE.Color(0xfbbf24), 0.26);
      }
      C.multiplyScalar(0.88 + 0.22 * hash2(te.lx, te.lz, 11 + te.ly));
      if (typeof C.convertSRGBToLinear === "function") C.convertSRGBToLinear();
      tilesMesh.setColorAt(i, C);
    });
    tilesMesh.instanceColor.needsUpdate = true;
    tilesMesh.castShadow = true;
    tilesMesh.receiveShadow = true;
    tilesMesh.userData.roomId = r.id;
    tilesMesh.userData.walkableSurface = true;
    pickables3d.push(tilesMesh);
    g.add(tilesMesh);
  }

  // Carved rune medallion at the centre of larger flat floors
  if (tileEntries.length && !comp.isMultiHub && Math.min(comp.w, comp.h) >= 9) {
    const cxm = (comp.w - 1) / 2, czm = (comp.h - 1) / 2;
    const rad = Math.min(3, Math.floor(Math.min(comp.w, comp.h) / 2) - 2);
    const wyAt = new Map(tileEntries.map(t => [`${t.lx},${t.lz}`, t.wy]));
    const c0 = wyAt.get(`${Math.floor(cxm)},${Math.floor(czm)}`);
    let flat = c0 !== undefined;
    for (let zz = Math.floor(czm - rad); flat && zz <= Math.ceil(czm + rad); zz++)
      for (let xx = Math.floor(cxm - rad); xx <= Math.ceil(cxm + rad); xx++)
        if (wyAt.get(`${xx},${zz}`) !== c0) { flat = false; break; }
    if (flat) {
      const [mx, mz] = P(cxm, czm);
      const size = (rad * 2 + 1) * 2 * 0.96;
      const med = new THREE.Mesh(new THREE.PlaneGeometry(size, size), getMedallionMat());
      med.rotation.x = -Math.PI / 2;
      med.position.set(mx, renderYForWorldY(c0) + 0.012, mz);
      med.receiveShadow = true;
      g.add(med);
    }
  }

  // Dark diorama under-plinth replaced by full 3-Layer High Cliff / Platform Architecture
  const subFloorY = renderYForWorldY(minCanvasWorldY) - 3.6;
  const cliffRetainingBoxes = [];
  const cliffCapBoxes = [];
  const cliffRockBoxes = [];
  const brazierSpots = [];

  if (tileEntries.length) {
    const cellWyMap = new Map();
    for (const te of tileEntries) {
      const ck = `${te.lx},${te.lz}`;
      const prev = cellWyMap.get(ck);
      if (prev === undefined || te.wy > prev) cellWyMap.set(ck, te.wy);
    }

    const placedCliffCorner = new Set();
    const autoTierStairKeys = new Set();

    for (const te of tileEntries) {
      const [px, pz] = P(te.lx, te.lz);
      const topY = renderYForWorldY(te.wy);
      const slabBotY = topY - 0.24;
      const totalDrop = Math.max(1.4, slabBotY - subFloorY);
      const retH = Math.min(1.75, Math.max(0.82, totalDrop * 0.26));
      const retBotY = slabBotY - retH;
      const rockH = Math.max(0.45, retBotY - subFloorY);

      const lowerPlatformY = underPlatformCells.get(`${te.lx},${te.lz}`);
      const opensUnderpass = lowerPlatformY !== undefined && te.wy > lowerPlatformY;
      if (!opensUnderpass) {
        cliffRetainingBoxes.push({
          x: px, y: slabBotY - retH * 0.5, z: pz,
          sx: 1.96, sy: retH, sz: 1.96
        });
        cliffRockBoxes.push({
          x: px, y: subFloorY + rockH * 0.5, z: pz,
          sx: 1.88, sy: rockH, sz: 1.88
        });
      }

      // 2. Exposed outer cliff edges & internal multi-tier cliff step faces
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nWy = cellWyMap.get(`${te.lx + dx},${te.lz + dz}`);
        const isOuter = nWy === undefined;
        const isStepDown = nWy !== undefined && nWy < te.wy;
        if (!isOuter && !isStepDown) continue;

        const isNS = Math.abs(dx) > 0;
        const edgeX = px + dx * 0.98, edgeZ = pz + dz * 0.98;
        // Projecting carved stone platform curb lip
        cliffCapBoxes.push({
          x: edgeX, y: topY - 0.14, z: edgeZ,
          sx: isNS ? 0.24 : 2.06, sy: 0.22, sz: isNS ? 2.06 : 0.24
        });

        const stepFloorY = isStepDown ? renderYForWorldY(nWy) : subFloorY;
        const ledgeY = isStepDown ? Math.max(stepFloorY + 0.12, retBotY) : retBotY;
        cliffCapBoxes.push({
          x: px + dx * 1.03, y: ledgeY, z: pz + dz * 1.03,
          sx: isNS ? 0.28 : 2.08, sy: 0.24, sz: isNS ? 2.08 : 0.28
        });

        if (isOuter) {
          // Craggy faceted cliff rock strata & tapered rock spurs descending into the chasm
          const hsh = (((r.gx + te.lx) * 73856093) ^ ((r.gz + te.lz) * 19349663) ^ ((dx + 2) * 83492791) ^ ((dz + 2) * 297121507)) >>> 0;
          const cragH1 = Math.max(0.6, rockH * (0.46 + (hsh % 18) * 0.01));
          const cragW1 = 1.42 + ((hsh >>> 4) % 44) * 0.01;
          const shift1 = (((hsh >>> 7) % 9) - 4) * 0.05;
          cliffRockBoxes.push({
            x: px + dx * 1.05 + (isNS ? 0 : shift1),
            y: retBotY - cragH1 * 0.5 - 0.06,
            z: pz + dz * 1.05 + (isNS ? shift1 : 0),
            sx: isNS ? 0.38 : cragW1,
            sy: cragH1,
            sz: isNS ? cragW1 : 0.38
          });

          const cragH2 = Math.max(0.8, rockH * (0.76 + ((hsh >>> 10) % 18) * 0.01));
          const cragW2 = 0.94 + ((hsh >>> 14) % 38) * 0.01;
          cliffRockBoxes.push({
            x: px + dx * 0.98 - (isNS ? 0 : shift1 * 0.7),
            y: retBotY - cragH2 * 0.5 - 0.22,
            z: pz + dz * 0.98 - (isNS ? shift1 * 0.7 : 0),
            sx: isNS ? 0.28 : cragW2,
            sy: cragH2,
            sz: isNS ? cragW2 : 0.28
          });

          // Deeper rock spur, mossy lip and hanging roots
          const cragH3 = Math.max(1.0, rockH * (0.9 + ((hsh >>> 18) % 10) * 0.01));
          const cragW3 = 0.6 + ((hsh >>> 20) % 30) * 0.01;
          cliffRockBoxes.push({
            x: px + dx * 0.9 - (isNS ? 0 : shift1 * 1.2), y: retBotY - cragH3 * 0.5 - 0.5, z: pz + dz * 0.9 - (isNS ? shift1 * 1.2 : 0),
            sx: isNS ? 0.3 : cragW3, sy: cragH3, sz: isNS ? cragW3 : 0.3
          });
          mossBoxes.push({ x: px + dx * 1.0, y: retBotY + 0.02, z: pz + dz * 1.0, sx: isNS ? 0.34 : 1.5, sy: 0.12, sz: isNS ? 1.5 : 0.34 });
          if (hsh % 3 === 0) rootList.push({ x: px + dx * 1.14, y: retBotY - 0.2, z: pz + dz * 1.14, len: 1.2 + ((hsh >>> 5) % 20) * 0.1, tx: dx * 0.15, tz: dz * 0.15, rot: (hsh % 628) / 100 });

          // Rhythmic square ashlar buttress piers every 3 tiles along outer cliff retaining walls
          if ((te.lx + te.lz) % 3 === 0) {
            const bx = px + dx * 1.08, bz = pz + dz * 1.08;
            cliffRetainingBoxes.push({
              x: bx, y: slabBotY - retH * 0.5, z: bz,
              sx: 0.54, sy: retH + 0.16, sz: 0.54
            });
            cliffCapBoxes.push({
              x: bx, y: topY - 0.11, z: bz,
              sx: 0.68, sy: 0.24, sz: 0.68
            });
            cliffCapBoxes.push({
              x: bx, y: retBotY, z: bz,
              sx: 0.72, sy: 0.24, sz: 0.72
            });
            cliffRockBoxes.push({
              x: bx - dx * 0.05, y: retBotY - rockH * 0.30, z: bz - dz * 0.05,
              sx: 0.44, sy: rockH * 0.58, sz: 0.44
            });
          }
        } else if (isStepDown && (te.wy - nWy) <= 2) {
          // Track internal multi-tier cliff step transitions for automatic stone step-stairs
          const tierKey = `${te.wy}->${nWy}:${dx},${dz}`;
          if (!autoTierStairKeys.has(tierKey) && te.lx > 1 && te.lx < comp.w - 2 && te.lz > 1 && te.lz < comp.h - 2) {
            const hasCustomStairNear = comp.isMultiHub && (comp.bp.customStairs || []).some(st =>
              Math.hypot(st.x0 - te.lx, st.z0 - te.lz) < 2.8 || Math.hypot(st.x1 - te.lx, st.z1 - te.lz) < 2.8
            );
            if (!hasCustomStairNear) {
              autoTierStairKeys.add(tierKey);
              const startV = new THREE.Vector3(px + dx * 0.65, topY, pz + dz * 0.65);
              const endV = new THREE.Vector3(px + dx * 2.15, renderYForWorldY(nWy), pz + dz * 2.15);
              buildArchStairFlight(g, startV, endV, 2.2, 6, am, am.trimHex);
            }
          }
        }
      }

      // 3. Heavy square corner buttress bastions & flaming stone corner braziers
      for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (cellWyMap.has(`${te.lx + cx},${te.lz}`) || cellWyMap.has(`${te.lx},${te.lz + cz}`)) continue;
        const cpx = px + cx * 1.04, cpz = pz + cz * 1.04;
        const cKey = `${cpx.toFixed(1)},${cpz.toFixed(1)}`;
        if (placedCliffCorner.has(cKey)) continue;
        placedCliffCorner.add(cKey);

        cliffRetainingBoxes.push({
          x: cpx, y: slabBotY - retH * 0.5, z: cpz,
          sx: 0.66, sy: retH + 0.20, sz: 0.66
        });
        cliffCapBoxes.push({
          x: cpx, y: topY - 0.10, z: cpz,
          sx: 0.82, sy: 0.26, sz: 0.82
        });
        cliffCapBoxes.push({
          x: cpx, y: retBotY, z: cpz,
          sx: 0.86, sy: 0.26, sz: 0.86
        });
        cliffRockBoxes.push({
          x: cpx - cx * 0.05, y: subFloorY + rockH * 0.52, z: cpz - cz * 0.05,
          sx: 0.56, sy: rockH * 0.96, sz: 0.56
        });

        const isLowCorner = !state.view3d.walls || (state.view3d.cutaway && (cx > 0 || cz > 0));
        if (isLowCorner) {
          brazierSpots.push({ x: cpx, y: topY, z: cpz });
        }
      }
    }

    const retInst = buildBoxInstanced(cliffRetainingBoxes, am.cliffRetainingMat || am.pierMat, r.id, true, true);
    if (retInst) g.add(retInst);
    const capInst = buildBoxInstanced(cliffCapBoxes, am.cliffCapMat || am.wallMat, r.id, true, true);
    if (capInst) g.add(capInst);
    const rockInst = buildBoxInstanced(cliffRockBoxes, am.cliffRockMat || am.pierMat, r.id, true, true);
    if (rockInst) g.add(rockInst);
    for (const underpass of platformUnderpasses) {
      if (underpass.upperFloorY <= maxY) addPlatformUnderpassArches(g, underpass, am);
    }

    for (const bz of brazierSpots) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.46), am.cliffCapMat || am.wallMat);
      ped.position.set(bz.x, bz.y + 0.36, bz.z);
      ped.castShadow = true; ped.receiveShadow = true;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.18, 8), am.darkMetalMat);
      bowl.position.set(bz.x, bz.y + 0.78, bz.z);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 7), am.brazierFlameMat || am.lampGlowMat);
      flame.position.set(bz.x, bz.y + 1.04, bz.z);
      sceneAnimRefs.flames.push({ flame, halo: null, phase: (bz.x * 0.37 + bz.z * 0.73) });
      g.add(ped, bowl, flame);
    }
  }

  // 2m Tactical Floor Grid Overlay
  if (state.view3d.grid && gridVerts.length && typeof THREE.BufferGeometry === "function" && typeof THREE.Float32BufferAttribute === "function") {
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridVerts, 3));
    const gridLines = new THREE.LineSegments(
      gridGeo,
      new THREE.LineBasicMaterial({ color: am.gridHex, transparent: true, opacity: am.gridOpacity })
    );
    g.add(gridLines);
  }

  // Emit batched thin architectural walls, dark pilasters/baseboards, metallic trims & warm sconces
  const wallMat = isSel ? am.wallSelectedMat : am.wallMat;
  const wInst = buildBoxInstanced(wallBodies, wallMat, r.id, true, true);
  if (wInst) g.add(wInst);
  const dInst = buildBoxInstanced(wallDarkTrims, am.darkMetalMat, r.id, true, true);
  if (dInst) g.add(dInst);
  const tInst = buildBoxInstanced(wallMetallicTrims, am.trimMat, null, true, false);
  if (tInst) g.add(tInst);
  const sInst = buildBoxInstanced(wallSconces, am.lampGlowMat, null, false, false);
  if (sInst) g.add(sInst);
  for (const [arr, mat, cast] of [[rubbleBoxes, am.cliffRetainingMat || am.pierMat, true], [bannerBoxes, am.bannerMat, false], [mossBoxes, am.mossMat, false]]) {
    const inst = buildBoxInstanced(arr, mat, null, cast, true);
    if (inst) g.add(inst);
  }
  const rootInst = buildRootsInstanced(rootList, am.rootMat, r.id);
  if (rootInst) g.add(rootInst);

  // Portals (double-wide sculpted architectural frames flush with tall thin perimeter walls)
  for (const p of comp.portals) {
    const wy = r.baseY + p.localY;
    if (wy > maxY) continue;
    const [px, pz] = P(p.lx, p.lz);
    const sp = getPortalDoorSpan(comp, p, hubMcMap, r.id);
    const isFrontFace = (p.dx > 0 || p.dz > 0);
    const isPortalCutaway = !state.view3d.walls || (state.view3d.cutaway && isFrontFace);
    let pWallH = fullWallH;
    let pDoorH = doorH;
    if (comp.isMultiHub && hubColLevels) {
      const aboveLy = (hubColLevels.get(`${p.lx},${p.lz}`) || []).find(v => v > p.localY);
      if (aboveLy !== undefined) {
        pWallH = Math.max(1.8, (aboveLy - p.localY) * storyH - 0.14);
        pDoorH = Math.min(doorH, Math.max(1.55, pWallH - 0.28));
      }
    }
    g.add(buildArchPortalFrame3D(
      { ...p, elev: p.localY },
      px, renderYForWorldY(wy), pz, am, sp,
      { wallH: pWallH, doorH: pDoorH, showTransom: state.view3d.walls && !isPortalCutaway, wallMat }
    ));
  }

  // Room items (props, cover, hazards, stairs, ladders, traps)
  for (const it of comp.items) {
    const le = it.ly !== undefined ? it.ly : getEffectiveElev(comp, it.x, it.y);
    const wy = r.baseY + le;
    if (wy > maxY) continue;
    const [px, pz] = P(it.x, it.y);
    const baseY = renderYForWorldY(wy);
    let m = null;

    if (it.k === "custom_prop" && it.propMeta) {
      m = buildDetailedSetPieceMesh(it.propMeta.kind, px, baseY, pz, storyH, it.propMeta);
    } else if (it.k === "ladder" || it.k === "central_ladder") {
      const ldx = it.dirX !== undefined ? it.dirX : 0;
      const ldz = it.k === "central_ladder" ? (it.dirZ || 0) : (it.dirZ !== undefined ? it.dirZ : (ldx === 0 ? -1 : 0));
      const ladSpan = (it.fromElev !== undefined && it.toElev !== undefined) ? Math.max(1, Math.abs(it.toElev - it.fromElev)) * storyH : storyH;
      const ladBaseY = it.fromElev !== undefined ? renderYForWorldY(r.baseY + Math.min(it.fromElev, it.toElev)) : baseY;
      m = build3DLadderMesh(px, ladBaseY, pz, ldx, ldz, ladSpan, it.k === "central_ladder");
    } else if (it.k === "portal_stair") {
      m = buildTransitionStairMesh(px, renderYForWorldY(r.baseY + it.fromElev), renderYForWorldY(r.baseY + it.toElev), pz, it.yaw);
    } else if (it.trapKind) {
      m = buildTrapSetPieceMesh(it.trapKind, px, baseY, pz, it);
      if (it.rotSteps && ["arrow_slit", "arrow_streak", "saw_blade"].includes(it.trapKind)) {
        m.rotation.y -= it.rotSteps * Math.PI * 0.5;
      }
    } else if (it.k === "high" || it.k === "low") {
      const shpMatch = (it.n || "").match(/\(([^)]+)\)/);
      const shp = shpMatch ? shpMatch[1] : (it.k === "high" ? "pillar" : "crate");
      const hsh = ((it.x * 73856093) ^ (it.y * 19349663)) >>> 0;
      m = buildDetailedCoverMesh(shp, px, baseY, pz, ((hsh >>> 8) % 4) * (Math.PI * 0.5), hsh, F);
    } else if (it.k === "set") {
      const sk = (it.n || "").includes("Vat") ? "smelting_vat"
        : (it.n || "").includes("Dreadnought") ? "dreadnought_hull"
        : (it.n || "").includes("Portal A") ? "portal_cyan"
        : (it.n || "").includes("Portal B") ? "portal_magenta"
        : "warding_crystal";
      m = buildDetailedSetPieceMesh(sk, px, baseY, pz, storyH);
    } else {
      const col = it.col || 0x38bdf8;
      const ht = it.k === "hazard" ? 0.1 : 1.25;
      m = new THREE.Mesh(
        new THREE.BoxGeometry(1.84 * (it.s || 1), ht, 1.84 * (it.s || 1)),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.18 })
      );
      m.position.set(px, baseY + ht * 0.5, pz);
    }
    if (m) {
      enableShadowsRecursive(m, it.k !== "hazard", true);
      g.add(m);
    }
  }

  // Multi-plane hub stairs, bridges, ramps
  if (comp.isMultiHub && comp.bp) {
    for (const st of (comp.bp.customStairs || [])) {
      const wy0 = r.baseY + st.y0, wy1 = r.baseY + st.y1;
      if (Math.max(wy0, wy1) > maxY) continue;
      const [sx0, sz0] = P(st.x0, st.z0), [sx1, sz1] = P(st.x1, st.z1);
      const cVec = (st.cx !== undefined && st.cz !== undefined) ? (() => {
        const [cxW, czW] = P(st.cx, st.cz);
        return new THREE.Vector3(cxW, (renderYForWorldY(wy0) + renderYForWorldY(wy1)) * 0.5, czW);
      })() : null;
      buildArchStairFlight(g, new THREE.Vector3(sx0, renderYForWorldY(wy0), sz0), new THREE.Vector3(sx1, renderYForWorldY(wy1), sz1), st.width || 1.4, st.steps || 8, am, st.trim || am.trimHex, cVec);
    }
    for (const br of (comp.bp.customBridges || [])) {
      const wy = r.baseY + br.y0;
      if (wy > maxY) continue;
      const [bx0, bz0] = P(br.x0, br.z0), [bx1, bz1] = P(br.x1, br.z1);
      const dx = bx1 - bx0, dz = bz1 - bz0;
      const spanLen = Math.max(1, Math.hypot(dx, dz));
      const bw = Math.min(7.2, Math.max(5.2, (br.width || 2.4) * 2.2));
      const brGrp = new THREE.Group();
      brGrp.position.set((bx0 + bx1) * 0.5, renderYForWorldY(wy), (bz0 + bz1) * 0.5);
      brGrp.rotation.y = Math.atan2(dx, dz);

      const isHL = br.style === "hardlight";
      const brCol = br.style === "hardlight" ? 0x38bdf8 : br.style === "black_ice" ? 0x0284c7 : br.style === "bone" ? 0xe2d9c5 : br.style === "rope_timber" ? 0x734d30 : F.mezz;
      const brMat = isHL
        ? new THREE.MeshStandardMaterial({ color: srgbColor(brCol), emissive: srgbColor(0x0284c7), emissiveIntensity: 0.75, transparent: true, opacity: 0.45, depthWrite: false, roughness: 0.18 })
        : new THREE.MeshStandardMaterial({ color: srgbColor(brCol), roughness: 0.5, metalness: 0.25 });
      const bm = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.20, spanLen), brMat);
      bm.position.y = -0.10;
      bm.userData.roomId = r.id;
      bm.userData.walkableSurface = true;
      pickables3d.push(bm);
      if (isHL) sceneAnimRefs.bridges.push({ mat: brMat, baseOpacity: 0.45, amp: 0.16, speed: 2.5, phase: bx0 * 0.1 });
      else { bm.castShadow = true; bm.receiveShadow = true; }
      const cliffSoffit = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.08, 0.72, spanLen + 0.08),
        am.cliffRetainingMat || am.pierMat
      );
      cliffSoffit.position.y = -0.56;
      cliffSoffit.castShadow = true; cliffSoffit.receiveShadow = true;
      brGrp.add(cliffSoffit, bm);
      for (const sgn of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, spanLen), am.darkMetalMat);
        curb.position.set(sgn * (bw * 0.48), 0.05, 0);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, spanLen), am.trimMat);
        rail.position.set(sgn * (bw * 0.48), 0.84, 0);
        brGrp.add(curb, rail);
      }
      g.add(brGrp);
    }
    for (const rm of (comp.bp.customRamps || [])) {
      const wy0 = r.baseY + rm.y0, wy1 = r.baseY + rm.y1;
      if (Math.max(wy0, wy1) > maxY) continue;
      const [rx0, rz0] = P(rm.x0, rm.z0), [rx1, rz1] = P(rm.x1, rm.z1);
      const y0 = renderYForWorldY(wy0), y1 = renderYForWorldY(wy1);
      const dx = rx1 - rx0, dz = rz1 - rz0, dy = y1 - y0;
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(rm.width || 2.0, 0.2, Math.max(1, Math.hypot(dx, dy, dz))), am.corridorMat);
      rMesh.position.set((rx0 + rx1) * 0.5, (y0 + y1) * 0.5, (rz0 + rz1) * 0.5);
      rMesh.rotation.order = "YXZ";
      rMesh.rotation.y = Math.atan2(dx, dz);
      rMesh.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
      rMesh.castShadow = true; rMesh.receiveShadow = true;
      rMesh.userData.roomId = r.id;
      rMesh.userData.walkableSurface = true;
      pickables3d.push(rMesh);
      const rampBase = new THREE.Mesh(
        new THREE.BoxGeometry((rm.width || 2.0) + 0.16, 0.68, Math.max(1, Math.hypot(dx, dy, dz)) + 0.16),
        am.cliffRetainingMat || am.pierMat
      );
      rampBase.position.copy(rMesh.position);
      rampBase.position.y -= 0.44;
      rampBase.rotation.copy(rMesh.rotation);
      rampBase.castShadow = true; rampBase.receiveShadow = true;
      g.add(rampBase, rMesh);
    }
  }

  // Puzzle channels, rotor, optics
  if (comp.isPuzzle && comp.puzzleSpec && comp.puzRuntime) {
    const spec = comp.puzzleSpec;
    for (const ch of (spec.channels || [])) {
      for (let i = 0; i < ch.pts.length - 1; i++) {
        const [x0, y0] = ch.pts[i], [x1, y1] = ch.pts[i + 1];
        const [wx0, wz0] = P(x0, y0), [wx1, wz1] = P(x1, y1);
        const wy0 = renderYForWorldY(r.baseY + comp.elev[y0 * comp.w + x0]) + 0.08;
        const wy1 = renderYForWorldY(r.baseY + comp.elev[y1 * comp.w + x1]) + 0.08;
        const dx = wx1 - wx0, dy = wy1 - wy0, dz = wz1 - wz0;
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.1, Math.max(0.5, Math.hypot(dx, dy, dz))),
          new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.72 })
        );
        seg.position.set((wx0 + wx1) * 0.5, (wy0 + wy1) * 0.5, (wz0 + wz1) * 0.5);
        seg.rotation.order = "YXZ";
        seg.rotation.y = Math.atan2(dx, dz);
        seg.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
        g.add(seg);
      }
    }
    if (spec.xRotor) {
      const xr = spec.xRotor;
      const [hx, hz] = P(xr.x, xr.y);
      const hy = renderYForWorldY(r.baseY + xr.elev) - 0.05;
      const armLen = xr.arm * 4 + 1.8;
      const cross = new THREE.Group();
      cross.position.set(hx, hy, hz);
      cross.rotation.y = (Number(comp.puzRuntime.facts[xr.phaseFact] || 0) % 2) * (Math.PI * 0.25);
      for (const rotA of [0, Math.PI * 0.5]) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, armLen), am.corridorMat);
        deck.rotation.y = rotA; deck.castShadow = true; deck.receiveShadow = true;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, armLen + 0.2), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
        rail.position.y = 0.14;
        rail.rotation.y = rotA;
        cross.add(deck, rail);
      }
      g.add(cross);
    }
    for (const bm of (spec.opticsBeams || [])) {
      const [bx0, bz0] = P(bm.x0, bm.y0), [bx1, bz1] = P(bm.x1, bm.y1);
      const by0 = renderYForWorldY(r.baseY + getEffectiveElev(comp, bm.x0, bm.y0)) + 1.1;
      const by1 = renderYForWorldY(r.baseY + getEffectiveElev(comp, bm.x1, bm.y1)) + 1.1;
      const dx = bx1 - bx0, dy = by1 - by0, dz = bz1 - bz0;
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, Math.max(0.5, Math.hypot(dx, dy, dz))), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      bMesh.position.set((bx0 + bx1) * 0.5, (by0 + by1) * 0.5, (bz0 + bz1) * 0.5);
      bMesh.rotation.order = "YXZ";
      bMesh.rotation.y = Math.atan2(dx, dz);
      bMesh.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
      g.add(bMesh);
    }
  }

  // Selection highlight frame
  if (isSel) {
    const [wx0, wz0] = P(0, 0);
    const [wx1, wz1] = P(comp.w - 1, comp.h - 1);
    const yLo = renderYForWorldY(r.baseY + comp.localMinY) - 0.35;
    const yHi = renderYForWorldY(Math.min(maxY, r.baseY + comp.localMaxY)) + (state.view3d.walls ? fullWallH + 0.25 : storyH * 0.95);
    const box = new THREE.Box3(
      new THREE.Vector3(Math.min(wx0, wx1) - 1.08, yLo, Math.min(wz0, wz1) - 1.08),
      new THREE.Vector3(Math.max(wx0, wx1) + 1.08, yHi, Math.max(wz0, wz1) + 1.08)
    );
    g.add(new THREE.Box3Helper(box, 0x22d3ee));
  }

  return g;
}

function buildConnection3D(conn, minCanvasWorldY, maxY, roomOwner = null) {
  if (!conn.fromWorld || !conn.toWorld || conn.kind === "broken") return null;
  const g = new THREE.Group();
  const isSel = conn.id === state.selectedConnId;
  const am = getArchMaterials(state.faction);
  const deckMat = isSel ? am.corridorSelMat : am.cliffCapMat || am.corridorMat;
  const subFloorY = renderYForWorldY(minCanvasWorldY) - 3.6;
  const bridgeW = Math.max(5.8, conn.resolvedStyle?.widthM || 6.4);
  const targetHalf = bridgeW * 0.5;
  const style = conn.resolvedStyle?.style || "passage";
  const owner = roomOwner || buildRoomOccupancyGrid();
  const CW = state.canvasW, CH = state.canvasH;
  const cliffRockBoxes = [];
  const cliffRetainingBoxes = [];
  const addCliffFoundation = (x, z, topY, width, depth) => {
    const height = topY - subFloorY;
    if (height <= 0.4) return;

    const retainingH = Math.min(1.65, Math.max(0.45, height * 0.26));
    const rockH = height - retainingH;
    if (rockH > 0.05) {
      cliffRockBoxes.push({
        x, y: subFloorY + rockH * 0.5, z,
        sx: Math.max(0.6, width - 0.36), sy: rockH, sz: Math.max(0.6, depth - 0.36)
      });
    }
    cliffRetainingBoxes.push({
      x, y: topY - retainingH * 0.5, z,
      sx: width + 0.08, sy: retainingH, sz: depth + 0.08
    });
  };

  const sideClearance = (gx, gz, sx, sz) => {
    let lim = targetHalf;
    for (let step = 1; step <= 2; step++) {
      const cx = gx + sx * step, cz = gz + sz * step;
      if (cx < 0 || cz < 0 || cx >= CW || cz >= CH) continue;
      const ov = owner[cz * CW + cx];
      if (ov >= 0 && ov < 10000) {
        lim = Math.min(lim, step === 1 ? 0.94 : 2.90);
        break;
      }
    }
    return lim;
  };

  if (conn.kind === "flush_threshold") {
    if (conn.fromWorld.y <= maxY) {
      const [wxA, wzA] = grid3DToWorld(conn.fromWorld.x, conn.fromWorld.z);
      const [wxB, wzB] = grid3DToWorld(conn.toWorld.x, conn.toWorld.z);
      const isNS = Math.abs(wxB - wxA) > Math.abs(wzB - wzA);
      const seam = new THREE.Mesh(
        isNS ? new THREE.BoxGeometry(0.42, 0.08, 3.68) : new THREE.BoxGeometry(3.68, 0.08, 0.42),
        isSel ? am.corridorSelMat : am.trimMat
      );
      seam.position.set((wxA + wxB) * 0.5, renderYForWorldY(conn.fromWorld.y) + 0.015, (wzA + wzB) * 0.5);
      seam.userData.connId = conn.id;
      seam.userData.walkableSurface = true;
      pickables3d.push(seam);
      g.add(seam);
    }
    return g;
  }

  const corrGridVerts = [];
  if (conn.path && conn.path.length) {
    const stairToIndices = new Set((conn.stairSegments || []).map(s => s.toIdx));
    const deckRects = [];
    const tileSpecs = [];

    // Seed endpoint protection rects for nodes so bridges merge cleanly onto node plazas without interior rails
    for (const epId of [conn.fromRoomId, conn.toRoomId]) {
      const nd = state.nodes.find(n => n.id === epId);
      if (nd) {
        const [nwx, nwz] = grid3DToWorld(nd.gx, nd.gz);
        deckRects.push({ minX: nwx - 3.9, maxX: nwx + 3.9, minZ: nwz - 3.9, maxZ: nwz + 3.9, py: nd.baseY });
      }
    }

    // Pass 1: Compute exact per-tile / per-bend wide bridge bounds & record deckRects
    conn.path.forEach((pt, idx) => {
      if (pt.y > maxY) return;
      const [wx, wz] = grid3DToWorld(pt.x, pt.z);
      const wy = renderYForWorldY(pt.y);
      const prev = idx > 0 ? conn.path[idx - 1] : conn.fromWorld;
      const next = idx < conn.path.length - 1 ? conn.path[idx + 1] : conn.toWorld;
      const inDx = Math.sign(pt.x - prev.x), inDz = Math.sign(pt.z - prev.z);
      const outDx = Math.sign(next.x - pt.x), outDz = Math.sign(next.z - pt.z);
      const isBend = (inDx !== outDx || inDz !== outDz) && ((inDx || inDz) && (outDx || outDz));

      let minXOff, maxXOff, minZOff, maxZOff;
      if (isBend) {
        minXOff = (inDx === 1 || outDx === -1) ? -1.01 : -sideClearance(pt.x, pt.z, -1, 0);
        maxXOff = (inDx === -1 || outDx === 1) ? 1.01 : sideClearance(pt.x, pt.z, 1, 0);
        minZOff = (inDz === 1 || outDz === -1) ? -1.01 : -sideClearance(pt.x, pt.z, 0, -1);
        maxZOff = (inDz === -1 || outDz === 1) ? 1.01 : sideClearance(pt.x, pt.z, 0, 1);
      } else {
        const horiz = Math.abs(outDx || inDx) >= Math.abs(outDz || inDz);
        if (horiz) {
          minXOff = -1.01; maxXOff = 1.01;
          minZOff = -sideClearance(pt.x, pt.z, 0, -1);
          maxZOff = sideClearance(pt.x, pt.z, 0, 1);
        } else {
          minZOff = -1.01; maxZOff = 1.01;
          minXOff = -sideClearance(pt.x, pt.z, -1, 0);
          maxXOff = sideClearance(pt.x, pt.z, 1, 0);
        }
      }

      const rect = {
        minX: wx + minXOff, maxX: wx + maxXOff,
        minZ: wz + minZOff, maxZ: wz + maxZOff,
        py: pt.y
      };
      deckRects.push(rect);
      tileSpecs.push({ pt, idx, wx, wz, wy, rect, isBend, inDx, inDz, outDx, outDz, prev, next });
    });

    const isInsideAnyOtherDeck = (px, pz, py, ownIdx) => {
      for (let i = 0; i < deckRects.length; i++) {
        if (i === ownIdx) continue;
        const rc = deckRects[i];
        if (Math.abs(rc.py - py) > 0.65) continue;
        if (px > rc.minX + 0.18 && px < rc.maxX - 0.18 && pz > rc.minZ + 0.18 && pz < rc.maxZ - 0.18) {
          return true;
        }
      }
      return false;
    };

    const emitSideBarrier = (isNS, rx, wy, rz, len, py, ownRectIdx) => {
      // Sample 2-meter sub-segments along long bend edges so overlapping junction zones stay completely open
      const count = Math.max(1, Math.round(len / 2.0));
      const subLen = len / count;
      for (let k = 0; k < count; k++) {
        const off = -len * 0.5 + (k + 0.5) * subLen;
        const sx = rx + (isNS ? 0 : off);
        const sz = rz + (isNS ? off : 0);
        if (isInsideAnyOtherDeck(sx, sz, py, ownRectIdx)) continue;
        if (style === "fortified") {
          const wall = new THREE.Mesh(
            isNS ? new THREE.BoxGeometry(0.16, 0.96, subLen) : new THREE.BoxGeometry(subLen, 0.96, 0.16),
            am.wallMat
          );
          wall.position.set(sx, wy + 0.46, sz);
          wall.castShadow = true; wall.receiveShadow = true;
          const cap = new THREE.Mesh(
            isNS ? new THREE.BoxGeometry(0.22, 0.065, subLen + 0.02) : new THREE.BoxGeometry(subLen + 0.02, 0.065, 0.22),
            am.trimMat
          );
          cap.position.set(sx, wy + 0.96, sz);
          g.add(wall, cap);
        } else {
          buildArchRailingSegment(g, isNS, sx, wy, sz, subLen, am);
        }
      }
    };

    const rectOffsetForNodes = deckRects.length - tileSpecs.length;

    // Pass 2: Emit wide decks, continuous stone undersides, open railings & lanterns
    tileSpecs.forEach((ts, sIdx) => {
      const { pt, idx, wx, wz, wy, rect, isBend } = ts;
      const wX = Math.max(1.2, rect.maxX - rect.minX);
      const wZ = Math.max(1.2, rect.maxZ - rect.minZ);
      const cx = (rect.minX + rect.maxX) * 0.5;
      const cz = (rect.minZ + rect.maxZ) * 0.5;
      const yBias = isBend ? -0.006 : 0;
      const ownRectIdx = rectOffsetForNodes + sIdx;
      const foundationTopY = wy - 0.24 + yBias;
      addCliffFoundation(cx, cz, foundationTopY, wX, wZ);

      if (!stairToIndices.has(idx)) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.24, wZ), deckMat);
        slab.position.set(cx, wy - 0.12 + yBias, cz);
        slab.castShadow = true; slab.receiveShadow = true;
        slab.userData.connId = conn.id;
        slab.userData.walkableSurface = true;
        pickables3d.push(slab);

        g.add(slab);

        if (state.view3d.grid) {
          const gy = wy + 0.014 + yBias;
          for (let gxL = rect.minX; gxL <= rect.maxX + 0.05; gxL += 2.0) {
            corrGridVerts.push(gxL, gy, rect.minZ, gxL, gy, rect.maxZ);
          }
          for (let gzL = rect.minZ; gzL <= rect.maxZ + 0.05; gzL += 2.0) {
            corrGridVerts.push(rect.minX, gy, gzL, rect.maxX, gy, gzL);
          }
        }
      }

      // Check 4 outer edges of this tile's wide rect
      const edges = [
        { dirX: 1, dirZ: 0, isNS: true, rx: rect.maxX - 0.08, rz: cz, len: wZ, neighbor: [pt.x + 1, pt.z] },
        { dirX: -1, dirZ: 0, isNS: true, rx: rect.minX + 0.08, rz: cz, len: wZ, neighbor: [pt.x - 1, pt.z] },
        { dirX: 0, dirZ: 1, isNS: false, rx: cx, rz: rect.maxZ - 0.08, len: wX, neighbor: [pt.x, pt.z + 1] },
        { dirX: 0, dirZ: -1, isNS: false, rx: cx, rz: rect.minZ + 0.08, len: wX, neighbor: [pt.x, pt.z - 1] }
      ];
      for (const ed of edges) {
        const [nbX, nbZ] = ed.neighbor;
        const isPrev = nbX === ts.prev.x && nbZ === ts.prev.z;
        const isNext = nbX === ts.next.x && nbZ === ts.next.z;
        if (isPrev || isNext) continue;
        if ((nbX === conn.fromWorld.x && nbZ === conn.fromWorld.z) ||
            (nbX === conn.toWorld.x && nbZ === conn.toWorld.z)) continue;
        emitSideBarrier(ed.isNS, ed.rx, wy, ed.rz, ed.len, pt.y, ownRectIdx);
      }

      // Lantern bollards on bends
      if (isBend && state.view3d.walls) {
        const outerX = (ts.inDx === -1 || ts.outDx === 1) ? rect.maxX - 0.25 : rect.minX + 0.25;
        const outerZ = (ts.inDz === -1 || ts.outDz === 1) ? rect.maxZ - 0.25 : rect.minZ + 0.25;
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.05, 8), am.darkMetalMat);
        bollard.position.set(outerX, wy + 0.52, outerZ);
        const bGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), am.lampGlowMat);
        bGlow.position.set(outerX, wy + 1.14, outerZ);
        g.add(bollard, bGlow);
      }

    });

    if (corrGridVerts.length && typeof THREE.BufferGeometry === "function" && typeof THREE.Float32BufferAttribute === "function") {
      const cg = new THREE.BufferGeometry();
      cg.setAttribute("position", new THREE.Float32BufferAttribute(corrGridVerts, 3));
      g.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: am.gridHex, transparent: true, opacity: am.gridOpacity })));
    }

    const stairW = Math.max(4.0, Math.min(bridgeW - 0.6, bridgeW * 0.85));
    for (const st of (conn.stairSegments || [])) {
      const p0 = conn.path[st.fromIdx];
      const p1 = conn.path[st.toIdx];
      if (!p0 || !p1 || Math.max(st.fromY, st.toY) > maxY) continue;
      const [wx0, wz0] = grid3DToWorld(p0.x, p0.z);
      const [wx1, wz1] = grid3DToWorld(p1.x, p1.z);
      const ddx = Math.sign(wx1 - wx0), ddz = Math.sign(wz1 - wz0);
      const startV = new THREE.Vector3(wx0 + ddx * 0.4, renderYForWorldY(st.fromY), wz0 + ddz * 0.4);
      const endV = new THREE.Vector3(wx1 + ddx * 0.85, renderYForWorldY(st.toY), wz1 + ddz * 0.85);
      buildArchStairFlight(g, startV, endV, stairW, 6, am, am.trimHex);
    }
  }

  for (const lf of (conn.lifts || [])) {
    if (Math.min(lf.y0, lf.y1) > maxY) continue;
    const [wx, wz] = grid3DToWorld(lf.x, lf.z);
    g.add(buildGravitonLift3D(wx, wz, lf.y0, lf.y1, state.storyH, am));
  }

  // Wide Waypoint 3D Features
  for (const wp of (conn.resolvedWaypoints || [])) {
    if (wp.worldY > maxY) continue;
    const [wx, wz] = grid3DToWorld(wp.x, wp.z);
    const wy = renderYForWorldY(wp.worldY);
    if (wp.feature === "landing") {
      const landW = Math.max(8.2, bridgeW + 2.0);
      const halfL = landW * 0.5;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(landW, 0.26, landW), deckMat);
      deck.position.set(wx, wy - 0.13, wz);
      deck.castShadow = true; deck.receiveShadow = true;
      deck.userData.connId = conn.id;
      deck.userData.walkableSurface = true;
      pickables3d.push(deck);
      addCliffFoundation(wx, wz, wy - 0.26, landW, landW);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(landW + 0.14, 0.065, landW + 0.14), am.trimMat);
      rim.position.set(wx, wy - 0.02, wz);
      g.add(deck, rim);

      const postOff = halfL - 0.38;
      for (const [ox, oz] of [[-postOff, -postOff], [postOff, -postOff], [-postOff, postOff], [postOff, postOff]]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.45, 8), am.darkMetalMat);
        pil.position.set(wx + ox, wy + 0.72, wz + oz); pil.castShadow = true;
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), am.lampGlowMat);
        cap.position.set(wx + ox, wy + 1.56, wz + oz);
        g.add(pil, cap);
      }
    } else if (wp.feature === "arch_gate") {
      const pIdx = wp.pathIdx || 0;
      const pPrev = conn.path[Math.max(0, pIdx - 1)] || conn.fromWorld;
      const pNext = conn.path[Math.min(conn.path.length - 1, pIdx + 1)] || conn.toWorld;
      const horiz = Math.abs(pNext.x - pPrev.x) >= Math.abs(pNext.z - pPrev.z);
      const archGrp = new THREE.Group();
      archGrp.position.set(wx, wy, wz);
      if (horiz) archGrp.rotation.y = Math.PI * 0.5;
      const gateHalf = bridgeW * 0.46;
      const gateH = Math.max(3.85, Math.min(5.6, (state.wallH || 6.0) * 0.76));
      for (const side of [-gateHalf, gateHalf]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.32, gateH, 0.40), am.darkMetalMat);
        jamb.position.set(side, gateH * 0.5, 0); jamb.castShadow = true;
        const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), am.lampGlowMat);
        fin.position.set(side, gateH + 0.36, 0);
        archGrp.add(jamb, fin);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(bridgeW + 0.52, 0.30, 0.44), am.wallMat);
      lintel.position.set(0, gateH + 0.08, 0); lintel.castShadow = true;
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(bridgeW + 0.72, 0.10, 0.52), am.trimMat);
      cornice.position.set(0, gateH + 0.25, 0);
      const ward = new THREE.Mesh(new THREE.BoxGeometry(bridgeW - 0.15, 0.08, 0.46), am.accentGlowMat);
      ward.position.set(0, gateH - 0.06, 0);
      archGrp.add(lintel, cornice, ward);
      g.add(archGrp);
    }
    if (isSel) {
      const isWpSel = state.selectedWaypoint && state.selectedWaypoint.connId === conn.id && state.selectedWaypoint.wpId === wp.id;
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(isWpSel ? 0.52 : 0.34, 0),
        new THREE.MeshBasicMaterial({ color: isWpSel ? 0xfde047 : 0x22d3ee })
      );
      beacon.position.set(wx, wy + 2.15, wz);
      sceneAnimRefs.bobMeshes.push({ mesh: beacon, baseY: wy + 2.15, speed: 2.6, amp: 0.18, phase: wx * 0.1 });
      g.add(beacon);
    }
  }

  const cliffRockInst = buildBoxInstanced(cliffRockBoxes, am.cliffRockMat || am.pierMat, null, true, true);
  if (cliffRockInst) g.add(cliffRockInst);
  const cliffRetainingInst = buildBoxInstanced(cliffRetainingBoxes, am.cliffRetainingMat || am.pierMat, null, true, true);
  if (cliffRetainingInst) g.add(cliffRetainingInst);

  return g;
}

function buildConnectorNode3D(node, minCanvasWorldY, maxY) {
  const am = getArchMaterials(state.faction);
  const meta = CONNECTOR_NODE_TYPES[node.nodeType] || CONNECTOR_NODE_TYPES.junction;
  const g = new THREE.Group();
  const [wx, wz] = grid3DToWorld(node.gx, node.gz);
  const isSel = node.id === state.selectedNodeId;
  const subFloorY = renderYForWorldY(minCanvasWorldY) - 3.6;
  const storyH = state.storyH;

  const deckMat = isSel ? am.corridorSelMat : am.cliffCapMat || am.corridorMat;
  const accentCol = new THREE.Color(meta.color).getHex();
  const accentMat = new THREE.MeshStandardMaterial({
    color: srgbColor(accentCol), emissive: srgbColor(accentCol), emissiveIntensity: 0.95, roughness: 0.25, metalness: 0.3
  });

  // Single Cliff Bastion Platform per Connector Node (no stacked decks below one another)
  const elevList = [node.baseY];

  for (const ey of elevList) {
    if (ey > maxY) continue;
    const wy = renderYForWorldY(ey);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.26, 7.8), deckMat);
    deck.position.set(wx, wy - 0.13, wz);
    deck.castShadow = true; deck.receiveShadow = true;
    deck.userData.nodeId = node.id;
    deck.userData.walkableSurface = true;
    pickables3d.push(deck);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.22, 7.4), am.darkMetalMat);
    skirt.position.set(wx, wy - 0.32, wz);
    skirt.castShadow = true;

    const rim = new THREE.Mesh(new THREE.BoxGeometry(7.92, 0.065, 7.92), am.trimMat);
    rim.position.set(wx, wy - 0.02, wz);
    g.add(deck, skirt, rim);

    // Multi-lane 2m tactical grid + corner balustrade wings (leaving 5.2m wide cardinal bridge mouths open)
    if (state.view3d.grid && typeof THREE.BufferGeometry === "function" && typeof THREE.Float32BufferAttribute === "function") {
      const gy = wy + 0.015;
      const gPts = [];
      for (let d = -3.8; d <= 3.81; d += 1.9) {
        gPts.push(wx - 3.8, gy, wz + d, wx + 3.8, gy, wz + d);
        gPts.push(wx + d, gy, wz - 3.8, wx + d, gy, wz + 3.8);
      }
      const nGridGeo = new THREE.BufferGeometry();
      nGridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPts, 3));
      g.add(new THREE.LineSegments(nGridGeo, new THREE.LineBasicMaterial({ color: am.gridHex, transparent: true, opacity: am.gridOpacity })));
    }

    for (const endOff of [-3.22, 3.22]) {
      buildArchRailingSegment(g, false, wx + endOff, wy, wz - 3.82, 1.25, am);
      buildArchRailingSegment(g, false, wx + endOff, wy, wz + 3.82, 1.25, am);
      buildArchRailingSegment(g, true, wx - 3.82, wy, wz + endOff, 1.25, am);
      buildArchRailingSegment(g, true, wx + 3.82, wy, wz + endOff, 1.25, am);
    }
  }

  const mainY = renderYForWorldY(node.baseY);
  if (node.baseY <= maxY) {
    if (node.nodeType === "junction") {
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.95, 24), accentMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(wx, mainY + 0.03, wz);
      g.add(ring);
      for (const [cx, cz] of [[-3.40, -3.40], [3.40, -3.40], [-3.40, 3.40], [3.40, 3.40]]) {
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.46), am.darkMetalMat);
        boot.position.set(wx + cx, mainY + 0.11, wz + cz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.65, 8), am.wallMat);
        col.position.set(wx + cx, mainY + 0.90, wz + cz);
        col.castShadow = true; col.userData.nodeId = node.id; pickables3d.push(col);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.12, 8), am.trimMat);
        collar.position.set(wx + cx, mainY + 1.75, wz + cz);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), am.lampGlowMat);
        cap.position.set(wx + cx, mainY + 1.98, wz + cz);
        g.add(boot, col, collar, cap);
      }
    } else if (node.nodeType === "gatehouse") {
      const ghH = Math.max(4.4, Math.min(6.4, (state.wallH || 6.0) * 0.82));
      for (const [cx, cz] of [[-3.40, -3.40], [3.40, -3.40], [-3.40, 3.40], [3.40, 3.40]]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.56), am.darkMetalMat);
        plinth.position.set(wx + cx, mainY + 0.12, wz + cz);
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.42, ghH, 0.42), am.wallMat);
        tower.position.set(wx + cx, mainY + ghH * 0.5 + 0.06, wz + cz);
        tower.castShadow = true; tower.receiveShadow = true;
        tower.userData.nodeId = node.id; pickables3d.push(tower);
        const trimBand = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.50), am.trimMat);
        trimBand.position.set(wx + cx, mainY + ghH + 0.03, wz + cz);
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), accentMat);
        beacon.position.set(wx + cx, mainY + ghH + 0.54, wz + cz);
        g.add(plinth, tower, trimBand, beacon);
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.26, 7.3), am.darkMetalMat);
      canopy.position.set(wx, mainY + ghH + 0.19, wz); canopy.castShadow = true;
      const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(7.48, 0.08, 7.48), am.trimMat);
      canopyTrim.position.set(wx, mainY + ghH + 0.33, wz);
      g.add(canopy, canopyTrim);
    } else if (node.nodeType === "overpass") {
      for (const rotY of [0, Math.PI * 0.5]) {
        const truss = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.30, 0.42), am.darkMetalMat);
        truss.position.set(wx, mainY - 0.38, wz); truss.rotation.y = rotY; truss.castShadow = true;
        g.add(truss);
      }
      for (const [cx, cz] of [[-3.42, -3.42], [3.42, -3.42], [-3.42, 3.42], [3.42, 3.42]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.45, 8), am.darkMetalMat);
        post.position.set(wx + cx, mainY + 0.72, wz + cz); post.castShadow = true;
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), accentMat);
        orb.position.set(wx + cx, mainY + 1.56, wz + cz);
        g.add(post, orb);
      }
    }
  }

  if (node.nodeType === "lift_tower") {
    const loE = Math.min(node.baseY, node._activeMinY ?? node.baseY);
    const hiE = Math.max(node.baseY + 1, node._activeMaxY ?? (node.baseY + 1));
    if (loE <= maxY) {
      const clampedHi = Math.min(maxY, hiE);
      const liftY0 = renderYForWorldY(loE);
      const liftY1 = renderYForWorldY(clampedHi);
      const colH = Math.max(storyH, liftY1 - liftY0) + 1.1;
      for (const [cx, cz] of [[-3.40, -3.40], [3.40, -3.40], [-3.40, 3.40], [3.40, 3.40]]) {
        const spire = new THREE.Mesh(new THREE.BoxGeometry(0.28, colH, 0.28), am.darkMetalMat);
        spire.position.set(wx + cx, liftY0 + colH * 0.5 - 0.1, wz + cz);
        spire.castShadow = true; spire.userData.nodeId = node.id; pickables3d.push(spire);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), am.lampGlowMat);
        cap.position.set(wx + cx, liftY0 + colH + 0.04, wz + cz);
        g.add(spire, cap);
      }
      g.add(buildGravitonLift3D(wx, wz, loE, clampedHi, storyH, am));
    }
  }

  // Solid Cliff Platform Foundation & Craggy Rock Spire under Connector Node
  const lowestNodeY = renderYForWorldY(node.baseY);
  if (lowestNodeY > subFloorY + 0.4) {
    const colH = lowestNodeY - subFloorY - 0.26;
    if (colH > 0.3) {
      const retH = Math.min(1.65, Math.max(0.75, colH * 0.28));
      const rockH = Math.max(0.35, colH - retH);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(7.55, retH, 7.55), am.cliffRetainingMat || am.pierMat);
      collar.position.set(wx, lowestNodeY - 0.26 - retH * 0.5, wz);
      collar.castShadow = true; collar.receiveShadow = true;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(7.95, 0.24, 7.95), am.cliffCapMat || am.trimMat);
      ledge.position.set(wx, lowestNodeY - 0.26 - retH, wz);
      const rockMass = new THREE.Mesh(new THREE.BoxGeometry(6.95, rockH, 6.95), am.cliffRockMat || am.pierMat);
      rockMass.position.set(wx, subFloorY + rockH * 0.5, wz);
      rockMass.castShadow = true; rockMass.receiveShadow = true;
      rockMass.userData.nodeId = node.id;
      pickables3d.push(rockMass);
      g.add(collar, ledge, rockMass);
    }
  }

  if (isSel) {
    const hiE = Math.max(node.baseY, node._activeMaxY ?? node.baseY);
    const loE = Math.min(node.baseY, node._activeMinY ?? node.baseY);
    const box = new THREE.Box3(
      new THREE.Vector3(wx - 4.05, renderYForWorldY(loE) - 0.35, wz - 4.05),
      new THREE.Vector3(wx + 4.05, renderYForWorldY(Math.min(maxY, hiE)) + storyH, wz + 4.05)
    );
    g.add(new THREE.Box3Helper(box, 0x22d3ee));
  }

  return g;
}

let _voidSmokeTexPack = null;
function getVoidSmokeTextures() {
  if (typeof document === 'undefined') return null;
  if (_voidSmokeTexPack) return _voidSmokeTexPack;
  const puffTex = makeArchCanvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const lobes = [
      [s * 0.50, s * 0.50, s * 0.46, 0.52],
      [s * 0.38, s * 0.46, s * 0.32, 0.36],
      [s * 0.63, s * 0.48, s * 0.30, 0.34],
      [s * 0.48, s * 0.36, s * 0.28, 0.30],
      [s * 0.52, s * 0.64, s * 0.28, 0.30]
    ];
    for (const [cx, cy, rad, alpha] of lobes) {
      if (typeof ctx.createRadialGradient === "function") {
        const g = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
        g.addColorStop(0, `rgba(218, 236, 255, ${alpha})`);
        g.addColorStop(0.45, `rgba(148, 192, 232, ${alpha * 0.65})`);
        g.addColorStop(0.78, `rgba(82, 128, 172, ${alpha * 0.25})`);
        g.addColorStop(1, "rgba(30, 52, 78, 0)");
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = "rgba(180, 212, 240, 0.35)";
      }
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  _voidSmokeTexPack = { puffTex };
  return _voidSmokeTexPack;
}

function buildVoidSmoke3D(minWorldY, subY, roomOwner) {
  const g = new THREE.Group();
  const { puffTex } = getVoidSmokeTextures();
  const CW = state.canvasW, CH = state.canvasH;

  let minGx = CW, maxGx = 0, minGz = CH, maxGz = 0;
  let lowestRoomWy = 0;
  if (state.rooms.length || state.nodes.length) {
    lowestRoomWy = 99;
    for (const r of state.rooms) {
      const comp = _compileRoom(r);
      minGx = Math.min(minGx, r.gx);
      maxGx = Math.max(maxGx, r.gx + comp.w - 1);
      minGz = Math.min(minGz, r.gz);
      maxGz = Math.max(maxGz, r.gz + comp.h - 1);
      lowestRoomWy = Math.min(lowestRoomWy, r.baseY + comp.localMinY);
    }
    for (const n of state.nodes) {
      minGx = Math.min(minGx, n.gx - 2);
      maxGx = Math.max(maxGx, n.gx + 2);
      minGz = Math.min(minGz, n.gz - 2);
      maxGz = Math.max(maxGz, n.gz + 2);
      lowestRoomWy = Math.min(lowestRoomWy, n.baseY);
    }
  } else {
    minGx = 20; maxGx = CW - 20; minGz = 20; maxGz = CH - 20;
    lowestRoomWy = 0;
  }

  const pad = 9;
  const x0 = Math.max(1, minGx - pad), x1 = Math.min(CW - 2, maxGx + pad);
  const z0 = Math.max(1, minGz - pad), z1 = Math.min(CH - 2, maxGz + pad);
  const topVoidY = renderYForWorldY(lowestRoomWy) - 0.55;
  const smokeSpanY = Math.max(2.2, topVoidY - (subY + 0.35));

  // Shared translucent smoke materials (depthWrite=false so billowing clouds blend smoothly)
  const matDeepMist = new THREE.MeshBasicMaterial({
    map: puffTex || null,
    color: srgbColor(0x38bdf8).getHex(),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const matMidSmoke = new THREE.MeshBasicMaterial({
    map: puffTex || null,
    color: srgbColor(0x7dd3fc).getHex(),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const matUpperWisp = new THREE.MeshBasicMaterial({
    map: puffTex || null,
    color: srgbColor(0x94a3b8).getHex(),
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const volPuffMat = new THREE.MeshStandardMaterial({
    color: srgbColor(0x7aa2c4),
    emissive: srgbColor(0x1e4b75),
    emissiveIntensity: 0.85,
    roughness: 0.92,
    metalness: 0.02,
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });
  volPuffMat._srgbFixed = true;

  const planeGeoLarge = new THREE.PlaneGeometry(13.5, 13.5);
  const planeGeoMed = new THREE.PlaneGeometry(9.2, 9.2);
  const puffGeo = new THREE.SphereGeometry(2.1, 9, 7);

  // Check if a void cell is near a cliff edge (1..5 tiles away from any room/node)
  const isNearCliff = (gx, gz) => {
    for (let dz = -4; dz <= 4; dz += 2) {
      for (let dx = -4; dx <= 4; dx += 2) {
        const nx = gx + dx, nz = gz + dz;
        if (nx >= 0 && nz >= 0 && nx < CW && nz < CH && roomOwner[nz * CW + nx] !== -1) return true;
      }
    }
    return false;
  };

  for (let gz = z0; gz <= z1; gz += 3) {
    for (let gx = x0; gx <= x1; gx += 3) {
      if (roomOwner[gz * CW + gx] !== -1) continue; // Strictly in the void, never inside rooms
      const hsh = (((gx * 73856093) ^ (gz * 19349663)) >>> 0);
      const nearCliff = isNearCliff(gx, gz);
      if (!nearCliff && (hsh % 3 !== 0)) continue;

      const [wx, wz] = grid3DToWorld(gx, gz);
      const jx = wx + (((hsh % 11) - 5) * 0.28);
      const jz = wz + ((((hsh >>> 4) % 11) - 5) * 0.28);
      const fracY = ((hsh >>> 8) % 100) * 0.01;
      const sy = subY + 0.45 + fracY * smokeSpanY;
      const mat = fracY < 0.38 ? matDeepMist : fracY < 0.74 ? matMidSmoke : matUpperWisp;
      const cloud = new THREE.Mesh(nearCliff ? planeGeoMed : planeGeoLarge, mat);
      cloud.rotation.x = -Math.PI * 0.5 + (((hsh >>> 12) % 9) - 4) * 0.035;
      cloud.rotation.z = ((hsh >>> 15) % 628) * 0.01;
      cloud.position.set(jx, sy, jz);
      const sc = (nearCliff ? 0.88 : 1.15) + ((hsh >>> 18) % 45) * 0.01;
      cloud.scale.set(sc, sc, 1);
      g.add(cloud);

      sceneAnimRefs.bobMeshes.push({
        mesh: cloud,
        baseY: sy,
        speed: 0.55 + ((hsh % 7) * 0.08),
        amp: 0.32 + ((hsh % 5) * 0.06),
        phase: (gx * 0.31 + gz * 0.47)
      });

      // Add rising 3D volumetric smoke plumes around cliff bases in the chasm void
      if (nearCliff && ((hsh >>> 3) % 2 === 0)) {
        const puff = new THREE.Mesh(puffGeo, volPuffMat);
        const py0 = subY + 0.6 + ((hsh % 40) * 0.01) * smokeSpanY;
        puff.position.set(jx, py0, jz);
        puff.scale.set(1.35, 0.52, 1.35);
        g.add(puff);
        sceneAnimRefs.steam.push({
          mesh: puff,
          baseY: subY + 0.55,
          riseH: Math.max(2.0, smokeSpanY * 0.92),
          speed: 0.09 + ((hsh % 6) * 0.018),
          phase: ((hsh >>> 9) % 100) * 0.01
        });
      }
    }
  }
  return g;
}


  upgradePropMatsPBR();
  resetSceneAnimRefs();

  const rootGroup = new THREE.Group();
  rootGroup.name = 'SnapDungeon3D';

  const maxY = options.maxY ?? state.view3d?.maxY ?? 12;
  let minCanvasWorldY = 0;
  const roomEntries = [];
  for (const r of state.rooms) {
    const comp = _compileRoom(r);
    roomEntries.push({ room: r, comp });
    const low = r.baseY + (comp.minElev ?? 0);
    if (low < minCanvasWorldY) minCanvasWorldY = low;
  }

  const underpasses = buildRoomPlatformUnderpasses(roomEntries);
  const underpassByRoom = new Map();
  for (const up of underpasses) {
    if (!underpassByRoom.has(up.lowerRoomId)) underpassByRoom.set(up.lowerRoomId, []);
    underpassByRoom.get(up.lowerRoomId).push(up);
  }

  const roomOwner = new Map();
  for (const { room: r, comp } of roomEntries) {
    for (let z = 0; z < comp.h; z++) {
      for (let x = 0; x < comp.w; x++) {
        if (comp.z[z]?.[x]) roomOwner.set(`${r.gx + x},${r.gz + z}`, r.id);
      }
    }
  }

  for (const { room: r, comp } of roomEntries) {
    const rg = buildRoom3D(r, comp, maxY, minCanvasWorldY, underpassByRoom.get(r.id) || []);
    rootGroup.add(rg);
  }

  for (const n of state.nodes || []) {
    const ng = buildConnectorNode3D(n, minCanvasWorldY, maxY);
    rootGroup.add(ng);
  }

  for (const conn of state.connections || []) {
    if (!conn.path || conn.path.length < 2) continue;
    const cg = buildConnection3D(conn, minCanvasWorldY, maxY, roomOwner);
    if (cg) rootGroup.add(cg);
  }

  // Optional atmospheric void smoke below cliff bases
  if (options.voidSmoke !== false && typeof document !== 'undefined') {
    const smoke = buildVoidSmoke3D(minCanvasWorldY, minCanvasWorldY - 1.5, roomOwner);
    if (smoke) rootGroup.add(smoke);
  }

  return {
    group: rootGroup,
    animRefs: sceneAnimRefs,
    dispose() {
      dispose3DGroup(rootGroup);
    }
  };
}
