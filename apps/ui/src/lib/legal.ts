import type { Lang } from '@minelens/core';
import { BEHIND_CLOUDFLARE, ISSUES, type LegalPage, MEASUREMENT_ID, OWNER, asksAboutCookies, canMeasure } from './site.ts';

/** Raise it whenever the texts change in a way that matters to people. */
const UPDATED = new Date(2026, 11, 28);

/** Links are written as [text](address). */
type Part = string | { list: string[] } | { table: string[][] };
export interface Section {
  title: string;
  parts: Part[];
}
export interface LegalText {
  title: string;
  sections: Section[];
}

const es = (): Record<LegalPage, LegalText> => {
  const who = OWNER.name ? `**${OWNER.name}**` : '[BiliBC034](https://github.com/BiliBC034), que desarrolla MineLens';
  const contact = OWNER.email
    ? `Escribe a [${OWNER.email}](mailto:${OWNER.email}).`
    : `Escribe en [los avisos del proyecto en GitHub](${ISSUES}). Son públicos: di qué necesitas, sin datos personales, y te diremos cómo seguir en privado.`;
  return {
    privacidad: {
      title: 'Política de privacidad',
      sections: [
        {
          title: 'En pocas palabras',
          parts: [
            {
              list: [
                'Sin cuenta, la app del ordenador no sube tus capturas a ningún sitio.',
                'Con cuenta, guarda una copia en la nube que solo ves tú, salvo lo que decidas compartir.',
                'La inteligencia artificial se ejecuta en tu ordenador. No enviamos tus imágenes a ningún servicio de IA.',
                'No vendemos datos ni ponemos anuncios.',
                'Puedes descargarlo todo o borrarlo todo desde Ajustes, sin pedir permiso a nadie.',
              ],
            },
          ],
        },
        {
          title: 'Quién responde de tus datos',
          parts: [`El responsable es ${who}. MineLens es un proyecto personal y gratuito.`, contact],
        },
        {
          title: 'Qué datos usamos, para qué y con qué permiso',
          parts: [
            {
              table: [
                ['Datos', 'Para qué', 'Base legal'],
                ['Nombre, correo, foto de perfil e identificador que da Google cuando entras', 'Saber que eres tú y abrirte tu cuenta', 'Prestarte el servicio que pides (art. 6.1.b RGPD)'],
                [
                  'De cada captura: copia comprimida, fecha, nombre del archivo, coordenadas, hacia dónde mirabas, dimensión, bioma, versión, nombre del mundo o dirección del servidor, lo que se ha reconocido en ella, y tus notas y correcciones',
                  'Que las veas en el móvil, en la web y en tus otros ordenadores',
                  'Prestarte el servicio (art. 6.1.b)',
                ],
                ['Tus mundos: nombre, seed y versión', 'Pintar el mapa y comprobar las estructuras', 'Prestarte el servicio (art. 6.1.b)'],
                ['Lo que compartes: el nombre que eliges para el álbum y tus capturas de ese mundo, o una captura con enlace público', 'Enseñárselo a quien tú decidas', 'Prestarte el servicio (art. 6.1.b)'],
                ['Dirección IP y tipo de navegador, que Google anota al entrar y al cargar la web', 'Evitar abusos y accesos no autorizados', 'Interés legítimo en la seguridad (art. 6.1.f)'],
                ['Cómo se usa el navegador en la página, que analiza reCAPTCHA de Google al entrar con tu cuenta o abrir un enlace público. En Android, si el móvil y la app son auténticos, que comprueba Google Play Integrity', 'Distinguir a las personas de los programas que abusan del servicio', 'Interés legítimo en la seguridad (art. 6.1.f)'],
                ['Páginas que visitas, tipo de dispositivo, país aproximado y qué descargas', 'Saber si la web se usa y qué falla', 'Tu consentimiento (art. 6.1.a). Solo si aceptas las cookies de análisis'],
                ['Tu correo, si participas en las pruebas de la app de Android', 'Enviarte las versiones de prueba', 'Tu consentimiento (art. 6.1.a)'],
              ],
            },
            'Los datos de la cuenta son necesarios para tenerla; todo lo demás es voluntario. En tus capturas pueden salir nombres o mensajes de otras personas: tenlo en cuenta antes de compartirlas.',
          ],
        },
        {
          title: 'Lo que no sale de tu ordenador',
          parts: [
            'Los PNG originales, los registros del juego que la app lee para saber en qué mundo estabas y todo el trabajo de la IA.',
            'La app se conecta a GitHub para buscar actualizaciones y a Hugging Face para descargar los modelos de IA. Esos servicios ven tu dirección IP, como cualquier web que visitas. No les enviamos nada más.',
          ],
        },
        {
          title: 'Quién más interviene',
          parts: [
            'Google presta la infraestructura y trata los datos por encargo nuestro, según sus [condiciones de tratamiento de datos](https://firebase.google.com/terms/data-processing-terms). Tus capturas y mundos se guardan en Madrid (Cloud Firestore). El inicio de sesión (Firebase Authentication) se procesa en Estados Unidos, y la web se sirve desde los centros de Google por todo el mundo.',
            'Esas transferencias fuera de la Unión Europea se apoyan en las garantías del capítulo V del RGPD: la decisión de adecuación para las empresas adheridas al Marco de Privacidad de Datos, como Google, y las cláusulas contractuales tipo.',
            ...(BEHIND_CLOUDFLARE ? ['Cloudflare entrega la web y la protege de ataques, y para eso ve tu dirección IP y las páginas que pides, según su [acuerdo de tratamiento de datos](https://www.cloudflare.com/cloudflare-customer-dpa/). Tus capturas no pasan por ahí.'] : []),
            'No cedemos tus datos a nadie más, salvo que lo ordene la ley.',
          ],
        },
        {
          title: 'Cuánto tiempo los guardamos',
          parts: [
            {
              list: [
                'Tus capturas, mundos y notas, hasta que los borres o borres tu cuenta. Al quitar una captura queda solo una marca con su identificador, para que tus otros ordenadores no la vuelvan a subir.',
                'Al borrar la cuenta se elimina todo de la base de datos en el momento. De los sistemas y copias de seguridad de Google puede tardar hasta 180 días en desaparecer.',
                'Las direcciones IP, unas semanas en el inicio de sesión y unos meses en la web, según Google.',
                'Las estadísticas, si las aceptaste, 14 meses como mucho.',
              ],
            },
          ],
        },
        {
          title: 'Tus derechos',
          parts: [
            'Puedes acceder a tus datos, corregirlos, borrarlos, llevártelos, limitar su uso u oponerte a él, y retirar un consentimiento cuando quieras sin que afecte a lo anterior. La mayoría los tienes a mano en Ajustes, en «Tus datos»: descargarlo todo, borrar la cuenta o cambiar tu elección sobre las cookies.',
            `Para lo demás, ${contact.charAt(0).toLowerCase()}${contact.slice(1)} Contestaremos en un mes como máximo.`,
            'Si crees que no lo hacemos bien, puedes reclamar ante la [Agencia Española de Protección de Datos](https://www.aepd.es) o la autoridad de tu país.',
          ],
        },
        {
          title: 'Menores',
          parts: ['Para tener cuenta hay que haber cumplido 14 años, o la edad que marque tu país si es mayor. Si tienes menos, tu padre, tu madre o quien te tutele debe dar el permiso. Si descubres que un menor tiene cuenta sin él, avísanos y la borraremos.'],
        },
        {
          title: 'Cambios',
          parts: ['Si cambiamos algo importante lo avisaremos en la web o en la app antes de que se aplique. No tomamos decisiones automatizadas que te afecten ni elaboramos perfiles.'],
        },
      ],
    },
    cookies: {
      title: 'Política de cookies',
      sections: [
        {
          title: 'Qué guarda la web en tu navegador',
          parts: [
            'Las cookies y otros sistemas parecidos son datos que una web deja en tu navegador. Las necesarias hacen que funcione lo que pides, y por eso no necesitan permiso. Las de análisis, sí.',
            {
              table: [
                ['Nombre', 'De quién', 'Para qué', 'Cuánto dura'],
                ['firebaseLocalStorageDb', 'MineLens (Firebase)', 'Necesaria: mantener tu sesión', 'Hasta que salgas'],
                ['firestore…', 'MineLens (Firebase)', 'Necesaria: tener a mano una copia de tus capturas y coordinar las pestañas abiertas', 'Hasta que la borres en Ajustes'],
                ['firebase-heartbeat-database', 'MineLens (Firebase)', 'Necesaria: diagnóstico técnico de Firebase', 'Hasta que la borres en Ajustes'],
                ['firebase-app-check-database', 'MineLens (Firebase)', 'Necesaria: recordar que este navegador ya ha pasado la comprobación de seguridad', '1 día'],
                ['_GRECAPTCHA', 'Google reCAPTCHA, en google.com', 'Necesaria: seguridad, al entrar con tu cuenta o abrir un enlace público', '6 meses'],
                ['lang, map-biomes, nickname', 'MineLens', 'Necesarias: recordar tu idioma, cómo ves el mapa y tu nombre en los álbumes', 'Hasta que las borres en Ajustes'],
                ...(asksAboutCookies ? [['cookies', 'MineLens', 'Necesaria: recordar qué has elegido en el aviso de cookies', '24 meses']] : []),
                ...(canMeasure
                  ? [
                      [`_ga, _ga_${MEASUREMENT_ID.replace('G-', '')}`, 'Google Analytics', 'De análisis, solo si las aceptas: contar visitas y distinguir una de otra', '13 meses'],
                    ]
                  : []),
              ],
            },
            'Al entrar con Google se abre una ventana suya, que usa sus propias cookies según [su política](https://policies.google.com/privacy).',
          ],
        },
        {
          title: 'Análisis',
          parts: canMeasure
            ? [
                'Si aceptas, usamos Google Analytics para saber cuánta gente visita la web, qué secciones abre y qué descarga. No le enviamos tu nombre, tu correo, tus capturas ni las direcciones de invitaciones o enlaces, y no se usa para publicidad.',
                'Si no aceptas, no se carga nada de Google Analytics. La app del ordenador y la del móvil no lo llevan.',
              ]
            : ['Ahora mismo no hay ninguna cookie de análisis ni de publicidad. El aviso pregunta por las de Google Analytics para cuando las haya: si las rechazas, no se usarán, y cuando empiecen te lo volveremos a preguntar.'],
        },
        {
          title: 'Cambiar de opinión',
          parts: [
            asksAboutCookies
              ? 'Puedes cambiar tu elección aquí debajo cuando quieras. También puedes borrarlo todo desde Ajustes, en «Tus datos», o desde tu navegador.'
              : 'Puedes borrarlo todo desde Ajustes, en «Tus datos», o desde tu navegador.',
          ],
        },
      ],
    },
    terminos: {
      title: 'Términos de uso y aviso legal',
      sections: [
        {
          title: 'Quién está detrás',
          parts: [`MineLens lo ofrece ${who}, como proyecto personal, gratuito y sin publicidad.`, contact],
        },
        {
          title: 'Qué es MineLens',
          parts: ['Una app para Windows, macOS, Linux y Android, y una web, que guardan tus capturas de Minecraft Java con sus coordenadas, reconocen lo que sale en ellas y las ponen en un mapa. Al crear una cuenta o usar MineLens aceptas estos términos.'],
        },
        {
          title: 'Tu cuenta',
          parts: ['Hace falta tener 14 años, o la edad que marque tu país, o el permiso de quien te tutele. Eres responsable de lo que se haga con tu cuenta de Google.'],
        },
        {
          title: 'Tus capturas son tuyas',
          parts: ['Solo nos das permiso para guardarlas, adaptarlas de tamaño y enseñarlas a ti y a quien tú elijas. Ese permiso termina cuando las borras.'],
        },
        {
          title: 'Normas',
          parts: [
            'No uses MineLens para:',
            {
              list: [
                'compartir contenido ilegal, que acose a alguien o que muestre datos de otras personas sin su permiso;',
                'compartir lo que no tienes derecho a compartir;',
                'intentar entrar en cuentas ajenas, saturar el servicio o saltarte sus límites.',
              ],
            },
          ],
        },
        {
          title: 'Denunciar un contenido',
          parts: [
            `Si ves algo ilegal en un enlace público o en un álbum, avísanos con el enlace y el motivo. ${contact}`,
            'Lo revisará una persona. Si hace falta, retiraremos el contenido o cerraremos la cuenta, y se lo explicaremos a quien lo publicó. Quien no esté de acuerdo puede pedir que se revise por el mismo medio, además de acudir a los tribunales.',
          ],
        },
        {
          title: 'Sin garantías, pero con cuidado',
          parts: [
            'MineLens es gratis y se ofrece tal cual. La IA se equivoca, el mapa es una ayuda y el servicio puede fallar o tener límites de espacio. Tus PNG originales siempre se quedan en tu ordenador: son tu copia de seguridad.',
            'No respondemos de los daños que no dependan de nosotros, en la medida en que la ley lo permite. Nada de esto limita los derechos que la ley te da como consumidor.',
            'Si algún día MineLens cierra, avisaremos con al menos 30 días para que puedas descargarlo todo.',
          ],
        },
        {
          title: 'Minecraft',
          parts: ['MineLens no es un producto oficial de Minecraft. No está aprobado por Mojang ni por Microsoft, ni asociado con ellos. Minecraft es una marca de Mojang Synergies AB.'],
        },
        {
          title: 'Ley aplicable y cambios',
          parts: ['Se aplica la ley española. Si eres consumidor, puedes acudir a los tribunales de donde vives. Si cambiamos estos términos en algo importante, lo avisaremos antes.'],
        },
      ],
    },
  };
};

