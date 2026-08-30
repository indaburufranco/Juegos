(() => {
    'use strict';

    const canvas = document.getElementById('board');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('score');
    const bestEl = document.getElementById('best');
    const speedLabel = document.getElementById('speedLabel');
    const speedSelect = document.getElementById('speedSelect');
    const pauseBtn = document.getElementById('pauseBtn');
    const restartBtn = document.getElementById('restartBtn');
    const overlay = document.getElementById('overlay');
    const overlayTitle = document.getElementById('overlayTitle');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');
    const dpad = document.querySelector('.dpad');
    const liveStatus = document.getElementById('liveStatus');

    function announce(msg) { liveStatus.textContent = msg; }

    const GRID = 20; // celdas por lado
    const CELL = canvas.width / GRID;
    const STORAGE_KEY = 'vivorita-best-score';

    let snake, dir, nextDir, food, score, best, tickMs, timer, running, paused;

    function loadBest() {
        return Number(localStorage.getItem(STORAGE_KEY)) || 0;
    }
    function saveBest(v) {
        try { localStorage.setItem(STORAGE_KEY, String(v)); } catch (e) { /* almacenamiento no disponible */ }
    }

    function randomFood() {
        let pos;
        do {
            pos = {
                x: Math.floor(Math.random() * GRID),
                y: Math.floor(Math.random() * GRID)
            };
        } while (snake.some(s => s.x === pos.x && s.y === pos.y));
        return pos;
    }

    function reset() {
        snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
        dir = { x: 1, y: 0 };
        nextDir = { x: 1, y: 0 };
        food = randomFood();
        score = 0;
        running = true;
        paused = false;
        pauseBtn.textContent = '⏸ Pausar';
        scoreEl.textContent = '0';
        overlay.classList.remove('show');
        tickMs = Number(speedSelect.value);
        clearInterval(timer);
        timer = setInterval(tick, tickMs);
        draw();
        announce('Partida nueva. Usá las flechas para moverte.');
    }

    function endGame() {
        running = false;
        clearInterval(timer);
        if (score > best) {
            best = score;
            saveBest(best);
            bestEl.textContent = String(best);
            if (window.GameAuth) window.GameAuth.saveScore('vivorita', 'score', best, 'higher');
        }
        overlayTitle.textContent = '¡Perdiste!';
        overlayTitle.className = 'lose';
        overlayText.textContent = `Puntaje final: ${score}`;
        overlay.classList.add('show');
        announce(`Perdiste. Puntaje final: ${score}.`);
    }

    function tick() {
        if (!running || paused) return;
        dir = nextDir;
        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

        if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID) {
            return endGame();
        }
        if (snake.some(s => s.x === head.x && s.y === head.y)) {
            return endGame();
        }

        snake.unshift(head);

        if (head.x === food.x && head.y === food.y) {
            score += 10;
            scoreEl.textContent = String(score);
            food = randomFood();
        } else {
            snake.pop();
        }

        draw();
    }

    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // tablero a cuadros sutil
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                ctx.fillStyle = (x + y) % 2 === 0 ? '#171a22' : '#14171f';
                ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
            }
        }

        // comida
        ctx.fillStyle = '#f2725a';
        const fp = 3;
        ctx.beginPath();
        ctx.roundRect(food.x * CELL + fp, food.y * CELL + fp, CELL - fp * 2, CELL - fp * 2, 4);
        ctx.fill();

        // vivorita
        snake.forEach((seg, i) => {
            ctx.fillStyle = i === 0 ? '#5eead4' : '#3fae9c';
            const p = 2;
            ctx.beginPath();
            ctx.roundRect(seg.x * CELL + p, seg.y * CELL + p, CELL - p * 2, CELL - p * 2, 5);
            ctx.fill();
        });
    }

    function setDirection(x, y) {
        // evita ir en reversa directa (chocarse consigo misma al instante)
        if (snake.length > 1 && x === -dir.x && y === -dir.y) return;
        nextDir = { x, y };
    }

    const KEY_MAP = {
        ArrowUp: [0, -1], KeyW: [0, -1],
        ArrowDown: [0, 1], KeyS: [0, 1],
        ArrowLeft: [-1, 0], KeyA: [-1, 0],
        ArrowRight: [1, 0], KeyD: [1, 0]
    };

    document.addEventListener('keydown', (e) => {
        if (KEY_MAP[e.code]) {
            e.preventDefault();
            const [x, y] = KEY_MAP[e.code];
            setDirection(x, y);
        } else if (e.code === 'Space') {
            e.preventDefault();
            togglePause();
        }
    });

    dpad.addEventListener('click', (e) => {
        const btn = e.target.closest('.dpad-btn');
        if (!btn) return;
        const map = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
        const [x, y] = map[btn.dataset.dir];
        setDirection(x, y);
    });

    // swipe táctil sobre el tablero
    let touchStart = null;
    canvas.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0];
        touchStart = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    canvas.addEventListener('touchend', (e) => {
        if (!touchStart) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - touchStart.x;
        const dy = t.clientY - touchStart.y;
        if (Math.abs(dx) > Math.abs(dy)) {
            if (Math.abs(dx) > 24) setDirection(dx > 0 ? 1 : -1, 0);
        } else {
            if (Math.abs(dy) > 24) setDirection(0, dy > 0 ? 1 : -1);
        }
        touchStart = null;
    }, { passive: true });

    function togglePause() {
        if (!running) return;
        paused = !paused;
        pauseBtn.textContent = paused ? '▶ Continuar' : '⏸ Pausar';
        announce(paused ? `Pausado. Puntaje: ${score}.` : 'Reanudado.');
    }

    pauseBtn.addEventListener('click', togglePause);
    restartBtn.addEventListener('click', reset);
    overlayRestart.addEventListener('click', reset);

    speedSelect.addEventListener('change', () => {
        const labels = { '200': 'Muy lenta', '170': 'Lenta', '140': 'Normal', '100': 'Rápida', '70': 'Muy rápida' };
        speedLabel.textContent = labels[speedSelect.value] || 'Normal';
        tickMs = Number(speedSelect.value);
        if (running) {
            clearInterval(timer);
            timer = setInterval(tick, tickMs);
        }
    });

    best = loadBest();
    bestEl.textContent = String(best);
    reset();
})();
