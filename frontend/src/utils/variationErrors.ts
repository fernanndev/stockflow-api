import { isAxiosError } from "axios"

// the API explains (in English) what went wrong: show it in Portuguese
const MESSAGES: [RegExp, string][] = [
    [/^Variation type already registered/, "Já existe um tipo com esse nome."],
    [/^This type already has an option/, "Esse tipo já tem uma opção com esse nome."],
    [/^The same option was informed twice/, "A mesma opção foi informada duas vezes."],
    [/^The same variation type was informed twice/, "O mesmo tipo foi informado duas vezes."],
    [
        /^This type is used by variations/,
        "Este tipo está em uso por variações e não pode ser excluído.",
    ],
    [
        /^This option is used by variations/,
        "Esta opção está em uso por variações e não pode ser excluída.",
    ],
    [
        /^Too many combinations/,
        "Combinações demais. Escolha menos opções ou separe em produtos diferentes.",
    ],
    [
        /already has a variation called/,
        "Renomear criaria uma variação repetida em um produto. Nada foi alterado.",
    ],
    [/^The combination name is too long/, "O nome da combinação ficou longo demais."],
    [
        /^(Variation type|Option|Product|Variation) not found/,
        "Item não encontrado. Atualize a página e tente de novo.",
    ],
    [
        /^The list must contain every option/,
        "A lista de opções mudou. Atualize a página e tente de novo.",
    ],
    [/is already made of options/, "Esta variação já foi convertida."],
    [/^Use only one option of each type/, "Escolha só uma opção de cada tipo."],
    [/^Two variations would end up/, "Duas variações ficariam iguais. Revise as linhas."],
    [/^An option does not belong to its type/, "Uma das opções não pertence ao tipo."],
]

export function variationErrorMessage(error: unknown, fallback: string): string {
    if (!isAxiosError(error)) return fallback

    const detail = error.response?.data?.detail

    if (typeof detail !== "string") return fallback

    const known = MESSAGES.find(([pattern]) => pattern.test(detail))

    return known ? known[1] : fallback
}
