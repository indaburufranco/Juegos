/* =========================================
   GameAuth - cuentas simples y puntajes online
   =========================================
   Módulo único, sin dependencias propias, pensado para pegarse en
   cualquier página del sitio con solo 3 <script> (ver README). Si
   Supabase todavía no está configurado (ver game-scores-config.js)
   o falla la conexión, el widget no aparece y GameAuth.saveScore()
   no hace nada: cada juego sigue funcionando 100% con su récord
   local de siempre, sin romper nada. */
(function () {
    'use strict';

    var client = null;
    var currentUser = null;   // objeto de auth.users (id, email)
    var currentNickname = null;

    var configured =
        window.GAME_SUPABASE_URL && window.GAME_SUPABASE_ANON_KEY &&
        window.GAME_SUPABASE_URL.indexOf('PENDIENTE_') !== 0 &&
        window.GAME_SUPABASE_ANON_KEY.indexOf('PENDIENTE_') !== 0;

    if (configured && window.supabase && typeof window.supabase.createClient === 'function') {
        client = window.supabase.createClient(window.GAME_SUPABASE_URL, window.GAME_SUPABASE_ANON_KEY);
    } else if (configured) {
        console.warn('[GameAuth] Supabase configurado pero el SDK no cargó (revisá el <script> del CDN).');
    }

    // =========================================
    // API pública: guardar puntaje (mejor récord por usuario+juego+métrica)
    // direction: 'higher' (más alto = mejor, ej. puntaje) o 'lower' (más bajo = mejor, ej. segundos/movimientos)
    // =========================================
    async function saveScore(game, metric, value, direction) {
        if (!client || !currentUser) return; // sin cuenta activa: no hay nada que guardar en la nube
        try {
            var better = direction === 'lower' ? 'value.gt.' + value : 'value.lt.' + value;
            var upd = await client
                .from('juegos_scores')
                .update({ value: value, updated_at: new Date().toISOString() })
                .eq('user_id', currentUser.id).eq('game', game).eq('metric', metric)
                .or(better)
                .select();
            if (upd.error) { console.warn('[GameAuth] no se pudo actualizar el puntaje:', upd.error.message); return; }
            if (upd.data && upd.data.length) return; // ya estaba, se actualizó porque era mejor

            // No había fila previa (o la existente ya era mejor, entonces esto fallará
            // por la restricción unique y lo ignoramos silenciosamente).
            var ins = await client.from('juegos_scores').insert({
                user_id: currentUser.id, game: game, metric: metric, value: value
            });
            if (ins.error && ins.error.code !== '23505') {
                console.warn('[GameAuth] no se pudo guardar el puntaje:', ins.error.message);
            }
        } catch (e) {
            console.warn('[GameAuth] error guardando puntaje:', e);
        }
    }

    window.GameAuth = { saveScore: saveScore };

    if (!client) return; // sin Supabase configurado: no montamos widget ni modal

    // =========================================
    // WIDGET EN LA NAVBAR
    // =========================================
    function buildWidget() {
        var wrap = document.createElement('div');
        wrap.className = 'auth-widget';
        wrap.innerHTML =
            '<button type="button" class="btn ghost auth-btn" id="authOpenBtn">Iniciar sesión</button>' +
            '<div class="auth-user" id="authUser" hidden>' +
                '<span class="auth-user-name" id="authUserName"></span>' +
                '<button type="button" class="auth-logout" id="authLogoutBtn">Salir</button>' +
            '</div>';
        document.querySelectorAll('.navbar').forEach(function (nav) {
            nav.appendChild(wrap.cloneNode(true));
        });
    }

    function buildModal() {
        var modal = document.createElement('div');
        modal.className = 'overlay auth-overlay';
        modal.id = 'authOverlay';
        modal.innerHTML =
            '<div class="overlay-card auth-card">' +
                '<button type="button" class="auth-close" id="authCloseBtn" aria-label="Cerrar">✕</button>' +
                '<h2 id="authTitle">Iniciar sesión</h2>' +
                '<p class="auth-sub">Guardá tus puntajes y aparecé en el ranking de cada juego.</p>' +
                '<form id="authForm" class="auth-form">' +
                    '<label class="auth-field" id="authNicknameField" hidden>' +
                        '<span>Nombre para el ranking</span>' +
                        '<input type="text" id="authNickname" maxlength="24" autocomplete="nickname">' +
                    '</label>' +
                    '<label class="auth-field">' +
                        '<span>Email</span>' +
                        '<input type="email" id="authEmail" required autocomplete="email">' +
                    '</label>' +
                    '<label class="auth-field">' +
                        '<span>Contraseña</span>' +
                        '<input type="password" id="authPassword" required minlength="6" autocomplete="current-password">' +
                    '</label>' +
                    '<p class="auth-error" id="authError" role="alert"></p>' +
                    '<button type="submit" class="btn" id="authSubmitBtn">Iniciar sesión</button>' +
                '</form>' +
                '<p class="auth-toggle">' +
                    '<span id="authToggleText">¿No tenés cuenta?</span> ' +
                    '<button type="button" class="auth-link" id="authToggleBtn">Creá una</button>' +
                '</p>' +
            '</div>';
        document.body.appendChild(modal);
        return modal;
    }

    document.addEventListener('DOMContentLoaded', function () {
        if (!document.querySelector('.navbar')) return;
        buildWidget();
        var modal = buildModal();

        var mode = 'signin'; // o 'signup'
        var openBtn = document.getElementById('authOpenBtn');
        var closeBtn = document.getElementById('authCloseBtn');
        var toggleBtn = document.getElementById('authToggleBtn');
        var form = document.getElementById('authForm');
        var errorEl = document.getElementById('authError');
        var nicknameField = document.getElementById('authNicknameField');
        var titleEl = document.getElementById('authTitle');
        var submitBtn = document.getElementById('authSubmitBtn');
        var toggleText = document.getElementById('authToggleText');

        function openModal() { errorEl.textContent = ''; modal.classList.add('show'); document.getElementById('authEmail').focus(); }
        function closeModal() { modal.classList.remove('show'); form.reset(); }

        function setMode(next) {
            mode = next;
            var isSignup = mode === 'signup';
            nicknameField.hidden = !isSignup;
            document.getElementById('authNickname').required = isSignup;
            titleEl.textContent = isSignup ? 'Crear cuenta' : 'Iniciar sesión';
            submitBtn.textContent = isSignup ? 'Crear cuenta' : 'Iniciar sesión';
            toggleText.textContent = isSignup ? '¿Ya tenés cuenta?' : '¿No tenés cuenta?';
            toggleBtn.textContent = isSignup ? 'Iniciá sesión' : 'Creá una';
            errorEl.textContent = '';
        }

        openBtn.addEventListener('click', openModal);
        closeBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
        toggleBtn.addEventListener('click', function () { setMode(mode === 'signin' ? 'signup' : 'signin'); });
        document.getElementById('authLogoutBtn').addEventListener('click', function () { client.auth.signOut(); });

        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            errorEl.textContent = '';
            submitBtn.disabled = true;
            var email = document.getElementById('authEmail').value.trim();
            var password = document.getElementById('authPassword').value;
            var nickname = document.getElementById('authNickname').value.trim();
            try {
                if (mode === 'signup') {
                    var up = await client.auth.signUp({ email: email, password: password, options: { data: { nickname: nickname } } });
                    if (up.error) throw up.error;
                    if (up.data.user && !up.data.session) {
                        errorEl.style.color = 'var(--mint)';
                        errorEl.textContent = 'Cuenta creada. Revisá tu email para confirmarla y después iniciá sesión.';
                        submitBtn.disabled = false;
                        return;
                    }
                    if (up.data.user) await ensureProfile(up.data.user, nickname);
                } else {
                    var si = await client.auth.signInWithPassword({ email: email, password: password });
                    if (si.error) throw si.error;
                }
                closeModal();
            } catch (err) {
                errorEl.style.color = 'var(--danger)';
                errorEl.textContent = translateAuthError(err && err.message);
            } finally {
                submitBtn.disabled = false;
            }
        });

        setMode('signin');
        refreshFromSession();
        client.auth.onAuthStateChange(function (_event, session) { applySession(session); });
    });

    async function ensureProfile(user, nickname) {
        try {
            await client.from('juegos_profiles').upsert({
                id: user.id,
                nickname: nickname || (user.email ? user.email.split('@')[0] : 'Jugador')
            });
        } catch (e) { console.warn('[GameAuth] no se pudo guardar el perfil:', e); }
    }

    async function refreshFromSession() {
        var res = await client.auth.getSession();
        applySession(res.data && res.data.session);
    }

    async function applySession(session) {
        currentUser = session ? session.user : null;
        var userBox = document.querySelectorAll('.auth-user');
        var openBtns = document.querySelectorAll('.auth-btn');
        var nameEls = document.querySelectorAll('.auth-user-name');

        if (!currentUser) {
            currentNickname = null;
            userBox.forEach(function (el) { el.hidden = true; });
            openBtns.forEach(function (el) { el.hidden = false; });
            return;
        }

        currentNickname = currentUser.user_metadata && currentUser.user_metadata.nickname;
        if (!currentNickname) {
            var prof = await client.from('juegos_profiles').select('nickname').eq('id', currentUser.id).maybeSingle();
            currentNickname = (prof.data && prof.data.nickname) || (currentUser.email ? currentUser.email.split('@')[0] : 'Jugador');
        }
        nameEls.forEach(function (el) { el.textContent = '👤 ' + currentNickname; });
        userBox.forEach(function (el) { el.hidden = false; });
        openBtns.forEach(function (el) { el.hidden = true; });
    }

    function translateAuthError(msg) {
        if (!msg) return 'Ocurrió un error. Probá de nuevo.';
        if (/already registered/i.test(msg)) return 'Ese email ya tiene una cuenta.';
        if (/invalid login credentials/i.test(msg)) return 'Email o contraseña incorrectos.';
        if (/password/i.test(msg) && /least/i.test(msg)) return 'La contraseña necesita al menos 6 caracteres.';
        if (/email/i.test(msg) && /invalid/i.test(msg)) return 'Ese email no es válido.';
        return msg;
    }
})();
