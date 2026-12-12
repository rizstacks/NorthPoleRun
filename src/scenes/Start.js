import { sfx } from '../sfx.js';

const SPEED = 290;
const JUMP_V = -620;
const MAX_LIVES = 3;

// stats taken from characters.js
const SANTA_STATS = { hp: 100, damage: 15 };
const ENEMY_TYPES = {
    agent:     { name: 'IRS Agent',     hp: 40,  damage: 10, speed: 120, jump: 560, scale: 0.2,  tint: 0xffffff },
    auditor:   { name: 'Auditor',       hp: 35,  damage: 8,  speed: 150, jump: 600, scale: 0.18, tint: 0x9fb2ff },
    collector: { name: 'Tax Collector', hp: 140, damage: 22, speed: 80,  jump: 500, scale: 0.3,  tint: 0xff8a8a },
};
const GOTH = "Georgia, 'Times New Roman', serif";
const SHOOT_COOLDOWN = 220;
// Israel: the second-stage weapon fires more often after it is unlocked.
const UNLOCKED_SHOOT_COOLDOWN = 90;
const BULLET_SPEED = 720;

const TILE_SCALE = 2;
const TILE_SIZE = 18 * TILE_SCALE;
const ONE_WAY_TILES = [3];
const TILESET_INFO = {
    name: 'tilemap', image: 'tilemap.png', imagewidth: 379, imageheight: 170,
    tilewidth: 18, tileheight: 18, tilecount: 180, columns: 20, margin: 0, spacing: 1,
};

// Israel: stage-specific layouts and difficulty settings added for the two-stage game.
const LEVELS = {
    1: {
        title: 'Stage 1: The Frozen Trail',
        tilemap: { key: 'level1', file: 'assets/level1.tmj' },
        speed: SPEED,
        jumpV: JUMP_V,
        maxEnemies: 16,
        spawnDelay: 1400,
        enemyMultiplier: 1,
        welcomeEnemies: [820, 960, 1100, 1700, 2300],
    },
    2: {
        title: 'Stage 2: Israel Map',
        tilemap: { key: 'israelMap', file: 'assets/israelMap.tmj' },
        speed: 305,
        jumpV: -650,
        maxEnemies: 23,
        spawnDelay: 960,
        enemyMultiplier: 1.2,
        specialGift: true,
        welcomeEnemies: [600, 850, 1250, 1900, 2700, 3200],
    },
    // ===== STAGE 3: THE KEY LEVEL =====
    // Santa has to collect all 3 keys to open the door at the end of the map.
    // This loads the map straight from Tiled. The game fixes its layers when the level starts.
    3: {
        title: 'Stage 3: The Key Vault',
        tilemap: {
            key: 'keyLevel',                       // the name Phaser uses for this map
            file: 'assets/3keylevel.tmj',          // the map file to load (straight from Tiled)
            // Stages 1 and 2 share one tileset. This map brings its own two tilesets,
            // so we list them here. "name" must match the tileset name inside the map file.
            tilesets: [
                { name: 'background', key: 'tilesBg', image: 'assets/tilemap-backgrounds.png', tw: 18, th: 18, margin: 0, spacing: 0 },
                { name: 'tileset-tiles', key: 'tilesPacked', image: 'assets/tilemap_packed.png', tw: 18, th: 18, margin: 0, spacing: 0 },
            ],
            // The same tile image again, but cut into 18x18 pieces so we can draw single tiles
            // on their own: the key, the door and the padlock.
            frames: 'assets/tilemap_packed.png',
        },
        // --- difficulty settings: change these to make the level easier or harder ---
        speed: 305,                 // how fast Santa runs
        jumpV: -650,                // how high Santa jumps (more negative = higher)
        maxEnemies: 24,             // most enemies alive at once
        spawnDelay: 900,            // milliseconds between new enemies (smaller = more enemies)
        enemyMultiplier: 1.4,       // enemy health, damage and speed (1 = same as Stage 1)
        // --- key level settings ---
        keysRequired: 3,            // how many keys Santa needs to open the door
        skyColor: 0xdff6f5,         // pale blue shown behind the map's sky tiles (hides thin gaps between them)
        welcomeEnemies: [700, 1100, 1450, 1900, 2400, 2900],   // x positions where enemies wait when the level starts
    },
};

export class Start extends Phaser.Scene {

    // Israel: parameterized the shared scene so it can run as either Stage 1 or Stage 2.
    constructor(key = 'Start', stage = 1) {
        super(key);
        this.stage = stage;
    }

    init(data = {}) {
        // Israel: carry lives and gifts between stages and preserve weapon state if supplied.
        this.livesOnStart = data.lives ?? MAX_LIVES;
        this.giftsOnStart = data.gifts ?? 0;
        this.weaponUnlockedOnStart = Boolean(data.weaponUnlocked);
    }

    // Arnav (from his ZIP, integrated by Israel): original playable-scene asset loading.
    preload() {
        this.load.image('santa', 'assets/santa.png');
        // the GIFs were converted to 4-frame spritesheets (Phaser can't play GIFs)
        this.load.spritesheet('santa_r', 'assets/santa_run_right_sheet.png', { frameWidth: 320, frameHeight: 320 });
        this.load.spritesheet('santa_l', 'assets/santa_run_left_sheet.png', { frameWidth: 320, frameHeight: 320 });
        this.load.spritesheet('ice', 'assets/ice.png', { frameWidth: 320, frameHeight: 320 });    // enemy, faces right
        this.load.spritesheet('ice2', 'assets/ice2.png', { frameWidth: 320, frameHeight: 320 });  // enemy, faces left
        this.load.audio('bgMusic', 'assets/Untitled.m4a');
        const tm = LEVELS[this.stage].tilemap;
        if (tm) {
            this.load.tilemapTiledJSON(tm.key, tm.file);
            // Stage 3 lists its own tilesets; Stages 1 and 2 use the shared tilemap.png
            if (tm.tilesets) tm.tilesets.forEach(t => this.load.image(t.key, t.image));
            else this.load.image('tilemapTiles', 'assets/tilemap.png');
            // single tiles (key, door, padlock) are loaded as 18x18 pieces called 'tileFrames'
            if (tm.frames) this.load.spritesheet('tileFrames', tm.frames, { frameWidth: 18, frameHeight: 18 });
        }
    }

