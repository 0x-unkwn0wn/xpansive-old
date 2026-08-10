-- El área histórica `cs` era un cajón de sastre. Las identidades y versiones de
-- ruta se conservan; solo cambia el área editorial que las organiza.
UPDATE learning_path lp SET domain_id = target.id
FROM domain target
WHERE (lp.slug, target.code) IN (
  ('fundamentos-redes', 'computer-systems'),
  ('viaje-de-un-paquete', 'computer-systems'),
  ('de-url-a-respuesta', 'backend'),
  ('web-moderna-y-confianza', 'backend'),
  ('como-funciona-un-contenedor', 'devops'),
  ('de-dockerfile-a-aplicacion', 'devops'),
  ('como-funciona-git', 'software'),
  ('de-python-a-proceso', 'programming-languages')
);

COMMENT ON TABLE learning_path IS
  'Identidad estable de una ruta editorial. Las rutas históricas de cs se redistribuyeron en 0048 sin cambiar identidad, slug ni versiones.';
