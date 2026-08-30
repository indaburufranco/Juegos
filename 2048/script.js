(() => {
    'use strict';

    const gridEl = document.getElementById('grid');
    const scoreEl = document.getElementById('score');
    const bestEl = document.getElementById('best');
    const restartBtn = document.getElementById('restartBtn');
    const overlay = document.getElementById('overlay');
    const overlayTitle = document.getElementById('overlayTitle');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');
    const liveStatus = document.getElementById('liveStatus');

    function announce(msg) { liveStatus.textContent = msg; }

    const SIZE = 4;
    const SLIDE_MS = 150; // debe coincidir con la duración de transición en style.css
    const STORAGE_KEY = '2048-best-score';
    const DIRS = {
        left: { dr: 0, dc: -1 },
        right: { dr: 0, dc: 1 },
        up: { dr: -1, dc: 0 },
        down: { dr: 1, dc: 0 }
    };

    let grid;           // SIZE x SIZE de Tile|null
    let tileEls;         // Map id -> elemento DOM (persiste entre movimientos para animar)
    let score, best, gameOver, won, uid, animating;

    function loadBest() { return Number(localStorage.getItem(STORAGE_KEY)) || 0; }
    function saveBest(v) {
        try { localStorage.setItem(STORAGE_KEY, String(v)); } catch (e) { /* almacenamiento no disponible */ }
    }

    function withinBounds(r, c) { return r >= 0 && r < SIZE && c >= 0 && c < SIZE; }

    function createTile(r, c, value) {
        return { id: uid++, r, c, value, mergedFrom: null };
    }

    function emptyGrid() {
        return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    }

    function getAllTiles() {
        const tiles = [];
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (grid[r][c]) tiles.push(grid[r][c]);
            }
        }
        return tiles;
    }

    function addRandomTile() {
        const empties = [];
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (!grid[r][c]) empties.push([r, c]);
            }
        }
        if (empties.length === 0) return null;
        const [r, c] = empties[Math.floor(Math.random() * empties.length)];
        const tile = createTile(r, c, Math.random() < 0.9 ? 2 : 4);
        grid[r][c] = tile;
        return tile;
    }

    // =========================================
    // JUEGO NUEVO
    // =========================================
    function newGame() {
        grid = emptyGrid();
        tileEls = new Map();
        gridEl.querySelectorAll('.tile').forEach(el => el.remove());
        score = 0;
        gameOver = false;
        won = false;
        uid = 0;
        animating = false;
        scoreEl.textContent = '0';
        overlay.classList.remove('show');

        const a = addRandomTile();
        const b = addRandomTile();
        if (a) createTileEl(a, { spawn: true });
        if (b) createTileEl(b, { spawn: true });
        announce('Partida nueva.');
    }

    function setupBackground() {
        gridEl.innerHTML = '';
        for (let i = 0; i < SIZE * SIZE; i++) {
            const bg = document.createElement('div');
            bg.className = 'cell-bg';
            gridEl.appendChild(bg);
        }
    }

    // =========================================
    // POSICIONAMIENTO / RENDER
    // =========================================
    function cellRect(r, c) {
        const rect = gridEl.getBoundingClientRect();
        const gap = 10;
        const size = (rect.width - gap * (SIZE + 1)) / SIZE;
        return { top: gap + r * (size + gap), left: gap + c * (size + gap), size };
    }

    function styleTile(el, tile) {
        const v = tile.value;
        el.dataset.v = v > 2048 ? '2048' : String(v);
        el.textContent = String(v);
        el.style.fontSize = v >= 1024 ? '1.3rem' : v >= 128 ? '1.5rem' : '1.7rem';
    }

    function createTileEl(tile, { spawn, merge } = {}) {
        const el = document.createElement('div');
        el.className = 'tile' + (spawn ? ' spawn' : '') + (merge ? ' merged' : '');
        el.dataset.id = tile.id;
        const { top, left, size } = cellRect(tile.r, tile.c);
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.top = `${top}px`;
        el.style.left = `${left}px`;
        styleTile(el, tile);
        gridEl.appendChild(el);
        tileEls.set(tile.id, el);
        return el;
    }

    function positionTileEl(tile) {
        const el = tileEls.get(tile.id);
        if (!el) { createTileEl(tile); return; }
        const { top, left } = cellRect(tile.r, tile.c);
        el.style.top = `${top}px`;
        el.style.left = `${left}px`;
    }

    function repositionInstant() {
        tileEls.forEach(el => { el.style.transition = 'none'; });
        getAllTiles().forEach(positionTileEl);
        // fuerza reflow antes de restaurar la transición
        void gridEl.offsetWidth;
        tileEls.forEach(el => { el.style.transition = ''; });
    }

    // =========================================
    // LÓGICA DE MOVIMIENTO
    // =========================================
    function buildTraversals(vector) {
        const rows = [...Array(SIZE).keys()];
        const cols = [...Array(SIZE).keys()];
        if (vector.dr === 1) rows.reverse();
        if (vector.dc === 1) cols.reverse();
        return { rows, cols };
    }

    function findFarthestPosition(r, c, vector) {
        let pr = r, pc = c;
        let nr = r + vector.dr, nc = c + vector.dc;
        while (withinBounds(nr, nc) && !grid[nr][nc]) {
            pr = nr; pc = nc;
            nr += vector.dr; nc += vector.dc;
        }
        return { farthestR: pr, farthestC: pc, nextR: nr, nextC: nc };
    }

    function canMove() {
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (!grid[r][c]) return true;
            }
        }
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const v = grid[r][c].value;
                if (c < SIZE - 1 && grid[r][c + 1].value === v) return true;
                if (r < SIZE - 1 && grid[r + 1][c].value === v) return true;
            }
        }
        return false;
    }

    function move(direction) {
        if (gameOver || animating) return;
        const vector = DIRS[direction];
        const traversals = buildTraversals(vector);
        const removed = [];
        let moved = false;
        let gained = 0;
        let bestMerge = 0;

        getAllTiles().forEach(t => { t.mergedFrom = null; });

        traversals.rows.forEach(r => {
            traversals.cols.forEach(c => {
                const tile = grid[r][c];
                if (!tile) return;
                const { farthestR, farthestC, nextR, nextC } = findFarthestPosition(r, c, vector);
                const nextTile = withinBounds(nextR, nextC) ? grid[nextR][nextC] : null;

                if (nextTile && nextTile.value === tile.value && !nextTile.mergedFrom) {
                    const merged = createTile(nextR, nextC, tile.value * 2);
                    merged.mergedFrom = [tile, nextTile];
                    grid[r][c] = null;
                    grid[nextR][nextC] = merged;
                    tile.r = nextR; tile.c = nextC; // para animar el deslizamiento hasta la celda destino
                    removed.push(tile, nextTile);
                    gained += merged.value;
                    if (merged.value > bestMerge) bestMerge = merged.value;
                    if (merged.value >= 2048) won = true;
                    moved = true;
                } else if (farthestR !== r || farthestC !== c) {
                    grid[r][c] = null;
                    grid[farthestR][farthestC] = tile;
                    tile.r = farthestR; tile.c = farthestC;
                    moved = true;
                }
            });
        });

        if (!moved) return;

        score += gained;
        scoreEl.textContent = String(score);
        if (score > best) {
            best = score;
            saveBest(best);
            bestEl.textContent = String(best);
            if (window.GameAuth) window.GameAuth.saveScore('2048', 'score', best, 'higher');
        }

        animateMove(removed, bestMerge);
    }

    function animateMove(removed, bestMerge) {
        animating = true;

        // fase 1: desliza las fichas existentes (incluidas las que se van a fusionar) a su celda destino.
        // OJO: la ficha nueva todavía no se sortea acá, para que esta pasada no la encuentre sin
        // elemento propio y termine creándosela antes de tiempo (eso duplicaba fichas).
        removed.forEach(positionTileEl);
        getAllTiles().filter(t => !t.mergedFrom).forEach(positionTileEl);

        // fase 2: tras el deslizamiento, reemplaza el par fusionado por la ficha nueva y recién ahí
        // sortea y aparece la ficha nueva
        setTimeout(() => {
            removed.forEach(t => {
                const el = tileEls.get(t.id);
                if (el) { el.remove(); tileEls.delete(t.id); }
            });
            getAllTiles().filter(t => t.mergedFrom).forEach(t => createTileEl(t, { merge: true }));

            const spawned = addRandomTile();
            if (spawned) createTileEl(spawned, { spawn: true });

            animating = false;
            if (bestMerge > 0) announce(`Ficha ${bestMerge}. Puntaje: ${score}.`);
            checkEndConditions();
        }, SLIDE_MS);
    }

    function checkEndConditions() {
        if (won) {
            gameOver = true;
            overlayTitle.textContent = '¡Llegaste a 2048! 🎉';
            overlayTitle.className = 'win';
            overlayText.textContent = `Puntaje: ${score}. ¡Felicitaciones!`;
            overlay.classList.add('show');
            announce(`¡Llegaste a 2048! Puntaje: ${score}.`);
            return;
        }
        if (!canMove()) {
            gameOver = true;
            overlayTitle.textContent = 'Sin movimientos';
            overlayTitle.className = 'lose';
            overlayText.textContent = `Puntaje final: ${score}`;
            overlay.classList.add('show');
            announce(`Sin movimientos posibles. Puntaje final: ${score}.`);
        }
    }

    // =========================================
    // CONTROLES
    // =========================================
    const KEY_MAP = {
        ArrowUp: 'up', KeyW: 'up',
        ArrowDown: 'down', KeyS: 'down',
        ArrowLeft: 'left', KeyA: 'left',
        ArrowRight: 'right', KeyD: 'right'
    };

    document.addEventListener('keydown', (e) => {
        const dir = KEY_MAP[e.code];
        if (!dir) return;
        e.preventDefault();
        move(dir);
    });

    let touchStart = null;
    gridEl.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0];
        touchStart = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    gridEl.addEventListener('touchend', (e) => {
        if (!touchStart) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - touchStart.x;
        const dy = t.clientY - touchStart.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { touchStart = null; return; }
        if (Math.abs(dx) > Math.abs(dy)) {
            move(dx > 0 ? 'right' : 'left');
        } else {
            move(dy > 0 ? 'down' : 'up');
        }
        touchStart = null;
    }, { passive: true });

    restartBtn.addEventListener('click', newGame);
    overlayRestart.addEventListener('click', newGame);
    window.addEventListener('resize', () => { if (!animating) repositionInstant(); });

    best = loadBest();
    bestEl.textContent = String(best);
    setupBackground();
    newGame();
})();
