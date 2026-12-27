# MineLens

Guarda cada captura de Minecraft Java con sus coordenadas, reconoce las estructuras, minerales, mobs y spawners que salen en ella y los clava en un mapa con los biomas de tu seed. En el ordenador, en el móvil y en la web, en español y en inglés.

**[Web y descargas](https://minelens.bilibc.me)** · [Todas las versiones](../../releases)

*MineLens files every Minecraft Java screenshot with its coordinates, recognises the structures, ores, mobs and spawners in it and pins them on a map painted with your seed's biomes. Available in English and Spanish.*

## Cómo funciona

1. La app se queda en la bandeja del sistema y detecta cuándo se abre Minecraft, con cualquier launcher.
2. Al pulsar F2 lee la captura nueva:
   - **Coordenadas:** con F3 abierto, lee XYZ, dimensión, orientación, bioma y versión comparando la letra del juego píxel a píxel. No usa IA, así que no se inventa números. Entiende el F3 clásico, desde la 1.18, y el de paneles de la 26.4.
   - **Mundo:** lo saca del registro del juego. En tus mundos lee también la seed; en un servidor la escribes tú.
   - **Estructura:** [Intern-Decision-2B](https://huggingface.co/internlm/Intern-Decision-2B), un modelo abierto de decisiones, elige entre las 27 del catálogo. Si hay seed, se combina con los sitios donde el juego puede haber generado cada una.
   - **Minerales, mobs y spawners:** el mismo modelo los busca en dos rondas: primero propone candidatos por grupos y luego los compara entre sí. Lo que ve a medias lo propone como duda. Tarda más, así que espera a que cierres el juego. Se equivoca más que con las estructuras, y todo se corrige escribiendo en un buscador.
   - **Bioma:** el de F3 si está en pantalla y, si no, el que la seed genera en esas coordenadas. Como F3 también dice hacia dónde miras, el mapa puede ir destapando solo los biomas que salen en tus capturas.
   - **Descripción (opcional):** Qwen3.5-0.8B escribe una frase. Viene desactivada; la app ofrece descargarla la primera vez y se puede quitar cuando quieras.
3. Sube a tu cuenta una copia comprimida. El PNG original nunca se mueve ni se borra.

La IA se ejecuta en tu ordenador con [llama.cpp](https://github.com/ggml-org/llama.cpp): en el procesador mientras juegas y en la tarjeta gráfica cuando no. La primera vez descarga 2,7 GB, y 0,9 GB más si quieres descripciones.

### Compartir

- **Un mundo entero:** se crea un álbum y se invita con un enlace. Cada persona une uno de sus mundos, y las capturas de todos aparecen juntas en la galería y en el mapa. Quien lo creó puede sacar a alguien, cambiar el enlace o cerrarlo. Las imágenes grandes no se duplican: siguen en la cuenta de quien las hizo, que solo deja verlas a los miembros.
- **Una captura:** un enlace público que se abre sin cuenta y se puede retirar.

La lógica está en `packages/core/src/share.ts`, la misma para el escritorio (REST) y la web (SDK), y los permisos en `firestore.rules`.

### La seed

`packages/core/src/seed.ts` repite el cálculo con el que el juego decide en qué chunk puede empezar cada estructura, con los datos de la 26.4.1. Está comprobado contra cientos de estructuras de mundos reales de 1.20.1, 1.21.7, 26.1.2 y 26.4.1. También mira que el bioma la permita. Confirma lo que ya se ha visto, no predice qué hay. Las fortalezas (stronghold) siguen otra regla y no se comprueban.

`packages/core/src/biomes.ts` hace lo mismo con los biomas y pinta el mapa. Preguntándole al propio código del juego por 13 500 puntos de tres seeds, coincide en el 99,97 %. Funciona desde la 1.18, y en un servidor real empezado en la 1.20.1 coincide en los 2754 puntos comprobados. Las tablas salen del propio juego (ver «Versiones nuevas de Minecraft»).

## El código

| Carpeta | Qué hay |
|---|---|
| `packages/core` | Lector de F3, seed, biomas, catálogos con sus iconos, textos y tipos compartidos |
| `apps/desktop` | App de escritorio (Electron): detecta el juego, ejecuta la IA, sincroniza y se actualiza |
| `apps/ui` | Interfaz (Svelte), la misma en web, móvil y escritorio, y la página de inicio |
| `apps/mobile` | App de Android (Capacitor) |
| `firestore.rules` | Quién puede leer y escribir: cada cuenta, lo suyo y lo que compartan con ella |

```bash
npm install
npm run desktop      # abre la app de escritorio
npm run check        # tipos
npm test             # tests
npm run test:rules   # reglas y sincronización contra los emuladores (necesita firebase-tools y Java 21)
npm run dist         # instalador para este sistema
```

- Para añadir una estructura, una entrada en `packages/core/src/structures.ts`: nombre, descripción para el modelo e icono.
- Para añadir un mineral o un mob, una línea en `packages/core/src/finds.ts`.
- Para añadir un idioma, `packages/core/src/i18n.ts`.
- Si cambian las preguntas o el modelo, sube `ANALYSIS` o `SEARCH` en `apps/desktop/src/pipeline.ts` y todas las capturas se vuelven a mirar.

## Publicar

- Cada push a `main` pasa los tests y publica la web y las reglas.
- Una etiqueta genera los instaladores, prueba en Windows, Mac y Linux que se instalan, funcionan y se desinstalan sin dejar restos, crea la release y manda el APK a los testers de Firebase App Distribution:

```bash
git tag v0.6.0 && git push origin v0.6.0
```

En Windows y con AppImage, las apps instaladas se actualizan solas desde la release, salvo que se desactive en los ajustes. En Mac, `.deb` y Android avisan de que hay una versión nueva.

El despliegue no usa claves guardadas: Google Cloud confía en la identidad de este repositorio (Workload Identity Federation), solo para `main` y las etiquetas `v*`. La clave que firma la app de Android está en los secretos `ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`.

## Versiones nuevas de Minecraft

Dos veces al día, `.github/workflows/minecraft.yml` mira si ha salido una versión. Si la hay:

1. Descarga el juego y saca de él los biomas, dónde se generan las estructuras y los nombres en español y en inglés.
2. Añade los mobs, minerales, biomas y estructuras que no estaban (`packages/core/src/new-content.ts`), con su nombre, sus colores y su icono.
3. Le pregunta al código de esa versión qué bioma hay en miles de puntos y dónde pone cada estructura (`Truth.java`), y lo compara con nuestros cálculos.
4. Si coincide, publica sola una versión nueva de la app. Si no, no publica nada.
5. Abre un aviso (issue) con lo que queda para una persona: describir cómo es lo nuevo para que la IA lo reconozca, el nombre en español y el dibujo de las estructuras, y revisar F3 si el juego ha cambiado esa pantalla.

Se puede lanzar a mano desde la pestaña Actions, o aquí con `node packages/core/scripts/minecraft/update.mjs` (necesita el Java de esa versión y `unzip`).

## Privacidad

La política de privacidad, la de cookies y los términos están en `apps/ui/src/lib/legal.ts`. Si cambia lo que la app guarda o a quién se lo envía, hay que cambiarlos también. Quién responde de los datos y el identificador de Google Analytics van en `apps/ui/src/lib/site.ts`: mientras falte alguno, no se mide nada ni sale el aviso de cookies. Solo mide la web, nunca la app del ordenador ni la del móvil, y solo si la persona acepta.

En los ajustes cada persona puede descargar todos sus datos (desde la web), borrar su cuenta con todo lo que hay en la nube, y en la web y el móvil, además, lo que guarda ese dispositivo.

## Desinstalar

Desde los ajustes de la app, o en Windows desde «Aplicaciones instaladas». Borra el programa, los modelos y todos sus datos del ordenador; las capturas del juego y la copia en la nube se quedan.

## Límites

- Usa el plan gratuito de Firebase. Cloud Storage exige tarjeta, así que las imágenes van en Firestore, comprimidas: 1 GB da para unas 4000 capturas (unos 225 KB cada una).
- La IA no funciona en Mac con procesador Intel.
- Los instaladores no están firmados con certificados de pago, así que Windows y macOS avisan la primera vez.

## Licencias de terceros

Intern-Decision y Qwen3.5: Apache 2.0. llama.cpp: MIT. VT323 y Schibsted Grotesk: OFL.

No es un producto oficial de Minecraft. No está aprobado por Mojang ni por Microsoft, ni asociado con ellos.
