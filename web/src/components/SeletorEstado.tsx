"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { lerUf, salvarUf } from "@/lib/estado";

export const ESTADOS: [string, string][] = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"], ["CE", "Ceará"],
  ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"], ["MA", "Maranhão"], ["MT", "Mato Grosso"],
  ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"], ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"],
  ["PE", "Pernambuco"], ["PI", "Piauí"], ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"],
  ["RS", "Rio Grande do Sul"], ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
];

export function SeletorEstado() {
  const [uf, setUf] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUf(lerUf() ?? "");
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-borda bg-white px-5 py-4">
      <MapPin size={22} className="text-marca-700" aria-hidden="true" />
      <label htmlFor="meu-estado" className="font-semibold">
        Seu estado
      </label>
      <select
        id="meu-estado"
        value={uf}
        onChange={(e) => {
          setUf(e.target.value);
          salvarUf(e.target.value || null);
        }}
        className="rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
      >
        <option value="">Brasil (todos)</option>
        {ESTADOS.map(([sigla, nome]) => (
          <option key={sigla} value={sigla}>
            {nome}
          </option>
        ))}
      </select>
      <span className="text-sm text-suave">As páginas passam a abrir direto no seu estado. Fica salvo só neste aparelho.</span>
    </div>
  );
}
