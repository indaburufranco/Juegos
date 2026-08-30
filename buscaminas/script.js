(() => {
    'use strict';

    const gridEl = document.getElementById('grid');
    const minesLeftEl = document.getElementById('minesLeft');
    const timerEl = document.getElementById('timer');
    const statusItem = document.getElementById('statusItem');
    const difficultySelect = document.getElementById('difficultySelect');
    const restartBtn = document.getElementById('restartBtn');
    const overlay = document.getElementById('overlay');
    const overlayTitle = document.getElementById('overlayTitle');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');
    const liveStatus = document.getElementById('liveStatus');
    const boardFrame = document.querySelector('.board-frame');

    const DIFFICULTIES = {
        easy: { rows: 9, cols: 9, mines: 10 },
        medium: { rows: 12, cols: 12, mines: 20 },
        hard: { rows: 16, cols: 14, mines: 40 }
    };

    let rows, cols, mineCount, board, revealedCount, flagCount, firstClick, gameOver, timerId, seconds;

    function announce(msg) {
        liveStatus.textContent = msg;
    }

    function buildEmptyBoard() {
        board = [];
        for (let r = 0; r < rows; r++) {
            const row = [];
            for (let c = 0; c < cols; c++) {
                row.push({ mine: false, revealed: false, flagged: false, adjacent: 0 });
            }
            board.push(row);
        }
    }

    function placeMines(excludeR, excludeC) {
        let placed = 0;
        while (placed < mineCount) {
            const r = Math.floor(Math.random() * rows);
            const c = Math.floor(Math.random() * cols);
            const tooClose = Math.abs(r - excludeR) <= 1 && Math.abs(c - excludeC) <= 1;
            if (board[r][c].mine || tooClose) continue;
            board[r][c].mine = true;
            placed++;
        }
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (board[r][c].mine) continue;
                board[r][c].adjacent = countAdjacentMines(r, c);
            }
        }
    }

    function forEachNeighbor(r, c, fn) {
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const nr = r + dr, nc = c + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) fn(nr, nc);
            }
        }
    }

    function countAdjacentMines(r, c) {
        let count = 0;
        forEachNeighbor(r, c, (nr, nc) => { if (board[nr][nc].mine) count++; });
        return count;
    }

    function startTimer() {
        stopTimer();
        seconds = 0;
        timerEl.textContent = '0';
        timerId = setInterval(() => {
            seconds++;
            timerEl.textContent = String(seconds);
        }, 1000);
    }
    function stopTimer() { clearInterval(timerId); }

    // =========================================
    // TAMAÑO RESPONSIVE DEL TABLERO
    // =========================================
    function fitBoard() {
        if (!boardFrame) return;
        const style = getComputedStyle(boardFrame);
        const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        const available = boardFrame.clientWidth - paddingX;
        const gap = 3;
        const maxCell = 30;
        const minCell = 15;
        let cell = Math.floor((available - gap * (cols - 1)) / cols);
        cell = Math.max(minCell, Math.min(maxCell, cell));
        gridEl.style.setProperty('--cell-size', `${cell}px`);
    }

    function newGame() {
        const cfg = DIFFICULTIES[difficultySelect.value];
        rows = cfg.rows; cols = cfg.cols; mineCount = cfg.mines;
        buildEmptyBoard();
        revealedCount = 0;
        flagCount = 0;
        firstClick = true;
        gameOver = false;
        minesLeftEl.textContent = String(mineCount);
        statusItem.textContent = '🙂 Jugando';
        overlay.classList.remove('show');
        stopTimer();
        timerEl.textContent = '0';
        renderGrid();
        fitBoard();
        announce(`Partida nueva. Tablero de ${rows} por ${cols}, ${mineCount} minas.`);
    }

    function renderGrid() {
        gridEl.innerHTML = '';
        gridEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = document.createElement('button');
                cell.type = 'button';
                cell.className = 'ms-cell';
                cell.dataset.r = r;
                cell.dataset.c = c;
                cell.setAttribute('role', 'gridcell');
                cell.tabIndex = (r === 0 && c === 0) ? 0 : -1;
                gridEl.appendChild(cell);
                updateCellLabel(r, c);
            }
        }
    }

    function cellEl(r, c) {
        return gridEl.children[r * cols + c];
    }

    function updateCellLabel(r, c) {
        const cell = board[r][c];
        const el = cellEl(r, c);
        const pos = `fila ${r + 1}, columna ${c + 1}`;
        if (cell.revealed) {
            if (cell.mine) {
                el.setAttribute('aria-label', `Casilla ${pos}, mina`);
            } else if (cell.adjacent > 0) {
                el.setAttribute('aria-label', `Casilla ${pos}, ${cell.adjacent} minas adyacentes`);
            } else {
                el.setAttribute('aria-label', `Casilla ${pos}, vacía`);
            }
        } else if (cell.flagged) {
            el.setAttribute('aria-label', `Casilla ${pos}, marcada con bandera`);
        } else {
            el.setAttribute('aria-label', `Casilla ${pos}, sin descubrir`);
        }
    }

    function updateCellView(r, c) {
        const cell = board[r][c];
        const el = cellEl(r, c);
        el.className = 'ms-cell';
        if (cell.revealed) {
            el.classList.add('revealed');
            if (cell.mine) {
                el.classList.add('mine');
            } else if (cell.adjacent > 0) {
                el.classList.add(`n${cell.adjacent}`);
                el.textContent = String(cell.adjacent);
            } else {
                el.textContent = '';
            }
        } else if (cell.flagged) {
            el.classList.add('flag');
            el.textContent = '';
        } else {
            el.textContent = '';
        }
        updateCellLabel(r, c);
    }

    function reveal(r, c) {
        const cell = board[r][c];
        if (cell.revealed || cell.flagged) return;
        cell.revealed = true;
        revealedCount++;
        updateCellView(r, c);
        if (cell.adjacent === 0 && !cell.mine) {
            forEachNeighbor(r, c, (nr, nc) => reveal(nr, nc));
        }
    }

    function revealAllMines(hitR, hitC) {
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = board[r][c];
                if (cell.mine && !cell.flagged) {
                    cell.revealed = true;
                    updateCellView(r, c);
                }
                if (!cell.mine && cell.flagged) {
                    cellEl(r, c).classList.add('mine-wrong');
                }
            }
        }
        cellEl(hitR, hitC).classList.add('mine');
    }

    function checkWin() {
        const totalSafe = rows * cols - mineCount;
        if (revealedCount === totalSafe) {
            gameOver = true;
            stopTimer();
            if (window.GameAuth) window.GameAuth.saveScore('buscaminas', 'seconds', seconds, 'lower');
            statusItem.textContent = '😎 Ganaste';
            overlayTitle.textContent = '¡Ganaste! 🎉';
            overlayTitle.className = 'win';
            overlayText.textContent = `Despejaste el campo en ${seconds}s.`;
            overlay.classList.add('show');
            announce(`¡Ganaste! Despejaste el campo en ${seconds} segundos.`);
        }
    }

    function handleReveal(r, c) {
        if (gameOver) return;
        const cell = board[r][c];
        if (cell.flagged || cell.revealed) return;

        if (firstClick) {
            placeMines(r, c);
            firstClick = false;
            startTimer();
        }

        if (cell.mine) {
            cell.revealed = true;
            gameOver = true;
            stopTimer();
            statusItem.textContent = '💀 Perdiste';
            revealAllMines(r, c);
            overlayTitle.textContent = '¡Boom! 💥';
            overlayTitle.className = 'lose';
            overlayText.textContent = 'Pisaste una mina.';
            overlay.classList.add('show');
            announce('¡Boom! Pisaste una mina. Partida terminada.');
            return;
        }

        reveal(r, c);
        if (!gameOver) {
            const adj = board[r][c].adjacent;
            announce(adj > 0 ? `Casilla vacía con ${adj} minas adyacentes.` : 'Casilla vacía.');
        }
        checkWin();
    }

    function handleFlag(r, c) {
        if (gameOver) return;
        const cell = board[r][c];
        if (cell.revealed) return;
        cell.flagged = !cell.flagged;
        flagCount += cell.flagged ? 1 : -1;
        minesLeftEl.textContent = String(mineCount - flagCount);
        updateCellView(r, c);
        announce(cell.flagged ? `Bandera puesta en fila ${r + 1}, columna ${c + 1}.` : `Bandera quitada en fila ${r + 1}, columna ${c + 1}.`);
    }

    // =========================================
    // NAVEGACIÓN POR TECLADO (tabindex itinerante)
    // =========================================
    function setRovingFocus(r, c, moveFocus) {
        const current = gridEl.querySelector('.ms-cell[tabindex="0"]');
        if (current) current.tabIndex = -1;
        const el = cellEl(r, c);
        if (!el) return;
        el.tabIndex = 0;
        if (moveFocus) el.focus();
    }

    const ARROW_DELTA = {
        ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]
    };

    gridEl.addEventListener('keydown', (e) => {
        const el = e.target.closest('.ms-cell');
        if (!el) return;
        const r = Number(el.dataset.r), c = Number(el.dataset.c);

        if (ARROW_DELTA[e.key]) {
            e.preventDefault();
            const [dr, dc] = ARROW_DELTA[e.key];
            const nr = Math.max(0, Math.min(rows - 1, r + dr));
            const nc = Math.max(0, Math.min(cols - 1, c + dc));
            setRovingFocus(nr, nc, true);
        } else if (e.key === 'f' || e.key === 'F') {
            e.preventDefault();
            handleFlag(r, c);
        }
    });

    gridEl.addEventListener('click', (e) => {
        const el = e.target.closest('.ms-cell');
        if (!el) return;
        const r = Number(el.dataset.r), c = Number(el.dataset.c);
        setRovingFocus(r, c, false);
        handleReveal(r, c);
    });

    gridEl.addEventListener('contextmenu', (e) => {
        const el = e.target.closest('.ms-cell');
        if (!el) return;
        e.preventDefault();
        handleFlag(Number(el.dataset.r), Number(el.dataset.c));
    });

    // mantener presionado en celular para marcar bandera
    let pressTimer = null;
    gridEl.addEventListener('touchstart', (e) => {
        const el = e.target.closest('.ms-cell');
        if (!el) return;
        pressTimer = setTimeout(() => {
            handleFlag(Number(el.dataset.r), Number(el.dataset.c));
            pressTimer = null;
        }, 450);
    }, { passive: true });
    gridEl.addEventListener('touchend', () => {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    });
    gridEl.addEventListener('touchmove', () => {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    });

    restartBtn.addEventListener('click', newGame);
    overlayRestart.addEventListener('click', newGame);
    difficultySelect.addEventListener('change', newGame);
    window.addEventListener('resize', fitBoard);

    newGame();
})();
