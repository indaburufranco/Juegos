(() => {
    'use strict';

    // =========================================
    // DATOS DE LOS PUZZLES (verificados con un script aparte: cada fila/columna
    // abierta de 2+ casilleros se revisó para que forme exactamente las palabras
    // buscadas, sin uniones accidentales).
    // '#' = casillero bloqueado, cualquier otro caracter = letra/dígito de la solución.
    // =========================================
    const PUZZLES = {
        facil: {
            label: 'Fácil',
            solution: ['#M#P', 'CASA', '#R#N']
        },
        media: {
            // cadena conectada CASA-MAPA-CARA-ASA-PLATA-ANIS-ROSAS-ARO (8 palabras)
            label: 'Media',
            solution: [
                '########', '#M######', 'CASA####', '#P######', 'CARA####',
                '###S####', '#PLATA##', '#####N##', '#####I##', '###ROSAS',
                '######R#', '######O#'
            ]
        },
        dificil: {
            // dos columnas vertebrales (CAMINOS y TABACOS) unidas abajo por SALIDAS,
            // cada una cruzada por 3 palabras, más una rama extra (OLLAS). Red conectada
            // de 10 palabras (antes eran 3 copias del mismo grupito de "fácil" en fila).
            label: 'Difícil',
            solution: [
                'CASA##TAZA', 'A#####A###', 'MESA##BOTA', 'I#####A###', 'NIDO##CASO',
                'O#####O##L', 'SALIDAS##L', '#########A', '#########S'
            ]
        },
        numeros: {
            // misma estructura conectada que "Difícil", con dígitos en vez de letras
            label: 'Números',
            solution: [
                '2915##7148', '4#####3###', '8034##6203', '1#####2###', '0672##0951',
                '0#####0##8', '9074218##4', '#########3', '#########2'
            ],
            numeric: true
        }
    };

    const gridEl = document.getElementById('grid');
    const bankEl = document.getElementById('wordBank');
    const placedCountEl = document.getElementById('placedCount');
    const totalCountEl = document.getElementById('totalCount');
    const timerEl = document.getElementById('timer');
    const difficultySelect = document.getElementById('difficultySelect');
    const restartBtn = document.getElementById('restartBtn');
    const overlay = document.getElementById('overlay');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');
    const liveStatus = document.getElementById('liveStatus');
    const boardFrame = document.querySelector('.crossword-board');

    function announce(msg) { liveStatus.textContent = msg; }

    let rows, cols, cells, slots, words, selectedWordId, placedCount, seconds, timerId, started, gameOver;

    // =========================================
    // DERIVA LAS "SLOTS" (corridas de >=2 celdas abiertas) A PARTIR DE LA SOLUCIÓN
    // =========================================
    function buildFromSolution(solution) {
        rows = solution.length;
        cols = solution[0].length;
        cells = [];
        for (let r = 0; r < rows; r++) {
            const row = [];
            for (let c = 0; c < cols; c++) {
                const ch = solution[r][c];
                row.push({ open: ch !== '#', answer: ch !== '#' ? ch : null, value: '', slotIds: [] });
            }
            cells.push(row);
        }

        const isOpen = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols && cells[r][c].open;
        const newSlots = [];
        let uid = 0;

        // horizontales
        for (let r = 0; r < rows; r++) {
            let c = 0;
            while (c < cols) {
                if (isOpen(r, c) && !isOpen(r, c - 1)) {
                    let len = 0;
                    while (isOpen(r, c + len)) len++;
                    if (len >= 2) {
                        const slotCells = [];
                        let answer = '';
                        for (let i = 0; i < len; i++) { slotCells.push([r, c + i]); answer += cells[r][c + i].answer; }
                        newSlots.push({ id: uid++, dir: 'H', r, c, len, cells: slotCells, answer, filled: false });
                    }
                    c += Math.max(len, 1);
                } else {
                    c++;
                }
            }
        }
        // verticales
        for (let c = 0; c < cols; c++) {
            let r = 0;
            while (r < rows) {
                if (isOpen(r, c) && !isOpen(r - 1, c)) {
                    let len = 0;
                    while (isOpen(r + len, c)) len++;
                    if (len >= 2) {
                        const slotCells = [];
                        let answer = '';
                        for (let i = 0; i < len; i++) { slotCells.push([r + i, c]); answer += cells[r + i][c].answer; }
                        newSlots.push({ id: uid++, dir: 'V', r, c, len, cells: slotCells, answer, filled: false });
                    }
                    r += Math.max(len, 1);
                } else {
                    r++;
                }
            }
        }

        newSlots.forEach(slot => {
            slot.cells.forEach(([r, c]) => cells[r][c].slotIds.push(slot.id));
        });

        slots = newSlots;
    }

    function startTimer() {
        stopTimer();
        seconds = 0;
        timerEl.textContent = '0';
        timerId = setInterval(() => { seconds++; timerEl.textContent = String(seconds); }, 1000);
    }
    function stopTimer() { clearInterval(timerId); }

    // =========================================
    // TAMAÑO RESPONSIVE
    // =========================================
    function fitBoard() {
        if (!boardFrame) return;
        const style = getComputedStyle(boardFrame);
        const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        const available = boardFrame.clientWidth - paddingX;
        const gap = 2;
        const maxCell = 44;
        const minCell = 22;
        let cell = Math.floor((available - gap * (cols - 1)) / cols);
        cell = Math.max(minCell, Math.min(maxCell, cell));
        gridEl.style.setProperty('--cell-size', `${cell}px`);
    }

    // =========================================
    // JUEGO NUEVO
    // =========================================
    function newGame() {
        const puzzle = PUZZLES[difficultySelect.value];
        buildFromSolution(puzzle.solution);
        words = slots.map(s => ({ id: s.id, text: s.answer, len: s.len, used: false }));
        selectedWordId = null;
        placedCount = 0;
        started = false;
        gameOver = false;
        placedCountEl.textContent = '0';
        totalCountEl.textContent = String(words.length);
        overlay.classList.remove('show');
        stopTimer();
        timerEl.textContent = '0';

        renderGrid();
        fitBoard();
        renderBank();
        announce(`Partida nueva, dificultad ${puzzle.label}. ${words.length} palabras para colocar.`);
    }

    // =========================================
    // RENDER
    // =========================================
    function renderGrid() {
        gridEl.innerHTML = '';
        gridEl.style.gridTemplateColumns = `repeat(${cols}, var(--cell-size))`;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = cells[r][c];
                const wrap = document.createElement('div');
                if (!cell.open) {
                    wrap.className = 'cw-cell block';
                } else {
                    wrap.className = 'cw-cell open';
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.dataset.r = r;
                    btn.dataset.c = c;
                    btn.textContent = cell.value;
                    btn.setAttribute('aria-label', cellLabel(r, c));
                    btn.addEventListener('click', () => handleCellClick(r, c));
                    wrap.appendChild(btn);
                }
                gridEl.appendChild(wrap);
            }
        }
    }

    function cellLabel(r, c) {
        const cell = cells[r][c];
        const pos = `fila ${r + 1}, columna ${c + 1}`;
        return cell.value ? `Casillero ${pos}, contiene ${cell.value}` : `Casillero ${pos}, vacío`;
    }

    function cellWrapEl(r, c) { return gridEl.children[r * cols + c]; }
    function cellBtnEl(r, c) { return cellWrapEl(r, c).querySelector('button'); }

    function refreshCellView(r, c) {
        const cell = cells[r][c];
        if (!cell.open) return;
        const wrap = cellWrapEl(r, c);
        const btn = cellBtnEl(r, c);
        btn.textContent = cell.value;
        btn.setAttribute('aria-label', cellLabel(r, c));
        wrap.classList.toggle('filled', !!cell.value);
    }

    function renderBank() {
        bankEl.innerHTML = '';
        // ordenadas de menor a mayor largo (y alfabéticamente entre las del mismo largo)
        // para que sea fácil ubicarlas; el orden no delata en qué casillero va cada una.
        const order = words
            .slice()
            .sort((a, b) => a.len - b.len || a.text.localeCompare(b.text))
            .map(w => w.id);
        order.forEach(id => {
            const word = words.find(w => w.id === id);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cw-word';
            btn.dataset.id = id;
            btn.textContent = `${word.text} (${word.len})`;
            btn.addEventListener('click', () => handleBankClick(id));
            bankEl.appendChild(btn);
        });
    }

    function bankBtnEl(id) { return bankEl.querySelector(`.cw-word[data-id="${id}"]`); }

    function refreshBankItem(id) {
        const word = words.find(w => w.id === id);
        const btn = bankBtnEl(id);
        if (!btn) return;
        btn.classList.toggle('used', word.used);
        btn.classList.toggle('selected', selectedWordId === id);
    }

    // =========================================
    // SELECCIÓN / COLOCACIÓN
    // =========================================
    function clearEligibleHighlight() {
        gridEl.querySelectorAll('.cw-cell.eligible').forEach(el => el.classList.remove('eligible'));
    }

    function highlightEligible(len) {
        slots.filter(s => !s.filled && s.len === len).forEach(s => {
            s.cells.forEach(([r, c]) => cellWrapEl(r, c).classList.add('eligible'));
        });
    }

    function handleBankClick(id) {
        const word = words.find(w => w.id === id);
        if (word.used) {
            removePlacement(id);
            return;
        }
        if (selectedWordId === id) {
            selectedWordId = null;
            clearEligibleHighlight();
            refreshBankItem(id);
            announce('Selección cancelada.');
            return;
        }
        if (selectedWordId !== null) refreshBankItem(selectedWordId);
        selectedWordId = id;
        clearEligibleHighlight();
        highlightEligible(word.len);
        refreshBankItem(id);
        announce(`Palabra seleccionada: ${word.text}, ${word.len} casilleros. Tocá un casillero resaltado para colocarla.`);
    }

    function handleCellClick(r, c) {
        const cell = cells[r][c];
        const candidateSlots = cell.slotIds.map(id => slots.find(s => s.id === id));

        if (selectedWordId !== null) {
            const word = words.find(w => w.id === selectedWordId);
            const target = candidateSlots.find(s => !s.filled && s.len === word.len);
            if (!target) {
                announce('Ese casillero no tiene el largo correcto para esa palabra.');
                return;
            }
            attemptPlace(word, target);
            return;
        }

        // sin palabra seleccionada: si el casillero pertenece a una palabra ya colocada, la saca
        const filledSlot = candidateSlots.find(s => s.filled);
        if (filledSlot) {
            const word = words.find(w => w.text === filledSlot.answer && w.used && w.placedSlotId === filledSlot.id);
            if (word) removePlacement(word.id);
            return;
        }

        announce(`Casillero vacío. Elegí primero una palabra de la lista.`);
    }

    function attemptPlace(word, slot) {
        // valida contra letras cruzadas ya colocadas por otras palabras
        for (let i = 0; i < slot.len; i++) {
            const [r, c] = slot.cells[i];
            const existing = cells[r][c].value;
            if (existing && existing !== word.text[i]) {
                const wrap = cellWrapEl(r, c);
                wrap.classList.add('shake');
                setTimeout(() => wrap.classList.remove('shake'), 300);
                announce('No coincide con la letra ya colocada en el cruce.');
                return;
            }
        }

        slot.cells.forEach(([r, c], i) => {
            cells[r][c].value = word.text[i];
            refreshCellView(r, c);
        });
        slot.filled = true;
        word.used = true;
        word.placedSlotId = slot.id;
        placedCount++;
        placedCountEl.textContent = String(placedCount);
        ensureStarted();

        clearEligibleHighlight();
        selectedWordId = null;
        refreshBankItem(word.id);
        announce(`Colocaste ${word.text}. ${placedCount} de ${words.length}.`);

        checkWin();
    }

    function removePlacement(wordId) {
        const word = words.find(w => w.id === wordId);
        if (!word || !word.used) return;
        const slot = slots.find(s => s.id === word.placedSlotId);
        slot.filled = false;
        slot.cells.forEach(([r, c]) => {
            // solo borra la letra si ningun OTRO slot que cruza esa celda sigue colocado
            const stillCovered = cells[r][c].slotIds.some(id => id !== slot.id && slots.find(s => s.id === id).filled);
            if (!stillCovered) {
                cells[r][c].value = '';
                refreshCellView(r, c);
            }
        });
        word.used = false;
        word.placedSlotId = null;
        placedCount--;
        placedCountEl.textContent = String(placedCount);
        refreshBankItem(wordId);
        announce(`Sacaste ${word.text} del tablero.`);
    }

    function ensureStarted() {
        if (!started) { started = true; startTimer(); }
    }

    function checkWin() {
        if (placedCount !== words.length) return;
        // verifica que cada celda abierta coincida con la solucion real
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = cells[r][c];
                if (cell.open && cell.value !== cell.answer) return; // aun no coincide, seguir jugando
            }
        }
        gameOver = true;
        stopTimer();
        if (window.GameAuth) window.GameAuth.saveScore('crucigrama', 'seconds', seconds, 'lower');
        overlayText.textContent = `Completaste el crucigrama en ${seconds}s.`;
        overlay.classList.add('show');
        announce(`¡Completaste el crucigrama en ${seconds} segundos!`);
    }

    restartBtn.addEventListener('click', newGame);
    overlayRestart.addEventListener('click', newGame);
    difficultySelect.addEventListener('change', newGame);
    window.addEventListener('resize', fitBoard);

    newGame();
})();
