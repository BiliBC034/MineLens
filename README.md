# MineLens

Guarda cada captura de Minecraft Java con sus coordenadas y lo que sale en ella, y te la enseña en el ordenador, en el móvil y en la web.

- **Web:** https://minelens-f3d7d.web.app
- **Instaladores:** en [Releases](../../releases) (Windows, Mac con Apple Silicon, Linux y Android)

## Cómo funciona

1. La app se queda en la bandeja del sistema y detecta cuándo se abre Minecraft, con cualquier launcher.
2. Al pulsar F2 lee la captura nueva:
   - **Coordenadas:** si F3 está abierto, lee XYZ, dimensión, orientación, bioma y versión comparando la letra del juego píxel a píxel. No usa IA, así que no se inventa números.
   - **Lo que se ve:** [Jeff](https://github.com/firelex/jeff), un modelo abierto de decisiones, elige entre opciones cerradas (escena, cielo, dimensión, entorno, agua) y calla cuando no está seguro. Qwen3.5-0.8B escribe una frase.
   - **Mundo o servidor:** lo saca del registro del propio juego.
3. Sube a tu cuenta una copia comprimida. El PNG original nunca se mueve ni se borra.

La IA se ejecuta en tu ordenador con [llama.cpp](https://github.com/ggml-org/llama.cpp). La primera vez descarga 1,9 GB de modelos.

## El código

| Carpeta | Qué hay |
|---|---|
| `packages/core` | Lector de F3, catálogo de decisiones y tipos compartidos |
| `apps/desktop` | App de escritorio (Electron): detecta el juego, ejecuta la IA y sincroniza |
| `apps/ui` | Interfaz (Svelte), la misma en web, móvil y escritorio |
| `apps/mobile` | App de Android (Capacitor) |
| `firestore.rules` | Quién puede leer y escribir: cada cuenta, solo lo suyo |

```bash
npm install
npm run desktop      # abre la app de escritorio
npm test             # tests
npm run test:rules   # reglas y sincronización contra los emuladores (necesita firebase-tools y Java 21)
npm run dist         # instalador para este sistema
```

Para cambiar lo que Jeff decide, edita `packages/core/src/catalog.ts`.

## Publicar

- Cada push a `main` pasa los tests y publica la web y las reglas.
- Una etiqueta genera los instaladores y la release:

```bash
git tag v0.2.0 && git push origin v0.2.0
```

El despliegue no usa claves guardadas: Google Cloud confía en la identidad de este repositorio (Workload Identity Federation) y solo para la rama `main`. La clave que firma la app de Android está en los secretos `ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`. Sin ella no se pueden publicar actualizaciones que se instalen encima, así que guarda una copia.

## Límites

- Usa el plan gratuito de Firebase. Cloud Storage exige tarjeta, así que las imágenes van en Firestore, comprimidas: 1 GB da para unas 4000 capturas (unos 225 KB cada una, medido con capturas de 1920×1200).
- La IA no funciona en Mac con procesador Intel.
- Los instaladores no están firmados con certificados de pago, así que Windows y macOS avisan la primera vez.

## Licencias de terceros

Jeff y Qwen3.5: Apache 2.0. llama.cpp: MIT. VT323 y Schibsted Grotesk: OFL. MineLens no está afiliado a Mojang ni a Microsoft.
