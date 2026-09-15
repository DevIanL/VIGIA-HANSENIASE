/**
 * Tipos de transporte da API do VigiaHanseníase.
 *
 * Os apelidos abaixo não mudam nada em tempo de execução — todos são `string` —
 * mas registram no código o formato exato que o DRF entrega, que foi medido na
 * Tarefa 2.1 com dados reais e não presumido.
 */

/** UUID em texto: `"39276951-4a7c-4278-80ff-529534bd2b11"`. */
export type UUID = string;

/** Data ISO sem hora: `"1994-04-10"`. */
export type DataISO = string;

/** Data e hora ISO 8601 já no fuso de São Paulo: `"2026-09-15T13:46:43-03:00"`. */
export type DataHoraISO = string;

/**
 * Decimal serializado como texto: `"62.50"`.
 *
 * O DRF envia `DecimalField` como string de propósito, para não perder precisão
 * em ponto flutuante. Tipar como `number` aqui faria o campo chegar quebrado —
 * converta com `Number(...)` só na hora de calcular, nunca na borda.
 */
export type Decimal = string;

/** PK de usuário do Django: inteiro, ao contrário das entidades de domínio. */
export type IdUsuario = number;

/** Envelope de lista paginada do DRF (`PageNumberPagination`, 25 por página). */
export interface IPaginado<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/**
 * Corpo de erro de validação do DRF: um array de mensagens por campo.
 *
 * Erros que não pertencem a um campo específico chegam em `non_field_errors`.
 */
export type IErroValidacao = Record<string, string[]>;
