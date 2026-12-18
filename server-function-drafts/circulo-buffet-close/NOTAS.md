# NOTAS — Método de conexión TLS de una Bolt Edge Function a esta Supabase con rol dedicado

Alcance: documento de auditoría. No se ejecutó SQL, no se desplegó nada, no se
modificaron archivos de app, migraciones, configuración ni cuentas. Fecha: 2026-12-18.

## 1. Objetivo

Documentar el método por el cual una única edge function (`circulo-buffet-close`)
podría conectarse por TLS a esta misma base de datos Supabase usando un DSN de un
rol Postgres dedicado de solo lectura, sin usar claves `anon`, `authenticated` ni
`service_role` en ningún punto.

## 2. Variable de conexión en el runtime

- Bolt documenta que las funciones del servidor reciben, pre-populadas por la
  plataforma, al menos cuatro variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_DB_URL` (la última es un DSN de
  Postgres). En el código de la función se leería con
  `Deno.env.get("SUPABASE_DB_URL")`, sin imprimir su valor nunca.
- **No verificable en este momento (declarado):** el sandbox de shell de este
  proyecto NO recibe esas variables (verificado: no existe archivo `.env` y
  `printenv` no muestra ninguna variable `SUPABASE_*`), y como no hay ninguna
  función desplegada aún, tampoco hay logs de runtime que consultar. La presencia
  efectiva de `SUPABASE_DB_URL` en el runtime solo es comprobable al momento de
  ejecutar una función (por ejemplo, un chequeo "¿está definida?" que responda
  sí/no sin revelar el valor). Hasta entonces, su existencia queda como
  documentación de Bolt, no como hecho verificado.
- Nota: la ausencia en el sandbox de shell no contradice la documentación; son
  entornos distintos. Pero la distinción importa: lo que no se puede observar
  hoy no debe tratarse como garantizado.

## 3. Sustitución del usuario del DSN por un rol dedicado

- El DSN tiene la forma `postgresql://usuario:contraseña@host:puerto/bd`.
  Es mecánicamente posible, dentro del código de la función, tomar la URL base
  (`host:puerto/bd` y parámetros) y reemplazar el segmento `usuario:contraseña`
  por `circulo_readonly:<contraseña_del_rol>`. Nada del DSN se imprime ni se
  persiste: la transformación ocurre en memoria en cada invocación.
- Condiciones para que funcione (todas pendientes de aprobación, hoy bloqueadas
  porque implican ejecutar SQL):
  1. Crear el rol con `LOGIN` y contraseña: `CREATE ROLE circulo_readonly LOGIN
     PASSWORD '...'`. Bolt prohíbe poner contraseñas en migraciones, por lo que
     la creación con contraseña debería hacerse por SQL puntual aprobado y el
     valor guardarce como secreto de la función (Secrets), nunca en código.
  2. Otorgar el mínimo: `GRANT USAGE ON SCHEMA public TO circulo_readonly;` y
     `GRANT SELECT (created_at, total) ON public.sales TO circulo_readonly;`
     (solo esas dos columnas). RLS de `sales` sigue activo y aplica igual.
  3. No se tocan roles, permisos ni políticas existentes.
- **Advertencia del pooler (no verificable sin prueba):** las edge functions
  corren en un entorno sin IPv4 directa a la base; la práctica documentada de
  Supabase es conectar por el pooler (host `pooler.supabase.com`, modo sesión).
  Si `SUPABASE_DB_URL` apunta al pooler, el reemplazo de credenciales mantiene
  el pooler y funciona igual; pero este comportamiento concreto de Bolt-managed
  no es observable desde aquí y debe probarse al implementar.

## 4. TLS

- Supabase exige TLS en conexiones externas. Con el cliente
  `npm:postgres` (o `node:pg`), se habilita con `ssl: "require"` en las opciones
  o con `?sslmode=require` al final del DSN reconstruido. No se desactiva
  verificación por defecto; si la cadena de certificados falla, el error se
  reporta genérico y no se reintenta con TLS relajado.

## 5. Autenticación propia de la función sin claves generales

- Sí es admisible que la función tenga autenticación exclusivamente propia, sin
  usar ninguna clave general de Supabase:
  - En `supabase/config.toml`: `verify_jwt = false` para esta función (si fuera
    `true`, Apps Script necesitaría un JWT de Supabase, típicamente con la clave
    anon: justo lo que se quiere evitar).
  - Control de acceso dentro de la función: encabezado `x-api-key` comparado
    contra el secreto propio `CIRCULO_BUFFET_CLOSE_KEY` (leído con
    `Deno.env.get`). Sin encabezado, con valor incorrecto, o si el secreto no
    está definido: responder 401 de inmediato, antes de cualquier conexión o
    consulta a la base. Denegación por defecto.
  - Conexión a la base: únicamente por el DSN del rol dedicado
    (`circulo_readonly`). Ni `SUPABASE_ANON_KEY` ni
    `SUPABASE_SERVICE_ROLE_KEY` aparecen en el código de esta función.
- Contrapartida declarada: con `verify_jwt = false`, la única puerta es el
  secreto propio. Si el secreto se filtra, cualquiera que lo tenga podría llamar
  la función; la mitigación es la rotación manual (regenerar en Secrets y
  actualizar el Script Properties de Apps Script), ya aceptada por el dueño.

## 6. Resumen de verificables vs no verificables

| Punto | Estado |
| --- | --- |
| `SUPABASE_DB_URL` existe en el runtime de funciones | Documentado por Bolt, NO verificable sin desplegar |
| Reemplazo de credenciales del DSN por rol dedicado | Viable mecánicamente; requiere rol creado (SQL pendiente) |
| Pooler + TLS con credenciales sustituidas | Plausible según docs de Supabase, NO verificable sin prueba |
| Auth propia (`x-api-key` + secreto, `verify_jwt = false`) | Admisible; no requiere claves generales |
| Creación del rol sin ejecutar SQL hoy | IMPOSIBLE: bloqueado por orden del dueño |

## 7. Bloqueos declarados antes de implementar

1. El rol `circulo_readonly` no existe y su creación requiere ejecutar SQL
   (hoy prohibido). Sin ese rol, no hay DSN dedicado posible.
2. La existencia de `SUPABASE_DB_URL` en el runtime no puede confirmarse sin
   desplegar (hoy prohibido).
3. Nada de esto se ejecutará hasta que el dueño apruebe explícitamente (a) crear
   el rol con contraseña vía SQL puntual, y (b) publicar la función.
