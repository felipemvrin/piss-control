# PISS CONTROL

Prototipo de juego arcade en primera persona para dispositivos móviles. El objetivo es apuntar al centro del inodoro, cargar la potencia y conseguir la mayor puntuación posible.

## Estado del proyecto

El juego incluye caminata inicial, transición hacia la taza, flujo procedural, impactos por superficie, manchas persistentes durante el intento y siete variantes de baño desbloqueables. La escena y las colisiones son aproximaciones construidas con geometrías simples; los controles, el rendimiento y el equilibrio necesitan pruebas en dispositivos físicos.

## Tecnologías

- Expo SDK 57 y React Native 0.86.
- TypeScript, Three.js y Expo GL para la escena 3D.
- Expo Sensors y Expo Haptics para movimiento y respuesta háptica en dispositivos móviles.
- Expo Audio para los sonidos y AsyncStorage para conservar puntuación y récord.
- React Native Web para la vista de desarrollo en navegador.

## Requisitos

- Node.js 22.13 o superior y npm.
- Para probar el movimiento: un iPhone o dispositivo Android con sensores.
- Expo Go debe ser compatible con SDK 57. Si la versión instalada no lo soporta, es necesario usar una compilación de desarrollo compatible.

## Instalación

```bash
npm ci
```

## Ejecutar en web

```bash
npm run web
```

Abre la dirección local que muestra Expo. Espera la caminata o pulsa **SALTAR INTRO**. Pulsa **JUGAR**, apunta con las flechas o WASD, mantén pulsado **MANTENER** para cargar potencia y pulsa **GO**. La acción termina tras cinco segundos o al pulsar **STOP**; terminar antes reduce proporcionalmente los puntos. **RECENTRAR** devuelve la mira al centro. La vista web utiliza teclado en lugar de los sensores; para probar el movimiento se necesita un dispositivo físico. El navegador no permite audio hasta la primera interacción.

## Ejecutar en un dispositivo

```bash
npm start
```

Abre el proyecto en un dispositivo compatible con Expo Go o utiliza una compilación de desarrollo. Mantén el teléfono en posición vertical y pulsa **CALIBRAR Y JUGAR**. Inclina el dispositivo para apuntar, mantén **MANTENER** para cargar y pulsa **GO**. Usa **STOP** para terminar antes o espera cinco segundos. Utiliza **RECENTRAR** si la posición neutral se desplaza. El menú **AUDIO** permite silenciar y ajustar música, ambiente y efectos; también permite ajustar sensibilidad, zona muerta, respuesta e inversión de ejes.

Los impactos en agua, borde, asiento, exterior, base y suelo producen respuestas distintas. Las manchas se conservan hasta el siguiente intento. El resultado combina precisión, limpieza, estabilidad, potencia y tiempo; las salpicaduras y marcas usan piscinas limitadas.

Los puntos se acumulan entre partidas y desbloquean el siguiente baño al terminar el desafío. El récord y el progreso se guardan localmente; desinstalar o borrar los datos de la aplicación puede eliminarlos.

También están disponibles `npm run ios` y `npm run android` para abrir Expo en la plataforma correspondiente. La orientación del proyecto está fijada en vertical.

## Compilación iOS y TestFlight

El proyecto está vinculado a EAS bajo `felipemarin/piss-control`, con el identificador iOS `com.felipemarin.pisscontrol`. Para publicar en TestFlight se necesita una membresía activa del Apple Developer Program y acceso a App Store Connect.

```bash
eas login
eas build --platform ios --profile production
eas submit --platform ios --profile production --latest
```

La primera compilación requiere configurar las credenciales de firma de Apple. Para el envío, crea la aplicación en App Store Connect con el mismo identificador iOS si todavía no existe y sigue las indicaciones de EAS. Cuando Apple termine de procesar la compilación, agrégala a un grupo de pruebas en TestFlight. Los testers externos pueden requerir una revisión de Apple.

La información sobre cifrado para exportación debe revisarse y completarse en App Store Connect según corresponda.

## Comprobaciones

```bash
npm run typecheck
npm test
```

Pruebas manuales en iOS y Android:

1. Abrir en vertical, comprobar caminata, pasos y puerta, y repetir usando **SALTAR INTRO**.
2. Calibrar, inclinar el teléfono en ambos ejes y verificar que **RECENTRAR** devuelve la mira al centro sin inversiones.
3. Cargar potencia, pulsar **GO**, mover la mira durante la acción y comprobar que el líquido la sigue; probar tanto **STOP** como el final automático. Recalibrar durante el flujo y comprobar los ajustes de inversión y sensibilidad.
4. Comprobar resultado, sonido y respuesta háptica; desbloquear un baño y verificar que la transición ocurre después del resultado.
5. Cerrar y abrir la aplicación para comprobar el nivel, los puntos y el récord; comprobar silencio y volúmenes del menú de audio.
6. Impactar dentro y fuera de la taza, verificar que las manchas permanecen después de **STOP** y que desaparecen al iniciar otro intento.
7. Mandar la aplicación a segundo plano durante la acción y volver; comprobar que no queda sonido continuo. Observar fluidez, temperatura y consumo en una partida prolongada.

## Estructura

```text
App.tsx                    Estado del juego, controles y pantalla
src/game/aim.ts            Normalización del movimiento y la mira
src/game/BathroomScene.ts  Escena 3D y renderizado
src/game/progression.ts    Niveles, dificultad y progreso persistente
src/game/environment.ts    Iluminación, espacio y eventos por escenario
src/game/streamPhysics.ts  Trayectoria, ruido e impactos simplificados
src/game/StreamEffects.ts  Flujo, gotas y manchas reutilizables
src/game/score.ts          Estadísticas y cálculo del resultado
src/audio/AudioManager.ts  Reproductores y controles de audio
assets/audio/              Efectos sintéticos originales
tests/game.test.cjs        Pruebas de lógica y persistencia
app.json                   Configuración de Expo y permisos
```

## Próximos pasos

- Ajustar la sensibilidad y calibración del movimiento en dispositivos reales.
- Equilibrar la puntuación y la mecánica de potencia.
- Sustituir las geometrías provisionales por recursos 3D optimizados cuando corresponda.
- Sustituir o ampliar los sonidos sintéticos originales con una biblioteca de efectos más expresiva y con licencia apropiada.
- Medir los 60 FPS y ajustar la dificultad y la sincronización de audio en iPhone y Android reales.

Expo recomienda actualmente React Native 0.86.3, TypeScript ~6.0.3 y expo-status-bar ~57.0.1, mientras el proyecto conserva sus versiones anteriores. No ejecutes `npx expo install --fix` sin revisar los cambios propuestos: puede actualizar dependencias y configuración del proyecto. La compatibilidad nativa de estas versiones todavía requiere verificación.
