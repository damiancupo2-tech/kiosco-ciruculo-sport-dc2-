# Project memory

## Product intent & audience

- Círculo (Buffet): pequeña app sobre Supabase + Vite React; el dueño necesita un reporte diario de ventas consumido por un Apps Script privado.
- Caso concreto: endpoint aislado `circulo-buffet-close` que recibe `dia=YYYY-MM-DD` (zona Buenos Aires) y devuelve solo `{ fecha, cantidad, total_ars }` desde `public.sales` (count + sum). Valores ya validados: 2026-12-16 = 15 / $260500; 2026-12-17 = 13 / $560500.
- Público: dueño/administrador; sin exposición de datos personales.

## Brand personality & voice

- Comunicación prudente y "solo plan primero": el dueño exige declarar bloqueos y condiciones no garantizables antes de ejecutar cualquier acción.

## Visual design & UX direction

- No aplica aún; no se modificó la app existente. Cualquier credencial debe vivir en Script Properties de Apps Script o Secrets de Supabase, nunca en código fuente ni en pantalla.

## Decisions, constraints & rationale

- Modo solo-plan autorizado: sin escribir archivos, sin ejecutar SQL, sin despliegues; gasto limitado al saldo incluido del plan.
- Verificado: no hay funciones desplegadas ni migraciones pendientes ni carpeta `supabase/functions`; no se desplegaría nada extra junto a la función nueva (condición de bloqueo satisfecha).
- `public.sales.created_at` es `timestamptz`: filtrado por día porteño `[00:00, 00:00 siguiente)` directo y confiable.
- RLS de `sales` activo pero con políticas abiertas para `anon`/`authenticated` (requerido por la app); el aislamiento del endpoint debe venir de autenticación propia de la función, no de políticas existentes.
- Autenticación en dos capas: token exclusivo por encabezado `x-api-key` (comparado contra secreto de función, p. ej. `CIRCULO_BUFFET_CLOSE_KEY`) + `verify_jwt = true` en `config.toml`. Denegar por defecto (401) antes de cualquier consulta.
- Borrador primero: desarrollar en `server-function-drafts/circulo-buffet-close/index.ts` (fuera de `supabase/functions`) para auditoría; publicar solo esa función tras aprobación.
- No usar clave service_role/admin en Apps Script; secretos solo en Secrets de Supabase y Script Properties. Rotación manual (regenerar valor) es aceptada por el dueño.
- Restricciones del dueño: no mover/reiniciar la base, no activar extensiones, no modificar permisos existentes.
- Supabase no permite conectar una edge function a otra base; un rol dedicado de solo lectura (`circulo_readonly` con `GRANT SELECT (created_at, total) ON public.sales`) requiere migración nueva y quedó como opción pendiente de aprobación, no como requisito.

## Open questions & assumptions

- Pendiente de confirmación del dueño: ¿incluir el rol dedicado de solo lectura (requiere migración) o bastar con el aislamiento por autenticación de la función?
- Pendiente: confirmar que la salida `{ fecha, cantidad, total_ars }` no necesita campos adicionales.
- Supuesto: el consumo de la edge function cabe en la cuota incluida del plan (no verificable contra facturación desde aquí).