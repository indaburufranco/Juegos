(() => {
    'use strict';

    const stockPile = document.getElementById('stockPile');
    const wastePile = document.getElementById('wastePile');
    const foundationsEl = document.getElementById('foundations');
    const tableauEl = document.getElementById('tableau');
    const movesEl = document.getElementById('moves');
    const timerEl = document.getElementById('timer');
    const restartBtn = document.getElementById('restartBtn');
    const overlay = document.getElementById('overlay');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');
    const liveStatus = document.getElementById('liveStatus');
    const boardEl = document.querySelector('.solitaire-board');

    const SUITS = ['S', 'H', 'D', 'C'];
    const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
    const SUIT_NAME = { S: 'picas', H: 'corazones', D: 'diamantes', C: 'tréboles' };
    const RANK_LABEL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
    const RANK_SPOKEN = { 1: 'As', 11: 'Jota', 12: 'Reina', 13: 'Rey' };
    const NUM_COLS = 7;

    let tableau, foundations, stock, waste, moves, seconds, timerId, started, gameOver;
    let selection = null; // { type: 'tableau'|'waste', col, index }
    let uid = 0;

    function rankLabel(rank) { return RANK_LABEL[rank] || String(rank); }
    function isRed(card) { return card.suit === 'H' || card.suit === 'D'; }
    function cardName(card) { return `${RANK_SPOKEN[card.rank] || card.rank} de ${SUIT_NAME[card.suit]}`; }
    function destName(dest) {
        return dest.type === 'foundation' ? `la fundación de ${SUIT_NAME[dest.suit]}` : `la columna ${dest.col + 1}`;
    }
    function announce(msg) { liveStatus.textContent = msg; }

    function buildDeck() {
        const deck = [];
        for (const suit of SUITS) {
            for (let rank = 1; rank <= 13; rank++) {
                deck.push({ id: uid++, suit, rank, faceUp: false });
            }
        }
        return deck;
    }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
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

    function newGame() {
        const deck = shuffle(buildDeck());
        tableau = Array.from({ length: NUM_COLS }, () => []);
        foundations = { S: [], H: [], D: [], C: [] };
        waste = [];
        moves = 0;
        started = false;
        gameOver = false;
        selection = null;
        movesEl.textContent = '0';
        overlay.classList.remove('show');
        stopTimer();
        timerEl.textContent = '0';

        let i = 0;
        for (let c = 0; c < NUM_COLS; c++) {
            for (let r = 0; r <= c; r++) {
                const card = deck[i++];
                card.faceUp = (r === c);
                tableau[c].push(card);
            }
        }
        stock = deck.slice(i).map(c => ({ ...c, faceUp: false }));

        render();
        announce('Partida nueva repartida.');
    }

    function ensureStarted() {
        if (!started) { started = true; startTimer(); }
    }

    function registerMove() {
        moves++;
        movesEl.textContent = String(moves);
    }

    // =========================================
    // RENDER
    // =========================================
    function createCardEl(card, meta) {
        // las cartas boca arriba son interactuables (se pueden seleccionar/mover), así que
        // son <button> reales para que el teclado y los lectores de pantalla las alcancen;
        // las boca abajo son puramente decorativas.
        const el = document.createElement(card.faceUp ? 'button' : 'div');
        if (card.faceUp) el.type = 'button';
        el.className = 'card' + (card.faceUp ? (isRed(card) ? ' red' : ' black') : ' back');
        el.dataset.pile = meta.pile;
        if (meta.col !== undefined) el.dataset.col = meta.col;
        if (meta.index !== undefined) el.dataset.index = meta.index;
        el.dataset.id = card.id;

        if (card.faceUp) {
            el.innerHTML = `
                <span class="rank">${rankLabel(card.rank)}</span>
                <span class="suit">${SUIT_SYMBOL[card.suit]}</span>
                <span class="suit-center">${SUIT_SYMBOL[card.suit]}</span>`;
            el.setAttribute('aria-label', cardName(card));
            el.draggable = true;
            el.addEventListener('dragstart', onDragStart);
            el.addEventListener('dragend', onDragEnd);
        } else {
            el.setAttribute('aria-hidden', 'true');
        }
        return el;
    }

    // =========================================
    // TAMAÑO RESPONSIVE DEL TABLERO
    // =========================================
    function fitBoard() {
        if (!boardEl) return;
        const style = getComputedStyle(boardEl);
        const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        const available = boardEl.clientWidth - paddingX;
        const tableauStyle = getComputedStyle(tableauEl);
        const gap = parseFloat(tableauStyle.columnGap || tableauStyle.gap) || 0;
        let cardW = Math.floor((available - gap * (NUM_COLS - 1)) / NUM_COLS);
        cardW = Math.max(34, Math.min(64, cardW));
        const cardH = Math.round(cardW * (90 / 64));
        boardEl.style.setProperty('--card-w', `${cardW}px`);
        boardEl.style.setProperty('--card-h', `${cardH}px`);
        return cardH;
    }

    // Animación FLIP: registra la posición de cada carta (por su id, estable durante
    // toda la partida) antes de redibujar, y las desliza suavemente desde ahí hasta su
    // nueva posición en vez de que aparezcan de golpe en el lugar final.
    function captureRects() {
        const rects = new Map();
        document.querySelectorAll('.card[data-id]').forEach(el => {
            rects.set(el.dataset.id, el.getBoundingClientRect());
        });
        return rects;
    }

    function playFlip(oldRects) {
        document.querySelectorAll('.card[data-id]').forEach(el => {
            const id = el.dataset.id;
            const oldRect = oldRects.get(id);
            if (!oldRect) {
                // carta que no existía antes (recién repartida o sacada del mazo): pop de entrada
                el.classList.add('card-enter');
                el.addEventListener('animationend', () => el.classList.remove('card-enter'), { once: true });
                return;
            }
            const newRect = el.getBoundingClientRect();
            const dx = oldRect.left - newRect.left;
            const dy = oldRect.top - newRect.top;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
            el.style.transition = 'none';
            el.style.transform = `translate(${dx}px, ${dy}px)`;
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    el.style.transition = 'transform 0.22s cubic-bezier(.2,.7,.3,1)';
                    el.style.transform = '';
                    el.addEventListener('transitionend', () => { el.style.transition = ''; }, { once: true });
                });
            });
        });
    }

    function render() {
        const oldRects = captureRects();
        fitBoard();
        renderStock();
        renderWaste();
        renderFoundations();
        renderTableau();
        highlightSelection();
        playFlip(oldRects);
    }

    function renderStock() {
        stockPile.innerHTML = '';
        if (stock.length > 0) {
            const back = document.createElement('div');
            back.className = 'card back';
            back.setAttribute('aria-hidden', 'true');
            stockPile.appendChild(back);
            stockPile.setAttribute('aria-label', `Mazo, ${stock.length} cartas, tocar para robar`);
        } else {
            const icon = document.createElement('span');
            icon.className = 'refresh-icon';
            icon.textContent = '♻';
            icon.setAttribute('aria-hidden', 'true');
            stockPile.appendChild(icon);
            stockPile.setAttribute('aria-label', waste.length > 0 ? 'Mazo vacío, tocar para reciclar el descarte' : 'Mazo vacío');
        }
    }

    function renderWaste() {
        wastePile.innerHTML = '';
        if (waste.length > 0) {
            const top = waste[waste.length - 1];
            const el = createCardEl(top, { pile: 'waste', index: waste.length - 1 });
            wastePile.appendChild(el);
        }
    }

    function renderFoundations() {
        foundationsEl.querySelectorAll('.foundation').forEach(pileEl => {
            const suit = pileEl.dataset.suit;
            pileEl.innerHTML = '';
            const arr = foundations[suit];
            if (arr.length > 0) {
                const top = arr[arr.length - 1];
                pileEl.appendChild(createCardEl(top, { pile: 'foundation', col: suit, index: arr.length - 1 }));
                // la carta de arriba ya es enfocable por sí sola; la pila no necesita su propio foco
                pileEl.removeAttribute('tabindex');
                pileEl.removeAttribute('role');
            } else {
                const hint = document.createElement('span');
                hint.className = 'suit-hint';
                hint.textContent = SUIT_SYMBOL[suit];
                hint.setAttribute('aria-hidden', 'true');
                pileEl.appendChild(hint);
                // pila vacía: no hay carta-botón adentro, así que la pila misma debe ser el destino enfocable
                pileEl.tabIndex = 0;
                pileEl.setAttribute('role', 'button');
                pileEl.setAttribute('aria-label', `Fundación de ${SUIT_NAME[suit]}, vacía`);
            }
        });
    }

    function renderTableau() {
        const cardH = parseFloat(getComputedStyle(boardEl).getPropertyValue('--card-h')) || 90;
        const stepDown = cardH * 0.2;
        const stepUp = cardH * 0.29;

        tableauEl.innerHTML = '';
        tableau.forEach((col, c) => {
            const colEl = document.createElement('div');
            colEl.className = 'tableau-col';
            colEl.dataset.col = c;
            colEl.addEventListener('dragover', onDragOver);
            colEl.addEventListener('dragleave', onDragLeave);
            colEl.addEventListener('drop', onDrop);

            if (col.length === 0) {
                // columna vacía: solo un Rey puede ir acá. No hay carta-botón adentro,
                // así que la columna misma debe ser el destino enfocable por teclado.
                colEl.tabIndex = 0;
                colEl.setAttribute('role', 'button');
                colEl.setAttribute('aria-label', `Columna ${c + 1}, vacía, solo admite un Rey`);
            }

            let top = 0;
            col.forEach((card, index) => {
                const el = createCardEl(card, { pile: 'tableau', col: c, index });
                el.style.top = `${top}px`;
                el.style.zIndex = String(index);
                colEl.appendChild(el);
                top += card.faceUp ? stepUp : stepDown;
            });
            colEl.style.minHeight = `${Math.max(top, cardH)}px`;
            tableauEl.appendChild(colEl);
        });
    }

    function highlightSelection() {
        document.querySelectorAll('.card.selected').forEach(el => el.classList.remove('selected'));
        if (!selection) return;
        if (selection.type === 'waste') {
            const el = wastePile.querySelector('.card');
            if (el) el.classList.add('selected');
        } else {
            const colEl = tableauEl.children[selection.col];
            if (!colEl) return;
            for (let i = selection.index; i < colEl.children.length; i++) {
                colEl.children[i].classList.add('selected');
            }
        }
    }

    // =========================================
    // REGLAS
    // =========================================
    function canPlaceOnTableau(card, destCol) {
        if (destCol.length === 0) return card.rank === 13;
        const top = destCol[destCol.length - 1];
        return top.faceUp && top.rank === card.rank + 1 && isRed(top) !== isRed(card);
    }

    function canPlaceOnFoundation(card, foundationArr) {
        if (foundationArr.length === 0) return card.rank === 1;
        const top = foundationArr[foundationArr.length - 1];
        return top.suit === card.suit && top.rank === card.rank - 1;
    }

    function getGroup(sel) {
        if (sel.type === 'waste') return waste.length ? [waste[waste.length - 1]] : [];
        return tableau[sel.col].slice(sel.index);
    }

    function removeSource(sel, count) {
        if (sel.type === 'waste') waste.pop();
        else tableau[sel.col].splice(sel.index, count);
    }

    function afterRemoveFlip(sel) {
        if (sel.type !== 'tableau') return;
        const col = tableau[sel.col];
        if (col.length > 0) col[col.length - 1].faceUp = true;
    }

    function attemptMove(sel, dest) {
        const group = getGroup(sel);
        if (group.length === 0) return false;
        const head = group[0];

        if (dest.type === 'foundation') {
            if (group.length !== 1) return false;
            if (head.suit !== dest.suit) return false;
            if (!canPlaceOnFoundation(head, foundations[dest.suit])) return false;
            removeSource(sel, group.length);
            foundations[dest.suit].push(head);
            afterRemoveFlip(sel);
            registerMove();
            announce(`Moviste ${cardName(head)} a ${destName(dest)}.`);
            render();
            checkWin();
            return true;
        }

        if (dest.type === 'tableau') {
            if (sel.type === 'tableau' && sel.col === dest.col) return false;
            if (!canPlaceOnTableau(head, tableau[dest.col])) return false;
            removeSource(sel, group.length);
            tableau[dest.col].push(...group);
            afterRemoveFlip(sel);
            registerMove();
            const groupDesc = group.length > 1 ? `${cardName(head)} y ${group.length - 1} carta${group.length > 2 ? 's' : ''} más` : cardName(head);
            announce(`Moviste ${groupDesc} a ${destName(dest)}.`);
            render();
            checkWin();
            return true;
        }

        return false;
    }

    function checkWin() {
        const total = SUITS.reduce((sum, s) => sum + foundations[s].length, 0);
        if (total === 52) {
            gameOver = true;
            stopTimer();
            if (window.GameAuth) window.GameAuth.saveScore('solitario', 'seconds', seconds, 'lower');
            overlayText.textContent = `Completaste el solitario en ${moves} movimientos y ${seconds}s.`;
            overlay.classList.add('show');
            announce(`¡Ganaste! Completaste el solitario en ${moves} movimientos y ${seconds} segundos.`);
        }
    }

    // =========================================
    // SELECCIÓN / CLICKS
    // =========================================
    function readSourceFromEl(el) {
        const pile = el.dataset.pile;
        if (pile === 'waste') return { type: 'waste' };
        if (pile === 'tableau') return { type: 'tableau', col: Number(el.dataset.col), index: Number(el.dataset.index) };
        return null;
    }

    function isValidSource(sel) {
        if (!sel) return false;
        if (sel.type === 'waste') return waste.length > 0;
        const card = tableau[sel.col][sel.index];
        return !!card && card.faceUp;
    }

    function sameSelection(a, b) {
        if (!a || !b) return false;
        if (a.type !== b.type) return false;
        if (a.type === 'waste') return true;
        return a.col === b.col && a.index === b.index;
    }

    function clearSelection() {
        selection = null;
        highlightSelection();
    }

    function getDestFromEvent(e) {
        const foundationEl = e.target.closest('.foundation');
        if (foundationEl) return { type: 'foundation', suit: foundationEl.dataset.suit };
        const colEl = e.target.closest('.tableau-col');
        if (colEl) return { type: 'tableau', col: Number(colEl.dataset.col) };
        return null;
    }

    function selectSource(src) {
        selection = src;
        highlightSelection();
        announce(`Carta seleccionada: ${cardName(getGroup(src)[0])}. Elegí un destino, o tocá la misma carta para cancelar.`);
    }

    function handleBoardClick(e) {
        if (e.target.closest('.stock')) return handleStockClick();

        const cardEl = e.target.closest('.card');
        const dest = getDestFromEvent(e);

        if (selection) {
            if (dest) {
                const moved = attemptMove(selection, dest);
                clearSelection();
                if (moved) { ensureStarted(); return; }
            }
            if (cardEl) {
                const src = readSourceFromEl(cardEl);
                if (sameSelection(src, selection)) { clearSelection(); announce('Selección cancelada.'); return; }
                if (isValidSource(src)) { selectSource(src); return; }
            }
            clearSelection();
            announce('Ese destino no es válido. Selección cancelada.');
            return;
        }

        if (cardEl) {
            const src = readSourceFromEl(cardEl);
            if (isValidSource(src)) selectSource(src);
        }
    }

    function handleStockClick() {
        if (stock.length > 0) {
            const card = stock.pop();
            card.faceUp = true;
            waste.push(card);
            ensureStarted();
            registerMove();
            announce(`Robaste ${cardName(card)}.`);
            render();
        } else if (waste.length > 0) {
            stock = waste.reverse().map(c => { c.faceUp = false; return c; });
            waste = [];
            announce('Mazo reciclado.');
            render();
        }
        clearSelection();
    }

    function handleDoubleClick(e) {
        const cardEl = e.target.closest('.card');
        if (!cardEl) return;
        const sel = readSourceFromEl(cardEl);
        if (!isValidSource(sel)) return;

        // solo tiene sentido si es la carta superior de su pila
        if (sel.type === 'tableau' && sel.index !== tableau[sel.col].length - 1) return;

        const group = getGroup(sel);
        if (group.length !== 1) return;
        const card = group[0];
        if (canPlaceOnFoundation(card, foundations[card.suit])) {
            const moved = attemptMove(sel, { type: 'foundation', suit: card.suit });
            if (moved) { ensureStarted(); clearSelection(); }
        }
    }

    // =========================================
    // DRAG & DROP (escritorio)
    // =========================================
    function onDragStart(e) {
        const sel = readSourceFromEl(e.currentTarget);
        if (!isValidSource(sel)) { e.preventDefault(); return; }
        selection = sel;
        highlightSelection();
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'card');
        requestAnimationFrame(() => e.currentTarget.classList.add('dragging'));
    }
    function onDragEnd(e) {
        e.currentTarget.classList.remove('dragging');
    }
    function onDragOver(e) {
        if (!selection) return;
        e.preventDefault();
        e.currentTarget.classList.add('drop-hover');
    }
    function onDragLeave(e) {
        e.currentTarget.classList.remove('drop-hover');
    }
    function onDrop(e) {
        e.preventDefault();
        e.currentTarget.classList.remove('drop-hover');
        if (!selection) return;
        const dest = getDestFromEvent(e);
        if (dest) {
            const moved = attemptMove(selection, dest);
            if (moved) ensureStarted();
        }
        clearSelection();
    }

    // drop también sobre fundaciones
    foundationsEl.querySelectorAll('.foundation').forEach(el => {
        el.addEventListener('dragover', onDragOver);
        el.addEventListener('dragleave', onDragLeave);
        el.addEventListener('drop', onDrop);
    });

    // las columnas/fundaciones vacías son <div role="button"> (no hay carta adentro para
    // enfocar); esto les da la activación por teclado que un <button> real trae gratis.
    boardEl.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target.closest('[role="button"]');
        if (!el) return;
        e.preventDefault();
        el.click();
    });

    document.querySelector('.solitaire-board').addEventListener('click', handleBoardClick);
    document.querySelector('.solitaire-board').addEventListener('dblclick', handleDoubleClick);
    restartBtn.addEventListener('click', newGame);
    overlayRestart.addEventListener('click', newGame);
    window.addEventListener('resize', () => {
        fitBoard();
        renderTableau();
        highlightSelection();
    });

    newGame();
})();
