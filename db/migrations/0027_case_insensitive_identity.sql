-- ============================================================
-- 0027 — LA UNICIDAD DE LA CUENTA DICE LO MISMO QUE EL LOGIN
--
-- `engine/auth.ts` busca la cuenta asi desde la 0003:
--
--     WHERE lower(username) = $1 OR lower(email) = $1
--
-- pero la unicidad que respaldaba esa consulta era la de 0001: `UNIQUE` a secas
-- sobre cada columna. Dos desajustes, y los dos explotables por cualquiera con
-- una cuenta y acceso a PATCH /auth/profile:
--
--  1. `UNIQUE` distingue mayusculas y el login no. "Admin" y "admin" son dos
--     filas legales que el login no sabe separar.
--  2. La unicidad es POR COLUMNA y el login cruza las dos. Nada impedia poner
--     como email el username de otra persona: el indice de `email` solo compara
--     emails con emails.
--
-- En ambos casos la consulta devuelve dos filas, `executeTakeFirst` se queda con
-- la que Postgres saque primero — no habia ORDER BY — y la persona legitima
-- recibe un 401 con su contrasena correcta. No es escalada: el rol sale de la
-- fila encontrada y nadie obtiene la sesion ajena. Es una denegacion de servicio
-- persistente contra cualquier cuenta, incluida la propietaria.
--
-- Se arregla por los dos lados a la vez, y este es el lado de la base:
--
--   - Unicidad sobre `lower(...)`, que es la forma en que el login compara.
--   - Un CHECK que obliga al email a parecer un email, para que ningun email
--     pueda volver a coincidir con un username. La aplicacion valida el formato
--     antes (lib/parse.ts:requireEmail) y da un 400 legible; esto es la ultima
--     linea, que es donde el proyecto quiere que esten las afirmaciones que no
--     se pueden violar.
--
-- Los indices viejos se conservan. `UNIQUE(username)` no sobra por tener encima
-- uno sobre `lower(username)`: el segundo implica al primero, pero los mensajes
-- de error de `translateDatabaseError` estan escritos contra los nombres
-- `app_user_username_key` y `app_user_email_key`, y dejarlos vivos mantiene esa
-- traduccion. Cuestan una escritura por alta de cuenta, que es una operacion de
-- administracion.
-- ============================================================

-- ============================================
-- 0. GUARDAS — se aborta antes de tocar nada
-- ============================================
--
-- Si la base ya tiene dos cuentas que solo se diferencian por mayusculas, o un
-- email que es el username de otra persona, el indice no se puede crear. Elegir
-- cual de las dos filas se renombra es una decision editorial con autoria
-- detras (las versiones referencian `app_user.id`), y una migracion no debe
-- tomarla sola. Se aborta con la lista para que se resuelva a mano.
DO $$
DECLARE clashes TEXT;
BEGIN
    SELECT string_agg(name, ', ')
      INTO clashes
      FROM (
        SELECT lower(username) AS name
          FROM app_user
         GROUP BY lower(username)
        HAVING count(*) > 1
      ) AS duplicated;

    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Hay usernames que solo se distinguen por mayusculas: %. '
            'Renombra uno de cada par antes de aplicar esta migracion.', clashes;
    END IF;

    SELECT string_agg(name, ', ')
      INTO clashes
      FROM (
        SELECT lower(email) AS name
          FROM app_user
         GROUP BY lower(email)
        HAVING count(*) > 1
      ) AS duplicated;

    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Hay emails que solo se distinguen por mayusculas: %. '
            'Renombra uno de cada par antes de aplicar esta migracion.', clashes;
    END IF;

    -- El cruce entre columnas: un email que es el username de OTRA cuenta. En la
    -- propia fila no es un problema (nadie se suplanta a si mismo), pero se
    -- aborta igual, porque el CHECK de formato lo rechazaria despues.
    SELECT string_agg(DISTINCT lower(u.email), ', ')
      INTO clashes
      FROM app_user u
      JOIN app_user other ON lower(other.username) = lower(u.email);

    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Hay cuentas cuyo email coincide con el username de otra: %. '
            'Corrigelas antes de aplicar esta migracion.', clashes;
    END IF;

    SELECT string_agg(email, ', ')
      INTO clashes
      FROM app_user
     WHERE email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$';

    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Hay emails que no tienen forma de direccion de correo: %. '
            'Corrigelos antes de aplicar esta migracion.', clashes;
    END IF;
END $$;

-- ============================================
-- 1. Unicidad tal y como la compara el login
-- ============================================
CREATE UNIQUE INDEX uniq_app_user_username_ci ON app_user (lower(username));
CREATE UNIQUE INDEX uniq_app_user_email_ci    ON app_user (lower(email));

-- ============================================
-- 2. Un email tiene forma de email
-- ============================================
--
-- Deliberadamente laxo: hay una cantidad sorprendente de direcciones validas y
-- ninguna expresion razonable las acepta todas. Lo unico que esto tiene que
-- garantizar es que un email NUNCA pueda ser identico a un username, y para eso
-- basta con exigir la arroba y un punto en el dominio. Los usernames del sistema
-- son slugs (`0x-unkwn0wn`, `ana`), asi que la separacion es total.
ALTER TABLE app_user
    ADD CONSTRAINT app_user_email_shape_check
    CHECK (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
