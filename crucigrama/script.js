(() => {
    'use strict';

    // =========================================
    // BANCO DE PALABRAS (para las dificultades con letras). Agrupadas por largo
    // para poder armar el pool segun la dificultad elegida.
    // =========================================
    const WORD_POOL = {
        3: ['SOL', 'MAR', 'PAN', 'OSO', 'RIO', 'LUZ', 'PEZ', 'REY', 'VOZ', 'ARO', 'ALA', 'OLA', 'UVA', 'AVE', 'RED', 'SAL', 'ROL', 'GAS'],
        4: ['CASA', 'MESA', 'GATO', 'PATO', 'LUNA', 'ROSA', 'TELA', 'RATA', 'BOTA', 'TAZA', 'CASO', 'NIDO', 'MULA', 'PISO', 'LOMA', 'ARCO', 'SOFA', 'OJOS', 'IDEA', 'OLLA', 'ASNO', 'PESO', 'VINO', 'LAGO', 'RANA', 'CARA', 'MAPA', 'LATA', 'TREN', 'FLOR'],
        5: ['PLATA', 'TABLA', 'LIBRO', 'NORTE', 'PLAYA', 'PLAZA', 'FRUTA', 'CIELO', 'DEDOS', 'PATOS', 'GATOS', 'CARTA', 'MONTE', 'CAMPO', 'TORRE', 'BARCO', 'COCHE', 'LECHE', 'NOCHE', 'VERDE', 'MUNDO', 'BANCO', 'ROSAS', 'OLLAS'],
        6: ['PUERTA', 'CAMISA', 'FIESTA', 'BOSQUE', 'CAMINO', 'ZAPATO', 'ESPEJO', 'PUEBLO', 'NUMERO', 'MUSICA', 'TEATRO', 'ANIMAL', 'PLANTA', 'VECINO', 'COCINA', 'TABACO'],
        7: ['CAMINOS', 'TABACOS', 'SALIDAS', 'VENTANA', 'CUCHARA', 'BOTELLA', 'PALABRA', 'ZAPATOS', 'MANZANA', 'ESCUELA', 'VESTIDO', 'PAISAJE', 'CORREOS']
    };

    function poolForLengths(lengths) {
        return lengths.flatMap(len => WORD_POOL[len]);
    }

    // pool de "palabras" numericas: codigos de digitos al azar, sin repetidos, con
    // largos variados (no hace falta que "signifiquen" algo, alcanza con que no se repitan)
    function generateDigitPool() {
        const lengths = [3, 4, 4, 4, 5, 5, 6, 6, 7];
        const seen = new Set();
        const pool = [];
        while (pool.length < 40) {
            const len = lengths[Math.floor(Math.random() * lengths.length)];
            let s = '';
            for (let i = 0; i < len; i++) s += String(Math.floor(Math.random() * 10));
            if (seen.has(s)) continue;
            seen.add(s);
            pool.push(s);
        }
        return pool;
    }

    const DIFFICULTY = {
        facil: { label: 'Fácil', target: 5, pool: () => poolForLengths([3, 4]) },
        media: { label: 'Media', target: 8, pool: () => poolForLengths([3, 4, 5]) },
        dificil: { label: 'Difícil', target: 13, pool: () => poolForLengths([3, 4, 5, 6, 7]) },
        numeros: { label: 'Números', target: 12, pool: generateDigitPool }
    };

    // =========================================
    // GENERADOR DE CRUCIGRAMAS
    // Arma el tablero colocando palabras una por una: la primera (la más larga) va
    // sola, y cada palabra siguiente SIEMPRE se coloca cruzando a una ya puesta (por
    // construcción, el resultado queda todo conectado en una sola red, nunca grupos
    // sueltos). Se valida cada intento de colocación para no generar palabras "basura"
    // por accidente (dos palabras tocándose sin querer).
    // =========================================
    function cellKey(r, c) { return r + ',' + c; }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function attemptGeneration(wordPool, targetCount) {
        const grid = new Map();
        const placed = [];
        const getCell = (r, c) => {
            const v = grid.get(cellKey(r, c));
            return v === undefined ? null : v;
        };

        function canPlace(word, r, c, dir) {
            const len = word.length;
            const before = dir === 'H' ? [r, c - 1] : [r - 1, c];
            const after = dir === 'H' ? [r, c + len] : [r + len, c];
            if (getCell(before[0], before[1]) !== null) return null;
            if (getCell(after[0], after[1]) !== null) return null;
            let crossings = 0;
            for (let i = 0; i < len; i++) {
                const rr = dir === 'H' ? r : r + i;
                const cc = dir === 'H' ? c + i : c;
                const existing = getCell(rr, cc);
                if (existing !== null) {
                    if (existing !== word[i]) return null;
                    crossings++;
                } else {
                    // celda nueva: si tiene un vecino perpendicular ocupado, la palabra
                    // quedaría pegada a otra sin que sea un cruce real -> invalido
                    const p1 = dir === 'H' ? [rr - 1, cc] : [rr, cc - 1];
                    const p2 = dir === 'H' ? [rr + 1, cc] : [rr, cc + 1];
                    if (getCell(p1[0], p1[1]) !== null) return null;
                    if (getCell(p2[0], p2[1]) !== null) return null;
                }
            }
            return { crossings };
        }

        function place(word, r, c, dir) {
            const len = word.length;
            for (let i = 0; i < len; i++) {
                const rr = dir === 'H' ? r : r + i;
                const cc = dir === 'H' ? c + i : c;
                grid.set(cellKey(rr, cc), word[i]);
            }
            placed.push({ word, r, c, dir });
        }

        const pool = shuffle(wordPool.slice());
        const maxLen = Math.max(...pool.map(w => w.length));
        const seedCandidates = pool.filter(w => w.length === maxLen);
        const seed = seedCandidates[Math.floor(Math.random() * seedCandidates.length)];
        place(seed, 0, 0, 'H');
        const used = new Set([seed]);

        const remainingPool = shuffle(pool.filter(w => w !== seed));
        let cursor = 0;
        let stagnant = 0;
        const maxStagnant = remainingPool.length + 5;

        while (placed.length < targetCount && stagnant < maxStagnant && remainingPool.length > 0) {
            const cand = remainingPool[cursor % remainingPool.length];
            cursor++;
            if (used.has(cand)) { stagnant++; continue; }

            const options = [];
            for (const p of placed) {
                for (let pi = 0; pi < p.word.length; pi++) {
                    const letter = p.word[pi];
                    for (let ci = 0; ci < cand.length; ci++) {
                        if (cand[ci] !== letter) continue;
                        let r, c, dir;
                        if (p.dir === 'H') { dir = 'V'; r = p.r - ci; c = p.c + pi; }
                        else { dir = 'H'; r = p.r + pi; c = p.c - ci; }
                        const res = canPlace(cand, r, c, dir);
                        if (res) options.push({ r, c, dir, crossings: res.crossings });
                    }
                }
            }

            if (options.length > 0) {
                const maxCross = Math.max(...options.map(o => o.crossings));
                const top = options.filter(o => o.crossings === maxCross);
                const choice = top[Math.floor(Math.random() * top.length)];
                place(cand, choice.r, choice.c, choice.dir);
                used.add(cand);
                stagnant = 0;
            } else {
                stagnant++;
            }
        }

        const minAcceptable = Math.max(4, Math.ceil(targetCount * 0.6));
        if (placed.length < minAcceptable) return null;

        let minR = Infinity, maxR = -Infinity, minC = Infinity, maxC = -Infinity;
        for (const key of grid.keys()) {
            const [r, c] = key.split(',').map(Number);
            if (r < minR) minR = r; if (r > maxR) maxR = r;
            if (c < minC) minC = c; if (c > maxC) maxC = c;
        }
        const outRows = maxR - minR + 1;
        const outCols = maxC - minC + 1;
        const outCells = Array.from({ length: outRows }, () =>
            Array.from({ length: outCols }, () => ({ open: false, answer: null, value: '', slotIds: [] })));
        for (const [key, letter] of grid.entries()) {
            const [r, c] = key.split(',').map(Number);
            outCells[r - minR][c - minC] = { open: true, answer: letter, value: '', slotIds: [] };
        }
        return { rows: outRows, cols: outCols, cells: outCells };
    }

    // deriva las "slots" (corridas de >=2 celdas abiertas) a partir de la grilla de celdas
    function deriveSlots(gridRows, gridCols, gridCells) {
        const isOpen = (r, c) => r >= 0 && r < gridRows && c >= 0 && c < gridCols && gridCells[r][c].open;
        const newSlots = [];
        let uid = 0;
        for (let r = 0; r < gridRows; r++) {
            let c = 0;
            while (c < gridCols) {
                if (isOpen(r, c) && !isOpen(r, c - 1)) {
                    let len = 0;
                    while (isOpen(r, c + len)) len++;
                    if (len >= 2) {
                        const slotCells = []; let answer = '';
                        for (let i = 0; i < len; i++) { slotCells.push([r, c + i]); answer += gridCells[r][c + i].answer; }
                        newSlots.push({ id: uid++, dir: 'H', r, c, len, cells: slotCells, answer, filled: false });
                    }
                    c += Math.max(len, 1);
                } else c++;
            }
        }
        for (let c = 0; c < gridCols; c++) {
            let r = 0;
            while (r < gridRows) {
                if (isOpen(r, c) && !isOpen(r - 1, c)) {
                    let len = 0;
                    while (isOpen(r + len, c)) len++;
                    if (len >= 2) {
                        const slotCells = []; let answer = '';
                        for (let i = 0; i < len; i++) { slotCells.push([r + i, c]); answer += gridCells[r + i][c].answer; }
                        newSlots.push({ id: uid++, dir: 'V', r, c, len, cells: slotCells, answer, filled: false });
                    }
                    r += Math.max(len, 1);
                } else r++;
            }
        }
        newSlots.forEach(slot => slot.cells.forEach(([r, c]) => gridCells[r][c].slotIds.push(slot.id)));
        return newSlots;
    }

    function generateCrossword(wordPool, targetCount, maxTries) {
        for (let t = 0; t < maxTries; t++) {
            const result = attemptGeneration(wordPool, targetCount);
            if (result) {
                result.slots = deriveSlots(result.rows, result.cols, result.cells);
                return result;
            }
        }
        return null;
    }

    // red de seguridad por si, contra todo pronóstico, el generador no logra armar
    // nada razonable (con el banco de palabras actual no debería pasar nunca)
    function buildFallbackPuzzle() {
        const rowsStr = ['#M#P', 'CASA', '#R#N'];
        const r = rowsStr.length, c = rowsStr[0].length;
        const cellsOut = Array.from({ length: r }, (_, ri) =>
            Array.from({ length: c }, (_, ci) => {
                const ch = rowsStr[ri][ci];
                return { open: ch !== '#', answer: ch !== '#' ? ch : null, value: '', slotIds: [] };
            }));
        return { rows: r, cols: c, cells: cellsOut, slots: deriveSlots(r, c, cellsOut) };
    }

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
        const config = DIFFICULTY[difficultySelect.value];
        const pool = config.pool();
        const generated = generateCrossword(pool, config.target, 60)
            || generateCrossword(pool, Math.max(4, Math.ceil(config.target * 0.7)), 60);
        const result = generated || buildFallbackPuzzle();

        rows = result.rows;
        cols = result.cols;
        cells = result.cells;
        slots = result.slots;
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
        announce(`Partida nueva, dificultad ${config.label}. ${words.length} palabras para colocar.`);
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
