-- ============================================================
-- CUENTAS Y SESIONES
--
-- Hasta aqui la identidad era una cabecera: el cliente mandaba X-User-Id con el
-- id de un usuario sembrado y el backend se lo creia. Servia para probar el
-- flujo de colaboracion con varios roles, pero significaba que cualquiera podia
-- declararse admin, asi que la API no podia salir de local.
--
-- A partir de ahora quien edita entra con contrasena y el servidor le abre una
-- sesion. LEER SIGUE SIENDO PUBLICO Y ANONIMO: el grafo publicado, el log de
-- eventos y las propuestas se consultan sin cuenta. Lo que exige sesion es
-- escribir — proponer, revisar y fusionar.
--
-- Dos decisiones que el esquema hace explicitas:
--
--   1. La contrasena es NULLABLE. Una cuenta sin `password_hash` existe en el
--      grafo (firma versiones, aparece en la historia) pero no puede entrar.
--      Es el estado natural de las cuentas creadas antes de esta migracion y de
--      cualquier cuenta a la que se le retire el acceso sin borrar su autoria,
--      que no se puede borrar: `concept_version.created_by` la referencia.
--
--   2. De la sesion se guarda el HASH del token, no el token. Quien lea un
--      volcado de la base no se lleva sesiones vivas, igual que no se lleva
--      contrasenas. No lleva sal a proposito: el token son 256 bits aleatorios,
--      no una contrasena elegida por una persona, asi que no hay diccionario
--      que probar y un hash rapido es justo lo que se quiere para verificarlo
--      en cada peticion.
-- ============================================================

-- ============================================
-- 1. Contrasena de la cuenta
-- ============================================
-- Formato del hash: "scrypt$N$r$p$<sal en base64>$<clave en base64>", producido
-- por engine/passwords.ts con el scrypt de node:crypto. El formato lleva sus
-- propios parametros dentro para poder endurecerlos mas adelante sin invalidar
-- las contrasenas ya guardadas.
ALTER TABLE app_user ADD COLUMN password_hash TEXT;

-- Quien la cambio por ultima vez y cuando. Sirve para poder decirle a alguien
-- que sigue con la contrasena inicial que le dieron.
ALTER TABLE app_user ADD COLUMN password_updated_at TIMESTAMPTZ;

-- ============================================
-- 2. Sesiones
-- ============================================
CREATE TABLE user_session (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- ON DELETE CASCADE: borrar una cuenta se lleva sus sesiones. En la practica
    -- una cuenta con autoria no se puede borrar (la referencian las versiones),
    -- pero si eso cambia, no quedan sesiones huerfanas dando acceso.
    user_id       UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash    TEXT NOT NULL UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL,
    CHECK (expires_at > created_at)
);

-- Cerrar todas las sesiones de alguien (logout global, cambio de contrasena)
-- es una consulta por user_id.
CREATE INDEX idx_user_session_user ON user_session (user_id);

-- Y la limpieza de caducadas, una por expires_at.
CREATE INDEX idx_user_session_expires ON user_session (expires_at);