const en = (): Record<LegalPage, LegalText> => {
  const who = OWNER.name ? `**${OWNER.name}**` : '[BiliBC034](https://github.com/BiliBC034), who develops MineLens';
  const contact = OWNER.email
    ? `Write to [${OWNER.email}](mailto:${OWNER.email}).`
    : `Write in [the project’s issues on GitHub](${ISSUES}). They are public: say what you need, without personal data, and we will tell you how to go on in private.`;
  return {
    privacidad: {
      title: 'Privacy policy',
      sections: [
        {
          title: 'In short',
          parts: [
            {
              list: [
                'Without an account, the desktop app does not upload your screenshots anywhere.',
                'With an account, it keeps a copy in the cloud that only you can see, except for what you choose to share.',
                'The artificial intelligence runs on your computer. We do not send your pictures to any AI service.',
                'We do not sell data and there are no ads.',
                'You can download everything or delete everything in Settings, without asking anybody.',
              ],
            },
          ],
        },
        {
          title: 'Who answers for your data',
          parts: [`The controller is ${who}. MineLens is a personal project, free of charge, run from Spain.`, contact],
        },
        {
          title: 'What data we use, what for, and on what grounds',
          parts: [
            {
              table: [
                ['Data', 'What for', 'Legal basis'],
                ['Name, email, profile picture and identifier that Google gives us when you sign in', 'Knowing it is you and opening your account', 'Providing the service you ask for (Art. 6(1)(b) GDPR)'],
                [
                  'For each screenshot: a compressed copy, date, file name, coordinates, where you were looking, dimension, biome, version, name of the world or address of the server, what was recognised in it, and your notes and corrections',
                  'Letting you see them on your phone, on the web and on your other computers',
                  'Providing the service (Art. 6(1)(b))',
                ],
                ['Your worlds: name, seed and version', 'Painting the map and checking structures', 'Providing the service (Art. 6(1)(b))'],
                ['What you share: the name you choose for the album and your screenshots of that world, or a screenshot with a public link', 'Showing it to whom you decide', 'Providing the service (Art. 6(1)(b))'],
                ['IP address and kind of browser, which Google logs when you sign in and when the site loads', 'Preventing abuse and unauthorised access', 'Legitimate interest in security (Art. 6(1)(f))'],
                ['How the browser is used on the page, which Google’s reCAPTCHA analyses when you sign in with your account or open a public link. On Android, whether the phone and the app are genuine, which Google Play Integrity checks', 'Telling people from programs that abuse the service', 'Legitimate interest in security (Art. 6(1)(f))'],
                ['Pages you visit, kind of device, approximate country and what you download', 'Knowing whether the site is used and what fails', 'Your consent (Art. 6(1)(a)). Only if you accept analytics cookies'],
                ['Your email, if you take part in testing the Android app', 'Sending you the test versions', 'Your consent (Art. 6(1)(a))'],
              ],
            },
            'The account data is needed to have one; everything else is up to you. Your screenshots may show names or messages of other people: bear it in mind before sharing them.',
          ],
        },
        {
          title: 'What never leaves your computer',
          parts: [
            'The original PNGs, the game logs that the app reads to know which world you were in, and all the work of the AI.',
            'The app connects to GitHub to look for updates and to Hugging Face to download the AI models. Those services see your IP address, like any website you visit. We send them nothing else.',
          ],
        },
        {
          title: 'Who else is involved',
          parts: [
            'Google provides the infrastructure and processes the data on our behalf, under its [data processing terms](https://firebase.google.com/terms/data-processing-terms). Your screenshots and worlds are kept in Madrid (Cloud Firestore). Signing in (Firebase Authentication) is processed in the United States, and the site is served from Google’s data centres around the world.',
            'Those transfers out of the European Union rely on the safeguards of Chapter V of the GDPR: the adequacy decision for companies in the Data Privacy Framework, such as Google, and the standard contractual clauses.',
            ...(BEHIND_CLOUDFLARE ? ['Cloudflare delivers the site and protects it from attacks, and for that it sees your IP address and the pages you ask for, under its [data processing addendum](https://www.cloudflare.com/cloudflare-customer-dpa/). Your screenshots do not go through it.'] : []),
            'We give your data to nobody else, unless the law requires it.',
          ],
        },
        {
          title: 'How long we keep it',
          parts: [
            {
              list: [
                'Your screenshots, worlds and notes, until you delete them or your account. When you remove a screenshot, only a mark with its identifier stays, so that your other computers do not upload it again.',
                'Deleting the account removes everything from the database at once. It may take up to 180 days to disappear from Google’s systems and backups.',
                'IP addresses, a few weeks for signing in and a few months for the site, according to Google.',
                'Statistics, if you accepted them, 14 months at most.',
              ],
            },
          ],
        },
        {
          title: 'Your rights',
          parts: [
            'You can access your data, correct it, delete it, take it elsewhere, restrict its use or object to it, and withdraw a consent whenever you like without affecting what came before. Most of them are at hand in Settings, under “Your data”: download everything, delete the account or change your choice about cookies.',
            `For anything else, ${contact.charAt(0).toLowerCase()}${contact.slice(1)} We will answer within a month.`,
            'If you think we are not doing it right, you can complain to the [Spanish Data Protection Agency](https://www.aepd.es) or to the authority of your country.',
          ],
        },
        {
          title: 'Minors',
          parts: ['You must be 14 to have an account, or older if your country says so. If you are younger, a parent or guardian must give permission. If you find out that a minor has an account without it, tell us and we will delete it.'],
        },
        {
          title: 'Changes',
          parts: ['If we change anything important, we will say so on the site or in the app before it applies. We make no automated decisions that affect you, and build no profiles.'],
        },
      ],
    },
    cookies: {
      title: 'Cookie policy',
      sections: [
        {
          title: 'What the site keeps in your browser',
          parts: [
            'Cookies and the like are data that a website leaves in your browser. The necessary ones make what you ask for work, so they need no permission. Analytics ones do.',
            {
              table: [
                ['Name', 'Whose', 'What for', 'How long'],
                ['firebaseLocalStorageDb', 'MineLens (Firebase)', 'Necessary: keeping you signed in', 'Until you sign out'],
                ['firestore…', 'MineLens (Firebase)', 'Necessary: keeping a copy of your screenshots at hand and coordinating open tabs', 'Until you delete it in Settings'],
                ['firebase-heartbeat-database', 'MineLens (Firebase)', 'Necessary: technical diagnostics of Firebase', 'Until you delete it in Settings'],
                ['firebase-app-check-database', 'MineLens (Firebase)', 'Necessary: remembering that this browser has passed the security check', '1 day'],
                ['_GRECAPTCHA', 'Google reCAPTCHA, on google.com', 'Necessary: security, when you sign in with your account or open a public link', '6 months'],
                ['lang, map-biomes, nickname', 'MineLens', 'Necessary: remembering your language, how you see the map and your name in albums', 'Until you delete them in Settings'],
                ...(asksAboutCookies ? [['cookies', 'MineLens', 'Necessary: remembering what you chose in the cookie notice', '24 months']] : []),
                ...(canMeasure
                  ? [
                      [`_ga, _ga_${MEASUREMENT_ID.replace('G-', '')}`, 'Google Analytics', 'Analytics, only if you accept them: counting visits and telling one from another', '13 months'],
                    ]
                  : []),
              ],
            },
            'Signing in with Google opens a window of theirs, which uses its own cookies under [their policy](https://policies.google.com/privacy).',
          ],
        },
        {
          title: 'Analytics',
          parts: canMeasure
            ? [
                'If you accept, we use Google Analytics to know how many people visit the site, which sections they open and what they download. We do not send it your name, your email, your screenshots or the addresses of invitations or links, and it is not used for advertising.',
                'If you do not accept, nothing of Google Analytics is loaded. The desktop and phone apps do not have it.',
              ]
            : ['Right now there are no analytics or advertising cookies. The notice asks about those of Google Analytics for when there are: if you refuse them they will not be used, and when they start we will ask you again.'],
        },
        {
          title: 'Changing your mind',
          parts: [
            asksAboutCookies
              ? 'You can change your choice below whenever you like. You can also delete everything in Settings, under “Your data”, or from your browser.'
              : 'You can delete everything in Settings, under “Your data”, or from your browser.',
          ],
        },
      ],
    },
    terminos: {
      title: 'Terms of use and legal notice',
      sections: [
        { title: 'Who is behind it', parts: [`MineLens is offered by ${who}, as a personal project, free of charge and without ads, run from Spain.`, contact] },
        {
          title: 'What MineLens is',
          parts: ['An app for Windows, macOS, Linux and Android, and a website, that keep your Minecraft Java screenshots with their coordinates, recognise what is in them and put them on a map. By creating an account or using MineLens you accept these terms.'],
        },
        { title: 'Your account', parts: ['You must be 14, or the age your country sets, or have the permission of your guardian. You are responsible for what is done with your Google account.'] },
        { title: 'Your screenshots are yours', parts: ['You only give us permission to keep them, resize them, and show them to you and to whom you choose. That permission ends when you delete them.'] },
        {
          title: 'Rules',
          parts: [
            'Do not use MineLens to:',
            {
              list: [
                'share illegal content, content that harasses somebody, or other people’s data without their permission;',
                'share what you have no right to share;',
                'try to get into other people’s accounts, overload the service or get around its limits.',
              ],
            },
          ],
        },
        {
          title: 'Reporting content',
          parts: [
            `If you see something illegal behind a public link or in an album, tell us, with the link and the reason. ${contact}`,
            'A person will look at it. If need be, we will take the content down or close the account, and explain it to whoever published it. Anyone who disagrees can ask for a review in the same way, besides going to court.',
          ],
        },
        {
          title: 'No warranties, but with care',
          parts: [
            'MineLens is free and offered as it is. The AI makes mistakes, the map is an aid, and the service may fail or have limits of space. Your original PNGs always stay on your computer: they are your backup.',
            'We are not liable for damage that does not depend on us, as far as the law allows. Nothing here limits the rights the law gives you as a consumer.',
            'If MineLens ever closes, we will give at least 30 days’ notice so that you can download everything.',
          ],
        },
        { title: 'Minecraft', parts: ['MineLens is not an official Minecraft product. It is not approved by or associated with Mojang or Microsoft. Minecraft is a trademark of Mojang Synergies AB.'] },
        { title: 'Law and changes', parts: ['Spanish law applies. If you are a consumer, you can go to the courts where you live. If we change anything important in these terms, we will say so beforehand.'] },
      ],
    },
  };
};

export const legalText = (page: LegalPage, lang: Lang): LegalText => (lang === 'es' ? es() : en())[page];
export const updated = UPDATED.getTime();
