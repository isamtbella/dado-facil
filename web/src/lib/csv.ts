// Gera e baixa um CSV que o Excel em português abre direto: separador ";", vírgula decimal e
// marcador UTF-8 (BOM) para os acentos aparecerem certos.

export type Valor = string | number | null | undefined;
export type Coluna<T> = { titulo: string; valor: (linha: T) => Valor };

function celula(v: Valor): string {
  if (v == null) return "";
  const texto = typeof v === "number" ? String(v).replace(".", ",") : v;
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function montarCsv<T>(colunas: Coluna<T>[], linhas: T[], notas: string[] = []): string {
  const cabecalho = colunas.map((c) => celula(c.titulo)).join(";");
  const corpo = linhas.map((l) => colunas.map((c) => celula(c.valor(l))).join(";"));
  // notas (fonte, data) vão no fim, depois de uma linha em branco, para não atrapalhar filtros
  const rodape = notas.length ? ["", ...notas.map(celula)] : [];
  return [cabecalho, ...corpo, ...rodape].join("\r\n");
}

/** "Água e esgoto - Rondônia" -> "agua-e-esgoto-rondonia" */
export function nomeArquivo(...partes: string[]): string {
  return partes
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function baixarCsv(arquivo: string, conteudo: string) {
  const blob = new Blob(["﻿", conteudo], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${arquivo}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