    // Create reusable gameplay effect textures in code.
    makeTextures() {
        const g = this.make.graphics({ x: 0, y: 0, add: false });
        const tex = (key, w, h, draw) => {
            if (this.textures.exists(key)) return;
            g.clear(); draw(g); g.generateTexture(key, w, h);
        };
        tex('gift', 32, 32, g => {
            g.fillStyle(0x7b1020).fillRect(2, 8, 28, 22);
            g.fillStyle(0x4f0a15).fillRect(2, 8, 28, 5);
            g.fillStyle(0xc9a227).fillRect(14, 8, 4, 22).fillRect(2, 17, 28, 4);
            g.fillStyle(0xc9a227).fillRect(8, 2, 7, 6).fillRect(17, 2, 7, 6);
            g.fillStyle(0xf3dc7a).fillRect(14, 8, 2, 8);
        });
        tex('puff', 8, 8, g => { g.fillStyle(0xffffff).fillCircle(4, 4, 4); });
        tex('bolt', 18, 18, g => {
            g.fillStyle(0x7a3cff, 0.5).fillCircle(9, 9, 9);
            g.fillStyle(0x66ddff).fillCircle(9, 9, 6);
            g.fillStyle(0xffffff).fillCircle(9, 9, 3);
        });
        tex('goal', 100, 170, g => {
            g.fillStyle(0x2b1d28).fillRect(0, 40, 100, 130);
            g.fillStyle(0x1b121a);
            for (let y = 50; y < 170; y += 20) g.fillRect(0, y, 100, 3);
            g.fillStyle(0x1f1520).fillRect(30, 0, 40, 60);                        // chimney stack
            g.fillStyle(0x000000).fillRect(36, 0, 28, 14);
            g.fillStyle(0x6a6a82).fillRect(0, 36, 100, 8);                        // stone cornice
            g.fillStyle(0xffb347);                                                // pointed lit windows
            g.fillRect(14, 96, 20, 24).fillTriangle(14, 96, 34, 96, 24, 80);
            g.fillRect(66, 96, 20, 24).fillTriangle(66, 96, 86, 96, 76, 80);
            g.fillStyle(0x120b12).fillRect(42, 126, 16, 44).fillTriangle(42, 126, 58, 126, 50, 112);  // doorway
        });
        g.destroy();
    }

