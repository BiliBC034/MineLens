# MineLens

Guarda cada captura de Minecraft Java con sus coordenadas, reconoce la estructura que sale en ella y la clava en un mapa. En el ordenador, en el móvil y en la web, en español y en inglés.

**[Web y descargas](https://minelens-f3d7d.web.app)** · [Todas las versiones](../../releases)

*MineLens files every Minecraft Java screenshot with its coordinates, recognises the structure in it and pins it on a map. Available in English and Spanish.*

## Cómo funciona

1. La app se queda en la bandeja del sistema y detecta cuándo se abre Minecraft, con cualquier launcher.
2. Al pulsar F2 lee la captura nueva:
   - **Coordenadas:** con F3 abierto, lee XYZ, dimensión, orientación, bioma y versión comparando la letra del juego píxel a píxel. No usa IA, así que no se inventa números. Entiende el F3 clásico y el de paneles de la 26.4.
   - **Mundo:** lo saca del registro del juego. En tus mundos lee también la seed; en un servidor la escribes tú.
   - **Estructura:** [Intern-Decision-2B](https://huggingface.co/internlm/Intern-Decision-2B), un modelo abierto de decisiones, elige entre las 27 del catálogo. Si hay seed, se combina con los sitios donde el juego puede haber generado cada una.
   - **Descripción (opcional):** Qwen3.5-0.8B escribe una frase. Se puede desactivar en los ajustes y borrar su modelo.
3. Sube a tu cuenta una copia comprimida. El PNG original nunca se mueve ni se borra.

La IA se ejecuta en tu ordenador con [llama.cpp](https://github.com/ggml-org/llama.cpp): en el procesador mientras juegas y en la tarjeta gráfica cuando no. La primera vez descarga 2,7 GB, y 0,9 GB más si quieres descripciones.

### La seed

`packages/core/src/seed.ts` repite el cálculo con el que el juego decide en qué chunk puede empezar cada estructura, con los datos de la 26.4.1. Está comprobado contra cientos de estructuras de mundos reales de 1.20.1, 1.21.7, 26.1.2 y 26.4.1. No mira el bioma: confirma lo que ya se ha visto, no predice qué hay. Las fortalezas (stronghold) siguen otra regla y no se comprueban.

## El código

| Carpeta | Qué hay |
|---|---|
| `packages/core` | Lector de F3, seed, catálogo de estructuras con sus iconos, textos y tipos compartidos |
| `apps/desktop` | App de escritorio (Electron): detecta el juego, ejecuta la IA, sincroniza y se actualiza |
| `apps/ui` | Interfaz (Svelte), la misma en web, móvil y escritorio, y la página de inicio |
| `apps/mobile` | App de Android (Capacitor) |
| `firestore.rules` | Quién puede leer y escribir: cada cuenta, solo lo suyo |

```bash
npm install
npm run desktop      # abre la app de escritorio
npm run check        # tipos
npm test             # tests
npm run test:rules   # reglas y sincronización contra los emuladores (necesita firebase-tools y Java 21)
npm run dist         # instalador para este sistema
```

- Para añadir una estructura, una entrada en `packages/core/src/structures.ts`: nombre, descripción para el modelo e icono.
- Para añadir un idioma, `packages/core/src/i18n.ts`.
- Si cambian las preguntas o el modelo, sube `ANALYSIS` en `apps/desktop/src/pipeline.ts` y todas las capturas se vuelven a mirar.

## Publicar

- Cada push a `main` pasa los tests y publica la web y las reglas.
- Una etiqueta genera los instaladores, prueba en Windows, Mac y Linux que se instalan, funcionan y se desinstalan sin dejar restos, crea la release y manda el APK a los testers de Firebase App Distribution:

```bash
git tag v0.3.0 && git push origin v0.3.0
```

En Windows y con AppImage, las apps instaladas se actualizan solas desde la release. En Mac, `.deb` y Android avisan de que hay una versión nueva.

El despliegue no usa claves guardadas: Google Cloud confía en la identidad de este repositorio (Workload Identity Federation), solo para `main` y las etiquetas `v*`. La clave que firma la app de Android está en los secretos `ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`.

## Desinstalar

Desde los ajustes de la app, o en Windows desde «Aplicaciones instaladas». Borra el programa, los modelos y todos sus datos del ordenador; las capturas del juego y la copia en la nube se quedan.

## Límites

- Usa el plan gratuito de Firebase. Cloud Storage exige tarjeta, así que las imágenes van en Firestore, comprimidas: 1 GB da para unas 4000 capturas (unos 225 KB cada una).
- La IA no funciona en Mac con procesador Intel.
- Los instaladores no están firmados con certificados de pago, así que Windows y macOS avisan la primera vez.

## Licencias de terceros

Intern-Decision y Qwen3.5: Apache 2.0. llama.cpp: MIT. VT323 y Schibsted Grotesk: OFL.

No es un producto oficial de Minecraft. No está aprobado por Mojang ni por Microsoft, ni asociado con ellos.
