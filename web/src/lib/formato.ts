// Formatação no padrão brasileiro.

export const numero = (v: number | null | undefined, casas = 0) =>
  v == null ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const dataBR = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "1 a 7 de nov. de 2026" para a semana que começa na data informada */
export const periodoSemana = (inicioIso: string) => {
  const ini = new Date(`${inicioIso.slice(0, 10)}T12:00:00`);
  const fim = new Date(ini);
  fim.setDate(ini.getDate() + 6);
  const mesmoMes = ini.getMonth() === fim.getMonth();
  const de = mesmoMes ? `${ini.getDate()}` : `${ini.getDate()} de ${MESES[ini.getMonth()]}.`;
  return `${de} a ${fim.getDate()} de ${MESES[fim.getMonth()]}. de ${fim.getFullYear()}`;
};

export const mesAno = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;
};
