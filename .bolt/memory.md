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

- Modo solo-plan autorizado: sin ejecutar SQL, sin despliegues no autorizados, sin editar archivos de app/migraciones/configuración/cuentas; gasto limitado al saldo incluido del plan.
- Verificado: no había funciones desplegadas ni migraciones pendientes al inicio; publicar la función nueva no arrastraría nada extra.
- `public.sales.created_at` es `timestamptz`: filtrado por día porteño `[00:00, 00:00 siguiente)` directo y confiable.
- RLS de `sales` activo pero con políticas abiertas para `anon`/`authenticated`; el aislamiento del endpoint debe venir de autenticación propia de la función, no de políticas existentes.
- Autenticación propia admisible: `verify_jwt = false` para esta función + token exclusivo por encabezado `x-api-key` comparado contra secreto de función (401 inmediato antes de conectar a la base). Sin uso de claves anon/authenticated/service_role, por orden del dueño. Riesgo declarado: la única puerta es ese secreto; mitigable con rotación manual ya aceptada.
- DSN/rol dedicado: Bolt documenta `SUPABASE_DB_URL` en el runtime de funciones, leíble con `Deno.env.get`. No verificable en Bolt-managed (sandbox no expone variables ni logs); solo comprobable al ejecutar (chequeo sí/no, nunca el valor).
- Sustitución de usuario por rol `circulo_readonly` en memoria es mecánicamente posible, pero el rol no existe y crearlo requiere SQL, hoy prohibido.
- Borrador en `server-function-drafts/circulo-buffet-close/NOTAS.md`; desarrollo primero en `server-function-drafts/` para auditoría, publicar solo la función aprobada.
- Restricciones del dueño: no mover/reiniciar la base, no activar extensiones, no modificar permisos existentes, no tocar cajeros ni datos.
- **Hallazgo del mecanismo de deploy** (inferido de evidencia, no confirmado internamente): el deploy de una función falla con "Nothing to deploy" si el único cambio fue una edición manual del dueño fuera del agente (ej. comentario en `index.ts` de `circulo-buffet-agent`); la detección de cambios parece requerir que el propio agente guarde la modificación con sus herramientas de edición en el mismo turno. Alternativa de verificación: panel de Server Functions en la UI de Bolt (inaccesible desde el agente).
- Estado actual: `circulo-buffet-close` sigue sin publicarse (endpoint 404); código funcional intacto tras el intento de deploy.

## Open questions & assumptions

- Pendiente del dueño: ¿incluir el rol dedicado de solo lectura (requiere migración + SQL) o bastar con el aislamiento por autenticación de la función?
- Pendiente: confirmar que `{ fecha, cantidad, total_ars }` no necesita campos adicionales.
- Pendiente: verificar en ejecución real que `SUPABASE_DB_URL` existe en el runtime de funciones.
- Pendiente: desbloquear el deploy — opción propuesta: que el agente haga un cambio mínimo no funcional (comentario) con su herramienta de edición y deploye en el mismo turno, previa autorización del dueño.
- Supuesto: el consumo de la edge function cabe en la cuota incluida del plan (no verificable desde aquí).