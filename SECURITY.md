# Política de seguridad

## Reportar una vulnerabilidad

No abras un issue, discusión ni Pull Request público con detalles explotables. Usa el formulario **Report a vulnerability** de la pestaña **Security** del repositorio para crear un GitHub Security Advisory privado:

<https://github.com/0x-unkwn0wn/xpansive/security/advisories/new>

Ese mecanismo permite colaborar de forma privada con el maintainer. Si el formulario no está habilitado, el propietario debe activar **Private vulnerability reporting** en la configuración de seguridad del repositorio antes de anunciar otro canal. El repositorio no publica actualmente un correo de seguridad verificable, por lo que esta política no inventa uno.

Incluye descripción, impacto, versión o commit afectado, prerrequisitos, reproducción mínima y mitigación sugerida si la conoces. Evita adjuntar datos reales, secretos o material de terceros.

## Qué debe reportarse en privado

- Bypass de autenticación, sesión, roles o autorización.
- Secuestro o fijación de sesiones, recuperación de tokens o debilidades de contraseñas.
- Exposición o modificación no autorizada de datos, contenido, propuestas o auditoría.
- Inyección SQL, comandos, HTML/script, rutas o cabeceras.
- Acceso a secretos, claves de proveedores o infraestructura.
- Configuración de proxy, Docker, CI/CD o runner que permita acceso o ejecución indebidos.
- Bypass de validación o merge que publique un estado incoherente.
- Traversal o escritura fuera de `CONTENT_DIR`.
- Denegación de servicio reproducible con impacto significativo.

Los errores sin impacto de seguridad y las mejoras de hardening no sensibles pueden abrirse como issues normales.

## Divulgación

Da tiempo al maintainer para investigar y coordinar una corrección antes de divulgar. No se promete un SLA que el proyecto no haya establecido. El alcance, versiones afectadas y publicación del advisory se acordarán según el caso.
