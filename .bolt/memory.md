# Project memory

## Product intent & audience

- Círculo (Buffet): pequeña app sobre Supabase + Vite React; el dueño necesita un reporte diario de ventas consumido por un Apps Script privado.
- Caso concreto: endpoint aislado `circulo-buffet-close` que recibe `dia=YYYY-MM-DD` (zona Buenos Aires) y devuelve solo `{ fecha, cantidad, total_ars }` desde `public.sales` (count + sum). Valores ya validados: 2026-12-16 = 15 / $260500; 2026-12-17 = 13 / $560500.
- Público: dueño/administrador; sin exposición de datos personales.

## Brand personality & voice

- Comunicación prudente y "solo plan primero": el dueño exige declarar bloqueos y condiciones no garantizables antes de ejecutar cualquier acción.

## Visual design & UX direction

- No aplica aún; no se modificó la app existente. Credenciales solo en Script Properties de Apps Script o Secrets de Supabase, nunca en código fuente ni en pantalla.

## Decisions, constraints & rationale

- Modo solo-plan autorizado: sin ejecutar SQL, sin despliegues, sin editar archivos de app/migraciones/configuración/cuentas; gasto limitado al saldo incluido del plan.
- Verificado: no hay funciones desplegadas, migraciones pendientes ni carpeta `supabase/functions`; publicar la función nueva no arrastraría nada extra.
- `public.sales.created_at` es `timestamptz`: filtrado por día porteño `[00:00, 00:00 siguiente)` directo y confiable.
- RLS de `sales` activo pero con políticas abiertas para `anon`/`authenticated`; el aislamiento del endpoint debe venir de autenticación propia de la función, no de políticas existentes.
- Autenticación propia admisible: `verify_jwt = false` para esta función + token exclusivo por encabezado `x-api-key` comparado contra secreto de función (401 inmediato antes de conectar a la base). Sin uso de claves anon/authenticated/service_role, por orden del dueño. Riesgo declarado: la única puerta es ese secreto; mitigable con rotación manual ya aceptada.
- DSN/rol dedicado: Bolt documenta que el runtime de funciones recibe `SUPABASE_DB_URL` (DSN Postgres), leíble con `Deno.env.get`. **No verificable en Bolt-managed**: el sandbox no expone variables de conexión ni `.env`, y sin funciones desplegadas no hay logs; solo comprobable al ejecutar (chequeo sí/no, nunca el valor).
- Sustitución de usuario por rol `circulo_readonly` en memoria (manteniendo host/pooler/TLS `sslmode=require`) es mecánicamente posible, pero el rol no existe y crearlo requiere SQL, hoy prohibido. Comportamiento del pooler con credenciales sustituidas: requiere prueba al implementar.
- Borrador creado: `server-function-drafts/circulo-buffet-close/NOTAS.md` (método documentado). Desarrollo primero en `server-function-drafts/` para auditoría; publicar solo esa función tras aprobación.
- Supabase no permite conectar una edge function a otra base; rol dedicado de solo lectura con `GRANT SELECT (created_at, total) ON public.sales` requiere migración y quedó como opción pendiente de aprobación, no requisito.
- Restricciones del dueño: no mover/reiniciar la base, no activar extensiones, no modificar permisos existentes, no tocar cajeros ni datos.
- Secretos solo en Secrets de Supabase y Script Properties de Apps Script; rotación manual aceptada.

## Open questions & assumptions

- Pendiente del dueño: ¿incluir el rol dedicado de solo lectura (requiere migración + SQL) o bastar con el aislamiento por autenticación de la función?
- Pendiente: confirmar que `{ fecha, cantidad, total_ars }` no necesita campos adicionales.
- Pendiente: verificar en ejecución real que `SUPABASE_DB_URL` existe en el runtime de funciones (no comprobable desde el sandbox).
- Supuesto: el consumo de la edge function cabe en la cuota incluida del plan (no verificable contra facturación desde aquí).