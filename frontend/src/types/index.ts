/**
 * Contrato de dados do VigiaHanseníase.
 *
 * Ponto único de importação para o resto do frontend:
 *
 * ```ts
 * import { type IPessoa, RotuloStatusGeral, opcoes } from "@/types";
 * ```
 *
 * - `api` — formatos de transporte (UUID, datas, decimal como string, paginação).
 * - `dominios` — domínios fechados e seus rótulos em português.
 * - `entidades` — as 15 entidades e a linha do motor de alertas.
 */

export * from "./api";
export * from "./dominios";
export * from "./entidades";
