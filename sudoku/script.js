(() => {
    'use strict';

    const gridEl = document.getElementById('grid');
    const timerEl = document.getElementById('timer');
    const mistakesEl = document.getElementById('mistakes');
    const difficultySelect = document.getElementById('difficultySelect');
    const restartBtn = document.getElementById('restartBtn');
    const numberPad = document.getElementById('numberPad');
    const overlay = document.getElementById('overlay');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');
    const liveStatus = document.getElementById('liveStatus');
    const boardFrame = document.querySelector('.sudoku-board');

    function announce(msg) { liveStatus.textContent = msg; }

    const GIVENS_BY_DIFFICULTY = { facil: 42, media: 34, dificil: 27, experto: 23 };

    let solution, values, given, selected, mistakes, seconds, timerId, started, gameOver, cellEls;

    // =========================================
    // REGLAS / SOLVER
    // =========================================
    function idx(r, c) { return r * 9 + c; }
    function boxStart(n) { return n - (n % 3); }

    function isValid(g, r, c, v) {
        for (let i = 0; i < 9; i++) {
            if (g[idx(r, i)] === v) return false;
            if (g[idx(i, c)] === v) return false;
        }
        const br = boxStart(r), bc = boxStart(c);
        for (let dr = 0; dr < 3; dr++) {
            for (let dc = 0; dc < 3; dc++) {
                if (g[idx(br + dr, bc + dc)] === v) return false;
            }
        }
        return true;
    }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function generateSolved() {
        const g = new Array(81).fill(0);
        function solve(pos) {
            if (pos === 81) return true;
            const r = Math.floor(pos / 9), c = pos % 9;
            const candidates = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
            for (const v of candidates) {
                if (isValid(g, r, c, v)) {
                    g[pos] = v;
                    if (solve(pos + 1)) return true;
                    g[pos] = 0;
                }
            }
            return false;
        }
        solve(0);
        return g;
    }

    function countSolutions(g, limit) {
        const work = g.slice();
        let count = 0;
        function solve() {
            let pos = -1;
            for (let i = 0; i < 81; i++) { if (work[i] === 0) { pos = i; break; } }
            if (pos === -1) { count++; return count >= limit; }
            const r = Math.floor(pos / 9), c = pos % 9;
            for (let v = 1; v <= 9; v++) {
                if (isValid(work, r, c, v)) {
                    work[pos] = v;
                    if (solve()) return true;
                    work[pos] = 0;
                }
            }
            return false;
        }
        solve();
        return count;
    }

    function carvePuzzle(solved, targetGivens) {
        const puzzle = solved.slice();
        const order = shuffle([...Array(81).keys()]);
        let remaining = 81;
        for (const pos of order) {
            if (remaining <= targetGivens) break;
            const backup = puzzle[pos];
            puzzle[pos] = 0;
            if (countSolutions(puzzle, 2) === 1) {
                remaining--;
            } else {
                puzzle[pos] = backup;
            }
        }
        return puzzle;
    }

    // =========================================
    // TAMAÑO RESPONSIVE
    // =========================================
    function fitBoard() {
        if (!boardFrame) return;
        const style = getComputedStyle(boardFrame);
        const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        const available = boardFrame.clientWidth - paddingX;
        let cell = Math.floor(available / 9);
        cell = Math.max(26, Math.min(48, cell));
        gridEl.style.setProperty('--cell-size', `${cell}px`);
    }

    // =========================================
    // JUEGO NUEVO
    // =========================================
    function newGame() {
        const target = GIVENS_BY_DIFFICULTY[difficultySelect.value];
        solution = generateSolved();
        const puzzle = carvePuzzle(solution, target);
        values = puzzle.slice();
        given = puzzle.map(v => v !== 0);
        selected = null;
        mistakes = 0;
        started = false;
        gameOver = false;
        mistakesEl.textContent = '0';
        overlay.classList.remove('show');
        stopTimer();
        timerEl.textContent = '0';

        renderGrid();
        fitBoard();
        announce(`Partida nueva, dificultad ${difficultySelect.options[difficultySelect.selectedIndex].text}.`);
    }

    function startTimer() {
        stopTimer();
        seconds = 0;
        timerEl.textContent = '0';
        timerId = setInterval(() => { seconds++; timerEl.textContent = String(seconds); }, 1000);
    }
    function stopTimer() { clearInterval(timerId); }
    function ensureStarted() { if (!started) { started = true; startTimer(); } }

    // =========================================
    // RENDER
    // =========================================
    function renderGrid() {
        gridEl.innerHTML = '';
        cellEls = [];
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                const i = idx(r, c);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'sk-cell' + (given[i] ? ' given' : '');
                btn.dataset.r = r;
                btn.dataset.c = c;
                btn.tabIndex = (r === 0 && c === 0) ? 0 : -1;
                if (values[i]) btn.textContent = String(values[i]);
                btn.setAttribute('aria-label', cellLabel(i));
                btn.addEventListener('click', () => selectCell(i, true));
                gridEl.appendChild(btn);
                cellEls.push(btn);
            }
        }
    }

    function cellLabel(i) {
        const r = Math.floor(i / 9) + 1, c = (i % 9) + 1;
        const pos = `fila ${r}, columna ${c}`;
        if (given[i]) return `Casillero ${pos}, dato fijo ${values[i]}`;
        if (values[i]) return `Casillero ${pos}, contiene ${values[i]}`;
        return `Casillero ${pos}, vacío`;
    }

    function peersOf(i) {
        const r = Math.floor(i / 9), c = i % 9;
        const peers = new Set();
        for (let k = 0; k < 9; k++) { peers.add(idx(r, k)); peers.add(idx(k, c)); }
        const br = boxStart(r), bc = boxStart(c);
        for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) peers.add(idx(br + dr, bc + dc));
        peers.delete(i);
        return peers;
    }

    function hasConflict(i) {
        if (!values[i]) return false;
        const peers = peersOf(i);
        for (const p of peers) { if (values[p] === values[i]) return true; }
        return false;
    }

    function refreshAll() {
        for (let i = 0; i < 81; i++) refreshCell(i);
    }

    function refreshCell(i) {
        const el = cellEls[i];
        el.textContent = values[i] ? String(values[i]) : '';
        el.setAttribute('aria-label', cellLabel(i));
        el.classList.toggle('user-value', !given[i] && !!values[i]);
        el.classList.toggle('error', !given[i] && hasConflict(i));
        el.classList.toggle('selected', selected === i);

        let isPeer = false, isSameValue = false;
        if (selected !== null) {
            isPeer = peersOf(selected).has(i);
            if (values[selected] && values[i] === values[selected]) isSameValue = true;
        }
        el.classList.toggle('peer', isPeer && selected !== i);
        el.classList.toggle('same-value', isSameValue && selected !== i);
    }

    // =========================================
    // SELECCIÓN / ENTRADA
    // =========================================
    function selectCell(i, moveFocus) {
        const prevSelected = selected;
        selected = i;
        const current = gridEl.querySelector('.sk-cell[tabindex="0"]');
        if (current) current.tabIndex = -1;
        cellEls[i].tabIndex = 0;
        if (moveFocus) cellEls[i].focus();

        refreshAll();
        if (prevSelected !== i) announce(cellLabel(i));
    }

    function placeValue(v) {
        if (selected === null || gameOver) return;
        if (given[selected]) return;
        if (v !== 0 && values[selected] === v) return;

        ensureStarted();
        values[selected] = v;

        if (v !== 0 && v !== solution[selected]) {
            mistakes++;
            mistakesEl.textContent = String(mistakes);
        }

        refreshCell(selected);
        gridEl.querySelectorAll('.sk-cell').forEach((_, i) => { if (peersOf(selected).has(i) || i === selected) refreshCell(i); });

        if (v === 0) {
            announce('Casillero borrado.');
        } else if (hasConflict(selected)) {
            cellEls[selected].classList.add('shake');
            setTimeout(() => cellEls[selected].classList.remove('shake'), 300);
            announce(`Pusiste ${v}. Se repite con otro casillero de la misma fila, columna o cuadro.`);
        } else {
            announce(`Pusiste ${v}.`);
        }

        checkWin();
    }

    function checkWin() {
        if (values.some(v => v === 0)) return;
        if (values.some((v, i) => v !== solution[i])) return;
        gameOver = true;
        stopTimer();
        if (window.GameAuth) window.GameAuth.saveScore('sudoku', 'seconds', seconds, 'lower');
        overlayText.textContent = `Completaste el sudoku en ${seconds}s con ${mistakes} error${mistakes === 1 ? '' : 'es'}.`;
        overlay.classList.add('show');
        announce(`¡Completaste el sudoku en ${seconds} segundos!`);
    }

    // =========================================
    // CONTROLES
    // =========================================
    const ARROW_DELTA = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

    gridEl.addEventListener('keydown', (e) => {
        const el = e.target.closest('.sk-cell');
        if (!el) return;
        const r = Number(el.dataset.r), c = Number(el.dataset.c);

        if (ARROW_DELTA[e.key]) {
            e.preventDefault();
            const [dr, dc] = ARROW_DELTA[e.key];
            const nr = Math.max(0, Math.min(8, r + dr));
            const nc = Math.max(0, Math.min(8, c + dc));
            selectCell(idx(nr, nc), true);
        } else if (/^[1-9]$/.test(e.key)) {
            e.preventDefault();
            placeValue(Number(e.key));
        } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
            e.preventDefault();
            placeValue(0);
        }
    });

    numberPad.addEventListener('click', (e) => {
        const btn = e.target.closest('.sk-pad-btn');
        if (!btn) return;
        placeValue(Number(btn.dataset.num));
    });

    restartBtn.addEventListener('click', newGame);
    overlayRestart.addEventListener('click', newGame);
    difficultySelect.addEventListener('change', newGame);
    window.addEventListener('resize', fitBoard);

    newGame();
    selectCell(0, false);
})();
