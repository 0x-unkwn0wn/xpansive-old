export interface paths {
    "/": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Descubre la API pública. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Enlaces de descubrimiento. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/adaptive-path": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Calcula una ruta adaptativa sin persistir progreso. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        learningConceptIds: string[];
                        /** Format: uuid */
                        targetConceptId: string;
                        understoodConceptIds: string[];
                    };
                };
            };
            responses: {
                /** @description Ruta derivada del grafo publicado. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/audit-log": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Registro paginado de actividad administrativa. Solo admin. */
        get: {
            parameters: {
                query?: {
                    limit?: number;
                    offset?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Eventos de auditoría. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/system-status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Salud operativa y metricas de build, incluido commit y version de Node. Solo admin. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Estado del sistema. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/api-tokens": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista tokens personales sin sus secretos. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Tokens. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        /** Crea un token personal; el secreto solo se devuelve una vez. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Token creado. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Entra con usuario o email y contrasena.
         * @description Devuelve el usuario y deja la cookie de sesion. El token NO viaja en el cuerpo: hacerlo anularia el httpOnly de la cookie.
         *
         *     El 401 es el mismo para una cuenta que no existe, una sin contrasena configurada y una contrasena equivocada. Distinguirlos convertiria el login en un buscador de cuentas validas.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /**
                         * @description Nombre de usuario o email.
                         * @example carla
                         */
                        identifier: string;
                        /** Format: password */
                        password: string;
                    };
                };
            };
            responses: {
                /** @description Sesion abierta. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Se han superado los intentos de acceso permitidos. */
                429: {
                    headers: {
                        /** @description Segundos que faltan para poder volver a intentarlo. */
                        "Retry-After"?: number;
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cierra la sesion y borra su fila.
         * @description 204 aunque no hubiera sesion: cerrar algo ya cerrado es el resultado que se pedia. Al borrarse la fila, la cookie deja de valer al instante — que es lo que un JWT no permitiria.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Sesion cerrada. */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Quien eres, o null.
         * @description 200 siempre. Sin sesion responde `{ user: null }`: no tener cuenta es el estado normal de un visitante, no un error.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Usuario o null. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cambia tu propia contrasena.
         * @description La sesion vigente autoriza el cambio, sin pedir la contrasena anterior. Al terminar cierra TODAS las sesiones, incluida la que hizo el cambio.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: password */
                        newPassword: string;
                    };
                };
            };
            responses: {
                /** @description Contrasena cambiada; hay que volver a entrar. */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Edita el perfil de la cuenta con sesion.
         * @description Permite cambiar username, email y bio propios. El rol y el acceso quedan fuera de este endpoint y siguen bajo control admin.
         */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        bio: string;
                        email: string;
                        username: string;
                    };
                };
            };
            responses: {
                /** @description Perfil actualizado. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/concept-kinds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Clasificaciones de concepto. Unicas para todo el catalogo. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Clasificaciones. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        /**
         * Declara una clasificacion. Solo admin.
         * @description Amplia el vocabulario de TODO el catalogo: desde que los conceptos no pertenecen a un dominio, una clasificacion propia de uno no tendria a que aplicarse. concept_version sigue exigiendo kind_id para publicar.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @description Codigo en minusculas con guion bajo: "vulnerability". */
                        code: string;
                        label: string;
                    };
                };
            };
            responses: {
                /** @description Clasificacion creada. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Catálogo de conceptos publicados de un espacio de conocimiento. */
        get: {
            parameters: {
                query?: {
                    /** @description Codigo de clasificacion. */
                    kind?: string;
                    /** @description Acota el catálogo a un espacio de conocimiento. */
                    knowledgeSpace?: string;
                    limit?: number;
                    offset?: number;
                    /** @description Busca en nombre, slug y alias. */
                    q?: string;
                    status?: "published" | "deprecated" | "all";
                    /** @description Lente, no pertenencia: acota a los conceptos que usa alguna ruta de ese dominio. El mismo concepto aparece bajo todos los que lo estudian. */
                    usedByDomain?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Conceptos. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: {
                                aliases: string[];
                                /** Format: uuid */
                                id: string;
                                kind: {
                                    code: string;
                                    label: string;
                                } | null;
                                name: string;
                                /** @description Identidad publica, estable de por vida. */
                                slug: string;
                                /** @enum {string} */
                                status: "published" | "deprecated";
                                summary: string | null;
                                versionNum: number;
                            }[];
                            total: number;
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{slug}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Version vigente de un concepto, con sus fuentes y sus usos.
         * @description `usedIn` lista las rutas que lo estudian, con el contexto que cada una le da. Es lo que sustituye a la pertenencia a un dominio: de que area es un concepto se responde por las rutas que lo usan, que pueden ser varias.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Concepto. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            aliases: string[];
                            /** Format: uuid */
                            id: string;
                            kind: {
                                code: string;
                                label: string;
                            } | null;
                            name: string;
                            /** @description Identidad publica, estable de por vida. */
                            slug: string;
                            /** @enum {string} */
                            status: "published" | "deprecated";
                            summary: string | null;
                            versionNum: number;
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{slug}/insight": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Analisis derivado del concepto: prerrequisitos, dependencias, afinidad y sitio en el mapa.
         * @description Todo se CALCULA sobre el grafo publicado; no hay ninguna columna con un prerrequisito ni un contador de rutas. Es una sola respuesta y no siete endpoints porque las siete secciones salen del mismo recorrido: separarlas multiplicaria las peticiones sin ahorrar un calculo.
         *
         *     El servidor cachea el grafo en memoria por `revision`, asi que la primera peticion tras un merge paga cuatro consultas y las siguientes una.
         */
        get: {
            parameters: {
                query?: {
                    /** @description Tope de elementos por lista; el total real viaja aparte. */
                    limit?: number;
                    /** @description Profundidad maxima de los recorridos transitivos. */
                    maxDepth?: number;
                    /** @description Que familia de aristas entra en el mini-grafo. */
                    perspective?: "all" | "architecture" | "dependencies" | "learning" | "comparisons";
                };
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Analisis del concepto. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ConceptInsight"];
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{slug}/translations/{locale}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Corrige una traduccion sin modificar el contenido canonico. */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    locale: "en";
                    slug: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Traduccion manual guardada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/concepts/{slug}/translations/{locale}/approve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aprueba y publica una traduccion retenida. Requiere reviewer o admin. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    locale: "en";
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Traduccion aprobada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{slug}/versions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Historia completa del concepto, de la version mas nueva a la mas vieja. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Versiones. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resuelve IDs estables a conceptos publicados sin recibir estado personal. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        conceptIds: string[];
                    };
                };
            };
            responses: {
                /** @description Conceptos publicados encontrados. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: {
                                /** Format: uuid */
                                id: string;
                                knowledgeSpace: {
                                    code: string;
                                    name: string;
                                };
                                name: string;
                                slug: string;
                            }[];
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/domains": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Dominios registrados. */
        get: {
            parameters: {
                query?: {
                    /** @description Filtra las áreas de un espacio de conocimiento. */
                    knowledgeSpace?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Lista de áreas con métricas editoriales. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: components["schemas"]["Domain"][];
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        /**
         * Crea un dominio vacio. Solo admin.
         * @description Un dominio no pasa por el flujo de propuestas: una propuesta se valida contra un dominio, asi que el dominio tiene que existir antes. Nace sin conceptos y sin clasificaciones propias, pero hereda todos los tipos de relacion genericos del motor, que es lo que le permite conectarse con los dominios que ya existen. No se borra ni se renombra: el codigo es la primera mitad de la URL publica de todos sus conceptos.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @description Slug en minusculas con guiones. Es la URL: "/sec/...". */
                        code: string;
                        description?: string;
                        /** @description Código del espacio contenedor; por defecto computer-science. */
                        knowledgeSpace?: string;
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Dominio creado. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/domains/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Actualiza la descripción pública de un área. Solo admin. */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    /** @description Codigo del dominio, p. ej. "cs". Un dominio agrupa RUTAS; los conceptos no pertenecen a ninguno y se piden en /concepts. */
                    code: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        description: string;
                    };
                };
            };
            responses: {
                /** @description Área actualizada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/domains/{code}/routes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Rutas publicadas del dominio.
         * @description Lista solo rutas publicadas. Una ruta guia el orden de lectura de un tema en bloques editoriales cortos. Sin progreso de usuario ni recomendaciones.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    /** @description Codigo del dominio, p. ej. "cs". Un dominio agrupa RUTAS; los conceptos no pertenecen a ninguno y se piden en /concepts. */
                    code: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Rutas publicadas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: {
                                blockCount: number;
                                /** Format: date-time */
                                createdAt: string;
                                createdBy: {
                                    id: string;
                                    username: string;
                                };
                                description: string;
                                /** @enum {string} */
                                difficulty: "beginner" | "intermediate" | "advanced";
                                domain: {
                                    code: string;
                                    name: string;
                                };
                                estimatedMinutes: number;
                                /** Format: uuid */
                                id: string;
                                learningOutcome: string;
                                prerequisites: string[];
                                slug: string;
                                /** @enum {string} */
                                status: "draft" | "published";
                                title: string;
                                /** @enum {string} */
                                type: "fundamentals" | "main" | "specialized" | "cross-cutting" | "practical-architectural";
                                /** Format: date-time */
                                updatedAt: string;
                            }[];
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Log de eventos del grafo, del mas reciente al mas antiguo.
         * @description Cada fila es un merge: dice que entidad paso de que version a que version y por que propuesta. Es la historia reproducible del grafo, con una sola secuencia densa (event_seq) para todo el catalogo.
         */
        get: {
            parameters: {
                query?: {
                    limit?: number;
                    offset?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Eventos. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/graph": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * El grafo publicado completo: nodos y aristas en una respuesta.
         * @description Pensado para la vista mapa, que necesita todo de golpe en vez de una peticion por concepto. Cada nodo trae su grado (aristas incidentes) para poder dimensionarlo.
         */
        get: {
            parameters: {
                query?: {
                    /** @description Acota el grafo a un espacio de conocimiento. */
                    knowledgeSpace?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Grafo. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            edges: {
                                /** Format: uuid */
                                id: string;
                                label: string;
                                /** @description slug del origen */
                                source: string;
                                /** @description slug del destino */
                                target: string;
                                type: string;
                            }[];
                            nodes: {
                                /** @description Aristas publicadas incidentes. */
                                degree: number;
                                /** Format: uuid */
                                id: string;
                                kind: string | null;
                                name: string;
                                /** @description Identidad del nodo, y unica en todo el grafo. Antes habia que componer "dominio/slug" porque dos dominios podian tener cada uno su "tcp"; con unicidad global el slug basta. */
                                slug: string;
                                status: string;
                            }[];
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/graph/metrics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Que conceptos son centrales, cuales unen áreas, cuales son el suelo y cuales muy especificos.
         * @description Aqui si aparecen los nombres tecnicos de las metricas, porque este endpoint sirve para entender el grafo. Lo que llega a una ficha es la etiqueta legible (`role`), nunca el numero: "betweenness 0.42" no informa a quien lee sobre TCP.
         */
        get: {
            parameters: {
                query?: {
                    limit?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Metricas del grafo. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/graph/paths": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Caminos derivados entre dos conceptos, el mas corto primero.
         * @description **No son rutas de aprendizaje.** Una ruta la escribe una persona, tiene bloques, autoria y revision; esto es una consecuencia de las aristas y se recalcula solo. Por eso viaja con `origin: "derived"` y por eso vive en otro endpoint: mezclarlos convertiria "el grafo sugiere" en "alguien recomienda".
         *
         *     Solo caminos simples (ningun concepto se repite), lo que hace el recorrido inmune a ciclos sin tener que detectarlos.
         */
        get: {
            parameters: {
                query: {
                    /** @description `up` recorre hacia lo que se apoya en el origen (el sentido en que se aprende); `down` hacia los fundamentos. */
                    direction?: "up" | "down";
                    /** @description slug de origen. */
                    from: string;
                    lens?: "learning" | "dependencies";
                    maxDepth?: number;
                    maxPaths?: number;
                    /** @description slug de destino. */
                    to: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Caminos derivados. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            from: {
                                name: string;
                                slug: string;
                            };
                            items: {
                                concepts: {
                                    name: string;
                                    slug: string;
                                    status: string;
                                }[];
                                length: number;
                                steps: {
                                    from: string;
                                    to: string;
                                    via: string;
                                }[];
                                weight: number;
                            }[];
                            /** @enum {string} */
                            origin: "derived";
                            revision: string;
                            to: {
                                name: string;
                                slug: string;
                            };
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Comprueba que la API y Postgres responden.
         * @description Consulta Postgres de verdad, asi que un 500 aqui significa que la base no responde.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Sana. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/knowledge-spaces": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Espacios de conocimiento registrados. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Lista de espacios. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: components["schemas"]["KnowledgeSpace"][];
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        /** Crea un espacio de conocimiento vacío. Solo admin. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        code: string;
                        description?: string;
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Espacio creado. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KnowledgeSpace"];
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/knowledge-spaces/{space}/relation-types": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Crea un tipo en la ontología de un espacio. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    space: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": Record<string, never>;
                };
            };
            responses: {
                /** @description Tipo creado. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["RelationType"];
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/knowledge-spaces/{space}/relation-types/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Reemplaza la configuración editable de un tipo.
         * @description El código estable no cambia. Permite reordenar, documentar, activar o desactivar el tipo sin borrar relaciones históricas.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    code: string;
                    space: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": Record<string, never>;
                };
            };
            responses: {
                /** @description Tipo actualizado. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["RelationType"];
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/proposals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista propuestas con filtros. */
        get: {
            parameters: {
                query?: {
                    /** @description username */
                    author?: string;
                    kind?: string;
                    limit?: number;
                    offset?: number;
                    status?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Propuestas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        /**
         * Abre una propuesta y la valida al instante.
         * @description La respuesta ya incluye `validationReport`. Con `errorCount > 0` la propuesta no puede aprobarse hasta que el autor corrija el payload.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @description Obligatorio en edit/deprecate. En create va dentro del payload. */
                        domain?: string;
                        /** @enum {string} */
                        kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                        payload: Record<string, never>;
                        /** @description Alternativa a targetRelationId: el trio que nombra la relacion en lenguaje humano. Una relacion no tiene slug, asi que suele ser mas comodo que copiar un UUID. Requiere tambien el campo domain. */
                        target?: {
                            relationType: string;
                            sourceSlug: string;
                            targetSlug: string;
                        };
                        /**
                         * Format: uuid
                         * @description Identifica la relacion en edit/deprecate de relacion.
                         */
                        targetRelationId?: string;
                        /** @description Obligatorio en edit/deprecate de concepto. */
                        targetSlug?: string;
                    };
                };
            };
            responses: {
                /** @description Propuesta creada y validada. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            author: {
                                id: string;
                                username: string;
                            };
                            /** Format: uuid */
                            baseVersionId: string | null;
                            canEditPayload: boolean;
                            canMerge: boolean;
                            canRebase: boolean;
                            canReview: boolean;
                            /**
                             * @description Locale de contenido editado; independiente del locale de interfaz.
                             * @enum {string}
                             */
                            contentLocale: "es" | "en";
                            /** Format: date-time */
                            createdAt: string;
                            diff: {
                                changes: {
                                    after: (string | string[]) | null;
                                    before: (string | string[]) | null;
                                    field: string;
                                    label: string;
                                    relation?: {
                                        afterTypeCode: string | null;
                                        beforeTypeCode: string | null;
                                        sourceSlug: string;
                                        targetSlug: string;
                                    };
                                }[];
                                summary: string;
                            };
                            /** Format: uuid */
                            id: string;
                            /** @enum {string} */
                            kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                            /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
                            payload: unknown;
                            reviews: {
                                comment: string | null;
                                /** Format: date-time */
                                createdAt: string;
                                /** @enum {string} */
                                decision: "approve" | "request_changes" | "reject";
                                /** Format: uuid */
                                id: string;
                                reviewer: {
                                    /** Format: uuid */
                                    id: string;
                                    username: string;
                                };
                            }[];
                            /** @enum {string} */
                            status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
                            /** Format: uuid */
                            targetConceptId: string | null;
                            targetConceptSlug: string | null;
                            /** Format: uuid */
                            targetPathId: string | null;
                            /** Format: uuid */
                            targetRelationId: string | null;
                            /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
                            validationReport: {
                                /** Format: date-time */
                                checkedAt: string;
                                errorCount: number;
                                ok: boolean;
                                rulesRun: string[];
                                violations: {
                                    context?: {
                                        [key: string]: unknown;
                                    };
                                    message: string;
                                    rule: string;
                                    /** @enum {string} */
                                    severity: "error" | "warning";
                                }[];
                                warningCount: number;
                            } | null;
                            versionState: {
                                /** Format: uuid */
                                baseVersionId: string | null;
                                baseVersionNum: number | null;
                                /** Format: uuid */
                                currentVersionId: string | null;
                                currentVersionNum: number | null;
                                isStale: boolean;
                            };
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/proposals/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Detalle de una propuesta, con revisiones e informe.
         * @description Privada: la propuesta, su informe y sus revisiones exigen sesión. canReview / canMerge / canEditPayload los resuelve el servidor para el usuario de la sesión, para que el cliente no tenga que replicar las reglas.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Propuesta. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            author: {
                                id: string;
                                username: string;
                            };
                            /** Format: uuid */
                            baseVersionId: string | null;
                            canEditPayload: boolean;
                            canMerge: boolean;
                            canRebase: boolean;
                            canReview: boolean;
                            /**
                             * @description Locale de contenido editado; independiente del locale de interfaz.
                             * @enum {string}
                             */
                            contentLocale: "es" | "en";
                            /** Format: date-time */
                            createdAt: string;
                            diff: {
                                changes: {
                                    after: (string | string[]) | null;
                                    before: (string | string[]) | null;
                                    field: string;
                                    label: string;
                                    relation?: {
                                        afterTypeCode: string | null;
                                        beforeTypeCode: string | null;
                                        sourceSlug: string;
                                        targetSlug: string;
                                    };
                                }[];
                                summary: string;
                            };
                            /** Format: uuid */
                            id: string;
                            /** @enum {string} */
                            kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                            /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
                            payload: unknown;
                            reviews: {
                                comment: string | null;
                                /** Format: date-time */
                                createdAt: string;
                                /** @enum {string} */
                                decision: "approve" | "request_changes" | "reject";
                                /** Format: uuid */
                                id: string;
                                reviewer: {
                                    /** Format: uuid */
                                    id: string;
                                    username: string;
                                };
                            }[];
                            /** @enum {string} */
                            status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
                            /** Format: uuid */
                            targetConceptId: string | null;
                            targetConceptSlug: string | null;
                            /** Format: uuid */
                            targetPathId: string | null;
                            /** Format: uuid */
                            targetRelationId: string | null;
                            /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
                            validationReport: {
                                /** Format: date-time */
                                checkedAt: string;
                                errorCount: number;
                                ok: boolean;
                                rulesRun: string[];
                                violations: {
                                    context?: {
                                        [key: string]: unknown;
                                    };
                                    message: string;
                                    rule: string;
                                    /** @enum {string} */
                                    severity: "error" | "warning";
                                }[];
                                warningCount: number;
                            } | null;
                            versionState: {
                                /** Format: uuid */
                                baseVersionId: string | null;
                                baseVersionNum: number | null;
                                /** Format: uuid */
                                currentVersionId: string | null;
                                currentVersionNum: number | null;
                                isStale: boolean;
                            };
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** El autor corrige el payload; la propuesta vuelve a open y se revalida. */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        payload: Record<string, never>;
                    };
                };
            };
            responses: {
                /** @description Propuesta actualizada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            author: {
                                id: string;
                                username: string;
                            };
                            /** Format: uuid */
                            baseVersionId: string | null;
                            canEditPayload: boolean;
                            canMerge: boolean;
                            canRebase: boolean;
                            canReview: boolean;
                            /**
                             * @description Locale de contenido editado; independiente del locale de interfaz.
                             * @enum {string}
                             */
                            contentLocale: "es" | "en";
                            /** Format: date-time */
                            createdAt: string;
                            diff: {
                                changes: {
                                    after: (string | string[]) | null;
                                    before: (string | string[]) | null;
                                    field: string;
                                    label: string;
                                    relation?: {
                                        afterTypeCode: string | null;
                                        beforeTypeCode: string | null;
                                        sourceSlug: string;
                                        targetSlug: string;
                                    };
                                }[];
                                summary: string;
                            };
                            /** Format: uuid */
                            id: string;
                            /** @enum {string} */
                            kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                            /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
                            payload: unknown;
                            reviews: {
                                comment: string | null;
                                /** Format: date-time */
                                createdAt: string;
                                /** @enum {string} */
                                decision: "approve" | "request_changes" | "reject";
                                /** Format: uuid */
                                id: string;
                                reviewer: {
                                    /** Format: uuid */
                                    id: string;
                                    username: string;
                                };
                            }[];
                            /** @enum {string} */
                            status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
                            /** Format: uuid */
                            targetConceptId: string | null;
                            targetConceptSlug: string | null;
                            /** Format: uuid */
                            targetPathId: string | null;
                            /** Format: uuid */
                            targetRelationId: string | null;
                            /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
                            validationReport: {
                                /** Format: date-time */
                                checkedAt: string;
                                errorCount: number;
                                ok: boolean;
                                rulesRun: string[];
                                violations: {
                                    context?: {
                                        [key: string]: unknown;
                                    };
                                    message: string;
                                    rule: string;
                                    /** @enum {string} */
                                    severity: "error" | "warning";
                                }[];
                                warningCount: number;
                            } | null;
                            versionState: {
                                /** Format: uuid */
                                baseVersionId: string | null;
                                baseVersionNum: number | null;
                                /** Format: uuid */
                                currentVersionId: string | null;
                                currentVersionNum: number | null;
                                isStale: boolean;
                            };
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/proposals/{id}/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Fusiona una propuesta aprobada: crea la version, mueve el head y anota el evento.
         * @description Revalida dentro de la transaccion: si el grafo cambio desde la aprobacion responde 422 con el informe. Nunca modifica una version existente.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Fusionada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            merged: {
                                /** Format: uuid */
                                conceptId: string;
                                eventSeq: number;
                                /** Format: uuid */
                                fromVersionId: string | null;
                                slug: string;
                                status: string;
                                /** Format: uuid */
                                toVersionId: string;
                                versionNum: number;
                            };
                            proposal: {
                                author: {
                                    id: string;
                                    username: string;
                                };
                                /** Format: uuid */
                                baseVersionId: string | null;
                                canEditPayload: boolean;
                                canMerge: boolean;
                                canRebase: boolean;
                                canReview: boolean;
                                /**
                                 * @description Locale de contenido editado; independiente del locale de interfaz.
                                 * @enum {string}
                                 */
                                contentLocale: "es" | "en";
                                /** Format: date-time */
                                createdAt: string;
                                diff: {
                                    changes: {
                                        after: (string | string[]) | null;
                                        before: (string | string[]) | null;
                                        field: string;
                                        label: string;
                                        relation?: {
                                            afterTypeCode: string | null;
                                            beforeTypeCode: string | null;
                                            sourceSlug: string;
                                            targetSlug: string;
                                        };
                                    }[];
                                    summary: string;
                                };
                                /** Format: uuid */
                                id: string;
                                /** @enum {string} */
                                kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                                /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
                                payload: unknown;
                                reviews: {
                                    comment: string | null;
                                    /** Format: date-time */
                                    createdAt: string;
                                    /** @enum {string} */
                                    decision: "approve" | "request_changes" | "reject";
                                    /** Format: uuid */
                                    id: string;
                                    reviewer: {
                                        /** Format: uuid */
                                        id: string;
                                        username: string;
                                    };
                                }[];
                                /** @enum {string} */
                                status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
                                /** Format: uuid */
                                targetConceptId: string | null;
                                targetConceptSlug: string | null;
                                /** Format: uuid */
                                targetPathId: string | null;
                                /** Format: uuid */
                                targetRelationId: string | null;
                                /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
                                validationReport: {
                                    /** Format: date-time */
                                    checkedAt: string;
                                    errorCount: number;
                                    ok: boolean;
                                    rulesRun: string[];
                                    violations: {
                                        context?: {
                                            [key: string]: unknown;
                                        };
                                        message: string;
                                        rule: string;
                                        /** @enum {string} */
                                        severity: "error" | "warning";
                                    }[];
                                    warningCount: number;
                                } | null;
                                versionState: {
                                    /** Format: uuid */
                                    baseVersionId: string | null;
                                    baseVersionNum: number | null;
                                    /** Format: uuid */
                                    currentVersionId: string | null;
                                    currentVersionNum: number | null;
                                    isStale: boolean;
                                };
                            };
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description La validacion automatica bloquea el avance. Lleva el informe en details.report. */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/proposals/{id}/rebase": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Actualiza explicitamente la version base al head actual.
         * @description Conserva el payload, vuelve a open y revalida. Solo el autor o un admin.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Propuesta rebasada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            author: {
                                id: string;
                                username: string;
                            };
                            /** Format: uuid */
                            baseVersionId: string | null;
                            canEditPayload: boolean;
                            canMerge: boolean;
                            canRebase: boolean;
                            canReview: boolean;
                            /**
                             * @description Locale de contenido editado; independiente del locale de interfaz.
                             * @enum {string}
                             */
                            contentLocale: "es" | "en";
                            /** Format: date-time */
                            createdAt: string;
                            diff: {
                                changes: {
                                    after: (string | string[]) | null;
                                    before: (string | string[]) | null;
                                    field: string;
                                    label: string;
                                    relation?: {
                                        afterTypeCode: string | null;
                                        beforeTypeCode: string | null;
                                        sourceSlug: string;
                                        targetSlug: string;
                                    };
                                }[];
                                summary: string;
                            };
                            /** Format: uuid */
                            id: string;
                            /** @enum {string} */
                            kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                            /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
                            payload: unknown;
                            reviews: {
                                comment: string | null;
                                /** Format: date-time */
                                createdAt: string;
                                /** @enum {string} */
                                decision: "approve" | "request_changes" | "reject";
                                /** Format: uuid */
                                id: string;
                                reviewer: {
                                    /** Format: uuid */
                                    id: string;
                                    username: string;
                                };
                            }[];
                            /** @enum {string} */
                            status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
                            /** Format: uuid */
                            targetConceptId: string | null;
                            targetConceptSlug: string | null;
                            /** Format: uuid */
                            targetPathId: string | null;
                            /** Format: uuid */
                            targetRelationId: string | null;
                            /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
                            validationReport: {
                                /** Format: date-time */
                                checkedAt: string;
                                errorCount: number;
                                ok: boolean;
                                rulesRun: string[];
                                violations: {
                                    context?: {
                                        [key: string]: unknown;
                                    };
                                    message: string;
                                    rule: string;
                                    /** @enum {string} */
                                    severity: "error" | "warning";
                                }[];
                                warningCount: number;
                            } | null;
                            versionState: {
                                /** Format: uuid */
                                baseVersionId: string | null;
                                baseVersionNum: number | null;
                                /** Format: uuid */
                                currentVersionId: string | null;
                                currentVersionNum: number | null;
                                isStale: boolean;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/proposals/{id}/reviews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Registra una decision de revision.
         * @description Exige rol reviewer o admin, y que no seas el autor. Aprobar exige un informe sin errores; rechazar no, porque no tiene sentido obligar a arreglar algo que se descarta. Un revisor que ya opino actualiza su decision.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        comment?: string;
                        /** @enum {string} */
                        decision: "approve" | "request_changes" | "reject";
                    };
                };
            };
            responses: {
                /** @description Revision registrada. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            author: {
                                id: string;
                                username: string;
                            };
                            /** Format: uuid */
                            baseVersionId: string | null;
                            canEditPayload: boolean;
                            canMerge: boolean;
                            canRebase: boolean;
                            canReview: boolean;
                            /**
                             * @description Locale de contenido editado; independiente del locale de interfaz.
                             * @enum {string}
                             */
                            contentLocale: "es" | "en";
                            /** Format: date-time */
                            createdAt: string;
                            diff: {
                                changes: {
                                    after: (string | string[]) | null;
                                    before: (string | string[]) | null;
                                    field: string;
                                    label: string;
                                    relation?: {
                                        afterTypeCode: string | null;
                                        beforeTypeCode: string | null;
                                        sourceSlug: string;
                                        targetSlug: string;
                                    };
                                }[];
                                summary: string;
                            };
                            /** Format: uuid */
                            id: string;
                            /** @enum {string} */
                            kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
                            /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
                            payload: unknown;
                            reviews: {
                                comment: string | null;
                                /** Format: date-time */
                                createdAt: string;
                                /** @enum {string} */
                                decision: "approve" | "request_changes" | "reject";
                                /** Format: uuid */
                                id: string;
                                reviewer: {
                                    /** Format: uuid */
                                    id: string;
                                    username: string;
                                };
                            }[];
                            /** @enum {string} */
                            status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
                            /** Format: uuid */
                            targetConceptId: string | null;
                            targetConceptSlug: string | null;
                            /** Format: uuid */
                            targetPathId: string | null;
                            /** Format: uuid */
                            targetRelationId: string | null;
                            /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
                            validationReport: {
                                /** Format: date-time */
                                checkedAt: string;
                                errorCount: number;
                                ok: boolean;
                                rulesRun: string[];
                                violations: {
                                    context?: {
                                        [key: string]: unknown;
                                    };
                                    message: string;
                                    rule: string;
                                    /** @enum {string} */
                                    severity: "error" | "warning";
                                }[];
                                warningCount: number;
                            } | null;
                            versionState: {
                                /** Format: uuid */
                                baseVersionId: string | null;
                                baseVersionNum: number | null;
                                /** Format: uuid */
                                currentVersionId: string | null;
                                currentVersionNum: number | null;
                                isStale: boolean;
                            };
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/proposals/{id}/validate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Vuelve a ejecutar las reglas contra el estado actual del grafo.
         * @description Un informe se queda rancio en cuanto otra propuesta se fusiona. El merge revalida solo, asi que esto es sobre todo para que el revisor mire datos frescos.
         *
         *     Exige sesion aunque no cambie el grafo: reescribe el informe guardado. Leerlo tal cual esta si es publico, en `GET /proposals/{id}`.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Informe nuevo. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/relation-types": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Tipos de relacion y su politica.
         * @description Incluye cardinalidad, simetria, transitividad y si admite ciclos. Esa politica no es decorativa: la aplican las reglas de validacion al proponer una relacion de ese tipo, y el frontend la usa para dibujar cada arista con un trazo distinto.
         *
         *     Desde la 0028 incluye tambien la SEMANTICA del tipo (grupo, direccion, peso y en que analisis participa). Es lo que permite que la interfaz agrupe las conexiones y ofrezca perspectivas del mapa sin tener su propia tabla de codigos: pregunta de que grupo es un tipo, no si es `requires`.
         */
        get: {
            parameters: {
                query?: {
                    includeInactive?: boolean;
                    /** @description Acota el vocabulario al espacio. */
                    knowledgeSpace?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Tipos de relacion. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: components["schemas"]["RelationType"][];
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/relations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Relaciones vigentes del grafo. */
        get: {
            parameters: {
                query?: {
                    /** @description Slug de un concepto: aristas donde participa, en cualquier direccion. */
                    concept?: string;
                    limit?: number;
                    offset?: number;
                    status?: "published" | "deprecated" | "all";
                    /** @description Codigo del tipo de relacion. */
                    type?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Relaciones. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: {
                                /** Format: uuid */
                                id: string;
                                source: {
                                    /** Format: uuid */
                                    id: string;
                                    name: string;
                                    slug: string;
                                    /** @enum {string} */
                                    status: "published" | "deprecated";
                                };
                                /** @enum {string} */
                                status: "published" | "deprecated";
                                target: {
                                    /** Format: uuid */
                                    id: string;
                                    name: string;
                                    slug: string;
                                    /** @enum {string} */
                                    status: "published" | "deprecated";
                                };
                                type: {
                                    code: string;
                                    label: string;
                                };
                                /** Format: uuid */
                                versionId: string;
                                versionNum: number;
                            }[];
                            total: number;
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/relations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Version vigente de una relacion, con sus fuentes. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Relacion. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uuid */
                            id: string;
                            source: {
                                /** Format: uuid */
                                id: string;
                                name: string;
                                slug: string;
                                /** @enum {string} */
                                status: "published" | "deprecated";
                            };
                            /** @enum {string} */
                            status: "published" | "deprecated";
                            target: {
                                /** Format: uuid */
                                id: string;
                                name: string;
                                slug: string;
                                /** @enum {string} */
                                status: "published" | "deprecated";
                            };
                            type: {
                                code: string;
                                label: string;
                            };
                            /** Format: uuid */
                            versionId: string;
                            versionNum: number;
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/relations/{id}/versions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Historia completa de la relacion. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Versiones. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Escritura directa retirada.
         * @deprecated
         * @description Devuelve 409. Crea una propuesta create_path con la ruta completa.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        description: string;
                        domain: string;
                        slug: string;
                        /**
                         * @default draft
                         * @enum {string}
                         */
                        status?: "draft" | "published";
                        title: string;
                    };
                };
            };
            responses: {
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Escritura directa retirada.
         * @deprecated
         * @description Devuelve 409. Crea una propuesta edit_path con la ruta completa.
         */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        description: string;
                        /** @enum {string} */
                        status: "draft" | "published";
                        title: string;
                    };
                };
            };
            responses: {
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/routes/{id}/blocks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Escritura directa retirada.
         * @deprecated
         * @description Devuelve 409. Los bloques forman parte del payload de edit_path.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        blocks: {
                            concepts: {
                                /** Format: uuid */
                                conceptId: string;
                                /** @enum {string} */
                                role: "primary" | "support";
                            }[];
                            intro?: string;
                            position?: number;
                            title: string;
                        }[];
                    };
                };
            };
            responses: {
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes/{slug}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Detalle de una ruta con sus bloques ordenados. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Ruta. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["LearningPathSummary"] & {
                            alternatives: {
                                goalCodes: string[];
                                /** Format: uuid */
                                pathId: string;
                                rationale: string;
                                /** @enum {string} */
                                relationship: "substitutable" | "complementary";
                                slug: string;
                                title: string;
                            }[];
                            blocks: {
                                concepts: {
                                    concept: {
                                        /** Format: uuid */
                                        id: string;
                                        name: string;
                                        slug: string;
                                        type: {
                                            code: string;
                                            label: string;
                                        } | null;
                                    };
                                    /** @description Por que ESTE concepto en ESTA ruta. Es lo unico del enlace que pertenece a la ruta: la ficha del concepto la comparten todas las que lo estudien, asi que aqui va el encuadre y no una segunda explicacion. */
                                    context: string;
                                    /** Format: uuid */
                                    id: string;
                                    /** @description Orden dentro del bloque. */
                                    position: number;
                                    /** @description false = se puede saltar sin perder el hilo de la ruta. */
                                    required: boolean;
                                    /** @enum {string} */
                                    role: "primary" | "support";
                                }[];
                                /** Format: uuid */
                                id: string;
                                /** @description Introduccion editorial breve: por que toca abrir estos conceptos ahora. No explica el concepto ni sustituye su ficha. */
                                intro: string;
                                position: number;
                                title: string;
                            }[];
                            coverage: {
                                complete: boolean;
                                outcomeConceptCount: number;
                                routeConceptCount: number;
                            };
                            edges: {
                                /** Format: uuid */
                                id: string;
                                /** @enum {string} */
                                kind: "sequence" | "prerequisite" | "alternative";
                                label: string;
                                required: boolean;
                                /** Format: uuid */
                                sourceItemId: string;
                                /** Format: uuid */
                                targetItemId: string;
                            }[];
                            objectives: {
                                code: string;
                                concepts: {
                                    /** Format: uuid */
                                    id: string;
                                    name: string;
                                    slug: string;
                                }[];
                                description: string;
                                /** Format: uuid */
                                id: string;
                                position: number;
                                title: string;
                            }[];
                            outcomes: {
                                /** Format: uuid */
                                id: string;
                                name: string;
                                /** @enum {string} */
                                proficiency: "awareness" | "understanding" | "application" | "mastery";
                                slug: string;
                            }[];
                            prerequisiteConcepts: {
                                /** Format: uuid */
                                id: string;
                                name: string;
                                required: boolean;
                                slug: string;
                            }[];
                            selection: {
                                goalCodes: string[];
                                priority: number;
                            };
                            totalBlocks: number;
                            totalConcepts: number;
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes/{slug}/insight": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Analisis derivado de una ruta: conceptos que la sostienen, lo que da por sabido y su cobertura.
         * @description Complementa la estructura editorial de la ruta; no la reordena ni le anade conceptos. Responde `null` si la ruta existe pero todavia no tiene bloques — un 404 ahi mandaria a la interfaz a ensenar un error sobre una ruta que si esta.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Analisis de la ruta, o null. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["RouteInsight"] | null;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes/pedagogy/goals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Catálogo cerrado de objetivos de uso pedagógico. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Objetivos disponibles. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes/pedagogy/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Calcula sugerencias pedagógicas justificadas.
         * @description Usa exclusivamente relaciones explícitas, roles de ruta y resultados publicados. No persiste ni acepta sugerencias automáticamente.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Sugerencias con procedencia. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/routes/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resuelve rutas editoriales publicadas para el seguimiento local. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        routeIds: string[];
                    };
                };
            };
            responses: {
                /** @description Rutas y conceptos requeridos vigentes. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: {
                                conceptIds: string[];
                                domain: {
                                    code: string;
                                    name: string;
                                };
                                /** Format: uuid */
                                id: string;
                                slug: string;
                                title: string;
                            }[];
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Busca conceptos publicados por texto y contexto. */
        get: {
            parameters: {
                query: {
                    domain?: string;
                    limit?: number;
                    page?: number;
                    q: string;
                    space?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Resultados ordenados por relevancia. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            items: {
                                areas: Record<string, never>[];
                                /** @enum {string} */
                                contentLocale: "es" | "en";
                                /** Format: uuid */
                                id: string;
                                knowledgeSpace: Record<string, never>;
                                score: number;
                                slug: string;
                                summary: string | null;
                                title: string;
                                translationFallback: boolean;
                            }[];
                            limit: number;
                            offset: number;
                            total: number;
                        };
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Cuentas existentes, con su rol. Solo admin.
         * @description No es catalogo publico: saber quien tiene acceso y con que rol es informacion de la organizacion. Nunca devuelve el hash de la contrasena; en su lugar da `canSignIn`.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Lista de cuentas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        /**
         * Crea una cuenta con su contrasena inicial. Solo admin.
         * @description Aqui no hay registro publico: el flujo de revision supone que detras de cada propuesta hay alguien conocido. El rol por defecto es `contributor`, el menos poderoso.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                        /** Format: password */
                        password: string;
                        /**
                         * @default contributor
                         * @enum {string}
                         */
                        role?: "contributor" | "reviewer" | "admin";
                        username: string;
                    };
                };
            };
            responses: {
                /** @description Cuenta creada. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/users/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Edita permisos, acceso o credenciales de una cuenta. Solo admin.
         * @description Cambiar el rol o la contrasena, o desactivar el acceso, revoca todas las sesiones de esa cuenta. Las cuentas marcadas como protegidas solo pueden modificarse a si mismas, incluso frente a otros administradores.
         */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        archived: boolean;
                        bio: string;
                        canSignIn: boolean;
                        email: string;
                        /** Format: password */
                        password: string;
                        /** @enum {string} */
                        role: "contributor" | "reviewer" | "admin";
                        username: string;
                    };
                };
            };
            responses: {
                /** @description Cuenta actualizada. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Hace falta sesion, o las credenciales no valen. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El rol del usuario no permite la accion. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Choca con el estado actual del grafo. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/v1/agent/": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Descubre los recursos de la API para agentes. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Recursos para agentes. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Se han superado los intentos de acceso permitidos. */
                429: {
                    headers: {
                        /** @description Segundos que faltan para poder volver a intentarlo. */
                        "Retry-After"?: number;
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/areas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista áreas públicas. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Áreas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/areas/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Obtiene un área y sus rutas publicadas. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    /** @description Codigo del dominio, p. ej. "cs". Un dominio agrupa RUTAS; los conceptos no pertenecen a ninguno y se piden en /concepts. */
                    code: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Área. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/areas/{code}/overview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Resume rutas, roles y subgrafo acotado de un área. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    /** @description Codigo del dominio, p. ej. "cs". Un dominio agrupa RUTAS; los conceptos no pertenecen a ninguno y se piden en /concepts. */
                    code: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Vista agregada del área. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/compare-concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Compara estructuralmente entre 2 y 10 conceptos. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Hechos, posiciones y evidencia comparables. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/concepts/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Obtiene un concepto publicado por UUID o slug estable. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Concepto. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ConceptSummary"];
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/concepts/{id}/context": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Contexto estructurado completo de un concepto.
         * @description Separa relaciones explícitas, relaciones derivadas y posición pedagógica en rutas.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Contexto. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/concepts/{id}/learning-context": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Obtiene el contexto de aprendizaje autocontenido de un concepto. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Contexto con referencias compactas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/concepts/{id}/relations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista relaciones publicadas de un concepto. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Relaciones. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/concepts/{id}/routes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista rutas publicadas que incluyen un concepto. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Rutas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/concepts/batch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Obtiene hasta 50 conceptos compactos en lote. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Conceptos y términos no resueltos. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/graph/explore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Explora un subgrafo público acotado. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        conceptIds: string[];
                        depth?: number;
                        relationTypes?: string[];
                    };
                };
            };
            responses: {
                /** @description Nodos y aristas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/learning-path": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Selecciona determinísticamente una ruta aplicable.
         * @description Sólo considera rutas cuyo resultado estructurado cubre el objetivo. No usa LLM ni infiere equivalencias.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        goal?: string;
                        knownConceptIds: string[];
                        targetConceptId: string;
                    };
                };
            };
            responses: {
                /** @description Selección, candidatos y política auditable. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/learning-plan": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Crea un plan de aprendizaje determinista desde términos humanos.
         * @description Agrega resolución, prerrequisitos, dependencias, orden de rutas, faltantes y evidencia; reutiliza la selección de learning-path.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Plan autocontenido. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/resolve-concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Resuelve hasta 50 términos en lote.
         * @description Usa IDs, slugs, títulos localizados y aliases editoriales; devuelve ambigüedad y términos desconocidos sin inferencias de IA.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Resoluciones tipadas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/routes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista rutas publicadas de un área. */
        get: {
            parameters: {
                query: {
                    area: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Rutas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/routes/{slug}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Obtiene una ruta pedagógica publicada. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Ruta. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["LearningPathDetail"];
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/routes/{slug}/analysis": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Analiza una ruta completa sin N+1. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    slug: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Secuencia, roles y discontinuidades. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Busca conceptos, rutas, áreas y espacios con tipo explícito. */
        get: {
            parameters: {
                query: {
                    q: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Resultados tipados. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description La peticion no tiene la forma esperada. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/spaces": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lista espacios públicos. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Espacios. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/agent/spaces/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Obtiene un espacio y sus áreas. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    /** @description Codigo del dominio, p. ej. "cs". Un dominio agrupa RUTAS; los conceptos no pertenecen a ninguno y se piden en /concepts. */
                    code: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Espacio. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description El recurso no existe. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/validation-rules": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Reglas de validacion activas y a que tipos de propuesta aplican. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Catalogo de reglas. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": Record<string, never>;
                    };
                };
                /** @description Error interno. El sobre es el mismo, sin detalles. */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            error: {
                                /** @example conflict */
                                code: string;
                                details?: {
                                    [key: string]: unknown;
                                };
                                message: string;
                            };
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @description Analisis DERIVADO de un concepto. Nada de esto esta guardado: se calcula en cada peticion sobre el grafo publicado, asi que no puede desincronizarse. Lo que no incluye son las aristas del concepto ni sus usos en rutas, que ya vienen en GET /concepts/{slug}: mandarlos dos veces seria pedir que las dos copias discrepen. */
        ConceptInsight: {
            concept: {
                /** Format: uuid */
                id: string;
                kind: string | null;
                name: string;
                slug: string;
                /** @enum {string} */
                status: "published" | "deprecated";
            };
            /** @description De que depende tecnicamente, en arbol y directo. Un concepto aparece una sola vez en todo el arbol. */
            dependencies: {
                directCount: number;
                totalCount: number;
                tree: components["schemas"]["DependencyNode"][];
            };
            /** @description Que se apoya en esto: la vista inversa, y la medida de su impacto. */
            dependents: {
                directCount: number;
                items: {
                    concept: {
                        /** Format: uuid */
                        id: string;
                        kind: string | null;
                        name: string;
                        slug: string;
                        /** @enum {string} */
                        status: "published" | "deprecated";
                    };
                    /** @description Saltos desde el concepto consultado; 1 = directo. */
                    depth: number;
                    /** @description Tipos por los que se llego. */
                    via: string[];
                    weight: number;
                }[];
                total: number;
            };
            /** @description Conceptos declarados equivalentes con el tipo `equivalent_to`. Es editorial y pasa por revision: nadie la infiere. Distinta de 'es alternativa a' (dos cosas entre las que se elige) y de `aliases` (otros nombres del mismo). */
            equivalents: {
                /** Format: uuid */
                id: string;
                kind: string | null;
                name: string;
                slug: string;
                /** @enum {string} */
                status: "published" | "deprecated";
            }[];
            /** @description Distancia al fundamento, en SALTOS de dependencia. Un fundamento es un concepto que no depende de nada y sobre el que si se apoya algo: se deduce de la forma del grafo, no hay columna que lo marque. `level` es null cuando el concepto no alcanza ninguno (todavia sin conectar). */
            foundation: {
                isFoundation: boolean;
                level: number | null;
                nearest: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                } | null;
                reachable: number;
            };
            /** @description Vecindad acotada para el mini-grafo de la ficha: pocos vecinos, variedad de tipos y lo que sobra contado en `hiddenNeighbors` en vez de escondido. */
            neighborhood: {
                edges: {
                    /** @enum {string} */
                    emphasis: "primary" | "secondary";
                    /** Format: uuid */
                    id: string;
                    label: string;
                    sourceSlug: string;
                    targetSlug: string;
                    type: string;
                }[];
                hiddenNeighbors: number;
                nodes: {
                    degree: number;
                    hop: number;
                    kind: string | null;
                    name: string;
                    slug: string;
                    status: string;
                }[];
                totalNeighbors: number;
            };
            /** @description Donde vive el concepto en la estructura real: espacio -> área -> ruta. La ubicacion principal es el área que mas lo estudia; las demas se listan al lado, porque desde la 0014 un concepto no pertenece a ninguna. */
            placement: {
                blockCount: number;
                domains: {
                    blockCount: number;
                    code: string;
                    name: string;
                    routeCount: number;
                }[];
                primaryDomain: {
                    code: string;
                    name: string;
                    routeCount: number;
                } | null;
                publishedRouteCount: number;
                routeCount: number;
                space: {
                    code: string;
                    name: string;
                };
            };
            /** @description Que hay que saber antes. Pedagogico y transitivo: recorre los tipos que declaran `inLearning`, evita ciclos y limita profundidad. */
            prerequisites: {
                items: {
                    concept: {
                        /** Format: uuid */
                        id: string;
                        kind: string | null;
                        name: string;
                        slug: string;
                        /** @enum {string} */
                        status: "published" | "deprecated";
                    };
                    /** @description Saltos desde el concepto consultado; 1 = directo. */
                    depth: number;
                    /** @description Tipos por los que se llego. */
                    via: string[];
                    weight: number;
                }[];
                maxDepth: number;
                /** @description Los prerrequisitos coinciden con las dependencias directas. La interfaz debe pintar UNO de los dos bloques: dos secciones identicas con titulos distintos no informan de dos cosas. La decision la toma el servidor para que no discrepe entre clientes. */
                sameAsDependencies: boolean;
                total: number;
            };
            /** @description Afinidad estructural: NO es 'tiene una arista con esto'. Compone distancia, vecinos comunes, tipos compartidos y coincidencia en rutas y bloques. `score` ordena y no se ensena como porcentaje: ninguno de los factores respalda esa precision. */
            related: {
                concept: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                };
                factors: {
                    factor: string;
                    score: number;
                }[];
                score: number;
            }[];
            /** @description Huella del grafo con el que se calculo. Cambia en cuanto cambia el grafo, y es la clave con la que el servidor cachea el snapshot en memoria. */
            revision: string;
            /** @description Importancia estructural. `role` es la unica parte pensada para ensenar: los numeros existen para ordenar y para responder internamente que conceptos son centrales o unen áreas. */
            structure: {
                betweenness: number;
                closeness: number;
                degree: number;
                dependentReach: number;
                domainSpread: number;
                pagerank: number;
                rank: number;
                /** @enum {string} */
                role: "foundational" | "connector" | "hub" | "specialized" | "peripheral";
                totalConcepts: number;
            };
        };
        ConceptRef: {
            /** Format: uuid */
            id: string;
            kind: string | null;
            name: string;
            slug: string;
            /** @enum {string} */
            status: "published" | "deprecated";
        };
        ConceptSummary: {
            aliases: string[];
            /** Format: uuid */
            id: string;
            kind: {
                code: string;
                label: string;
            } | null;
            name: string;
            /** @description Identidad publica, estable de por vida. */
            slug: string;
            /** @enum {string} */
            status: "published" | "deprecated";
            summary: string | null;
            versionNum: number;
        };
        DependencyNode: {
            children: components["schemas"]["DependencyNode"][];
            concept: {
                /** Format: uuid */
                id: string;
                kind: string | null;
                name: string;
                slug: string;
                /** @enum {string} */
                status: "published" | "deprecated";
            };
            via: string;
        };
        Domain: {
            code: string;
            conceptCount: number;
            description: string;
            draftRouteCount: number;
            /** Format: uuid */
            id: string;
            knowledgeSpace: {
                code: string;
                name: string;
            };
            /** Format: date-time */
            lastUpdatedAt: string | null;
            name: string;
            publishedRouteCount: number;
        };
        Error: {
            error: {
                /** @example conflict */
                code: string;
                details?: {
                    [key: string]: unknown;
                };
                message: string;
            };
        };
        KnowledgeSpace: {
            code: string;
            description: string;
            /** Format: uuid */
            id: string;
            name: string;
        };
        LearningPathDetail: components["schemas"]["LearningPathSummary"] & {
            alternatives: {
                goalCodes: string[];
                /** Format: uuid */
                pathId: string;
                rationale: string;
                /** @enum {string} */
                relationship: "substitutable" | "complementary";
                slug: string;
                title: string;
            }[];
            blocks: {
                concepts: {
                    concept: {
                        /** Format: uuid */
                        id: string;
                        name: string;
                        slug: string;
                        type: {
                            code: string;
                            label: string;
                        } | null;
                    };
                    /** @description Por que ESTE concepto en ESTA ruta. Es lo unico del enlace que pertenece a la ruta: la ficha del concepto la comparten todas las que lo estudien, asi que aqui va el encuadre y no una segunda explicacion. */
                    context: string;
                    /** Format: uuid */
                    id: string;
                    /** @description Orden dentro del bloque. */
                    position: number;
                    /** @description false = se puede saltar sin perder el hilo de la ruta. */
                    required: boolean;
                    /** @enum {string} */
                    role: "primary" | "support";
                }[];
                /** Format: uuid */
                id: string;
                /** @description Introduccion editorial breve: por que toca abrir estos conceptos ahora. No explica el concepto ni sustituye su ficha. */
                intro: string;
                position: number;
                title: string;
            }[];
            coverage: {
                complete: boolean;
                outcomeConceptCount: number;
                routeConceptCount: number;
            };
            edges: {
                /** Format: uuid */
                id: string;
                /** @enum {string} */
                kind: "sequence" | "prerequisite" | "alternative";
                label: string;
                required: boolean;
                /** Format: uuid */
                sourceItemId: string;
                /** Format: uuid */
                targetItemId: string;
            }[];
            objectives: {
                code: string;
                concepts: {
                    /** Format: uuid */
                    id: string;
                    name: string;
                    slug: string;
                }[];
                description: string;
                /** Format: uuid */
                id: string;
                position: number;
                title: string;
            }[];
            outcomes: {
                /** Format: uuid */
                id: string;
                name: string;
                /** @enum {string} */
                proficiency: "awareness" | "understanding" | "application" | "mastery";
                slug: string;
            }[];
            prerequisiteConcepts: {
                /** Format: uuid */
                id: string;
                name: string;
                required: boolean;
                slug: string;
            }[];
            selection: {
                goalCodes: string[];
                priority: number;
            };
            totalBlocks: number;
            totalConcepts: number;
        };
        LearningPathSummary: {
            blockCount: number;
            /** Format: date-time */
            createdAt: string;
            createdBy: {
                id: string;
                username: string;
            };
            description: string;
            /** @enum {string} */
            difficulty: "beginner" | "intermediate" | "advanced";
            domain: {
                code: string;
                name: string;
            };
            estimatedMinutes: number;
            /** Format: uuid */
            id: string;
            learningOutcome: string;
            prerequisites: string[];
            slug: string;
            /** @enum {string} */
            status: "draft" | "published";
            title: string;
            /** @enum {string} */
            type: "fundamentals" | "main" | "specialized" | "cross-cutting" | "practical-architectural";
            /** Format: date-time */
            updatedAt: string;
        };
        Proposal: {
            author: {
                id: string;
                username: string;
            };
            /** Format: uuid */
            baseVersionId: string | null;
            canEditPayload: boolean;
            canMerge: boolean;
            canRebase: boolean;
            canReview: boolean;
            /**
             * @description Locale de contenido editado; independiente del locale de interfaz.
             * @enum {string}
             */
            contentLocale: "es" | "en";
            /** Format: date-time */
            createdAt: string;
            diff: {
                changes: {
                    after: (string | string[]) | null;
                    before: (string | string[]) | null;
                    field: string;
                    label: string;
                    relation?: {
                        afterTypeCode: string | null;
                        beforeTypeCode: string | null;
                        sourceSlug: string;
                        targetSlug: string;
                    };
                }[];
                summary: string;
            };
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            kind: "create_concept" | "edit_concept" | "deprecate_concept" | "create_relation" | "edit_relation" | "deprecate_relation" | "create_path" | "edit_path";
            /** @description Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni tras el merge; el estado vigente vive en concept_head -> concept_version. */
            payload: unknown;
            reviews: {
                comment: string | null;
                /** Format: date-time */
                createdAt: string;
                /** @enum {string} */
                decision: "approve" | "request_changes" | "reject";
                /** Format: uuid */
                id: string;
                reviewer: {
                    /** Format: uuid */
                    id: string;
                    username: string;
                };
            }[];
            /** @enum {string} */
            status: "open" | "validating" | "changes_requested" | "approved" | "rejected" | "merged";
            /** Format: uuid */
            targetConceptId: string | null;
            targetConceptSlug: string | null;
            /** Format: uuid */
            targetPathId: string | null;
            /** Format: uuid */
            targetRelationId: string | null;
            /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
            validationReport: {
                /** Format: date-time */
                checkedAt: string;
                errorCount: number;
                ok: boolean;
                rulesRun: string[];
                violations: {
                    context?: {
                        [key: string]: unknown;
                    };
                    message: string;
                    rule: string;
                    /** @enum {string} */
                    severity: "error" | "warning";
                }[];
                warningCount: number;
            } | null;
            versionState: {
                /** Format: uuid */
                baseVersionId: string | null;
                baseVersionNum: number | null;
                /** Format: uuid */
                currentVersionId: string | null;
                currentVersionNum: number | null;
                isStale: boolean;
            };
        };
        RelationSummary: {
            /** Format: uuid */
            id: string;
            source: {
                /** Format: uuid */
                id: string;
                name: string;
                slug: string;
                /** @enum {string} */
                status: "published" | "deprecated";
            };
            /** @enum {string} */
            status: "published" | "deprecated";
            target: {
                /** Format: uuid */
                id: string;
                name: string;
                slug: string;
                /** @enum {string} */
                status: "published" | "deprecated";
            };
            type: {
                code: string;
                label: string;
            };
            /** Format: uuid */
            versionId: string;
            versionNum: number;
        };
        /** @description Un tipo de relacion con su politica y su SEMANTICA (0028). La semantica vive en la fila y no en el codigo del cliente: es lo que permite agrupar las conexiones de una ficha y filtrar el mapa por perspectiva sin que ningun componente tenga su propia tabla de codigos. */
        RelationType: {
            active: boolean;
            allowCycles: boolean;
            /** @enum {string} */
            cardinality: "one-to-one" | "one-to-many" | "many-to-many";
            code: string;
            description: string;
            /**
             * @description Hacia donde apunta la PROFUNDIDAD, no la arista. forward = el origen se apoya en el destino; backward lo dice al reves (es lo que hacen las inversas); peer = ninguno es mas fundamental. Solo se materializa una direccion de cada par, asi que recorrer dependencias exige seguir las forward hacia adelante y las backward hacia atras.
             * @enum {string}
             */
            direction: "forward" | "backward" | "peer" | "neutral";
            /** @description Menor va antes. */
            displayPriority: number;
            /** @description Categoria semantica extensible usada para agrupar y visualizar. */
            group: string;
            /** Format: uuid */
            id: string;
            inDependencies: boolean;
            inLearning: boolean;
            inSimilarity: boolean;
            inverseCode: string | null;
            isSymmetric: boolean;
            isTransitive: boolean;
            /** @description Espacio que define este vocabulario. */
            knowledgeSpace: string;
            label: string;
            /** @description Peso en distancias y afinidad, en (0, 1]. */
            weight: number;
        };
        /** @description Analisis derivado de una ruta. COMPLEMENTA la estructura editorial: no la reordena, no le anade conceptos y no sustituye lo que decidio una persona. Responde null si la ruta existe pero no tiene bloques. */
        RouteInsight: {
            /** @description Los que sostienen la ruta: mas conectados con el resto de SU ruta. */
            coreConcepts: {
                blocks: number[];
                concept: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                };
                internalDegree: number;
                role: string;
            }[];
            coverage: {
                catalogConcepts: number;
                concepts: number;
                foundations: number;
                internalEdges: number;
                outboundEdges: number;
                share: number;
            };
            /** @description Lo que la ruta da por sabido y no abre en ningun bloque. */
            missingPrerequisites: {
                concept: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                };
                neededBy: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                }[];
            }[];
            nextConcepts: {
                buildsOn: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                }[];
                concept: {
                    /** Format: uuid */
                    id: string;
                    kind: string | null;
                    name: string;
                    slug: string;
                    /** @enum {string} */
                    status: "published" | "deprecated";
                };
            }[];
            placement: {
                domain: {
                    code: string;
                    name: string;
                };
                space: {
                    code: string;
                    name: string;
                };
            };
            /** @description Otras rutas EDITORIALES que comparten conceptos con esta. */
            relatedRoutes: {
                domain: {
                    code: string;
                    name: string;
                };
                sharedConcepts: number;
                slug: string;
                /** @enum {string} */
                status: "draft" | "published";
                title: string;
            }[];
            revision: string;
            route: {
                /** Format: uuid */
                id: string;
                slug: string;
                title: string;
            };
        };
        /** @description Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge. */
        ValidationReport: {
            /** Format: date-time */
            checkedAt: string;
            errorCount: number;
            ok: boolean;
            rulesRun: string[];
            violations: {
                context?: {
                    [key: string]: unknown;
                };
                message: string;
                rule: string;
                /** @enum {string} */
                severity: "error" | "warning";
            }[];
            warningCount: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
