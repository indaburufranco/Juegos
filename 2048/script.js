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

    const SIZE = 4;
    const STORAGE_KEY = '2048-best-score';
    let board, score, best, gameOver, won, continued;

    function loadBest() { return Number(localStorage.getItem(STORAGE_KEY)) || 0; }
    function saveBest(v) {
        try { localStorage.setItem(STORAGE_KEY, String(v)); } catch (e) { /* almacenamiento no disponible */ }
    }

    function emptyBoard() {
        return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
    }

    function emptyCells() {
        const cells = [];
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (board[r][c] === 0) cells.push([r, c]);
            }
        }
        return cells;
    }

    function spawnTile() {
        const cells = emptyCells();
        if (cells.length === 0) return null;
        const [r, c] = cells[Math.floor(Math.random() * cells.length)];
        board[r][c] = Math.random() < 0.9 ? 2 : 4;
        return [r, c];
    }

    function newGame() {
        board = emptyBoard();
        score = 0;
        gameOver = false;
        won = false;
        continued = false;
        scoreEl.textContent = '0';
        overlay.classList.remove('show');
        spawnTile();
        spawnTile();
        render([]);
    }

    // Setup del fondo de celdas (una sola vez)
    function setupBackground() {
        gridEl.innerHTML = '';
        for (let i = 0; i < SIZE * SIZE; i++) {
            const bg = document.createElement('div');
            bg.className = 'cell-bg';
            gridEl.appendChild(bg);
        }
    }

    function render(spawned) {
        // saca los tiles existentes (deja las celdas de fondo)
        gridEl.querySelectorAll('.tile').forEach(t => t.remove());

        const rect = gridEl.getBoundingClientRect();
        const gap = 10;
        const cellSize = (rect.width - gap * (SIZE + 1)) / SIZE;

        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const v = board[r][c];
                if (!v) continue;
                const tile = document.createElement('div');
                tile.className = 'tile';
                const isSpawn = spawned.some(([sr, sc]) => sr === r && sc === c);
                if (isSpawn) tile.classList.add('spawn');
                tile.dataset.v = v > 2048 ? '2048' : String(v);
                tile.textContent = String(v);
                tile.style.width = `${cellSize}px`;
                tile.style.height = `${cellSize}px`;
                tile.style.top = `${gap + r * (cellSize + gap)}px`;
                tile.style.left = `${gap + c * (cellSize + gap)}px`;
                tile.style.fontSize = v >= 1024 ? '1.3rem' : v >= 128 ? '1.5rem' : '1.7rem';
                gridEl.appendChild(tile);
            }
        }
        scoreEl.textContent = String(score);
    }

    function slideRowLeft(row) {
        const filtered = row.filter(v => v !== 0);
        const result = [];
        let gained = 0;
        for (let i = 0; i < filtered.length; i++) {
            if (filtered[i] === filtered[i + 1]) {
                const merged = filtered[i] * 2;
                result.push(merged);
                gained += merged;
                if (merged >= 2048) won = true;
                i++;
            } else {
                result.push(filtered[i]);
            }
        }
        while (result.length < SIZE) result.push(0);
        return { row: result, gained, moved: JSON.stringify(row) !== JSON.stringify(result) };
    }

    function rotateBoard(b) {
        // rota 90° en sentido horario
        const n = b.length;
        const res = emptyBoard();
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                res[c][n - 1 - r] = b[r][c];
            }
        }
        return res;
    }

    function move(direction) {
        if (gameOver) return;
        let rotations = 0;
        if (direction === 'up') rotations = 3;
        else if (direction === 'right') rotations = 2;
        else if (direction === 'down') rotations = 1;
        // left = 0

        let working = board;
        for (let i = 0; i < rotations; i++) working = rotateBoard(working);

        let moved = false;
        let gained = 0;
        const newRows = working.map(row => {
            const res = slideRowLeft(row);
            if (res.moved) moved = true;
            gained += res.gained;
            return res.row;
        });

        let result = newRows;
        // deshace la rotación (rotar 4 - rotations veces más)
        for (let i = 0; i < (4 - rotations) % 4; i++) result = rotateBoard(result);

        if (!moved) return;

        board = result;
        score += gained;
        const spawnedAt = spawnTile();
        render(spawnedAt ? [spawnedAt] : []);

        if (won && !continued) {
            gameOver = true;
            overlayTitle.textContent = '¡Llegaste a 2048! 🎉';
            overlayTitle.className = 'win';
            overlayText.textContent = `Puntaje: ${score}. ¡Felicitaciones!`;
            overlay.classList.add('show');
        }

        if (score > best) {
            best = score;
            saveBest(best);
            bestEl.textContent = String(best);
        }

        if (!canMove()) {
            gameOver = true;
            overlayTitle.textContent = 'Sin movimientos';
            overlayTitle.className = 'lose';
            overlayText.textContent = `Puntaje final: ${score}`;
            overlay.classList.add('show');
        }
    }

    function canMove() {
        if (emptyCells().length > 0) return true;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const v = board[r][c];
                if (c < SIZE - 1 && board[r][c + 1] === v) return true;
                if (r < SIZE - 1 && board[r + 1][c] === v) return true;
            }
        }
        return false;
    }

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
    overlayRestart.addEventListener('click', () => {
        if (won && gameOver) {
            // si ganó, "jugar de nuevo" reinicia; pero permitimos seguir jugando cerrando el overlay
        }
        newGame();
    });

    window.addEventListener('resize', () => render([]));

    best = loadBest();
    bestEl.textContent = String(best);
    setupBackground();
    newGame();
})();
