/* =========================================
   CONFIGURACIÓN DE SUPABASE - Cuentas y puntajes
   =========================================
   La "anon key" está pensada para ser pública: la protección real
   de los datos la da Row Level Security en la base, no el secreto
   de esta clave. Por eso es seguro que este archivo esté en el repo.

   Usa el mismo proyecto de Supabase que TecnoShop (las tablas de
   Juegos están prefijadas "juegos_" para no chocar con las suyas).

   PENDIENTE: falta correr una sola vez el archivo
   supabase/schema.sql en el SQL Editor de ese proyecto para que
   existan las tablas "juegos_profiles" y "juegos_scores". Hasta
   entonces el login va a fallar en silencio y cada juego sigue
   guardando el récord local del navegador como siempre. */
window.GAME_SUPABASE_URL = 'https://jzqciofpwceesrvbyetq.supabase.co';
window.GAME_SUPABASE_ANON_KEY = 'sb_publishable_KChvvl9ArIHgqLok5--Ruw_r0rxcb0I';