    // Arnav (from his ZIP, integrated by Israel): creates the layered night-sky artwork.
    // sky, skyline, moon, fog, vignette, glow -- all painted with canvas so no art files are needed
    makeAtmosphere() {
        const mk = (key, w, h, fn) => {
            if (this.textures.exists(key)) return;
            const t = this.textures.createCanvas(key, w, h);
            fn(t.context, w, h);
            t.refresh();
        };
        mk('sky', 4, 720, (c, w, h) => {
            const gr = c.createLinearGradient(0, 0, 0, h);
            gr.addColorStop(0, '#06060e'); gr.addColorStop(0.55, '#1a1230'); gr.addColorStop(1, '#4a2536');
            c.fillStyle = gr; c.fillRect(0, 0, w, h);
        });
        mk('moon', 220, 220, c => {
            const gl = c.createRadialGradient(110, 110, 30, 110, 110, 110);
            gl.addColorStop(0, 'rgba(220,215,255,0.35)'); gl.addColorStop(1, 'rgba(220,215,255,0)');
            c.fillStyle = gl; c.fillRect(0, 0, 220, 220);
            c.fillStyle = '#d8d4e8'; c.beginPath(); c.arc(110, 110, 36, 0, 7); c.fill();
            c.fillStyle = 'rgba(140,135,165,0.55)';
            [[98, 100, 8], [122, 118, 10], [104, 126, 5], [120, 94, 5]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
        });
        const skyline = (key, seed, color, minH, maxH, lit) => mk(key, 1280, 400, (c, w, h) => {
            let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
            c.fillStyle = color; c.fillRect(0, h - 20, w, 20);
            let x = 10;
            while (x < w - 130) {
                const bw = 50 + rnd() * 90, bh = minH + rnd() * (maxH - minH), top = h - bh, kind = rnd();
                c.fillStyle = color; c.fillRect(x, top, bw, bh);
                if (kind < 0.5) {                                           // spire
                    c.beginPath(); c.moveTo(x + bw * 0.12, top); c.lineTo(x + bw / 2, top - 60 - rnd() * 80); c.lineTo(x + bw * 0.88, top); c.fill();
                } else if (kind < 0.8) {                                    // twin pinnacles
                    [x, x + bw - 12].forEach(px => { c.fillRect(px, top - 28, 12, 28); c.beginPath(); c.moveTo(px, top - 28); c.lineTo(px + 6, top - 56); c.lineTo(px + 12, top - 28); c.fill(); });
                } else {                                                    // battlements
                    for (let i = 0; i < bw - 8; i += 16) c.fillRect(x + i, top - 12, 9, 12);
                }
                if (lit && rnd() < 0.7) {                                   // a candle-lit pointed window
                    c.fillStyle = 'rgba(255,170,70,0.55)';
                    const wx = x + bw / 2 - 5, wy = top + 30 + rnd() * 30;
                    c.fillRect(wx, wy, 10, 20); c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + 5, wy - 9); c.lineTo(wx + 10, wy); c.fill();
                }
                x += bw + rnd() * 20;
            }
        });
        skyline('skyFar', 7, '#17142a', 110, 210, false);
        skyline('skyNear', 31, '#0b0911', 80, 170, true);
        mk('fog', 512, 256, (c, w, h) => {
            let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
            for (let i = 0; i < 14; i++) {
                const x = rnd() * w, y = 60 + rnd() * 140, r = 50 + rnd() * 70;
                [-w, 0, w].forEach(o => {                                   // wrap so it tiles
                    const gr = c.createRadialGradient(x + o, y, 0, x + o, y, r);
                    gr.addColorStop(0, 'rgba(170,160,195,0.16)'); gr.addColorStop(1, 'rgba(170,160,195,0)');
                    c.fillStyle = gr; c.fillRect(x + o - r, y - r, r * 2, r * 2);
                });
            }
        });
        mk('vignette', 1280, 720, (c, w, h) => {
            const gr = c.createRadialGradient(w / 2, h / 2, 220, w / 2, h / 2, 820);
            gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.8)');
            c.fillStyle = gr; c.fillRect(0, 0, w, h);
        });
        mk('glow', 320, 320, c => {
            const gr = c.createRadialGradient(160, 160, 0, 160, 160, 160);
            gr.addColorStop(0, 'rgba(255,205,150,0.55)'); gr.addColorStop(1, 'rgba(255,205,150,0)');
            c.fillStyle = gr; c.fillRect(0, 0, 320, 320);
        });
    }
    buildTiledLevel() {
        const cfg = this.level.tilemap;
        const key = cfg.key;

        // Stages 1 and 2: their maps point at a shared tileset file, so we swap in TILESET_INFO (top of this file).
        // Stage 3: the map already has its tilesets built in (listed in LEVELS[3]), so nothing needs swapping.
        if (!cfg.tilesets) {
            const raw = this.cache.tilemap.get(key).data;
            raw.tilesets = raw.tilesets.map(ts => (ts.source ? { ...TILESET_INFO, firstgid: ts.firstgid } : ts));
        }

        // Stage 3 only: our map has sky, ground and spikes all on one layer, and the game
        // treats every layer as solid. So we split it into 3 layers here:
        //   bg_sky      = sky (Santa walks through it)
        //   ground      = platforms and dirt (solid)
        //   deco_spikes = spikes (Santa falls past them)
        if (cfg.tilesets) {
            const FIRST_PACKED = 45, SPIKE = 113;   // tile numbers: sky is below 45, spikes are 113
            const raw = this.cache.tilemap.get(key).data;
            const layers = [];
            raw.layers.forEach(l => {
                if (l.type !== 'tilelayer') { layers.push(l); return; }
                const part = (name, keep) => ({ ...l, name: `${name}_${l.name}`, data: l.data.map(g => (keep(g) ? g : 0)) });
                layers.push(
                    part('bg_sky', g => g > 0 && g < FIRST_PACKED),
                    part('ground', g => g >= FIRST_PACKED && g !== SPIKE),
                    part('deco_spikes', g => g === SPIKE),
                );
            });
            raw.layers = layers;
        }

        const map = this.make.tilemap({ key });
        const tileset = cfg.tilesets
            ? cfg.tilesets.map(t => map.addTilesetImage(t.name, t.key, t.tw, t.th, t.margin, t.spacing))
            : map.addTilesetImage(TILESET_INFO.name, 'tilemapTiles', TILESET_INFO.tilewidth, TILESET_INFO.tileheight, TILESET_INFO.margin, TILESET_INFO.spacing);
        const W = map.width, H = map.height;
        const offsetY = 720 - H * TILE_SIZE;

        const grid = Array.from({ length: H }, () => new Array(W).fill(0));
        map.layers.forEach((layerData, i) => {
            // A layer named deco..., bg... or back... is just scenery: it is drawn behind everything
            // and Santa walks right through it. Every other layer counts as solid ground.
            const decoOnly = /^(deco|bg|back)/i.test(layerData.name);
            map.createLayer(i, tileset, 0, offsetY).setScale(TILE_SCALE).setDepth(decoOnly ? -30 : 0);
            if (decoOnly) return;
            layerData.data.forEach((row, r) => row.forEach((t, c) => { if (t.index > 0) grid[r][c] = t.index; }));
        });

        const isOneWay = v => ONE_WAY_TILES.includes(v);
        const isSolid = v => v > 0 && !isOneWay(v);
        const cell = (c, r) => (r >= 0 && r < H && c >= 0 && c < W ? grid[r][c] : 0);
        const colAt = x => Math.floor(x / TILE_SIZE);
        const rowAt = y => Math.floor((y - offsetY) / TILE_SIZE);
        const topOf = r => offsetY + r * TILE_SIZE;

        const addBox = (group, c0, r0, c1, r1) => {
            const w = (c1 - c0 + 1) * TILE_SIZE, h = (r1 - r0 + 1) * TILE_SIZE;
            const box = this.add.zone(c0 * TILE_SIZE + w / 2, topOf(r0) + h / 2, w, h);
            group.add(box);
            return box;
        };
        const used = grid.map(row => row.map(() => false));
        for (let r = 0; r < H; r++) {
            for (let c = 0; c < W; c++) {
                if (!isSolid(grid[r][c]) || used[r][c]) continue;
                let c1 = c;
                while (c1 + 1 < W && isSolid(grid[r][c1 + 1]) && !used[r][c1 + 1]) c1++;
                const rowFree = rr => { for (let k = c; k <= c1; k++) if (!isSolid(grid[rr][k]) || used[rr][k]) return false; return true; };
                let r1 = r;
                while (r1 + 1 < H && rowFree(r1 + 1)) r1++;
                for (let rr = r; rr <= r1; rr++) for (let k = c; k <= c1; k++) used[rr][k] = true;
                addBox(this.solids, c, r, c1, r1);
            }
        }
        for (let r = 0; r < H; r++) {
            for (let c = 0; c < W; c++) {
                if (!isOneWay(grid[r][c])) continue;
                let c1 = c;
                while (c1 + 1 < W && isOneWay(grid[r][c1 + 1])) c1++;
                const box = addBox(this.oneWays, c, r, c1, r);
                box.body.checkCollision.down = false;
                box.body.checkCollision.left = false;
                box.body.checkCollision.right = false;
                c = c1;
            }
        }

        const groundRow = [];
        for (let c = 0; c < W; c++) {
            let r = H - 1;
            while (r >= 0 && !isSolid(grid[r][c])) r--;
            if (r < 0) { groundRow.push(null); continue; }
            while (r - 1 >= 0 && isSolid(grid[r - 1][c])) r--;
            groundRow.push(r);
        }
        const groundYAt = x => {
            const c = colAt(x);
            return c >= 0 && c < W && groundRow[c] !== null ? topOf(groundRow[c]) : null;
        };

        const surfaces = [];
        for (let r = 0; r < H; r++) {
            for (let c = 0; c < W; c++) {
                if (grid[r][c] === 0 || cell(c, r - 1) !== 0) continue;
                const oneWay = isOneWay(grid[r][c]);
                let c1 = c;
                while (c1 + 1 < W && grid[r][c1 + 1] !== 0 && cell(c1 + 1, r - 1) === 0 && isOneWay(grid[r][c1 + 1]) === oneWay) c1++;
                surfaces.push({ oneWay, y: topOf(r), x0: c * TILE_SIZE, x1: (c1 + 1) * TILE_SIZE, tiles: c1 - c + 1 });
                c = c1;
            }
        }

        const markers = {};
        const keyMarkers = [];
        (map.objects || []).forEach(layer => layer.objects.forEach(o => {
            if (!o.name) return;
            const name = o.name.toLowerCase();
            // Remember where each named object from the map sits (spawn point, keys, door, lock...).
            // Note: Tiled stores picture objects (the ones with a gid) by their BOTTOM-left corner,
            // but simple point objects by the point itself. "tile: true" remembers which kind it is.
            const m ={ x: o.x * TILE_SCALE, y: offsetY + o.y * TILE_SCALE, tile: o.gid !== undefined, w: (o.width || 0) * TILE_SCALE };
            if (name === 'key') keyMarkers.push(m);
            markers[name] = m;
        }));
        // The key level map calls its markers "playerspawn" and "door", while Stages 1 and 2 use
        // "spawn" and "goal". These two lines make both naming styles work.
        markers.spawn = markers.spawn || markers.playerspawn;
        markers.goal = markers.goal || markers.door;
        // Turns a marker into the [x, y] centre of the thing it describes
        const center = m => (m.tile ? [m.x + m.w / 2, m.y - m.w / 2] : [m.x, m.y]);
        const keySpots = keyMarkers.map(center);   // list of [x, y] spots where keys float

        const spawnX = markers.spawn ? markers.spawn.x : 150;
        const spawnGround = markers.spawn ? markers.spawn.y : groundYAt(spawnX);
        const spawn = { x: spawnX, y: (spawnGround ?? 450) - 100 };

        let goal;
        if (markers.goal) {
            goal = { x: markers.goal.x + (markers.goal.tile ? markers.goal.w / 2 : 0), y: markers.goal.y - 85 };
        } else {
            const end = surfaces.filter(s => s.tiles >= 3).sort((a, b) => b.x1 - a.x1)[0];
            goal = end ? { x: Math.max(end.x0 + 50, end.x1 - 90), y: end.y - 85 } : { x: map.widthInPixels * TILE_SCALE - 150, y: 400 };
        }

        const giftFree = (x, y) => [-16, 16].every(dx => [-16, 16].every(dy => cell(colAt(x + dx), rowAt(y + dy)) === 0));
        const giftSpots = [];
        const placeGift = (x, y, minX, maxX, shifts) => {
            for (const s of shifts) {
                if (x + s >= minX && x + s <= maxX && giftFree(x + s, y)) { giftSpots.push([x + s, y]); return; }
            }
        };
        surfaces.forEach(s => {
            const mid = (s.x0 + s.x1) / 2;
            if (s.oneWay) {
                if (s.tiles >= 2) { placeGift(mid - 24, s.y - 34, s.x0, s.x1, [0]); placeGift(mid + 24, s.y - 34, s.x0, s.x1, [0]); }
                else placeGift(mid, s.y - 34, s.x0, s.x1, [0]);
            } else if (s.tiles >= 4) {
                const n = Math.max(1, Math.round(s.tiles / 12));
                for (let i = 0; i < n; i++) {
                    placeGift(s.x0 + (s.x1 - s.x0) * (i + 0.5) / n, s.y - 36, s.x0 + 16, s.x1 - 16, [0, TILE_SIZE, -TILE_SIZE, 2 * TILE_SIZE, -2 * TILE_SIZE]);
                }
            }
        });
        const nearChimney = ([x, y]) => Math.abs(x - goal.x) < 80 && Math.abs(y - goal.y) < 120;
        // true if a gift would land on top of a key (used below so gifts never hide keys)
        const nearKey = ([x, y]) => keySpots.some(([kx, ky]) => Math.hypot(x - kx, y - ky) < 50);

        let specialGift;
        if (this.level.specialGift) {
            specialGift = markers.specialgift
                ? [markers.specialgift.x, markers.specialgift.y]
                : [spawn.x, (groundYAt(spawn.x) ?? spawn.y + 100) - 36];
        }

        return {
            worldW: map.widthInPixels * TILE_SCALE,
            spawn,
            goal,
            giftSpots: giftSpots.filter(g => !nearChimney(g) && !nearKey(g)),
            keySpots,                                                  // where the keys float
            lockSpot: markers.lock ? center(markers.lock) : null,      // where the padlock block sits (if the map has one)
            specialGift,
            welcomeEnemies: this.level.welcomeEnemies || [],
            groundYAt,
            solidAt: (x, y) => isSolid(cell(colAt(x), rowAt(y))),
        };
    }

    create() {
        // Israel: initialize the selected stage and carry over its starting progress.
        this.level = LEVELS[this.stage];
        this.makeTextures();
        this.makeAtmosphere();
        this.coinsCollected = this.giftsOnStart;
        this.lives = this.livesOnStart;
        this.weaponUnlocked = this.weaponUnlockedOnStart;
        this.dying = false;
        this.finished = false;
        this.facing = 1;
        this.lastGrounded = 0;
        this.lastJumpPress = -1000;
        this.nextDust = 0;
        this.nextStep = 0;
        this.wasGrounded = false;
        this.lastVy = 0;
        this.kills = 0;
        this.lastShot = 0;
        this.hurtUntil = 0;
        this.invulnUntil = 0;

        // Israel: guard optional music loading and stop it cleanly when this scene shuts down.
        if (this.cache.audio.exists('bgMusic')) {
            this.bgMusic = this.sound.add('bgMusic', {
                loop: true,
                volume: 0.25
            });

            if (this.sound.locked) {
                this.sound.once(Phaser.Sound.Events.UNLOCKED, () => {
                    if (this.sys.isActive()) this.bgMusic.play();
                });
            } else {
                this.bgMusic.play();
            }

            this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                this.bgMusic.stop();
                this.bgMusic.destroy();
            });
        }

        // ---- ground & platforms ----
        this.solids = this.physics.add.staticGroup();       // ground: solid from every side
        this.oneWays = this.physics.add.staticGroup();      // ice platforms: jump up through them, land on top
        this.geo = this.buildTiledLevel();
        this.safe = { ...this.geo.spawn };

        // ---- world / camera ----
        this.physics.world.setBounds(0, 0, this.geo.worldW, 720);
        this.physics.world.setBoundsCollision(true, true, false, false); // open bottom = pits
        this.cameras.main.setBounds(0, 0, this.geo.worldW, 720);
        this.cameras.main.fadeIn(500);

        // parallax background (fixed to the camera, scrolled slower than the world)
        this.add.image(0, 0, 'sky').setOrigin(0).setDisplaySize(1280, 720).setScrollFactor(0).setDepth(-40);
        this.add.image(980, 140, 'moon').setScrollFactor(0.02).setDepth(-39);
        this.farSky = this.add.tileSprite(0, 650, 1280, 400, 'skyFar').setOrigin(0, 1).setScrollFactor(0).setDepth(-38);
        this.nearSky = this.add.tileSprite(0, 650, 1280, 400, 'skyNear').setOrigin(0, 1).setScrollFactor(0).setDepth(-37);
        this.fog = this.add.tileSprite(0, 400, 1280, 256, 'fog').setOrigin(0).setScrollFactor(0).setDepth(5);
        this.fog2 = this.add.tileSprite(0, 470, 1280, 256, 'fog').setOrigin(0).setScrollFactor(0).setDepth(6).setAlpha(0.8);
        // Optional flat sky colour behind the map (only levels that set skyColor, like Stage 3)
        if (this.level.skyColor !== undefined) this.add.rectangle(0, 0, 1280, 720, this.level.skyColor).setOrigin(0).setScrollFactor(0).setDepth(-35);
        this.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDepth(90);
        this.glow = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.4).setDepth(12);
        this.ash = this.add.particles(0, 0, 'puff', {
            x: { min: 0, max: 1280 }, y: -10, lifespan: 7000, frequency: 110, advance: 5000,
            speedY: { min: 30, max: 70 }, speedX: { min: -30, max: 10 },
            scale: { min: 0.25, max: 0.7 }, alpha: { start: 0.55, end: 0 }, tint: 0xb5b0c4,
        }).setScrollFactor(0).setDepth(55);

        // ---- collectibles ----
        this.coins = this.physics.add.staticGroup();
        const coinSpots = this.geo.giftSpots;
        // Israel: place the special Stage 2 gift separately so it can unlock the weapon.
        const specialGift = this.geo.specialGift;
        const regularCoinSpots = coinSpots.filter(([x, y]) => !specialGift || Math.hypot(x - specialGift[0], y - specialGift[1]) > 44);
        regularCoinSpots.forEach(([x, y]) => {
            const c = this.coins.create(x, y, 'gift');
            this.tweens.add({ targets: c, scale: { from: 0.9, to: 1.1 }, duration: 500 + Math.random() * 300, yoyo: true, repeat: -1 });
        });
        this.totalCoins = regularCoinSpots.length + (specialGift && !this.weaponUnlocked ? 1 : 0) + this.giftsOnStart;

        // ---- end of level ----
        this.keysRequired = this.level.keysRequired || 0;   // 0 means "no keys needed" (Stages 1 and 2)
        this.keysCollected = 0;
        this.nextDoorHint = 0;                              // stops the "door is locked" message from spamming
        if (this.keysRequired) {
            this.buildLockedDoor();      // Stage 3: a locked door plus keys to find
        } else {                         // Stages 1 and 2: the normal chimney
            this.goal = this.physics.add.staticSprite(this.geo.goal.x, this.geo.goal.y, 'goal');
            this.add.text(this.geo.goal.x, this.geo.goal.y - 115, 'Chimney! \u2193', { fontFamily: GOTH, fontSize: '28px', fill: '#e2dcf0' }).setOrigin(0.5);
        }

        // ---- player ----
        this.player = this.physics.add.sprite(this.geo.spawn.x, this.geo.spawn.y, 'santa');
        this.player.setScale(0.3);
        this.player.body.setSize(130, 290).setOffset(95, 20);   // tight hitbox inside the 320px frame
        this.player.setCollideWorldBounds(true);
        this.player.setDepth(10);
        this.player.maxHp = SANTA_STATS.hp;
        this.player.hp = this.player.maxHp;
        this.player.damage = SANTA_STATS.damage;

        // Israel: create the special upgrade gift only while the weapon is still locked.
        if (specialGift && !this.weaponUnlocked) {
            this.specialGift = this.physics.add.staticSprite(specialGift[0], specialGift[1], 'gift');
            this.tweens.add({ targets: this.specialGift, scale: { from: 0.9, to: 1.1 }, duration: 520, yoyo: true, repeat: -1 });
        }

        this.anims.create({ key: 'run_r', frames: this.anims.generateFrameNumbers('santa_r', { start: 0, end: 3 }), frameRate: 10, repeat: -1 });
        this.anims.create({ key: 'e_walk_r', frames: this.anims.generateFrameNumbers('ice', { frames: [0, 1, 3, 1] }), frameRate: 8, repeat: -1 });
        this.anims.create({ key: 'e_walk_l', frames: this.anims.generateFrameNumbers('ice2', { frames: [0, 1, 3, 1] }), frameRate: 8, repeat: -1 });
        this.anims.create({ key: 'run_l', frames: this.anims.generateFrameNumbers('santa_l', { start: 0, end: 3 }), frameRate: 10, repeat: -1 });

        this.physics.add.collider(this.player, this.solids);
        this.physics.add.collider(this.player, this.oneWays);
        this.physics.add.overlap(this.player, this.coins, (p, coin) => this.collect(coin));
        // Israel: collecting the special gift triggers the weapon unlock flow.
        if (this.specialGift?.active) this.physics.add.overlap(this.player, this.specialGift, () => this.unlockWeapon());
        this.physics.add.overlap(this.player, this.goal, () => this.reachGoal());
        // Stage 3 only: touching a key picks it up
        if (this.keysRequired) this.physics.add.overlap(this.player, this.keyGroup, (p, k) => this.collectKey(k));

        // ---- bullets & enemies ----
        this.bullets = this.physics.add.group({ allowGravity: false });
        this.enemies = this.physics.add.group({ collideWorldBounds: true });
        this.physics.add.collider(this.enemies, this.solids);
        this.physics.add.collider(this.enemies, this.oneWays);
        this.physics.add.collider(this.enemies, this.enemies);     // lets the hoard stack and climb on each other
        this.physics.add.overlap(this.bullets, this.solids, b => this.popBullet(b));
        this.physics.add.overlap(this.bullets, this.enemies, (b, e) => this.bulletHitsEnemy(b, e));
        this.physics.add.overlap(this.player, this.enemies, (p, e) => this.hurtSanta(e));
        this.hpBars = this.add.graphics().setDepth(50);

        this.geo.welcomeEnemies.forEach(x => this.spawnEnemy(x));
        this.time.addEvent({ delay: this.level.spawnDelay, loop: true, callback: () => this.spawnEnemy() });

        // camera follows with smoothing; look-ahead offset is updated in update()
        this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
        this.cameras.main.setFollowOffset(0, 60);

        // ---- particles (emitters are driven manually with explode()) ----
        const base = { tint: 0x9a98aa, lifespan: 450, scale: { start: 1, end: 0 }, alpha: { start: 0.9, end: 0 }, emitting: false };
        this.dust = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 15, max: 60 }, angle: { min: 200, max: 340 }, gravityY: -30 }).setDepth(9);
        this.jumpFx = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 60, max: 160 }, angle: { min: 180, max: 360 }, scale: { start: 1.4, end: 0 } }).setDepth(9);
        this.landFx = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 80, max: 200 }, angle: { min: 170, max: 370 }, gravityY: 200, lifespan: 500 }).setDepth(9);
        this.sparkle = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 60, max: 200 }, angle: { min: 0, max: 360 }, tint: [0xffd700, 0xffffff, 0xff5555], lifespan: 600 }).setDepth(11);

        this.magic = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 40, max: 140 }, angle: { min: 0, max: 360 }, tint: [0x7a3cff, 0x66ddff, 0xffffff], lifespan: 350 }).setDepth(11);
        this.trail = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 0, max: 20 }, tint: [0x7a3cff, 0x66ddff], lifespan: 250, scale: { start: 0.9, end: 0 } }).setDepth(9);
        this.poof = this.add.particles(0, 0, 'puff', { ...base, speed: { min: 80, max: 260 }, angle: { min: 0, max: 360 }, tint: [0x8a8a99, 0x7a1424, 0xcccccc], gravityY: 400, lifespan: 600, scale: { start: 1.3, end: 0 } }).setDepth(11);

        // ---- HUD ----
        const hud = { fontFamily: GOTH, fontSize: '30px', fill: '#e2dcf0', stroke: '#000', strokeThickness: 5 };
        this.coinText = this.add.text(20, 20, '', hud).setScrollFactor(0).setDepth(100);
        this.livesText = this.add.text(20, 60, '', hud).setScrollFactor(0).setDepth(100);
        this.hpGfx = this.add.graphics().setScrollFactor(0).setDepth(100);
        this.hpText = this.add.text(30, 104, '', { fontFamily: GOTH, fontSize: '20px', fill: '#e2dcf0', stroke: '#000', strokeThickness: 4 }).setScrollFactor(0).setDepth(101);
        this.add.text(1260, 20, 'A/D or \u2190/\u2192 move   W / \u2191 jump   Space shoot', { fontFamily: GOTH, fontSize: '22px', fill: '#e2dcf0', stroke: '#000', strokeThickness: 4 })
            .setOrigin(1, 0).setScrollFactor(0).setDepth(100);
        this.updateHud();
        // Stage 3 only: the "Keys: 0 / 3" text under the health bar
        if (this.keysRequired) {
            this.keysText = this.add.text(20, 138, '', hud).setScrollFactor(0).setDepth(100);
            this.updateKeysText();
        }

        // Mark whichever configured stage is currently the last one in the run.
        const isLastLevel = !LEVELS[this.stage + 1];
        const card = this.add.container(640, 150).setScrollFactor(0).setDepth(100).setAlpha(0.95);
        card.add(this.add.rectangle(0, 0, 520, isLastLevel ? 112 : 72, 0x070610, 0.82).setStrokeStyle(2, 0xc9a227));
        if (isLastLevel) {
            card.add(this.add.text(0, -25, 'LAST LEVEL', { fontFamily: GOTH, fontSize: '24px', fill: '#c9a227', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5));
        }
        card.add(this.add.text(0, isLastLevel ? 17 : 0, this.level.title, { fontFamily: GOTH, fontSize: '38px', fill: '#e2dcf0', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5));
        this.time.delayedCall(2200, () => this.tweens.add({ targets: card, alpha: 0, duration: 700 }));

        // ---- input ----
        const K = Phaser.Input.Keyboard.KeyCodes;
        const kb = this.input.keyboard;
        this.leftKeys = [kb.addKey(K.A), kb.addKey(K.LEFT)];
        this.rightKeys = [kb.addKey(K.D), kb.addKey(K.RIGHT)];
        this.jumpKeys = [kb.addKey(K.W), kb.addKey(K.UP)];
        this.shootKey = kb.addKey(K.SPACE);
    }

    // Arnav (from his ZIP, integrated by Israel): original health, lives, gifts, and kills HUD.
    updateHud() {
        this.coinText.setText(`Gifts: ${this.coinsCollected} / ${this.totalCoins}   Defeated: ${this.kills}`);
        this.livesText.setText(`Lives: ${this.lives}`);
        const p = this.player;
        const frac = Phaser.Math.Clamp(p.hp / p.maxHp, 0, 1);
        this.hpGfx.clear();
        this.hpGfx.fillStyle(0x000000, 0.7).fillRect(20, 100, 244, 28);
        this.hpGfx.fillStyle(frac > 0.35 ? 0x8e1b2e : 0xd62839).fillRect(22, 102, 240 * frac, 24);
        this.hpText.setText(`HP ${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`);
    }

    // Arnav (from his ZIP, integrated by Israel): original shooting and enemy combat logic;
    // Israel added the Triple Blaster spread and stage-based enemy scaling below.
    // ---------- shooting ----------
    shoot() {
        const body = this.player.body;
        const x = body.center.x + this.facing * 40;
        const y = body.center.y - 15;
        // Israel: use the unlocked Triple Blaster's three-bolt spread.
        const spread = this.weaponUnlocked ? [-0.24, 0, 0.24] : [0];
        spread.forEach(angle => {
            const b = this.bullets.create(x, y, 'bolt');
            b.body.setCircle(7, 2, 2);
            b.body.setVelocity(this.facing * Math.cos(angle) * BULLET_SPEED, Math.sin(angle) * BULLET_SPEED);
            b.dir = this.facing;
            this.time.delayedCall(1000, () => { if (b.active) b.destroy(); });
        });
        this.magic.explode(this.weaponUnlocked ? 10 : 6, x, y);
        sfx.shoot(this);
    }

    popBullet(b) {
        if (!b.active) return;
        this.magic.explode(5, b.x, b.y);
        b.destroy();
    }

    bulletHitsEnemy(b, e) {
        if (!b.active || !e.active) return;
        this.magic.explode(8, b.x, b.y);
        const dir = b.dir;
        b.destroy();
        e.hp -= this.player.damage;
        sfx.hit(this);
        e.setTintFill(0xffffff);
        this.time.delayedCall(70, () => { if (e.active) e.setTint(e.baseTint); });
        e.stunUntil = this.time.now + 120;
        e.body.setVelocityX(dir * 160);
        if (e.hp <= 0) {
            this.poof.explode(18, e.x, e.y);
            sfx.kill(this);
            this.kills++;
            this.updateHud();
            e.destroy();
        }
    }

    // Arnav (from his ZIP, integrated by Israel): enemy spawning and behavior, adapted for stages.
    // ---------- the hoard ----------
    spawnEnemy(forcedX) {
        if (this.finished || this.dying || this.enemies.countActive() >= this.level.maxEnemies) return;
        const cam = this.cameras.main;
        const inSegment = x => this.geo.groundYAt(x - 40) !== null && this.geo.groundYAt(x + 40) !== null;
        let x = forcedX;
        if (x === undefined) {
            const right = Math.random() < 0.7;
            const tries = [right, !right].map(r => Phaser.Math.Clamp(r ? cam.scrollX + 1340 : cam.scrollX - 60, 50, this.geo.worldW - 150));
            x = tries.find(inSegment);
            if (x === undefined) return;
        }
        const r = Math.random();
        const type = r < 0.6 ? 'agent' : r < 0.9 ? 'auditor' : 'collector';
        const st = ENEMY_TYPES[type];
        const groundY = this.geo.groundYAt(x);
        if (groundY === null || this.geo.solidAt?.(x, groundY - 100)) return;
        const e = this.enemies.create(x, groundY - 100, 'ice', 0);
        e.setScale(st.scale).setDepth(8).setTint(st.tint);
        e.body.setSize(150, 280).setOffset(85, 30);   // tight hitbox inside the 320px frame
        e.baseTint = st.tint;
        e.facing = 1;
        e.type = type;
        // Israel: scale enemy stats to match the selected stage's difficulty.
        e.hp = e.maxHp = Math.round(st.hp * this.level.enemyMultiplier);
        e.damage = Math.round(st.damage * this.level.enemyMultiplier);
        e.speed = st.speed * this.level.enemyMultiplier * Phaser.Math.FloatBetween(0.85, 1.15);
        e.jumpV = st.jump;
        e.nextJump = 0;
        e.stunUntil = 0;
        e.setCollideWorldBounds(true);
        e.body.setBounce(0);
    }

    updateEnemies(time) {
        const p = this.player;
        this.hpBars.clear();
        this.enemies.getChildren().forEach(e => {
            if (e.y > 820) { e.destroy(); return; }
            const b = e.body;
            const dx = p.x - e.x;
            let dir = Math.abs(dx) < 8 ? 0 : Math.sign(dx);
            const onSurface = b.blocked.down || b.touching.down;

            // don't stroll off a pit edge while standing on the ground
            const groundHere = this.geo.groundYAt(e.x);
            if (onSurface && dir && groundHere !== null && Math.abs(b.bottom - groundHere) < 4) {
                const px = e.x + dir * (b.halfWidth + 14);
                if (this.geo.groundYAt(px) === null) dir = 0;
            }
            if (time > e.stunUntil) b.setVelocityX(dir * e.speed);
            if (dir) e.facing = dir;
            const sheet = e.facing > 0 ? 'ice' : 'ice2';
            if (!onSurface) { e.anims.stop(); e.setTexture(sheet, 2); }
            else if (Math.abs(b.velocity.x) > 20) e.anims.play(e.facing > 0 ? 'e_walk_r' : 'e_walk_l', true);
            else { e.anims.stop(); e.setTexture(sheet, 0); }

            // jump when something is in the way (wall / another enemy) or Santa is above
            if (onSurface && time > e.nextJump && this.player.body.enable) {
                const blocked = (dir < 0 && (b.blocked.left || b.touching.left)) || (dir > 0 && (b.blocked.right || b.touching.right));
                const playerAbove = p.body.bottom < b.top - 20 && Math.abs(dx) < 260;
                if (blocked || playerAbove) {
                    b.setVelocityY(-e.jumpV);
                    e.nextJump = time + Phaser.Math.Between(450, 900);
                }
            }

            if (e.hp < e.maxHp) {
                const w = 34 * e.scaleX, x = e.x - w / 2, y = b.top - 10;
                this.hpBars.fillStyle(0x000000, 0.7).fillRect(x - 1, y - 1, w + 2, 6);
                this.hpBars.fillStyle(0x9b1c31).fillRect(x, y, w * (e.hp / e.maxHp), 4);
            }
        });
    }

    hurtSanta(e) {
        const now = this.time.now;
        const p = this.player;
        if (this.dying || this.finished || now < this.invulnUntil) return;
        p.hp -= e.damage;
        this.invulnUntil = now + 900;
        this.hurtUntil = now + 250;
        const dir = Math.sign(p.x - e.x) || 1;
        p.body.setVelocity(dir * 380, -330);
        this.poof.explode(8, p.x, p.y);
        this.cameras.main.shake(120, 0.008);
        sfx.hurt(this);
        this.updateHud();
        if (p.hp <= 0) { p.hp = 0; this.updateHud(); this.die(); }
    }

    collect(coin) {
        this.sparkle.explode(16, coin.x, coin.y);
        sfx.collect(this);
        coin.destroy();
        this.coinsCollected++;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
        this.updateHud();
    }

    // Israel: collect the Stage 2 upgrade, then pause play and show its instructions.
    unlockWeapon() {
        if (this.weaponUnlocked || !this.specialGift?.active) return;
        const x = this.specialGift.x;
        const y = this.specialGift.y;
        this.weaponUnlocked = true;
        this.specialGift.destroy();
        this.coinsCollected++;
        this.sparkle.explode(24, x, y);
        sfx.collect(this);
        this.updateHud();
        this.scene.pause();
        this.scene.launch('WeaponUnlock');
    }

    // ---------- key level: collect every key to open the door ----------
    // Door, keys and lock are drawn from the packed tileset frames the map's own tile objects use
    // (frame 27 = key, 28 = padlock block, 130 / 150 = door top / bottom).
    buildLockedDoor() {
        const { goal, keySpots, lockSpot } = this.geo;
        const floorY = goal.y + 85;                       // goal.y is the door's centre; its base sits on the ground
        const S = TILE_SCALE;

        this.doorTop = this.add.image(goal.x, floorY - 2 * TILE_SIZE, 'tileFrames', 130).setOrigin(0.5, 0).setScale(S).setDepth(2);
        this.doorBottom = this.add.image(goal.x, floorY - TILE_SIZE, 'tileFrames', 150).setOrigin(0.5, 0).setScale(S).setDepth(2);
        this.doorGlow = this.add.image(goal.x, floorY - TILE_SIZE, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(1);

        // invisible trigger the player touches to try the door
        this.goal = this.add.zone(goal.x, floorY - TILE_SIZE, TILE_SIZE + 8, 2 * TILE_SIZE);
        this.physics.add.existing(this.goal, true);

        // the padlock block from the map: a solid block next to the door until the last key is found
        if (lockSpot) {
            this.lockImg = this.add.image(lockSpot[0], lockSpot[1], 'tileFrames', 28).setScale(S).setDepth(3);
            this.lockBlock = this.add.zone(lockSpot[0], lockSpot[1], TILE_SIZE, TILE_SIZE);
            this.solids.add(this.lockBlock);
        }

        this.doorLabel = this.add.text(goal.x + 16, floorY - 2 * TILE_SIZE - 12, '', { fontFamily: GOTH, fontSize: '26px', fill: '#e2dcf0', stroke: '#000', strokeThickness: 4 })
            .setOrigin(1, 1).setDepth(3);

        this.keyGroup = this.physics.add.staticGroup();
        keySpots.forEach(([x, y]) => {
            const k = this.keyGroup.create(x, y, 'tileFrames', 27).setScale(S).refreshBody().setDepth(4);
            k.bob = this.tweens.add({ targets: k, y: y - 7, duration: 650 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        });
        this.updateKeysText();
    }

    updateKeysText() {
        const left = this.keysRequired - this.keysCollected;
        this.keysText?.setText(`Keys: ${this.keysCollected} / ${this.keysRequired}`);
        this.doorLabel?.setText(left > 0 ? `Locked – ${left} key${left > 1 ? 's' : ''} to go` : 'Open! ↓');
    }

    flashMessage(text) {
        const t = this.add.text(640, 230, text, { fontFamily: GOTH, fontSize: '34px', fill: '#f3dc7a', stroke: '#000', strokeThickness: 5 })
            .setOrigin(0.5).setScrollFactor(0).setDepth(110);
        this.tweens.add({ targets: t, y: 200, alpha: 0, delay: 1000, duration: 700, onComplete: () => t.destroy() });
    }

    collectKey(k) {
        if (!k.active) return;
        this.sparkle.explode(20, k.x, k.y);
        sfx.collect(this);
        k.bob?.stop();
        k.destroy();
        this.keysCollected++;
        this.updateKeysText();
        if (this.keysCollected >= this.keysRequired) this.unlockDoor();
        else this.flashMessage(`Key ${this.keysCollected} of ${this.keysRequired}`);
    }

    unlockDoor() {
        if (this.lockImg) {
            this.sparkle.explode(30, this.lockImg.x, this.lockImg.y);
            this.lockImg.destroy();
            this.lockBlock.destroy();                    // frees the way to the door
        }
        [this.doorTop, this.doorBottom].forEach(d => d.setTint(0xfff0a8));
        this.doorGlow.setAlpha(0.7);
        this.tweens.add({ targets: this.doorGlow, alpha: 0.35, duration: 600, yoyo: true, repeat: -1 });
        this.flashMessage('All keys found – the door is open!');
    }

    reachGoal() {
        if (this.finished) return;
        if (this.keysRequired && this.keysCollected < this.keysRequired) {
            if (this.time.now > this.nextDoorHint) {
                this.nextDoorHint = this.time.now + 1500;
                const left = this.keysRequired - this.keysCollected;
                this.flashMessage(`The door is locked – ${left} more key${left > 1 ? 's' : ''} needed`);
            }
            return;
        }
        this.finished = true;
        this.player.body.setVelocity(0, 0);
        this.player.body.setAllowGravity(false);
        this.sparkle.explode(40, this.goal.x, this.goal.y - 70);
        this.cameras.main.fadeOut(700);
        // Carry progress forward when another stage has been configured.
        this.time.delayedCall(750, () => {
            const nextStage = this.stage + 1;
            if (LEVELS[nextStage]) {
                this.scene.start(`Level${nextStage}`, { lives: this.lives, gifts: this.coinsCollected, weaponUnlocked: this.weaponUnlocked });
            } else {
                this.scene.start('Win', { coins: this.coinsCollected, total: this.totalCoins });
            }
        });
    }

    die() {
        if (this.dying || this.finished) return;
        this.dying = true;
        this.lives--;
        this.updateHud();
        sfx.die(this);
        this.cameras.main.shake(300, 0.012);
        this.poof.explode(24, this.player.x, Math.min(this.player.y, 700));
        this.player.body.enable = false;
        this.player.setVisible(false);
        this.glow.setVisible(false);
        if (this.lives <= 0) {
            this.cameras.main.fadeOut(500);
            this.time.delayedCall(550, () => this.scene.start('GameOver'));
            return;
        }
        this.time.delayedCall(450, () => {
            this.enemies.getChildren().filter(e => Math.abs(e.x - this.safe.x) < 350).forEach(e => e.destroy());
            this.player.hp = this.player.maxHp;
            this.player.setPosition(this.safe.x, this.safe.y);
            this.player.body.enable = true;
            this.player.body.setVelocity(0, 0);
            this.player.setVisible(true);
            this.glow.setVisible(true);
            this.invulnUntil = this.time.now + 2000;
            this.dying = false;
            this.updateHud();
        });
    }

    update(time, delta) {
        if (this.finished) return;
        const p = this.player;
        const body = p.body;
        const any = keys => keys.some(k => k.isDown);

        this.updateEnemies(time);
        if (this.dying) return;
        if (p.y > 820) { this.die(); return; }

        const grounded = body.blocked.down || body.touching.down;
        const dir = (any(this.rightKeys) ? 1 : 0) - (any(this.leftKeys) ? 1 : 0);
        if (dir) this.facing = dir;

        // horizontal movement (slightly smoothed)
        if (time > this.hurtUntil) body.setVelocityX(Phaser.Math.Linear(body.velocity.x, dir * this.level.speed, grounded ? 0.35 : 0.2));

        // shooting (hold space)
        // Israel: apply the faster firing rate only after unlocking the weapon.
        const shootCooldown = this.weaponUnlocked ? UNLOCKED_SHOOT_COOLDOWN : SHOOT_COOLDOWN;
        if (this.shootKey.isDown && time > this.lastShot + shootCooldown) {
            this.shoot();
            this.lastShot = time;
        }
        // trail on live bolts + blink while invulnerable
        this.bullets.getChildren().forEach(b => this.trail.explode(1, b.x, b.y));
        p.setAlpha(time < this.invulnUntil && Math.floor(time / 80) % 2 ? 0.35 : 1);

        // remember a safe respawn point: standing well inside a ground segment
        if (grounded) {
            this.lastGrounded = time;
            const gy = this.geo.groundYAt(p.x);
            const wellInside = gy !== null && this.geo.groundYAt(p.x - 80) !== null && this.geo.groundYAt(p.x + 80) !== null;
            if (wellInside && body.bottom >= gy - 2) this.safe = { x: p.x, y: gy - 100 };
        }

        // jump: buffer + coyote time + variable height
        if (this.jumpKeys.some(k => Phaser.Input.Keyboard.JustDown(k))) this.lastJumpPress = time;
        if (time - this.lastJumpPress < 120 && time - this.lastGrounded < 100) {
            body.setVelocityY(this.level.jumpV);
            this.lastJumpPress = -1000;
            this.lastGrounded = -1000;
            this.jumpFx.explode(10, body.center.x, body.bottom);
            sfx.jump(this);
        }
        if (this.jumpKeys.some(k => Phaser.Input.Keyboard.JustUp(k)) && body.velocity.y < -200) {
            body.setVelocityY(body.velocity.y * 0.45);
        }

        // landing juice
        if (grounded && !this.wasGrounded && this.lastVy > 250) {
            this.landFx.explode(12, body.center.x, body.bottom);
            sfx.land(this);
            this.cameras.main.shake(80, 0.003);
        }

        // running dust + footsteps
        if (grounded && Math.abs(body.velocity.x) > 60) {
            if (time > this.nextDust) {
                this.dust.explode(2, body.center.x - this.facing * 12, body.bottom);
                this.nextDust = time + 90;
            }
            if (time > this.nextStep) {
                sfx.step(this);
                this.nextStep = time + 260;
            }
        }

        // animation: run sheets when moving on ground, static Santa otherwise
        if (grounded && dir) {
            p.anims.play(dir > 0 ? 'run_r' : 'run_l', true);
        } else {
            p.anims.stop();
            if (p.texture.key !== 'santa') p.setTexture('santa');
        }

        // camera look-ahead in facing direction + parallax
        const cam = this.cameras.main;
        const targetX = -this.facing * 140;
        cam.setFollowOffset(Phaser.Math.Linear(cam.followOffset.x, targetX, 0.05), 60);
        this.farSky.tilePositionX = cam.scrollX * 0.12;
        this.nearSky.tilePositionX = cam.scrollX * 0.3;
        this.fog.tilePositionX = cam.scrollX * 0.6 + time * 0.012;
        this.fog2.tilePositionX = cam.scrollX * 0.9 - time * 0.02;
        this.glow.setPosition(body.center.x, body.center.y);

        this.wasGrounded = grounded;
        this.lastVy = body.velocity.y;
    }
}

export class Level2 extends Start {
    // Israel: reuse Start's gameplay code with Stage 2 settings and its own scene key.
    constructor() {
        super('Level2', 2);
    }
}

// Stage 3 (the key level): settings live in LEVELS[3] above.
export class Level3 extends Start {
    constructor() {
        super('Level3', 3);
    }
}
