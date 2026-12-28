# Project memory

## Product intent & audience

- Círculo (Buffet): pequeña app sobre Supabase + Vite React; el dueño necesita un reporte diario de ventas consumido por un Apps Script privado.
- Endpoint aislado `circulo-buffet-agent` que recibe `dia=YYYY-MM-DD` (zona Buenos Aires) y devuelve `{ fecha, cantidad, total_ars }` desde `public.sales` (count + sum). Valores ya validados: 2026-12-16 = 15 / $260500; 2026-12-17 = 13 / $560500.
- Público: dueño/administrador; sin exposición de datos personales.

## Brand personality & voice

- Comunicación prudente y "solo plan primero": el dueño exige declarar bloqueos y condiciones no garantizables antes de ejecutar cualquier acción.

## Visual design & UX direction

- No aplica aún; no se modificó la app existente. Credenciales solo en Script Properties de Apps Script o Secrets de Supabase, nunca en código fuente ni en pantalla.

## Decisions, constraints & rationale

- `public.sales.created_at` es `timestamptz`: filtrado por día porteño `[00:00, 00:00 siguiente)` directo y confiable.
- RLS de `sales` activo pero con políticas abiertas para `anon`/`authenticated`; el aislamiento viene de autenticación propia de la función, no de políticas existentes.
- Autenticación de la función: `verify_jwt = false` + token exclusivo por encabezado `x-api-key` comparado contra secreto de función (401 inmediato antes de conectar a la base). Sin claves anon/authenticated/service_role, por orden del dueño. Riesgo declarado y aceptado: la única puerta es ese secreto, mitigable con rotación manual.
- Confirmado que el rol dedicado `circulo_readonly` no es necesario por ahora; el aislamiento por autenticación de la función es suficiente para el dueño.
- Restricciones del dueño: no mover/reiniciar la base, no activar extensiones, no modificar permisos existentes, no tocar cajeros ni datos; gasto limitado al saldo incluido del plan.
- **Mecanismo de deploy confirmado por evidencia**: el deploy falla con "Nothing to deploy" si el único cambio fue una edición manual fuera del agente; funciona cuando el agente guarda la modificación con su herramienta de edición en el mismo turno. Caso exitoso: comentario `// deploy revision` añadido por el agente + `deploy_edge_functions` en el mismo turno.
- **Estado actual**: `circulo-buffet-agent` desplegado y público en `https://scgncykiterarqzuqrau.supabase.co/functions/v1/circulo-buffet-agent`; sin credenciales responde 401 (comportamiento esperado, denegación por defecto). Base, tablas, datos, permisos y frontend intactos.
- Llamada esperada desde Apps Script: GET a la URL con `x-api-key` (valor guardado en Script Properties, nunca mostrado) y parámetro `dia=YYYY-MM-DD`.

## Open questions & assumptions

- Pendiente: confirmar que `{ fecha, cantidad, total_ars }` no necesita campos adicionales.
- Pendiente: prueba end-to-end real desde el Apps Script del dueño con el secreto correcto (solo el dueño puede hacerlo).
- Supuesto: el consumo de la edge function cabe en la cuota incluida del plan (no verificable desde aquí).