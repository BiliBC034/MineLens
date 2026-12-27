import type { Lang } from './structures.ts';

export const LANGS: Record<Lang, string> = { es: 'Español', en: 'English' };

/** Every sentence people read, as [Spanish, English]. `{x}` is filled in; `one|many` is chosen by `{n}`. */
const STRINGS = {
  // Navigation
  captures: ['Capturas', 'Screenshots'],
  structures: ['Estructuras', 'Structures'],
  map: ['Mapa', 'Map'],
  worlds: ['Mundos', 'Worlds'],
  settings: ['Ajustes', 'Settings'],
  sections: ['Secciones', 'Sections'],
  loading: ['Cargando…', 'Loading…'],
  close: ['Cerrar', 'Close'],
  cancel: ['Cancelar', 'Cancel'],
  save: ['Guardar', 'Save'],
  edit: ['Editar', 'Edit'],
  language: ['Idioma', 'Language'],
  loadError: ['No se han podido cargar las capturas: {e}', 'Your screenshots could not be loaded: {e}'],

  // Status line
  stImporting: ['Leyendo capturas, quedan {n}', 'Reading screenshots, {n} left'],
  stThinking: ['La IA está mirando, quedan {n}', 'The AI is looking, {n} left'],
  stUploading: ['Subiendo a tu nube', 'Uploading to your cloud'],
  stDownloading: ['Descargando la IA, {n} %', 'Downloading the AI, {n}%'],
  stPlaying: ['Minecraft abierto', 'Minecraft is open'],
  stWaiting: ['Esperando a Minecraft', 'Waiting for Minecraft'],

  // Filters and gallery
  search: ['Buscar', 'Search'],
  searchHint: ['Busca «torre», «nether», «julio»…', 'Try “tower”, “nether”, “July”…'],
  allDimensions: ['Todas las dimensiones', 'All dimensions'],
  allScenes: ['Todas las escenas', 'All scenes'],
  allWorlds: ['Todos los mundos', 'All worlds'],
  noWorld: ['Sin mundo', 'No world'],
  showAll: ['Todas', 'All'],
  onlyCoords: ['Solo con coordenadas', 'With coordinates only'],
  onlyFavorites: ['Solo favoritas', 'Favourites only'],
  show: ['Mostrar', 'Show'],
  countOf: ['{n} de {total} capturas', '{n} of {total} screenshots'],
  shotAt: ['Captura de las {t}', 'Screenshot at {t}'],
  favorite: ['Favorita', 'Favourite'],
  emptyTitle: ['Aún no hay capturas', 'No screenshots yet'],
  emptyDesktop: [
    'Pulsa F2 en Minecraft. Si tienes F3 abierto, también se guardan las coordenadas.',
    'Press F2 in Minecraft. With F3 open, the coordinates are saved too.',
  ],
  emptyWeb: [
    'Instala MineLens en tu ordenador y conéctalo con esta misma cuenta. Tus capturas aparecerán aquí solas.',
    'Install MineLens on your computer and connect it with this same account. Your screenshots will show up here.',
  ],
  noMatch: ['Nada coincide', 'Nothing matches'],
  clearFilters: ['Quitar filtros', 'Clear filters'],

  // One screenshot
  shotOf: ['Captura de {d}', 'Screenshot from {d}'],
  previous: ['Anterior', 'Previous'],
  next: ['Siguiente', 'Next'],
  dimensionUnknown: ['Dimensión desconocida', 'Unknown dimension'],
  linkedOverworld: ['Equivale a {x} / {z} en el Overworld', 'Matches {x} / {z} in the Overworld'],
  linkedNether: ['Equivale a {x} / {z} en el Nether', 'Matches {x} / {z} in the Nether'],
  copyCoords: ['Copiar coordenadas', 'Copy coordinates'],
  copyTp: ['Copiar /tp', 'Copy /tp'],
  copied: ['Copiado: {t}', 'Copied: {t}'],
  noCoords: ['Sin coordenadas en pantalla.', 'No coordinates on screen.'],
  addCoords: ['Ponerlas a mano', 'Type them in'],
  editCoords: ['Corregir', 'Correct'],
  structure: ['Estructura', 'Structure'],
  noStructure: ['Ninguna', 'None'],
  structureByAi: ['Identificada por la IA ({p} %)', 'Identified by the AI ({p}%)'],
  structureByYou: ['Elegida por ti', 'Chosen by you'],
  maybeOne: ['La IA no está segura. ¿Es alguna de estas?', 'The AI is not sure. Is it one of these?'],
  seedConfirms: ['La seed lo confirma: {x} / {z}', 'The seed confirms it: {x} / {z}'],
  seedDenies: ['La seed no genera ninguna por aquí', 'The seed does not generate one around here'],
  world: ['Mundo', 'World'],
  newWorld: ['Mundo nuevo…', 'New world…'],
  whatYouSee: ['Lo que se ve', 'What is in it'],
  autoCaption: ['Descripción automática, puede equivocarse.', 'Written automatically, it can be wrong.'],
  decisionsBy: ['Decisiones de {m}', 'Decisions by {m}'],
  yourNote: ['Tu nota', 'Your note'],
  noteHint: ['Por ejemplo: aquí hay un spawner', 'For example: spawner here'],
  biome: ['bioma {b}', '{b} biome'],
  imageMissing: ['La imagen grande no está disponible ahora mismo.', 'The large picture is not available right now.'],
  saveFailed: ['No se ha guardado: {e}', 'Not saved: {e}'],
  showFile: ['Ver el archivo', 'Show the file'],
  download: ['Descargar', 'Download'],
  remove: ['Quitar de MineLens', 'Remove from MineLens'],
  removeYes: ['Sí, quitarla', 'Yes, remove it'],
  removeNote: ['El PNG original se queda en tu carpeta de Minecraft.', 'The original PNG stays in your Minecraft folder.'],

  // Structures
  noStructuresTitle: ['Aún no hay estructuras', 'No structures yet'],
  noStructures: [
    'Haz una captura con F3 abierto delante de una aldea, un templo o un portal. La IA la reconoce y la apunta aquí.',
    'Take a screenshot with F3 open in front of a village, a temple or a portal. The AI recognises it and adds it here.',
  ],
  placesCount: ['{n} lugar|{n} lugares', '{n} place|{n} places'],
  confirmed: ['Confirmada por la seed', 'Confirmed by the seed'],
  withoutCoords: ['Sin coordenadas', 'No coordinates'],
  photos: ['{n} captura|{n} capturas', '{n} screenshot|{n} screenshots'],
  structuresCount: ['{n} estructura|{n} estructuras', '{n} structure|{n} structures'],
  seeOnMap: ['Ver en el mapa', 'See on the map'],

  // Map
  mapEmptyTitle: ['El mapa está vacío', 'The map is empty'],
  mapEmpty: [
    'Aquí aparecen las capturas con coordenadas y los iconos de las estructuras que has encontrado.',
    'Screenshots with coordinates show up here, with an icon for each structure you have found.',
  ],
  zoomIn: ['Acercar', 'Zoom in'],
  zoomOut: ['Alejar', 'Zoom out'],
  fitAll: ['Ver todo', 'Fit all'],
  otherShots: ['Otras capturas', 'Other screenshots'],
  shotsNear: ['{n} capturas cerca de {c}', '{n} screenshots near {c}'],
  openChunkbase: ['Abrir la seed en Chunkbase', 'Open the seed in Chunkbase'],

  // Worlds
  worldsIntro: [
    'Con la seed, MineLens comprueba si la estructura que ha visto existe de verdad en ese punto. En tus mundos la lee sola; en un servidor, ponla tú.',
    'With the seed, MineLens checks whether the structure it saw really exists there. It reads the seed of your own worlds; for a server, type it in.',
  ],
  addWorld: ['Añadir un mundo', 'Add a world'],
  worldName: ['Nombre', 'Name'],
  worldNameHint: ['Mi servidor', 'My server'],
  seed: ['Seed', 'Seed'],
  seedHint: ['Escribe /seed en el juego para verla', 'Type /seed in the game to see it'],
  noSeed: ['Sin seed', 'No seed'],
  version: ['Versión', 'Version'],
  fromSaves: ['Copiar de un mundo guardado', 'Copy from a saved world'],
  choose: ['Elegir…', 'Choose…'],
  deleteWorld: ['Borrar mundo', 'Delete world'],
  deleteWorldNote: ['Las capturas no se borran, solo se quedan sin mundo.', 'The screenshots stay; they just lose their world.'],
  seedCopied: ['Seed copiada', 'Seed copied'],
  copySeed: ['Copiar seed', 'Copy seed'],

  // Settings
  account: ['Tu cuenta', 'Your account'],
  accountOn: ['Tus capturas se suben solas.', 'Your screenshots upload by themselves.'],
  accountOff: [
    'Conecta tu cuenta de Google para verlas en el móvil y en la web. Se abrirá el navegador.',
    'Connect your Google account to see them on your phone and on the web. Your browser will open.',
  ],
  accountWeb: ['Tienes {n} captura en tu nube.|Tienes {n} capturas en tu nube.', 'You have {n} screenshot in your cloud.|You have {n} screenshots in your cloud.'],
  connect: ['Conectar con Google', 'Connect with Google'],
  connecting: ['Termina en el navegador…', 'Finish in your browser…'],
  connectTimeout: ['Se ha agotado el tiempo. Vuelve a intentarlo.', 'It took too long. Try again.'],
  disconnect: ['Desconectar', 'Disconnect'],
  signOut: ['Salir', 'Sign out'],
  whilePlaying: ['Mientras juegas', 'While you play'],
  setAutostart: ['Arrancar con el ordenador', 'Start with the computer'],
  setAutostartHelp: ['Espera en la bandeja y se activa cuando abres Minecraft.', 'Waits in the tray and wakes up when you open Minecraft.'],
  setOpen: ['Abrir la ventana con Minecraft', 'Open the window with Minecraft'],
  setOpenHelp: ['Si no, trabaja en segundo plano y solo te avisa.', 'Otherwise it works in the background and just lets you know.'],
  setNotify: ['Avisar de cada captura', 'Notify me of each screenshot'],
  setNotifyHelp: ['Una notificación con las coordenadas que ha leído.', 'A notification with the coordinates it read.'],
  ai: ['Inteligencia artificial', 'Artificial intelligence'],
  aiLocal: ['Todo se ejecuta en este ordenador. Ninguna imagen se envía a un servicio de IA.', 'Everything runs on this computer. No picture is sent to an AI service.'],
  aiDecides: ['Identifica estructuras, escena, cielo y entorno', 'Identifies structures, scene, sky and surroundings'],
  aiWrites: ['Escribe una frase que describe cada captura', 'Writes a sentence describing each screenshot'],
  aiWriterStays: ['Desactivada. El modelo sigue ocupando {gb} GB.', 'Off. The model still takes up {gb} GB.'],
  aiWriterGone: ['Desactivada. Al activarla se descargan {gb} GB.', 'Off. Turning it on downloads {gb} GB.'],
  aiWriterDelete: ['Borrar el modelo', 'Delete the model'],
  aiWriterDeleting: ['Borrando…', 'Deleting…'],
  aiReady: ['Lista', 'Ready'],
  aiMissing: ['Falta descargar {gb} GB. Las coordenadas se leen igualmente.', '{gb} GB still to download. Coordinates are read without it.'],
  aiGetting: ['Descargando {gb} GB, solo esta vez: {n} %', 'Downloading {gb} GB, just this once: {n}%'],
  folders: ['Carpetas vigiladas', 'Watched folders'],
  noFolders: ['Ninguna todavía. Al abrir Minecraft se detecta sola.', 'None yet. It is found when you open Minecraft.'],
  addFolder: ['Añadir carpeta', 'Add a folder'],
  about: ['Versión y actualizaciones', 'Version and updates'],
  upToDate: ['MineLens {v}. Se actualiza sola.', 'MineLens {v}. It updates itself.'],
  upToDateManual: ['MineLens {v}. Te avisaré cuando haya una nueva.', 'MineLens {v}. You will be told when there is a new one.'],
  updDownloading: ['Descargando la versión {v}…', 'Downloading version {v}…'],
  updReady: ['La versión {v} está lista. Se instalará sola cuando no la uses.', 'Version {v} is ready. It will install itself when you are not using it.'],
  updNow: ['Reiniciar y actualizar', 'Restart and update'],
  updAvailable: ['Hay una versión nueva: {v}', 'There is a new version: {v}'],
  updGet: ['Descargar', 'Get it'],
  uninstallTitle: ['Desinstalar', 'Uninstall'],
  uninstallHelp: [
    'Borra la app, los modelos de IA y todos sus archivos de este ordenador. Tus PNG de Minecraft y tu nube no se tocan.',
    'Deletes the app, the AI models and all its files from this computer. Your Minecraft PNGs and your cloud are left alone.',
  ],
  uninstallUnsynced: [
    '{n} captura aún no está en la nube: perderás su nota y sus etiquetas.|{n} capturas aún no están en la nube: perderás sus notas y etiquetas.',
    '{n} screenshot is not in the cloud yet: its note and tags will be lost.|{n} screenshots are not in the cloud yet: their notes and tags will be lost.',
  ],
  uninstallDeb: ['Después, para quitar el programa: sudo apt remove minelens-desktop', 'Then, to remove the program: sudo apt remove minelens-desktop'],
  uninstall: ['Desinstalar MineLens', 'Uninstall MineLens'],
  uninstallYes: ['Sí, borrarlo todo', 'Yes, delete everything'],

  // Landing page and sign-in
  heroTitle: ['Nunca más «¿dónde estaba eso?»', 'Never lose a place again'],
  heroText: [
    'Pulsa F2 en Minecraft Java. MineLens lee las coordenadas, reconoce la estructura que tienes delante y la clava en tu mapa.',
    'Press F2 in Minecraft Java. MineLens reads the coordinates, recognises the structure in front of you and pins it on your map.',
  ],
  heroGet: ['Descargar para {os}', 'Download for {os}'],
  heroOthers: ['Otros sistemas', 'Other systems'],
  signIn: ['Entrar', 'Sign in'],
  signInGoogle: ['Entrar con Google', 'Sign in with Google'],
  signInBusy: ['Abriendo Google…', 'Opening Google…'],
  signInFailed: ['No se ha podido entrar: {e}', 'Could not sign in: {e}'],
  signInTitle: ['Entra a tu mapa', 'Get to your map'],
  signInText: ['Usa la misma cuenta que en tu ordenador. La primera vez se crea sola.', 'Use the same account as on your computer. It is created the first time.'],
  signInPrivacy: ['Solo tú ves tus capturas. De Google solo recibimos tu nombre y tu correo.', 'Only you can see your screenshots. Google only gives us your name and email.'],
  demoF2: ['F2', 'F2'],
  howTitle: ['Tú juegas. Lo demás va solo.', 'You play. The rest happens by itself.'],
  how1: ['Lee F3 sin inventar', 'Reads F3 without guessing'],
  how1Text: [
    'Compara cada letra con la fuente del juego, píxel a píxel. Si las coordenadas están en pantalla, salen exactas.',
    'It compares each letter with the game’s own font, pixel by pixel. If the coordinates are on screen, they come out exact.',
  ],
  how2: ['Reconoce {n} estructuras', 'Recognises {n} structures'],
  how2Text: [
    'Un modelo abierto elige entre las estructuras del juego, y si no está seguro no dice nada. Se ejecuta en tu ordenador.',
    'An open model picks from the game’s structures, and says nothing when it is not sure. It runs on your computer.',
  ],
  how3: ['Lo comprueba con la seed', 'Checks it against the seed'],
  how3Text: [
    'Calcula dónde coloca el juego cada estructura. Si la seed genera una cabaña justo ahí, la marca como confirmada.',
    'It works out where the game places each structure. If the seed puts a hut right there, it is marked as confirmed.',
  ],
  everywhereTitle: ['En el ordenador, en el móvil y en la web', 'On your computer, your phone and the web'],
  everywhereText: [
    'Tus capturas se sincronizan con tu cuenta. Apunta una nota en el móvil y aparece en el ordenador.',
    'Your screenshots sync with your account. Write a note on your phone and it shows up on your computer.',
  ],
  downloadTitle: ['Descargar', 'Download'],
  downloadNote: [
    'La primera vez, Windows y macOS avisan de que la app no está firmada con un certificado de pago. En iPhone, usa la web.',
    'The first time, Windows and macOS warn that the app is not signed with a paid certificate. On iPhone, use the web.',
  ],
  sourceCode: ['Código en GitHub', 'Code on GitHub'],
  privacyTitle: ['Qué se guarda y dónde', 'What is stored, and where'],
  privacyText: [
    'La app sube a tu cuenta una copia comprimida de cada captura, sus coordenadas, el nombre del mundo o servidor y tus notas. Se guarda en Google Firebase, en Madrid, y solo tu cuenta puede leerlo. Los PNG originales no se mueven de tu ordenador. No hay anuncios ni analítica.',
    'The app uploads to your account a compressed copy of each screenshot, its coordinates, the name of the world or server and your notes. It is kept in Google Firebase, in Madrid, and only your account can read it. The original PNGs never leave your computer. There are no ads and no analytics.',
  ],
  disclaimer: ['No es un producto oficial de Minecraft. No está aprobado por Mojang ni por Microsoft.', 'Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.'],

  // Connecting a computer
  linkTitle: ['Conectar este ordenador', 'Connect this computer'],
  linkText: [
    'MineLens subirá tus capturas a tu cuenta para que las veas en el móvil y en la web. Hazlo solo si acabas de pulsar «Conectar» en la app.',
    'MineLens will upload your screenshots to your account so you can see them on your phone and on the web. Only do this if you have just pressed “Connect” in the app.',
  ],
  linkBusy: ['Conectando…', 'Connecting…'],
  linkInvalid: ['Este enlace no es válido. Vuelve a MineLens en tu ordenador y pulsa «Conectar».', 'This link is not valid. Go back to MineLens on your computer and press “Connect”.'],
  linkDone: ['Ordenador conectado', 'Computer connected'],
  linkDoneText: ['Ya puedes cerrar esta pestaña y volver a MineLens.', 'You can close this tab and go back to MineLens.'],
  linkFailed: ['No se ha podido conectar', 'Could not connect'],
  linkFailedText: ['Vuelve a intentarlo desde MineLens.', 'Try again from MineLens.'],

  // Desktop shell
  trayOpen: ['Abrir MineLens', 'Open MineLens'],
  trayQuit: ['Salir', 'Quit'],
  ntSaved: ['Captura guardada', 'Screenshot saved'],
  ntNoCoords: ['Sin coordenadas en pantalla', 'No coordinates on screen'],
  ntRunning: ['MineLens está en marcha', 'MineLens is running'],
  ntRunningText: ['Guardaré cada captura que hagas con F2.', 'Every screenshot you take with F2 will be saved.'],
  pickFolder: ['Elige la carpeta del juego o la de «screenshots»', 'Choose the game folder or its “screenshots” folder'],
} satisfies Record<string, [string, string]>;

export type Key = keyof typeof STRINGS;

export function translate(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  const [one, many = one] = STRINGS[key][lang === 'es' ? 0 : 1].split('|');
  return (vars.n === 1 ? one : many).replace(/\{(\w+)\}/g, (all, name) => String(vars[name] ?? all));
}

/** Spanish for anyone whose system is in a language of Spain; English for everybody else. */
export const guessLang = (languages: readonly string[]): Lang => (/^(es|ca|gl|eu)\b/i.test(languages[0] ?? '') ? 'es' : 'en');
