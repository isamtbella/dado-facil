"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, BusFront, BedDouble, Bug, Car, CircleDollarSign, CloudRain, Droplets, CarFront, Flame, Fuel, Gauge, Globe, HandCoins, HandHeart, GraduationCap, House, Pill, Plane, Receipt, Scale, Shield, Ship, ShoppingBasket, Stethoscope, Thermometer, TreeDeciduous, Sun, Syringe, Wifi, Accessibility, Coins, Landmark, Trees, Wallet, Waves, Zap } from "lucide-react";
import { useUfPreferida } from "@/lib/estado";
import { GRUPOS, grupoTema } from "@/lib/temas";

export type Resumo = { onde: string; destaque: string; detalhe?: string };

export type CardTema = {
  href: string;
  categoria: string;
  titulo: string;
  icone:
    | "dengue"
    | "queimadas"
    | "voos"
    | "energia"
    | "emprego"
    | "alimentos"
    | "combustiveis"
    | "rodovias"
    | "impostos"
    | "saneamento"
    | "farmacia"
    | "ubs"
    | "suas"
    | "economia"
    | "desastres"
    | "rios"
    | "calor"
    | "desmatamento"
    | "moradia"
    | "custo"
    | "prisoes"
    | "gastos"
    | "pcd"
    | "portos"
    | "leitos"
    | "seguranca"
    | "entorno"
    | "solar"
    | "internet"
    | "bolsaFamilia"
    | "frota"
    | "vacinacao"
    | "ips"
    | "renda"
    | "mundo"
    | "onibus"
    | "educacao";
  dataDados: string;
  brasil: Resumo;
  porUf: Record<string, Resumo>;
};

const ICONES = {
  dengue: Bug,
  queimadas: Flame,
  voos: Plane,
  energia: Zap,
  emprego: Briefcase,
  alimentos: ShoppingBasket,
  combustiveis: Fuel,
  rodovias: Car,
  impostos: Receipt,
  saneamento: Droplets,
  farmacia: Pill,
  ubs: Stethoscope,
  desastres: CloudRain,
  rios: Waves,
  calor: Thermometer,
  desmatamento: Trees,
  moradia: House,
  custo: Wallet,
  prisoes: Landmark,
  gastos: Coins,
  pcd: Accessibility,
  portos: Ship,
  leitos: BedDouble,
  seguranca: Shield,
  entorno: TreeDeciduous,
  solar: Sun,
  internet: Wifi,
  bolsaFamilia: HandCoins,
  suas: HandHeart,
  frota: CarFront,
  vacinacao: Syringe,
  ips: Gauge,
  renda: Scale,
  mundo: Globe,
  onibus: BusFront,
  educacao: GraduationCap,
  economia: CircleDollarSign,
};

export function CardsTemas({ cards, nomesUf }: { cards: CardTema[]; nomesUf: Record<string, string> }) {
  const [uf, setUf] = useState<string | null>(null);
  useUfPreferida((u) => setUf(u || null));
  // os cards ficam juntos por grupo, na ordem do menu; dentro do grupo, na ordem em que vieram
  const grupos = [...GRUPOS, null]
    .map((grupo) => ({ grupo: grupo ?? "Outros", lista: cards.filter((c) => grupoTema(c.href) === grupo) }))
    .filter((g) => g.lista.length);

  return (
    <section aria-labelledby="temas">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="temas" className="text-sm font-semibold uppercase tracking-wider text-suave">
          Resumo {uf && nomesUf[uf] ? `para ${nomesUf[uf]}` : "do Brasil"}
        </h2>
        <span className="text-sm text-suave">Clique em um tema para ver os detalhes</span>
      </div>
      <div className="space-y-8">
        {grupos.map(({ grupo, lista }) => (
          <div key={grupo}>
            <h3 className="mb-3 text-lg font-semibold text-marca-800">{grupo}</h3>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((c) => {
                const Icone = ICONES[c.icone];
                const r = (uf && c.porUf[uf]) || c.brasil;
                return (
                  <li key={c.href}>
                    <Link
                      href={c.href}
                      className="group flex h-full flex-col text-left rounded-2xl border border-borda bg-white p-6 shadow-sm transition hover:border-marca-600 hover:shadow-md"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-marca-50 text-marca-700">
                          <Icone size={20} aria-hidden="true" />
                        </span>
                        <span>
                          {c.categoria !== grupo && (
                            <span className="block text-sm font-medium text-suave">{c.categoria}</span>
                          )}
                          <span className="block text-lg font-semibold leading-tight">{c.titulo}</span>
                        </span>
                      </div>
                      <p className="mt-4 text-sm font-medium text-marca-800">{r.onde}</p>
                      <p className="mt-1 text-xl font-semibold leading-snug">{r.destaque}</p>
                      {r.detalhe && <p className="mt-1 whitespace-pre-line text-base text-suave">{r.detalhe}</p>}
                      <span className="mt-auto flex items-center justify-between gap-2 pt-5 text-sm">
                        <span className="text-suave">Dados: {c.dataDados}</span>
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-marca-700 group-hover:gap-2">
                          Ver mais <ArrowRight size={16} aria-hidden="true" />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
