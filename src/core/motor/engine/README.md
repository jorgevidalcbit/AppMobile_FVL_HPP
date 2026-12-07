# Copia del motor de reglas HPP

Esta carpeta es una copia **literal** de `motor_reglas_hpp` (código y reglas). **No se edita a mano.**

- Para actualizarla: `npm run motor:sync` (copia desde `../motor_reglas_hpp` o desde `MOTOR_REGLAS_DIR`).
- Para comprobar que no se desvió: `npm run motor:check` (sale con error si algún archivo difiere).
- `VERSION.json` guarda la versión del motor, la versión del conjunto de reglas y el SHA-256 de cada archivo.
- La app no importa esta carpeta directamente: todo pasa por `../motor-port.ts` y `../motor-provider.ts`.
- Está fuera de ESLint y Prettier para mantenerse idéntica al origen.

Los valores de las reglas son provisionales hasta que la Fundación los valide (RK-02).
