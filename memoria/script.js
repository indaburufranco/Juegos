(() => {
    'use strict';

    const grid = document.getElementById('grid');
    const movesEl = document.getElementById('moves');
    const timerEl = document.getElementById('timer');
    const pairsEl = document.getElementById('pairs');
    const difficultySelect = document.getElementById('difficultySelect');
    const restartBtn = document.getElementById('restartBtn');
    const overlay = document.getElementById('overlay');
    const overlayText = document.getElementById('overlayText');
    const overlayRestart = document.getElementById('overlayRestart');

    const SYMBOLS = ['🍎','🍋','🍇','🍓','🍒','🍉','🍑','🥝','🍍','🥥','🍌','🍐'];

    let cards, flipped, matches, moves, totalPairs, locked, timerId, seconds, started;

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
        const total = Number(difficultySelect.value);
        totalPairs = total / 2;
        const chosen = shuffle(SYMBOLS.slice()).slice(0, totalPairs);
        const deck = shuffle([...chosen, ...chosen]).map((symbol, i) => ({ id: i, symbol }));

        cards = deck;
        flipped = [];
        matches = 0;
        moves = 0;
        locked = false;
        started = false;
        movesEl.textContent = '0';
        pairsEl.textContent = `0/${totalPairs}`;
        overlay.classList.remove('show');
        stopTimer();
        timerEl.textContent = '0';

        renderGrid(total);
    }

    function renderGrid(total) {
        grid.innerHTML = '';
        const cols = total <= 12 ? 4 : total <= 16 ? 4 : 6;
        grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

        cards.forEach((card) => {
            const el = document.createElement('div');
            el.className = 'memory-card';
            el.dataset.id = card.id;
            el.innerHTML = `
                <div class="memory-card-inner">
                    <div class="memory-card-face memory-card-back">?</div>
                    <div class="memory-card-face memory-card-front">${card.symbol}</div>
                </div>`;
            el.addEventListener('click', () => handleFlip(card.id, el));
            grid.appendChild(el);
        });
    }

    function handleFlip(id, el) {
        if (locked) return;
        if (el.classList.contains('flipped') || el.classList.contains('matched')) return;
        if (flipped.length === 2) return;

        if (!started) { started = true; startTimer(); }

        el.classList.add('flipped');
        flipped.push({ id, el, symbol: cards.find(c => c.id === id).symbol });

        if (flipped.length === 2) {
            moves++;
            movesEl.textContent = String(moves);
            const [a, b] = flipped;
            if (a.symbol === b.symbol) {
                a.el.classList.add('matched');
                b.el.classList.add('matched');
                matches++;
                pairsEl.textContent = `${matches}/${totalPairs}`;
                flipped = [];
                if (matches === totalPairs) finishGame();
            } else {
                locked = true;
                setTimeout(() => {
                    a.el.classList.remove('flipped');
                    b.el.classList.remove('flipped');
                    flipped = [];
                    locked = false;
                }, 800);
            }
        }
    }

    function finishGame() {
        stopTimer();
        overlayText.textContent = `Terminaste en ${moves} movimientos y ${seconds}s.`;
        overlay.classList.add('show');
    }

    restartBtn.addEventListener('click', newGame);
    overlayRestart.addEventListener('click', newGame);
    difficultySelect.addEventListener('change', newGame);

    newGame();
})();
