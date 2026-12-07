import { type } from 'arktype';

/** CMS → Hermanos: encender o apagar el número y la antigüedad en el área de hermanos. */
export const numeroVisibleSchema = type({ body: { visible: 'boolean' } });
