# Traspaso del 19-12-2026, tarde (PC A)

## Para empezar

Hechas las tres tareas de `docs/pagos-cita-y-contacto.md`, en tres commits
(`fd112017` Pagos, `d100e9d7` cita del reparto, `7635f210` Contacto). Sin
migración ni variables nuevas. **Falta desplegarlas y verlas en el navegador.**
El servidor sigue en `2b2d6efb`.

### Pendiente

1. Desplegar (lo lanza el usuario) y ver en el navegador: la zona Pagos de la
   mesa, la cita en Procesión y en el aviso de la cita, y la ventana de
   Contacto (escritorio y móvil).
2. Del 18-12, siguen igual: ver la Tesorería simplificada y «Ver quién viene»;
   el saldo de partida de caja y banco (ver `traspaso-2026-12-18.md`).

## Lo que no está en el código

- La cuota del año sin recibo en el área: tomada la **opción A** (una línea
  «Cuota de hermano 2027: 25,00 €, se paga en la mesa»), la recomendada, con
  el «adelante con todo» del usuario. Si prefiere la B (estado «Falta la
  cuota»), es cambiar `estadoDe` en `ProcesionPage.tsx`.
- Decisiones de los agentes que conviene que vea el usuario:
  - «Cambiar de día» sigue con la solicitud pagada; solo se quita «Cancelar».
  - En Procesión, «Cambiar de día» y «Cancelar» van en una línea bajo la
    ficha, no a la derecha (el mismo componente que en Avisos).
  - «Contacto» del área solo sale si los datos del Grupo traen correo de
    Secretaría, como cuando era `mailto:`.
  - Una cuenta de custodia escribe sin Reply-To, y el correo lo dice.
