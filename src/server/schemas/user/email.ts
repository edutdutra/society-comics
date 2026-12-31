import { z } from "zod";

/**
 * O e-mail como o app o guarda: sem espaços nas pontas e em minúsculas, o
 * que faz da mesma conta com outra caixa o mesmo documento.
 */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email());
