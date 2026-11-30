# GesNoc

Gestión nocturna para locales con varios ambientes: turnos, pedidos que llegan solos a la barra o a
la cocina, cobro, caja, puerta, sorteo y carta por código QR. Proyecto Capstone (Portafolio de Título)
de Ingeniería en Informática, Duoc UC, sede San Andrés de Concepción, 2026.

- **Sistema publicado:** https://gesnoc-production.up.railway.app
- **Integrante:** Miguel Gatica Díaz.

## Dónde está cada cosa

El repositorio sigue la estructura de entrega de la Fase 2:

```
Fase 2/
├── Evidencias individuales/      diario de reflexión 2.1 y autoevaluación 2.2
├── Evidencias grupales/          guía 2.4 de avance y guía 2.6, el informe final
└── Evidencias proyecto/
    ├── Presentación Proyecto.pptx
    ├── Evidencias de documentación/   informe de avance, backlog, decisiones, esquemas y figuras
    └── Evidencias de sistema/         pruebas y capturas
        ├── Aplicación/               el código de GesNoc, con sus pruebas
        └── Base de datos/            el modelo físico y el diagrama de la base
```

| Carpeta | Contenido |
|-|-|
| [Aplicación](<Fase 2/Evidencias proyecto/Evidencias de sistema/Aplicación/>) | El código de la aplicación (Next.js, PostgreSQL 17 y Docker), con sus pruebas y migraciones |
| [Base de datos](<Fase 2/Evidencias proyecto/Evidencias de sistema/Base de datos/>) | El modelo físico (DDL) y el diagrama hecho en pgAdmin desde la base real |
| [Evidencias de sistema](<Fase 2/Evidencias proyecto/Evidencias de sistema/>) | Cómo correrlo, el informe de pruebas y las capturas |
| [Evidencias de documentación](<Fase 2/Evidencias proyecto/Evidencias de documentación/>) | El informe de avance, el backlog, las decisiones y los esquemas de arquitectura, y las figuras en alta resolución |
| [.github/workflows](.github/workflows/) | La integración continua |
