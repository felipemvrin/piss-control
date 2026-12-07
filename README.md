# PISS CONTROL

Prototipo de juego arcade en primera persona para dispositivos móviles. El objetivo es apuntar al centro del inodoro, cargar la potencia y conseguir la mayor puntuación posible.

## Estado del proyecto

La versión 0.1 incluye una escena 3D de baño, controles de movimiento para dispositivos móviles, una vista web con controles de teclado y una fórmula de puntuación provisional. La escena está construida con geometrías simples y las mecánicas todavía necesitan ajustes y pruebas en dispositivos físicos.

## Tecnologías

- Expo SDK 57 y React Native 0.86.
- TypeScript, Three.js y Expo GL para la escena 3D.
- Expo Sensors y Expo Haptics para movimiento y respuesta háptica en dispositivos móviles.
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

Abre la dirección local que muestra Expo. Pulsa **JUGAR**, apunta con las flechas o WASD, mantén pulsado **MANTENER** para cargar potencia y pulsa **GO**. **RECENTRAR** devuelve la mira al centro. La vista web utiliza teclado en lugar de los sensores; para probar el movimiento se necesita un dispositivo físico.

## Ejecutar en un dispositivo

```bash
npm start
```

Abre el proyecto en un dispositivo compatible con Expo Go o utiliza una compilación de desarrollo. Mantén el teléfono en posición vertical y pulsa **CALIBRAR Y JUGAR**. Inclina el dispositivo para apuntar, mantén **MANTENER** para cargar y pulsa **GO** para obtener una puntuación. Utiliza **RECENTRAR** si la posición neutral se desplaza.

También están disponibles `npm run ios` y `npm run android` para abrir Expo en la plataforma correspondiente. La orientación del proyecto está fijada en vertical.

## Comprobaciones

```bash
npm run typecheck
```

No hay una suite de pruebas automatizadas configurada todavía. Para validar el flujo web, inicia una partida, mueve la mira, carga potencia, dispara y reinicia. El control de sensores y la respuesta háptica deben comprobarse en dispositivos físicos.

## Estructura

```text
App.tsx                    Estado del juego, controles y pantalla
src/game/aim.ts            Normalización del movimiento y la mira
src/game/BathroomScene.ts  Escena 3D y renderizado
app.json                   Configuración de Expo y permisos
```

## Próximos pasos

- Ajustar la sensibilidad y calibración del movimiento en dispositivos reales.
- Equilibrar la puntuación y la mecánica de potencia.
- Añadir pruebas automatizadas para la lógica del juego.
- Sustituir las geometrías provisionales por recursos 3D optimizados cuando corresponda.

Expo puede advertir que algunas versiones de las dependencias no coinciden con sus recomendaciones. No ejecutes `npx expo install --fix` sin revisar los cambios propuestos: puede actualizar dependencias y configuración del proyecto.
