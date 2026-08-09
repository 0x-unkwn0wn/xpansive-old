-- 0037 — «Informatica» pasa a «Informática» en el dominio ya sembrado.
--
-- El nombre salio sin tilde de `csDomain.ts` y de ahi entro a la base. Es el
-- rotulo que se lee en la ficha de cada concepto («Área principal»), en el
-- selector de área y en la portada, asi que corregir solo la constante del seed
-- no arregla ninguna base ya poblada: el seed no reescribe lo que existe.
--
-- Se toca `name`, que es el rotulo, y NUNCA `code`, que es identidad y la primera
-- mitad de la URL publica de las rutas del dominio.
--
-- La guarda por el valor antiguo hace la migracion idempotente y, sobre todo,
-- evita pisar un nombre que alguien haya cambiado a mano desde administracion:
-- si ya no dice «Informatica», esta fila no es la que este parche vino a arreglar.

UPDATE domain
   SET name = 'Informática'
 WHERE code = 'cs'
   AND name = 'Informatica';
